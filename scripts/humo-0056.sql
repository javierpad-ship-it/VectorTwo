-- Humo SQL de la migración 0056 (M7 · 07k E3, cambio de año de la proyección viva):
--   * la migración se aplica DOS veces al empezar (idempotencia) y una TERCERA al final, con el pase ya hecho; queda registrada una vez;
--   * estructura: las dos funciones (security invoker, search_path vacío, volatile, jsonb -> jsonb, sin `--` ni `drop`/`delete`/`truncate`
--     ni comparaciones con 'cerrada' en el cuerpo), execute solo para service_role; ningún `check` de la 0055 cambió;
--   * fixture sintético (cifras inventadas): la viva «Proyección 2026–2027» con decisiones de 2027 y la en preparación 2027–2028 copiada de
--     ella, con lo que dejaría el cálculo de la nueva con `copiar_de` (unas decisiones heredadas y otras no, por cada motivo);
--   * `registrar_herencia_anio`: HA001, HA002 (pareja equivocada y enero sin publicar), HA003, PV005 con la revisión vieja; herencia por clave
--     con heredadas, no heredadas por motivo y bajo lo vendido; no mueve ninguna revisión;
--   * `pasar_viva`: PV001 a PV005 sin cambiar nada (PV005 con una decisión en la saliente entre la herencia y el pase), fallo inyectado al
--     final y dentro de la foto sin ningún efecto, referencia de la saliente creada si faltaba (ensayo revertido), PV005 de verdad → se
--     repite la herencia → pase exitoso (saliente foto `cierre_anio` intacta, nueva viva con su referencia de k'), R21, reintento
--     idempotente (`repetida`), la foto `cierre_anio` es inmutable y la viva nueva se puede escribir.
--
-- «HOY» FIJO: `flujo_k_prima` depende de la fecha de Lima. El humo la reemplaza DENTRO de su transacción (se revierte con el `rollback`
-- final) por la misma regla con hoy = 2027-02-15, para que enero de 2027 sea el último mes publicado sin esperar a febrero.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. bash scripts/validar-migraciones-local.sh
--   2. bash scripts/correr-humos.sh scripts/humo-0056.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo inventado (nada de datos reales de Lukers). TODO va dentro de UNA transacción que termina en `rollback`. `pg_temp.otra_tx()` borra
-- las banderas de la guardia para simular una transacción nueva.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0056_cambio_de_anio.sql
\i supabase/migrations/0056_cambio_de_anio.sql
\o

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;

create or replace function pg_temp.otra_tx() returns void language sql as $f$
  select set_config('vector2.vista_' || replace(p.id::text, '-', ''), '', true) from public.proyecciones p;
  select null::void $f$;

create or replace function pg_temp.rev(p_id uuid) returns bigint language sql as $f$
  select coalesce((select revision from public.proyeccion_revision where proyeccion_id = p_id), 0) $f$;

create or replace function pg_temp.meses_s(total integer) returns integer[] language sql as $f$
  select array_agg(case when i < 12 then total / 12 else total - 11 * (total / 12) end order by i) from generate_series(1, 12) i $f$;

create or replace function pg_temp.a(p_proy uuid, p_clave text, p_anio integer) returns public.proyeccion_fila_anios language sql as $f$
  select a.* from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.proyeccion_id = p_proy and f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.conteos(p_proy uuid) returns jsonb language sql as $f$
  select jsonb_build_object(
    'filas', (select count(*) from public.proyeccion_filas where proyeccion_id = p_proy),
    'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = p_proy),
    'tiendas', (select count(*) from public.proyeccion_tiendas where proyeccion_id = p_proy),
    'crecimientos', (select count(*) from public.proyeccion_crecimientos where proyeccion_id = p_proy)) $f$;

-- Huella de TODO lo que el cambio de año podría tocar: un rechazo no debe moverla.
create or replace function pg_temp.estado_base() returns text language sql as $f$
  select md5(
    coalesce((select jsonb_agg(to_jsonb(p) - 'updated_at' order by p.id) from public.proyecciones p)::text, '') || '|' ||
    (select count(*) from public.proyeccion_filas)::text || '|' || (select count(*) from public.proyeccion_fila_anios)::text || '|' ||
    coalesce((select string_agg(a.id::text || ':' || coalesce(a.decidido, -1) || ':' || a.activo, ',' order by a.id) from public.proyeccion_fila_anios a), '') || '|' ||
    (select count(*) from public.proyeccion_fotos_referencia)::text || '|' || (select count(*) from public.proyeccion_eventos)::text || '|' ||
    (select count(*) from public.proyeccion_cambios)::text || '|' ||
    coalesce((select string_agg(x.proyeccion_id::text || ':' || x.revision, ',' order by x.proyeccion_id) from public.proyeccion_revision x), '')) $f$;

create or replace function pg_temp.sin_cambios(p_k text) returns boolean language sql as $f$
  select pg_temp.estado_base() = (select v #>> '{}' from res where k = p_k) $f$;

-- Decisión de un registro como la escribe TypeScript, como service_role.
create or replace function pg_temp.decidir(p_proy uuid, p_clave text, p_anio integer, p_valor integer) returns void language plpgsql as $f$
begin
  set local role service_role;
  update public.proyeccion_fila_anios a
     set decidido = p_valor, origen = 'manual', propuesta_al_decidir = a.propuesto, decidido_at = now(),
         decidido_por_id = pg_temp.id(56902), decidido_por_nombre = 'Planner H56', meses = pg_temp.meses_s(p_valor)
   where a.id = (pg_temp.a(p_proy, p_clave, p_anio)).id;
  reset role;
end
$f$;

-- Llamadas como service_role (el rol de la API). `ensayo_*` corre `prep` (como el dueño) y la función en un subbloque que SIEMPRE se
-- revierte: devuelve { ok, r } o { ok: false, sqlstate, msg }. `her` y `pase` escriben de verdad (dentro de la transacción del humo).
create or replace function pg_temp.ensayo_h(prep text, p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  begin
    if prep is not null then execute prep; end if;
    set local role service_role;
    v := public.registrar_herencia_anio(p);
    reset role;
    raise exception using errcode = 'H5600';
  exception
    when sqlstate 'H5600' then reset role; return jsonb_build_object('ok', true, 'r', v);
    when others then reset role; return jsonb_build_object('ok', false, 'sqlstate', sqlstate, 'msg', sqlerrm);
  end;
end
$f$;

create or replace function pg_temp.ensayo_p(prep text, p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  begin
    if prep is not null then execute prep; end if;
    set local role service_role;
    v := public.pasar_viva(p);
    reset role;
    raise exception using errcode = 'H5600';
  exception
    when sqlstate 'H5600' then reset role; return jsonb_build_object('ok', true, 'r', v);
    when others then reset role; return jsonb_build_object('ok', false, 'sqlstate', sqlstate, 'msg', sqlerrm);
  end;
end
$f$;

create or replace function pg_temp.her(p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.registrar_herencia_anio(p);
  reset role;
  return v;
end
$f$;

create or replace function pg_temp.pase(p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.pasar_viva(p);
  reset role;
  return v;
end
$f$;

-- Una decisión «en otra transacción»: borra las banderas de la guardia y decide.
create or replace function pg_temp.decidir_tx(p_proy uuid, p_clave text, p_anio integer, p_valor integer) returns void language plpgsql as $f$
begin
  perform pg_temp.otra_tx();
  perform pg_temp.decidir(p_proy, p_clave, p_anio, p_valor);
end
$f$;

-- sqlstate de una sentencia corrida con el rol dado ('ok' si pasa); siempre se revierte.
create or replace function pg_temp.como_rol(p_rol text, q text) returns text language plpgsql as $f$
begin
  begin
    execute format('set local role %I', p_rol);
    execute q;
    raise exception using errcode = 'H5600';
  exception
    when sqlstate 'H5600' then reset role; return 'ok';
    when others then reset role; return sqlstate;
  end;
end
$f$;

create or replace function pg_temp.p_her(p_rev bigint, p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('saliente_id', pg_temp.id(56401), 'nueva_id', pg_temp.id(56402), 'revision_saliente', p_rev,
           'perfil_id', pg_temp.id(56902), 'usuario_nombre', 'Planner H56', 'rol', 'planner') || p_extra $f$;

create or replace function pg_temp.p_pase(p_her text, p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('saliente_id', pg_temp.id(56401), 'nueva_id', pg_temp.id(56402), 'herencia_evento_id', p_her,
           'perfil_id', pg_temp.id(56902), 'usuario_nombre', 'Planner H56', 'rol', 'planner', 'nota', 'humo 56') || p_extra $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0056 registrada una sola vez en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0056_cambio_de_anio') = 1),
  ('registrar_herencia_anio(jsonb) y pasar_viva(jsonb): jsonb, volatile, security invoker, search_path vacio',
    (select count(*) from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname in ('registrar_herencia_anio', 'pasar_viva')
        and pg_get_function_identity_arguments(p.oid) = 'p jsonb' and p.prorettype = 'jsonb'::regtype
        and p.provolatile = 'v' and not p.prosecdef and p.proconfig = array['search_path=""']) = 2),
  ('cuerpos sin comentarios --, sin drop, delete ni truncate, sin SQL dinamico y sin comparar con cerrada (R13)',
    not exists (select 1 from pg_proc p
                 where p.pronamespace = 'public'::regnamespace and p.proname in ('registrar_herencia_anio', 'pasar_viva')
                   and (p.prosrc like '%--%' or p.prosrc ~* '\m(drop|delete|truncate|execute)\M' or p.prosrc like '%''cerrada''%'))),
  ('execute: service_role si; anon, authenticated y PUBLIC no',
    (select bool_and(has_function_privilege('service_role', p.oid, 'EXECUTE')
                     and not has_function_privilege('anon', p.oid, 'EXECUTE')
                     and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
                     and not exists (select 1 from aclexplode(p.proacl) x where x.grantee = 0))
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('registrar_herencia_anio', 'pasar_viva'))),
  ('no amplia ningun check: foto_motivo ya admite cierre_anio y el tipo de evento cambio_de_anio existe (0055)',
    (select pg_get_constraintdef(c.oid) like '%cierre_anio%' from pg_constraint c
      where c.conrelid = 'public.proyecciones'::regclass and c.conname = 'proyecciones_foto_motivo_check')
    and (select pg_get_constraintdef(c.oid) like '%cambio_de_anio%' from pg_constraint c
      where c.conrelid = 'public.proyeccion_eventos'::regclass and c.conname = 'proyeccion_eventos_tipo_check')),
  ('D4: pasar_viva bloquea primero las dos proyecciones (for no key update, sin for update) y despues las cuatro hijas (share row exclusive)',
    (select strpos(p.prosrc, 'order by id for no key update') > 0
            and strpos(p.prosrc, 'order by id for no key update') < strpos(p.prosrc, 'lock table public.proyeccion_filas')
            and p.prosrc like '%in share row exclusive mode%'
            and p.prosrc !~* 'for update'
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pasar_viva')),
  ('authenticated no puede llamar a pasar_viva ni a registrar_herencia_anio (42501)',
    (select pg_temp.como_rol('authenticated', 'select public.pasar_viva(''{}''::jsonb)')) = '42501'
    and (select pg_temp.como_rol('authenticated', 'select public.registrar_herencia_anio(''{}''::jsonb)')) = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. «Hoy» fijo (2027-02-15) y fixture. Y = 2026. La viva S «Proyección 2026–2027» decidió en 2027: B1 520 (manual), B2 600 (propuesta),
--    B4 300, B5 50, B6 80, B7 10, B8 200, B10 15, B11 5, T-2 250 (fila de tienda, manual), T-3 30 (fila de tienda, manual) y el total
--    de la tienda nueva 320; T-1 es escalada (no se hereda); B3 sin decidir; B1 también decidió 2026 (400, no es del año nuevo).
--    La nueva N «Proyección 2027–2028 (en preparación)», copiada de S, hasta 2027-01, con lo que dejaría su cálculo: B1, B2, B7 (vendido
--    25 en enero: bajo lo vendido), T-2 y el total de tienda heredados; B4 sin fila; B5 fila inactiva; B6 decidido distinto (90); B8 sin
--    decidir; T-3 escalada; B10 registro inactivo; B11 sin registro de 2027.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.flujo_k_prima(p_hoy date default null)
returns date
language sql
stable
security invoker
set search_path = ''
as $f$
  select max(c.periodo)
  from public.cargas_venta_stock c
  where c.estado = 'publicada'
    and c.periodo < date_trunc('month', coalesce(p_hoy, date '2027-02-15'))::date;
$f$;

insert into generos (codigo, nombre) values ('H56G', 'GENERO H56');
insert into mundos (codigo, nombre) values ('H56M', 'MUNDO H56');
insert into lineas (codigo, nombre, temporada) values ('H56L1', 'LINEA 1 H56', 'Todo el año');
insert into genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion)
select pg_temp.id(56301), g.id, mu.id, l.id, 'GML'
  from generos g, mundos mu, lineas l where g.codigo = 'H56G' and mu.codigo = 'H56M' and l.codigo = 'H56L1';
insert into agrupaciones_marca (id, codigo, nombre) values (pg_temp.id(56311), 'H56REC', 'RECONOCIDO H56');
insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values (pg_temp.id(56321), 'H56T1', 'TIENDA NUEVA H56', 'Tienda', date '2027-03-15');
insert into auth.users (id, email) values (pg_temp.id(56901), 'admin-h56@ejemplo.test'), (pg_temp.id(56902), 'planner-h56@ejemplo.test');
insert into perfiles (id, email, nombre, rol) values
  (pg_temp.id(56901), 'admin-h56@ejemplo.test', 'Admin H56', 'admin'),
  (pg_temp.id(56902), 'planner-h56@ejemplo.test', 'Planner H56', 'planner');
-- Publicados hasta dic-26: k' = 2026-12 (enero de 2027 todavía no).
insert into cargas_venta_stock (periodo, estado, publicada_at) values
  (date '2026-11-01', 'publicada', timestamptz '2026-12-05 12:00+00'), (date '2026-12-01', 'publicada', timestamptz '2027-01-12 12:00+00');

insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values
  (pg_temp.id(56401), 2026, 'Proyección 2026–2027', date '2026-12-01', '{"bloques": {}}'::jsonb, '{"version_metodo": 6}'::jsonb,
   timestamptz '2027-01-13 10:00+00');
insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at, copiada_de_id) values
  (pg_temp.id(56402), 2027, 'Proyección 2027–2028 (en preparación)', date '2027-01-01', '{"bloques": {}}'::jsonb,
   '{"version_metodo": 6}'::jsonb, timestamptz '2027-02-14 10:00+00', pg_temp.id(56401));

insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico, activo)
select pr.id, pg_temp.id(56301), pg_temp.id(56311), case when v.t then pg_temp.id(56321) end, v.clave, 'GML',
       jsonb_build_object('serie', jsonb_build_array(10, 20, 30), 'clave', v.clave),
       not (pr.id = pg_temp.id(56402) and v.clave = 'H56-B5')
  from (values ('H56-B1', false), ('H56-B2', false), ('H56-B3', false), ('H56-B4', false), ('H56-B5', false), ('H56-B6', false),
               ('H56-B7', false), ('H56-B8', false), ('H56-B10', false), ('H56-B11', false),
               ('H56-T-1', true), ('H56-T-2', true), ('H56-T-3', true)) as v(clave, t)
  cross join (values (pg_temp.id(56401)), (pg_temp.id(56402))) as pr(id)
 where not (pr.id = pg_temp.id(56402) and v.clave = 'H56-B4');
insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico)
select pr.id, pg_temp.id(56301), pg_temp.id(56311), 'H56-M-' || lpad(i::text, 3, '0'), 'GML', '{"serie": [1, 2, 3]}'::jsonb
  from generate_series(1, 40) i cross join (values (pg_temp.id(56401)), (pg_temp.id(56402))) as pr(id);

insert into proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, meses, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, activo)
select f.id, v.anio, v.bloque, v.sub, v.vend, v.prop, 'avance', pg_temp.meses_s(coalesce(v.dec, v.prop)), v.dec, v.ori,
       case when v.dec is not null then v.prop end, case when v.dec is not null then timestamptz '2027-01-20 10:00+00' end,
       case when v.dec is not null then pg_temp.id(56902) end, case when v.dec is not null then 'Planner H56' end, v.act
  from proyeccion_filas f
  join (values
    (56401, 'H56-B1', 2026, 'mismas', null, 380, 400, 400, 'manual', true),
    (56401, 'H56-B1', 2027, 'mismas', null, 0, 500, 520, 'manual', true),
    (56401, 'H56-B2', 2027, 'mismas', null, 0, 600, 600, 'propuesta', true),
    (56401, 'H56-B3', 2027, 'mismas', null, 0, 700, null::int, null, true),
    (56401, 'H56-B4', 2027, 'mismas', null, 0, 280, 300, 'manual', true),
    (56401, 'H56-B5', 2027, 'mismas', null, 0, 40, 50, 'manual', true),
    (56401, 'H56-B6', 2027, 'mismas', null, 0, 70, 80, 'manual', true),
    (56401, 'H56-B7', 2027, 'mismas', null, 0, 12, 10, 'manual', true),
    (56401, 'H56-B8', 2027, 'mismas', null, 0, 190, 200, 'manual', true),
    (56401, 'H56-B10', 2027, 'mismas', null, 0, 14, 15, 'manual', true),
    (56401, 'H56-B11', 2027, 'mismas', null, 0, 6, 5, 'manual', true),
    (56401, 'H56-T-1', 2027, 'nuevas', 'aperturas', 0, 60, 70, 'escalada', true),
    (56401, 'H56-T-2', 2027, 'nuevas', 'aperturas', 0, 240, 250, 'manual', true),
    (56401, 'H56-T-3', 2027, 'nuevas', 'aperturas', 0, 28, 30, 'manual', true),
    (56402, 'H56-B1', 2027, 'mismas', null, 45, 510, 520, 'manual', true),
    (56402, 'H56-B1', 2028, 'mismas', null, 0, 560, null, null, true),
    (56402, 'H56-B2', 2027, 'mismas', null, 50, 610, 600, 'propuesta', true),
    (56402, 'H56-B3', 2027, 'mismas', null, 60, 705, null, null, true),
    (56402, 'H56-B5', 2027, 'mismas', null, 0, 40, null, null, true),
    (56402, 'H56-B6', 2027, 'mismas', null, 5, 70, 90, 'manual', true),
    (56402, 'H56-B7', 2027, 'mismas', null, 25, 12, 10, 'manual', true),
    (56402, 'H56-B8', 2027, 'mismas', null, 15, 195, null, null, true),
    (56402, 'H56-B10', 2027, 'mismas', null, 1, 14, 15, 'manual', false),
    (56402, 'H56-B11', 2028, 'mismas', null, 0, 7, null, null, true),
    (56402, 'H56-T-1', 2027, 'nuevas', 'aperturas', 0, 60, 70, 'escalada', true),
    (56402, 'H56-T-2', 2027, 'nuevas', 'aperturas', 0, 240, 250, 'manual', true),
    (56402, 'H56-T-3', 2027, 'nuevas', 'aperturas', 0, 28, 35, 'escalada', true)
  ) as v(proy, clave, anio, bloque, sub, vend, prop, dec, ori, act) on f.proyeccion_id = pg_temp.id(v.proy) and f.clave = v.clave;
insert into proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses)
select f.id, a.anio, 'mismas', 0, 100 + substr(f.clave, 7)::integer, 'avance', pg_temp.meses_s(100 + substr(f.clave, 7)::integer)
  from proyeccion_filas f
  join proyecciones p on p.id = f.proyeccion_id
  cross join lateral (values (p.anio_en_curso), (p.anio_en_curso + 1)) as a(anio)
 where f.clave like 'H56-M-%';

insert into proyeccion_tiendas (proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, vendido, propuesto, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre)
values (pg_temp.id(56401), pg_temp.id(56321), 2027, 'nuevas', 'aperturas', date '2027-03-15', 0, 300, 320, 'manual', 300,
        timestamptz '2027-01-20 10:00+00', pg_temp.id(56902), 'Planner H56'),
       (pg_temp.id(56402), pg_temp.id(56321), 2027, 'nuevas', 'aperturas', date '2027-03-15', 0, 300, 320, 'manual', 300,
        timestamptz '2027-01-20 10:00+00', pg_temp.id(56902), 'Planner H56');
insert into proyeccion_crecimientos (proyeccion_id, genero_id, mundo_id, pct, perfil_id, usuario_nombre)
select pr.id, g.id, mu.id, 5, pg_temp.id(56902), 'Planner H56'
  from generos g cross join mundos mu cross join (values (pg_temp.id(56401)), (pg_temp.id(56402))) as pr(id)
 where g.codigo = 'H56G' and mu.codigo = 'H56M';

-- La viva: S (lo que dejó el paso de la 0055, que el humo no repite).
update proyecciones set es_viva = true where id = pg_temp.id(56401);

insert into r (caso, ok) values
  ('fixture: S viva 2026 (53 filas, 94 registros), N en preparacion 2027 copiada de S (52 filas), k prima = 2026-12 (enero sin publicar)',
    pg_temp.conteos(pg_temp.id(56401)) = '{"filas": 53, "registros": 94, "tiendas": 1, "crecimientos": 1}'::jsonb
    and (pg_temp.conteos(pg_temp.id(56402)) ->> 'filas')::integer = 52
    and (select count(*) from proyecciones where es_viva) = 1
    and public.flujo_k_prima(null) = date '2026-12-01');

select pg_temp.otra_tx();
insert into res values ('rev_S', to_jsonb(pg_temp.rev(pg_temp.id(56401)))), ('rev_N', to_jsonb(pg_temp.rev(pg_temp.id(56402))));
insert into res values ('e0', to_jsonb(pg_temp.estado_base()));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Enero sin publicar: ni herencia ni pase (HA002 / PV002 anio_no_disponible)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('k prima = dic-26: registrar_herencia_anio responde HA002 anio_no_disponible',
    (select pg_temp.ensayo_h(null, pg_temp.p_her(pg_temp.rev(pg_temp.id(56401))))) @> '{"ok": false, "sqlstate": "HA002"}'
    and (select pg_temp.ensayo_h(null, pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'msg') like 'anio_no_disponible%'),
  ('k prima = dic-26: pasar_viva responde PV002 anio_no_disponible (antes de mirar la herencia) y nada cambia',
    (select pg_temp.ensayo_p(null, pg_temp.p_pase(gen_random_uuid()::text)) ->> 'sqlstate') = 'PV002'
    and pg_temp.sin_cambios('e0'));

-- Se publica enero de 2027: k' = 2027-01.
insert into cargas_venta_stock (periodo, estado, publicada_at) values (date '2027-01-01', 'publicada', timestamptz '2027-02-12 12:00+00');
update res set v = to_jsonb(pg_temp.estado_base()) where k = 'e0';

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. registrar_herencia_anio: precondiciones y herencia por clave
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('HA001: sin usuario_nombre, sin revision_saliente, revision negativa, id que no es uuid, rol desconocido, la misma proyeccion dos veces',
    (pg_temp.ensayo_h(null, pg_temp.p_her(0) - 'usuario_nombre') ->> 'sqlstate') = 'HA001'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(0) - 'revision_saliente') ->> 'sqlstate') = 'HA001'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(-1)) ->> 'sqlstate') = 'HA001'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(0, '{"nueva_id": "no-uuid"}')) ->> 'sqlstate') = 'HA001'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(0, '{"rol": "comprador"}')) ->> 'sqlstate') = 'HA001'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(0, jsonb_build_object('nueva_id', pg_temp.id(56401)))) ->> 'sqlstate') = 'HA001'),
  ('HA002 no_es_cambio_de_anio: ids cruzados; la nueva no copiada de la saliente; la saliente no es la viva',
    (pg_temp.ensayo_h(null, pg_temp.p_her(0, jsonb_build_object('saliente_id', pg_temp.id(56402), 'nueva_id', pg_temp.id(56401)))) ->> 'sqlstate') = 'HA002'
    and (pg_temp.ensayo_h(format('update public.proyecciones set copiada_de_id = null where id = %L', pg_temp.id(56402)),
                          pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'msg') like 'no_es_cambio_de_anio%'
    and (pg_temp.ensayo_h(format('update public.proyecciones set es_viva = false where id = %L', pg_temp.id(56401)),
                          pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'sqlstate') = 'HA002'),
  ('HA003 calculo_en_curso: la nueva calculando, con calculo_incompleto o nunca calculada',
    (pg_temp.ensayo_h(format('update public.proyecciones set calculando_desde = now() where id = %L', pg_temp.id(56402)),
                      pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'sqlstate') = 'HA003'
    and (pg_temp.ensayo_h(format('update public.proyecciones set calculo_incompleto = true where id = %L', pg_temp.id(56402)),
                          pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'sqlstate') = 'HA003'
    and (pg_temp.ensayo_h(format('update public.proyecciones set calculado_at = null where id = %L', pg_temp.id(56402)),
                          pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'sqlstate') = 'HA003'),
  ('PV005 en la herencia: la revision que leyo el servidor ya no es la de la saliente (alguien decidio durante el calculo)',
    (pg_temp.ensayo_h(null, pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)) + 1)) ->> 'sqlstate') = 'PV005'
    and (pg_temp.ensayo_h(null, pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)) + 1)) ->> 'msg') like 'viva_cambio%'),
  ('los rechazos de la herencia no cambiaron nada',
    pg_temp.sin_cambios('e0'));

