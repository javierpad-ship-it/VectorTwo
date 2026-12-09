-- Humo SQL de la migración 0057 (M7 · 07k E2b, `deshacer_evento_proyeccion`; ficha 07k §12.2.1 y §12.2.2):
--   * la migración se aplica DOS veces al empezar (idempotencia) y una TERCERA al final, con deshacer ya escritos; queda registrada una vez;
--   * estructura: security invoker, search_path vacío, volatile, jsonb -> jsonb, cuerpo sin `--` ni `drop`/`delete`/`truncate`/`execute`;
--     execute solo para service_role (anon, authenticated y PUBLIC no); orden de candados proyección → registros → tiendas;
--   * un caso por código DE001 a DE009 (sin escribir nada: cada uno en un subbloque que se revierte);
--   * restaurar un registro base (con su derivada del año siguiente) y REHACERLO con la misma función; en la cadena solo el último eslabón
--     es deshacible; `repetida` con el mismo perfil y la misma huella, DE005 con otro perfil o con otra huella;
--   * unidad de tienda «reescalar» (total + fila fijada + escaladas reescaladas) y «mover» (fila + total, las demás intactas, set vacío);
--   * A → B → A rechazado (M2), `updated_at` cambiado sin cambio de decisión («aplicar curva», B1), decisión cambiada, `calculado_at` y
--     `hasta_periodo` cambiados, una fila G fijada entre el plan y la función (I6), bajo lo vendido al restaurar una cifra y NO al volver a
--     «sin decidir» (M4), autor de «antes» borrado → firma nula con su nombre (M3), la revisión sube 1, `proyecciones.updated_at` no
--     cambia (R26) y el cambio del deshacer lleva su `evento_id`;
--   * QA H1: `meses_propuestos` y `curva_origen_propuesta` en el `set` (en null las deja en null; un tipo malo es DE001);
--   * QA H8: los cambios con `activo = false` no cuentan ni como cambio del evento ni como cambio posterior;
--   * QA H2: una unidad con finales de distinta forma en años distintos de la misma tienda («mover» en 2026, «fila_tienda» o
--     «reescalar» en 2027) pasa, y el final de 2027 se comprueba;
--   * Seguridad H3: los topes (2 000 registros, 200 tiendas, 12 KB de resumen) dan DE001 `payload_invalido: demasiado_grande: …` con
--     DETAIL `demasiado_grande`.
--
-- TIEMPO DENTRO DE UNA TRANSACCIÓN: el humo es UNA transacción, así que `now()` (el `created_at` de los cambios y el `updated_at` de
-- `tg_set_updated_at`) es el mismo en todas las escrituras. Para simular «otra transacción, más tarde» se usan dos recursos explícitos:
-- (a) un cambio posterior sintético en `proyeccion_cambios` con `created_at = now() + 1 s` (la tabla admite insertar; es lo que dejaría el
-- trigger en una transacción posterior), y (b) una escritura con `session_replication_role = replica` que fija `updated_at =
-- clock_timestamp()` (lo que haría «aplicar curva» en otra transacción). La carrera de verdad, con transacciones confirmadas, la prueba
-- tests/integracion/deshacer.int.test.ts.
-- `flujo_k_prima` se reemplaza DENTRO de la transacción por una que devuelve null: la guardia no toma fotos y el humo no depende de la fecha.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. bash scripts/validar-migraciones-local.sh
--   2. bash scripts/correr-humos.sh scripts/humo-0057.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo inventado (nada de datos reales de Lukers). TODO va dentro de UNA transacción que termina en `rollback`.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0057_deshacer_evento.sql
\i supabase/migrations/0057_deshacer_evento.sql
\o

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);

create or replace function public.flujo_k_prima(p_hoy date default null)
returns date
language sql
stable
security invoker
set search_path = ''
as $f$
  select null::date;
$f$;

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;

create or replace function pg_temp.otra_tx() returns void language sql as $f$
  select set_config('vector2.vista_' || replace(p.id::text, '-', ''), '', true) from public.proyecciones p;
  select null::void $f$;

create or replace function pg_temp.rev(p_id uuid) returns bigint language sql as $f$
  select coalesce((select revision from public.proyeccion_revision where proyeccion_id = p_id), 0) $f$;

create or replace function pg_temp.meses_s(total integer) returns integer[] language sql as $f$
  select array_agg(case when i < 12 then total / 12 else total - 11 * (total / 12) end order by i) from generate_series(1, 12) i $f$;

-- V = la viva (57401); W = otra proyección en trabajo que no es la viva (57402).
create or replace function pg_temp.a(p_clave text, p_anio integer) returns public.proyeccion_fila_anios language sql as $f$
  select a.* from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.proyeccion_id = pg_temp.id(57401) and f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.ti(p_tienda integer, p_anio integer) returns public.proyeccion_tiendas language sql as $f$
  select t.* from public.proyeccion_tiendas t
   where t.proyeccion_id = pg_temp.id(57401) and t.tienda_id = pg_temp.id(p_tienda) and t.anio = p_anio $f$;

-- Un evento como lo inserta TypeScript (`registrarEvento`), como service_role, del perfil Q.
create or replace function pg_temp.ev(p_tipo text, p_resumen jsonb default '{}'::jsonb, p_proy integer default 57401) returns uuid
language plpgsql as $f$
declare v uuid;
begin
  set local role service_role;
  insert into public.proyeccion_eventos (proyeccion_id, tipo, resumen, perfil_id, usuario_nombre, rol)
  values (pg_temp.id(p_proy), p_tipo, p_resumen, pg_temp.id(57903), 'Planner Q', 'planner') returning id into v;
  reset role;
  return v;
end
$f$;

-- Una decisión de un registro como la escribe TypeScript (con su evento), como service_role. p_por: perfil firmante.
create or replace function pg_temp.esc(p_clave text, p_anio integer, p_dec integer, p_origen text, p_ev uuid,
                                       p_por integer default 57903, p_nombre text default 'Planner Q') returns void language plpgsql as $f$
begin
  set local role service_role;
  update public.proyeccion_fila_anios a
     set decidido = p_dec, origen = p_origen,
         propuesta_al_decidir = case when p_dec is null then null else a.propuesto end,
         decidido_at = case when p_dec is null then null else now() end,
         decidido_por_id = case when p_dec is null then null else pg_temp.id(p_por) end,
         decidido_por_nombre = case when p_dec is null then null else p_nombre end,
         meses = pg_temp.meses_s(coalesce(p_dec, a.propuesto)), evento_id = p_ev
   where a.id = (pg_temp.a(p_clave, p_anio)).id;
  reset role;
end
$f$;

create or replace function pg_temp.esc_t(p_tienda integer, p_anio integer, p_dec integer, p_ev uuid) returns void language plpgsql as $f$
begin
  set local role service_role;
  update public.proyeccion_tiendas t
     set decidido = p_dec, origen = 'manual', propuesta_al_decidir = t.propuesto, decidido_at = now(),
         decidido_por_id = pg_temp.id(57903), decidido_por_nombre = 'Planner Q', evento_id = p_ev
   where t.id = (pg_temp.ti(p_tienda, p_anio)).id;
  reset role;
end
$f$;

