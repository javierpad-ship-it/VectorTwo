-- Humo SQL de la migración 0063 (M8 · 08m, marcador `08M1`: `embarque_partir`, partir el ingreso de un embarque todo o nada). NÚMERO
-- PROVISIONAL: si la migración cambia de número al cerrar, este archivo se renombra con ella.
-- Ficha docs/modulos/08m-mover-y-partir-embarques.md (§2.2, §6.1 «El humo comprueba», R-4, R-9, R-10, R-19, R-22, R-23). Cubre:
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura: `security invoker`, `search_path` vacío, `volatile`, devuelve jsonb, cuerpo sin `--`, comentario, `execute` solo para
--     service_role (no PUBLIC, anon ni authenticated; anon y authenticated reciben 42501);
--   * los `AG002` de R-19 (y los de la forma más estricta de la cabecera de la migración), que se PROPAGAN (no los atrapa el bloque de la
--     función) y no dejan nada; un marcador que queda tras sustituir también da `AG002` y deshace el alta;
--   * los rechazos del paso 2 antes de crear nada (`agrupador_cambio`, `embarque_no_editable` con origen recibido o cancelado,
--     `no_encontrado`) y los de `guardar_*` (`salida_despues_de_llegada`, `codigo_duplicado`, `responsable_no_asignable`);
--   * ROLLBACK TOTAL (R-10, P6): un movimiento que falla a propósito después del alta en cada modo (`excede_entrega` en modo paquete,
--     `compra_cambio` en modo embarque) no deja agrupador, evento `crear`, fecha del paquete ni movimientos, y el código no se consume
--     (la siguiente alta del mismo mes recibe el `aamm01`);
--   * P1 (modo paquete) y P4 (modo embarque) en SQL, con la sustitución del marcador (también la entrada "nuevo" de `embarques`, cambiada
--     o agregada), las revisiones encadenadas (origen +2 en modo paquete, +1 en modo embarque; el embarque nuevo termina en 1), `tipo` y
--     `viaje_id` heredados del origen, `planificado`, códigos `aamm##` y `creado` en la respuesta, sin ningún "nuevo";
--   * P2: Partir con el MISMO mes no da `AG002`: las entregas no cambian y las asignaciones pasan al paquete nuevo; la causa queda;
--   * P12: recepción dirigida parcial (150 de 400 vinculadas a la asignación): en (a) y en (b) se parten las 250 pendientes y lo vinculado
--     se queda en el origen con su recepción; 251 da `asignacion_con_recepciones` (la segunda barrera de la base, R-4) sin dejar nada;
--   * eventos: `crear` del agrupador nuevo, `partir_ingreso` en cada embarque del plan con la causa, el motivo y el resumen;
--     `compra_eventos` con `asignar_agrupador` (modo paquete) o `mover_entregas` (modo embarque); `agrupador_hitos_resumen` sin
--     reprogramaciones nuevas (R-23);
--   * I1, I2, I3, I9 y `agrupadores_desalineados()` = 0 al final.
-- Lo que un humo de UNA sesión no puede probar (el orden de candados frente a `importar_agrupadores` y otro Partir, R-22 y P15) va en
-- tests/integracion/partir.int.test.ts.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0063_partir_embarque.sql`):
--   1. pg_ctlcluster 16 main start
--   2. VT_DB=vector_two_m8m bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_m8m bash scripts/correr-humos.sh scripts/humo-0063.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (Proveedor Norte, Feria Sur; perfiles A, P, C1). Fechas
-- relativas a hoy en Lima (`pg_temp.m(0)` = el mes anterior al actual), como el humo 0050.
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0063_partir_embarque.sql
\i supabase/migrations/0063_partir_embarque.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (k text primary key, v jsonb);
create temp table snap (k text primary key, v text);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(n text) returns uuid language sql as $f$ select v from k where k.n = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.sn(n text) returns text language sql as $f$ select v from snap where snap.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.err(n text) returns text language sql as $f$ select v ->> 'error' from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 63 ' || n) $f$;

-- Meses relativos a k' (m(0) = el mes anterior al de hoy en Lima), su texto aaaa-mm, un día de un mes y su prefijo de código aamm.
create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month' + make_interval(months => o))::date $f$;
create or replace function pg_temp.mt(o integer) returns text language sql stable as $f$ select to_char(pg_temp.m(o), 'YYYY-MM') $f$;
create or replace function pg_temp.d(o integer, dia integer) returns date language sql stable as $f$ select pg_temp.m(o) + (dia - 1) $f$;
create or replace function pg_temp.cod(o integer, n integer) returns text language sql stable as $f$
  select to_char(pg_temp.m(o), 'YYMM') || lpad(n::text, 2, '0') $f$;

create or replace function pg_temp.crev(c text) returns integer language sql as $f$ select revision from public.compras where id = pg_temp.kk(c) $f$;
create or replace function pg_temp.erev(e text) returns integer language sql as $f$ select revision from public.compra_embarques where id = pg_temp.kk(e) $f$;
create or replace function pg_temp.ents(l text) returns text language sql as $f$
  select coalesce(string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo), '') from public.compra_linea_entregas where linea_id = pg_temp.kk(l) $f$;
create or replace function pg_temp.nev(c text, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_eventos where compra_id = pg_temp.kk(c) and accion = acc $f$;
create or replace function pg_temp.nevag(e uuid, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_agrupador_eventos where embarque_id = e and accion = acc $f$;
create or replace function pg_temp.reprog(e uuid[]) returns integer language sql as $f$
  select coalesce(sum(reprogramaciones), 0)::integer from public.agrupador_hitos_resumen(e) $f$;
create or replace function pg_temp.desal() returns integer language sql as $f$
  select count(*)::integer from public.agrupadores_desalineados() $f$;
-- Asignaciones de una línea: «aaaa-mm@embarque/paquete:unidades», con el código de embarque y paquete (o «-» sin paquete), ordenadas por
-- mes y por código con la intercalación "C" (el «-» antes de los dígitos y estos antes de las letras, sea cual sea la de la base).
create or replace function pg_temp.asigs(l text) returns text language sql as $f$
  select coalesce(string_agg(to_char(e.periodo, 'YYYY-MM') || '@' || b.codigo || '/' || coalesce(p.codigo, '-') || ':' || a.unidades, ','
                             order by e.periodo, b.codigo collate "C", coalesce(p.codigo, '-') collate "C"), '')
    from public.compra_entrega_asignaciones a
    join public.compra_linea_entregas e on e.id = a.entrega_id
    join public.compra_embarques b on b.id = a.embarque_id
    left join public.compra_paquetes p on p.id = a.paquete_id
   where e.linea_id = pg_temp.kk(l) $f$;
-- Huella de todo lo que Partir puede escribir: si no cambia, no quedó nada (ni agrupador, ni evento, ni fecha, ni movimiento).
create or replace function pg_temp.huella() returns text language sql as $f$
  select md5(concat_ws('|',
    (select coalesce(string_agg(id::text || codigo || revision || estado || tipo || coalesce(viaje_id::text, '-'), ',' order by id), '') from public.compra_embarques),
    (select coalesce(string_agg(id::text || codigo || embarque_id || coalesce(fecha_ingreso_estimada::text, '-'), ',' order by id), '') from public.compra_paquetes),
    (select coalesce(string_agg(id::text || entrega_id || embarque_id || coalesce(paquete_id::text, '-') || unidades, ',' order by id), '') from public.compra_entrega_asignaciones),
    (select coalesce(string_agg(id::text || linea_id || periodo || unidades, ',' order by id), '') from public.compra_linea_entregas),
    (select coalesce(string_agg(id::text || revision || estado, ',' order by id), '') from public.compras),
    (select count(*) from public.compra_eventos),
    (select count(*) from public.compra_agrupador_eventos),
    (select coalesce(string_agg(id::text || coalesce(asignacion_id::text, '-') || coalesce(entrega_id::text, '-') || unidades, ',' order by id), '') from public.compra_linea_recepciones))) $f$;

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

-- Llamadas con el rol de la API. Devuelven el jsonb de la función o { error, msg } si lanzó (y deshacen lo que hizo).
create or replace function pg_temp.r_partir(p jsonb, a integer default 3) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.embarque_partir(p, pg_temp.act(a));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ge(p jsonb, a integer default 2) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.guardar_embarque(p, null, pg_temp.act(a));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;

-- Constructores del plan, como los arma `planPartir` (TS). Las revisiones se leen al armar el plan.
-- Compras con asignaciones activas en el embarque (lo que arma `comprasAfectadas`).
create or replace function pg_temp.cda(e text) returns jsonb language sql as $f$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'revision', c.revision) order by c.id), '[]'::jsonb)
    from public.compras c
   where c.id in (
     select l.compra_id
       from public.compra_entrega_asignaciones a
       join public.compra_linea_entregas en on en.id = a.entrega_id
       join public.compra_lineas l on l.id = en.linea_id
       join public.compras cc on cc.id = l.compra_id
      where a.embarque_id = pg_temp.kk(e)
        and public.agrupador_es_activa(cc.estado, l.activo, l.unidades, l.unidades_recibidas, l.unidades_canceladas)) $f$;
-- Movimiento de `u` unidades de la asignación `a` al mes `per`: modo paquete (destino = el mismo embarque, paquete "nuevo") o modo
-- embarque (destino = embarque "nuevo", sin paquete).
create or replace function pg_temp.mv(modo text, a text, u integer, per text) returns jsonb language sql as $f$
  select jsonb_build_object('asignacion_id', x.id, 'entrega_id', x.entrega_id, 'linea_id', e.linea_id, 'compra_id', l.compra_id, 'unidades', u,
           'destino', case modo
                        when 'paquete' then jsonb_build_object('periodo', per, 'embarque_id', x.embarque_id, 'paquete_id', 'nuevo')
                        else jsonb_build_object('periodo', per, 'embarque_id', 'nuevo', 'paquete_id', null)
                      end)
    from public.compra_entrega_asignaciones x
    join public.compra_linea_entregas e on e.id = x.entrega_id
    join public.compra_lineas l on l.id = e.linea_id
   where x.id = pg_temp.kk(a) $f$;
create or replace function pg_temp.en(l text, per text, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('linea_id', pg_temp.kk(l), 'periodo', per, 'unidades', u) $f$;
-- Plan de `embarque_partir`. `xm` se mezcla en `movimiento` y `xp` en el plan (para romperlos a propósito).
create or replace function pg_temp.pp(modo text, origen text, nuevo jsonb, movs jsonb, ents jsonb default '[]'::jsonb,
                                      xm jsonb default '{}'::jsonb, xp jsonb default '{}'::jsonb, causa text default 'cola_conteo')
returns jsonb language sql as $f$
  select jsonb_build_object(
           'modo', modo,
           'embarque_origen', jsonb_build_object('id', pg_temp.kk(origen), 'revision', pg_temp.erev(origen)),
           'nuevo', nuevo,
           'movimiento', jsonb_build_object(
             'operacion', case modo when 'paquete' then 'mover_a_paquete' else 'pasar_pendientes' end,
             'accion', 'partir_ingreso', 'motivo', 'humo 63: llega en dos tandas', 'causa', causa,
             'resumen', 'Ingreso partido (humo 63)',
             'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk(origen), 'revision', pg_temp.erev(origen)))
                          || case modo when 'embarque' then jsonb_build_array(jsonb_build_object('id', 'nuevo', 'revision', 0)) else '[]'::jsonb end,
             'paquete_a_mover', null,
             'compras', pg_temp.cda(origen),
             'movimientos', movs, 'entregas', ents, 'repartos', '[]'::jsonb) || xm) || xp $f$;
create or replace function pg_temp.npaq(nombre text, fecha date, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('codigo', null, 'nombre', nombre, 'responsable_id', null, 'nota', null, 'fecha_ingreso_estimada', fecha) || extra $f$;
create or replace function pg_temp.nemb(nombre text, cd date, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('codigo', null, 'nombre', nombre, 'responsable_id', null, 'referencia_logistica', null, 'puerto_embarque', 'Ningbo',
           'origen', 'China', 'nota', null, 'fecha_salida_estimada', null, 'fecha_puerto_estimada', null, 'fecha_llegada_estimada', cd,
           'fecha_inicio_operativo_estimada', null, 'hora_inicio_operativo', null, 'fecha_ingreso_estimada', null) || extra $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (relativo a k' = m(0))
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  (pg_temp.id(1), 'h63a@example.invalid'), (pg_temp.id(2), 'h63p@example.invalid'), (pg_temp.id(3), 'h63c1@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h63a@example.invalid', 'Humo 63 A', 'admin', true),
  (pg_temp.id(2), 'h63p@example.invalid', 'Humo 63 P', 'planner', true),
  (pg_temp.id(3), 'h63c1@example.invalid', 'Humo 63 C1', 'comprador', true);
insert into public.generos (codigo, nombre) values ('H63H', 'HOMBRE H63');
insert into public.mundos (codigo, nombre) values ('H63U', 'URBANO H63');
insert into public.lineas (codigo, nombre, temporada) values ('H63D', 'DENIM H63', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H63H' and m.codigo = 'H63U' and l.codigo = 'H63D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H63AG', 'AGRUPACION H63');
insert into public.marcas (codigo, nombre, agrupacion_marca_id)
  select 'H63ALFA', 'H63ALFA', a.id from public.agrupaciones_marca a where a.codigo = 'H63AG';
insert into public.proveedores (nombre, es_intercompany, activo) values ('PROVEEDOR NORTE H63', false, true), ('FERIA SUR H63', false, true);
insert into public.compra_viajes (codigo, nombre, fecha_inicio, estado) values ('H63V1', 'Feria Sur H63', pg_temp.d(-2, 1), 'abierto');
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H63D')
  union all select 'alfa', id from public.marcas where codigo = 'H63ALFA'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H63'
  union all select 'feria', id from public.proveedores where nombre = 'FERIA SUR H63'
  union all select 'V1', id from public.compra_viajes where codigo = 'H63V1';

create or replace function pg_temp.mk_emb(n text, cd date, estado text default 'planificado', viaje text default null) returns void language sql as $f$
  insert into public.compra_embarques (codigo, nombre, fecha_llegada_estimada, estado, viaje_id)
  values (n, 'Embarque ' || n, cd, estado, pg_temp.kk(viaje));
  insert into k select n, id from public.compra_embarques where codigo = n $f$;
create or replace function pg_temp.mk_paq(n text, e text, ingreso date default null) returns void language sql as $f$
  insert into public.compra_paquetes (embarque_id, codigo, nombre, fecha_ingreso_estimada) values (pg_temp.kk(e), n, 'Paquete ' || n, ingreso);
  insert into k select n, id from public.compra_paquetes where codigo = n $f$;
-- (Desde la 0054 solo la carga inicial nace no borrador: las compras confirmadas del fixture llevan origen carga_inicial.)
create or replace function pg_temp.mk_compra(n text, prov text, oc text default null) returns void language sql as $f$
  with c as (insert into public.compras (proveedor_id, fecha_compra, estado, numero_oc, origen)
             values (pg_temp.kk(prov), pg_temp.d(-3, 5), 'confirmada', oc, 'carga_inicial') returning id)
  insert into k (n, v) select n, c.id from c $f$;
create or replace function pg_temp.mk_linea(n text, c text, u integer, primera date) returns void language sql as $f$
  with l as (
    insert into public.compra_lineas (compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo)
    values (pg_temp.kk(c), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), u, primera)
    returning id)
  insert into k (n, v) select n, l.id from l $f$;
create or replace function pg_temp.mk_ent(n text, l text, per date, u integer) returns void language sql as $f$
  with e as (insert into public.compra_linea_entregas (linea_id, periodo, unidades) values (pg_temp.kk(l), per, u) returning id)
  insert into k (n, v) select n, e.id from e $f$;
create or replace function pg_temp.mk_asig(n text, e text, emb text, paq text, u integer) returns void language sql as $f$
  with a as (
    insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, paquete_id, unidades)
    values (pg_temp.kk(e), pg_temp.kk(emb), pg_temp.kk(paq), u) returning id)
  insert into k (n, v) select n, a.id from a $f$;

-- H63O «Contenedor Norte»: importación, viaje H63V1, en tránsito, Ingreso CD el 20 de m(2). Paquete H63P1 sin ingreso propio.
select pg_temp.mk_emb('H63O', pg_temp.d(2, 20), 'en_transito', 'V1');
select pg_temp.mk_paq('H63P1', 'H63O');
-- C1 · OC 4501: l1 700 u: entrega m(2) de 600 (400 en H63O sin paquete y 200 en H63P1) y entrega m(3) de 100 sin embarque.
select pg_temp.mk_compra('C1', 'norte', '4501-H63');
select pg_temp.mk_linea('l1', 'C1', 700, pg_temp.m(2));
select pg_temp.mk_ent('e1a', 'l1', pg_temp.m(2), 600);
select pg_temp.mk_ent('e1b', 'l1', pg_temp.m(3), 100);
select pg_temp.mk_asig('a1d', 'e1a', 'H63O', null, 400);
select pg_temp.mk_asig('a1p', 'e1a', 'H63O', 'H63P1', 200);
-- C2 · OC 4502: l2 300 u en m(2), toda en H63O.
select pg_temp.mk_compra('C2', 'feria', '4502-H63');
select pg_temp.mk_linea('l2', 'C2', 300, pg_temp.m(2));
select pg_temp.mk_ent('e2', 'l2', pg_temp.m(2), 300);
select pg_temp.mk_asig('a2', 'e2', 'H63O', null, 300);
-- H63W «Contenedor Oeste» (P12): importación, sin viaje, en tránsito, Ingreso CD el 10 de m(-1) (vencido). C6 y C7 (sin OC): 400 u en
-- m(-1) cada una, toda en H63W, con una recepción DIRIGIDA de 150 vinculada a su asignación (cierre parcial de 08e). Pendiente: 250.
select pg_temp.mk_emb('H63W', pg_temp.d(-1, 10), 'en_transito');
select pg_temp.mk_compra('C6', 'norte');
select pg_temp.mk_linea('l6', 'C6', 400, pg_temp.m(-1));
select pg_temp.mk_ent('e6', 'l6', pg_temp.m(-1), 400);
select pg_temp.mk_asig('a6', 'e6', 'H63W', null, 400);
select pg_temp.mk_compra('C7', 'norte');
select pg_temp.mk_linea('l7', 'C7', 400, pg_temp.m(-1));
select pg_temp.mk_ent('e7', 'l7', pg_temp.m(-1), 400);
select pg_temp.mk_asig('a7', 'e7', 'H63W', null, 400);
insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion, origen, entrega_id, asignacion_id)
values (pg_temp.kk('l6'), pg_temp.m(-1), 150, pg_temp.d(-1, 28), 'manual', pg_temp.kk('e6'), pg_temp.kk('a6')),
       (pg_temp.kk('l7'), pg_temp.m(-1), 150, pg_temp.d(-1, 28), 'manual', pg_temp.kk('e7'), pg_temp.kk('a7'));
-- Orígenes que no se pueden partir: H63R recibido y H63X cancelado (vacíos).
select pg_temp.mk_emb('H63R', pg_temp.d(-2, 10), 'recibido');
select pg_temp.mk_emb('H63X', pg_temp.d(2, 10), 'cancelado');

insert into r (caso, ok) values
  ('fixture: agrupadores_desalineados() en 0 filas al empezar', pg_temp.desal() = 0),
  ('fixture: ningun paquete ni embarque con codigo aamm## en los meses del humo (los correlativos empiezan en 01)',
    not exists (select 1 from public.compra_paquetes where codigo ~ '^[0-9]{6}$')
    and not exists (select 1 from public.compra_embarques where codigo ~ ('^(' || to_char(pg_temp.m(1), 'YYMM') || '|' || to_char(pg_temp.m(2), 'YYMM')
                                                                             || '|' || to_char(pg_temp.m(3), 'YYMM') || '|' || to_char(pg_temp.m(5), 'YYMM') || ')[0-9]{2}$')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('registro: 0063_partir_embarque queda una sola vez tras aplicar dos veces',
    (select count(*) from public.migraciones_aplicadas where nombre = '0063_partir_embarque') = 1),
  ('embarque_partir(jsonb, jsonb): existe, security invoker, volatile, devuelve jsonb y search_path vacio',
    exists (select 1 from pg_proc p
             where p.oid = to_regprocedure('public.embarque_partir(jsonb, jsonb)')
               and not p.prosecdef and p.provolatile = 'v' and p.prorettype = 'jsonb'::regtype
               and p.proconfig = array['search_path=""'])),
  ('embarque_partir: cuerpo sin comentarios -- y con comentario de funcion',
    (select prosrc not like '%--%' from pg_proc where oid = to_regprocedure('public.embarque_partir(jsonb, jsonb)'))
    and obj_description(to_regprocedure('public.embarque_partir(jsonb, jsonb)'), 'pg_proc') like 'M8 08m (0063, 08M1)%'),
  ('embarque_partir: execute solo para service_role (ni PUBLIC, ni anon, ni authenticated)',
    has_function_privilege('service_role', 'public.embarque_partir(jsonb, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.embarque_partir(jsonb, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.embarque_partir(jsonb, jsonb)', 'execute')
    and not exists (select 1 from pg_proc p, aclexplode(p.proacl) x
                     where p.oid = to_regprocedure('public.embarque_partir(jsonb, jsonb)') and x.grantee = 0 and x.privilege_type = 'EXECUTE')),
  ('anon y authenticated reciben 42501 al llamar a embarque_partir',
    pg_temp.estado($q$select public.embarque_partir('{}'::jsonb, '{}'::jsonb)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.embarque_partir('{}'::jsonb, '{}'::jsonb)$q$, 'authenticated') = '42501'),
  ('la migracion no cambia las funciones que reutiliza: guardar_paquete, guardar_embarque y aplicar_movimiento_agrupador siguen con su comentario de la 0038',
    obj_description('public.guardar_paquete(jsonb, integer, jsonb)'::regprocedure, 'pg_proc') like 'M8 08b-1 + 08b-1b%'
    and obj_description('public.guardar_embarque(jsonb, integer, jsonb)'::regprocedure, 'pg_proc') like 'M8 08b-1 + 08b-1b%'
    and obj_description('public.aplicar_movimiento_agrupador(jsonb, jsonb)'::regprocedure, 'pg_proc') like 'M8 08b-1 + 0034 + 08b-1b%');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Forma (R-19): AG002 que se propaga (no lo atrapa el bloque de la función) y no deja nada
-- ---------------------------------------------------------------------------------------------------------------------
insert into snap values ('h0', pg_temp.huella());
insert into res values
  ('f_modo', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                         xp => '{"modo": "otro"}'))),
  ('f_op_paq', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                           xm => '{"operacion": "pasar_pendientes"}'))),
  ('f_op_emb', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)), jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3))),
                                           xm => '{"operacion": "mover_a_paquete"}'))),
  ('f_accion', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                           xm => '{"accion": "mover_a_paquete"}'))),
  ('f_sin_marca_paq', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)),
                                         jsonb_build_array(jsonb_set(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)), '{destino,paquete_id}', to_jsonb(pg_temp.kk('H63P1')::text)))))),
  ('f_otro_emb_paq', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)),
                                         jsonb_build_array(jsonb_set(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)), '{destino,embarque_id}', to_jsonb(pg_temp.kk('H63W')::text)))))),
  ('f_sin_marca_emb', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)),
                                         jsonb_build_array(jsonb_set(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)), '{destino,embarque_id}', to_jsonb(pg_temp.kk('H63W')::text)))))),
  ('f_paq_en_emb', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)),
                                         jsonb_build_array(jsonb_set(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)), '{destino,paquete_id}', to_jsonb(pg_temp.kk('H63P1')::text)))))),
  ('f_tipo', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5), '{"tipo": "local"}'), jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)))))),
  ('f_viaje', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5), jsonb_build_object('viaje_id', null)), jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)))))),
  ('f_id', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10), jsonb_build_object('id', pg_temp.kk('H63P1'))),
                                       jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)))))),
  ('f_emb_id', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10), jsonb_build_object('embarque_id', pg_temp.kk('H63W'))),
                                           jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)))))),
  ('f_sin_fecha', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', null), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)))))),
  ('f_vacio', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), '[]'::jsonb))),
  ('f_pm', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                       xm => jsonb_build_object('paquete_a_mover', jsonb_build_object('paquete_id', pg_temp.kk('H63P1'), 'embarque_destino_id', pg_temp.kk('H63W')))))),
  ('f_sin_origen', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                           xm => jsonb_build_object('embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63W'), 'revision', 0)))))),
  ('f_extra_emb', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)), jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3))),
                                          xm => jsonb_build_object('embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63O'), 'revision', pg_temp.erev('H63O')),
                                                                                                    jsonb_build_object('id', pg_temp.kk('H63W'), 'revision', pg_temp.erev('H63W'))))))),
  ('f_nuevo_en_paq', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                             xm => jsonb_build_object('embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63O'), 'revision', pg_temp.erev('H63O')),
                                                                                                       jsonb_build_object('id', 'nuevo', 'revision', 0)))))),
  ('f_origen_txt', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                           xp => '{"embarque_origen": {"id": "nuevo", "revision": 0}}'))),
  -- El marcador en un lugar que no es destino (aquí `asignacion_id`) pasa la forma, se crea el paquete y, tras sustituir, el resto da
  -- AG002: el error se propaga y se lleva el alta.
  ('f_resto', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)),
                                          jsonb_build_array(jsonb_set(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4)), '{asignacion_id}', '"nuevo"')))));

insert into r (caso, ok) values
  ('R-19: modo desconocido -> AG002', pg_temp.err('f_modo') = 'AG002'),
  ('R-19: modo paquete con operacion pasar_pendientes -> AG002', pg_temp.err('f_op_paq') = 'AG002'),
  ('R-19: modo embarque con operacion mover_a_paquete -> AG002', pg_temp.err('f_op_emb') = 'AG002'),
  ('R-19: accion distinta de partir_ingreso -> AG002', pg_temp.err('f_accion') = 'AG002'),
  ('R-19: modo paquete con un destino a un paquete existente (sin el marcador) -> AG002', pg_temp.err('f_sin_marca_paq') = 'AG002'),
  ('R-19: modo paquete con el destino en otro embarque -> AG002', pg_temp.err('f_otro_emb_paq') = 'AG002'),
  ('R-19: modo embarque con un destino a un embarque existente (sin el marcador) -> AG002', pg_temp.err('f_sin_marca_emb') = 'AG002'),
  ('R-19: modo embarque con paquete en el destino -> AG002', pg_temp.err('f_paq_en_emb') = 'AG002'),
  ('R-19: tipo en nuevo -> AG002', pg_temp.err('f_tipo') = 'AG002'),
  ('R-19: viaje_id en nuevo (aunque sea nulo) -> AG002', pg_temp.err('f_viaje') = 'AG002'),
  ('forma: id en nuevo (editaria un paquete existente) -> AG002', pg_temp.err('f_id') = 'AG002'),
  ('forma: embarque_id en nuevo -> AG002', pg_temp.err('f_emb_id') = 'AG002'),
  ('forma: paquete nuevo sin fecha_ingreso_estimada -> AG002', pg_temp.err('f_sin_fecha') = 'AG002'),
  ('R-19: movimientos vacio -> AG002', pg_temp.err('f_vacio') = 'AG002'),
  ('forma: paquete_a_mover en el movimiento -> AG002', pg_temp.err('f_pm') = 'AG002'),
  ('forma: embarques sin el origen -> AG002', pg_temp.err('f_sin_origen') = 'AG002'),
  ('forma: embarques con un tercer embarque -> AG002', pg_temp.err('f_extra_emb') = 'AG002'),
  ('forma: entrada "nuevo" en embarques en modo paquete -> AG002', pg_temp.err('f_nuevo_en_paq') = 'AG002'),
  ('forma: embarque_origen.id que no es uuid -> AG002', pg_temp.err('f_origen_txt') = 'AG002'),
  ('R-19: un marcador que queda despues de sustituir -> AG002 (se propaga y deshace el paquete ya creado)', pg_temp.err('f_resto') = 'AG002'),
  ('R-19: ningun AG002 dejo nada escrito (ni paquete, ni embarque, ni evento, ni movimiento)', pg_temp.huella() = pg_temp.sn('h0'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Rechazos antes de crear (paso 2) y del alta (guardar_*): ok:false sin escribir nada
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('g_rev', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))),
                                        xp => jsonb_build_object('embarque_origen', jsonb_build_object('id', pg_temp.kk('H63O'), 'revision', pg_temp.erev('H63O') + 1))))),
  ('g_recibido', pg_temp.r_partir(jsonb_build_object('modo', 'embarque',
       'embarque_origen', jsonb_build_object('id', pg_temp.kk('H63R'), 'revision', pg_temp.erev('H63R')),
       'nuevo', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)),
       'movimiento', jsonb_build_object('operacion', 'pasar_pendientes', 'accion', 'partir_ingreso', 'motivo', 'humo 63', 'causa', 'otro',
         'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63R'), 'revision', pg_temp.erev('H63R'))), 'compras', '[]'::jsonb,
         'movimientos', jsonb_build_array(jsonb_build_object('asignacion_id', pg_temp.id(901), 'entrega_id', pg_temp.id(902), 'linea_id', pg_temp.id(903),
           'compra_id', pg_temp.id(904), 'unidades', 1, 'destino', jsonb_build_object('periodo', pg_temp.mt(3), 'embarque_id', 'nuevo', 'paquete_id', null))))))),
  ('g_cancelado', pg_temp.r_partir(jsonb_build_object('modo', 'paquete',
       'embarque_origen', jsonb_build_object('id', pg_temp.kk('H63X'), 'revision', pg_temp.erev('H63X')),
       'nuevo', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)),
       'movimiento', jsonb_build_object('operacion', 'mover_a_paquete', 'accion', 'partir_ingreso', 'motivo', 'humo 63', 'causa', 'otro',
         'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63X'), 'revision', pg_temp.erev('H63X'))), 'compras', '[]'::jsonb,
         'movimientos', jsonb_build_array(jsonb_build_object('asignacion_id', pg_temp.id(901), 'entrega_id', pg_temp.id(902), 'linea_id', pg_temp.id(903),
           'compra_id', pg_temp.id(904), 'unidades', 1, 'destino', jsonb_build_object('periodo', pg_temp.mt(4), 'embarque_id', pg_temp.kk('H63X'), 'paquete_id', 'nuevo'))))))),
  ('g_noexiste', pg_temp.r_partir(jsonb_build_object('modo', 'embarque',
       'embarque_origen', jsonb_build_object('id', pg_temp.id(999), 'revision', 0),
       'nuevo', pg_temp.nemb('Parte 2', pg_temp.d(3, 5)),
       'movimiento', jsonb_build_object('operacion', 'pasar_pendientes', 'accion', 'partir_ingreso', 'motivo', 'humo 63', 'causa', 'otro',
         'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.id(999), 'revision', 0)), 'compras', '[]'::jsonb,
         'movimientos', jsonb_build_array(jsonb_build_object('asignacion_id', pg_temp.id(901), 'entrega_id', pg_temp.id(902), 'linea_id', pg_temp.id(903),
           'compra_id', pg_temp.id(904), 'unidades', 1, 'destino', jsonb_build_object('periodo', pg_temp.mt(3), 'embarque_id', 'nuevo', 'paquete_id', null))))))),
  ('g_salida', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5), jsonb_build_object('fecha_salida_estimada', pg_temp.d(3, 9))),
                                           jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)))))),
  ('g_dup', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte 2', pg_temp.d(3, 5), '{"codigo": "h63o"}'),
                                        jsonb_build_array(pg_temp.mv('embarque', 'a1d', 10, pg_temp.mt(3)))))),
  ('g_resp', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10), jsonb_build_object('responsable_id', pg_temp.id(2))),
                                         jsonb_build_array(pg_temp.mv('paquete', 'a1d', 10, pg_temp.mt(4))))));

insert into r (caso, ok) values
  ('paso 2: revision del origen distinta de la del plan -> agrupador_cambio (comparada bajo candado, antes de crear)', pg_temp.mot('g_rev') = 'agrupador_cambio'),
  ('R-8: origen recibido -> embarque_no_editable', pg_temp.mot('g_recibido') = 'embarque_no_editable'),
  ('R-8: origen cancelado -> embarque_no_editable', pg_temp.mot('g_cancelado') = 'embarque_no_editable'),
  ('paso 2: origen inexistente -> no_encontrado', pg_temp.mot('g_noexiste') = 'no_encontrado'),
  ('paso 4: guardar_embarque rechaza Zarpe posterior al Ingreso CD -> salida_despues_de_llegada', pg_temp.mot('g_salida') = 'salida_despues_de_llegada'),
  ('paso 4: guardar_embarque rechaza un codigo que ya existe -> codigo_duplicado', pg_temp.mot('g_dup') = 'codigo_duplicado'),
  ('paso 3: guardar_paquete rechaza un responsable no asignable (planner) -> responsable_no_asignable', pg_temp.mot('g_resp') = 'responsable_no_asignable'),
  ('los rechazos del paso 2 y del alta son ok:false (no excepciones) y no dejan nada escrito',
    pg_temp.huella() = pg_temp.sn('h0')
    and (select bool_and(v ? 'ok' and not (v ->> 'ok')::boolean) from res where k like 'g\_%'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Rollback total (R-10, P6): el movimiento falla DESPUÉS del alta, en cada modo
-- ---------------------------------------------------------------------------------------------------------------------
-- Modo paquete: 999 u de una entrega de 600 -> excede_entrega en agrupador_mover_entregas, ya creado el paquete y fijada su fecha.
insert into res values
  ('rb_paq', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda falla', pg_temp.d(4, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a1d', 999, pg_temp.mt(4))))));
-- Modo embarque: la revisión de C1 cambió después de la vista previa -> compra_cambio en aplicar_movimiento_agrupador, ya creado el
-- embarque (Ingreso CD en m(5), un mes sin embarques).
insert into res values
  ('rb_emb', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Parte falla', pg_temp.d(5, 5)), jsonb_build_array(pg_temp.mv('embarque', 'a1d', 100, pg_temp.mt(5))),
                                         xm => jsonb_build_object('compras', (select jsonb_agg(c || jsonb_build_object('revision', (c ->> 'revision')::integer + 7))
                                                                                from jsonb_array_elements(pg_temp.cda('H63O')) c)))));
insert into r (caso, ok) values
  ('P6 (a): el movimiento falla tras crear el paquete -> ok:false excede_entrega', pg_temp.mot('rb_paq') = 'excede_entrega'),
  ('P6 (b): el movimiento falla tras crear el embarque -> ok:false compra_cambio', pg_temp.mot('rb_emb') = 'compra_cambio'),
  ('R-10: no queda el paquete ni el embarque creados, ni su evento crear, ni la fecha del paquete, ni movimientos, ni revisiones',
    pg_temp.huella() = pg_temp.sn('h0')
    and not exists (select 1 from public.compra_paquetes where nombre = 'Tanda falla')
    and not exists (select 1 from public.compra_embarques where nombre = 'Parte falla')
    and not exists (select 1 from public.compra_agrupador_eventos where accion = 'crear')
    and not exists (select 1 from public.compra_agrupador_eventos where accion = 'partir_ingreso'));
-- R-10: el código no se consumió: el alta siguiente del mismo mes (m(5)) recibe el 01.
insert into res values ('rb_alta', pg_temp.r_ge(jsonb_build_object('nombre', 'Despues de P6', 'fecha_llegada_estimada', pg_temp.d(5, 8))));
insert into r (caso, ok) values
  ('R-10: el correlativo no se consumio: el embarque siguiente con Ingreso CD en m(5) recibe aamm01',
    pg_temp.good('rb_alta') and pg_temp.rk('rb_alta') ->> 'codigo' = pg_temp.cod(5, 1));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. P1 · Partir (a) en H63O: 250 de las 400 de l1 sin paquete y las 300 de l2; paquete «Tanda 2» con ingreso el 10 de m(4)
-- ---------------------------------------------------------------------------------------------------------------------
insert into snap values ('p1_rev_o', pg_temp.erev('H63O')::text), ('p1_rev_c1', pg_temp.crev('C1')::text), ('p1_rev_c2', pg_temp.crev('C2')::text),
  ('p1_ev_c1', pg_temp.nev('C1', 'asignar_agrupador')::text), ('p1_ev_c2', pg_temp.nev('C2', 'asignar_agrupador')::text),
  ('p1_reprog', pg_temp.reprog(array[pg_temp.kk('H63O')])::text);
insert into res values
  ('p1', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda 2', pg_temp.d(4, 10)),
           jsonb_build_array(pg_temp.mv('paquete', 'a1d', 250, pg_temp.mt(4)), pg_temp.mv('paquete', 'a2', 300, pg_temp.mt(4))),
           jsonb_build_array(pg_temp.en('l1', pg_temp.mt(2), 350), pg_temp.en('l1', pg_temp.mt(4), 250), pg_temp.en('l2', pg_temp.mt(2), 0), pg_temp.en('l2', pg_temp.mt(4), 300)))));
insert into k select 'P1N', (pg_temp.rk('p1') #>> '{creado,id}')::uuid where pg_temp.good('p1');

insert into r (caso, ok) values
  ('P1: se aplica (ok)', pg_temp.good('p1')),
  ('P1: crea el paquete aamm01 del mes del Ingreso CD de H63O (m(2)), abierto, en H63O, con ingreso el 10 de m(4) (mes m(4))',
    (select codigo = pg_temp.cod(2, 1) and embarque_id = pg_temp.kk('H63O') and estado = 'abierto' and nombre = 'Tanda 2'
            and fecha_ingreso_estimada = pg_temp.d(4, 10) and periodo_ingreso = pg_temp.m(4)
            and updated_by_id = pg_temp.id(3)
       from public.compra_paquetes where id = pg_temp.kk('P1N'))),
  ('P1: creado = { tipo paquete, id, codigo, revision final del origen }',
    pg_temp.rk('p1') #>> '{creado,tipo}' = 'paquete'
    and pg_temp.rk('p1') #>> '{creado,codigo}' = pg_temp.cod(2, 1)
    and (pg_temp.rk('p1') #>> '{creado,revision}')::integer = pg_temp.erev('H63O')),
  ('P1: revisiones encadenadas: H63O +2 (alta del paquete y movimiento), C1 y C2 +1; la respuesta lleva las finales',
    pg_temp.erev('H63O') = pg_temp.sn('p1_rev_o')::integer + 2
    and pg_temp.crev('C1') = pg_temp.sn('p1_rev_c1')::integer + 1 and pg_temp.crev('C2') = pg_temp.sn('p1_rev_c2')::integer + 1
    and pg_temp.rk('p1') -> 'embarques' = jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63O'), 'revision', pg_temp.erev('H63O')))
    and jsonb_array_length(pg_temp.rk('p1') -> 'compras') = 2),
  ('P1: la respuesta no lleva ningun "nuevo"', not jsonb_path_exists(pg_temp.rk('p1'), '$.** ? (@ == "nuevo")')),
  ('P1: l1 queda m(2) 350 (150 sin paquete y 200 en H63P1), m(3) 100 y m(4) 250 en el paquete nuevo',
    pg_temp.ents('l1') = pg_temp.mt(2) || ':350,' || pg_temp.mt(3) || ':100,' || pg_temp.mt(4) || ':250'
    and pg_temp.asigs('l1') = pg_temp.mt(2) || '@H63O/-:150,' || pg_temp.mt(2) || '@H63O/H63P1:200,' || pg_temp.mt(4) || '@H63O/' || pg_temp.cod(2, 1) || ':250'),
  ('P1: l2 queda entera en m(4), en el paquete nuevo (la asignacion se movio en el lugar)',
    pg_temp.ents('l2') = pg_temp.mt(4) || ':300'
    and pg_temp.asigs('l2') = pg_temp.mt(4) || '@H63O/' || pg_temp.cod(2, 1) || ':300'
    and (select paquete_id = pg_temp.kk('P1N') from public.compra_entrega_asignaciones where id = pg_temp.kk('a2'))),
  ('P1: evento crear del paquete (paquete_id lleno, ingreso nulo en la foto: la fecha se fija despues, M-3)',
    (select count(*) = 1 and bool_and((despues ->> 'fecha_ingreso_estimada') is null)
       from public.compra_agrupador_eventos where paquete_id = pg_temp.kk('P1N') and accion = 'crear')),
  ('P1: un evento partir_ingreso en H63O con la causa cola_conteo, el motivo y el resumen del plan',
    (select count(*) = 1 and bool_and(causa = 'cola_conteo' and motivo = 'humo 63: llega en dos tandas' and resumen = 'Ingreso partido (humo 63)'
                                       and perfil_id = pg_temp.id(3))
       from public.compra_agrupador_eventos where embarque_id = pg_temp.kk('H63O') and accion = 'partir_ingreso')),
  ('P1 (R-13): compra_eventos asignar_agrupador +1 en C1 y en C2, con el motivo',
    pg_temp.nev('C1', 'asignar_agrupador') = pg_temp.sn('p1_ev_c1')::integer + 1
    and pg_temp.nev('C2', 'asignar_agrupador') = pg_temp.sn('p1_ev_c2')::integer + 1
    and (select bool_and(motivo = 'humo 63: llega en dos tandas') from public.compra_eventos where compra_id in (pg_temp.kk('C1'), pg_temp.kk('C2')) and accion = 'asignar_agrupador')),
  ('P1 (R-23): agrupador_hitos_resumen sin reprogramaciones nuevas en H63O',
    pg_temp.reprog(array[pg_temp.kk('H63O')]) = pg_temp.sn('p1_reprog')::integer);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. P2 · Partir (a) con el MISMO mes: 50 de l1 sin paquete a un paquete con ingreso el 25 de m(2), causa correccion
-- ---------------------------------------------------------------------------------------------------------------------
insert into snap values ('p2_ents', pg_temp.ents('l1')), ('p2_rev_o', pg_temp.erev('H63O')::text);
insert into res values
  ('p2', pg_temp.r_partir(pg_temp.pp('paquete', 'H63O', pg_temp.npaq('Tanda mismo mes', pg_temp.d(2, 25)),
           jsonb_build_array(pg_temp.mv('paquete', 'a1d', 50, pg_temp.mt(2))), causa => 'correccion')));
insert into k select 'P2N', (pg_temp.rk('p2') #>> '{creado,id}')::uuid where pg_temp.good('p2');
insert into r (caso, ok) values
  ('P2 (M-1, R-19): Partir con el mismo mes NO da AG002: se aplica', pg_temp.good('p2') and pg_temp.err('p2') is null),
  ('P2: crea el paquete aamm02 (sigue al de P1) con ingreso el 25 de m(2)',
    (select codigo = pg_temp.cod(2, 2) and fecha_ingreso_estimada = pg_temp.d(2, 25) and periodo_ingreso = pg_temp.m(2)
       from public.compra_paquetes where id = pg_temp.kk('P2N'))),
  ('P2: las entregas no cambian de mes; la asignacion de 50 pasa al paquete nuevo',
    pg_temp.ents('l1') = pg_temp.sn('p2_ents')
    and pg_temp.asigs('l1') = pg_temp.mt(2) || '@H63O/-:100,' || pg_temp.mt(2) || '@H63O/' || pg_temp.cod(2, 2) || ':50,' || pg_temp.mt(2) || '@H63O/H63P1:200,'
                              || pg_temp.mt(4) || '@H63O/' || pg_temp.cod(2, 1) || ':250'),
  ('P2 (R-23): la causa correccion queda en el evento partir_ingreso aunque no cambie el mes',
    exists (select 1 from public.compra_agrupador_eventos where embarque_id = pg_temp.kk('H63O') and accion = 'partir_ingreso' and causa = 'correccion')),
  ('P2: H63O +2 de revision', pg_temp.erev('H63O') = pg_temp.sn('p2_rev_o')::integer + 2);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. P4 · Partir (b) en H63O: las 100 que quedan de l1 sin paquete y 100 de las 200 de H63P1; embarque nuevo con Ingreso CD el 5 de m(3)
-- ---------------------------------------------------------------------------------------------------------------------
insert into snap values ('p4_rev_o', pg_temp.erev('H63O')::text), ('p4_rev_c1', pg_temp.crev('C1')::text),
  ('p4_ev_c1', pg_temp.nev('C1', 'mover_entregas')::text), ('p4_reprog', pg_temp.reprog(array[pg_temp.kk('H63O')])::text);
insert into res values
  ('p4', pg_temp.r_partir(pg_temp.pp('embarque', 'H63O', pg_temp.nemb('Contenedor Norte H63 · parte 2', pg_temp.d(3, 5)),
           jsonb_build_array(pg_temp.mv('embarque', 'a1d', 100, pg_temp.mt(3)), pg_temp.mv('embarque', 'a1p', 100, pg_temp.mt(3))),
           jsonb_build_array(pg_temp.en('l1', pg_temp.mt(2), 150), pg_temp.en('l1', pg_temp.mt(3), 300), pg_temp.en('l1', pg_temp.mt(4), 250)))));
insert into k select 'E4N', (pg_temp.rk('p4') #>> '{creado,id}')::uuid where pg_temp.good('p4');
insert into r (caso, ok) values
  ('P4: se aplica (ok)', pg_temp.good('p4')),
  ('P4 (R-9, decision 530): crea el embarque aamm01 de m(3) con tipo importacion y viaje H63V1 del origen, planificado, sin hito, con sus fechas',
    (select codigo = pg_temp.cod(3, 1) and tipo = 'importacion' and viaje_id = pg_temp.kk('V1') and estado = 'planificado' and hito_confirmado is null
            and fecha_llegada_estimada = pg_temp.d(3, 5) and periodo_llegada = pg_temp.m(3) and puerto_embarque = 'Ningbo' and origen = 'China'
            and perfil_id = pg_temp.id(3)
       from public.compra_embarques where id = pg_temp.kk('E4N'))),
  ('P4 (R-21): creado y embarques de la respuesta llevan el id real y el codigo; el embarque nuevo termina en revision 1',
    pg_temp.rk('p4') #>> '{creado,tipo}' = 'embarque'
    and pg_temp.rk('p4') #>> '{creado,codigo}' = pg_temp.cod(3, 1)
    and (pg_temp.rk('p4') #>> '{creado,revision}')::integer = 1
    and pg_temp.erev('E4N') = 1
    and exists (select 1 from jsonb_array_elements(pg_temp.rk('p4') -> 'embarques') x
                 where (x ->> 'id')::uuid = pg_temp.kk('E4N') and (x ->> 'revision')::integer = 1)
    and not jsonb_path_exists(pg_temp.rk('p4'), '$.** ? (@ == "nuevo")')),
  ('P4: revisiones encadenadas: H63O +1 y C1 +1 (C2 no cambio: sus entregas no se tocaron)',
    pg_temp.erev('H63O') = pg_temp.sn('p4_rev_o')::integer + 1 and pg_temp.crev('C1') = pg_temp.sn('p4_rev_c1')::integer + 1
    and jsonb_array_length(pg_temp.rk('p4') -> 'compras') = 1),
  ('P4: l1 queda m(2) 150 (100 en H63P1 y 50 en el paquete de P2), m(3) 300 (200 en el embarque nuevo, fusionadas, y 100 sueltas) y m(4) 250',
    pg_temp.ents('l1') = pg_temp.mt(2) || ':150,' || pg_temp.mt(3) || ':300,' || pg_temp.mt(4) || ':250'
    and pg_temp.asigs('l1') = pg_temp.mt(2) || '@H63O/' || pg_temp.cod(2, 2) || ':50,' || pg_temp.mt(2) || '@H63O/H63P1:100,'
                              || pg_temp.mt(3) || '@' || pg_temp.cod(3, 1) || '/-:200,' || pg_temp.mt(4) || '@H63O/' || pg_temp.cod(2, 1) || ':250'),
  ('P4: eventos crear (embarque nuevo) y partir_ingreso en H63O y en el embarque nuevo, con la causa',
    pg_temp.nevag(pg_temp.kk('E4N'), 'crear') = 1
    and pg_temp.nevag(pg_temp.kk('E4N'), 'partir_ingreso') = 1
    and (select count(*) from public.compra_agrupador_eventos where embarque_id = pg_temp.kk('H63O') and accion = 'partir_ingreso') = 3
    and (select bool_and(causa = 'cola_conteo' and viaje_id = pg_temp.kk('V1')) from public.compra_agrupador_eventos
          where embarque_id = pg_temp.kk('E4N') and accion = 'partir_ingreso')),
  ('P4 (R-13): compra_eventos mover_entregas +1 en C1',
    pg_temp.nev('C1', 'mover_entregas') = pg_temp.sn('p4_ev_c1')::integer + 1),
  ('P4 (R-23): agrupador_hitos_resumen sin reprogramaciones nuevas en H63O ni en el embarque nuevo',
    pg_temp.reprog(array[pg_temp.kk('H63O')]) = pg_temp.sn('p4_reprog')::integer and pg_temp.reprog(array[pg_temp.kk('E4N')]) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. P12 · Recepción dirigida parcial en H63W (150 de 400 vinculadas a la asignación; pendiente 250)
-- ---------------------------------------------------------------------------------------------------------------------
-- Con 251 u (deja 149 < 150 vinculadas): la base rechaza con asignacion_con_recepciones en los dos modos, sin dejar nada.
insert into snap values ('h12', pg_temp.huella());
insert into res values
  ('p12a_251', pg_temp.r_partir(pg_temp.pp('paquete', 'H63W', pg_temp.npaq('Tanda 251', pg_temp.d(1, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a6', 251, pg_temp.mt(1)))))),
  ('p12b_251', pg_temp.r_partir(pg_temp.pp('embarque', 'H63W', pg_temp.nemb('Oeste 251', pg_temp.d(1, 10)), jsonb_build_array(pg_temp.mv('embarque', 'a7', 251, pg_temp.mt(1))))));
insert into r (caso, ok) values
  ('P12 (R-4): 251 u en (a) y en (b) -> asignacion_con_recepciones (segunda barrera de la base) y no queda nada',
    pg_temp.mot('p12a_251') = 'asignacion_con_recepciones' and pg_temp.mot('p12b_251') = 'asignacion_con_recepciones'
    and pg_temp.huella() = pg_temp.sn('h12'));
-- (a) 250 de C6 a un paquete con ingreso el 10 de m(1); (b) 250 de C7 a un embarque nuevo con Ingreso CD el 10 de m(1). En (b) el plan
-- NO trae la entrada "nuevo" en `embarques`: la función la agrega.
insert into res values
  ('p12a', pg_temp.r_partir(pg_temp.pp('paquete', 'H63W', pg_temp.npaq('Tanda Oeste', pg_temp.d(1, 10)), jsonb_build_array(pg_temp.mv('paquete', 'a6', 250, pg_temp.mt(1))))));
insert into res values
  ('p12b', pg_temp.r_partir(pg_temp.pp('embarque', 'H63W', pg_temp.nemb('Oeste parte 2', pg_temp.d(1, 10)), jsonb_build_array(pg_temp.mv('embarque', 'a7', 250, pg_temp.mt(1))),
                                       xm => jsonb_build_object('embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H63W'), 'revision', pg_temp.erev('H63W'))))),
                            1));
insert into k select 'W12N', (pg_temp.rk('p12b') #>> '{creado,id}')::uuid where pg_temp.good('p12b');
insert into r (caso, ok) values
  ('P12 (a): se aplica; 250 u pasan a m(1) en el paquete nuevo y las 150 vinculadas siguen en H63W, m(-1), con su recepcion',
    pg_temp.good('p12a')
    and pg_temp.ents('l6') = pg_temp.mt(-1) || ':150,' || pg_temp.mt(1) || ':250'
    and pg_temp.asigs('l6') = pg_temp.mt(-1) || '@H63W/-:150,' || pg_temp.mt(1) || '@H63W/' || pg_temp.cod(-1, 1) || ':250'
    and (select asignacion_id = pg_temp.kk('a6') and entrega_id = pg_temp.kk('e6') and unidades = 150
           from public.compra_linea_recepciones where linea_id = pg_temp.kk('l6'))),
  ('P12 (b): se aplica igual; 250 u pasan a m(1) en el embarque nuevo y las 150 vinculadas siguen en H63W, m(-1), con su recepcion',
    pg_temp.good('p12b')
    and pg_temp.ents('l7') = pg_temp.mt(-1) || ':150,' || pg_temp.mt(1) || ':250'
    and pg_temp.asigs('l7') = pg_temp.mt(-1) || '@H63W/-:150,' || pg_temp.mt(1) || '@' || pg_temp.cod(1, 1) || '/-:250'
    and (select asignacion_id = pg_temp.kk('a7') and entrega_id = pg_temp.kk('e7') and unidades = 150
           from public.compra_linea_recepciones where linea_id = pg_temp.kk('l7'))),
  ('P12 (b): sin la entrada "nuevo" en embarques la funcion la agrega; el embarque nuevo hereda tipo importacion y viaje nulo del origen',
    (select tipo = 'importacion' and viaje_id is null and estado = 'planificado' and revision = 1 and perfil_id = pg_temp.id(1)
       from public.compra_embarques where id = pg_temp.kk('W12N'))
    and exists (select 1 from jsonb_array_elements(pg_temp.rk('p12b') -> 'embarques') x where (x ->> 'id')::uuid = pg_temp.kk('W12N'))),
  ('P12: ninguna de las dos da asignacion_con_recepciones con 250 u', pg_temp.mot('p12a') is distinct from 'asignacion_con_recepciones'
    and pg_temp.mot('p12b') is distinct from 'asignacion_con_recepciones');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Invariantes al final (I1, I2, I3, I9) y agrupadores_desalineados() = 0
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('I3: en cada linea del humo la suma de las entregas es la de la linea',
    not exists (select 1 from public.compra_lineas l where l.compra_id in (select v from k where n in ('C1', 'C2', 'C6', 'C7'))
                  and (select coalesce(sum(e.unidades), 0) from public.compra_linea_entregas e where e.linea_id = l.id) <> l.unidades)),
  ('I1: ninguna entrega tiene asignadas mas unidades que las suyas',
    not exists (select 1 from public.compra_linea_entregas e
                 where (select coalesce(sum(a.unidades), 0) from public.compra_entrega_asignaciones a where a.entrega_id = e.id) > e.unidades)),
  ('I2: toda asignacion activa esta en el mes de su destino (coalesce(paquete.periodo_ingreso, embarque.periodo_llegada))',
    not exists (select 1 from public.compra_entrega_asignaciones a
                  join public.compra_linea_entregas e on e.id = a.entrega_id
                  join public.compra_embarques b on b.id = a.embarque_id
                  left join public.compra_paquetes pq on pq.id = a.paquete_id
                 where e.periodo <> coalesce(pq.periodo_ingreso, b.periodo_llegada))),
  ('I9: ningun paquete abierto con ingreso antes de la llegada de su embarque',
    not exists (select 1 from public.compra_paquetes pq join public.compra_embarques b on b.id = pq.embarque_id
                 where pq.estado = 'abierto' and pq.fecha_ingreso_estimada < coalesce(b.fecha_llegada_real, b.fecha_llegada_estimada))),
  ('agrupadores_desalineados() en 0 filas al final', pg_temp.desal() = 0),
  ('el embarque recibido y el cancelado no cambiaron', (select bool_and(revision = 0) from public.compra_embarques where codigo in ('H63R', 'H63X')));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