insert into res values ('h1', pg_temp.her(pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)), '{"nota": "humo 56"}')));
insert into r (caso, ok) values
  ('herencia: 5 heredadas (B1, B2, B7, T-2 y el total de la tienda), revision de S y de N anotadas, anio nuevo 2027, k 2027-01',
    (select (v ->> 'heredadas')::integer = 5 and (v ->> 'anio_nuevo')::integer = 2027 and v ->> 'k' = '2027-01'
            and (v ->> 'revision_saliente')::bigint = pg_temp.rev(pg_temp.id(56401))
            and (v ->> 'revision_nueva')::bigint = pg_temp.rev(pg_temp.id(56402))
       from res where k = 'h1')),
  ('herencia: no heredadas con su motivo (una por motivo: sin_fila B4, fila_inactiva B5, decidido_distinto B6, sin_decidir B8, registro_inactivo B10, sin_registro B11, escalada T-3)',
    (select v -> 'por_motivo' = '{"sin_fila": 1, "fila_inactiva": 1, "decidido_distinto": 1, "sin_decidir": 1, "registro_inactivo": 1, "sin_registro": 1, "escalada": 1}'::jsonb
            and (select jsonb_object_agg(e ->> 'clave', e ->> 'motivo') from jsonb_array_elements(v -> 'no_heredadas') e)
              = '{"H56-B4": "sin_fila", "H56-B5": "fila_inactiva", "H56-B6": "decidido_distinto", "H56-B8": "sin_decidir", "H56-B10": "registro_inactivo", "H56-B11": "sin_registro", "H56-T-3": "escalada"}'::jsonb
            and (select e from jsonb_array_elements(v -> 'no_heredadas') e where e ->> 'clave' = 'H56-B6')
              @> '{"objetivo": "registro", "decidido": 80, "decidido_nueva": 90}'
       from res where k = 'h1')),
  ('herencia: bajo lo vendido = B7 (decidido 10, vendido en enero 25); la escalada T-1 y la decision de 2026 de B1 no cuentan',
    (select v -> 'bajo_vendido' = '[{"objetivo": "registro", "clave": "H56-B7", "tienda_id": null, "decidido": 10, "vendido": 25}]'::jsonb
            and not exists (select 1 from jsonb_array_elements(v -> 'no_heredadas') e where e ->> 'clave' = 'H56-T-1')
       from res where k = 'h1')),
  ('herencia: deja UN evento cambio_de_anio (accion heredar) en la nueva con las dos revisiones; no toca filas ni revisiones',
    (select count(*) from proyeccion_eventos e
      where e.id = ((select v ->> 'herencia_evento_id' from res where k = 'h1'))::uuid
        and e.proyeccion_id = pg_temp.id(56402) and e.tipo = 'cambio_de_anio' and e.foto_id is null
        and e.resumen ->> 'accion' = 'heredar' and e.resumen ->> 'saliente_id' = pg_temp.id(56401)::text
        and (e.resumen ->> 'revision_saliente')::bigint = (select (v #>> '{}')::bigint from res where k = 'rev_S')
        and (e.resumen ->> 'no_heredadas_n')::integer = 7 and jsonb_array_length(e.resumen -> 'no_heredadas_muestra') = 7
        and e.rol = 'planner' and e.nota = 'humo 56') = 1
    and pg_temp.rev(pg_temp.id(56401)) = (select (v #>> '{}')::bigint from res where k = 'rev_S')
    and pg_temp.rev(pg_temp.id(56402)) = (select (v #>> '{}')::bigint from res where k = 'rev_N')
    and (select count(*) from proyecciones where foto_motivo is not null) = 0);

insert into res values ('e1', to_jsonb(pg_temp.estado_base()));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. pasar_viva: cada precondición falla SIN cambiar nada
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.h(p_k text) returns text language sql as $f$ select v ->> 'herencia_evento_id' from res where k = p_k $f$;

insert into r (caso, ok) values
  ('PV001: sin usuario_nombre, sin herencia_evento_id, id que no es uuid, rol desconocido, nota de mas de 300',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1')) - 'usuario_nombre') ->> 'sqlstate') = 'PV001'
    and (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1')) - 'herencia_evento_id') ->> 'sqlstate') = 'PV001'
    and (pg_temp.ensayo_p(null, pg_temp.p_pase('no-uuid')) ->> 'sqlstate') = 'PV001'
    and (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'), '{"rol": "comprador"}')) ->> 'sqlstate') = 'PV001'
    and (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'), jsonb_build_object('nota', repeat('x', 301)))) ->> 'sqlstate') = 'PV001'
    and pg_temp.sin_cambios('e1')),
  ('PV002 anio_no_disponible: ids cruzados; la nueva no copiada de la saliente; ya hay una referencia (2027, ene-27)',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'), jsonb_build_object('saliente_id', pg_temp.id(56402), 'nueva_id', pg_temp.id(56401)))) ->> 'sqlstate') = 'PV002'
    and (pg_temp.ensayo_p(format('update public.proyecciones set copiada_de_id = null where id = %L', pg_temp.id(56402)),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'PV002'
    and (pg_temp.ensayo_p(format('insert into public.proyeccion_fotos_referencia (anio_en_curso, periodo, foto_id) values (2027, %L, %L)', '2027-01-01', pg_temp.id(56401)),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'msg') like 'anio_no_disponible: ya hay una referencia%'
    and pg_temp.sin_cambios('e1')),
  ('PV003 datos_cambiaron: herencia inexistente, herencia de otro evento (un evento foto), nueva calculada hasta otro mes, nueva cambiada tras la herencia',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(gen_random_uuid()::text)) ->> 'sqlstate') = 'PV003'
    and (pg_temp.ensayo_p(format('insert into public.proyeccion_eventos (id, proyeccion_id, tipo, resumen, usuario_nombre, rol) values (%L, %L, %L, %L, %L, %L)',
                                 pg_temp.id(56999), pg_temp.id(56401), 'cambio_de_anio', '{"accion": "heredar"}', 'Otro H56', 'sistema'),
                          pg_temp.p_pase(pg_temp.id(56999)::text)) ->> 'msg') like 'datos_cambiaron: la herencia no existe o no es de este cambio%'
    and (pg_temp.ensayo_p(format('update public.proyecciones set hasta_periodo = %L where id = %L', '2027-02-01', pg_temp.id(56402)),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'msg') like 'datos_cambiaron: la nueva esta calculada hasta%'
    and (pg_temp.ensayo_p(format('select pg_temp.decidir_tx(%L, %L, 2027, 711)', pg_temp.id(56402), 'H56-B3'),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'msg') like 'datos_cambiaron: la nueva cambio despues de la herencia%'
    and pg_temp.sin_cambios('e1')),
  ('PV004 calculo_en_curso: la saliente calculando, la nueva con calculo_incompleto',
    (pg_temp.ensayo_p(format('update public.proyecciones set calculando_desde = now() where id = %L', pg_temp.id(56401)),
                      pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'PV004'
    and (pg_temp.ensayo_p(format('update public.proyecciones set calculo_incompleto = true where id = %L', pg_temp.id(56402)),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'PV004'
    and pg_temp.sin_cambios('e1')),
  ('PV005 viva_cambio: una decision en la saliente entre la herencia y el pase (otra transaccion) y el pase se niega; nada cambia',
    (pg_temp.ensayo_p(format('select pg_temp.decidir_tx(%L, %L, 2027, 705)', pg_temp.id(56401), 'H56-B3'),
                      pg_temp.p_pase(pg_temp.h('h1')))) @> '{"ok": false, "sqlstate": "PV005"}'
    and (pg_temp.ensayo_p(format('select pg_temp.decidir_tx(%L, %L, 2027, 705)', pg_temp.id(56401), 'H56-B3'),
                          pg_temp.p_pase(pg_temp.h('h1'))) ->> 'msg') like 'viva_cambio: la saliente cambio despues de la herencia%'
    and pg_temp.sin_cambios('e1'));

-- Fallo inyectado: un trigger (solo del humo, se revierte con todo) que falla con la bandera `h56.fallar` al insertar el evento del pase
-- (el último paso antes de las poscondiciones) o la referencia de la nueva (dentro de tomar_foto_proyeccion).
create or replace function public.h56_falla() returns trigger language plpgsql as $f$
begin
  if tg_table_name = 'proyeccion_eventos' then
    if current_setting('h56.fallar', true) = 'evento' and to_jsonb(new) ->> 'tipo' = 'cambio_de_anio'
       and to_jsonb(new) -> 'resumen' ->> 'accion' = 'pasar' then
      raise exception 'falla inyectada en el evento del pase' using errcode = 'H5601';
    end if;
  elsif current_setting('h56.fallar', true) = 'referencia' and (to_jsonb(new) ->> 'anio_en_curso')::integer = 2027 then
    raise exception 'falla inyectada en la referencia de la nueva' using errcode = 'H5602';
  end if;
  return new;
end
$f$;
create trigger h56_falla before insert on public.proyeccion_eventos for each row execute function public.h56_falla();
create trigger h56_falla before insert on public.proyeccion_fotos_referencia for each row execute function public.h56_falla();

insert into r (caso, ok) values
  ('fallo inyectado al final del pase (evento): sale el error y no queda NADA (la saliente sigue viva, sin fotos ni referencias)',
    (pg_temp.ensayo_p($q$select set_config('h56.fallar', 'evento', true)$q$, pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'H5601'
    and pg_temp.sin_cambios('e1')
    and (select es_viva and estado = 'en_trabajo' from proyecciones where id = pg_temp.id(56401))),
  ('fallo inyectado dentro de la foto de la nueva (referencia): sale el error y no queda nada',
    (pg_temp.ensayo_p($q$select set_config('h56.fallar', 'referencia', true)$q$, pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'H5602'
    and pg_temp.sin_cambios('e1')
    and (select count(*) from proyecciones where foto_motivo is not null) = 0);

-- Ensayo revertido del pase con la referencia (2026, ene-27) de la saliente FALTANDO (nadie la tomó): el pase la crea apuntando a la foto
-- cierre_anio (D5). El ensayo se revierte entero.
insert into res values ('ensayo', pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'))));
insert into r (caso, ok) values
  ('ensayo con la referencia de la saliente faltando: el pase la crea (-> la foto cierre_anio) y despues de revertirlo nada cambio',
    (select v @> jsonb_build_object('ok', true, 'r', jsonb_build_object('referencia_saliente_creada', true,
                    'referencia_saliente_foto_id', pg_temp.id(56401), 'foto_cierre_id', pg_temp.id(56401), 'viva_id', pg_temp.id(56402)))
       from res where k = 'ensayo')
    and pg_temp.sin_cambios('e1'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PV005 de verdad: Javier decide B3 = 710 en la saliente (otra transacción; la guardia toma la foto mensual (2026, ene-27), lo que
--    habría hecho la publicación de enero). El pase se niega; el servidor rehace la nueva (copia la decisión: B3 = 710) y repite la herencia.
-- ---------------------------------------------------------------------------------------------------------------------
select pg_temp.otra_tx();
select pg_temp.decidir(pg_temp.id(56401), 'H56-B3', 2027, 710);
insert into res values ('e2', to_jsonb(pg_temp.estado_base()));
insert into r (caso, ok) values
  ('la decision en la saliente subio su revision y la guardia dejo la referencia (2026, ene-27) con una foto mensual de S',
    pg_temp.rev(pg_temp.id(56401)) = (select (v #>> '{}')::bigint from res where k = 'rev_S') + 1
    and (select f.foto_motivo = 'mensual' and f.foto_de_id = pg_temp.id(56401)
           from proyeccion_fotos_referencia x join proyecciones f on f.id = x.foto_id
          where x.anio_en_curso = 2026 and x.periodo = date '2027-01-01' and x.activo)),
  ('pase con la herencia vieja: PV005 viva_cambio y nada cambia',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'PV005'
    and pg_temp.sin_cambios('e2'));

select pg_temp.otra_tx();
select pg_temp.decidir(pg_temp.id(56402), 'H56-B3', 2027, 710);
insert into r (caso, ok) values
  ('la nueva rehecha (B3 = 710) y la herencia vieja: PV003 datos_cambiaron (la nueva cambio); la herencia sin repetir no deja pasar',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'))) ->> 'sqlstate') = 'PV003');

insert into res values ('h2', pg_temp.her(pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))));
insert into r (caso, ok) values
  ('herencia repetida: 6 heredadas (ahora tambien B3 = 710), las mismas 7 no heredadas, revision nueva de S',
    (select (v ->> 'heredadas')::integer = 6 and jsonb_array_length(v -> 'no_heredadas') = 7
            and (v ->> 'revision_saliente')::bigint = (select (x.v #>> '{}')::bigint from res x where x.k = 'rev_S') + 1
       from res where k = 'h2')),
  ('con dos herencias, la vieja ya no vale: PV003 (hay una herencia mas reciente)',
    (pg_temp.ensayo_p(null, pg_temp.p_pase(pg_temp.h('h1'))) ->> 'msg') like 'datos_cambiaron: hay una herencia mas reciente%');

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. El pase
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('antes_pase', jsonb_build_object('huella_S', public.huella_proyeccion(pg_temp.id(56401)), 'conteos_S', pg_temp.conteos(pg_temp.id(56401)),
                                    'huella_N', public.huella_proyeccion(pg_temp.id(56402)), 'rev_N', pg_temp.rev(pg_temp.id(56402)),
                                    'hist_S', (select count(*) from proyeccion_filas where proyeccion_id = pg_temp.id(56401) and historico <> '{}'::jsonb),
                                    'fotos', (select count(*) from proyecciones where foto_motivo is not null),
                                    'eventos', (select count(*) from proyeccion_eventos)));
insert into res values ('pase', pg_temp.pase(pg_temp.p_pase(pg_temp.h('h2'))));

insert into r (caso, ok) values
  ('pase: la saliente es foto cierre_anio «Cierre 2026–2027», archivada, sin es_viva, foto_de_id nulo, con su huella, quien y cuando',
    (select estado = 'archivada' and not es_viva and foto_motivo = 'cierre_anio' and foto_de_id is null and nombre = 'Cierre 2026–2027'
            and foto_huella = (select v ->> 'huella_S' from res where k = 'antes_pase')
            and foto_por_id = pg_temp.id(56902) and foto_por_nombre = 'Planner H56' and foto_tomada_at is not null and calculando_desde is null
       from proyecciones where id = pg_temp.id(56401))),
  ('pase: la foto cierre_anio conserva su id, sus filas, sus registros, su tienda, su crecimiento, su huella y su historico',
    pg_temp.conteos(pg_temp.id(56401)) = (select v -> 'conteos_S' from res where k = 'antes_pase')
    and public.huella_proyeccion(pg_temp.id(56401)) = (select v ->> 'huella_S' from res where k = 'antes_pase')
    and (select count(*) from proyeccion_filas where proyeccion_id = pg_temp.id(56401) and historico <> '{}'::jsonb)
        = (select (v ->> 'hist_S')::integer from res where k = 'antes_pase')
    and (pg_temp.a(pg_temp.id(56401), 'H56-B3', 2027)).decidido = 710),
  ('pase: la nueva es la viva «Proyección 2027–2028», sigue en trabajo, con sus decisiones y su huella; una sola viva',
    (select es_viva and estado = 'en_trabajo' and nombre = 'Proyección 2027–2028' from proyecciones where id = pg_temp.id(56402))
    and (select count(*) from proyecciones where es_viva) = 1
    and (pg_temp.a(pg_temp.id(56402), 'H56-B1', 2027)).decidido = 520
    and public.huella_proyeccion(pg_temp.id(56402)) = (select v ->> 'huella_N' from res where k = 'antes_pase')
    and pg_temp.rev(pg_temp.id(56402)) = (select (v ->> 'rev_N')::bigint from res where k = 'antes_pase')),
  ('pase: referencia (2027, ene-27) -> una foto mensual de la nueva, identica a ella (R3: misma huella); la de (2026, ene-27) es la de la guardia (no creada por el pase)',
    (select f.foto_motivo = 'mensual' and f.foto_de_id = pg_temp.id(56402) and f.anio_en_curso = 2027
            and f.foto_huella = public.huella_proyeccion(pg_temp.id(56402)) and public.huella_proyeccion(f.id) = f.foto_huella
            and f.id::text = (select v ->> 'foto_referencia_id' from res where k = 'pase')
       from proyeccion_fotos_referencia x join proyecciones f on f.id = x.foto_id
      where x.anio_en_curso = 2027 and x.periodo = date '2027-01-01' and x.activo)
    and (select v @> '{"referencia_saliente_creada": false}' from res where k = 'pase')
    and (select foto_id from proyeccion_fotos_referencia where anio_en_curso = 2026 and periodo = date '2027-01-01' and activo)::text
        = (select v ->> 'referencia_saliente_foto_id' from res where k = 'pase')),
  ('pase: la foto de referencia (2027, ene-27) lleva la nota «Estado de partida de la Proyección 2027–2028 (cambio de año)»',
    (select f.nota = 'Estado de partida de la Proyección 2027–2028 (cambio de año)'
       from proyeccion_fotos_referencia x join proyecciones f on f.id = x.foto_id
      where x.anio_en_curso = 2027 and x.periodo = date '2027-01-01' and x.activo)),
  ('pase: respuesta completa (viva, foto de cierre, anio 2027, periodo 2027-01-01, herencia, 6 heredadas, repetida false)',
    (select v @> jsonb_build_object('viva_id', pg_temp.id(56402), 'foto_cierre_id', pg_temp.id(56401), 'anio_nuevo', 2027,
                                    'periodo_referencia', '2027-01-01', 'nombre_viva', 'Proyección 2027–2028', 'nombre_foto', 'Cierre 2026–2027',
                                    'herencia_evento_id', pg_temp.h('h2'), 'heredadas', 6, 'repetida', false)
            and v ? 'evento_id'
       from res where k = 'pase')),
  ('pase: evento cambio_de_anio (accion pasar) en la nueva con foto_id = la foto cierre_anio y la nota; mas el evento foto de la referencia',
    (select count(*) from proyeccion_eventos e
      where e.id = ((select v ->> 'evento_id' from res where k = 'pase'))::uuid and e.proyeccion_id = pg_temp.id(56402)
        and e.tipo = 'cambio_de_anio' and e.foto_id = pg_temp.id(56401) and e.resumen ->> 'accion' = 'pasar'
        and e.resumen ->> 'herencia_evento_id' = pg_temp.h('h2') and e.nota = 'humo 56' and e.rol = 'planner') = 1
    and (select count(*) from proyeccion_eventos) = (select (v ->> 'eventos')::integer from res where k = 'antes_pase') + 2
    and (select count(*) from proyecciones where foto_motivo is not null) = (select (v ->> 'fotos')::integer from res where k = 'antes_pase') + 2),
  ('R21: cada decision de 2027 de la saliente esta en la nueva con el mismo decidido o figura en no_heredadas con su motivo',
    not exists (
      select 1
        from proyeccion_filas f join proyeccion_fila_anios a on a.fila_id = f.id
       where f.proyeccion_id = pg_temp.id(56401) and f.activo and a.activo and a.anio = 2027 and a.decidido is not null
         and a.origen in ('propuesta', 'manual')
         and (pg_temp.a(pg_temp.id(56402), f.clave, 2027)).decidido is distinct from a.decidido
         and not exists (select 1 from res x, jsonb_array_elements(x.v -> 'no_heredadas') e where x.k = 'h2' and e ->> 'clave' = f.clave))),
  ('flujo_huella_base tras el pase: la viva es la nueva (2027)',
    public.flujo_huella_base() -> 'proyeccion_compras' -> 'viva' @> jsonb_build_object('id', pg_temp.id(56402), 'anio_en_curso', 2027));

-- Reintento: la misma llamada devuelve lo mismo, con repetida, sin tocar nada.
insert into res values ('e3', to_jsonb(pg_temp.estado_base()));
insert into res values ('pase2', pg_temp.pase(pg_temp.p_pase(pg_temp.h('h2'))));
insert into r (caso, ok) values
  ('reintento idempotente: misma viva, misma foto de referencia y mismo evento, repetida = true; nada cambio',
    (select (x.v - 'repetida') = (y.v - 'repetida') and x.v @> '{"repetida": true}' from res x, res y where x.k = 'pase2' and y.k = 'pase')
    and pg_temp.sin_cambios('e3')),
  ('tras el pase la herencia de este par ya no se registra (HA002: la saliente ya no es la viva)',
    (pg_temp.ensayo_h(null, pg_temp.p_her(pg_temp.rev(pg_temp.id(56401)))) ->> 'sqlstate') = 'HA002');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Después del pase: la foto cierre_anio es inmutable; la viva nueva se escribe (y no toma otra foto: su referencia de k' ya existe)
-- ---------------------------------------------------------------------------------------------------------------------
select pg_temp.otra_tx();
insert into r (caso, ok) values
  ('la foto cierre_anio no admite decisiones, cambios de la fila de proyecciones ni borrado (23001 restrict_violation)',
    (pg_temp.ensayo_h(format('select pg_temp.decidir(%L, %L, 2027, 999)', pg_temp.id(56401), 'H56-B3'), '{}'::jsonb) ->> 'sqlstate') = '23001'
    and (pg_temp.ensayo_h(format('update public.proyecciones set nota = %L where id = %L', 'x', pg_temp.id(56401)), '{}'::jsonb) ->> 'sqlstate') = '23001'
    and (pg_temp.ensayo_h(format('delete from public.proyecciones where id = %L', pg_temp.id(56401)), '{}'::jsonb) ->> 'sqlstate') = '23001');
select pg_temp.decidir(pg_temp.id(56402), 'H56-B8', 2027, 205);
insert into r (caso, ok) values
  ('la viva nueva se escribe: su revision sube, el cambio queda en su historial y no se toma otra foto',
    pg_temp.rev(pg_temp.id(56402)) = (select (v ->> 'rev_N')::bigint from res where k = 'antes_pase') + 1
    and (select count(*) from proyeccion_cambios where proyeccion_id = pg_temp.id(56402)) = 1
    and (select count(*) from proyecciones where foto_motivo is not null) = (select (v ->> 'fotos')::integer from res where k = 'antes_pase') + 2);

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Idempotencia con datos: tercera pasada de la migración con el pase hecho
-- ---------------------------------------------------------------------------------------------------------------------
set constraints all immediate;
\o /dev/null
\i supabase/migrations/0056_cambio_de_anio.sql
\o
insert into r (caso, ok) values
  ('tercera pasada de la 0056 con el pase hecho: sin error, registrada una vez, nada de los datos cambio',
    (select count(*) from public.migraciones_aplicadas where nombre = '0056_cambio_de_anio') = 1
    and (select es_viva from proyecciones where id = pg_temp.id(56402))
    and (select foto_motivo from proyecciones where id = pg_temp.id(56401)) = 'cierre_anio');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