-- Pieza del payload como la arma `planDeshacer` (B2): updated_at leído ahora y, si restaura, el `despues` del último cambio del evento.
create or replace function pg_temp.r(p_clave text, p_anio integer, p_restaura boolean, p_set jsonb, p_ev uuid) returns jsonb
language sql as $f$
  select jsonb_build_object('id', a.id, 'restaura', p_restaura, 'set', p_set,
           'esperado', jsonb_build_object('updated_at', a.updated_at) || case when p_restaura then jsonb_build_object('decision', (
             select jsonb_build_object('decidido', c.despues -> 'decidido', 'origen', c.despues -> 'origen', 'nota', c.despues -> 'nota',
                      'crecimiento_pct', c.despues -> 'crecimiento_pct',
                      'compara_decidido', coalesce(c.despues ->> 'origen' in ('manual', 'propuesta'), false))
               from public.proyeccion_cambios c where c.fila_anio_id = a.id and c.evento_id = p_ev
              order by c.created_at desc, c.id desc limit 1)) else '{}'::jsonb end)
    from pg_temp.a(p_clave, p_anio) a $f$;

create or replace function pg_temp.t(p_tienda integer, p_anio integer, p_restaura boolean, p_set jsonb, p_ev uuid) returns jsonb
language sql as $f$
  select jsonb_build_object('id', t.id, 'restaura', p_restaura, 'set', p_set,
           'esperado', jsonb_build_object('updated_at', t.updated_at) || case when p_restaura then jsonb_build_object('decision', (
             select jsonb_build_object('decidido', c.despues -> 'decidido', 'origen', c.despues -> 'origen', 'nota', c.despues -> 'nota',
                      'compara_decidido', coalesce(c.despues ->> 'origen' in ('manual', 'propuesta'), false))
               from public.proyeccion_cambios c where c.proyeccion_tienda_id = t.id and c.evento_id = p_ev
              order by c.created_at desc, c.id desc limit 1)) else '{}'::jsonb end)
    from pg_temp.ti(p_tienda, p_anio) t $f$;

-- `set` de una decisión restaurada (las columnas de decisión + meses rehechos).
create or replace function pg_temp.s(p_dec integer, p_origen text, p_prop integer, p_por integer, p_nombre text, p_meses integer)
returns jsonb language sql as $f$
  select jsonb_build_object('decidido', p_dec, 'origen', p_origen, 'propuesta_al_decidir', case when p_dec is null then null else p_prop end,
           'nota', null, 'decidido_at', case when p_dec is null then null else now() end,
           'decidido_por_id', case when p_dec is null then null else pg_temp.id(p_por) end,
           'decidido_por_nombre', case when p_dec is null then null else p_nombre end,
           'decision_ia_fila_id', null, 'decision_lote_id', null, 'meses', to_jsonb(pg_temp.meses_s(p_meses))) $f$;

create or replace function pg_temp.s_t(p_dec integer, p_prop integer, p_por integer, p_nombre text) returns jsonb language sql as $f$
  select jsonb_build_object('decidido', p_dec, 'origen', 'manual', 'propuesta_al_decidir', p_prop, 'nota', null, 'decidido_at', now(),
           'decidido_por_id', pg_temp.id(p_por), 'decidido_por_nombre', p_nombre) $f$;

create or replace function pg_temp.pl(p_ev uuid, p_regs jsonb, p_tis jsonb default '[]'::jsonb, p_fins jsonb default '[]'::jsonb,
                                      p_perfil integer default 57902, p_huella text default repeat('a', 64),
                                      p_forma text default 'base', p_proy integer default 57401) returns jsonb language sql as $f$
  select jsonb_build_object(
    'evento', jsonb_build_object('proyeccion_id', pg_temp.id(p_proy), 'deshace_evento_id', p_ev, 'perfil_id', pg_temp.id(p_perfil),
                                 'nota', 'humo 57', 'resumen', jsonb_build_object('huella', p_huella,
                                   'unidades', jsonb_build_array(jsonb_build_object('forma', p_forma)))),
    'esperado_proyeccion', (select jsonb_build_object('calculado_at', x.calculado_at, 'hasta_periodo', x.hasta_periodo)
                              from public.proyecciones x where x.id = pg_temp.id(57401)),
    'registros', p_regs, 'tiendas', p_tis, 'finales', p_fins) $f$;

create or replace function pg_temp.fin(p_tienda integer, p_anio integer, p_forma text, p_dec integer, p_fij integer, p_vig integer)
returns jsonb language sql as $f$
  select jsonb_build_object('tienda_id', pg_temp.id(p_tienda), 'anio', p_anio, 'forma', p_forma, 'decidido', p_dec,
           'suma_fijadas', p_fij, 'suma_vigente', p_vig) $f$;

