-- 0067 · Importar la forma de pago de las compras (M8 · 08p, entrega E2; marcador `08P2`; versión prevista `0.40.1 · Pagos`).
--
-- Ficha: docs/modulos/08p-forma-de-pago.md §2.4 punto 7, §3.7, §5.1 y §15 («Cambios respecto a la especificación (E2)»), R-30 a R-33.
-- Depende de 0054 (`importar_compra`), 0065 (`compra_pagos`, `compra_pagos_foto`, `compra_escribir_pagos`) y 0066 (lista blanca de roles).
--
-- POR QUÉ: la E2 lee la hoja `PAGOS` del archivo. Hay dos caminos de escritura y los dos siguen la misma regla: la forma de pago se escribe
-- SOLO si la compra no tiene ninguna parte; si ya las tiene, la función dice si el archivo trae lo mismo o algo distinto y no escribe.
--
-- Qué hace: tres funciones nuevas (nada de lo que existe cambia: `importar_compra`, `guardar_pagos_compra` y `compra_escribir_pagos` quedan
-- con su cuerpo y su firma):
--   1. `compra_escribir_pagos_si_faltan` (INTERNA, sin candado propio): la regla común. Compara, o escribe con `compra_escribir_pagos`.
--   2. `importar_compra_con_pagos`: envoltorio de `importar_compra` (decisión 581) para compras nuevas o con líneas nuevas.
--   3. `completar_pagos_compra`: para una compra que YA EXISTE y no recibe líneas. La ficha §3.7 mandaba este camino por
--      `guardar_pagos_compra`, pero esa función rechaza siempre `pagado_el` (CP002), y `importar_compra` no admite compras con OC
--      (`compra_con_oc`). Sin esta función no habría forma de cargar lo ya pagado de las compras con OC emitida, que es el uso principal de
--      `PAGADO_EL`. No se amplía `guardar_pagos_compra`: el editor de la pantalla no debe poder marcar pagado por esa vía (R-9).
--
-- QUIÉN PUEDE TRAER `pagado_el` (I1): solo un actor cuyo rol LEÍDO DE `perfiles` es admin, planner o gerente_compras, sin
-- `p_actor.restringido`, y en una compra en etapa `oc_emitida`. Si no, CP002 `pagado_no_admitido`. Quien marca es siempre el actor: los
-- `pagado_por_*` que vengan en las partes se ignoran.
--
-- INOCUA para el código desplegado: nadie llama todavía a estas funciones. Idempotente: se corre dos veces sin error. Sin bloques `do $$`,
-- sin SQL dinámico, sin sentencias destructivas y sin tocar filas existentes.

