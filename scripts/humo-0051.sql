-- Humo SQL de la migración 0051 (M8 · 08e, ajustes de `deshacer_cierre_llegada` tras la revisión independiente de diseño):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura: misma firma, `security invoker`, `search_path` vacío, `execute` solo para service_role (anon y authenticated 42501),
--     comentario que menciona 0051 y cuerpo sin `--`;
--   * I1 (a): cerrar el paquete T1 y luego el resto (pasa a recibido) -> deshacer el resto -> el embarque sale de recibido
--     (en_transito con hito; planificado sin hito; en_transito si lo estaba a mano antes de pasar a recibido);
--   * I1 (b): mismo orden -> deshacer T1 con el resto vigente -> el embarque deja de estar recibido; deshacer después el resto no
--     cambia el estado;
--   * I1 (c): regla de la 0050 intacta: un solo cierre que lo pasó a recibido -> deshacer vuelve a estado_embarque_antes (y el ajuste
--     I7: planificado con hito confirmado -> en_transito);
--   * M2 (d): embarque cancelado o paquete cancelado -> no_editable sin escribir nada.
--
-- EL RELOJ: `cerrar_llegadas` compara con `flujo_k_prima()`, que mira HOY. Como en humo-0050, el fixture es RELATIVO a k' = el mes
-- anterior al de hoy en Lima (`pg_temp.m(0)`), publicando k'-2, k'-1 y k'.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0051_cierre_llegadas_ajustes.sql`):
--   1. pg_ctlcluster 16 main start
--   2. VT_DB=vector_two_m8e bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_m8e bash scripts/correr-humos.sh scripts/humo-0051.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (Proveedor Sur H51; perfiles A y P).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0051_cierre_llegadas_ajustes.sql
\i supabase/migrations/0051_cierre_llegadas_ajustes.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8051-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(n text) returns uuid language sql as $f$ select v from k where k.n = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 51 ' || n) $f$;

create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month' + make_interval(months => o))::date $f$;
create or replace function pg_temp.mt(o integer) returns text language sql stable as $f$ select to_char(pg_temp.m(o), 'YYYY-MM') $f$;
create or replace function pg_temp.d(o integer, dia integer) returns date language sql stable as $f$ select pg_temp.m(o) + (dia - 1) $f$;

create or replace function pg_temp.crev(c text) returns integer language sql as $f$ select revision from public.compras where id = pg_temp.kk(c) $f$;
create or replace function pg_temp.cest(c text) returns text language sql as $f$ select estado from public.compras where id = pg_temp.kk(c) $f$;
create or replace function pg_temp.erev(e text) returns integer language sql as $f$ select revision from public.compra_embarques where id = pg_temp.kk(e) $f$;
create or replace function pg_temp.eest(e text) returns text language sql as $f$ select estado from public.compra_embarques where id = pg_temp.kk(e) $f$;
create or replace function pg_temp.rec_l(l text) returns integer language sql as $f$
  select coalesce(sum(unidades), 0)::integer from public.compra_linea_recepciones where linea_id = pg_temp.kk(l) $f$;
create or replace function pg_temp.ult_ag(e text) returns text language sql as $f$
  select resumen from public.compra_agrupador_eventos where embarque_id = pg_temp.kk(e) and accion = 'deshacer_cierre'
   order by created_at desc, id desc limit 1 $f$;
create or replace function pg_temp.tiene_ag(e text, txt text) returns boolean language sql as $f$
  select exists (select 1 from public.compra_agrupador_eventos where embarque_id = pg_temp.kk(e) and accion = 'deshacer_cierre' and resumen = txt) $f$;