-- `ensayo`: corre `prep` (como el dueño) y la función como service_role en un subbloque que SIEMPRE se revierte; devuelve
-- { ok, r } o { ok: false, sqlstate, msg }. `des` escribe de verdad (dentro de la transacción del humo).
create or replace function pg_temp.ensayo(prep text, p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  begin
    if prep is not null then execute prep; end if;
    set local role service_role;
    v := public.deshacer_evento_proyeccion(p);
    reset role;
    raise exception using errcode = 'H5700';
  exception
    when sqlstate 'H5700' then reset role; return jsonb_build_object('ok', true, 'r', v);
    when others then reset role; return jsonb_build_object('ok', false, 'sqlstate', sqlstate, 'msg', sqlerrm);
  end;
end
$f$;

create or replace function pg_temp.des(p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.deshacer_evento_proyeccion(p);
  reset role;
  return v;
end
$f$;

create or replace function pg_temp.como_rol(p_rol text, q text) returns text language plpgsql as $f$
begin
  begin
    execute format('set local role %I', p_rol);
    execute q;
    raise exception using errcode = 'H5700';
  exception
    when sqlstate 'H5700' then reset role; return 'ok';
    when others then reset role; return sqlstate;
  end;
end
$f$;

create or replace function pg_temp.cod(x jsonb) returns text language sql as $f$ select x ->> 'sqlstate' $f$;

-- `sqlstate|DETAIL` del error de la función (en un subbloque que se revierte); null si no falla.
create or replace function pg_temp.detalle(p jsonb) returns text language plpgsql as $f$
declare d text;
begin
  begin
    set local role service_role;
    perform public.deshacer_evento_proyeccion(p);
    reset role;
    return null;
  exception when others then
    reset role;
    get stacked diagnostics d = pg_exception_detail;
    return sqlstate || '|' || coalesce(d, '');
  end;
end
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0057 registrada una sola vez en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0057_deshacer_evento') = 1),
  ('deshacer_evento_proyeccion(jsonb): jsonb, volatile, security invoker, search_path vacio',
    (select count(*) from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname = 'deshacer_evento_proyeccion'
        and pg_get_function_identity_arguments(p.oid) = 'p jsonb' and p.prorettype = 'jsonb'::regtype
        and p.provolatile = 'v' and not p.prosecdef and p.proconfig = array['search_path=""']) = 1),
  ('cuerpo sin comentarios --, sin drop, delete, truncate ni SQL dinamico',
    not exists (select 1 from pg_proc p
                 where p.pronamespace = 'public'::regnamespace and p.proname = 'deshacer_evento_proyeccion'
                   and (p.prosrc like '%--%' or p.prosrc ~* '\m(drop|delete|truncate|execute)\M'))),
  ('execute: service_role si; anon, authenticated y PUBLIC no',
    (select has_function_privilege('service_role', p.oid, 'EXECUTE')
            and not has_function_privilege('anon', p.oid, 'EXECUTE')
            and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
            and not exists (select 1 from aclexplode(p.proacl) x where x.grantee = 0)
       from pg_proc p where p.oid = 'public.deshacer_evento_proyeccion(jsonb)'::regprocedure)),
  ('authenticated y anon no pueden llamarla (42501)',
    pg_temp.como_rol('authenticated', 'select public.deshacer_evento_proyeccion(''{}''::jsonb)') = '42501'
    and pg_temp.como_rol('anon', 'select public.deshacer_evento_proyeccion(''{}''::jsonb)') = '42501'),
  ('orden de candados: proyecciones for no key update, despues registros for update por (fila_id, anio), despues tiendas por (tienda_id, anio)',
    (select strpos(p.prosrc, 'for no key update') > 0
            and strpos(p.prosrc, 'for no key update') < strpos(p.prosrc, 'order by a.fila_id, a.anio')
            and strpos(p.prosrc, 'order by a.fila_id, a.anio') < strpos(p.prosrc, 'order by t.tienda_id, t.anio')
       from pg_proc p where p.oid = 'public.deshacer_evento_proyeccion(jsonb)'::regprocedure)),
  ('no crea tablas, columnas ni triggers: siguen 4 guardia_proyeccion, 2 historial_cambios y 3 historial_inmutable',
    (select count(*) from pg_trigger where tgname = 'guardia_proyeccion' and not tgisinternal) = 4
    and (select count(*) from pg_trigger where tgname = 'historial_cambios' and not tgisinternal) = 2
    and (select count(*) from pg_trigger where tgname = 'historial_inmutable' and not tgisinternal) = 3);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Fixture (cifras inventadas). V = viva 2026 (hasta 2026-09). Perfiles: admin 57901, planner P 57902, planner Q 57903 (el autor de los
--    eventos), comprador 57904, planner inactivo 57905, planner X 57906 (se borra después: autor de «antes» borrado).
--    Filas base B1 a B6 (2026 y 2027); tienda T (57321): T-1 fijada, T-2 y T-3 escaladas, con total; tienda U (57322): U-1 fijada, U-2 y
--    U-3 escaladas, con total. T solo en 2026; U también en 2027 (sin decidir y sin total: el caso de QA H2).
-- ---------------------------------------------------------------------------------------------------------------------
insert into generos (codigo, nombre) values ('H57G', 'GENERO H57');
insert into mundos (codigo, nombre) values ('H57M', 'MUNDO H57');
insert into lineas (codigo, nombre, temporada) values ('H57L1', 'LINEA 1 H57', 'Todo el año');
insert into genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion)
select pg_temp.id(57301), g.id, mu.id, l.id, 'GML'
  from generos g, mundos mu, lineas l where g.codigo = 'H57G' and mu.codigo = 'H57M' and l.codigo = 'H57L1';
insert into agrupaciones_marca (id, codigo, nombre) values (pg_temp.id(57311), 'H57REC', 'RECONOCIDO H57');
insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values
  (pg_temp.id(57321), 'H57T1', 'TIENDA T H57', 'Tienda', date '2026-03-15'),
  (pg_temp.id(57322), 'H57T2', 'TIENDA U H57', 'Tienda', date '2026-04-15');
insert into auth.users (id, email) values
  (pg_temp.id(57901), 'admin-h57@ejemplo.test'), (pg_temp.id(57902), 'p-h57@ejemplo.test'), (pg_temp.id(57903), 'q-h57@ejemplo.test'),
  (pg_temp.id(57904), 'c-h57@ejemplo.test'), (pg_temp.id(57905), 'i-h57@ejemplo.test'), (pg_temp.id(57906), 'x-h57@ejemplo.test');
insert into perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(57901), 'admin-h57@ejemplo.test', 'Admin H57', 'admin', true),
  (pg_temp.id(57902), 'p-h57@ejemplo.test', 'Planner P', 'planner', true),
  (pg_temp.id(57903), 'q-h57@ejemplo.test', 'Planner Q', 'planner', true),
  (pg_temp.id(57904), 'c-h57@ejemplo.test', 'Comprador H57', 'comprador', true),
  (pg_temp.id(57905), 'i-h57@ejemplo.test', 'Inactivo H57', 'planner', false),
  (pg_temp.id(57906), 'x-h57@ejemplo.test', 'Autor Borrado H57', 'planner', true);

insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values
  (pg_temp.id(57401), 2026, 'Proyección H57', date '2026-09-01', '{}'::jsonb, '{}'::jsonb, timestamptz '2026-10-05 10:00:00.123456+00'),
  (pg_temp.id(57402), 2026, 'Otra H57', date '2026-09-01', '{}'::jsonb, '{}'::jsonb, timestamptz '2026-10-05 10:00:00+00');

insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico)
select pg_temp.id(57401), pg_temp.id(57301), pg_temp.id(57311), case when v.t is not null then pg_temp.id(v.t) end, v.clave, 'GML', '{}'::jsonb
  from (values ('H57-B1', null::int), ('H57-B2', null), ('H57-B3', null), ('H57-B4', null), ('H57-B5', null), ('H57-B6', null),
               ('H57-T-1', 57321), ('H57-T-2', 57321), ('H57-T-3', 57321), ('H57-U-1', 57322), ('H57-U-2', 57322), ('H57-U-3', 57322)) as v(clave, t);

insert into proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, base_siguiente, meses, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, updated_at)
select f.id, v.anio, v.bloque, v.sub, v.vend, v.prop, 'avance', v.base, pg_temp.meses_s(coalesce(v.dec, v.prop)), v.dec, v.ori,
       case when v.dec is not null then v.prop end, case when v.dec is not null then timestamptz '2026-10-01 10:00+00' end,
       case when v.dec is not null and v.ori <> 'escalada' then pg_temp.id(v.por) end,
       case when v.dec is not null and v.ori <> 'escalada' then v.nom end,
       timestamptz '2026-10-05 10:00:00.000001+00'
  from proyeccion_filas f
  join (values
    ('H57-B1', 2026, 'mismas', null, 100, 1000, 1050, 1000, 'propuesta', 57902, 'Planner P'),
    ('H57-B1', 2027, 'mismas', null, 0, 1100, null, null::int, null, null, null),
    ('H57-B2', 2026, 'mismas', null, 0, 450, null, null, null, null, null),
    ('H57-B3', 2026, 'mismas', null, 0, 640, null, null, null, null, null),
    ('H57-B4', 2026, 'mismas', null, 100, 280, null, 300, 'manual', 57902, 'Planner P'),
    ('H57-B5', 2026, 'mismas', null, 100, 400, null, null, null, null, null),
    ('H57-B6', 2026, 'mismas', null, 0, 780, null, 800, 'manual', 57906, 'Autor Borrado H57'),
    ('H57-T-1', 2026, 'nuevas', 'aperturas', 0, 280, null, 300, 'manual', 57902, 'Planner P'),
    ('H57-T-2', 2026, 'nuevas', 'aperturas', 0, 240, null, 250, 'escalada', null, null),
    ('H57-T-3', 2026, 'nuevas', 'aperturas', 0, 330, null, 350, 'escalada', null, null),
    ('H57-U-1', 2026, 'nuevas', 'aperturas', 0, 190, null, 200, 'manual', 57902, 'Planner P'),
    ('H57-U-2', 2026, 'nuevas', 'aperturas', 0, 290, null, 300, 'escalada', null, null),
    ('H57-U-3', 2026, 'nuevas', 'aperturas', 0, 480, null, 500, 'escalada', null, null),
    ('H57-U-1', 2027, 'nuevas', 'aperturas', 0, 210, null, null, null, null, null),
    ('H57-U-2', 2027, 'nuevas', 'aperturas', 0, 300, null, null, null, null, null),
    ('H57-U-3', 2027, 'nuevas', 'aperturas', 0, 500, null, null, null, null, null)
  ) as v(clave, anio, bloque, sub, vend, prop, base, dec, ori, por, nom)
    on f.proyeccion_id = pg_temp.id(57401) and f.clave = v.clave;

