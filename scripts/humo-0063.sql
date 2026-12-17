-- Humo SQL de la migración 0063 (M8 · 08l2, Necesidades de compra por temporada, marcador 08L2). Ficha:
-- docs/modulos/08l2-necesidades-por-temporada.md §2.3, §6.1 y R42.
--   * idempotencia: la migración se aplica DOS veces seguidas dentro del humo; queda registrada una vez;
--   * estructura: las tres columnas (`fin_verano`, `fin_invierno`, `objetivo_fuera`) con su tipo, NOT NULL, default y `check` con nombre; las
--     filas viejas quedan con 4, 9 y 5.0; la tabla sigue con RLS, sin políticas y con SOLO select e insert para service_role;
--   * `check` en sus bordes: 1 y 12 aceptados; 0 y 13 rechazados en los fines; 0.9 y 12.1 rechazados en `objetivo_fuera`; sin `check` cruzado
--     con la reposición (objetivo fuera 1.0 con reposición 6 se acepta);
--   * inmutabilidad: un `update` de `fin_verano` falla (también como service_role) y el `truncate` sigue fallando;
--   * función: misma firma, security invoker, search_path vacío, cuerpo sin `--`, comentario que cita la 0063, `execute` solo para
--     service_role; `sin_cambios` con los nueve valores iguales (también por redondeo de `objetivo_fuera`); `guardada` si solo cambia
--     `objetivo_fuera` o un fin; sin las claves nuevas conserva las de la vigente; valores fuera de rango los rechaza la tabla;
--   * guardar NO cambia `flujo_huella_base()`.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0063_necesidades_temporada.sql`):
--   1. service postgresql start            (o pg_ctlcluster 16 main start)
--   2. VT_DB=vector_two_08l2 bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_08l2 bash scripts/correr-humos.sh scripts/humo-0063.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfiles «Humo 63 n», @example.invalid).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0063_necesidades_temporada.sql
\i supabase/migrations/0063_necesidades_temporada.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8063-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.err(n text) returns text language sql as $f$ select v ->> 'error' from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'usuario_nombre', 'Humo 63 ' || n) $f$;
-- Los campos de la vigente (los que arma `servicio.ts` con el cuerpo validado), sin las claves nuevas; se suman con `||`.
create or replace function pg_temp.base_par() returns jsonb language sql as $f$
  select jsonb_build_object('objetivo', objetivo, 'reposicion', reposicion, 'desde_offset', desde_offset, 'hasta_offset', hasta_offset,
                            'lead_meses', lead_meses, 'base_venta', base_venta, 'nota', null)
    from public.necesidades_parametros order by version desc limit 1 $f$;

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
create or replace function pg_temp.prueba(q text) returns text language plpgsql as $f$
begin
  execute q;
  raise exception 'deshacer' using errcode = 'VT999';
exception when others then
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
-- Un INSERT directo (como dueño) con valores válidos salvo los tres nuevos; para probar los `check`.
create or replace function pg_temp.ins(fv text, fi text, ofu text, rp text default '3') returns text language sql as $f$
  select format('insert into public.necesidades_parametros (version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, fin_verano, fin_invierno, objetivo_fuera, usuario_nombre) values (900, 6, %s, 1, 7, 2, ''decidido_o_propuesto'', %s, %s, %s, ''X'')',
                rp, fv, fi, ofu) $f$;

-- Fixture: dos perfiles inventados.
insert into auth.users (id, email) values (pg_temp.id(1), 'h63a@example.invalid'), (pg_temp.id(2), 'h63p@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h63a@example.invalid', 'Humo 63 A', 'admin', true),
  (pg_temp.id(2), 'h63p@example.invalid', 'Humo 63 P', 'planner', true);

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, estructura, filas viejas, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('idempotencia: aplicada dos veces dentro del humo, registrada una sola vez en migraciones_aplicadas (con el marcador 08L2)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0063_necesidades_temporada' and nota like '%08L2%') = 1),
  ('las tres columnas nuevas: fin_verano smallint default 4, fin_invierno smallint default 9, objetivo_fuera numeric(3,1) default 5.0, todas NOT NULL',
    (select array_agg(column_name || ':' || udt_name || ':' || is_nullable || ':' || column_default || coalesce(':' || numeric_precision || ',' || numeric_scale, '') order by column_name)
       from information_schema.columns where table_schema = 'public' and table_name = 'necesidades_parametros'
        and column_name in ('fin_verano', 'fin_invierno', 'objetivo_fuera'))
    = array['fin_invierno:int2:NO:9:16,0', 'fin_verano:int2:NO:4:16,0', 'objetivo_fuera:numeric:NO:5.0:3,1']),
  ('la tabla queda con 15 columnas y las 12 de la 0061 no cambian de orden',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'necesidades_parametros') = 15
    and (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
          where table_schema = 'public' and table_name = 'necesidades_parametros' and ordinal_position <= 12)
      = array['id', 'version', 'objetivo', 'reposicion', 'desde_offset', 'hasta_offset', 'lead_meses', 'base_venta', 'nota', 'perfil_id',
              'usuario_nombre', 'created_at']),
  ('los tres check con nombre propio existen',
    (select count(*) from pg_constraint where conrelid = 'public.necesidades_parametros'::regclass and contype = 'c'
       and conname in ('necesidades_parametros_fin_verano_check', 'necesidades_parametros_fin_invierno_check', 'necesidades_parametros_objetivo_fuera_check')) = 3),
  ('ningun check cruza objetivo_fuera con reposicion u objetivo',
    (select count(*) from pg_constraint where conrelid = 'public.necesidades_parametros'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%objetivo_fuera%' and (pg_get_constraintdef(oid) like '%reposicion%' or pg_get_constraintdef(oid) like '%objetivo %')) = 0),
  ('las filas que ya existian (la semilla y las guardadas) quedan con 4, 9 y 5.0',
    pg_temp.n() >= 1
    and (select count(*) from public.necesidades_parametros where fin_verano = 4 and fin_invierno = 9 and objetivo_fuera = 5.0) = pg_temp.n()),
  ('RLS activo y ninguna politica en public',
    (select relrowsecurity from pg_class where oid = 'public.necesidades_parametros'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public') = 0),
  ('service_role sigue con SOLO select e insert (ni update de las columnas nuevas); anon y authenticated sin nada',
    has_table_privilege('service_role', 'public.necesidades_parametros', 'select')
    and has_table_privilege('service_role', 'public.necesidades_parametros', 'insert')
    and (select count(*) from privs where privs.p not in ('select', 'insert') and has_table_privilege('service_role', 'public.necesidades_parametros', privs.p)) = 0
    and not has_column_privilege('service_role', 'public.necesidades_parametros', 'fin_verano', 'update')
    and not has_column_privilege('service_role', 'public.necesidades_parametros', 'objetivo_fuera', 'update')
    and (select count(*) from privs cross join unnest(array['anon', 'authenticated']) ro(rol)
          where has_table_privilege(ro.rol, 'public.necesidades_parametros', privs.p)) = 0),
  ('la funcion: misma firma, security invoker, search_path vacio, devuelve jsonb, cuerpo sin dos guiones, comentario que cita la 0063',
    (select count(*) from pg_proc p where p.oid = to_regprocedure('public.guardar_parametros_necesidades(integer, jsonb, jsonb)')
       and not p.prosecdef and p.proconfig = array['search_path=""'] and p.prorettype = 'jsonb'::regtype and p.prosrc not like '%--%'
       and obj_description(p.oid, 'pg_proc') like '%0063%') = 1
    and (select count(*) from pg_proc where proname = 'guardar_parametros_necesidades' and pronamespace = 'public'::regnamespace) = 1),
  ('la funcion: execute solo para service_role (ni anon, ni authenticated, ni PUBLIC)',
    has_function_privilege('service_role', 'public.guardar_parametros_necesidades(integer, jsonb, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.guardar_parametros_necesidades(integer, jsonb, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.guardar_parametros_necesidades(integer, jsonb, jsonb)', 'execute')
    and not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) a
                     where p.oid = to_regprocedure('public.guardar_parametros_necesidades(integer, jsonb, jsonb)') and a.grantee = 0)),
  ('los triggers de inmutabilidad siguen siendo los dos de la 0061',
    (select count(*) from pg_trigger where tgrelid = 'public.necesidades_parametros'::regclass and not tgisinternal
       and tgname in ('necesidades_parametros_inmutable', 'necesidades_parametros_sin_vaciado') and tgenabled = 'O') = 2);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. `check` en sus bordes (insert directo como dueño; se deshace siempre)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('check: fines 1 y 12 y objetivo_fuera 1.0 y 12.0 se aceptan',
    pg_temp.prueba(pg_temp.ins('1', '12', '1.0')) = 'ok' and pg_temp.prueba(pg_temp.ins('12', '1', '12.0')) = 'ok'),
  ('check: fin_verano 0 y 13 se rechazan (23514, fin_verano_check)',
    pg_temp.prueba(pg_temp.ins('0', '9', '5')) = '23514' and pg_temp.prueba(pg_temp.ins('13', '9', '5')) = '23514'
    and pg_temp.mensaje(pg_temp.ins('13', '9', '5')) like '%necesidades_parametros_fin_verano_check%'),
  ('check: fin_invierno 0 y 13 se rechazan (23514, fin_invierno_check)',
    pg_temp.prueba(pg_temp.ins('4', '0', '5')) = '23514' and pg_temp.prueba(pg_temp.ins('4', '13', '5')) = '23514'
    and pg_temp.mensaje(pg_temp.ins('4', '0', '5')) like '%necesidades_parametros_fin_invierno_check%'),
  ('check: objetivo_fuera 0.9 y 12.1 se rechazan (23514, objetivo_fuera_check)',
    pg_temp.prueba(pg_temp.ins('4', '9', '0.9')) = '23514' and pg_temp.prueba(pg_temp.ins('4', '9', '12.1')) = '23514'
    and pg_temp.mensaje(pg_temp.ins('4', '9', '12.1')) like '%necesidades_parametros_objetivo_fuera_check%'),
  ('sin check cruzado: objetivo_fuera 1.0 con reposicion 6 (y objetivo 6) se acepta; fin_verano = fin_invierno tambien',
    pg_temp.prueba(pg_temp.ins('4', '9', '1.0', '6')) = 'ok' and pg_temp.prueba(pg_temp.ins('6', '6', '5')) = 'ok'),
  ('un insert sin las columnas nuevas toma 4, 9 y 5.0 (el default)',
    pg_temp.prueba($q$insert into public.necesidades_parametros (version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, usuario_nombre)
                      select 901, 6, 3, 1, 7, 2, 'decidido_o_propuesto', 'X'
                       where (select count(*) from public.necesidades_parametros where version = 901) = 0
                    returning case when fin_verano = 4 and fin_invierno = 9 and objetivo_fuera = 5.0 then 1 else fin_verano / 0 end$q$) = 'ok'),
  ('los check no dejaron filas', (select count(*) from public.necesidades_parametros where version >= 900) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Inmutabilidad
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('duenio: UPDATE de fin_verano y de objetivo_fuera los rechaza el trigger (23001)',
    pg_temp.estado($q$update public.necesidades_parametros set fin_verano = 3$q$) = '23001'
    and pg_temp.estado($q$update public.necesidades_parametros set objetivo_fuera = 2$q$) = '23001'),
  ('service_role: UPDATE de fin_verano lo frena el permiso (42501)',
    pg_temp.estado($q$update public.necesidades_parametros set fin_verano = 3$q$, 'service_role') = '42501');
insert into r (caso, ok) values ('duenio: TRUNCATE sigue fallando (23001)', pg_temp.estado('truncate public.necesidades_parametros') = '23001');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. guardar_parametros_necesidades (R42)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table huella_antes as select public.flujo_huella_base() h;
create temp table v0 as select pg_temp.vig() v, pg_temp.n() n;

-- Con las nueve claves iguales (y con las seis de la 0061 solas: toma las de la vigente) -> sin_cambios.
insert into res values ('nueve_iguales', pg_temp.g((select v from v0), pg_temp.base_par() || '{"fin_verano": 4, "fin_invierno": 9, "objetivo_fuera": 5}'));
insert into res values ('sin_claves', pg_temp.g((select v from v0), pg_temp.base_par()));
insert into res values ('claves_nulas', pg_temp.g((select v from v0), pg_temp.base_par() || '{"fin_verano": null, "fin_invierno": null, "objetivo_fuera": null}'));
insert into res values ('redondeo', pg_temp.g((select v from v0), pg_temp.base_par() || '{"objetivo_fuera": 5.04, "nota": "solo la nota"}'));
insert into r (caso, ok) values
  ('los nueve valores iguales a la vigente -> sin_cambios, sin escribir; vigente trae las columnas nuevas',
    pg_temp.good('nueve_iguales') and pg_temp.rk('nueve_iguales') ->> 'accion' = 'sin_cambios'
    and (pg_temp.rk('nueve_iguales') -> 'vigente' ->> 'fin_verano')::integer = 4
    and (pg_temp.rk('nueve_iguales') -> 'vigente' ->> 'fin_invierno')::integer = 9
    and (pg_temp.rk('nueve_iguales') -> 'vigente' ->> 'objetivo_fuera')::numeric = 5.0
    and pg_temp.n() = (select n from v0)),
  ('sin las claves nuevas (cuerpo de la 0.37) o con ellas en null -> toma las de la vigente: sin_cambios',
    pg_temp.good('sin_claves') and pg_temp.rk('sin_claves') ->> 'accion' = 'sin_cambios'
    and pg_temp.good('claves_nulas') and pg_temp.rk('claves_nulas') ->> 'accion' = 'sin_cambios' and pg_temp.n() = (select n from v0)),
  ('objetivo_fuera 5.04 redondea a 5.0 -> sin_cambios (la nota sola no crea version)',
    pg_temp.good('redondeo') and pg_temp.rk('redondeo') ->> 'accion' = 'sin_cambios' and pg_temp.n() = (select n from v0));

-- Solo cambia objetivo_fuera -> guardada, con los demás valores de la vigente.
insert into res values ('solo_fuera', pg_temp.g((select v from v0), pg_temp.base_par() || '{"objetivo_fuera": 2.04}'));
insert into r (caso, ok) values
  ('cambiar solo objetivo_fuera (2.04 -> 2.0) crea la version siguiente; fines conservados de la vigente; actor de p_actor',
    pg_temp.good('solo_fuera') and pg_temp.rk('solo_fuera') ->> 'accion' = 'guardada'
    and pg_temp.vig() = (select v from v0) + 1
    and exists (select 1 from public.necesidades_parametros where version = (select v from v0) + 1
                  and objetivo_fuera = 2.0 and fin_verano = 4 and fin_invierno = 9 and perfil_id = pg_temp.id(2) and usuario_nombre = 'Humo 63 2')
    and (pg_temp.rk('solo_fuera') -> 'vigente' ->> 'objetivo_fuera')::numeric = 2.0);

-- Sin las claves nuevas DESPUÉS de cambiar objetivo_fuera: conserva el 2.0 (no vuelve al 5.0 de la columna).
insert into res values ('conserva', pg_temp.g((select v from v0) + 1, pg_temp.base_par() || '{"lead_meses": 3}'));
insert into r (caso, ok) values
  ('un cuerpo sin las claves nuevas que cambia otra cosa conserva objetivo_fuera 2.0 y los fines de la vigente',
    pg_temp.good('conserva') and pg_temp.rk('conserva') ->> 'accion' = 'guardada' and pg_temp.vig() = (select v from v0) + 2
    and exists (select 1 from public.necesidades_parametros where version = (select v from v0) + 2
                  and lead_meses = 3 and objetivo_fuera = 2.0 and fin_verano = 4 and fin_invierno = 9));

-- Cambiar un fin -> guardada.
insert into res values ('fines', pg_temp.g((select v from v0) + 2, pg_temp.base_par() || '{"fin_verano": 3, "fin_invierno": 8}'));
insert into r (caso, ok) values
  ('cambiar los fines (3 y 8) crea version y conserva objetivo_fuera',
    pg_temp.good('fines') and pg_temp.rk('fines') ->> 'accion' = 'guardada'
    and exists (select 1 from public.necesidades_parametros where version = (select v from v0) + 3
                  and fin_verano = 3 and fin_invierno = 8 and objetivo_fuera = 2.0));

-- Rechazos de la tabla: errores de Postgres, sin escribir nada.
insert into res values ('fin_13', pg_temp.g((select v from v0) + 3, pg_temp.base_par() || '{"fin_verano": 13}'));
insert into res values ('fuera_121', pg_temp.g((select v from v0) + 3, pg_temp.base_par() || '{"objetivo_fuera": 12.1}'));
insert into res values ('fuera_05', pg_temp.g((select v from v0) + 3, pg_temp.base_par() || '{"objetivo_fuera": 0.5}'));
insert into res values ('fin_decimal', pg_temp.g((select v from v0) + 3, pg_temp.base_par() || '{"fin_invierno": 8.5}'));
insert into res values ('vieja', pg_temp.g((select v from v0), pg_temp.base_par() || '{"objetivo_fuera": 7}'));
insert into r (caso, ok) values
  ('fin 13, objetivo_fuera 12.1 y 0.5 -> 23514; un fin con decimal -> 22P02; nada escrito',
    pg_temp.err('fin_13') = '23514' and pg_temp.err('fuera_121') = '23514' and pg_temp.err('fuera_05') = '23514'
    and pg_temp.err('fin_decimal') = '22P02' and pg_temp.vig() = (select v from v0) + 3),
  ('base vieja -> parametros_cambiaron con la version vigente, sin escribir',
    pg_temp.rk('vieja') ->> 'motivo' = 'parametros_cambiaron' and (pg_temp.rk('vieja') ->> 'version')::integer = (select v from v0) + 3
    and pg_temp.vig() = (select v from v0) + 3);

insert into r (caso, ok) values
  ('guardar NO cambia flujo_huella_base() (la tabla sigue fuera de toda huella)',
    public.flujo_huella_base() = (select h from huella_antes)),
  ('ninguna funcion de public nombra necesidades_parametros salvo la de guardar y la del trigger',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%necesidades_parametros%'
       and p.proname not in ('guardar_parametros_necesidades', 'tg_necesidades_parametros_inmutable')) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
