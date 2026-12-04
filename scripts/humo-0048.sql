-- Humo SQL de la migración 0048 (validación de embarques contra «Por recibir»; ficha docs/modulos/08f-tarjetas-de-embarques.md §3).
-- Cubre las reglas de base de datos de la ficha (§6):
--   * estructura (solo lectura, vale también contra Vector2): tabla, columnas, `check`, índices (el único parcial de la abierta), triggers,
--     RLS activo sin políticas, privilegios exactos de la tabla, las dos funciones y el trigger (firma, security invoker, search_path vacío,
--     execute solo para service_role, sin `--` en el cuerpo, un `for no key update` y ninguna escritura en `compra_embarques`), registro;
--   * R-6: una sola validación abierta por embarque (validar de nuevo cierra la anterior como `reemplazada`; el índice único frena una
--     segunda abierta escrita a mano);
--   * R-7: validar exige la `revision` vigente y un embarque no cancelado, y NO toca la fila del embarque (ni `revision`, ni `updated_at`,
--     ni `updated_by_*`, ni su `ctid`);
--   * R-8: quitar exige que la abierta sea la indicada; cada validación y cada retiro dejan su evento con actor; quitar vale en un embarque
--     cancelado;
--   * R-9: casi inmutabilidad: `update` de `validado_huella`, de la nota, un segundo cierre, `delete` y `truncate` fallan para
--     `service_role` y para el dueño; el `set null` por borrado de perfil pasa.
-- Lo que es de TypeScript (huella, vigencia, estado de la tarjeta, guards R-10) lo prueban sus pruebas de vitest; la concurrencia (dos
-- validaciones a la vez se serializan en el candado del embarque) no se puede probar en una sola transacción.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), desde la raíz del repositorio:
--   1. bash scripts/validar-migraciones-local.sh          (crea la base con todas las migraciones, dos veces)
--   2. bash scripts/correr-humos.sh scripts/humo-0048.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y una línea `fallos = 0`; cualquier `ok = f` es un fallo.
--
-- Las funciones se llaman con `set local role service_role` (la API corre con ese rol). Todo va dentro de UNA transacción que termina
-- en `rollback`: no deja nada escrito. Datos inventados (embarques 261101 y 261102; planner P, admin A). Contra Vector2 solo vale la
-- sección 1 (por SELECT).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table snap (k text primary key, v text);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 48 ' || n) $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.sn(n text) returns text language sql as $f$ select v from snap where snap.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?')) from res where res.k = $1 $f$;
create or replace function pg_temp.vid(n text) returns uuid language sql as $f$ select (v ->> 'validacion_id')::uuid from res where res.k = $1 $f$;
create or replace function pg_temp.erev(e uuid) returns integer language sql as $f$ select revision from public.compra_embarques where id = e $f$;
create or replace function pg_temp.nval(e uuid) returns integer language sql as $f$
  select count(*)::integer from public.compra_embarque_validaciones where embarque_id = e $f$;
create or replace function pg_temp.nabiertas(e uuid) returns integer language sql as $f$
  select count(*)::integer from public.compra_embarque_validaciones where embarque_id = e and fin_at is null $f$;
create or replace function pg_temp.naev(e uuid, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_agrupador_eventos where embarque_id = e and accion = acc $f$;
create or replace function pg_temp.ultev(e uuid, acc text) returns public.compra_agrupador_eventos language sql as $f$
  select * from public.compra_agrupador_eventos where embarque_id = e and accion = acc order by created_at desc, id desc limit 1 $f$;
create or replace function pg_temp.val(v uuid) returns public.compra_embarque_validaciones language sql as $f$
  select * from public.compra_embarque_validaciones where id = v $f$;
-- Fila completa del embarque, con su ctid: si cambia, alguien escribió en `compra_embarques`.
create or replace function pg_temp.fila_emb(e uuid) returns text language sql as $f$
  select b.ctid::text || '|' || to_jsonb(b)::text from public.compra_embarques b where b.id = e $f$;
create or replace function pg_temp.h(n integer) returns text language sql as $f$ select md5('humo 48 ' || n) $f$;

create or replace function pg_temp.r_val(e uuid, rev integer, huella text, u integer, resumen jsonb, nota text, a integer) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.embarque_validar(e, rev, huella, u, resumen, nota, pg_temp.act(a));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_qui(e uuid, val uuid, a integer) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.embarque_quitar_validacion(e, val, pg_temp.act(a));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ce(i uuid, ac text, rev integer, mo text, a integer) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cambiar_estado_agrupador('embarque', i, ac, rev, mo, pg_temp.act(a));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
-- Ejecuta `t` con el rol dado (o el dueño si es nulo) y devuelve el SQLSTATE del error, o 'ok' si no falló.
create or replace function pg_temp.estado(t text, rol text default 'service_role') returns text language plpgsql as $f$
begin
  if rol is not null then
    execute format('set local role %I', rol);
  end if;
  execute t;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura: también vale contra Vector2]