insert into proyeccion_tiendas (proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, vendido, propuesto, metodo, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, updated_at)
values
  (pg_temp.id(57401), pg_temp.id(57321), 2026, 'nuevas', 'aperturas', date '2026-03-15', 0, 950, 'apertura', 900, 'manual', 950,
   timestamptz '2026-10-01 10:00+00', pg_temp.id(57902), 'Planner P', timestamptz '2026-10-05 10:00:00.000001+00'),
  (pg_temp.id(57401), pg_temp.id(57322), 2026, 'nuevas', 'aperturas', date '2026-04-15', 0, 980, 'apertura', 1000, 'manual', 980,
   timestamptz '2026-10-01 10:00+00', pg_temp.id(57902), 'Planner P', timestamptz '2026-10-05 10:00:00.000001+00');

update proyecciones set es_viva = true where id = pg_temp.id(57401);

-- Los eventos, como los deja TypeScript (cada uno con su evento; las escaladas de T se reescriben con el evento de tienda, como
-- `propagarTienda`, y no dejan cambio).
select pg_temp.otra_tx();
insert into res (k, v) select 'E1', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-B1', 2026, 1200, 'manual', (select (v #>> '{}')::uuid from res where k = 'E1'));
insert into res (k, v) select 'E2', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-B2', 2026, 500, 'manual', (select (v #>> '{}')::uuid from res where k = 'E2'));
insert into res (k, v) select 'E5', to_jsonb(pg_temp.ev('ia'));
select pg_temp.esc('H57-B3', 2026, 700, 'manual', (select (v #>> '{}')::uuid from res where k = 'E5'));
insert into res (k, v) select 'E6', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-B4', 2026, 500, 'manual', (select (v #>> '{}')::uuid from res where k = 'E6'));
insert into res (k, v) select 'E7', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-B5', 2026, 50, 'manual', (select (v #>> '{}')::uuid from res where k = 'E7'));
insert into res (k, v) select 'E8', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-B6', 2026, 900, 'manual', (select (v #>> '{}')::uuid from res where k = 'E8'));
-- decision_tienda en T: total 900 -> 1200, T-1 300 -> 400, escaladas 250 -> 320 y 350 -> 480.
insert into res (k, v) select 'ET', to_jsonb(pg_temp.ev('decision_tienda', '{"rampa": false}'::jsonb));
select pg_temp.esc_t(57321, 2026, 1200, (select (v #>> '{}')::uuid from res where k = 'ET'));
select pg_temp.esc('H57-T-1', 2026, 400, 'manual', (select (v #>> '{}')::uuid from res where k = 'ET'));
select pg_temp.esc('H57-T-2', 2026, 320, 'escalada', (select (v #>> '{}')::uuid from res where k = 'ET'));
select pg_temp.esc('H57-T-3', 2026, 480, 'escalada', (select (v #>> '{}')::uuid from res where k = 'ET'));
-- «mover» en U: U-1 200 -> 400 y el total 1000 -> 1200; U-2 y U-3 no se tocan.
insert into res (k, v) select 'EM', to_jsonb(pg_temp.ev('decision'));
select pg_temp.esc('H57-U-1', 2026, 400, 'manual', (select (v #>> '{}')::uuid from res where k = 'EM'));
select pg_temp.esc_t(57322, 2026, 1200, (select (v #>> '{}')::uuid from res where k = 'EM'));
-- Eventos que no se deshacen.
insert into res (k, v) select 'ER', to_jsonb(pg_temp.ev('recalcular'));
insert into res (k, v) select 'ERAMPA', to_jsonb(pg_temp.ev('decision_tienda', '{"rampa": true}'::jsonb));
-- Rampa con el criterio de la E2a (`cambioLaRampa`): con `rampa_antes`, solo cuenta `rampa_despues` no nulo. ERIGUAL reenvió la misma rampa
-- (`rampasDelResumen` deja `rampa_despues` null) y ERSIN no trae `rampa_despues`: los dos pasan el paso 5. ERCAMBIO sí la cambió.
insert into res (k, v) select 'ERIGUAL',
  to_jsonb(pg_temp.ev('decision_tienda', '{"rampa": true, "rampa_antes": [10, 20, 70], "rampa_despues": null}'::jsonb));
insert into res (k, v) select 'ERSIN', to_jsonb(pg_temp.ev('decision_tienda', '{"rampa": true, "rampa_antes": [10, 20, 70]}'::jsonb));
insert into res (k, v) select 'ERCAMBIO',
  to_jsonb(pg_temp.ev('decision_tienda', '{"rampa": true, "rampa_antes": [10, 20, 70], "rampa_despues": [20, 30, 50]}'::jsonb));
insert into res (k, v) select 'EW', to_jsonb(pg_temp.ev('decision', '{}'::jsonb, 57402));
set local role service_role;
insert into proyeccion_eventos (proyeccion_id, tipo, lote_id, resumen, perfil_id, usuario_nombre, rol)
values (pg_temp.id(57401), 'deshacer', gen_random_uuid(), '{}'::jsonb, pg_temp.id(57903), 'Planner Q', 'planner');
reset role;
insert into res (k, v)
select 'ELOTE', to_jsonb(id) from proyeccion_eventos where proyeccion_id = pg_temp.id(57401) and tipo = 'deshacer' and lote_id is not null;
-- El autor de «antes» de B6 se borra (el registro ya lo firma Q; el cambio guarda su id en `antes`).
delete from perfiles where id = pg_temp.id(57906);

create or replace function pg_temp.e(p_k text) returns uuid language sql as $f$ select (v #>> '{}')::uuid from res where k = p_k $f$;

-- Payloads «buenos» (el plan de B2, armado a mano), leídos ANTES de cada `prep`.
create or replace function pg_temp.p_b1(p_perfil integer default 57902, p_huella text default repeat('a', 64)) returns jsonb language sql as $f$
  select pg_temp.pl(pg_temp.e('E1'), jsonb_build_array(
           pg_temp.r('H57-B1', 2026, true, pg_temp.s(1000, 'propuesta', 1000, 57902, 'Planner P', 1000), pg_temp.e('E1')),
           pg_temp.r('H57-B1', 2027, false, '{"base_siguiente": 1000}'::jsonb, null)), '[]'::jsonb, '[]'::jsonb, p_perfil, p_huella) $f$;
create or replace function pg_temp.p_b3(p_meses integer default 640) returns jsonb language sql as $f$
  select pg_temp.pl(pg_temp.e('E5'), jsonb_build_array(
           pg_temp.r('H57-B3', 2026, true, pg_temp.s(null, null, null, null, null, p_meses), pg_temp.e('E5')))) $f$;
create or replace function pg_temp.p_t(p_vig integer default 900, p_sin_t3 boolean default false) returns jsonb language sql as $f$
  select pg_temp.pl(pg_temp.e('ET'),
           jsonb_build_array(
             pg_temp.r('H57-T-1', 2026, true, pg_temp.s(300, 'manual', 280, 57902, 'Planner P', 300), pg_temp.e('ET')),
             pg_temp.r('H57-T-2', 2026, false, jsonb_build_object('decidido', 250, 'meses', to_jsonb(pg_temp.meses_s(250))), null))
           || case when p_sin_t3 then '[]'::jsonb else jsonb_build_array(
             pg_temp.r('H57-T-3', 2026, false, jsonb_build_object('decidido', 350, 'meses', to_jsonb(pg_temp.meses_s(350))), null)) end,
           jsonb_build_array(pg_temp.t(57321, 2026, true, pg_temp.s_t(900, 950, 57902, 'Planner P'), pg_temp.e('ET'))),
           jsonb_build_array(pg_temp.fin(57321, 2026, 'reescalar', 900, 300, p_vig)), 57902, repeat('c', 64), 'reescalar') $f$;
create or replace function pg_temp.p_u(p_fins jsonb default null) returns jsonb language sql as $f$
  select pg_temp.pl(pg_temp.e('EM'),
           jsonb_build_array(
             pg_temp.r('H57-U-1', 2026, true, pg_temp.s(200, 'manual', 190, 57902, 'Planner P', 200), pg_temp.e('EM')),
             pg_temp.r('H57-U-2', 2026, false, '{}'::jsonb, null),
             pg_temp.r('H57-U-3', 2026, false, '{}'::jsonb, null)),
           jsonb_build_array(pg_temp.t(57322, 2026, true, pg_temp.s_t(1000, 980, 57902, 'Planner P'), pg_temp.e('EM'))),
           coalesce(p_fins, jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000))), 57902, repeat('d', 64), 'mover') $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Errores DE001 a DE009 (cada uno en un subbloque que se revierte; nada cambia)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res (k, v) select 'estado0', jsonb_build_object(
  'eventos', (select count(*) from proyeccion_eventos), 'cambios', (select count(*) from proyeccion_cambios),
  'regs', (select md5(string_agg(to_jsonb(a)::text, ',' order by a.id)) from proyeccion_fila_anios a),
  'tis', (select md5(string_agg(to_jsonb(t)::text, ',' order by t.id)) from proyeccion_tiendas t));
create or replace function pg_temp.sin_cambios() returns boolean language sql as $f$
  select (select v from res where k = 'estado0') = jsonb_build_object(
    'eventos', (select count(*) from proyeccion_eventos), 'cambios', (select count(*) from proyeccion_cambios),
    'regs', (select md5(string_agg(to_jsonb(a)::text, ',' order by a.id)) from proyeccion_fila_anios a),
    'tis', (select md5(string_agg(to_jsonb(t)::text, ',' order by t.id)) from proyeccion_tiendas t)) $f$;

insert into r (caso, ok) values
  ('control: el plan de B1 pasa en ensayo (ok = true, registros 2)',
    (select x -> 'r' ->> 'registros' = '2' and (x ->> 'ok')::boolean from pg_temp.ensayo(null, pg_temp.p_b1()) x)),
  ('DE001: cuerpo vacio, huella que no es de 64 hex, unidades vacias o con forma desconocida',
    pg_temp.cod(pg_temp.ensayo(null, '{}'::jsonb)) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57902, 'xyz'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,resumen,unidades}', '[]'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,resumen,unidades}', '[{"forma": "otra"}]'))) = 'DE001'),
  ('DE001: set con una columna fuera de la lista fija (activo, evento_id)',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,0,set,activo}', 'false'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,0,set,evento_id}', 'null'))) = 'DE001'),
  ('DE001: restaura sin esperado.decision, decision sin restaura, ninguna pieza restaura, restaura con set vacio, id repetido, sin updated_at',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1() #- '{registros,0,esperado,decision}')) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,1,esperado,decision}', '{"decidido": null}'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1() #- '{registros,0,esperado,decision}', '{registros,0,restaura}', 'false'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,0,set}', '{}'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,1}', pg_temp.p_b1() -> 'registros' -> 0))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1() #- '{registros,1,esperado,updated_at}')) = 'DE001'),
  ('DE001: tipos malos (decidido texto, updated_at que no es fecha) y mas de 2000 registros',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,0,set,decidido}', '"mil"'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,1,esperado,updated_at}', '"ayer"'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros}',
          (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'restaura', false, 'esperado', jsonb_build_object('updated_at', now()), 'set', '{}'::jsonb))
             from generate_series(1, 2001))))) = 'DE001'),
  ('DE001 (I6/P1): registro de tienda sin su final, final repetido, final que no es de ninguna pieza y un registro activo de la tienda que no viene',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_u('[]'::jsonb))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000),
                                                                        pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000))))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000),
                                                                        pg_temp.fin(57321, 2026, 'reescalar', 900, 300, 900))))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_t(900, true))) = 'DE001'
    and (pg_temp.ensayo(null, pg_temp.p_t(900, true)) ->> 'msg') like '%no viene en el payload%'),
  ('DE001: un final mover sin total decidido',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', null, 200, 1000))))) = 'DE001'),
  ('DE008 (M3): autor comprador, inactivo o que no existe',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57904))) = 'DE008'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57905))) = 'DE008'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57906))) = 'DE008'
    and (pg_temp.ensayo(null, pg_temp.p_b1(57904)) ->> 'msg') = 'perfil_no_valido'),
  ('DE008: un admin si puede deshacer (ok)',
    (pg_temp.ensayo(null, pg_temp.p_b1(57901)) ->> 'ok')::boolean),
  ('DE002: la proyeccion del payload no es la viva (otra en trabajo, o la viva archivada como foto en el mismo instante)',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,proyeccion_id}', to_jsonb(pg_temp.id(57402))))) = 'DE002'
    and pg_temp.cod(pg_temp.ensayo(format('update public.proyecciones set es_viva = false where id = %L', pg_temp.id(57401)), pg_temp.p_b1())) = 'DE002'),
  ('DE003: calculando_desde de hace 1 minuto, o calculo_incompleto',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyecciones set calculando_desde = now() - interval ''1 minute'' where id = %L', pg_temp.id(57401)), pg_temp.p_b1())) = 'DE003'
    and pg_temp.cod(pg_temp.ensayo(format('update public.proyecciones set calculo_incompleto = true where id = %L', pg_temp.id(57401)), pg_temp.p_b1())) = 'DE003'),
  ('DE003 no: un calculando_desde de hace 20 minutos (caducado) no bloquea',
    (pg_temp.ensayo(format('update public.proyecciones set calculando_desde = now() - interval ''20 minutes'' where id = %L', pg_temp.id(57401)), pg_temp.p_b1()) ->> 'ok')::boolean),
  ('DE006 (B1): calculado_at o hasta_periodo distintos de los del plan (un calculo o un Avanzar el corte entre el plan y la funcion)',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyecciones set calculado_at = calculado_at + interval ''1 microsecond'' where id = %L', pg_temp.id(57401)), pg_temp.p_b1())) = 'DE006'
    and pg_temp.cod(pg_temp.ensayo(format('update public.proyecciones set hasta_periodo = date ''2026-10-01'' where id = %L', pg_temp.id(57401)), pg_temp.p_b1())) = 'DE006'),
  ('DE004: recalcular, decision_tienda con rampa, deshacer de lote, evento de otra proyeccion o inexistente',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ER'))))) = 'DE004'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERAMPA'))))) = 'DE004'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ELOTE'))))) = 'DE004'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('EW'))))) = 'DE004'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(gen_random_uuid())))) = 'DE004'),
  ('DE004 (rampa, criterio E2a): con rampa_antes y rampa_despues no nulo, DE004; sin rampa_antes y con rampa true (E1), DE004',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERCAMBIO'))))) = 'DE004'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERAMPA'))))) = 'DE004'),
  -- Pasan el paso 5 y caen en el 7: el payload de B1 restaura un registro que ese evento no cambió (DE006, no DE004).
  ('DE004 no (rampa, criterio E2a): rampa true con rampa_antes y rampa_despues null (rampa reenviada igual), o sin rampa_despues, pasa a DE006',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERIGUAL'))))) = 'DE006'
    and (pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERIGUAL')))) ->> 'msg') not like 'no_deshacible%'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('ERSIN'))))) = 'DE006'),
  ('DE006: la decision de hoy ya no es la que dejo el evento (otra decision entre el plan y la funcion)',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyeccion_fila_anios set decidido = 750, meses = pg_temp.meses_s(750) where id = %L', (pg_temp.a('H57-B3', 2026)).id), pg_temp.p_b3())) = 'DE006'
    and (pg_temp.ensayo(format('update public.proyeccion_fila_anios set decidido = 750, meses = pg_temp.meses_s(750) where id = %L', (pg_temp.a('H57-B3', 2026)).id), pg_temp.p_b3()) ->> 'msg') like '%ya no es la que dejo el evento%'),
  ('DE006 (B1): updated_at cambiado sin cambio de decision, lo que hace aplicar curva en otra transaccion; sin esa escritura el mismo plan pasa',
    pg_temp.cod(pg_temp.ensayo(format('set local session_replication_role = replica; update public.proyeccion_fila_anios set curva_origen_usada = ''["curva"]''::jsonb, updated_at = clock_timestamp() where id = %L; set local session_replication_role = origin', (pg_temp.a('H57-B3', 2026)).id), pg_temp.p_b3())) = 'DE006'
    and (pg_temp.ensayo(null, pg_temp.p_b3()) ->> 'ok')::boolean),
  ('DE006 (I6): una fila G de la tienda fijada entre el plan y la funcion (su updated_at), aunque su set venga vacio',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyeccion_fila_anios set decidido = 300, origen = ''manual'', propuesta_al_decidir = 290 where id = %L', (pg_temp.a('H57-U-2', 2026)).id), pg_temp.p_u())) = 'DE006'),
  ('DE006: el registro o su fila quedaron inactivos',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyeccion_fila_anios set activo = false where id = %L', (pg_temp.a('H57-B3', 2026)).id), pg_temp.p_b3())) = 'DE006'
    and pg_temp.cod(pg_temp.ensayo(format('update public.proyeccion_filas set activo = false where id = %L', (pg_temp.a('H57-B3', 2026)).fila_id), pg_temp.p_b3())) = 'DE006'),
  ('DE006: una pieza restaura sin cambios de ese evento',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b3(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('E2'))))) = 'DE006'),
  ('DE006 (M4): restaurar una cifra decidida (300) queda bajo lo vendido de hoy (400)',
    pg_temp.cod(pg_temp.ensayo(format('update public.proyeccion_fila_anios set vendido = 400 where id = %L', (pg_temp.a('H57-B4', 2026)).id),
      pg_temp.pl(pg_temp.e('E6'), jsonb_build_array(pg_temp.r('H57-B4', 2026, true, pg_temp.s(300, 'manual', 280, 57902, 'Planner P', 300), pg_temp.e('E6')))))) = 'DE006'),
  ('M4 no: volver a sin decidir con lo vendido (600) sobre la cifra no es bajo_vendido',
    (pg_temp.ensayo(format('update public.proyeccion_fila_anios set vendido = 600 where id = %L', (pg_temp.a('H57-B5', 2026)).id),
      pg_temp.pl(pg_temp.e('E7'), jsonb_build_array(pg_temp.r('H57-B5', 2026, true, pg_temp.s(null, null, null, null, null, 400), pg_temp.e('E7'))))) ->> 'ok')::boolean),
  ('DE007: meses que no suman el vigente',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b3(645))) = 'DE007'),
  ('DE009 (I6): el estado final de la tienda no es el del plan (vigente 901 en lugar de 900)',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_t(901))) = 'DE009'),
  ('Seguridad H3: mas de 2000 registros, mas de 200 tiendas o resumen de mas de 12 KB dan DE001 demasiado_grande (mensaje y DETAIL)',
    (pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros}',
       (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'restaura', false, 'esperado', jsonb_build_object('updated_at', now()), 'set', '{}'::jsonb))
          from generate_series(1, 2001)))) ->> 'msg') like 'payload_invalido: demasiado_grande: %'
    and pg_temp.detalle(jsonb_set(pg_temp.p_b1(), '{tiendas}',
       (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'restaura', false, 'esperado', jsonb_build_object('updated_at', now()), 'set', '{}'::jsonb))
          from generate_series(1, 201)))) = 'DE001|demasiado_grande'
    and (pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{evento,resumen,relleno}', to_jsonb(repeat('x', 13000)))) ->> 'msg')
          like 'payload_invalido: demasiado_grande: %'
    and pg_temp.detalle(jsonb_set(pg_temp.p_b1(), '{evento,resumen,relleno}', to_jsonb(repeat('x', 13000)))) = 'DE001|demasiado_grande'),
  ('Seguridad H3: un payload mal armado (no demasiado grande) es DE001 sin demasiado_grande',
    (pg_temp.ensayo(null, jsonb_set(pg_temp.p_b1(), '{registros,0,set,decidido}', '"mil"')) ->> 'msg') not like '%demasiado_grande%'
    and pg_temp.detalle(jsonb_set(pg_temp.p_b1(), '{registros,0,set,decidido}', '"mil"')) = 'DE001|'),
  ('QA H1: meses_propuestos con tipo malo (texto, arreglo de textos, numero) es DE001',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', '"mil"'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', '["a", "b"]'))) = 'DE001'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', '5'))) = 'DE001'
    and (pg_temp.ensayo(null, jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', '"mil"')) ->> 'msg') like '%tipo incorrecto%'),
  ('QA H1: meses_propuestos y curva_origen_propuesta en null estan en la lista fija (el plan de B3 con las dos pasa)',
    (pg_temp.ensayo(null, jsonb_set(jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', 'null'),
                                    '{registros,0,set,curva_origen_propuesta}', 'null')) ->> 'ok')::boolean),
  ('QA H8: un cambio posterior INACTIVO de otro camino no bloquea (ok); el mismo cambio activo da DE006 (cambio despues del evento)',
    (pg_temp.ensayo(format('insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, activo, created_at) values (%L, null, ''registro'', %L, ''H57-B5'', 2026, ''{"decidido": 60, "origen": "manual"}''::jsonb, ''{"decidido": 50, "origen": "manual"}''::jsonb, false, now() + interval ''1 second'')',
        pg_temp.id(57401), (pg_temp.a('H57-B5', 2026)).id),
      pg_temp.pl(pg_temp.e('E7'), jsonb_build_array(pg_temp.r('H57-B5', 2026, true, pg_temp.s(null, null, null, null, null, 400), pg_temp.e('E7'))))) ->> 'ok')::boolean
    and (select x ->> 'sqlstate' = 'DE006' and x ->> 'msg' like '%cambio despues del evento%'
           from pg_temp.ensayo(format('insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, activo, created_at) values (%L, null, ''registro'', %L, ''H57-B5'', 2026, ''{"decidido": 60, "origen": "manual"}''::jsonb, ''{"decidido": 50, "origen": "manual"}''::jsonb, true, now() + interval ''1 second'')',
               pg_temp.id(57401), (pg_temp.a('H57-B5', 2026)).id),
             pg_temp.pl(pg_temp.e('E7'), jsonb_build_array(pg_temp.r('H57-B5', 2026, true, pg_temp.s(null, null, null, null, null, 400), pg_temp.e('E7'))))) x)),
  ('QA H8: un cambio INACTIVO del evento no cuenta como cambio del evento (DE006 sin cambios del evento)',
    (select x ->> 'sqlstate' = 'DE006' and x ->> 'msg' like '%no tiene cambios del evento%'
       from pg_temp.ensayo(format('insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, activo) values (%L, %L, ''registro'', %L, ''H57-B3'', 2026, ''{}''::jsonb, ''{}''::jsonb, false)',
           pg_temp.id(57401), pg_temp.e('E2'), (pg_temp.a('H57-B3', 2026)).id),
         jsonb_set(pg_temp.p_b3(), '{evento,deshace_evento_id}', to_jsonb(pg_temp.e('E2')))) x)),
  ('QA H2: unidad mover en 2026 con final mover y el de 2027 de la misma tienda como fila_tienda o reescalar: pasa (1 registro y 1 total)',
    (select (x ->> 'ok')::boolean and x -> 'r' ->> 'registros' = '1' and x -> 'r' ->> 'tiendas' = '1'
       from pg_temp.ensayo(null, jsonb_set(
         pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000), pg_temp.fin(57322, 2027, 'fila_tienda', null, 0, 1010))),
         '{registros}', (pg_temp.p_u() -> 'registros') || jsonb_build_array(
           pg_temp.r('H57-U-1', 2027, false, '{}'::jsonb, null), pg_temp.r('H57-U-2', 2027, false, '{}'::jsonb, null),
           pg_temp.r('H57-U-3', 2027, false, '{}'::jsonb, null)))) x)
    and (pg_temp.ensayo(null, jsonb_set(
         pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000), pg_temp.fin(57322, 2027, 'reescalar', null, 0, 1010))),
         '{registros}', (pg_temp.p_u() -> 'registros') || jsonb_build_array(
           pg_temp.r('H57-U-1', 2027, false, '{}'::jsonb, null), pg_temp.r('H57-U-2', 2027, false, '{}'::jsonb, null),
           pg_temp.r('H57-U-3', 2027, false, '{}'::jsonb, null)))) ->> 'ok')::boolean),
  ('QA H2: el final de 2027 de esa unidad se comprueba (vigente 1011 en lugar de 1010 da DE009)',
    pg_temp.cod(pg_temp.ensayo(null, jsonb_set(
         pg_temp.p_u(jsonb_build_array(pg_temp.fin(57322, 2026, 'mover', 1000, 200, 1000), pg_temp.fin(57322, 2027, 'fila_tienda', null, 0, 1011))),
         '{registros}', (pg_temp.p_u() -> 'registros') || jsonb_build_array(
           pg_temp.r('H57-U-1', 2027, false, '{}'::jsonb, null), pg_temp.r('H57-U-2', 2027, false, '{}'::jsonb, null),
           pg_temp.r('H57-U-3', 2027, false, '{}'::jsonb, null))))) = 'DE009'),
  ('nada de lo anterior escribio: ni eventos, ni cambios, ni registros, ni totales',
    pg_temp.sin_cambios());