create or replace function pg_temp.nevag(e text, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_agrupador_eventos where embarque_id = pg_temp.kk(e) and accion = acc $f$;
create or replace function pg_temp.huella() returns text language sql as $f$
  select md5(concat_ws('|',
    (select string_agg(id::text || coalesce(revertido_at::text, '-'), ',' order by id) from public.compra_cierres_llegada),
    (select coalesce(string_agg(id::text || unidades || coalesce(cierre_id::text, ''), ',' order by id), '') from public.compra_linea_recepciones),
    (select count(*) from public.compra_eventos),
    (select count(*) from public.compra_agrupador_eventos),
    (select string_agg(id::text || revision || estado, ',' order by id) from public.compras),
    (select string_agg(id::text || revision || estado, ',' order by id) from public.compra_embarques),
    (select string_agg(id::text || estado || coalesce(fecha_ingreso_estimada::text, '-'), ',' order by id) from public.compra_paquetes))) $f$;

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

create or replace function pg_temp.r_cerrar(p jsonb, a jsonb default null) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cerrar_llegadas(p, coalesce(a, pg_temp.act(2)));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_deshacer(c uuid, motivo text, a jsonb default null) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.deshacer_cierre_llegada(c, motivo, coalesce(a, pg_temp.act(2)));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;

-- Constructores del plan de cierre, como lo arma `planCerrar` (TS). Las revisiones se leen al armar el plan.
create or replace function pg_temp.g_emb(e text, u integer, despues text default null) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'embarque', 'embarque_id', pg_temp.kk(e), 'revision_embarque', pg_temp.erev(e), 'unidades', u)
         || case when despues is null then '{}'::jsonb else jsonb_build_object('estado_embarque_despues', despues) end $f$;
create or replace function pg_temp.g_paq(p text, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'paquete', 'paquete_id', pg_temp.kk(p), 'unidades', u,
                            'revision_embarque', (select e.revision from public.compra_paquetes q join public.compra_embarques e on e.id = q.embarque_id
                                                  where q.id = pg_temp.kk(p))) $f$;
create or replace function pg_temp.cc(c text, recs jsonb default '[]'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('id', pg_temp.kk(c), 'revision', pg_temp.crev(c), 'recepciones', recs) $f$;
create or replace function pg_temp.rec(l text, e text, a text, u integer, g integer default 0) returns jsonb language sql as $f$
  select jsonb_build_object('linea_id', pg_temp.kk(l), 'entrega_id', pg_temp.kk(e), 'asignacion_id', pg_temp.kk(a), 'unidades', u, 'grupo', g) $f$;
create or replace function pg_temp.plan(grupos jsonb, compras jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('k_prima', pg_temp.mt(0), 'grupos', grupos, 'compras', compras) $f$;
create or replace function pg_temp.cierre1(n text) returns uuid language sql as $f$
  select (pg_temp.rk(n) -> 'cierres' -> 0 ->> 'id')::uuid $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (relativo a k' = m(0))
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values (pg_temp.id(1), 'h51a@example.invalid'), (pg_temp.id(2), 'h51p@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h51a@example.invalid', 'Humo 51 A', 'admin', true),
  (pg_temp.id(2), 'h51p@example.invalid', 'Humo 51 P', 'planner', true);
insert into public.generos (codigo, nombre) values ('H51H', 'HOMBRE H51');
insert into public.mundos (codigo, nombre) values ('H51U', 'URBANO H51');
insert into public.lineas (codigo, nombre, temporada) values ('H51D', 'DENIM H51', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H51H' and m.codigo = 'H51U' and l.codigo = 'H51D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H51AG', 'AGRUPACION H51');
insert into public.marcas (codigo, nombre, agrupacion_marca_id)
  select 'H51ALFA', 'H51ALFA', a.id from public.agrupaciones_marca a where a.codigo = 'H51AG';
insert into public.proveedores (nombre, es_intercompany, activo) values ('PROVEEDOR SUR H51', false, true);
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H51D')
  union all select 'alfa', id from public.marcas where codigo = 'H51ALFA'
  union all select 'sur', id from public.proveedores where nombre = 'PROVEEDOR SUR H51';

-- (Desde la 0054 solo la carga inicial nace confirmada: la compra del caso lleva origen carga_inicial.)
-- Un caso = embarque H51<s> (Ingreso CD el 20 de k', vencido) con el paquete H51<s>P sin ingreso propio, y la compra C<s> confirmada
-- con una línea L<s> de 300 en k': entrega e<s> de 300 = 200 directas en el embarque (a<s>d) + 100 en el paquete (a<s>p).
-- `hito` no nulo = hito confirmado (zarpe), con su fecha de salida.
create or replace function pg_temp.mk_caso(s text, estado text, hito text default null) returns void language plpgsql as $f$
declare v_e uuid; v_p uuid; v_c uuid; v_l uuid; v_en uuid; v_ad uuid; v_ap uuid;
begin
  insert into public.compra_embarques (codigo, nombre, fecha_salida_estimada, fecha_llegada_estimada, estado, hito_confirmado)
  values ('H51' || s, 'Embarque H51' || s, case when hito is not null then pg_temp.d(0, 2) end, pg_temp.d(0, 20), estado, hito)
  returning id into v_e;
  insert into public.compra_paquetes (embarque_id, codigo, nombre) values (v_e, 'H51' || s || 'P', 'Paquete H51' || s || 'P') returning id into v_p;
  insert into public.compras (proveedor_id, fecha_compra, estado, origen) values (pg_temp.kk('sur'), pg_temp.d(-3, 5), 'confirmada', 'carga_inicial') returning id into v_c;
  insert into public.compra_lineas (compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo)
  values (v_c, 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 300, pg_temp.m(0)) returning id into v_l;
  insert into public.compra_linea_entregas (linea_id, periodo, unidades) values (v_l, pg_temp.m(0), 300) returning id into v_en;
  insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, paquete_id, unidades) values (v_en, v_e, null, 200) returning id into v_ad;
  insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, paquete_id, unidades) values (v_en, v_e, v_p, 100) returning id into v_ap;
  insert into k values ('E' || s, v_e), ('P' || s, v_p), ('C' || s, v_c), ('L' || s, v_l), ('e' || s, v_en), ('ad' || s, v_ad), ('ap' || s, v_ap);
end $f$;

-- Cerrar el paquete solo (100) -> el embarque no cambia de estado; cerrar el resto del embarque (200) -> pasa a recibido;
-- cerrar todo el embarque de una vez (300) -> pasa a recibido.
create or replace function pg_temp.cerrar_t1(s text) returns jsonb language sql as $f$
  select pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_paq('P' || s, 100)),
                                       jsonb_build_array(pg_temp.cc('C' || s, jsonb_build_array(pg_temp.rec('L' || s, 'e' || s, 'ap' || s, 100)))))) $f$;