-- ===========================================================================================================================================
-- 1. `compra_escribir_pagos_si_faltan` (interna, SIN candado propio: la llama una función que ya tomó la compra o que la acaba de crear en
--    la misma transacción; también es la que llama quien comprobó los permisos)
-- ===========================================================================================================================================
-- Con partes guardadas: no escribe y devuelve `sin_cambios` o `distintos`. Es «sin cambios» si coinciden:
--   * la casilla `pagos_con_igv`;
--   * las partes `(tipo, fecha, monto)` con sus repeticiones, sin importar el orden (dos cuotas iguales no son una);
--   * y `pagado_el` SOLO donde el archivo lo trae: una parte marcada como pagada después de importar no hace «distinto» al archivo que se
--     vuelve a cargar, pero un archivo que dice «pagado» sobre una parte sin pagar, o con otra fecha, sí (si no, quien importa creería que
--     quedó pagada).
--   La `nota` no cuenta: es un comentario, no cambia qué se paga ni cuándo.
--   La comparación es de textos y números ya comprobados: una parte mal formada no falla, sale `distintos`.
-- Sin partes: escribe todas (CP002 y CP003 de `compra_escribir_pagos` se propagan), pone `pagos_con_igv`, sube `pagos_revision`, actualiza
-- `updated_by_*`, NO toca `revision` y deja el evento `definir_pagos` con `created_at = clock_timestamp()`, para que en el historial quede
-- después del `importar` de la misma transacción (como en `crear_compra_con_pagos`, 0065).
create or replace function public.compra_escribir_pagos_si_faltan(
  p_compra uuid,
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
  v_pf public.perfiles%rowtype;
  v_c public.compras%rowtype;
  v_distintos boolean;
  v_admite boolean;
  v_pagos jsonb;
  v_antes jsonb;
  v_revision integer;
  v_n integer;
  v_pagadas integer;
  v_total numeric;
begin
  if jsonb_typeof(p_pagos) is distinct from 'array' or p_pagos = '[]'::jsonb then
    raise exception 'pagos_invalidos' using errcode = 'CP003', detail = 'la forma de pago debe ser un arreglo de 1 a 24 partes';
  end if;
  select * into v_c from public.compras where id = p_compra;

  if exists (select 1 from public.compra_pagos p where p.compra_id = p_compra) then
    with archivo as (
      select btrim(e ->> 'tipo') as tipo,
             e ->> 'fecha' as fecha,
             case when jsonb_typeof(e -> 'monto') = 'number' then (e ->> 'monto')::numeric end as monto,
             nullif(e ->> 'pagado_el', '') as pagado
        from jsonb_array_elements(p_pagos) e
    ), guardadas as (
      select p.tipo, to_char(p.fecha, 'YYYY-MM-DD') as fecha, p.monto, to_char(p.pagado_el, 'YYYY-MM-DD') as pagado
        from public.compra_pagos p
       where p.compra_id = p_compra
    )
    select v_c.pagos_con_igv is distinct from p_con_igv
           -- Las mismas partes, el mismo número de veces.
           or exists (
             select 1
               from (select tipo, fecha, monto, count(*) as n from archivo group by tipo, fecha, monto) a
               full join (select tipo, fecha, monto, count(*) as n from guardadas group by tipo, fecha, monto) g
                 on g.tipo = a.tipo and g.fecha = a.fecha and g.monto = a.monto
              where a.n is distinct from g.n)
           -- Cada «pagado el» del archivo está guardado en una parte igual.
           or exists (
             select 1
               from (select tipo, fecha, monto, pagado, count(*) as n from archivo where pagado is not null group by tipo, fecha, monto, pagado) a
               left join (select tipo, fecha, monto, pagado, count(*) as n from guardadas group by tipo, fecha, monto, pagado) g
                 on g.tipo = a.tipo and g.fecha = a.fecha and g.monto = a.monto and g.pagado = a.pagado
              where a.n > coalesce(g.n, 0))
      into v_distintos;
    return jsonb_build_object(
      'pagos', case when v_distintos then 'distintos' else 'sin_cambios' end,
      'pagos_revision', v_c.pagos_revision);
  end if;

  select * into v_pf from public.perfiles pf where pf.id = nullif(p_actor ->> 'perfil_id', '')::uuid and pf.activo;
  -- `restringido` solo puede ESTRECHAR (0066). El rol sale de `perfiles`; lo que diga `p_actor.rol` no se lee.
  v_admite := coalesce(v_pf.rol in ('admin', 'planner', 'gerente_compras'), false)
              and coalesce(p_actor ->> 'restringido', '') <> 'true'
              and coalesce(v_c.etapa = 'oc_emitida', false);
  -- Quien marca es el actor. Una parte que no es objeto pasa tal cual: `compra_escribir_pagos` la rechaza con CP003 y su posición.
  select jsonb_agg(case when jsonb_typeof(x.e) = 'object'
                        then x.e || jsonb_build_object('pagado_por_id', v_pf.id, 'pagado_por_nombre', v_pf.nombre)
                        else x.e end
                   order by x.o)
    into v_pagos
    from jsonb_array_elements(p_pagos) with ordinality as x(e, o);

  v_antes := public.compra_pagos_foto(p_compra);

  perform public.compra_escribir_pagos(p_compra, v_pagos, v_admite);

  update public.compras
  set pagos_con_igv = p_con_igv,
      pagos_revision = pagos_revision + 1,
      updated_by_id = v_pf.id,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  select count(*), count(p.pagado_el), coalesce(sum(p.monto), 0) into v_n, v_pagadas, v_total
    from public.compra_pagos p where p.compra_id = p_compra;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre, created_at)
  values (
    p_compra,
    null,
    'definir_pagos',
    v_antes,
    public.compra_pagos_foto(p_compra),
    left(nullif(btrim(p_motivo), ''), 300),
    left(coalesce(nullif(btrim(p_resumen), ''),
                  format('Forma de pago importada: %s parte(s), total %s %s, %s%s',
                         v_n, v_c.moneda, to_char(v_total, 'FM999,999,999,990.00'),
                         case when p_con_igv then 'con IGV' else 'sin IGV' end,
                         case when v_pagadas > 0 then format('; %s ya pagada(s)', v_pagadas) else '' end)), 300),
    v_pf.id,
    v_pf.nombre,
    clock_timestamp()
  );

  return jsonb_build_object('pagos', 'completados', 'pagos_revision', v_revision);
end;
$$;

