-- 0063 · Partir el ingreso de un embarque, todo o nada (M8 · 08m, entrega E2, marcador `08M1`; versión: la siguiente menor libre al
-- cerrar, `· Embarques`; decisiones 528, 529 y 530).
--
-- NÚMERO PROVISIONAL. La ficha dice «el siguiente libre al cerrar» (decisión 48): la `0062` la tomará probablemente el ajuste de
-- Necesidades (08l2), así que esta se escribe como `0063`. Si al cerrar el libre es otro, se renombran el archivo, el humo
-- (`scripts/humo-0063.sql`), el registro de abajo y las menciones en la ficha y en `database.types.ts`.
--
-- Ficha: docs/modulos/08m-mover-y-partir-embarques.md (§2.2 contrato y pasos, §2.3 diagrama, R-4, R-9, R-10, R-19, R-22, R-23; revisión
-- independiente I-2, I-4, M-2 y M-3). Depende de 0032 (embarques, paquetes, asignaciones, `compra_agrupador_eventos`), 0035
-- (`migraciones_aplicadas`), 0036 (candados `for no key update`), 0038 (`guardar_embarque`, `guardar_paquete` y
-- `aplicar_movimiento_agrupador` en su última versión) y 0050 (`agrupador_mover_entregas` con la guarda de lo vinculado).
--
-- QUÉ CREA: UNA función, `embarque_partir(p_plan jsonb, p_actor jsonb) returns jsonb`. Ninguna tabla, columna, índice, `check` ni trigger
-- nuevo o cambiado; ninguna función existente cambia. «Mover OC» (E1) no necesita migración: es un `pasar_pendientes` con
-- `accion = 'mover_oc'`, que `aplicar_movimiento_agrupador` ya admite.
--
-- INOCUA para el código desplegado: crea una función que nadie llama hasta el código de la E2. Se aplica en Vector2 ANTES de publicar.
--
-- POR QUÉ UNA FUNCIÓN (decisión 529): partir crea un agrupador (un paquete del mismo embarque o un embarque nuevo) y le mueve mercadería.
-- Con dos o tres llamadas desde la API, un fallo en la última deja un paquete o un embarque vacío que el comprador no puede cancelar
-- (cancelar es de admin y planner). Aquí va todo en una transacción.
--
-- POR QUÉ NO REESCRIBE LA LÓGICA: reutiliza dentro de su transacción las funciones vigentes, sin cambiarlas: `guardar_paquete` o
-- `guardar_embarque` (alta, con su código `aamm##`, sus validaciones y su evento `crear`) y `aplicar_movimiento_agrupador` (movimiento,
-- invariantes, revisiones y eventos). `guardar_*` devuelven `{ ok: false }` ANTES de escribir; `aplicar_movimiento_agrupador` deshace lo
-- suyo antes de devolver `{ ok: false }`. Lo que garantiza el todo o nada es el bloque propio `begin … exception when sqlstate 'AG001'`
-- de esta función: tras cada llamada que devuelve `ok: false` lanza `AG001` con su motivo, y el bloque deshace TODO lo escrito aquí (el
-- agrupador nuevo, su evento `crear`, su código, la fecha del paquete) y devuelve `{ ok: false, motivo }`. El bloque NO atrapa `AG002` ni
-- ningún otro error: se propagan y abortan la transacción (la API responde 500), como en `aplicar_movimiento_agrupador`.
--
-- ENTRADA (la arma solo el servidor con `planPartir`; nunca viene del navegador):
--   p_plan = {
--     modo: 'paquete' | 'embarque',
--     embarque_origen: { id uuid, revision integer },
--     nuevo: modo paquete:  { codigo?, nombre, responsable_id?, nota?, fecha_ingreso_estimada (obligatoria) }
--            modo embarque: { codigo?, nombre, responsable_id?, referencia_logistica?, puerto_embarque?, origen?, nota?,
--                             fecha_salida_estimada?, fecha_puerto_estimada?, fecha_llegada_estimada, fecha_inicio_operativo_estimada?,
--                             hora_inicio_operativo?, fecha_ingreso_estimada? }
--            sin `tipo` ni `viaje_id` (se heredan del origen, decisión 530) y sin `id` ni `embarque_id` (ver «Forma»);
--     movimiento: el `PlanAplicable` de `aplicar_movimiento_agrupador`, con el marcador "nuevo" donde va el id que aún no existe
--   }
--   p_actor = { perfil_id, nombre }, como las demás funciones de agrupadores.
--
-- PASOS (ficha §2.2):
--   1. FORMA (`AG002`, antes de tocar nada): modo conocido; `embarque_origen.id` uuid y `revision` número; `nuevo` objeto sin `tipo`,
--      `viaje_id`, `id` ni `embarque_id`; en modo paquete, `nuevo.fecha_ingreso_estimada` presente; `movimiento.operacion` =
--      `mover_a_paquete` (modo paquete) o `pasar_pendientes` (modo embarque); `movimiento.accion = 'partir_ingreso'`; sin
--      `paquete_a_mover` ni `paquetes`; `movimientos` no vacío y cada `destino` con el marcador: modo paquete `{ embarque_id: origen,
--      paquete_id: "nuevo" }`, modo embarque `{ embarque_id: "nuevo", paquete_id: nulo }`; `movimiento.embarques` con el origen
--      exactamente una vez y, en modo embarque, a lo sumo una entrada "nuevo" (en modo paquete ninguna) y nada más.
--      Un Partir con el mismo mes NO tiene `movimientos` vacío (las asignaciones pasan al agrupador nuevo) y no da `AG002` (caso P2).
--   2. CANDADOS DEL ORIGEN EN EL ORDEN GLOBAL (decisiones 94 y 126; I-4 de la revisión): lee el `viaje_id` del origen sin candado
--      (`no_encontrado` si no existe); en modo embarque bloquea ese viaje (`for no key update`, el modo de `guardar_embarque`); bloquea el
--      origen (`for no key update`) y relee. Si el viaje cambió entre la lectura y el candado, o la `revision` no es la del plan:
--      `agrupador_cambio`. Si no está `planificado` ni `en_transito`: `embarque_no_editable`. Así, cuando `guardar_*` toma después el
--      candado consultivo del correlativo (`agrupador_codigo:<tipo>`), el orden queda viaje → embarque → consultivo → compras, el mismo de
--      `importar_agrupadores`, y no hay interbloqueo. Los candados de fila son reentrantes en la misma transacción.
--   3. MODO PAQUETE: `guardar_paquete(nuevo − fecha_ingreso_estimada || { embarque_id: origen }, revisión del origen, actor)` (crea el
--      paquete con el código del mes del Ingreso CD del origen, su evento `crear` y sube la revisión del origen). Después escribe
--      `fecha_ingreso_estimada` del paquete directamente (`aplicar_movimiento_agrupador` solo acepta `paquetes` en `cambiar_fecha` y
--      `mover_paquete`); la I9 de esa función comprueba al final que no quede antes del piso (TypeScript ya la ajustó). El evento `crear`
--      del paquete queda con el ingreso nulo; la fecha la nombra el resumen del evento `partir_ingreso` (M-3).
--   4. MODO EMBARQUE: `guardar_embarque(nuevo || { tipo, viaje_id } del origen, null, actor)`. Nace `planificado` (decisión 530).
--   5. SUSTITUYE EL MARCADOR de forma estructurada (`jsonb_set`, nunca `replace` sobre el texto): en cada `destino`; en modo embarque
--      cambia la entrada "nuevo" de `embarques` por `{ id, revision }` del embarque creado (o la agrega si no venía); en modo paquete pone
--      en la entrada del origen la `embarque_revision` que devolvió `guardar_paquete`. Si queda algún "nuevo" en el plan (fuera de los
--      textos libres `motivo`, `causa`, `resumen`, `accion` y `operacion`): `AG002`.
--   6. `aplicar_movimiento_agrupador(movimiento, actor)`: bloquea embarques y compras, compara revisiones, mueve, verifica invariantes y
--      deja los eventos `partir_ingreso` (con la causa y el resumen que arma TypeScript) y los de `compra_eventos` (`asignar_agrupador`
--      en modo paquete, `mover_entregas` en modo embarque).
--   7. Devuelve la salida de `aplicar_movimiento_agrupador` más `creado: { tipo, id, codigo, revision }`. `revision` es la FINAL: la del
--      embarque nuevo después del movimiento, o, en modo paquete, la del embarque origen (los paquetes no tienen revisión propia; la del
--      embarque los cubre).
--   Cualquier `ok: false` de los pasos 3, 4 y 6 → `AG001` con ese motivo → el bloque deshace todo → `{ ok: false, motivo }`.
--
-- MOTIVOS (`ok: false`): los del paso 2 (`no_encontrado`, `agrupador_cambio`, `embarque_no_editable`), los de `guardar_paquete`
-- (`codigo_duplicado`, `codigo_invalido`, `correlativo_agotado`, `responsable_no_asignable`), los de `guardar_embarque`
-- (`salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `viaje_cancelado`, `codigo_duplicado`, `codigo_invalido`,
-- `responsable_no_asignable`, `correlativo_agotado`, `fecha_requerida`) y los de `aplicar_movimiento_agrupador` (`compra_cambio`,
-- `no_pertenece`, `excede_entrega`, `asignacion_con_recepciones`, `max_entregas`, `reparto_sin_vector`, `compra_no_asignable`, …).
-- Lo vinculado a una asignación (recepciones dirigidas de 08e) no se veta aquí (I-2): partir como máximo lo pendiente ya lo deja en el
-- origen, y `agrupador_mover_entregas` es la segunda barrera (`asignacion_con_recepciones` si quedara menos que lo vinculado; R-4).
--
-- LO QUE NO HACE: no calcula repartos de lotes ni pendientes ni el mes (los trae el plan, que arma TypeScript con la versión de M12 de
-- cada línea; un mes que no cuadra lo atrapa la I2 de `aplicar_movimiento_agrupador` con `AG002`). No toca `compra_embarque_validaciones`
-- (la validación de 08f caduca sola al subir la revisión). No suma al contador de reprogramaciones (`agrupador_hitos_resumen`): no cambia
-- fechas del contenedor ni un ingreso de paquete que ya tenía valor (decisión 531, R-23).
--
-- SEGURIDAD: `security invoker`, `search_path` vacío, todo calificado, sin SQL dinámico, `execute` solo para `service_role`. No comprueba
-- el rol de la persona: lo hace el guard de la ruta (`requireUser`, decisión 534). El marcador no es inyectable: solo se acepta en los
-- campos de destino del paso 1, se sustituye por el id que devolvió el alta y cualquier resto da `AG002`; `nuevo.id` está prohibido (con él
-- `guardar_*` EDITARÍA un agrupador existente en vez de crear uno) y `paquete_a_mover` también (movería un paquete entero).
--
-- DESVÍOS RESPECTO DE LA FICHA (menores, más estrictos):
--   (1) La forma rechaza también `id` y `embarque_id` en `nuevo` (ver «Seguridad»); la ficha solo nombra `tipo` y `viaje_id`.
--   (2) La forma exige que `movimiento.embarques` sea exactamente el origen (más, en modo embarque, a lo sumo la entrada "nuevo"): Partir
--       solo toca el origen y el agrupador nuevo. La ficha solo pide que contenga el origen.
--   (3) La forma rechaza `paquete_a_mover` y `paquetes` (no vacíos) antes de crear nada; `aplicar_movimiento_agrupador` ya rechazaba
--       `paquetes` fuera de `cambiar_fecha`/`mover_paquete`, pero tras el alta.
--   (4) La POSCONDICIÓN no va en un bloque `do $$ … $$` (la ficha y la regla del proyecto lo prohíben aquí) sino en un `select` que solo
--       lee el catálogo y falla en voz alta forzando un cast inválido a `integer` con el mensaje del fallo. El texto se arma con una
--       columna del catálogo para que el planificador no lo evalúe como constante (si lo hiciera, fallaría aunque todo esté bien).
--
-- Idempotente: solo `create or replace function`, `revoke`/`grant`/`comment` repetibles, la poscondición (solo lee) y el registro con
-- `on conflict do nothing`. Sin `drop`, `delete`, `update` ni `truncate` A NIVEL DE MIGRACIÓN (dentro de la función sí hay un `update`: la
-- fecha del paquete nuevo). Sin `do $$`. El cuerpo de la función va sin comentarios `--` (se aplica con `execute_sql`): lo que hay que
-- saber está aquí, encima.

-- ===========================================================================================================================================
-- 1. `embarque_partir(p_plan jsonb, p_actor jsonb)`
-- ===========================================================================================================================================
create or replace function public.embarque_partir(p_plan jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(p_actor ->> 'nombre', '');
  v_modo text := p_plan ->> 'modo';
  v_nuevo jsonb := p_plan -> 'nuevo';
  v_mov jsonb := p_plan -> 'movimiento';
  v_origen_txt text := p_plan #>> '{embarque_origen,id}';
  v_origen_id uuid;
  v_origen_rev integer;
  v_n integer;
  v_n_origen integer;
  v_n_nuevo integer;
  v_viaje uuid;
  v_emb public.compra_embarques%rowtype;
  v_fecha date;
  v_alta jsonb;
  v_creado_id uuid;
  v_creado_codigo text;
  v_creado_rev integer;
  v_rev_origen integer;
  v_movs jsonb;
  v_embs jsonb;
  v_res jsonb;
begin
  if v_modo is null or v_modo not in ('paquete', 'embarque') then
    raise exception 'plan invalido: modo desconocido' using errcode = 'AG002';
  end if;
  if v_origen_txt is null or v_origen_txt !~* v_re
     or jsonb_typeof(p_plan #> '{embarque_origen,revision}') is distinct from 'number' then
    raise exception 'plan invalido: embarque_origen sin id o revision' using errcode = 'AG002';
  end if;
  v_origen_id := v_origen_txt::uuid;
  v_origen_rev := (p_plan #>> '{embarque_origen,revision}')::integer;

  if jsonb_typeof(v_nuevo) is distinct from 'object' then
    raise exception 'plan invalido: nuevo debe ser un objeto' using errcode = 'AG002';
  end if;
  if v_nuevo ?| array['tipo', 'viaje_id', 'id', 'embarque_id'] then
    raise exception 'plan invalido: nuevo no admite tipo, viaje_id, id ni embarque_id' using errcode = 'AG002';
  end if;
  if v_modo = 'paquete' and nullif(v_nuevo ->> 'fecha_ingreso_estimada', '') is null then
    raise exception 'plan invalido: el paquete nuevo necesita fecha_ingreso_estimada' using errcode = 'AG002';
  end if;

  if jsonb_typeof(v_mov) is distinct from 'object' then
    raise exception 'plan invalido: movimiento debe ser un objeto' using errcode = 'AG002';
  end if;
  if (v_mov ->> 'operacion') is distinct from (case v_modo when 'paquete' then 'mover_a_paquete' else 'pasar_pendientes' end) then
    raise exception 'plan invalido: la operacion no corresponde al modo' using errcode = 'AG002';
  end if;
  if (v_mov ->> 'accion') is distinct from 'partir_ingreso' then
    raise exception 'plan invalido: la accion debe ser partir_ingreso' using errcode = 'AG002';
  end if;
  if coalesce(jsonb_typeof(v_mov -> 'paquete_a_mover'), 'null') <> 'null'
     or (jsonb_typeof(v_mov -> 'paquetes') = 'array' and jsonb_array_length(v_mov -> 'paquetes') > 0)
     or coalesce(jsonb_typeof(v_mov -> 'paquetes'), 'null') not in ('null', 'array') then
    raise exception 'plan invalido: partir no admite paquete_a_mover ni paquetes' using errcode = 'AG002';
  end if;
  if jsonb_typeof(v_mov -> 'movimientos') is distinct from 'array' or jsonb_array_length(v_mov -> 'movimientos') = 0 then
    raise exception 'plan invalido: sin movimientos' using errcode = 'AG002';
  end if;
  select count(*) into v_n
    from jsonb_array_elements(v_mov -> 'movimientos') m
   where jsonb_typeof(m -> 'destino') is distinct from 'object'
      or (v_modo = 'paquete'
          and ((m #>> '{destino,paquete_id}') is distinct from 'nuevo'
               or not coalesce(case when (m #>> '{destino,embarque_id}') ~* v_re
                                    then (m #>> '{destino,embarque_id}')::uuid = v_origen_id end, false)))
      or (v_modo = 'embarque'
          and ((m #>> '{destino,embarque_id}') is distinct from 'nuevo'
               or nullif(m #>> '{destino,paquete_id}', '') is not null));
  if v_n > 0 then
    raise exception 'plan invalido: un destino no lleva el marcador del agrupador nuevo' using errcode = 'AG002';
  end if;
  if jsonb_typeof(v_mov -> 'embarques') is distinct from 'array' then
    raise exception 'plan invalido: sin embarques' using errcode = 'AG002';
  end if;
  select count(*),
         count(*) filter (where e ->> 'id' = 'nuevo'),
         count(*) filter (where coalesce(case when (e ->> 'id') ~* v_re then (e ->> 'id')::uuid = v_origen_id end, false))
    into v_n, v_n_nuevo, v_n_origen
    from jsonb_array_elements(v_mov -> 'embarques') e;
  if v_n_origen <> 1
     or v_n <> v_n_origen + v_n_nuevo
     or v_n_nuevo > (case v_modo when 'embarque' then 1 else 0 end) then
    raise exception 'plan invalido: embarques debe ser el origen (y, en modo embarque, el nuevo)' using errcode = 'AG002';
  end if;

  begin
    select e.viaje_id into v_viaje from public.compra_embarques e where e.id = v_origen_id;
    if not found then
      raise exception 'no_encontrado' using errcode = 'AG001';
    end if;
    if v_modo = 'embarque' and v_viaje is not null then
      perform 1 from public.compra_viajes v where v.id = v_viaje for no key update;
    end if;
    select * into v_emb from public.compra_embarques e where e.id = v_origen_id for no key update;
    if not found then
      raise exception 'no_encontrado' using errcode = 'AG001';
    end if;
    if v_emb.viaje_id is distinct from v_viaje or v_emb.revision <> v_origen_rev then
      raise exception 'agrupador_cambio' using errcode = 'AG001';
    end if;
    if v_emb.estado not in ('planificado', 'en_transito') then
      raise exception 'embarque_no_editable' using errcode = 'AG001';
    end if;

    if v_modo = 'paquete' then
      v_fecha := (v_nuevo ->> 'fecha_ingreso_estimada')::date;
      v_alta := public.guardar_paquete(
        (v_nuevo - 'fecha_ingreso_estimada') || jsonb_build_object('embarque_id', v_origen_id),
        v_origen_rev,
        p_actor
      );
      if not coalesce((v_alta ->> 'ok')::boolean, false) then
        raise exception using errcode = 'AG001', message = coalesce(nullif(v_alta ->> 'motivo', ''), 'alta_rechazada');
      end if;
      v_creado_id := (v_alta ->> 'paquete_id')::uuid;
      v_creado_codigo := v_alta ->> 'codigo';
      v_rev_origen := (v_alta ->> 'embarque_revision')::integer;

      update public.compra_paquetes
         set fecha_ingreso_estimada = v_fecha,
             updated_by_id = v_perfil,
             updated_by_nombre = v_nombre_actor
       where id = v_creado_id;

      select jsonb_agg(jsonb_set(m, '{destino,paquete_id}', to_jsonb(v_creado_id::text)) order by o)
        into v_movs
        from jsonb_array_elements(v_mov -> 'movimientos') with ordinality as t(m, o);
      select jsonb_agg(jsonb_set(e, '{revision}', to_jsonb(v_rev_origen)) order by o)
        into v_embs
        from jsonb_array_elements(v_mov -> 'embarques') with ordinality as t(e, o);
    else
      v_alta := public.guardar_embarque(
        v_nuevo || jsonb_build_object('tipo', v_emb.tipo, 'viaje_id', v_emb.viaje_id),
        null,
        p_actor
      );
      if not coalesce((v_alta ->> 'ok')::boolean, false) then
        raise exception using errcode = 'AG001', message = coalesce(nullif(v_alta ->> 'motivo', ''), 'alta_rechazada');
      end if;
      v_creado_id := (v_alta ->> 'embarque_id')::uuid;
      v_creado_codigo := v_alta ->> 'codigo';
      v_creado_rev := (v_alta ->> 'revision')::integer;

      select jsonb_agg(jsonb_set(m, '{destino,embarque_id}', to_jsonb(v_creado_id::text)) order by o)
        into v_movs
        from jsonb_array_elements(v_mov -> 'movimientos') with ordinality as t(m, o);
      select coalesce(jsonb_agg(e order by o) filter (where e ->> 'id' is distinct from 'nuevo'), '[]'::jsonb)
             || jsonb_build_array(jsonb_build_object('id', v_creado_id, 'revision', v_creado_rev))
        into v_embs
        from jsonb_array_elements(v_mov -> 'embarques') with ordinality as t(e, o);
    end if;

    v_mov := v_mov || jsonb_build_object('movimientos', v_movs, 'embarques', v_embs);
    if jsonb_path_exists(v_mov - array['motivo', 'causa', 'resumen', 'accion', 'operacion'], '$.** ? (@ == "nuevo")') then
      raise exception 'plan invalido: queda el marcador del agrupador nuevo despues de sustituirlo' using errcode = 'AG002';
    end if;

    v_res := public.aplicar_movimiento_agrupador(v_mov, p_actor);
    if not coalesce((v_res ->> 'ok')::boolean, false) then
      raise exception using errcode = 'AG001', message = coalesce(nullif(v_res ->> 'motivo', ''), 'movimiento_rechazado');
    end if;

    select (x ->> 'revision')::integer into v_creado_rev
      from jsonb_array_elements(v_res -> 'embarques') x
     where (x ->> 'id')::uuid = case v_modo when 'paquete' then v_origen_id else v_creado_id end;

    return v_res || jsonb_build_object(
      'creado', jsonb_build_object('tipo', v_modo, 'id', v_creado_id, 'codigo', v_creado_codigo, 'revision', v_creado_rev)
    );
  exception
    when sqlstate 'AG001' then
      return jsonb_build_object('ok', false, 'motivo', sqlerrm);
  end;
end;
$$;

revoke execute on function public.embarque_partir(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.embarque_partir(jsonb, jsonb) to service_role;

comment on function public.embarque_partir(jsonb, jsonb) is
  'M8 08m (0063, 08M1): parte el ingreso de un embarque, todo o nada. modo paquete: guardar_paquete en el mismo embarque, fija su fecha_ingreso_estimada y aplicar_movimiento_agrupador(mover_a_paquete, accion partir_ingreso). modo embarque: guardar_embarque con tipo y viaje_id del origen (nace planificado) y aplicar_movimiento_agrupador(pasar_pendientes, accion partir_ingreso). El plan trae el marcador "nuevo" en los destinos; se sustituye por el id creado (jsonb_set). Candados: viaje del origen (modo embarque) -> origen (for no key update, revision comparada bajo candado) -> consultivo del correlativo -> compras. Forma invalida: AG002 (se propaga). Cualquier ok:false de los pasos: AG001 y el bloque propio deshace todo (agrupador, evento crear, codigo, fecha) -> { ok: false, motivo }. Devuelve la salida de aplicar_movimiento_agrupador mas creado { tipo, id, codigo, revision final }. No suma reprogramaciones. Solo service_role.';

-- ===========================================================================================================================================
-- 2. Poscondición (solo lee; falla en voz alta). Sin `do $$`: ver el desvío (4) de la cabecera.
-- ===========================================================================================================================================
-- Si la función no existe, el cast a `regprocedure` ya falla. Si existe pero no es `security invoker` con `search_path` vacío, o la
-- ejecutan PUBLIC, anon o authenticated, o no la ejecuta service_role, el `select` devuelve una fila y el cast del mensaje a `integer`
-- aborta con «invalid input syntax for type integer: "0063 poscondicion: …"».
select ('0063 poscondicion: ' || p.oid::regprocedure::text
        || ' debe ser security invoker con search_path vacio, ejecutable solo por service_role (no PUBLIC, anon ni authenticated)')::integer
  from pg_catalog.pg_proc p
 where p.oid = 'public.embarque_partir(jsonb, jsonb)'::regprocedure
   and (p.prosecdef
        or p.proconfig is distinct from array['search_path=""']
        or p.prorettype <> 'jsonb'::regtype
        or exists (select 1 from pg_catalog.aclexplode(p.proacl) x where x.grantee = 0 and x.privilege_type = 'EXECUTE')
        or exists (select 1 from pg_catalog.pg_roles r
                    where r.rolname in ('anon', 'authenticated')
                      and pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE'))
        or exists (select 1 from pg_catalog.pg_roles r
                    where r.rolname = 'service_role'
                      and not pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE')));

-- ===========================================================================================================================================
-- 3. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0063_partir_embarque', 'M8 08m E2 (08M1): embarque_partir, todo o nada: guardar_paquete (fija el ingreso) o guardar_embarque (tipo y viaje del origen, planificado) y aplicar_movimiento_agrupador con accion partir_ingreso; marcador "nuevo" sustituido con jsonb_set; candados viaje -> origen -> consultivo -> compras; AG001 deshace todo, AG002 se propaga')
on conflict (nombre) do nothing;