-- A → B → A (M2): un cambio posterior SINTÉTICO de otro camino (sin evento) que dejó la cifra igual a la del evento.
insert into proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, created_at)
select pg_temp.id(57401), null, 'registro', a.id, 'H57-B2', 2026,
       '{"decidido": 600, "origen": "manual"}'::jsonb, '{"decidido": 500, "origen": "manual"}'::jsonb, now() + interval '1 second'
  from pg_temp.a('H57-B2', 2026) a;
insert into r (caso, ok) values
  ('DE006 (M2): A -> B -> A rechazado aunque la decision de hoy sea la que dejo el evento (cambio posterior de otro camino)',
    (select x ->> 'sqlstate' = 'DE006' and x ->> 'msg' like '%cambio despues del evento%'
       from pg_temp.ensayo(null, pg_temp.pl(pg_temp.e('E2'), jsonb_build_array(
              pg_temp.r('H57-B2', 2026, true, pg_temp.s(null, null, null, null, null, 450), pg_temp.e('E2'))))) x));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Restaurar un registro base (B1) y rehacerlo
-- ---------------------------------------------------------------------------------------------------------------------
select pg_temp.otra_tx();
insert into res (k, v) select 'antes_d1', jsonb_build_object('rev', pg_temp.rev(pg_temp.id(57401)),
  'upd', (select updated_at from proyecciones where id = pg_temp.id(57401)), 'b1_27_ev', (pg_temp.a('H57-B1', 2027)).evento_id);