revoke execute on function public.compra_escribir_pagos_si_faltan(uuid, boolean, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.compra_escribir_pagos_si_faltan(uuid, boolean, jsonb, text, jsonb, text) to service_role;

comment on function public.compra_escribir_pagos_si_faltan(uuid, boolean, jsonb, text, jsonb, text) is
  'M8 08p E2 (0067): INTERNA, sin candado propio ni permisos de edicion (los comprueba quien la llama: importar_compra_con_pagos y completar_pagos_compra). Con partes guardadas no escribe: { pagos: sin_cambios | distintos } comparando la casilla del IGV, las partes (tipo, fecha, monto) con repeticiones y sin orden, y pagado_el solo donde el archivo lo trae; la nota no cuenta. Sin partes las escribe con compra_escribir_pagos (CP002 y CP003 se propagan), pone pagos_con_igv, sube pagos_revision y updated_by_*, no toca revision, evento definir_pagos: { pagos: completados }. Admite pagado_el solo si el rol leido de perfiles es admin, planner o gerente_compras, sin p_actor.restringido, y la compra esta en oc_emitida; pagado_por_* es siempre el actor. Devuelve { pagos, pagos_revision }. Solo service_role.';

-- ===========================================================================================================================================
-- 2. `importar_compra_con_pagos`: ENVOLTORIO de `importar_compra` (0054), en la misma transacción (decisión 581)
-- ===========================================================================================================================================
--   * Sin `p_compra.pagos` (ausente o nulo): es `importar_compra` tal cual, más `pagos: 'no_vienen'`.
--   * Con `pagos`: exige antes de escribir nada un perfil activo con uno de los cuatro roles (`sin_permiso`) y `pagos_con_igv` booleano
--     (`datos_invalidos`). Luego llama a `importar_compra(p_compra - 'pagos' - 'pagos_con_igv', p_actor)`; un `ok: false` vuelve tal cual,
--     sin tocar los pagos (incluido `compra_con_oc`: esa compra se completa con `completar_pagos_compra`).
--   * Si la importación salió bien: `definidos` (compra creada), `completados` (existía sin partes), `sin_cambios` o `distintos` (existía con
--     partes: las líneas nuevas SÍ quedan, los pagos no se tocan).
--   * Si los pagos fallan (CP002, CP003), la EXCEPCIÓN deshace también la compra y sus líneas.
-- El candado de la compra existente (`for update`) y la regla «el comprador solo en su borrador» los pone `importar_compra`.
-- El evento de los pagos lleva `p_compra.motivo` si viene (en la carga inicial es obligatorio).
create or replace function public.importar_compra_con_pagos(p_compra jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vienen boolean;
  v_res jsonb;
  v_pagos jsonb;
  v_compra uuid;
begin
  if jsonb_typeof(p_compra) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  v_vienen := coalesce(jsonb_typeof(p_compra -> 'pagos'), 'null') <> 'null';
  if v_vienen then
    if not exists (
      select 1 from public.perfiles pf
      where pf.id = nullif(p_actor ->> 'perfil_id', '')::uuid
        and pf.activo
        and pf.rol in ('admin', 'planner', 'gerente_compras', 'comprador')
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
    end if;
    if jsonb_typeof(p_compra -> 'pagos_con_igv') is distinct from 'boolean' then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
  end if;

  v_res := public.importar_compra(p_compra - 'pagos' - 'pagos_con_igv', p_actor);
  if coalesce((v_res ->> 'ok')::boolean, false) is not true then
    return v_res;
  end if;
  v_compra := (v_res ->> 'compra_id')::uuid;

  if not v_vienen then
    return v_res || jsonb_build_object(
      'pagos', 'no_vienen',
      'pagos_revision', (select c.pagos_revision from public.compras c where c.id = v_compra));
  end if;

  v_pagos := public.compra_escribir_pagos_si_faltan(
    v_compra, (p_compra ->> 'pagos_con_igv')::boolean, p_compra -> 'pagos', p_compra ->> 'motivo', p_actor);
  if (v_res ->> 'creada')::boolean then
    v_pagos := v_pagos || jsonb_build_object('pagos', 'definidos');
  end if;
  return v_res || v_pagos;
end;
$$;

revoke execute on function public.importar_compra_con_pagos(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.importar_compra_con_pagos(jsonb, jsonb) to service_role;

comment on function public.importar_compra_con_pagos(jsonb, jsonb) is
  'M8 08p E2 (0067): envoltorio de importar_compra en la misma transaccion. Sin p_compra.pagos (ausente o nulo) es importar_compra mas pagos: no_vienen. Con pagos exige perfil activo con uno de los cuatro roles (sin_permiso) y pagos_con_igv booleano (datos_invalidos) antes de escribir; un ok:false de importar_compra vuelve tal cual. pagos: definidos (compra creada), completados (existia sin partes), sin_cambios o distintos (existia con partes: no se tocan, las lineas nuevas quedan). CP002 (pagado_el de quien no es gestion o sin OC emitida) y CP003 se propagan y deshacen tambien la compra. Devuelve la respuesta de importar_compra mas pagos y pagos_revision. Solo service_role.';

-- ===========================================================================================================================================
-- 3. `completar_pagos_compra`: la forma de pago de una compra que ya existe y todavía no tiene, sin líneas nuevas
-- ===========================================================================================================================================
-- Mismos permisos, candado y orden de comprobaciones que `guardar_pagos_compra` (0066): sin_permiso, datos_invalidos (`p_con_igv` nulo),
-- no_encontrada, compra_cancelada, solo_borrador_propio, pagos_cambio, motivo_requerido. Dos diferencias:
--   * si la compra ya tiene partes, responde `sin_cambios` o `distintos` SIN escribir, en cualquier etapa: por eso no hay `en_aprobacion`
--     (completar de cero a N en propuesta o aprobación siempre se permitió, §2.5) y no se pide motivo cuando no se va a escribir nada;
--   * admite `pagado_el` (ver la cabecera); `guardar_pagos_compra` sigue sin admitirlo.
create or replace function public.completar_pagos_compra(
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
  v_pf public.perfiles%rowtype;
  v_c public.compras%rowtype;
begin
  select * into v_pf from public.perfiles pf
  where pf.id = nullif(p_actor ->> 'perfil_id', '')::uuid
    and pf.activo
    and pf.rol in ('admin', 'planner', 'gerente_compras', 'comprador');
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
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
  if (v_pf.rol = 'comprador' or coalesce(p_actor ->> 'restringido', '') = 'true')
     and (v_c.estado <> 'borrador' or v_c.perfil_id is distinct from v_pf.id) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;
  if p_pagos_revision is null or v_c.pagos_revision <> p_pagos_revision then
    return jsonb_build_object('ok', false, 'motivo', 'pagos_cambio');
  end if;
  if v_c.estado <> 'borrador'
     and nullif(btrim(p_motivo), '') is null
     and not exists (select 1 from public.compra_pagos p where p.compra_id = p_compra) then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  return jsonb_build_object('ok', true, 'compra_id', p_compra)
         || public.compra_escribir_pagos_si_faltan(p_compra, p_con_igv, p_pagos, p_motivo, p_actor, p_resumen);
end;
$$;

revoke execute on function public.completar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.completar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) to service_role;

comment on function public.completar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) is
  'M8 08p E2 (0067): escribe la forma de pago de una compra existente SOLO si no tiene partes (camino del importador sin lineas nuevas, incluidas las compras con OC emitida). Permisos y candado de guardar_pagos_compra. Motivos: sin_permiso, datos_invalidos, no_encontrada, compra_cancelada, solo_borrador_propio, pagos_cambio, motivo_requerido (no borrador y sin partes). Con partes no escribe: pagos sin_cambios o distintos. Sin partes: pagos completados y evento definir_pagos. Admite pagado_el solo para admin, planner o gerente_compras (rol de perfiles) y en oc_emitida; si no, CP002. CP003 si la forma es invalida. Devuelve { ok, compra_id, pagos, pagos_revision }. Solo service_role.';

-- ===========================================================================================================================================
-- 4. Poscondición (solo lee; falla en voz alta). Sin `do $$`, como la 0065 y la 0066: cada `select` devuelve una fila solo si algo falla y
--    el cast del mensaje a `integer` aborta. `values` de dos filas o más a propósito (con una sola el mensaje se pliega a constante).
-- ===========================================================================================================================================
-- (a) Las tres funciones: una sola definición por nombre, `security invoker`, `search_path` vacío y ejecutables solo por service_role.
select ('0067 poscondicion: la funcion ' || f.sig || ' falta, tiene sobrecargas, es security definer, no fija search_path vacio o tiene privilegios de mas o de menos')::integer
  from (values ('public.compra_escribir_pagos_si_faltan(uuid, boolean, jsonb, text, jsonb, text)', 'compra_escribir_pagos_si_faltan'),
               ('public.importar_compra_con_pagos(jsonb, jsonb)', 'importar_compra_con_pagos'),
               ('public.completar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text)', 'completar_pagos_compra')) as f(sig, nombre)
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

-- (b) Las funciones que llaman existen con la firma esperada (plpgsql no lo comprueba al crear).
select ('0067 poscondicion: falta la funcion ' || f.sig)::integer
  from (values ('public.importar_compra(jsonb, jsonb)'),
               ('public.compra_escribir_pagos(uuid, jsonb, boolean)'),
               ('public.compra_pagos_foto(uuid)')) as f(sig)
 where to_regprocedure(f.sig) is null;

-- ===========================================================================================================================================
-- 5. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0067_importar_forma_de_pago', 'M8 08p E2 (08P2): importar_compra_con_pagos (envoltorio de importar_compra), completar_pagos_compra (compra existente sin partes, admite pagado_el de gestion con OC emitida) y la interna compra_escribir_pagos_si_faltan. No cambia ninguna funcion existente')
on conflict (nombre) do nothing;