create or replace function pg_temp.cerrar_resto(s text) returns jsonb language sql as $f$
  select pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('E' || s, 200, 'recibido')),
                                       jsonb_build_array(pg_temp.cc('C' || s, jsonb_build_array(pg_temp.rec('L' || s, 'e' || s, 'ad' || s, 200)))))) $f$;
create or replace function pg_temp.cerrar_todo(s text) returns jsonb language sql as $f$
  select pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('E' || s, 300, 'recibido')),
                                       jsonb_build_array(pg_temp.cc('C' || s, jsonb_build_array(pg_temp.rec('L' || s, 'e' || s, 'ad' || s, 200),
                                                                                                pg_temp.rec('L' || s, 'e' || s, 'ap' || s, 100)))))) $f$;

select pg_temp.mk_caso('A1', 'en_transito', 'zarpe');
select pg_temp.mk_caso('A2', 'planificado');
select pg_temp.mk_caso('A3', 'en_transito');
select pg_temp.mk_caso('B1', 'en_transito', 'zarpe');
select pg_temp.mk_caso('B2', 'planificado');
select pg_temp.mk_caso('C1', 'planificado');
select pg_temp.mk_caso('C2', 'en_transito');
select pg_temp.mk_caso('C3', 'planificado');
select pg_temp.mk_caso('D1', 'en_transito');
select pg_temp.mk_caso('D2', 'en_transito');