insert into res (k, v) select 'D1', pg_temp.des(pg_temp.p_b1());
insert into r (caso, ok) values
  ('deshacer E1: devuelve evento_id nuevo, repetida false, 2 registros y 0 tiendas',
    (select (v ->> 'repetida')::boolean = false and v ->> 'registros' = '2' and v ->> 'tiendas' = '0' and v ->> 'evento_id' is not null
       from res where k = 'D1')),
  ('B1 2026 vuelve a «antes» tal cual: propuesta 1000 firmada por Planner P, con evento_id = el deshacer; meses = vigente',
    (select a.decidido = 1000 and a.origen = 'propuesta' and a.propuesta_al_decidir = 1000 and a.decidido_por_id = pg_temp.id(57902)
            and a.decidido_por_nombre = 'Planner P' and a.evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'D1')
            and (select sum(x) from unnest(a.meses) x) = 1000
       from pg_temp.a('H57-B1', 2026) a)),
  ('la derivada (B1 2027, base del anio siguiente) se escribe sin tocar su evento_id',
    (select a.base_siguiente = 1000 and a.evento_id is not distinct from (select (v ->> 'b1_27_ev')::uuid from res where k = 'antes_d1')
       from pg_temp.a('H57-B1', 2027) a)),
  ('el evento deshacer: deshace E1, firma leida de perfiles (Planner P, planner), resumen con la huella y la nota',
    (select e.tipo = 'deshacer' and e.deshace_evento_id = pg_temp.e('E1') and e.perfil_id = pg_temp.id(57902) and e.usuario_nombre = 'Planner P'
            and e.rol = 'planner' and e.resumen ->> 'huella' = repeat('a', 64) and e.nota = 'humo 57' and e.lote_id is null
       from proyeccion_eventos e where e.id = (select (v ->> 'evento_id')::uuid from res where k = 'D1'))),
  ('el cambio del deshacer lleva su evento_id (antes manual 1200, despues propuesta 1000), lo que permite rehacer',
    (select count(*) = 1 and bool_and(c.antes ->> 'decidido' = '1200' and c.despues ->> 'origen' = 'propuesta')
       from proyeccion_cambios c where c.evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'D1'))),
  ('R26: la revision sube 1 y proyecciones.updated_at no cambia',
    pg_temp.rev(pg_temp.id(57401)) = (select (v ->> 'rev')::bigint from res where k = 'antes_d1') + 1
    and (select updated_at from proyecciones where id = pg_temp.id(57401)) = (select (v ->> 'upd')::timestamptz from res where k = 'antes_d1'));

