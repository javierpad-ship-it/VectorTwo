-- Humo SQL de la migración 0052 (M15 · E1, precios objetivo y parámetros teóricos). Ficha: docs/modulos/15-precios-objetivo.md.
--   * idempotencia: la migración se aplica DOS veces seguidas dentro del humo; queda registrada una vez y con una sola versión (la v1);
--   * estructura: 3 tablas con RLS y sin políticas; privilegios (anon y authenticated sin nada; service_role con select, insert y update en
--     precios_objetivo y SOLO select e insert en las dos tablas de solo inserción); 5 funciones y 2 triggers `security invoker`, con
--     `search_path` vacío, cuerpo sin `--` y `execute` solo para service_role; ninguna columna de objetivo por origen ni de moneda (R17);
--   * semilla v1 = 1 · 1,25 · 1,35 · 1,30 · 1,30 · 3,5 · 4,1 · 18 (R15);
--   * `check` en sus bordes, adentro y afuera (R5), en las tres tablas;
--   * guardar: crear, sin_cambios (también por redondeo), editar, precio_cambio, motivos de existencia y vigencia (R6, R7, R8, R9);
--   * quitar: precio_cambio, ya_quitado, no_encontrado, quitar fuera de vigencia; reactivar con la revisión de la fila inactiva (I4);
--   * parámetros: parametros_cambiaron, sin_cambios con redondeo (la nota sola no crea versión), versión nueva, inmutabilidad (R15);
--   * eventos inmutables, también para service_role; borrar un usuario solo pone perfil_id en NULL (decisión 60);
--   * importación todo o nada: vigencia, revisiones, check a mitad, unique_violation simulado, demasiadas_filas, lote común (R10).
--
-- La concurrencia real (dos conexiones: creación simultánea del mismo par, importaciones cruzadas) NO cabe en un humo de una sola sesión:
-- la prueba `scripts/integracion-0052.ts` (R8).
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0052_precios_objetivo.sql`):
--   1. service postgresql start            (o pg_ctlcluster 16 main start)
--   2. VT_DB=vector_two_m15 bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_m15 bash scripts/correr-humos.sh scripts/humo-0052.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (GML H52, perfiles «Humo 52 n»). Dentro de la transacción
-- `now()` es fijo: todos los eventos tienen el mismo `created_at`, así que ningún caso depende del orden por fecha.
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0052_precios_objetivo.sql
\i supabase/migrations/0052_precios_objetivo.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (k text primary key, v jsonb);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8052-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(n text) returns uuid language sql as $f$ select v from k where k.n = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'usuario_nombre', 'Humo 52 ' || n, 'rol', 'planner') $f$;
create or replace function pg_temp.vals(mx numeric, mn numeric, mc numeric, nota text default null) returns jsonb language sql as $f$
  select jsonb_build_object('pvp_maximo', mx, 'pvp_minimo', mn, 'marcaje', mc, 'nota', nota) $f$;

-- Ejecuta y deja el efecto (o devuelve el SQLSTATE).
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

-- Llamadas como service_role (el rol con que llama la API); un error de Postgres vuelve como { error, msg }.
create or replace function pg_temp.r_g(g uuid, a uuid, rev integer, v jsonb, act jsonb default null) returns jsonb language plpgsql as $f$
declare x jsonb;
begin
  set local role service_role;
  x := public.guardar_precio_objetivo(g, a, rev, v, coalesce(act, pg_temp.act(2)));
  reset role;
  return x;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_q(p uuid, rev integer, act jsonb default null) returns jsonb language plpgsql as $f$
declare x jsonb;
begin
  set local role service_role;
  x := public.quitar_precio_objetivo(p, rev, coalesce(act, pg_temp.act(2)));
  reset role;
  return x;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_i(f jsonb, archivo text default 'precios.xlsx', act jsonb default null) returns jsonb language plpgsql as $f$
declare x jsonb;
begin
  set local role service_role;
  x := public.importar_precios_objetivo(f, archivo, coalesce(act, pg_temp.act(2)));
  reset role;
  return x;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_p(base integer, p jsonb, act jsonb default null) returns jsonb language plpgsql as $f$
declare x jsonb;
begin
  set local role service_role;
  x := public.guardar_parametros_teoricos(base, p, coalesce(act, pg_temp.act(1)));
  reset role;
  return x;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;

-- Lectores del estado.
create or replace function pg_temp.po(g text, a text) returns public.precios_objetivo language sql as $f$
  select p.* from public.precios_objetivo p where p.genero_mundo_linea_id = pg_temp.kk(g) and p.agrupacion_marca_id = pg_temp.kk(a) $f$;
create or replace function pg_temp.rev(g text, a text) returns integer language sql as $f$ select (pg_temp.po(g, a)).revision $f$;
create or replace function pg_temp.pid(g text, a text) returns uuid language sql as $f$ select (pg_temp.po(g, a)).id $f$;
create or replace function pg_temp.nev(g text, a text, acc text default null) returns integer language sql as $f$
  select count(*)::integer from public.precio_objetivo_eventos e
   where e.precio_objetivo_id = pg_temp.pid(g, a) and (acc is null or e.accion = acc) $f$;
create or replace function pg_temp.huella() returns text language sql as $f$
  select md5(concat_ws('|',
    (select coalesce(string_agg(concat_ws(',', id, revision, activo, pvp_maximo, pvp_minimo, marcaje, nota, updated_by_id), ';' order by id), '')
       from public.precios_objetivo),
    (select count(*) from public.precio_objetivo_eventos),
    (select count(*) from public.parametros_teoricos))) $f$;
create or replace function pg_temp.vig() returns integer language sql as $f$ select max(version) from public.parametros_teoricos $f$;
create or replace function pg_temp.fila(g text, a text, rev integer, mx numeric, mn numeric, mc numeric, nota text default null)
returns jsonb language sql as $f$
  select jsonb_build_object('gml_id', pg_temp.kk(g), 'agrupacion_marca_id', pg_temp.kk(a), 'revision_esperada', rev,
                            'pvp_maximo', mx, 'pvp_minimo', mn, 'marcaje', mc, 'nota', nota) $f$;
create or replace function pg_temp.clave(g text, a text) returns jsonb language sql as $f$
  select jsonb_build_object('gml_id', pg_temp.kk(g), 'agrupacion_marca_id', pg_temp.kk(a)) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (datos inventados). Los GML llevan ids fijos crecientes (G1 < G2 < ...): el orden de la importación es determinista.
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  (pg_temp.id(1), 'h52a@example.invalid'), (pg_temp.id(2), 'h52p@example.invalid'), (pg_temp.id(3), 'h52x@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h52a@example.invalid', 'Humo 52 A', 'admin', true),
  (pg_temp.id(2), 'h52p@example.invalid', 'Humo 52 P', 'planner', true),
  (pg_temp.id(3), 'h52x@example.invalid', 'Humo 52 X', 'planner', true);
insert into public.generos (id, codigo, nombre) values
  (pg_temp.id(11), 'H52H', 'HOMBRE H52'), (pg_temp.id(12), 'H52M', 'MUJER H52'), (pg_temp.id(13), 'H52K', 'NINO H52');
insert into public.mundos (id, codigo, nombre) values (pg_temp.id(21), 'H52U', 'URBANO H52'), (pg_temp.id(22), 'H52C', 'CASUAL H52');
insert into public.lineas (id, codigo, nombre, temporada) values
  (pg_temp.id(31), 'H52D', 'DENIM H52', 'Todo el año'), (pg_temp.id(32), 'H52B', 'BLUSAS H52', 'Todo el año'),
  (pg_temp.id(33), 'H52P', 'POLOS H52', 'Todo el año'), (pg_temp.id(34), 'H52J', 'JEANS H52', 'Todo el año');
insert into public.genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion, activo) values
  (pg_temp.id(101), pg_temp.id(11), pg_temp.id(21), pg_temp.id(31), 'GML', true),   -- G1 HOMBRE · URBANO · DENIM
  (pg_temp.id(102), pg_temp.id(12), pg_temp.id(22), pg_temp.id(32), 'GML', true),   -- G2 MUJER · CASUAL · BLUSAS
  (pg_temp.id(103), pg_temp.id(11), pg_temp.id(21), pg_temp.id(33), 'GML', true),   -- G3 HOMBRE · URBANO · POLOS (se desactiva la línea)
  (pg_temp.id(104), pg_temp.id(11), pg_temp.id(21), pg_temp.id(34), 'GML', false),  -- G4 nodo inactivo
  (pg_temp.id(105), pg_temp.id(13), pg_temp.id(21), pg_temp.id(31), 'GML', true);   -- G5 género inactivo (abajo)
update public.generos set activo = false where id = pg_temp.id(13);
insert into public.agrupaciones_marca (id, codigo, nombre, orden, activo) values (pg_temp.id(41), 'H52_INA', 'H52 INACTIVA', 99, false);

insert into k values ('G1', pg_temp.id(101)), ('G2', pg_temp.id(102)), ('G3', pg_temp.id(103)), ('G4', pg_temp.id(104)), ('G5', pg_temp.id(105)),
  ('AINA', pg_temp.id(41)), ('LPOLOS', pg_temp.id(33));
insert into k select 'AUL', id from public.agrupaciones_marca where upper(codigo) = 'ULTRA_LOW';
insert into k select 'AREC', id from public.agrupaciones_marca where upper(codigo) = 'RECONOCIDO';
insert into k select 'AMID', id from public.agrupaciones_marca where upper(codigo) = 'MID_VALUE';

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, estructura, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
create temp table tablas3 (n text primary key);
insert into tablas3 values ('precios_objetivo'), ('precio_objetivo_eventos'), ('parametros_teoricos');
create temp table funcs (n text primary key, firma text not null);
insert into funcs values
  ('precio_objetivo_resumen', 'public.precio_objetivo_resumen(text, jsonb, jsonb)'),
  ('guardar_precio_objetivo', 'public.guardar_precio_objetivo(uuid, uuid, integer, jsonb, jsonb)'),
  ('quitar_precio_objetivo', 'public.quitar_precio_objetivo(uuid, integer, jsonb)'),
  ('importar_precios_objetivo', 'public.importar_precios_objetivo(jsonb, text, jsonb)'),
  ('guardar_parametros_teoricos', 'public.guardar_parametros_teoricos(integer, jsonb, jsonb)'),
  ('tg_precio_objetivo_eventos_inmutable', 'public.tg_precio_objetivo_eventos_inmutable()'),
  ('tg_parametros_teoricos_inmutable', 'public.tg_parametros_teoricos_inmutable()');

insert into r (caso, ok) values
  ('idempotencia: aplicada dos veces dentro del humo, registrada una sola vez en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0052_precios_objetivo') = 1),
  ('idempotencia: aplicarla dos veces no crea otra version de parametros (solo la v1)',
    (select count(*) from public.parametros_teoricos) = 1 and pg_temp.vig() = 1),
  ('semilla v1 = 1 · 1,25 · 1,35 · 1,30 · 1,30 · USD 3,5 · EUR 4,1 · IGV 18, por Sistema, sin perfil',
    exists (select 1 from public.parametros_teoricos where version = 1 and factor_peru = 1.000 and factor_panama = 1.250 and factor_usa = 1.350
              and factor_europa = 1.300 and factor_asia = 1.300 and tipo_cambio_usd = 3.5000 and tipo_cambio_eur = 4.1000 and igv_pct = 18.00
              and usuario_nombre = 'Sistema' and perfil_id is null and nota = 'Valores de Javier (2026-12-05)')),
  ('las 3 tablas existen, con RLS activo, y no hay ninguna politica en public',
    (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in (select n from tablas3) and c.relrowsecurity) = 3
    and (select count(*) from pg_policies where schemaname = 'public') = 0),
  ('las 3 tablas: anon y authenticated no tienen NINGUN permiso',
    (select count(*) from tablas3 t cross join privs cross join unnest(array['anon', 'authenticated']) ro(rol)
      where has_table_privilege(ro.rol, 'public.' || t.n, privs.p)) = 0),
  ('las 3 tablas: el ACL no concede nada a PUBLIC',
    (select count(*) from pg_class c cross join lateral aclexplode(c.relacl) x
      where c.relnamespace = 'public'::regnamespace and c.relname in (select n from tablas3) and x.grantee = 0) = 0),
  ('precios_objetivo: service_role tiene select, insert y update, y NO delete, truncate, references ni trigger (la fila nunca se borra)',
    (select count(*) from unnest(array['select', 'insert', 'update']) p(priv)
      where not has_table_privilege('service_role', 'public.precios_objetivo', p.priv)) = 0
    and (select count(*) from unnest(array['delete', 'truncate', 'references', 'trigger']) p(priv)
      where has_table_privilege('service_role', 'public.precios_objetivo', p.priv)) = 0),
  ('precio_objetivo_eventos y parametros_teoricos: service_role tiene SOLO select e insert',
    (select count(*) from unnest(array['precio_objetivo_eventos', 'parametros_teoricos']) t(n)
      where has_table_privilege('service_role', 'public.' || t.n, 'select') and has_table_privilege('service_role', 'public.' || t.n, 'insert')) = 2
    and (select count(*) from unnest(array['precio_objetivo_eventos', 'parametros_teoricos']) t(n) cross join privs
      where privs.p not in ('select', 'insert') and has_table_privilege('service_role', 'public.' || t.n, privs.p)) = 0),
  ('las dos tablas de solo insercion: ni un update a nivel de columna para service_role',
    (select count(*) from information_schema.columns c
      where c.table_schema = 'public' and c.table_name in ('precio_objetivo_eventos', 'parametros_teoricos')
        and has_column_privilege('service_role', 'public.' || c.table_name, c.column_name, 'update')) = 0),
  ('las 7 funciones (5 y 2 triggers) existen con su firma, son security invoker y fijan search_path vacio',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where not p.prosecdef and p.proconfig = array['search_path=""']) = 7),
  ('las 7 funciones: execute solo para service_role (ni anon, ni authenticated, ni PUBLIC)',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where has_function_privilege('service_role', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute')
        and not has_function_privilege('authenticated', p.oid, 'execute')
        and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)) = 7),
  ('las 7 funciones: ningun cuerpo lleva comentarios con dos guiones (se aplican por execute_sql)',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma) where p.prosrc like '%--%') = 0),
  ('las 7 funciones tienen comentario que cita la 0052; precio_objetivo_resumen es immutable',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where obj_description(p.oid, 'pg_proc') like '%0052%') = 7
    and (select provolatile from pg_proc where oid = to_regprocedure('public.precio_objetivo_resumen(text, jsonb, jsonb)')) = 'i'),
  ('las 4 funciones de escritura devuelven jsonb',
    (select count(*) from funcs f join pg_proc p on p.oid = to_regprocedure(f.firma)
      where f.n in ('guardar_precio_objetivo', 'quitar_precio_objetivo', 'importar_precios_objetivo', 'guardar_parametros_teoricos')
        and p.prorettype = 'jsonb'::regtype) = 4),
  ('anon y authenticated reciben 42501 al llamar cada funcion',
    pg_temp.estado($q$select public.guardar_precio_objetivo(gen_random_uuid(), gen_random_uuid(), null, '{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.guardar_precio_objetivo(gen_random_uuid(), gen_random_uuid(), null, '{}', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.quitar_precio_objetivo(gen_random_uuid(), 1, '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.quitar_precio_objetivo(gen_random_uuid(), 1, '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.importar_precios_objetivo('[]', 'x', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.importar_precios_objetivo('[]', 'x', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.guardar_parametros_teoricos(1, '{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.guardar_parametros_teoricos(1, '{}', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.precio_objetivo_resumen('crear', null, '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.precio_objetivo_resumen('crear', null, '{}')$q$, 'authenticated') = '42501'),
  ('anon y authenticated reciben 42501 al leer o escribir las tablas nuevas',
    pg_temp.estado('select 1 from public.precios_objetivo', 'anon') = '42501'
    and pg_temp.estado('select 1 from public.precio_objetivo_eventos', 'authenticated') = '42501'
    and pg_temp.estado('select 1 from public.parametros_teoricos', 'anon') = '42501'
    and pg_temp.estado('select 1 from public.parametros_teoricos', 'authenticated') = '42501'
    and pg_temp.prueba($q$insert into public.parametros_teoricos (version, factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct) values (50, 1, 1, 1, 1, 1, 1, 1, 1)$q$, 'authenticated') = '42501'),
  ('service_role no puede borrar ni vaciar precios_objetivo (42501)',
    pg_temp.prueba('delete from public.precios_objetivo', 'service_role') = '42501'
    and pg_temp.prueba('truncate public.precios_objetivo', 'service_role') = '42501'),
  ('R17: precios_objetivo tiene exactamente sus 13 columnas (ninguna de objetivo por origen)',
    (select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'precios_objetivo')
      = array['activo', 'agrupacion_marca_id', 'created_at', 'genero_mundo_linea_id', 'id', 'marcaje', 'nota', 'pvp_maximo', 'pvp_minimo',
              'revision', 'updated_at', 'updated_by_id', 'updated_by_nombre']::text[]),
  ('R17: parametros_teoricos tiene exactamente sus 14 columnas: sin moneda por origen, sin factor_importacion ni factor_local, sin paises_origen (E2)',
    (select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'parametros_teoricos')
      = array['created_at', 'factor_asia', 'factor_europa', 'factor_panama', 'factor_peru', 'factor_usa', 'id', 'igv_pct', 'nota', 'perfil_id',
              'tipo_cambio_eur', 'tipo_cambio_usd', 'usuario_nombre', 'version']::text[]),
  ('R17: ninguna de las 3 tablas tiene columnas de objetivo ni de moneda',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name in (select n from tablas3)
       and (column_name like '%objetivo_%' and column_name <> 'precio_objetivo_id' or column_name like '%moneda%')) = 0),
  ('tipos y precision: PVP numeric(10,2), marcaje numeric(6,3), factores numeric(6,3), TC numeric(8,4), IGV numeric(5,2)',
    (select count(*) from information_schema.columns where table_schema = 'public'
       and ((table_name = 'precios_objetivo' and column_name in ('pvp_maximo', 'pvp_minimo') and numeric_precision = 10 and numeric_scale = 2)
         or (table_name = 'precios_objetivo' and column_name = 'marcaje' and numeric_precision = 6 and numeric_scale = 3)
         or (table_name = 'parametros_teoricos' and column_name like 'factor_%' and numeric_precision = 6 and numeric_scale = 3)
         or (table_name = 'parametros_teoricos' and column_name like 'tipo_cambio_%' and numeric_precision = 8 and numeric_scale = 4)
         or (table_name = 'parametros_teoricos' and column_name = 'igv_pct' and numeric_precision = 5 and numeric_scale = 2))) = 11),
  ('indices: par unico SIN filtro por activo; lote parcial; historial por (precio, created_at desc, id desc) y (created_at desc, id desc)',
    exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'precios_objetivo_par_uidx'
              and indexdef like 'CREATE UNIQUE INDEX%(genero_mundo_linea_id, agrupacion_marca_id)' and indexdef not like '%WHERE%')
    and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'precio_objetivo_eventos_lote_id_idx' and indexdef like '%WHERE (lote_id IS NOT NULL)%')
    and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'precio_objetivo_eventos_precio_created_idx'
              and indexdef like '%(precio_objetivo_id, created_at DESC, id DESC)%')
    and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'precio_objetivo_eventos_created_idx'
              and indexdef like '%(created_at DESC, id DESC)%')),
  ('las FK a perfiles llevan indice y son set null; las de precios_objetivo al arbol y a eventos son restrict',
    (select count(*) from pg_indexes where schemaname = 'public' and indexname in
       ('precios_objetivo_updated_by_id_idx', 'precio_objetivo_eventos_perfil_id_idx', 'parametros_teoricos_perfil_id_idx', 'precios_objetivo_agrupacion_marca_id_idx')) = 4
    and (select count(*) from pg_constraint where conname in ('precios_objetivo_updated_by_id_fkey', 'precio_objetivo_eventos_perfil_id_fkey', 'parametros_teoricos_perfil_id_fkey')
           and confdeltype = 'n') = 3
    and (select count(*) from pg_constraint where conname in ('precios_objetivo_genero_mundo_linea_id_fkey', 'precios_objetivo_agrupacion_marca_id_fkey',
           'precio_objetivo_eventos_precio_objetivo_id_fkey') and confdeltype = 'r') = 3),
  ('triggers: set_updated_at en precios_objetivo; inmutable (fila) y sin_vaciado (truncate) en las dos tablas de solo insercion',
    (select count(*) from pg_trigger where not tgisinternal and tgrelid = 'public.precios_objetivo'::regclass and tgname = 'set_updated_at') = 1
    and (select count(*) from pg_trigger where not tgisinternal and tgname in ('precio_objetivo_eventos_inmutable', 'precio_objetivo_eventos_sin_vaciado',
           'parametros_teoricos_inmutable', 'parametros_teoricos_sin_vaciado')) = 4);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. `check` en sus bordes (R5): adentro pasa, afuera falla con 23514. Inserción directa como dueño, deshecha siempre.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.ins_po(mx text, mn text, mc text, nota text default null, rev text default '1') returns text language sql as $f$
  select pg_temp.prueba(format(
    'insert into public.precios_objetivo (genero_mundo_linea_id, agrupacion_marca_id, pvp_maximo, pvp_minimo, marcaje, nota, revision) values (%L, %L, %s, %s, %s, %L, %s)',
    pg_temp.kk('G1'), pg_temp.kk('AUL'), mx, mn, mc, nota, rev)) $f$;
create or replace function pg_temp.ins_pt(col text, val numeric) returns text language sql as $f$
  select pg_temp.prueba(format(
    'insert into public.parametros_teoricos select * from jsonb_populate_record(null::public.parametros_teoricos, %L::jsonb)',
    jsonb_build_object('id', gen_random_uuid(), 'version', 99, 'factor_peru', 1, 'factor_panama', 1.25, 'factor_usa', 1.35,
                       'factor_europa', 1.3, 'factor_asia', 1.3, 'tipo_cambio_usd', 3.5, 'tipo_cambio_eur', 4.1, 'igv_pct', 18,
                       'created_at', now()) || jsonb_build_object(col, val))) $f$;

insert into r (caso, ok) values
  ('precios_objetivo: bordes que pasan (0.01 / 0.01 / 0.001; 99999.99 / 99999.99 / 20; minimo = maximo; nota de 200)',
    pg_temp.ins_po('0.01', '0.01', '0.001') = 'ok'
    and pg_temp.ins_po('99999.99', '99999.99', '20') = 'ok'
    and pg_temp.ins_po('49.90', '49.90', '2.5') = 'ok'
    and pg_temp.ins_po('99.90', '49.90', '2.5', repeat('n', 200)) = 'ok'),
  ('precios_objetivo: PVP 0, negativo, 0.004 (redondea a 0.00) o 100000.00 -> 23514',
    pg_temp.ins_po('0', '0.01', '2.5') = '23514'
    and pg_temp.ins_po('99.90', '0', '2.5') = '23514'
    and pg_temp.ins_po('-1', '-2', '2.5') = '23514'
    and pg_temp.ins_po('0.004', '0.004', '2.5') = '23514'
    and pg_temp.ins_po('100000.00', '49.90', '2.5') = '23514'
    and pg_temp.ins_po('100000.00', '100000.00', '2.5') = '23514'),
  ('precios_objetivo: minimo mayor que el maximo -> 23514 (precios_objetivo_rango_pvp_check)',
    pg_temp.ins_po('49.90', '49.91', '2.5') = '23514'
    and pg_temp.mensaje(format('insert into public.precios_objetivo (genero_mundo_linea_id, agrupacion_marca_id, pvp_maximo, pvp_minimo, marcaje) values (%L, %L, 10, 20, 2)',
          pg_temp.kk('G1'), pg_temp.kk('AUL'))) like '%precios_objetivo_rango_pvp_check%'),
  ('precios_objetivo: marcaje 0, negativo o 20.001 -> 23514',
    pg_temp.ins_po('99.90', '49.90', '0') = '23514'
    and pg_temp.ins_po('99.90', '49.90', '-1') = '23514'
    and pg_temp.ins_po('99.90', '49.90', '20.001') = '23514'),
  ('precios_objetivo: nota de 201, revision 0 o valores nulos -> rechazado',
    pg_temp.ins_po('99.90', '49.90', '2.5', repeat('n', 201)) = '23514'
    and pg_temp.ins_po('99.90', '49.90', '2.5', null, '0') = '23514'
    and pg_temp.ins_po('null', '49.90', '2.5') = '23502'
    and pg_temp.ins_po('99.90', '49.90', 'null') = '23502'),
  ('parametros_teoricos: bordes que pasan (factores 0.5 y 5, TC 0.5 y 20, IGV 0 y 100)',
    pg_temp.ins_pt('factor_peru', 0.5) = 'ok' and pg_temp.ins_pt('factor_panama', 5) = 'ok' and pg_temp.ins_pt('factor_usa', 0.5) = 'ok'
    and pg_temp.ins_pt('factor_europa', 5) = 'ok' and pg_temp.ins_pt('factor_asia', 0.5) = 'ok'
    and pg_temp.ins_pt('tipo_cambio_usd', 0.5) = 'ok' and pg_temp.ins_pt('tipo_cambio_usd', 20) = 'ok'
    and pg_temp.ins_pt('tipo_cambio_eur', 0.5) = 'ok' and pg_temp.ins_pt('tipo_cambio_eur', 20) = 'ok'
    and pg_temp.ins_pt('igv_pct', 0) = 'ok' and pg_temp.ins_pt('igv_pct', 100) = 'ok'),
  ('parametros_teoricos: cada factor en 0.499 y en 5.001 -> 23514',
    (select count(*) from unnest(array['factor_peru', 'factor_panama', 'factor_usa', 'factor_europa', 'factor_asia']) c(n)
      where pg_temp.ins_pt(c.n, 0.499) = '23514' and pg_temp.ins_pt(c.n, 5.001) = '23514') = 5),
  ('parametros_teoricos: TC en 0.4999 y 20.0001 -> 23514; IGV en -0.01 y 100.01 -> 23514',
    pg_temp.ins_pt('tipo_cambio_usd', 0.4999) = '23514' and pg_temp.ins_pt('tipo_cambio_usd', 20.0001) = '23514'
    and pg_temp.ins_pt('tipo_cambio_eur', 0.4999) = '23514' and pg_temp.ins_pt('tipo_cambio_eur', 20.0001) = '23514'
    and pg_temp.ins_pt('igv_pct', -0.01) = '23514' and pg_temp.ins_pt('igv_pct', 100.01) = '23514'),
  ('parametros_teoricos: version 0 -> 23514; version repetida (1) -> 23505; nota de 201 -> 23514; valor nulo -> 23502',
    pg_temp.ins_pt('version', 0) = '23514' and pg_temp.ins_pt('version', 1) = '23505'
    and pg_temp.prueba(format('insert into public.parametros_teoricos (version, factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct, nota) values (98, 1, 1, 1, 1, 1, 1, 1, 1, %L)', repeat('n', 201))) = '23514'
    and pg_temp.prueba('insert into public.parametros_teoricos (version, factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct) values (98, null, 1, 1, 1, 1, 1, 1, 1)') = '23502');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. guardar_precio_objetivo
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('g1', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into r (caso, ok) values
  ('crear: ok, accion crear, revision 1, activo, valores y updated_by_* del actor; definicion = la fila; parametros_version 1',
    pg_temp.good('g1') and pg_temp.rk('g1') ->> 'accion' = 'crear' and (pg_temp.rk('g1') ->> 'parametros_version')::integer = 1
    and (pg_temp.rk('g1') -> 'definicion' ->> 'revision')::integer = 1 and (pg_temp.rk('g1') -> 'definicion' ->> 'activo')::boolean
    and (pg_temp.rk('g1') -> 'definicion' ->> 'id')::uuid = pg_temp.pid('G1', 'AUL')
    and (select pvp_maximo = 99.90 and pvp_minimo = 49.90 and marcaje = 2.500 and nota is null and revision = 1 and activo
                and updated_by_id = pg_temp.id(2) and updated_by_nombre = 'Humo 52 2' from pg_temp.po('G1', 'AUL'))),
  ('crear: UN evento crear con antes nulo, despues, foto del nombre, origen pantalla, sin lote, parametros v1 y el actor',
    pg_temp.nev('G1', 'AUL') = 1
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.accion = 'crear'
                  and e.antes is null and e.despues = '{"pvp_maximo": 99.90, "pvp_minimo": 49.90, "marcaje": 2.500, "nota": null, "activo": true}'::jsonb
                  and e.combinacion = 'HOMBRE H52 · URBANO H52 · DENIM H52 × ULTRA LOW' and e.origen = 'pantalla' and e.lote_id is null
                  and e.archivo_nombre is null and e.parametros_version = 1 and e.perfil_id = pg_temp.id(2) and e.usuario_nombre = 'Humo 52 2'
                  and e.resumen = 'Crea · PVP 99.90 – 49.90 · marcaje 2.500'));

-- `check` de precio_objetivo_eventos (inserción directa como dueño, deshecha siempre).
create or replace function pg_temp.ins_ev(acc text, origen text, lote uuid, archivo text, extra text default '') returns text language sql as $f$
  select pg_temp.prueba(format(
    'insert into public.precio_objetivo_eventos (precio_objetivo_id, combinacion, accion, origen, lote_id, archivo_nombre, parametros_version, resumen, despues) select %L, %s',
    pg_temp.pid('G1', 'AUL'),
    case when extra = '' then format('%L, %L, %L, %L, %L, 1, null, %L', 'X × Y', acc, origen, lote, archivo, '{}') else extra end)) $f$;
insert into r (caso, ok) values
  ('eventos: pantalla sin lote ni archivo pasa; importacion con lote (con o sin archivo) pasa',
    pg_temp.ins_ev('editar', 'pantalla', null, null) = 'ok'
    and pg_temp.ins_ev('crear', 'importacion', gen_random_uuid(), 'a.xlsx') = 'ok'
    and pg_temp.ins_ev('reactivar', 'importacion', gen_random_uuid(), null) = 'ok'),
  ('eventos: accion u origen fuera de catalogo -> 23514',
    pg_temp.ins_ev('borrar', 'pantalla', null, null) = '23514' and pg_temp.ins_ev('editar', 'excel', null, null) = '23514'),
  ('eventos: importacion sin lote, pantalla con lote o pantalla con archivo -> 23514',
    pg_temp.ins_ev('editar', 'importacion', null, 'a.xlsx') = '23514'
    and pg_temp.ins_ev('editar', 'pantalla', gen_random_uuid(), null) = '23514'
    and pg_temp.ins_ev('editar', 'pantalla', null, 'a.xlsx') = '23514'),
  ('eventos: combinacion vacia o de 301, resumen de 501, archivo de 201 o vacio, parametros_version 0 -> 23514',
    pg_temp.ins_ev(null, null, null, null, format('%L, %L, %L, null, null, 1, null, null', '', 'editar', 'pantalla')) = '23514'
    and pg_temp.ins_ev(null, null, null, null, format('%L, %L, %L, null, null, 1, null, null', repeat('c', 301), 'editar', 'pantalla')) = '23514'
    and pg_temp.ins_ev(null, null, null, null, format('%L, %L, %L, null, null, 1, %L, null', 'X', 'editar', 'pantalla', repeat('r', 501))) = '23514'
    and pg_temp.ins_ev(null, null, null, null, format('%L, %L, %L, null, null, 1, %L, null', 'X', 'editar', 'pantalla', repeat('r', 500))) = 'ok'
    and pg_temp.ins_ev('crear', 'importacion', gen_random_uuid(), repeat('a', 201)) = '23514'
    and pg_temp.ins_ev('crear', 'importacion', gen_random_uuid(), '') = '23514'
    and pg_temp.ins_ev(null, null, null, null, format('%L, %L, %L, null, null, 0, null, null', 'X', 'editar', 'pantalla')) = '23514');

create temp table h_g1 as select pg_temp.huella() h;
insert into res values ('g1_igual', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 1, pg_temp.vals(99.90, 49.90, 2.5, '   ')));
insert into res values ('g1_redondeo', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 1, pg_temp.vals(99.899, 49.9049, 2.4999999)));
insert into res values ('g1_nula', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), null, pg_temp.vals(109.90, 49.90, 2.5)));
insert into res values ('g1_vieja', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 7, pg_temp.vals(109.90, 49.90, 2.5)));
insert into r (caso, ok) values
  ('sin cambios (nota en blanco = nula): ok, accion sin_cambios, no escribe fila ni evento (R9)',
    pg_temp.good('g1_igual') and pg_temp.rk('g1_igual') ->> 'accion' = 'sin_cambios' and (pg_temp.rk('g1_igual') -> 'definicion' ->> 'revision')::integer = 1),
  ('sin cambios por redondeo (99.899 -> 99.90, 49.9049 -> 49.90, 2.4999999 -> 2.500): sin_cambios',
    pg_temp.good('g1_redondeo') and pg_temp.rk('g1_redondeo') ->> 'accion' = 'sin_cambios'),
  ('revision nula sobre una fila existente -> precio_cambio con la revision actual (I4); revision vieja -> precio_cambio',
    pg_temp.mot('g1_nula') = 'precio_cambio' and (pg_temp.rk('g1_nula') ->> 'revision')::integer = 1
    and pg_temp.mot('g1_vieja') = 'precio_cambio' and (pg_temp.rk('g1_vieja') ->> 'revision')::integer = 1),
  ('nada de lo anterior escribio (huella igual, un solo evento)',
    pg_temp.huella() = (select h from h_g1) and pg_temp.nev('G1', 'AUL') = 1);

insert into res values ('g1_e1', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 1, pg_temp.vals(109.90, 49.90, 2.4999999, ' solo outlet ')));
insert into r (caso, ok) values
  ('editar: accion editar, revision 2, PVP max 109.90, marcaje 2.500 (redondeado), nota recortada',
    pg_temp.good('g1_e1') and pg_temp.rk('g1_e1') ->> 'accion' = 'editar'
    and (select revision = 2 and pvp_maximo = 109.90 and marcaje = 2.500 and nota = 'solo outlet' from pg_temp.po('G1', 'AUL'))),
  ('editar: evento editar con antes y despues y resumen solo de lo que cambio',
    pg_temp.nev('G1', 'AUL', 'editar') = 1
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.accion = 'editar'
                  and (e.antes ->> 'pvp_maximo')::numeric = 99.90 and (e.despues ->> 'pvp_maximo')::numeric = 109.90
                  and e.despues ->> 'nota' = 'solo outlet' and (e.antes ->> 'activo')::boolean and (e.despues ->> 'activo')::boolean
                  and e.resumen = 'PVP máx 99.90 → 109.90 · nota «solo outlet»'));

create temp table h_e1 as select pg_temp.huella() h;
insert into res values ('g1_e1_vieja', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 1, pg_temp.vals(119.90, 49.90, 2.5)));
insert into r (caso, ok) values
  ('R8: guardar con la revision vieja (1) -> precio_cambio con revision 2 y no escribe',
    pg_temp.mot('g1_e1_vieja') = 'precio_cambio' and (pg_temp.rk('g1_e1_vieja') ->> 'revision')::integer = 2 and pg_temp.huella() = (select h from h_e1));

insert into res values ('g1_e2', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 2, pg_temp.vals(109.90, 39.90, 2.6, 'solo outlet')));
insert into res values ('g1_e3', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 3, pg_temp.vals(109.90, 39.90, 2.6)));
insert into r (caso, ok) values
  ('editar: resumen «PVP mín 49.90 → 39.90 · marcaje 2.500 → 2.600»; quitar la nota -> «sin nota»',
    pg_temp.good('g1_e2') and pg_temp.good('g1_e3') and pg_temp.rev('G1', 'AUL') = 4
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.resumen = 'PVP mín 49.90 → 39.90 · marcaje 2.500 → 2.600')
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.resumen = 'sin nota'));

-- Motivos de existencia y vigencia (R6). La línea POLOS se desactiva DESPUÉS de definir G3 × RECONOCIDO (para quitarla fuera de vigencia).
insert into res values ('g3', pg_temp.r_g(pg_temp.kk('G3'), pg_temp.kk('AREC'), null, pg_temp.vals(59.90, 39.90, 2.5)));
update public.lineas set activo = false where id = pg_temp.kk('LPOLOS');
create temp table h_vig as select pg_temp.huella() h;
insert into res values ('m_gml', pg_temp.r_g(gen_random_uuid(), pg_temp.kk('AUL'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_ambos', pg_temp.r_g(gen_random_uuid(), gen_random_uuid(), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_agr', pg_temp.r_g(pg_temp.kk('G1'), gen_random_uuid(), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_nodo', pg_temp.r_g(pg_temp.kk('G4'), pg_temp.kk('AUL'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_linea', pg_temp.r_g(pg_temp.kk('G3'), pg_temp.kk('AREC'), 1, pg_temp.vals(69.90, 39.90, 2.5)));
insert into res values ('m_genero', pg_temp.r_g(pg_temp.kk('G5'), pg_temp.kk('AUL'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_agr_ina', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AINA'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('m_valores', pg_temp.r_g(pg_temp.kk('G2'), pg_temp.kk('AUL'), null, pg_temp.vals(49.90, 99.90, 2.5)));
insert into r (caso, ok) values
  ('G3 x RECONOCIDO se definio antes de desactivar su linea', pg_temp.good('g3') and pg_temp.rev('G3', 'AREC') = 1),
  ('GML inexistente -> gml_no_encontrado (tambien si la agrupacion tampoco existe); agrupacion inexistente -> agrupacion_no_encontrada',
    pg_temp.mot('m_gml') = 'gml_no_encontrado' and pg_temp.mot('m_ambos') = 'gml_no_encontrado' and pg_temp.mot('m_agr') = 'agrupacion_no_encontrada'),
  ('R6: nodo inactivo, linea inactiva (aun con la revision correcta), genero inactivo o agrupacion inactiva -> combinacion_no_vigente',
    pg_temp.mot('m_nodo') = 'combinacion_no_vigente' and pg_temp.mot('m_linea') = 'combinacion_no_vigente'
    and pg_temp.mot('m_genero') = 'combinacion_no_vigente' and pg_temp.mot('m_agr_ina') = 'combinacion_no_vigente'),
  ('minimo > maximo por la funcion: lo rechaza el check (23514), no un motivo',
    pg_temp.rk('m_valores') ->> 'error' = '23514'),
  ('ningun rechazo escribio nada (huella igual)', pg_temp.huella() = (select h from h_vig));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. quitar_precio_objetivo y reactivar (R7)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table h_q as select pg_temp.huella() h;
insert into res values ('q_vieja', pg_temp.r_q(pg_temp.pid('G1', 'AUL'), 3));
insert into res values ('q_nula', pg_temp.r_q(pg_temp.pid('G1', 'AUL'), null));
insert into res values ('q_noexiste', pg_temp.r_q(gen_random_uuid(), 1));
insert into r (caso, ok) values
  ('quitar con revision vieja o nula -> precio_cambio (revision 4); id inexistente -> no_encontrado; nada escrito',
    pg_temp.mot('q_vieja') = 'precio_cambio' and (pg_temp.rk('q_vieja') ->> 'revision')::integer = 4
    and pg_temp.mot('q_nula') = 'precio_cambio' and pg_temp.mot('q_noexiste') = 'no_encontrado' and pg_temp.huella() = (select h from h_q));

insert into res values ('q1', pg_temp.r_q(pg_temp.pid('G1', 'AUL'), 4, pg_temp.act(1)));
insert into res values ('q1_otra', pg_temp.r_q(pg_temp.pid('G1', 'AUL'), 5));
insert into res values ('q3', pg_temp.r_q(pg_temp.pid('G3', 'AREC'), 1));
insert into r (caso, ok) values
  ('quitar: ok, activo false, revision 5, conserva los valores, updated_by del actor',
    pg_temp.good('q1') and (pg_temp.rk('q1') -> 'definicion' ->> 'activo')::boolean = false
    and (select not activo and revision = 5 and pvp_maximo = 109.90 and pvp_minimo = 39.90 and marcaje = 2.600 and updated_by_id = pg_temp.id(1)
           from pg_temp.po('G1', 'AUL'))),
  ('quitar: evento quitar con antes.activo true, despues.activo false y resumen «Quita · …»',
    pg_temp.nev('G1', 'AUL', 'quitar') = 1
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.accion = 'quitar'
                  and (e.antes ->> 'activo')::boolean and not (e.despues ->> 'activo')::boolean and e.origen = 'pantalla'
                  and e.resumen = 'Quita · PVP 109.90 – 39.90 · marcaje 2.600' and e.perfil_id = pg_temp.id(1))),
  ('quitar otra vez -> ya_quitado (con revision 5)', pg_temp.mot('q1_otra') = 'ya_quitado' and (pg_temp.rk('q1_otra') ->> 'revision')::integer = 5),
  ('R6: quitar se permite fuera de vigencia (G3 con la linea inactiva)', pg_temp.good('q3') and not (pg_temp.po('G3', 'AREC')).activo);

create temp table h_r as select pg_temp.huella() h;
insert into res values ('r_nula', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), null, pg_temp.vals(99.90, 49.90, 2.5)));
insert into res values ('r_vieja', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 4, pg_temp.vals(99.90, 49.90, 2.5)));
insert into r (caso, ok) values
  ('reactivar con revision nula (I4) o vieja -> precio_cambio con revision 5; nada escrito',
    pg_temp.mot('r_nula') = 'precio_cambio' and (pg_temp.rk('r_nula') ->> 'revision')::integer = 5
    and pg_temp.mot('r_vieja') = 'precio_cambio' and pg_temp.huella() = (select h from h_r));
create temp table id_g1 as select pg_temp.pid('G1', 'AUL') v;
insert into res values ('r1', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AUL'), 5, pg_temp.vals(109.90, 39.90, 2.6)));
insert into r (caso, ok) values
  ('reactivar con la revision de la fila inactiva, aunque los valores sean los mismos: accion reactivar, MISMA fila, revision 6, activo',
    pg_temp.good('r1') and pg_temp.rk('r1') ->> 'accion' = 'reactivar'
    and (select id = (select v from id_g1) and revision = 6 and activo from pg_temp.po('G1', 'AUL'))
    and (select count(*) from public.precios_objetivo where genero_mundo_linea_id = pg_temp.kk('G1') and agrupacion_marca_id = pg_temp.kk('AUL')) = 1),
  ('reactivar: evento reactivar con antes.activo false y resumen «Reactiva · …»',
    exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G1', 'AUL') and e.accion = 'reactivar'
              and not (e.antes ->> 'activo')::boolean and (e.despues ->> 'activo')::boolean
              and e.resumen = 'Reactiva · PVP 109.90 – 39.90 · marcaje 2.600')),
  ('R9: un evento por escritura: G1 x ULTRA LOW tiene 6 (crear, 3 editar, quitar, reactivar)',
    pg_temp.nev('G1', 'AUL') = 6 and pg_temp.nev('G1', 'AUL', 'crear') = 1 and pg_temp.nev('G1', 'AUL', 'editar') = 3
    and pg_temp.nev('G1', 'AUL', 'quitar') = 1 and pg_temp.nev('G1', 'AUL', 'reactivar') = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. guardar_parametros_teoricos (R15) y parametros_version en los eventos
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.par(usd numeric, extra jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('factor_peru', 1, 'factor_panama', 1.25, 'factor_usa', 1.35, 'factor_europa', 1.3, 'factor_asia', 1.3,
                            'tipo_cambio_usd', usd, 'tipo_cambio_eur', 4.1, 'igv_pct', 18, 'nota', null) || extra $f$;
insert into res values ('p_base', pg_temp.r_p(2, pg_temp.par(3.6)));
insert into res values ('p_igual', pg_temp.r_p(1, pg_temp.par(3.50004, '{"factor_peru": 1.0004, "tipo_cambio_eur": 4.10001, "igv_pct": 18.004, "nota": "solo cambio la nota"}')));
insert into r (caso, ok) values
  ('base_version distinta de la vigente -> parametros_cambiaron con version 1, sin escribir',
    pg_temp.mot('p_base') = 'parametros_cambiaron' and (pg_temp.rk('p_base') ->> 'version')::integer = 1),
  ('los mismos valores despues del redondeo de cada columna (y otra nota) -> sin_cambios, sin version nueva',
    pg_temp.good('p_igual') and pg_temp.rk('p_igual') ->> 'accion' = 'sin_cambios' and (pg_temp.rk('p_igual') -> 'vigente' ->> 'version')::integer = 1
    and (select count(*) from public.parametros_teoricos) = 1);
insert into res values ('p_v2', pg_temp.r_p(1, pg_temp.par(3.60004, '{"nota": "  TC de diciembre  "}')));
insert into res values ('p_v2_vieja', pg_temp.r_p(1, pg_temp.par(3.7)));
insert into r (caso, ok) values
  ('TC USD 3.6: accion guardada, version 2 con 3.6000, el resto igual, nota recortada y el actor',
    pg_temp.good('p_v2') and pg_temp.rk('p_v2') ->> 'accion' = 'guardada' and (pg_temp.rk('p_v2') -> 'vigente' ->> 'version')::integer = 2
    and exists (select 1 from public.parametros_teoricos where version = 2 and tipo_cambio_usd = 3.6000 and tipo_cambio_eur = 4.1000 and factor_usa = 1.350
                  and igv_pct = 18.00 and nota = 'TC de diciembre' and perfil_id = pg_temp.id(1) and usuario_nombre = 'Humo 52 1')
    and pg_temp.vig() = 2),
  ('guardar con la base vieja (1) despues de la v2 -> parametros_cambiaron con version 2',
    pg_temp.mot('p_v2_vieja') = 'parametros_cambiaron' and (pg_temp.rk('p_v2_vieja') ->> 'version')::integer = 2 and pg_temp.vig() = 2);
insert into res values ('g2', pg_temp.r_g(pg_temp.kk('G2'), pg_temp.kk('AREC'), null, pg_temp.vals(129.90, 39.90, 2.6)));
insert into r (caso, ok) values
  ('un guardado despues de la v2 deja parametros_version 2 en su evento y en la respuesta',
    pg_temp.good('g2') and (pg_temp.rk('g2') ->> 'parametros_version')::integer = 2
    and exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G2', 'AREC') and e.parametros_version = 2
                  and e.combinacion = 'MUJER H52 · CASUAL H52 · BLUSAS H52 × RECONOCIDO'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Inmutabilidad de las dos tablas de solo inserción (R9, R15)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('duenio: UPDATE y DELETE de eventos y parametros los rechaza el trigger (23001, «inmutable»)',
    pg_temp.estado($q$update public.precio_objetivo_eventos set resumen = 'x'$q$) = '23001'
    and pg_temp.estado($q$delete from public.precio_objetivo_eventos$q$) = '23001'
    and pg_temp.estado($q$update public.parametros_teoricos set tipo_cambio_usd = 9$q$) = '23001'
    and pg_temp.estado($q$delete from public.parametros_teoricos$q$) = '23001'
    and pg_temp.mensaje($q$update public.parametros_teoricos set nota = 'x'$q$) like '%inmutable%');
-- TRUNCATE en sentencias aparte: no puede correr mientras otra consulta de la MISMA sentencia lee la tabla (55006).
insert into r (caso, ok) values ('duenio: TRUNCATE de precio_objetivo_eventos -> 23001', pg_temp.estado('truncate public.precio_objetivo_eventos') = '23001');
insert into r (caso, ok) values ('duenio: TRUNCATE de parametros_teoricos -> 23001', pg_temp.estado('truncate public.parametros_teoricos') = '23001');
insert into r (caso, ok) values
  ('service_role: UPDATE, DELETE y TRUNCATE los frena el permiso (42501) en las dos tablas',
    pg_temp.estado($q$update public.precio_objetivo_eventos set resumen = 'x'$q$, 'service_role') = '42501'
    and pg_temp.estado($q$delete from public.precio_objetivo_eventos$q$, 'service_role') = '42501'
    and pg_temp.estado($q$truncate public.precio_objetivo_eventos$q$, 'service_role') = '42501'
    and pg_temp.estado($q$update public.parametros_teoricos set nota = 'x'$q$, 'service_role') = '42501'
    and pg_temp.estado($q$delete from public.parametros_teoricos$q$, 'service_role') = '42501'
    and pg_temp.estado($q$truncate public.parametros_teoricos$q$, 'service_role') = '42501');

-- Segunda barrera: aunque alguien devolviera los privilegios a service_role, el trigger sigue rechazando.
grant update, delete, truncate on public.precio_objetivo_eventos, public.parametros_teoricos to service_role;
insert into r (caso, ok) values
  ('aun con update, delete y truncate concedidos, service_role sigue rechazado por el trigger (23001)',
    pg_temp.estado($q$update public.precio_objetivo_eventos set resumen = 'x'$q$, 'service_role') = '23001'
    and pg_temp.estado($q$delete from public.precio_objetivo_eventos$q$, 'service_role') = '23001'
    and pg_temp.estado($q$truncate public.precio_objetivo_eventos$q$, 'service_role') = '23001'
    and pg_temp.estado($q$update public.parametros_teoricos set nota = 'x'$q$, 'service_role') = '23001'
    and pg_temp.estado($q$delete from public.parametros_teoricos$q$, 'service_role') = '23001'
    and pg_temp.estado($q$truncate public.parametros_teoricos$q$, 'service_role') = '23001'),
  ('poner perfil_id en NULL y cambiar otra columna a la vez sigue prohibido; un UPDATE que no cambia nada tambien; poner un perfil tambien',
    pg_temp.estado($q$update public.precio_objetivo_eventos set perfil_id = null, resumen = 'cambiado' where perfil_id is not null$q$, 'service_role') = '23001'
    and pg_temp.estado($q$update public.precio_objetivo_eventos set resumen = resumen$q$, 'service_role') = '23001'
    and pg_temp.estado(format('update public.parametros_teoricos set perfil_id = %L where perfil_id is null', pg_temp.id(1))) = '23001');
revoke update, delete, truncate on public.precio_objetivo_eventos, public.parametros_teoricos from service_role;
insert into r (caso, ok) values
  ('se devolvieron los privilegios: service_role vuelve a tener solo select e insert en las dos',
    (select count(*) from unnest(array['precio_objetivo_eventos', 'parametros_teoricos']) t(n) cross join privs
      where privs.p not in ('select', 'insert') and has_table_privilege('service_role', 'public.' || t.n, privs.p)) = 0);

-- Borrar un usuario (decisión 60): el perfil X define una combinación y guarda la v3; al borrarlo, solo quedan en NULL perfil_id y
-- updated_by_id (las FK set null pasan el trigger) y se conservan los nombres.
insert into res values ('x_g', pg_temp.r_g(pg_temp.kk('G2'), pg_temp.kk('AUL'), null, pg_temp.vals(79.90, 49.90, 2.5), pg_temp.act(3)));
insert into res values ('x_p', pg_temp.r_p(2, pg_temp.par(3.5), pg_temp.act(3)));
insert into r (caso, ok) values
  ('el perfil X definio G2 x ULTRA LOW y guardo la v3 (USD de vuelta a 3.5)', pg_temp.good('x_g') and pg_temp.good('x_p') and pg_temp.vig() = 3);
insert into r (caso, ok) values ('borrar el perfil X no lo frena ningun trigger', pg_temp.estado(format('delete from public.perfiles where id = %L', pg_temp.id(3))) = 'ok');
insert into r (caso, ok) values
  ('tras borrar el perfil: perfil_id y updated_by_id en NULL, nombres conservados, nada mas cambia',
    exists (select 1 from public.precio_objetivo_eventos e where e.precio_objetivo_id = pg_temp.pid('G2', 'AUL') and e.accion = 'crear'
              and e.perfil_id is null and e.usuario_nombre = 'Humo 52 3' and e.resumen = 'Crea · PVP 79.90 – 49.90 · marcaje 2.500')
    and exists (select 1 from public.parametros_teoricos where version = 3 and perfil_id is null and usuario_nombre = 'Humo 52 3' and tipo_cambio_usd = 3.5)
    and (select updated_by_id is null and updated_by_nombre = 'Humo 52 3' and revision = 1 from pg_temp.po('G2', 'AUL'))
    and (select count(*) from public.precio_objetivo_eventos where perfil_id = pg_temp.id(3)) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. importar_precios_objetivo (R10): todo o nada
-- ---------------------------------------------------------------------------------------------------------------------
-- Estado de partida: G1 x UL activa (rev 6); G2 x REC activa (rev 1); G2 x UL activa (rev 1); G3 x REC quitada y fuera de vigencia.
-- Se quita G2 x UL para tener una fila reactivable (rev 2).
insert into res values ('i_prep', pg_temp.r_q(pg_temp.pid('G2', 'AUL'), 1));
-- Lote válido: crear G1 x MID, editar G1 x UL, reactivar G2 x UL, editar G2 x REC y una fila igual (G2 x REC no: ya va editada; se usa
-- G1 x REC creada aparte) que debe contar como sin_cambios.
insert into res values ('i_prep2', pg_temp.r_g(pg_temp.kk('G1'), pg_temp.kk('AREC'), null, pg_temp.vals(89.90, 59.90, 2.4)));
create temp table lote as select jsonb_build_array(
  pg_temp.fila('G1', 'AMID', null, 69.90, 29.90, 2.45, 'nueva'),
  pg_temp.fila('G1', 'AUL', 6, 99.90, 49.90, 2.5),
  pg_temp.fila('G2', 'AUL', 2, 79.90, 49.90, 2.5),
  pg_temp.fila('G2', 'AREC', 1, 139.90, 39.90, 2.6),
  pg_temp.fila('G1', 'AREC', 1, 89.90, 59.90, 2.4)) as f;
create temp table h_i as select pg_temp.huella() h;
create temp table nev0 as select count(*) as n from public.precio_objetivo_eventos;

insert into res values ('i_rev', pg_temp.r_i((select jsonb_set(f, '{3,revision_esperada}', '7') from lote)));
insert into res values ('i_rev_crear', pg_temp.r_i((select jsonb_set(f, '{0,revision_esperada}', '1') from lote)));
insert into res values ('i_rev_nula', pg_temp.r_i((select jsonb_set(f, '{1,revision_esperada}', 'null') from lote)));
insert into res values ('i_vig', pg_temp.r_i((select f || jsonb_build_array(
    pg_temp.fila('G3', 'AREC', 2, 59.90, 39.90, 2.5), pg_temp.fila('G1', 'AINA', null, 59.90, 39.90, 2.5),
    jsonb_build_object('gml_id', gen_random_uuid(), 'agrupacion_marca_id', pg_temp.kk('AUL'), 'revision_esperada', null,
                       'pvp_maximo', 1, 'pvp_minimo', 1, 'marcaje', 1, 'nota', null)) from lote)));
insert into res values ('i_check', pg_temp.r_i((select jsonb_set(f, '{3,pvp_minimo}', '200') from lote)));
insert into res values ('i_muchas', pg_temp.r_i((select jsonb_agg(pg_temp.fila('G1', 'AUL', 6, 99.90, 49.90, 2.5)) from generate_series(1, 5001))));
insert into res values ('i_dup', pg_temp.r_i((select f || jsonb_build_array(f -> 1) from lote)));
insert into res values ('i_no_arreglo', pg_temp.r_i('{}'));
insert into res values ('i_vacio', pg_temp.r_i('[]'));
insert into r (caso, ok) values
  ('preparacion: G2 x UL quitada (rev 2) y G1 x REC creada (rev 1)',
    pg_temp.good('i_prep') and pg_temp.good('i_prep2') and pg_temp.rev('G2', 'AUL') = 2 and pg_temp.rev('G1', 'AREC') = 1),
  ('R10 h: una revision esperada distinta en una de cinco filas -> precios_cambiaron con esa clave',
    pg_temp.mot('i_rev') = 'precios_cambiaron' and pg_temp.rk('i_rev') -> 'claves' = jsonb_build_array(pg_temp.clave('G2', 'AREC'))),
  ('R10 h: crear con revision esperada (no hay fila) o fila existente con revision esperada nula -> precios_cambiaron',
    pg_temp.mot('i_rev_crear') = 'precios_cambiaron' and pg_temp.rk('i_rev_crear') -> 'claves' = jsonb_build_array(pg_temp.clave('G1', 'AMID'))
    and pg_temp.mot('i_rev_nula') = 'precios_cambiaron' and pg_temp.rk('i_rev_nula') -> 'claves' = jsonb_build_array(pg_temp.clave('G1', 'AUL'))),
  ('R10 e: linea inactiva, agrupacion inactiva o GML inexistente -> combinacion_no_vigente con las 3 claves',
    pg_temp.mot('i_vig') = 'combinacion_no_vigente' and jsonb_array_length(pg_temp.rk('i_vig') -> 'claves') = 3
    and pg_temp.rk('i_vig') -> 'claves' @> jsonb_build_array(pg_temp.clave('G3', 'AREC'), pg_temp.clave('G1', 'AINA'))),
  ('todo o nada: un check que falla en una fila de G2 (despues de escribir las de G1; minimo > maximo) aborta la importacion entera (23514)',
    pg_temp.rk('i_check') ->> 'error' = '23514'),
  ('mas de 5000 filas -> demasiadas_filas; par repetido o p_filas que no es arreglo -> error 22023 (programacion de la API)',
    pg_temp.mot('i_muchas') = 'demasiadas_filas' and pg_temp.rk('i_dup') ->> 'error' = '22023' and pg_temp.rk('i_no_arreglo') ->> 'error' = '22023'),
  ('arreglo vacio: ok sin lote ni escritura',
    pg_temp.good('i_vacio') and pg_temp.rk('i_vacio') -> 'lote_id' = 'null'::jsonb and (pg_temp.rk('i_vacio') -> 'conteos' ->> 'crear')::integer = 0),
  ('ningun rechazo escribio nada: huella igual (filas, revisiones, eventos y parametros)', pg_temp.huella() = (select h from h_i));

-- unique_violation simulado (I9): en una sola sesión no se puede crear el par «entre la vista previa y el candado», así que un trigger de
-- prueba (dentro de esta transacción, que termina en rollback) lanza unique_violation al insertar G2 x MID. G1 x UL (que se edita ANTES,
-- por el orden de los GML) debe quedar como estaba.
create or replace function public.tg_humo52_choque() returns trigger language plpgsql as $f$
begin
  if current_setting('vt.humo52_choque', true) = 'si' and new.genero_mundo_linea_id = '00000000-0000-4000-8052-000000000102'::uuid then
    raise exception 'choque simulado' using errcode = 'unique_violation';
  end if;
  return new;
end $f$;
create trigger humo52_choque before insert on public.precios_objetivo for each row execute function public.tg_humo52_choque();
select set_config('vt.humo52_choque', 'si', false) \gset
insert into res values ('i_choque', pg_temp.r_i(jsonb_build_array(
  pg_temp.fila('G1', 'AUL', 6, 99.90, 49.90, 2.5), pg_temp.fila('G2', 'AMID', null, 59.90, 29.90, 2.5))));
select set_config('vt.humo52_choque', '', false) \gset
insert into r (caso, ok) values
  ('I9: unique_violation en la segunda fila -> precios_cambiaron con las claves a crear, y la edicion de la primera se deshizo (huella igual)',
    pg_temp.mot('i_choque') = 'precios_cambiaron' and pg_temp.rk('i_choque') -> 'claves' = jsonb_build_array(pg_temp.clave('G2', 'AMID'))
    and pg_temp.huella() = (select h from h_i) and pg_temp.rev('G1', 'AUL') = 6);

insert into res values ('i_ok', pg_temp.r_i((select f from lote), ' plantilla precios.xlsx ', pg_temp.act(1)));
insert into r (caso, ok) values
  ('aplicar: ok; conteos crear 1, editar 2, reactivar 1, sin_cambios 1; parametros_version vigente; lote_id devuelto',
    pg_temp.good('i_ok') and pg_temp.rk('i_ok') -> 'conteos' = '{"crear": 1, "editar": 2, "reactivar": 1, "sin_cambios": 1}'::jsonb
    and (pg_temp.rk('i_ok') ->> 'parametros_version')::integer = pg_temp.vig() and (pg_temp.rk('i_ok') ->> 'lote_id') is not null),
  ('aplicar: revisiones (creada 1, editadas +1, reactivada +1, igual sin tocar) y valores nuevos',
    pg_temp.rev('G1', 'AMID') = 1 and pg_temp.rev('G1', 'AUL') = 7 and pg_temp.rev('G2', 'AUL') = 3 and pg_temp.rev('G2', 'AREC') = 2
    and pg_temp.rev('G1', 'AREC') = 1 and (pg_temp.po('G2', 'AUL')).activo
    and (select pvp_maximo = 69.90 and pvp_minimo = 29.90 and marcaje = 2.450 and nota = 'nueva' and updated_by_id = pg_temp.id(1) from pg_temp.po('G1', 'AMID'))
    and (pg_temp.po('G2', 'AREC')).pvp_maximo = 139.90),
  ('R10 i: exactamente 4 eventos nuevos, todos con el MISMO lote_id (el devuelto), origen importacion, archivo recortado y el actor',
    (select count(*) from public.precio_objetivo_eventos) = (select n from nev0) + 4
    and (select count(*) from public.precio_objetivo_eventos where lote_id = (pg_temp.rk('i_ok') ->> 'lote_id')::uuid and origen = 'importacion'
           and archivo_nombre = 'plantilla precios.xlsx' and perfil_id = pg_temp.id(1) and parametros_version = pg_temp.vig()) = 4
    and (select count(distinct lote_id) from public.precio_objetivo_eventos where origen = 'importacion') = 1),
  ('aplicar: acciones de los eventos del lote = crear, editar x2, reactivar (la fila igual no deja evento)',
    (select array_agg(accion order by accion) from public.precio_objetivo_eventos where lote_id = (pg_temp.rk('i_ok') ->> 'lote_id')::uuid)
      = array['crear', 'editar', 'editar', 'reactivar']
    and not exists (select 1 from public.precio_objetivo_eventos where lote_id is not null and precio_objetivo_id = pg_temp.pid('G1', 'AREC'))),
  ('aplicar: el evento reactivar del lote trae antes.activo false; el de crear, antes nulo y la foto del nombre',
    exists (select 1 from public.precio_objetivo_eventos where lote_id = (pg_temp.rk('i_ok') ->> 'lote_id')::uuid and accion = 'reactivar'
              and precio_objetivo_id = pg_temp.pid('G2', 'AUL') and not (antes ->> 'activo')::boolean)
    and exists (select 1 from public.precio_objetivo_eventos where lote_id = (pg_temp.rk('i_ok') ->> 'lote_id')::uuid and accion = 'crear'
              and antes is null and combinacion = 'HOMBRE H52 · URBANO H52 · DENIM H52 × MID VALUE'));

create temp table h_i2 as select pg_temp.huella() h;
insert into res values ('i_otra_vez', pg_temp.r_i(jsonb_build_array(
  pg_temp.fila('G1', 'AMID', 1, 69.90, 29.90, 2.45, 'nueva'), pg_temp.fila('G1', 'AUL', 7, 99.90, 49.90, 2.5))));
insert into r (caso, ok) values
  ('importar otra vez lo mismo con las revisiones nuevas: todo sin_cambios, lote_id nulo, nada escrito',
    pg_temp.good('i_otra_vez') and pg_temp.rk('i_otra_vez') -> 'conteos' = '{"crear": 0, "editar": 0, "reactivar": 0, "sin_cambios": 2}'::jsonb
    and pg_temp.rk('i_otra_vez') -> 'lote_id' = 'null'::jsonb and pg_temp.huella() = (select h from h_i2)),
  ('R10 j: importar nunca quita (ningun evento quitar con origen importacion)',
    not exists (select 1 from public.precio_objetivo_eventos where origen = 'importacion' and accion = 'quitar'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