-- ---------------------------------------------------------------------------------------------------------------------
create temp table funcs (nombre text primary key, firma text, no_key integer);
insert into funcs values
  ('embarque_validar', 'p_embarque_id uuid, p_revision integer, p_huella text, p_unidades integer, p_resumen jsonb, p_nota text, p_actor jsonb', 1),
  ('embarque_quitar_validacion', 'p_embarque_id uuid, p_validacion_id uuid, p_actor jsonb', 1);

insert into r (caso, ok) values
  ('compra_embarque_validaciones: 16 columnas con su tipo y nulidad (ficha 3.1)',
    (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'compra_embarque_validaciones'
        and (column_name, data_type, is_nullable) in (
          ('id', 'uuid', 'NO'), ('embarque_id', 'uuid', 'NO'), ('validado_revision', 'integer', 'NO'), ('validado_huella', 'text', 'NO'),
          ('unidades_por_ingresar', 'integer', 'NO'), ('resumen', 'jsonb', 'NO'), ('nota', 'text', 'YES'), ('validado_por_id', 'uuid', 'YES'),
          ('validado_por_nombre', 'text', 'NO'), ('fin', 'text', 'YES'), ('fin_at', 'timestamp with time zone', 'YES'), ('fin_por_id', 'uuid', 'YES'),
          ('fin_por_nombre', 'text', 'YES'), ('activo', 'boolean', 'NO'), ('created_at', 'timestamp with time zone', 'NO'),
          ('updated_at', 'timestamp with time zone', 'NO'))) = 16
    and (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'compra_embarque_validaciones') = 16),
  ('check: revision >= 0, huella md5 hex, unidades >= 0, resumen array, nota <= 200, (fin nulo) = (fin_at nulo), sin fin no hay fin_por',
    (select count(*) from pg_constraint where conrelid = 'public.compra_embarque_validaciones'::regclass and contype = 'c'
        and conname in ('compra_embarque_validaciones_revision_check', 'compra_embarque_validaciones_huella_check',
                        'compra_embarque_validaciones_unidades_check', 'compra_embarque_validaciones_resumen_check',
                        'compra_embarque_validaciones_nota_len_check', 'compra_embarque_validaciones_fin_check',
                        'compra_embarque_validaciones_fin_por_check')) = 7),
  ('FK: embarque restrict; validado_por y fin_por a perfiles set null',
    (select confdeltype = 'r' and confrelid = 'public.compra_embarques'::regclass from pg_constraint where conname = 'compra_embarque_validaciones_embarque_id_fkey')
    and (select count(*) from pg_constraint where conname in ('compra_embarque_validaciones_validado_por_id_fkey', 'compra_embarque_validaciones_fin_por_id_fkey')
           and confdeltype = 'n' and confrelid = 'public.perfiles'::regclass) = 2),
  ('indices: (embarque_id, created_at desc), unico parcial de la abierta (embarque_id) where fin_at is null, validado_por_id y fin_por_id',
    (select indexdef like '%(embarque_id, created_at DESC)%' from pg_indexes where indexname = 'compra_embarque_validaciones_embarque_created_idx')
    and (select indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%(embarque_id) WHERE (fin_at IS NULL)%'
           from pg_indexes where indexname = 'compra_embarque_validaciones_abierta_uidx')
    and exists (select 1 from pg_indexes where indexname = 'compra_embarque_validaciones_validado_por_id_idx')
    and exists (select 1 from pg_indexes where indexname = 'compra_embarque_validaciones_fin_por_id_idx')),
  ('triggers: inmutable (before update or delete, fila), sin_vaciado (before truncate, sentencia) y set_updated_at',
    (select count(*) from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where t.tgrelid = 'public.compra_embarque_validaciones'::regclass and not t.tgisinternal
        and ((t.tgname = 'compra_embarque_validaciones_inmutable' and p.proname = 'tg_compra_embarque_validacion_inmutable' and t.tgtype = 1 + 2 + 8 + 16)
          or (t.tgname = 'compra_embarque_validaciones_sin_vaciado' and p.proname = 'tg_compra_embarque_validacion_inmutable' and t.tgtype = 2 + 32)
          or (t.tgname = 'set_updated_at' and p.proname = 'tg_set_updated_at'))) = 3),
  ('RLS activo y sin politicas',
    (select relrowsecurity from pg_class where oid = 'public.compra_embarque_validaciones'::regclass)
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'compra_embarque_validaciones')),
  ('privilegios: service_role select, insert y update (sin delete, truncate, trigger ni references); anon y authenticated nada',
    has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'select')
    and has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'insert')
    and has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'update')
    and not has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'delete')
    and not has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'truncate')
    and not has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'trigger')
    and not has_table_privilege('service_role', 'public.compra_embarque_validaciones', 'references')
    and not exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'compra_embarque_validaciones'
                     and grantee in ('anon', 'authenticated', 'PUBLIC'))),
  ('las 2 funciones existen con su firma y devuelven jsonb',
    (select count(*) from funcs f join pg_proc p on p.proname = f.nombre and pg_get_function_identity_arguments(p.oid) = f.firma
       join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public' where p.prorettype = 'jsonb'::regtype) = 2),
  ('las 2 funciones y el trigger: security invoker, search_path vacio y execute solo para service_role',
    (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public'
      where p.proname in ('embarque_validar', 'embarque_quitar_validacion', 'tg_compra_embarque_validacion_inmutable')
        and not p.prosecdef
        and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
        and not has_function_privilege('anon', p.oid, 'execute')
        and not has_function_privilege('authenticated', p.oid, 'execute')
        and not has_function_privilege('public', p.oid, 'execute')
        and has_function_privilege('service_role', p.oid, 'execute')) = 3),
  ('los cuerpos no tienen comentarios -- (el SQL Editor los parsea mal)',
    (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public'
      where p.proname in ('embarque_validar', 'embarque_quitar_validacion', 'tg_compra_embarque_validacion_inmutable')
        and p.prosrc like '%--%') = 0),
  ('candado: un `for no key update` del embarque en cada funcion y ninguna escribe en compra_embarques (R-7)',
    (select count(*) from funcs f join pg_proc p on p.proname = f.nombre join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public'
      where (select count(*) from regexp_matches(p.prosrc, 'from public\.compra_embarques where id = p_embarque_id for no key update', 'g')) = f.no_key
        and p.prosrc not like '%update public.compra_embarques%') = 2),
  ('la 0048 quedo registrada en migraciones_aplicadas',
    exists (select 1 from public.migraciones_aplicadas where nombre = '0048_validacion_embarques'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture: perfiles (P planner, A admin, X e Y para el borrado), cuatro embarques
-- ---------------------------------------------------------------------------------------------------------------------
-- E1 261101 (en tránsito, revisión 3; `updated_at` y `updated_by_*` antiguos para ver que validar no los mueve), E2 261102 (cancelado),
-- E3 261103 (vacío, se valida y después se cancela), E4 261104 (para el borrado de perfiles).
insert into auth.users (id, email) values
  (pg_temp.id(1), 'humo48p@example.invalid'), (pg_temp.id(2), 'humo48a@example.invalid'),
  (pg_temp.id(3), 'humo48x@example.invalid'), (pg_temp.id(4), 'humo48y@example.invalid');
insert into perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'humo48p@example.invalid', 'Humo 48 1', 'planner', true),
  (pg_temp.id(2), 'humo48a@example.invalid', 'Humo 48 2', 'admin', true),
  (pg_temp.id(3), 'humo48x@example.invalid', 'Humo 48 3', 'planner', true),
  (pg_temp.id(4), 'humo48y@example.invalid', 'Humo 48 4', 'planner', true);
insert into compra_embarques (id, codigo, nombre, tipo, fecha_llegada_estimada, estado, revision, updated_by_id, updated_by_nombre, created_at, updated_at) values
  (pg_temp.id(101), '261101', 'Contenedor Norte H48', 'importacion', date '2026-03-12', 'en_transito', 3, pg_temp.id(2), 'Humo 48 2',
   timestamptz '2026-01-01 10:00-05', timestamptz '2026-02-01 10:00-05'),
  (pg_temp.id(102), '261102', 'Contenedor Lima H48', 'local', date '2026-11-20', 'cancelado', 2, null, null, now(), now()),
  (pg_temp.id(103), '261103', 'Contenedor Vacio H48', 'importacion', date '2027-01-15', 'planificado', 0, null, null, now(), now()),
  (pg_temp.id(104), '261104', 'Contenedor Perfiles H48', 'importacion', date '2027-02-15', 'planificado', 0, null, null, now(), now());
insert into snap values ('e1', pg_temp.fila_emb(pg_temp.id(101)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Validar (R-7, R-8)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('v1', pg_temp.r_val(pg_temp.id(101), 3, pg_temp.h(1), 12400,
         '[{"mes": "2027-04", "unidades": 2400}, {"mes": "2027-03", "unidades": 10000}]'::jsonb, '  Cuadra con Por recibir  ', 1));
insert into r (caso, ok) values
  ('V1: validar con la revision vigente devuelve ok y validacion_id', pg_temp.good('v1') and pg_temp.vid('v1') is not null and pg_temp.rk('v1') ? 'reemplazada_id'),
  ('V1: la fila guarda revision, huella, unidades, resumen, nota recortada y actor; queda abierta y activa',
    (select v.embarque_id = pg_temp.id(101) and v.validado_revision = 3 and v.validado_huella = pg_temp.h(1) and v.unidades_por_ingresar = 12400
        and jsonb_array_length(v.resumen) = 2 and v.nota = 'Cuadra con Por recibir' and v.validado_por_id = pg_temp.id(1)
        and v.validado_por_nombre = 'Humo 48 1' and v.fin is null and v.fin_at is null and v.fin_por_id is null and v.activo
       from pg_temp.val(pg_temp.vid('v1')) v)),
  ('V1 (R-8): un evento validar con actor, motivo = nota, antes nulo y despues { validacion_id, revision, huella, unidades, resumen }',
    pg_temp.naev(pg_temp.id(101), 'validar') = 1
    and (select e.perfil_id = pg_temp.id(1) and e.usuario_nombre = 'Humo 48 1' and e.motivo = 'Cuadra con Por recibir' and e.antes is null
            and e.despues ->> 'validacion_id' = pg_temp.vid('v1')::text and (e.despues ->> 'revision')::integer = 3
            and e.despues ->> 'huella' = pg_temp.h(1) and (e.despues ->> 'unidades')::integer = 12400 and jsonb_array_length(e.despues -> 'resumen') = 2
            and e.viaje_id is null and e.paquete_id is null
           from pg_temp.ultev(pg_temp.id(101), 'validar') e)),
  ('V1: resumen del evento «Validado: 12.400 u por ingresar (mar-2027 y abr-2027)» (meses ordenados aunque lleguen desordenados)',
    (select e.resumen from pg_temp.ultev(pg_temp.id(101), 'validar') e) = 'Validado: 12.400 u por ingresar (mar-2027 y abr-2027)'),
  ('V1 (R-7): validar no escribe en compra_embarques: misma fila (ctid, revision 3, updated_at y updated_by_* antiguos)',
    pg_temp.fila_emb(pg_temp.id(101)) = pg_temp.sn('e1') and pg_temp.erev(pg_temp.id(101)) = 3);

insert into res values
  ('v_rev', pg_temp.r_val(pg_temp.id(101), 2, pg_temp.h(2), 1, '[]'::jsonb, null, 1)),
  ('v_revnula', pg_temp.r_val(pg_temp.id(101), null, pg_temp.h(2), 1, '[]'::jsonb, null, 1)),
  ('v_nf', pg_temp.r_val(pg_temp.id(999), 0, pg_temp.h(2), 1, '[]'::jsonb, null, 1)),
  ('v_canc', pg_temp.r_val(pg_temp.id(102), 2, pg_temp.h(2), 1, '[]'::jsonb, null, 1)),
  ('v_canc_rev', pg_temp.r_val(pg_temp.id(102), 1, pg_temp.h(2), 1, '[]'::jsonb, null, 1));
insert into r (caso, ok) values
  ('V2 (R-7): revision vieja o nula -> agrupador_cambio', pg_temp.mot('v_rev') = 'agrupador_cambio' and pg_temp.mot('v_revnula') = 'agrupador_cambio'),
  ('V3: embarque inexistente -> no_encontrado', pg_temp.mot('v_nf') = 'no_encontrado'),
  ('V4 (R-7): embarque cancelado con su revision -> no_editable; con revision vieja, agrupador_cambio (primero la revision)',
    pg_temp.mot('v_canc') = 'no_editable' and pg_temp.mot('v_canc_rev') = 'agrupador_cambio'),
  ('V2-V4: los rechazos no escriben nada (sigue una validacion en E1, ninguna en E2, un solo evento validar)',
    pg_temp.nval(pg_temp.id(101)) = 1 and pg_temp.nval(pg_temp.id(102)) = 0 and pg_temp.naev(pg_temp.id(101), 'validar') = 1
    and pg_temp.naev(pg_temp.id(102), 'validar') = 0 and pg_temp.fila_emb(pg_temp.id(101)) = pg_temp.sn('e1'));

insert into res values
  ('v_huella', pg_temp.r_val(pg_temp.id(101), 3, upper(pg_temp.h(3)), 1, '[]'::jsonb, null, 1)),
  ('v_neg', pg_temp.r_val(pg_temp.id(101), 3, pg_temp.h(3), -1, '[]'::jsonb, null, 1)),
  ('v_nota', pg_temp.r_val(pg_temp.id(101), 3, pg_temp.h(3), 1, '[]'::jsonb, repeat('n', 201), 1)),
  ('v_resobj', pg_temp.r_val(pg_temp.id(101), 3, pg_temp.h(3), 1, '{}'::jsonb, null, 1));
insert into r (caso, ok) values
  ('V5: entradas fuera de forma (huella en mayusculas, unidades negativas, nota de 201, resumen no array) fallan con check_violation y no dejan nada',
    pg_temp.rk('v_huella') ->> 'error' = '23514' and pg_temp.rk('v_neg') ->> 'error' = '23514'
    and pg_temp.rk('v_nota') ->> 'error' = '23514' and pg_temp.rk('v_resobj') ->> 'error' = '23514'
    and pg_temp.nval(pg_temp.id(101)) = 1 and pg_temp.nabiertas(pg_temp.id(101)) = 1
    and (select fin_at is null from pg_temp.val(pg_temp.vid('v1'))) and pg_temp.naev(pg_temp.id(101), 'validar') = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Volver a validar (R-6)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('v2', pg_temp.r_val(pg_temp.id(101), 3, pg_temp.h(4), 0, '[]'::jsonb, '', 2));
insert into r (caso, ok) values
  ('V6 (R-6): volver a validar cierra la anterior como reemplazada (fin_at, fin_por = quien revalida) y deja UNA abierta',
    pg_temp.good('v2') and (pg_temp.rk('v2') ->> 'reemplazada_id')::uuid = pg_temp.vid('v1')
    and (select v.fin = 'reemplazada' and v.fin_at is not null and v.fin_por_id = pg_temp.id(2) and v.fin_por_nombre = 'Humo 48 2'
                and v.validado_huella = pg_temp.h(1) and v.nota = 'Cuadra con Por recibir'
           from pg_temp.val(pg_temp.vid('v1')) v)
    and pg_temp.nval(pg_temp.id(101)) = 2 and pg_temp.nabiertas(pg_temp.id(101)) = 1
    and (select fin_at is null and nota is null and validado_por_id = pg_temp.id(2) from pg_temp.val(pg_temp.vid('v2')))),
  ('V6 (R-8): el evento de la revalidacion lleva en antes la reemplazada y su resumen es «Validado: sin unidades por ingresar»',
    pg_temp.naev(pg_temp.id(101), 'validar') = 2
    and (select e.antes ->> 'validacion_id' = pg_temp.vid('v1')::text and e.antes ->> 'huella' = pg_temp.h(1)
            and e.despues ->> 'validacion_id' = pg_temp.vid('v2')::text and e.resumen = 'Validado: sin unidades por ingresar'
            and e.motivo is null and e.perfil_id = pg_temp.id(2)
           from public.compra_agrupador_eventos e
          where e.embarque_id = pg_temp.id(101) and e.accion = 'validar' and e.despues ->> 'validacion_id' = pg_temp.vid('v2')::text)),
  ('V6 (R-7): revalidar tampoco toca compra_embarques', pg_temp.fila_emb(pg_temp.id(101)) = pg_temp.sn('e1'));

insert into r (caso, ok) values
  ('V7 (R-6): una segunda validacion abierta escrita a mano choca con el indice unico parcial (23505)',
    pg_temp.estado(format($q$insert into public.compra_embarque_validaciones (embarque_id, validado_revision, validado_huella, unidades_por_ingresar, validado_por_nombre)
                              values (%L, 3, %L, 0, 'a mano')$q$, pg_temp.id(101), pg_temp.h(5))) = '23505'
    and pg_temp.nabiertas(pg_temp.id(101)) = 1);

-- Formato del resumen: tres meses (coma e «y»), miles con punto, septiembre como «set», un mes repetido no se duplica.
insert into res values ('v_fmt', pg_temp.r_val(pg_temp.id(104), 0, pg_temp.h(6), 1234567,
  '[{"mes": "2027-09", "unidades": 4567}, {"mes": "2027-01", "unidades": 1000000}, {"mes": "2027-02", "unidades": 230000}, {"mes": "2027-01", "unidades": 0}]'::jsonb, null, 3));
insert into r (caso, ok) values
  ('V8: resumen «Validado: 1.234.567 u por ingresar (ene-2027, feb-2027 y set-2027)»',
    pg_temp.good('v_fmt')
    and (select e.resumen from pg_temp.ultev(pg_temp.id(104), 'validar') e) = 'Validado: 1.234.567 u por ingresar (ene-2027, feb-2027 y set-2027)');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Quitar (R-8)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('q_vieja', pg_temp.r_qui(pg_temp.id(101), pg_temp.vid('v1'), 1)),
  ('q_otra', pg_temp.r_qui(pg_temp.id(101), pg_temp.id(777), 1)),
  ('q_nula', pg_temp.r_qui(pg_temp.id(101), null, 1)),
  ('q_nf', pg_temp.r_qui(pg_temp.id(999), pg_temp.vid('v2'), 1));
insert into r (caso, ok) values
  ('Q1: quitar con el id de una ya reemplazada, uno ajeno o nulo -> validacion_cambio; embarque inexistente -> no_encontrado; nada cambia',
    pg_temp.mot('q_vieja') = 'validacion_cambio' and pg_temp.mot('q_otra') = 'validacion_cambio' and pg_temp.mot('q_nula') = 'validacion_cambio'
    and pg_temp.mot('q_nf') = 'no_encontrado'
    and (select fin_at is null from pg_temp.val(pg_temp.vid('v2'))) and pg_temp.naev(pg_temp.id(101), 'quitar_validacion') = 0);

insert into res values ('q1', pg_temp.r_qui(pg_temp.id(101), pg_temp.vid('v2'), 1));
insert into r (caso, ok) values
  ('Q2: quitar la abierta la cierra como quitada (fin_at, fin_por = quien quita) y no queda ninguna abierta',
    pg_temp.good('q1') and (pg_temp.rk('q1') ->> 'validacion_id')::uuid = pg_temp.vid('v2')
    and (select v.fin = 'quitada' and v.fin_at is not null and v.fin_por_id = pg_temp.id(1) and v.fin_por_nombre = 'Humo 48 1'
           from pg_temp.val(pg_temp.vid('v2')) v)
    and pg_temp.nabiertas(pg_temp.id(101)) = 0 and pg_temp.nval(pg_temp.id(101)) = 2),
  ('Q2 (R-8): evento quitar_validacion con actor, antes = la quitada, despues { validacion_id, fin: quitada } y resumen con quien la hizo',
    pg_temp.naev(pg_temp.id(101), 'quitar_validacion') = 1
    and (select e.perfil_id = pg_temp.id(1) and e.usuario_nombre = 'Humo 48 1'
            and e.antes ->> 'validacion_id' = pg_temp.vid('v2')::text and e.antes ->> 'huella' = pg_temp.h(4)
            and e.despues = jsonb_build_object('validacion_id', pg_temp.vid('v2'), 'fin', 'quitada')
            and e.resumen like 'Validación quitada (la hizo Humo 48 2 el %/%/____)'
           from pg_temp.ultev(pg_temp.id(101), 'quitar_validacion') e)),
  ('Q2 (R-7): quitar no toca compra_embarques', pg_temp.fila_emb(pg_temp.id(101)) = pg_temp.sn('e1'));

insert into res values ('q2', pg_temp.r_qui(pg_temp.id(101), pg_temp.vid('v2'), 1));
insert into r (caso, ok) values
  ('Q3: quitar otra vez (no hay abierta) -> sin_validacion, sin evento nuevo',
    pg_temp.mot('q2') = 'sin_validacion' and pg_temp.naev(pg_temp.id(101), 'quitar_validacion') = 1);

-- E3: se valida vacío (0 u) y después se cancela con la función de la API: no se puede revalidar, pero sí quitar.
insert into res values ('v3', pg_temp.r_val(pg_temp.id(103), 0, pg_temp.h(7), 0, '[]'::jsonb, 'no trae nada', 2));
insert into res values ('c3', pg_temp.r_ce(pg_temp.id(103), 'cancelar', 0, 'humo 48', 2));
insert into res values
  ('v3_canc', pg_temp.r_val(pg_temp.id(103), 1, pg_temp.h(8), 0, '[]'::jsonb, null, 2)),
  ('q3', pg_temp.r_qui(pg_temp.id(103), pg_temp.vid('v3'), 2));
insert into r (caso, ok) values
  ('Q4: un embarque validado y luego cancelado no se revalida (no_editable) pero su validacion se puede quitar',
    pg_temp.good('v3') and pg_temp.good('c3')
    and (select estado from public.compra_embarques where id = pg_temp.id(103)) = 'cancelado'
    and pg_temp.mot('v3_canc') = 'no_editable' and pg_temp.good('q3')
    and (select fin = 'quitada' from pg_temp.val(pg_temp.vid('v3'))) and pg_temp.nabiertas(pg_temp.id(103)) = 0
    and pg_temp.naev(pg_temp.id(103), 'quitar_validacion') = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Casi inmutabilidad (R-9)
-- ---------------------------------------------------------------------------------------------------------------------
-- v1 (reemplazada) y v2 (quitada) están cerradas; v_fmt (E4) está abierta. El `truncate` va en su propia sentencia: dentro de un
-- `insert ... values` que también lee la tabla, Postgres lo frena con 55006 («being used by active queries») antes del trigger.
insert into snap values
  ('trunc_sr', pg_temp.estado('truncate public.compra_embarque_validaciones'));
insert into snap values
  ('trunc_dueno', pg_temp.estado('truncate public.compra_embarque_validaciones', null));
insert into r (caso, ok) values
  ('R-9: update de validado_huella falla con restrict_violation para service_role y para el dueño (abierta y cerrada)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set validado_huella = %L where id = %L', pg_temp.h(9), pg_temp.vid('v_fmt'))) = '23001'
    and pg_temp.estado(format('update public.compra_embarque_validaciones set validado_huella = %L where id = %L', pg_temp.h(9), pg_temp.vid('v1')), null) = '23001'),
  ('R-9: update de la nota, de las unidades o de activo falla (23001)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set nota = %L where id = %L', 'otra', pg_temp.vid('v_fmt'))) = '23001'
    and pg_temp.estado(format('update public.compra_embarque_validaciones set unidades_por_ingresar = 1 where id = %L', pg_temp.vid('v_fmt'))) = '23001'
    and pg_temp.estado(format('update public.compra_embarque_validaciones set activo = false where id = %L', pg_temp.vid('v_fmt'))) = '23001'),
  ('R-9: un update que no cambia nada tambien se rechaza (23001)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set nota = nota where id = %L', pg_temp.vid('v_fmt'))) = '23001'),
  ('R-9: un segundo cierre (fin, fin_at sobre una ya cerrada) falla (23001), y reabrir tambien',
    pg_temp.estado(format('update public.compra_embarque_validaciones set fin = %L, fin_at = now(), fin_por_id = null, fin_por_nombre = null where id = %L', 'quitada', pg_temp.vid('v1'))) = '23001'
    and pg_temp.estado(format('update public.compra_embarque_validaciones set fin = null, fin_at = null, fin_por_id = null, fin_por_nombre = null where id = %L', pg_temp.vid('v2'))) = '23001'),
  ('R-9: un cierre que ademas cambia otra columna (la nota) falla (23001)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set fin = %L, fin_at = now(), nota = %L where id = %L', 'quitada', 'x', pg_temp.vid('v_fmt'))) = '23001'),
  ('R-9: delete falla para service_role (sin privilegio, 42501) y para el dueño (trigger, 23001)',
    pg_temp.estado(format('delete from public.compra_embarque_validaciones where id = %L', pg_temp.vid('v1'))) = '42501'
    and pg_temp.estado(format('delete from public.compra_embarque_validaciones where id = %L', pg_temp.vid('v1')), null) = '23001'),
  ('R-9: truncate falla para service_role (sin privilegio, 42501) y para el dueño (trigger de sentencia, 23001)',
    pg_temp.sn('trunc_sr') = '42501' and pg_temp.sn('trunc_dueno') = '23001'),
  ('R-9: anon y authenticated no leen la tabla (42501)',
    pg_temp.estado('select count(*) from public.compra_embarque_validaciones', 'anon') = '42501'
    and pg_temp.estado('select count(*) from public.compra_embarque_validaciones', 'authenticated') = '42501'),
  ('R-9: nada de lo anterior cambio las filas (4 validaciones en total en E1, E3 y E4; v1 sigue reemplazada, v2 quitada, v_fmt abierta)',
    (select count(*) from public.compra_embarque_validaciones) = 4
    and (select fin from pg_temp.val(pg_temp.vid('v1'))) = 'reemplazada' and (select fin from pg_temp.val(pg_temp.vid('v2'))) = 'quitada'
    and (select fin_at is null and validado_huella = pg_temp.h(6) and nota is null from pg_temp.val(pg_temp.vid('v_fmt'))));