insert into r (caso, ok) values
  ('I3: el reintento del mismo perfil con la misma huella responde repetida con el mismo evento y no escribe',
    (select x ->> 'evento_id' = (select v ->> 'evento_id' from res where k = 'D1') and (x ->> 'repetida')::boolean
            and x ->> 'registros' = '0'
       from pg_temp.des(pg_temp.p_b1()) x)
    and (select count(*) from proyeccion_eventos where deshace_evento_id = pg_temp.e('E1')) = 1),
  ('DE005: otro perfil con la misma huella, o el mismo perfil con otra huella',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57903))) = 'DE005'
    and pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57902, repeat('b', 64)))) = 'DE005');

-- Rehacer = deshacer el deshacer D1 (con la forma guardada): B1 vuelve a manual 1200 firmado por Q.
create or replace function pg_temp.p_r1() returns jsonb language sql as $f$
  select pg_temp.pl((select (v ->> 'evento_id')::uuid from res where k = 'D1'), jsonb_build_array(
           pg_temp.r('H57-B1', 2026, true, pg_temp.s(1200, 'manual', 1000, 57903, 'Planner Q', 1200), (select (v ->> 'evento_id')::uuid from res where k = 'D1')),
           pg_temp.r('H57-B1', 2027, false, '{"base_siguiente": 1200}'::jsonb, null)), '[]'::jsonb, '[]'::jsonb, 57902, repeat('e', 64)) $f$;
