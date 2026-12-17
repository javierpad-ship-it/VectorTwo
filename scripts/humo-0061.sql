-- Humo SQL de la migración 0061 (M8 · 08l, predeterminados de Necesidades de compra, marcador 08L1). Ficha:
-- docs/modulos/08l-necesidades-de-compra-imi.md §2.3 y R25.
--   * idempotencia: la migración se aplica DOS veces seguidas dentro del humo; queda registrada una vez y con una sola versión (la v1);
--   * estructura: tabla con RLS y sin políticas; anon y authenticated sin nada; service_role con SOLO select e insert; columnas y tipos de
--     la ficha; 2 funciones (guardar y trigger) `security invoker`, `search_path` vacío, cuerpo sin `--` y `execute` solo para
--     service_role; triggers por fila (update, delete) y por sentencia (truncate);
--   * semilla v1 = 6 · 3 · 1 · 7 · 2 · decidido_o_propuesto · Sistema;
--   * `check` en sus bordes (adentro y afuera), objetivo = reposicion aceptado (P0) y objetivo < reposicion rechazado;
--   * función: parametros_cambiaron (con la versión vigente), sin_cambios (también por redondeo; la nota sola no crea versión), guardada
--     (version + 1, actor, nota recortada), rechazos de la tabla sin escribir nada, actor sin nombre;
--   * inmutable también para service_role; borrar un usuario solo pone perfil_id en NULL;
--   * guardar NO cambia `flujo_huella_base()` (la tabla está fuera de toda huella).
--
-- La concurrencia real (dos guardados simultáneos con dos conexiones) no cabe en un humo de una sola sesión: la cubre
-- `tests/integracion/necesidades-parametros.int.test.ts`.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0061_necesidades_parametros.sql`):
--   1. service postgresql start            (o pg_ctlcluster 16 main start)
--   2. VT_DB=vector_two_08l bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_08l bash scripts/correr-humos.sh scripts/humo-0061.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfiles «Humo 61 n», @example.invalid).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0061_necesidades_parametros.sql
\i supabase/migrations/0061_necesidades_parametros.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8061-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.err(n text) returns text language sql as $f$ select v ->> 'error' from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'usuario_nombre', 'Humo 61 ' || n) $f$;
-- Los mismos campos que arma `servicio.ts` (el cuerpo validado sin `base_version`).
create or replace function pg_temp.par(o numeric, rp numeric, d integer, h integer, l integer, b text default 'decidido_o_propuesto', nota text default null)
returns jsonb language sql as $f$
  select jsonb_build_object('objetivo', o, 'reposicion', rp, 'desde_offset', d, 'hasta_offset', h, 'lead_meses', l, 'base_venta', b, 'nota', nota) $f$;

create or replace function pg_temp.estado(q text, como text default null) returns text language plpgsql as $f$
begin
  if como is not null then
    execute format('set local role %I', como);
  end if;
  execute q;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end
$f$;
-- Ejecuta y DESHACE siempre (para probar un `check` que debe aceptar sin dejar la fila): 'ok' o el SQLSTATE.
create or replace function pg_temp.prueba(q text, como text default null) returns text language plpgsql as $f$
begin
  if como is not null then
    execute format('set local role %I', como);
  end if;
  execute q;
  raise exception 'deshacer' using errcode = 'VT999';
exception when others then
  reset role;
  if sqlstate = 'VT999' then
    return 'ok';
  end if;
  return sqlstate;
end
$f$;
create or replace function pg_temp.mensaje(q text) returns text language plpgsql as $f$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlerrm;
end
$f$;
-- Llamada como service_role (el rol con que llama la API); un error de Postgres vuelve como { error, msg }.
create or replace function pg_temp.g(base integer, p jsonb, act jsonb default null) returns jsonb language plpgsql as $f$
declare x jsonb;
begin
  set local role service_role;
  x := public.guardar_parametros_necesidades(base, p, coalesce(act, pg_temp.act(2)));
  reset role;
  return x;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.vig() returns integer language sql as $f$ select max(version) from public.necesidades_parametros $f$;
create or replace function pg_temp.n() returns integer language sql as $f$ select count(*)::integer from public.necesidades_parametros $f$;
-- Un INSERT directo (como dueño) con valores válidos salvo lo que se cambie; para probar los `check`.
create or replace function pg_temp.ins(o text, rp text, d text, h text, l text, b text default '''decidido_o_propuesto''', nota text default 'null', nombre text default '''X''')
returns text language sql as $f$
  select format('insert into public.necesidades_parametros (version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, nota, usuario_nombre) values (900, %s, %s, %s, %s, %s, %s, %s, %s)',
                o, rp, d, h, l, b, nota, nombre) $f$;

-- Fixture: tres perfiles inventados.
insert into auth.users (id, email) values
  (pg_temp.id(1), 'h61a@example.invalid'), (pg_temp.id(2), 'h61p@example.invalid'), (pg_temp.id(3), 'h61x@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h61a@example.invalid', 'Humo 61 A', 'admin', true),
  (pg_temp.id(2), 'h61p@example.invalid', 'Humo 61 P', 'planner', true),
  (pg_temp.id(3), 'h61x@example.invalid', 'Humo 61 X', 'planner', true);

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, semilla, estructura, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
create temp table funcs (n text primary key, firma text not null);
insert into funcs values
  ('guardar_parametros_necesidades', 'public.guardar_parametros_necesidades(integer, jsonb, jsonb)'),
  ('tg_necesidades_parametros_inmutable', 'public.tg_necesidades_parametros_inmutable()');

insert into r (caso, ok) values
  ('idempotencia: aplicada dos veces dentro del humo, registrada una sola vez en migraciones_aplicadas (con el marcador 08L1)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0061_necesidades_parametros' and nota like '%08L1%') = 1),
  ('idempotencia: aplicarla dos veces no crea otra version (solo la v1)', pg_temp.n() = 1 and pg_temp.vig() = 1),
  ('semilla v1 = 6 · 3 · 1 · 7 · 2 · decidido_o_propuesto, por Sistema, sin perfil ni nota',
    exists (select 1 from public.necesidades_parametros where version = 1 and objetivo = 6.0 and reposicion = 3.0 and desde_offset = 1
              and hasta_offset = 7 and lead_meses = 2 and base_venta = 'decidido_o_propuesto' and usuario_nombre = 'Sistema'
              and perfil_id is null and nota is null)),
  -- Las 12 de la 0061 en su orden; la 0063 (08l2) suma tres al final (`fin_verano`, `fin_invierno`, `objetivo_fuera`): las comprueba humo-0063.
  ('columnas y tipos de la ficha §2.3 (las 12 primeras, sin activo ni updated_at)',
    (select array_agg(column_name || ':' || udt_name || ':' || is_nullable || coalesce(':' || numeric_precision || ',' || numeric_scale, '') order by ordinal_position)
       from information_schema.columns where table_schema = 'public' and table_name = 'necesidades_parametros' and ordinal_position <= 12)
    = array['id:uuid:NO', 'version:int4:NO:32,0', 'objetivo:numeric:NO:3,1', 'reposicion:numeric:NO:3,1', 'desde_offset:int2:NO:16,0',
            'hasta_offset:int2:NO:16,0', 'lead_meses:int2:NO:16,0', 'base_venta:text:NO', 'nota:text:YES', 'perfil_id:uuid:YES',
            'usuario_nombre:text:NO', 'created_at:timestamptz:NO']),
  ('version es unica; FK perfil_id -> perfiles on delete set null, con indice',
    exists (select 1 from pg_constraint where conrelid = 'public.necesidades_parametros'::regclass and conname = 'necesidades_parametros_version_key' and contype = 'u')
    and exists (select 1 from pg_constraint where conrelid = 'public.necesidades_parametros'::regclass and conname = 'necesidades_parametros_perfil_id_fkey'
                  and contype = 'f' and confrelid = 'public.perfiles'::regclass and confdeltype = 'n')
    and exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'necesidades_parametros' and indexname = 'necesidades_parametros_perfil_id_idx')),
  ('RLS activo y ninguna politica en public',
    (select relrowsecurity from pg_class where oid = 'public.necesidades_parametros'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public') = 0),
  ('anon y authenticated no tienen NINGUN permiso; el ACL no concede nada a PUBLIC',
    (select count(*) from privs cross join unnest(array['anon', 'authenticated']) ro(rol)
      where has_table_privilege(ro.rol, 'public.necesidades_parametros', privs.p)) = 0
    and (select count(*) from pg_class c cross join lateral aclexplode(c.relacl) x
      where c.oid = 'public.necesidades_parametros'::regclass and x.grantee = 0) = 0),
  ('service_role tiene SOLO select e insert (ni update de columna)',
    has_table_privilege('service_role', 'public.necesidades_parametros', 'select')
    and has_table_privilege('service_role', 'public.necesidades_parametros', 'insert')
    and (select count(*) from privs where privs.p not in ('select', 'insert') and has_table_privilege('service_role', 'public.necesidades_parametros', privs.p)) = 0
    and (select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'necesidades_parametros'
          and has_column_privilege('service_role', 'public.necesidades_parametros', c.column_name, 'update')) = 0),
  ('anon y authenticated no leen la tabla (42501)',
    pg_temp.estado('select count(*) from public.necesidades_parametros', 'anon') = '42501'
    and pg_temp.estado('select count(*) from public.necesidades_parametros', 'authenticated') = '42501'),
  ('las 2 funciones existen con su firma, son security invoker y fijan search_path vacio',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where not p.prosecdef and p.proconfig = array['search_path=""']) = 2),
  ('las 2 funciones: execute solo para service_role (ni anon, ni authenticated, ni PUBLIC)',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where has_function_privilege('service_role', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute')
        and not has_function_privilege('authenticated', p.oid, 'execute')
        and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)) = 2),
  ('las 2 funciones: ningun cuerpo lleva comentarios con dos guiones; comentario que cita la 0061; guardar devuelve jsonb',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma) where p.prosrc like '%--%') = 0
    and (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma) where obj_description(p.oid, 'pg_proc') like '%0061%') = 2
    and (select prorettype from pg_proc where oid = to_regprocedure('public.guardar_parametros_necesidades(integer, jsonb, jsonb)')) = 'jsonb'::regtype),
  ('anon y authenticated reciben 42501 al llamar guardar_parametros_necesidades',
    pg_temp.estado($q$select public.guardar_parametros_necesidades(1, '{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.guardar_parametros_necesidades(1, '{}', '{}')$q$, 'authenticated') = '42501'),
  ('triggers: necesidades_parametros_inmutable (before update or delete, por fila) y necesidades_parametros_sin_vaciado (before truncate, por sentencia), habilitados',
    exists (select 1 from pg_trigger where tgrelid = 'public.necesidades_parametros'::regclass and tgname = 'necesidades_parametros_inmutable'
              and tgenabled = 'O' and tgtype = (1 | 2 | 8 | 16))
    and exists (select 1 from pg_trigger where tgrelid = 'public.necesidades_parametros'::regclass and tgname = 'necesidades_parametros_sin_vaciado'
              and tgenabled = 'O' and tgtype = (2 | 32))
    and (select count(*) from pg_trigger where tgrelid = 'public.necesidades_parametros'::regclass and not tgisinternal) = 2),
  ('ninguna funcion de public nombra necesidades_parametros salvo las dos de la 0061 (fuera de toda huella)',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%necesidades_parametros%'
       and p.oid not in (select to_regprocedure(firma) from funcs)) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. `check` en sus bordes (insert directo como dueño; se deshace siempre)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('check: bordes validos (objetivo 4 y 12, reposicion 1 y 6, offsets 0 y 23) se aceptan',
    pg_temp.prueba(pg_temp.ins('4', '1', '0', '0', '0')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('12', '6', '23', '23', '23')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('12.0', '1.0', '0', '23', '0', '''solo_decididas''')) = 'ok'),
  ('check P0: objetivo IGUAL a reposicion se acepta (4 = 4, 6 = 6, 5.5 = 5.5)',
    pg_temp.prueba(pg_temp.ins('4', '4', '1', '7', '2')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('6', '6', '1', '7', '2')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('5.5', '5.5', '1', '7', '2')) = 'ok'),
  ('check P0: objetivo MENOR que reposicion se rechaza (23514, necesidades_parametros_objetivo_reposicion_check)',
    pg_temp.prueba(pg_temp.ins('4', '4.1', '1', '7', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('5', '6', '1', '7', '2')) = '23514'
    and pg_temp.mensaje(pg_temp.ins('4.9', '5', '1', '7', '2')) like '%necesidades_parametros_objetivo_reposicion_check%'),
  ('check: objetivo fuera de 4..12 y reposicion fuera de 1..6 se rechazan (23514)',
    pg_temp.prueba(pg_temp.ins('3.9', '1', '1', '7', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('12.1', '6', '1', '7', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '0.9', '1', '7', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('7', '6.1', '1', '7', '2')) = '23514'),
  ('check: offsets fuera de 0..23 se rechazan (23514)',
    pg_temp.prueba(pg_temp.ins('6', '3', '-1', '7', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '24', '2')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '-1')) = '23514'),
  ('check: desde_offset > hasta_offset y lead_meses > hasta_offset se rechazan; lead < desde se acepta (R9)',
    pg_temp.mensaje(pg_temp.ins('6', '3', '8', '7', '2')) like '%necesidades_parametros_ventana_check%'
    and pg_temp.mensaje(pg_temp.ins('6', '3', '1', '7', '8')) like '%necesidades_parametros_lead_check%'
    and pg_temp.prueba(pg_temp.ins('6', '3', '3', '7', '0')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('6', '3', '7', '7', '7')) = 'ok'),
  ('check: base_venta fuera de la lista, nota de 201 y nombre vacio o de 121 se rechazan; nota de 200 y nombre de 120 se aceptan',
    pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''todas''')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'repeat(''n'', 201)')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'repeat(''n'', 200)')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'null', '''''')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'null', 'repeat(''u'', 121)')) = '23514'
    and pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'null', 'repeat(''u'', 120)')) = 'ok'),
  ('check: usuario_nombre nulo (23502), version 0 (23514) y version repetida (23505) se rechazan',
    pg_temp.prueba(pg_temp.ins('6', '3', '1', '7', '2', '''decidido_o_propuesto''', 'null', 'null')) = '23502'
    and pg_temp.prueba(replace(pg_temp.ins('6', '3', '1', '7', '2'), 'values (900,', 'values (0,')) = '23514'
    and pg_temp.prueba(replace(pg_temp.ins('6', '3', '1', '7', '2'), 'values (900,', 'values (1,')) = '23505'),
  ('los check no dejaron filas', pg_temp.n() = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. guardar_parametros_necesidades (R25)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table huella_antes as select public.flujo_huella_base() h;

insert into res values ('base_vieja', pg_temp.g(2, pg_temp.par(7, 3, 1, 7, 2)));
insert into res values ('base_nula', pg_temp.g(null, pg_temp.par(7, 3, 1, 7, 2)));
insert into res values ('igual', pg_temp.g(1, pg_temp.par(6, 3, 1, 7, 2)));
insert into res values ('igual_redondeo', pg_temp.g(1, pg_temp.par(6.04, 2.96, 1, 7, 2, 'decidido_o_propuesto', 'solo cambio la nota')));
insert into r (caso, ok) values
  ('base_version distinta de la vigente (2 o nula) -> parametros_cambiaron con version 1, sin escribir',
    pg_temp.mot('base_vieja') = 'parametros_cambiaron' and (pg_temp.rk('base_vieja') ->> 'version')::integer = 1
    and pg_temp.rk('base_vieja') ->> 'ok' = 'false'
    and pg_temp.mot('base_nula') = 'parametros_cambiaron' and (pg_temp.rk('base_nula') ->> 'version')::integer = 1 and pg_temp.n() = 1),
  ('mismos valores -> ok, sin_cambios, vigente = la v1 entera (forma que lee servicio.ts), sin escribir',
    pg_temp.good('igual') and pg_temp.rk('igual') ->> 'accion' = 'sin_cambios'
    and (pg_temp.rk('igual') -> 'vigente' ->> 'version')::integer = 1
    and (pg_temp.rk('igual') -> 'vigente' ->> 'objetivo')::numeric = 6 and (pg_temp.rk('igual') -> 'vigente' ->> 'reposicion')::numeric = 3
    and (pg_temp.rk('igual') -> 'vigente' ->> 'desde_offset')::integer = 1 and (pg_temp.rk('igual') -> 'vigente' ->> 'hasta_offset')::integer = 7
    and (pg_temp.rk('igual') -> 'vigente' ->> 'lead_meses')::integer = 2 and pg_temp.rk('igual') -> 'vigente' ->> 'base_venta' = 'decidido_o_propuesto'
    and pg_temp.rk('igual') -> 'vigente' ->> 'usuario_nombre' = 'Sistema' and pg_temp.rk('igual') -> 'vigente' -> 'nota' = 'null'::jsonb
    and pg_temp.rk('igual') -> 'vigente' ? 'created_at' and jsonb_typeof(pg_temp.rk('igual') -> 'vigente' -> 'objetivo') = 'number'
    and pg_temp.n() = 1),
  ('6.04 y 2.96 redondean a 6.0 y 3.0 -> sin_cambios; la nota sola no crea version',
    pg_temp.good('igual_redondeo') and pg_temp.rk('igual_redondeo') ->> 'accion' = 'sin_cambios' and pg_temp.n() = 1);

insert into res values ('v2', pg_temp.g(1, pg_temp.par(6.04, 6.0, 0, 5, 1, 'solo_decididas', '  P0: igual vale  ')));
insert into r (caso, ok) values
  ('guardada: v2 con objetivo = reposicion (6.0 = 6.0, P0), redondeo a 1 decimal, nota recortada, actor de p_actor',
    pg_temp.good('v2') and pg_temp.rk('v2') ->> 'accion' = 'guardada' and (pg_temp.rk('v2') -> 'vigente' ->> 'version')::integer = 2
    and pg_temp.vig() = 2 and pg_temp.n() = 2
    and exists (select 1 from public.necesidades_parametros where version = 2 and objetivo = 6.0 and reposicion = 6.0 and desde_offset = 0
                  and hasta_offset = 5 and lead_meses = 1 and base_venta = 'solo_decididas' and nota = 'P0: igual vale'
                  and perfil_id = pg_temp.id(2) and usuario_nombre = 'Humo 61 2')
    and pg_temp.rk('v2') -> 'vigente' ->> 'nota' = 'P0: igual vale' and pg_temp.rk('v2') -> 'vigente' ->> 'perfil_id' = pg_temp.id(2)::text);

insert into res values ('v2_vieja', pg_temp.g(1, pg_temp.par(8, 3, 1, 7, 2)));
insert into res values ('v3', pg_temp.g(2, pg_temp.par(6, 6, 0, 5, 1, 'decidido_o_propuesto'), jsonb_build_object('id', pg_temp.id(1), 'nombre', 'Humo 61 A (alias)')));
insert into r (caso, ok) values
  ('base vieja (1) despues de la v2 -> parametros_cambiaron con version 2, sin escribir',
    pg_temp.mot('v2_vieja') = 'parametros_cambiaron' and (pg_temp.rk('v2_vieja') ->> 'version')::integer = 2),
  ('cambiar solo base_venta crea version (v3); el actor tambien se lee de id y nombre (como la 0052)',
    pg_temp.good('v3') and pg_temp.rk('v3') ->> 'accion' = 'guardada' and pg_temp.vig() = 3
    and exists (select 1 from public.necesidades_parametros where version = 3 and base_venta = 'decidido_o_propuesto' and nota is null
                  and perfil_id = pg_temp.id(1) and usuario_nombre = 'Humo 61 A (alias)'));

-- Rechazos de la tabla: errores de Postgres, sin escribir nada.
insert into res values ('menor', pg_temp.g(3, pg_temp.par(5.9, 6, 0, 5, 1)));
insert into res values ('fuera', pg_temp.g(3, pg_temp.par(12.5, 3, 1, 7, 2)));
insert into res values ('ventana', pg_temp.g(3, pg_temp.par(6, 3, 8, 7, 2)));
insert into res values ('lead', pg_temp.g(3, pg_temp.par(6, 3, 1, 7, 9)));
insert into res values ('base_mala', pg_temp.g(3, pg_temp.par(6, 3, 1, 7, 2, 'todas')));
insert into res values ('falta', pg_temp.g(3, pg_temp.par(6, 3, 1, 7, 2) - 'lead_meses'));
insert into res values ('decimal', pg_temp.g(3, pg_temp.par(6, 3, 1, 7, 2) || '{"lead_meses": 1.5}'));
insert into res values ('no_objeto', pg_temp.g(3, '[]'::jsonb));
insert into res values ('sin_nombre', pg_temp.g(3, pg_temp.par(7, 3, 1, 7, 2), jsonb_build_object('perfil_id', pg_temp.id(2), 'usuario_nombre', '   ')));
insert into r (caso, ok) values
  ('objetivo < reposicion por la funcion -> 23514 (objetivo_reposicion_check), sin escribir',
    pg_temp.err('menor') = '23514' and pg_temp.rk('menor') ->> 'msg' like '%necesidades_parametros_objetivo_reposicion_check%'),
  ('fuera de rango, desde > hasta, lead > hasta y base_venta invalida -> 23514',
    pg_temp.err('fuera') = '23514' and pg_temp.err('ventana') = '23514' and pg_temp.err('lead') = '23514' and pg_temp.err('base_mala') = '23514'),
  ('falta una clave -> 23502 (not null); un offset con decimal -> 22P02; p_parametros que no es objeto -> 22023',
    pg_temp.err('falta') = '23502' and pg_temp.err('decimal') = '22P02' and pg_temp.err('no_objeto') = '22023'),
  ('actor sin nombre -> 22023 (usuario_nombre es NOT NULL)', pg_temp.err('sin_nombre') = '22023'),
  ('ningun rechazo escribio nada (siguen 3 versiones)', pg_temp.n() = 3 and pg_temp.vig() = 3);

insert into r (caso, ok) values
  ('guardar NO cambia flujo_huella_base() (la tabla esta fuera de toda huella)',
    public.flujo_huella_base() = (select h from huella_antes));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Inmutabilidad (R25)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('duenio: UPDATE y DELETE los rechaza el trigger (23001, «inmutable»)',
    pg_temp.estado($q$update public.necesidades_parametros set objetivo = 7$q$) = '23001'
    and pg_temp.estado($q$delete from public.necesidades_parametros$q$) = '23001'
    and pg_temp.mensaje($q$update public.necesidades_parametros set nota = 'x'$q$) like '%inmutable%');
-- TRUNCATE en sentencia aparte: no puede correr mientras otra consulta de la MISMA sentencia lee la tabla (55006).
insert into r (caso, ok) values ('duenio: TRUNCATE -> 23001', pg_temp.estado('truncate public.necesidades_parametros') = '23001');
insert into r (caso, ok) values
  ('service_role: UPDATE, DELETE y TRUNCATE los frena el permiso (42501)',
    pg_temp.estado($q$update public.necesidades_parametros set nota = 'x'$q$, 'service_role') = '42501'
    and pg_temp.estado($q$delete from public.necesidades_parametros$q$, 'service_role') = '42501'
    and pg_temp.estado($q$truncate public.necesidades_parametros$q$, 'service_role') = '42501');

-- Segunda barrera: aunque alguien devolviera los privilegios a service_role, el trigger sigue rechazando.
grant update, delete, truncate on public.necesidades_parametros to service_role;
insert into r (caso, ok) values
  ('aun con update, delete y truncate concedidos, service_role sigue rechazado por el trigger (23001)',
    pg_temp.estado($q$update public.necesidades_parametros set nota = 'x'$q$, 'service_role') = '23001'
    and pg_temp.estado($q$delete from public.necesidades_parametros$q$, 'service_role') = '23001'
    and pg_temp.estado($q$truncate public.necesidades_parametros$q$, 'service_role') = '23001'),
  ('poner perfil_id en NULL y cambiar otra columna a la vez sigue prohibido; un UPDATE que no cambia nada tambien; poner un perfil tambien',
    pg_temp.estado($q$update public.necesidades_parametros set perfil_id = null, nota = 'cambiado' where perfil_id is not null$q$, 'service_role') = '23001'
    and pg_temp.estado($q$update public.necesidades_parametros set nota = nota$q$, 'service_role') = '23001'
    and pg_temp.estado(format('update public.necesidades_parametros set perfil_id = %L where perfil_id is null', pg_temp.id(1))) = '23001');
revoke update, delete, truncate on public.necesidades_parametros from service_role;
insert into r (caso, ok) values
  ('se devolvieron los privilegios: service_role vuelve a tener solo select e insert',
    (select count(*) from privs where privs.p not in ('select', 'insert') and has_table_privilege('service_role', 'public.necesidades_parametros', privs.p)) = 0);

-- Borrar un usuario (decisión 60): el perfil X guarda la v4; al borrarlo, solo queda en NULL perfil_id y se conserva el nombre.
insert into res values ('x', pg_temp.g(3, pg_temp.par(9, 4.5, 2, 9, 3), pg_temp.act(3)));
insert into r (caso, ok) values ('el perfil X guardo la v4', pg_temp.good('x') and pg_temp.vig() = 4);
insert into r (caso, ok) values ('borrar el perfil X no lo frena ningun trigger', pg_temp.estado(format('delete from public.perfiles where id = %L', pg_temp.id(3))) = 'ok');
insert into r (caso, ok) values
  ('tras borrar el perfil: perfil_id en NULL, nombre y valores conservados, nada mas cambia',
    exists (select 1 from public.necesidades_parametros where version = 4 and perfil_id is null and usuario_nombre = 'Humo 61 3'
              and objetivo = 9.0 and reposicion = 4.5 and desde_offset = 2 and hasta_offset = 9 and lead_meses = 3)
    and pg_temp.n() = 4
    and (select count(*) from public.necesidades_parametros where perfil_id = pg_temp.id(3)) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