insert into public.cargas_venta_stock (periodo, estado, publicada_at)
  select pg_temp.m(o), 'publicada', now() from generate_series(-2, 0) o
  where not exists (select 1 from public.cargas_venta_stock c where c.periodo = pg_temp.m(o) and c.estado = 'publicada');

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('registro: 0051_cierre_llegadas_ajustes queda una sola vez tras aplicar dos veces',
    (select count(*) from public.migraciones_aplicadas where nombre = '0051_cierre_llegadas_ajustes') = 1),
  ('deshacer_cierre_llegada(uuid, text, jsonb): misma firma, security invoker, search_path vacio, comentario 0051 y 08e, cuerpo sin dos guiones',
    (select not p.prosecdef and p.proconfig = array['search_path=""'] and p.prosrc not like '%--%'
            and obj_description(p.oid, 'pg_proc') like 'M8 08e (0050, ajustada en 0051)%'
       from pg_proc p where p.oid = 'public.deshacer_cierre_llegada(uuid, text, jsonb)'::regprocedure)
    and (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'deshacer_cierre_llegada') = 1),
  ('execute solo para service_role; anon y authenticated reciben 42501',
    has_function_privilege('service_role', 'public.deshacer_cierre_llegada(uuid, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.deshacer_cierre_llegada(uuid, text, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.deshacer_cierre_llegada(uuid, text, jsonb)', 'execute')
    and not has_function_privilege('public', 'public.deshacer_cierre_llegada(uuid, text, jsonb)', 'execute')
    and pg_temp.estado($q$select public.deshacer_cierre_llegada(gen_random_uuid(), 'x', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.deshacer_cierre_llegada(gen_random_uuid(), 'x', '{}')$q$, 'authenticated') = '42501'),
  ('id desconocido -> no_encontrado (con service_role)',
    pg_temp.r_deshacer(gen_random_uuid(), 'motivo') ->> 'motivo' = 'no_encontrado');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. (a) cerrar T1 + cerrar el resto (pasa a recibido) -> deshacer el resto
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('a1_t1', pg_temp.cerrar_t1('A1'));
insert into r (caso, ok) values
  ('(a) A1: cerrar el paquete solo ok; el embarque sigue en_transito', pg_temp.good('a1_t1') and pg_temp.eest('EA1') = 'en_transito');
insert into res values ('a1_b', pg_temp.cerrar_resto('A1'));
insert into r (caso, ok) values
  ('(a) A1: cerrar el resto ok; el embarque pasa a recibido y la compra a recibida',
    pg_temp.good('a1_b') and pg_temp.eest('EA1') = 'recibido' and pg_temp.cest('CA1') = 'recibida' and pg_temp.rec_l('LA1') = 300);
create temp table rva1 as select pg_temp.erev('EA1') e, pg_temp.crev('CA1') c;
insert into res values ('a1_d', pg_temp.r_deshacer(pg_temp.cierre1('a1_b'), 'El resto no habia llegado'));
insert into r (caso, ok) values
  ('(a) A1 (hito zarpe): deshacer el resto con T1 vigente -> el embarque vuelve a en_transito (antes 0050: quedaba recibido)',
    pg_temp.good('a1_d') and pg_temp.eest('EA1') = 'en_transito' and pg_temp.rk('a1_d') -> 'embarque' ->> 'estado' = 'en_transito'
    and pg_temp.erev('EA1') = (select e from rva1) + 1),
  ('(a) A1: la compra vuelve a confirmada con 100 recibidas (las de T1) y revision + 1; el cierre T1 sigue vigente',
    pg_temp.cest('CA1') = 'confirmada' and pg_temp.rec_l('LA1') = 100 and pg_temp.crev('CA1') = (select c from rva1) + 1
    and (select revertido_at is null from public.compra_cierres_llegada where id = pg_temp.cierre1('a1_t1'))
    and (select revertido_at is not null from public.compra_cierres_llegada where id = pg_temp.cierre1('a1_b'))),
  ('(a) A1: el evento del embarque dice «; vuelve a en_transito»',
    pg_temp.ult_ag('EA1') like 'Cierre deshecho: 200 u de Embarque H51A1%; vuelve a en_transito');

insert into res values ('a2_t1', pg_temp.cerrar_t1('A2'));
insert into res values ('a2_b', pg_temp.cerrar_resto('A2'));
insert into res values ('a2_d', pg_temp.r_deshacer(pg_temp.cierre1('a2_b'), 'No llego'));
insert into r (caso, ok) values
  ('(a) A2 (planificado sin hito): cerrar T1, cerrar el resto (recibido), deshacer el resto -> planificado, «; vuelve a planificado»',
    pg_temp.good('a2_t1') and pg_temp.good('a2_b') and pg_temp.good('a2_d')
    and pg_temp.eest('EA2') = 'planificado' and pg_temp.ult_ag('EA2') like '%; vuelve a planificado');

insert into res values ('a3_t1', pg_temp.cerrar_t1('A3'));
insert into res values ('a3_b', pg_temp.cerrar_resto('A3'));
insert into res values ('a3_d', pg_temp.r_deshacer(pg_temp.cierre1('a3_b'), 'No llego'));
insert into r (caso, ok) values
  ('(a) A3 (en_transito puesto a mano, sin hito): deshacer el resto -> en_transito (estado de antes de pasar a recibido)',
    pg_temp.good('a3_t1') and pg_temp.good('a3_b') and pg_temp.good('a3_d')
    and pg_temp.eest('EA3') = 'en_transito' and pg_temp.ult_ag('EA3') like '%; vuelve a en_transito');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. (b) cerrar T1 + cerrar el resto -> deshacer T1 con el resto vigente
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('b1_t1', pg_temp.cerrar_t1('B1'));
insert into res values ('b1_b', pg_temp.cerrar_resto('B1'));
insert into res values ('b1_d', pg_temp.r_deshacer(pg_temp.cierre1('b1_t1'), 'T1 no habia llegado'));
insert into r (caso, ok) values
  ('(b) B1 (hito zarpe): deshacer T1 con el resto vigente -> el embarque deja de estar recibido (en_transito), «; vuelve a en_transito»',
    pg_temp.good('b1_t1') and pg_temp.good('b1_b') and pg_temp.good('b1_d')
    and pg_temp.eest('EB1') = 'en_transito' and pg_temp.rk('b1_d') -> 'embarque' ->> 'estado' = 'en_transito'
    and pg_temp.ult_ag('EB1') like 'Cierre deshecho: 100 u de Paquete H51B1P de H51B1; vuelve a en_transito'),
  ('(b) B1: la compra vuelve a confirmada con 200 recibidas (las del resto)', pg_temp.cest('CB1') = 'confirmada' and pg_temp.rec_l('LB1') = 200);
insert into res values ('b1_d2', pg_temp.r_deshacer(pg_temp.cierre1('b1_b'), 'Tampoco el resto'));
insert into r (caso, ok) values
  ('(b) B1: deshacer despues el resto -> ok, el embarque sigue en_transito y su evento no dice «vuelve a»',
    pg_temp.good('b1_d2') and pg_temp.eest('EB1') = 'en_transito' and pg_temp.rec_l('LB1') = 0
    and pg_temp.tiene_ag('EB1', 'Cierre deshecho: 200 u de Embarque H51B1')
    and pg_temp.tiene_ag('EB1', 'Cierre deshecho: 100 u de Paquete H51B1P de H51B1; vuelve a en_transito')
    and pg_temp.nevag('EB1', 'deshacer_cierre') = 2);

insert into res values ('b2_t1', pg_temp.cerrar_t1('B2'));
insert into res values ('b2_b', pg_temp.cerrar_resto('B2'));
insert into res values ('b2_d', pg_temp.r_deshacer(pg_temp.cierre1('b2_t1'), 'T1 no habia llegado'));
insert into r (caso, ok) values
  ('(b) B2 (planificado sin hito): deshacer T1 con el resto vigente -> planificado, «; vuelve a planificado»',
    pg_temp.good('b2_t1') and pg_temp.good('b2_b') and pg_temp.good('b2_d')
    and pg_temp.eest('EB2') = 'planificado' and pg_temp.ult_ag('EB2') like '%; vuelve a planificado');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. (c) regla de la 0050 intacta: un solo cierre que lo pasó a recibido
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('c1_c', pg_temp.cerrar_todo('C1'));
insert into res values ('c1_d', pg_temp.r_deshacer(pg_temp.cierre1('c1_c'), 'No llego nada'));
insert into r (caso, ok) values
  ('(c) C1: un solo cierre de 300 lo paso de planificado a recibido; deshacer -> planificado (estado_embarque_antes), compra confirmada sin recepciones',
    pg_temp.good('c1_c') and (select estado_embarque_antes = 'planificado' and estado_embarque_despues = 'recibido'
                                from public.compra_cierres_llegada where id = pg_temp.cierre1('c1_c'))
    and pg_temp.good('c1_d') and pg_temp.eest('EC1') = 'planificado' and pg_temp.cest('CC1') = 'confirmada' and pg_temp.rec_l('LC1') = 0
    and pg_temp.ult_ag('EC1') like 'Cierre deshecho: 300 u de Embarque H51C1; vuelve a planificado');

insert into res values ('c2_c', pg_temp.cerrar_todo('C2'));
insert into res values ('c2_d', pg_temp.r_deshacer(pg_temp.cierre1('c2_c'), 'No llego nada'));
insert into r (caso, ok) values
  ('(c) C2: de en_transito a recibido con un solo cierre; deshacer -> en_transito',
    pg_temp.good('c2_c') and pg_temp.good('c2_d') and pg_temp.eest('EC2') = 'en_transito' and pg_temp.ult_ag('EC2') like '%; vuelve a en_transito');

-- I7: planificado al cerrar y hoy con un hito confirmado (se simula escribiendo el hito directo: datos sintéticos) -> en_transito.
insert into res values ('c3_c', pg_temp.cerrar_todo('C3'));
update public.compra_embarques set hito_confirmado = 'zarpe', fecha_salida_estimada = pg_temp.d(0, 2) where id = pg_temp.kk('EC3');
insert into res values ('c3_d', pg_temp.r_deshacer(pg_temp.cierre1('c3_c'), 'No llego nada'));
insert into r (caso, ok) values
  ('(c) C3: era planificado y hoy tiene hito confirmado -> deshacer lo deja en_transito (ajuste I7 de la 0050)',
    pg_temp.good('c3_c') and pg_temp.good('c3_d') and pg_temp.eest('EC3') = 'en_transito');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. (d) agrupador cancelado -> no_editable sin escribir (estado cancelado escrito directo: datos sintéticos)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('d1_c', pg_temp.cerrar_todo('D1'));
update public.compra_embarques set estado = 'cancelado' where id = pg_temp.kk('ED1');
create temp table hd1 as select pg_temp.huella() h;
insert into res values ('d1_d', pg_temp.r_deshacer(pg_temp.cierre1('d1_c'), 'quiero deshacer'));
insert into r (caso, ok) values
  ('(d) D1: embarque del cierre cancelado -> no_editable, sin escribir (huella igual, cierre sin revertir)',
    pg_temp.good('d1_c') and pg_temp.mot('d1_d') = 'no_editable' and pg_temp.huella() = (select h from hd1)
    and (select revertido_at is null from public.compra_cierres_llegada where id = pg_temp.cierre1('d1_c')));

insert into res values ('d2_t1', pg_temp.cerrar_t1('D2'));
update public.compra_paquetes set estado = 'cancelado' where id = pg_temp.kk('PD2');
create temp table hd2 as select pg_temp.huella() h;
insert into res values ('d2_d', pg_temp.r_deshacer(pg_temp.cierre1('d2_t1'), 'quiero deshacer'));
insert into r (caso, ok) values
  ('(d) D2: paquete del cierre cancelado -> no_editable, sin escribir (huella igual, cierre sin revertir)',
    pg_temp.good('d2_t1') and pg_temp.eest('ED2') = 'en_transito' and pg_temp.mot('d2_d') = 'no_editable'
    and pg_temp.huella() = (select h from hd2)
    and (select revertido_at is null from public.compra_cierres_llegada where id = pg_temp.cierre1('d2_t1')));

-- ya_revertido sigue mandando sobre no_editable (orden de los motivos).
insert into r (caso, ok) values
  ('orden: un cierre ya deshecho responde ya_revertido',
    pg_temp.r_deshacer(pg_temp.cierre1('a1_b'), 'otra vez') ->> 'motivo' = 'ya_revertido');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