insert into res (k, v) select 'R1', pg_temp.des(pg_temp.p_r1());
insert into r (caso, ok) values
  ('rehacer (deshacer el deshacer): B1 vuelve a manual 1200 de Planner Q con evento_id = el rehacer; la base de 2027 a 1200',
    (select (v ->> 'repetida')::boolean = false from res where k = 'R1')
    and (select a.decidido = 1200 and a.origen = 'manual' and a.decidido_por_id = pg_temp.id(57903)
                and a.evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'R1')
           from pg_temp.a('H57-B1', 2026) a)
    and (pg_temp.a('H57-B1', 2027)).base_siguiente = 1200),
  ('en la cadena solo el ultimo eslabon es deshacible: E1 y D1 ya estan deshechos (DE005 con otra huella)',
    pg_temp.cod(pg_temp.ensayo(null, pg_temp.p_b1(57902, repeat('f', 64)))) = 'DE005'
    and pg_temp.cod(pg_temp.ensayo(null, jsonb_set(pg_temp.p_r1(), '{evento,resumen,huella}', to_jsonb(repeat('1', 64))))) = 'DE005');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Unidades de tienda: «reescalar» (T) y «mover» (U)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res (k, v) select 'antes_u', jsonb_build_object('u2', (pg_temp.a('H57-U-2', 2026)).updated_at, 'u3', (pg_temp.a('H57-U-3', 2026)).updated_at);
insert into res (k, v) select 'DT', pg_temp.des(pg_temp.p_t());
insert into res (k, v) select 'DU', pg_temp.des(pg_temp.p_u());
insert into r (caso, ok) values
  ('reescalar: el total vuelve a 900, la fijada T-1 a 300 (Planner P) y las escaladas a 250 y 350; 3 registros y 1 total',
    (select v ->> 'registros' = '3' and v ->> 'tiendas' = '1' from res where k = 'DT')
    and (pg_temp.ti(57321, 2026)).decidido = 900 and (pg_temp.ti(57321, 2026)).decidido_por_nombre = 'Planner P'
    and (pg_temp.a('H57-T-1', 2026)).decidido = 300 and (pg_temp.a('H57-T-1', 2026)).decidido_por_id = pg_temp.id(57902)
    and (pg_temp.a('H57-T-2', 2026)).decidido = 250 and (pg_temp.a('H57-T-3', 2026)).decidido = 350),
  ('reescalar: el total y la fijada llevan el evento del deshacer; las escaladas reescaladas quedan con evento_id nulo (la guardia)',
    (pg_temp.ti(57321, 2026)).evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'DT')
    and (pg_temp.a('H57-T-1', 2026)).evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'DT')
    and (pg_temp.a('H57-T-2', 2026)).evento_id is null and (pg_temp.a('H57-T-3', 2026)).evento_id is null),
  ('reescalar: cambios del deshacer solo en el total y en la fijada (las escaladas no dejan cambio)',
    (select count(*) from proyeccion_cambios where evento_id = (select (v ->> 'evento_id')::uuid from res where k = 'DT')) = 2),
  ('mover: U-1 vuelve a 200 y el total a 1000; U-2 y U-3 intactas (mismo updated_at, set vacio); 1 registro y 1 total escritos',
    (select v ->> 'registros' = '1' and v ->> 'tiendas' = '1' from res where k = 'DU')
    and (pg_temp.a('H57-U-1', 2026)).decidido = 200 and (pg_temp.ti(57322, 2026)).decidido = 1000
    and (pg_temp.a('H57-U-2', 2026)).updated_at = (select (v ->> 'u2')::timestamptz from res where k = 'antes_u')
    and (pg_temp.a('H57-U-3', 2026)).updated_at = (select (v ->> 'u3')::timestamptz from res where k = 'antes_u')
    and (pg_temp.a('H57-U-2', 2026)).decidido = 300);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Firma (M3): el autor de «antes» de B6 ya no existe → decidido_por_id nulo con su nombre, sin 23503
-- ---------------------------------------------------------------------------------------------------------------------
insert into res (k, v) select 'D6', pg_temp.des(pg_temp.pl(pg_temp.e('E8'), jsonb_build_array(
  pg_temp.r('H57-B6', 2026, true, pg_temp.s(800, 'manual', 780, 57906, 'Autor Borrado H57', 800), pg_temp.e('E8'))),
  '[]'::jsonb, '[]'::jsonb, 57902, repeat('9', 64)));
insert into r (caso, ok) values
  ('M3: B6 vuelve a 800 con decidido_por_id nulo y decidido_por_nombre «Autor Borrado H57»',
    (select a.decidido = 800 and a.decidido_por_id is null and a.decidido_por_nombre = 'Autor Borrado H57' from pg_temp.a('H57-B6', 2026) a));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6b. QA H1: B3 tiene un reparto pendiente (meses_propuestos y curva_origen_propuesta, como los deja un cálculo con curva nueva sobre
--     un registro decidido). El deshacer de E5 reescribe `meses` y manda las dos en null: quedan en null (y no 'null'::jsonb), para que
--     «Aplicar curva» no copie a `meses` un reparto de 700 sobre un registro que vuelve a 640.
-- ---------------------------------------------------------------------------------------------------------------------
update proyeccion_fila_anios
   set meses_propuestos = pg_temp.meses_s(700), curva_origen_propuesta = '{"curva": "vieja H57"}'::jsonb
 where id = (pg_temp.a('H57-B3', 2026)).id;
insert into r (caso, ok) values
  ('QA H1 (control): B3 tiene reparto pendiente antes del deshacer',
    (select a.meses_propuestos is not null and a.curva_origen_propuesta is not null from pg_temp.a('H57-B3', 2026) a));
insert into res (k, v) select 'D3', pg_temp.des(jsonb_set(jsonb_set(pg_temp.p_b3(), '{registros,0,set,meses_propuestos}', 'null'),
                                                          '{registros,0,set,curva_origen_propuesta}', 'null'));
insert into r (caso, ok) values
  ('QA H1: el set con meses_propuestos y curva_origen_propuesta en null las deja en null (SQL NULL); B3 vuelve a sin decidir con meses 640',
    (select (v ->> 'repetida')::boolean = false and v ->> 'registros' = '1' from res where k = 'D3')
    and (select a.meses_propuestos is null and a.curva_origen_propuesta is null and a.decidido is null
                and (select sum(x) from unnest(a.meses) x) = 640
           from pg_temp.a('H57-B3', 2026) a));

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Idempotencia con datos: tercera pasada de la migración
-- ---------------------------------------------------------------------------------------------------------------------
set constraints all immediate;
\o /dev/null
\i supabase/migrations/0057_deshacer_evento.sql
\o
insert into r (caso, ok) values
  ('tercera pasada de la 0057 con deshacer escritos: sin error, registrada una vez, los datos intactos',
    (select count(*) from public.migraciones_aplicadas where nombre = '0057_deshacer_evento') = 1
    and (pg_temp.a('H57-B1', 2026)).decidido = 1200
    and (select count(*) from proyeccion_eventos where tipo = 'deshacer' and deshace_evento_id is not null) = 6);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