-- Borrado de perfiles: Y (4) revalida E4 sobre la de X (3), así la de X queda con validado_por = X y fin_por = Y. Al borrar X y luego Y,
-- la FK `set null` pasa por el trigger (excepción (b)) y los nombres se conservan.
insert into res values ('v4y', pg_temp.r_val(pg_temp.id(104), 0, pg_temp.h(10), 5, '[{"mes": "2027-02", "unidades": 5}]'::jsonb, null, 4));
insert into r (caso, ok) values
  ('R-9 (set null): borrar un perfil que valido pone validado_por_id en nulo y conserva el nombre',
    pg_temp.good('v4y')
    and pg_temp.estado(format('delete from public.perfiles where id = %L', pg_temp.id(3)), null) = 'ok'
    and (select validado_por_id is null and validado_por_nombre = 'Humo 48 3' and fin_por_id = pg_temp.id(4) and fin = 'reemplazada'
           from pg_temp.val(pg_temp.vid('v_fmt')))),
  ('R-9 (set null): borrar un perfil que cerro y valido pone fin_por_id y validado_por_id en nulo, con los nombres intactos',
    pg_temp.estado(format('delete from public.perfiles where id = %L', pg_temp.id(4)), null) = 'ok'
    and (select fin_por_id is null and fin_por_nombre = 'Humo 48 4' and validado_por_nombre = 'Humo 48 3' from pg_temp.val(pg_temp.vid('v_fmt')))
    and (select validado_por_id is null and validado_por_nombre = 'Humo 48 4' and fin_at is null from pg_temp.val(pg_temp.vid('v4y')))),
  ('R-9 (set null): poner a mano un perfil en nulo junto con otra columna sigue rechazado (23001)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set validado_por_id = null, nota = %L where id = %L', 'x', pg_temp.vid('v1'))) = '23001'),
  ('R-9 (set null): cambiar un perfil por OTRO (no a nulo) se rechaza (23001)',
    pg_temp.estado(format('update public.compra_embarque_validaciones set validado_por_id = %L where id = %L', pg_temp.id(2), pg_temp.vid('v1'))) = '23001');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
