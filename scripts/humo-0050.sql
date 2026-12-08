-- Humo SQL de la migración 0050 (M8 · 08e, cerrar o reprogramar llegadas vencidas sin mover stock; versión propuesta 0.24.0 · M8 e):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura: tabla `compra_cierres_llegada` con RLS sin políticas, privilegios exactos (service_role select/insert/update; anon y
--     authenticated nada), columnas nuevas y su `check`; las 4 funciones nuevas y las 5 reemplazadas: `security invoker`, `search_path`
--     vacío, `execute` solo para service_role, comentario y cuerpos sin `--`; anon y authenticated reciben 42501;
--   * `flujo_k_prima` = la regla de `hastaPorDefecto` (R-17, I-E8);
--   * `cerrar_llegadas`: cada motivo de rechazo sin escribir nada (demasiados_grupos, no_encontrado, agrupador_cambio, compra_cambio,
--     periodo_cambio, embarque_no_editable, no_pertenece, no_confirmada, no_vencida, recepcion_antes_de_compra, sin_vencido,
--     fechas_incoherentes, excede_pendiente, conflicto_reintentar) y los AG002 de plan mal armado; ATOMICIDAD (un bloque que falla antes y
--     DESPUÉS de escribir no deja nada); R-3, R-4, R-5, R-6, R-7, R-9, R-10, R-20; R-8 (reprogramar el resto de un embarque tras cerrar un
--     paquete, con `aplicar_movimiento_agrupador`); la red de seguridad de «recibido»;
--   * `deshacer_cierre_llegada`: R-12 (y que no suelta el ingreso fijado), R-13 (saldo_cerrado), motivo_requerido, no_encontrado,
--     ya_revertido, I-E6;
--   * `quitar_recepcion`: R-14 (recepcion_de_cierre); `registrar_recepciones`: claves dirigidas (no_pertenece), I-E4 e I-E5
--     (excede_pendiente), «Confirmar ingreso» de siempre sin cambios; `compra_foto` con las claves nuevas;
--   * `reprogramar_compra_suelta`: R-15 y cada motivo; R-19 (asignar o reprogramar una parte suelta cerrada: excede_entrega;
--     guardar_linea: entrega_con_cierre; cambiar fechas de un embarque recibido: embarque_no_editable);
--   * I-E2 (md5 de las tablas de stock y de las fechas de los embarques igual antes y después de cerrar), I-E7 (trigger de casi
--     inmutabilidad, eventos por compra y por agrupador) e I-E9 (`agrupadores_desalineados()` en 0 filas al final).
--   * defensa en SQL de «Confirmar ingreso» (decisión 253): una recepción sin `cierre_id` en un mes <= k' -> `mes_cerrado_usar_cierre`;
--     con `cierre_id` pasa; en el mes abierto pasa (sección 9b);
--   * R-11: el cierre sigue valiendo cuando k' avanza; si k' retrocede (se retira la carga), su recepción suma en su mes (sección 14);
--   * R-24: validar un embarque (08f) y cerrarlo deja la validación desactualizada (sección 15).
--
-- EL RELOJ: `cerrar_llegadas` compara con `flujo_k_prima()`, que mira HOY. Por eso el fixture se arma RELATIVO a k' = el mes anterior al
-- de hoy en Lima (`pg_temp.m(0)`), publicando k'-2, k'-1 y k'. Con hoy = 04-dic-2026: k' = nov-2026, y el fixture es el ejemplo de la
-- ficha §2 (embarque 261101 con T1 y T2 = H50E1, 261102 = H50E2, compra C-000052 · OC 4512 = C52).
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0050_cierre_llegadas.sql`):
--   1. pg_ctlcluster 16 main start
--   2. VT_DB=vector_two_m8e bash scripts/validar-migraciones-local.sh
--   3. VT_DB=vector_two_m8e bash scripts/correr-humos.sh scripts/humo-0050.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (Proveedor Norte, Taller Lima Centro; perfiles A, P, C1).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0050_cierre_llegadas.sql
\i supabase/migrations/0050_cierre_llegadas.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(n text) returns uuid language sql as $f$ select v from k where k.n = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.err(n text) returns text language sql as $f$ select v ->> 'error' from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 50 ' || n) $f$;

-- Meses relativos a k' (m(0) = k'), su texto aaaa-mm y un día de un mes.
create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month' + make_interval(months => o))::date $f$;
create or replace function pg_temp.mt(o integer) returns text language sql stable as $f$ select to_char(pg_temp.m(o), 'YYYY-MM') $f$;
create or replace function pg_temp.d(o integer, dia integer) returns date language sql stable as $f$ select pg_temp.m(o) + (dia - 1) $f$;

create or replace function pg_temp.crev(c text) returns integer language sql as $f$ select revision from public.compras where id = pg_temp.kk(c) $f$;
create or replace function pg_temp.cest(c text) returns text language sql as $f$ select estado from public.compras where id = pg_temp.kk(c) $f$;
create or replace function pg_temp.erev(e text) returns integer language sql as $f$ select revision from public.compra_embarques where id = pg_temp.kk(e) $f$;
create or replace function pg_temp.eest(e text) returns text language sql as $f$ select estado from public.compra_embarques where id = pg_temp.kk(e) $f$;
create or replace function pg_temp.ents(l text) returns text language sql as $f$
  select coalesce(string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo), '') from public.compra_linea_entregas where linea_id = pg_temp.kk(l) $f$;
create or replace function pg_temp.nev(c text, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_eventos where compra_id = pg_temp.kk(c) and accion = acc $f$;
create or replace function pg_temp.nevag(e text, acc text) returns integer language sql as $f$
  select count(*)::integer from public.compra_agrupador_eventos where embarque_id = pg_temp.kk(e) and accion = acc $f$;
create or replace function pg_temp.huella() returns text language sql as $f$
  select md5(concat_ws('|',
    (select count(*) from public.compra_cierres_llegada),
    (select coalesce(string_agg(id::text || unidades || coalesce(cierre_id::text, ''), ',' order by id), '') from public.compra_linea_recepciones),
    (select count(*) from public.compra_eventos),
    (select count(*) from public.compra_agrupador_eventos),
    (select string_agg(id::text || revision || estado, ',' order by id) from public.compras),
    (select string_agg(id::text || revision || estado, ',' order by id) from public.compra_embarques),
    (select string_agg(id::text || linea_id || periodo || unidades, ',' order by id) from public.compra_linea_entregas),
    (select string_agg(id::text || coalesce(fecha_ingreso_estimada::text, '-'), ',' order by id) from public.compra_paquetes))) $f$;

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
create or replace function pg_temp.r_repro(p jsonb, a jsonb default null) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.reprogramar_compra_suelta(p, coalesce(a, pg_temp.act(2)));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_reg(c text, recs jsonb) returns jsonb language plpgsql as $f$
declare v jsonb; cid uuid := pg_temp.kk(c); rev integer := pg_temp.crev(c);
begin
  set local role service_role;
  v := public.registrar_recepciones(cid, rev, recs, pg_temp.act(2), null);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_quitar(c text, rec uuid) returns jsonb language plpgsql as $f$
declare v jsonb; cid uuid := pg_temp.kk(c); rev integer := pg_temp.crev(c);
begin
  set local role service_role;
  v := public.quitar_recepcion(cid, rec, rev, pg_temp.act(2));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_gl(c text, l jsonb, motivo text) returns jsonb language plpgsql as $f$
declare v jsonb; cid uuid := pg_temp.kk(c); rev integer := pg_temp.crev(c);
begin
  set local role service_role;
  v := public.guardar_linea(cid, rev, l, motivo, pg_temp.act(2));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_mov(p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.aplicar_movimiento_agrupador(p, pg_temp.act(2));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_cancel(c text, motivo text) returns jsonb language plpgsql as $f$
declare v jsonb; cid uuid := pg_temp.kk(c); rev integer := pg_temp.crev(c);
begin
  set local role service_role;
  v := public.cancelar_compra(cid, rev, motivo, pg_temp.act(2));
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
create or replace function pg_temp.g_com(c text, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'compra', 'compra_id', pg_temp.kk(c), 'unidades', u) $f$;
create or replace function pg_temp.cc(c text, recs jsonb default '[]'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('id', pg_temp.kk(c), 'revision', pg_temp.crev(c), 'recepciones', recs) $f$;
create or replace function pg_temp.rec(l text, e text, a text, u integer, g integer default 0) returns jsonb language sql as $f$
  select jsonb_build_object('linea_id', pg_temp.kk(l), 'entrega_id', pg_temp.kk(e), 'asignacion_id', pg_temp.kk(a), 'unidades', u, 'grupo', g) $f$;
create or replace function pg_temp.plan(grupos jsonb, compras jsonb, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('k_prima', pg_temp.mt(0), 'grupos', grupos, 'compras', compras) || extra $f$;
create or replace function pg_temp.cierre_de(n text, objeto text) returns uuid language sql as $f$
  select (c ->> 'id')::uuid from jsonb_array_elements(pg_temp.rk(n) -> 'cierres') c where (c ->> 'objeto_id')::uuid = pg_temp.kk(objeto) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (relativo a k' = m(0); con hoy = 04-dic-2026, m(0) = nov-2026)
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  (pg_temp.id(1), 'h50a@example.invalid'), (pg_temp.id(2), 'h50p@example.invalid'), (pg_temp.id(3), 'h50c1@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h50a@example.invalid', 'Humo 50 A', 'admin', true),
  (pg_temp.id(2), 'h50p@example.invalid', 'Humo 50 P', 'planner', true),
  (pg_temp.id(3), 'h50c1@example.invalid', 'Humo 50 C1', 'comprador', true);
insert into public.generos (codigo, nombre) values ('H50H', 'HOMBRE H50');
insert into public.mundos (codigo, nombre) values ('H50U', 'URBANO H50');
insert into public.lineas (codigo, nombre, temporada) values ('H50D', 'DENIM H50', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H50H' and m.codigo = 'H50U' and l.codigo = 'H50D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H50AG', 'AGRUPACION H50');
insert into public.marcas (codigo, nombre, agrupacion_marca_id)
  select v.c, v.c, a.id from public.agrupaciones_marca a, (values ('H50ALFA'), ('H50BETA')) v(c) where a.codigo = 'H50AG';
insert into public.proveedores (nombre, es_intercompany, activo) values ('PROVEEDOR NORTE H50', false, true), ('TALLER LIMA CENTRO H50', true, true);
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H50D')
  union all select 'alfa', id from public.marcas where codigo = 'H50ALFA'
  union all select 'beta', id from public.marcas where codigo = 'H50BETA'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H50'
  union all select 'taller', id from public.proveedores where nombre = 'TALLER LIMA CENTRO H50';

create or replace function pg_temp.mk_emb(n text, cd date, estado text default 'planificado', ingreso date default null) returns void language sql as $f$
  insert into public.compra_embarques (codigo, nombre, fecha_llegada_estimada, fecha_ingreso_estimada, estado)
  values (n, 'Embarque ' || n, cd, ingreso, estado);
  insert into k select n, id from public.compra_embarques where codigo = n $f$;
create or replace function pg_temp.mk_paq(n text, e text, ingreso date default null) returns void language sql as $f$
  insert into public.compra_paquetes (embarque_id, codigo, nombre, fecha_ingreso_estimada) values (pg_temp.kk(e), n, 'Paquete ' || n, ingreso);
  insert into k select n, id from public.compra_paquetes where codigo = n $f$;
-- (Desde la 0054 solo la carga inicial nace no borrador: las compras confirmadas del fixture llevan origen carga_inicial.)
create or replace function pg_temp.mk_compra(n text, fecha date, estado text default 'confirmada', prov text default 'norte', oc text default null) returns void language sql as $f$
  with c as (insert into public.compras (proveedor_id, fecha_compra, estado, numero_oc, origen)
             values (pg_temp.kk(prov), fecha, estado, oc, case when estado = 'borrador' then 'comprador' else 'carga_inicial' end) returning id)
  insert into k (n, v) select n, c.id from c $f$;
create or replace function pg_temp.mk_linea(n text, c text, u integer, primera date, tipo text default 'especifica') returns void language sql as $f$
  with l as (
    insert into public.compra_lineas (compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo)
    values (pg_temp.kk(c), tipo, case when tipo = 'especifica' then pg_temp.kk('gml') end,
            case when tipo = 'especifica' then pg_temp.kk('alfa') else pg_temp.kk('beta') end, u, primera)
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

-- 261101 (H50E1): Ingreso CD el 20 de k', en tránsito; T1 sin ingreso propio, T2 con ingreso propio el 10 de k'+2.
select pg_temp.mk_emb('H50E1', pg_temp.d(0, 20), 'en_transito');
select pg_temp.mk_paq('H50T1', 'H50E1');
select pg_temp.mk_paq('H50T2', 'H50E1', pg_temp.d(2, 10));
-- C-000031 (C31): línea de 500: entrega k' 300 (200 directas + 100 en T1) y entrega k'+2 200 (en T2). Vencido: 300.
select pg_temp.mk_compra('C31', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L31', 'C31', 500, pg_temp.m(0));
select pg_temp.mk_ent('e31a', 'L31', pg_temp.m(0), 300);
select pg_temp.mk_ent('e31b', 'L31', pg_temp.m(2), 200);
select pg_temp.mk_asig('a31d', 'e31a', 'H50E1', null, 200);
select pg_temp.mk_asig('a31t1', 'e31a', 'H50E1', 'H50T1', 100);
select pg_temp.mk_asig('a31t2', 'e31b', 'H50E1', 'H50T2', 200);
-- 261102 (H50E2): Ingreso CD el 15 de k'-1, planificado. C-000040 (C40): 400 en k'-1, todo en E2; heredada de 150 (abajo). Un borrador
-- (CB) asignado a E2 con 50 (R-20).
select pg_temp.mk_emb('H50E2', pg_temp.d(-1, 15));
select pg_temp.mk_compra('C40', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L40', 'C40', 400, pg_temp.m(-1));
select pg_temp.mk_ent('e40', 'L40', pg_temp.m(-1), 400);
select pg_temp.mk_asig('a40', 'e40', 'H50E2', null, 400);
select pg_temp.mk_compra('CB', pg_temp.d(-3, 5), 'borrador');
select pg_temp.mk_linea('LB', 'CB', 50, pg_temp.m(-1));
select pg_temp.mk_ent('eB', 'LB', pg_temp.m(-1), 50);
select pg_temp.mk_asig('aB', 'eB', 'H50E2', null, 50);
-- C-000052 · OC 4512 (C52), Taller Lima Centro, sin embarque: línea 1 200 en k'-1 y línea 2 100 en k'. Vencido: 300.
select pg_temp.mk_compra('C52', pg_temp.d(-3, 5), 'confirmada', 'taller', '4512-H50');
select pg_temp.mk_linea('L52a', 'C52', 200, pg_temp.m(-1));
select pg_temp.mk_ent('e52a', 'L52a', pg_temp.m(-1), 200);
select pg_temp.mk_linea('L52b', 'C52', 100, pg_temp.m(0));
select pg_temp.mk_ent('e52b', 'L52b', pg_temp.m(0), 100);
-- Embarques vacíos: E3 vencido (k'-8), E4 futuro (k'+2), E12 vencido (k'-2, para conflicto_reintentar), E7 cancelado.
select pg_temp.mk_emb('H50E3', pg_temp.d(-8, 10));
select pg_temp.mk_emb('H50E4', pg_temp.d(2, 10));
select pg_temp.mk_emb('H50E12', pg_temp.d(-2, 10));
select pg_temp.mk_emb('H50E7', pg_temp.d(-2, 10), 'cancelado');
-- R-7/R-8: E10 igual que E1 (T1X sin ingreso, T2X en k'+2) con C10.
select pg_temp.mk_emb('H50E10', pg_temp.d(0, 20), 'en_transito');
select pg_temp.mk_paq('H50T1X', 'H50E10');
select pg_temp.mk_paq('H50T2X', 'H50E10', pg_temp.d(2, 10));
select pg_temp.mk_compra('C10', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L10', 'C10', 500, pg_temp.m(0));
select pg_temp.mk_ent('e10a', 'L10', pg_temp.m(0), 300);
select pg_temp.mk_ent('e10b', 'L10', pg_temp.m(2), 200);
select pg_temp.mk_asig('a10d', 'e10a', 'H50E10', null, 200);
select pg_temp.mk_asig('a10t1', 'e10a', 'H50E10', 'H50T1X', 100);
select pg_temp.mk_asig('a10t2', 'e10b', 'H50E10', 'H50T2X', 200);
-- R-13: C41 con línea A en E6 (k') y línea B en E5 (k'+2). C59 (I-E4/I-E5) con 100 de 300 en E6.
select pg_temp.mk_emb('H50E6', pg_temp.d(0, 12), 'en_transito');
select pg_temp.mk_emb('H50E5', pg_temp.d(2, 12));
select pg_temp.mk_compra('C41', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L41a', 'C41', 100, pg_temp.m(0));
select pg_temp.mk_ent('e41a', 'L41a', pg_temp.m(0), 100);
select pg_temp.mk_asig('a41a', 'e41a', 'H50E6', null, 100);
select pg_temp.mk_linea('L41b', 'C41', 100, pg_temp.m(2));
select pg_temp.mk_ent('e41b', 'L41b', pg_temp.m(2), 100);
select pg_temp.mk_asig('a41b', 'e41b', 'H50E5', null, 100);
select pg_temp.mk_compra('C59', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L59', 'C59', 300, pg_temp.m(0));
select pg_temp.mk_ent('e59', 'L59', pg_temp.m(0), 300);
select pg_temp.mk_asig('a59', 'e59', 'H50E6', null, 100);
-- recepcion_antes_de_compra: C53 comprada en k' con una entrega de k'-1 (solo posible por carga directa).
select pg_temp.mk_compra('C53', pg_temp.d(0, 5));
select pg_temp.mk_linea('L53', 'C53', 10, pg_temp.m(-1));
select pg_temp.mk_ent('e53', 'L53', pg_temp.m(-1), 10);
-- Borrador sin embarque (no_confirmada / no_editable).
select pg_temp.mk_compra('CB2', pg_temp.d(-3, 5), 'borrador');
select pg_temp.mk_linea('LB2', 'CB2', 10, pg_temp.m(-1));
select pg_temp.mk_ent('eB2', 'LB2', pg_temp.m(-1), 10);
-- fechas_incoherentes: E8 con Ingreso CD el 3 de k'+1 e ingreso al stock el 25 de k' (mes k'); T8 sin ingreso propio con C8.
select pg_temp.mk_emb('H50E8', pg_temp.d(1, 3), 'en_transito', pg_temp.d(0, 25));
select pg_temp.mk_paq('H50T8', 'H50E8');
select pg_temp.mk_compra('C8', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L8', 'C8', 50, pg_temp.m(0));
select pg_temp.mk_ent('e8', 'L8', pg_temp.m(0), 50);
select pg_temp.mk_asig('a8', 'e8', 'H50E8', 'H50T8', 50);
-- Red de seguridad: E9 vencido con C9 confirmada sin ninguna recepción.
select pg_temp.mk_emb('H50E9', pg_temp.d(-1, 8), 'en_transito');
select pg_temp.mk_compra('C9', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L9', 'C9', 30, pg_temp.m(-1));
select pg_temp.mk_ent('e9', 'L9', pg_temp.m(-1), 30);
select pg_temp.mk_asig('a9', 'e9', 'H50E9', null, 30);
-- R-15: C54 sin embarque (200 en k'-1 y 100 en k'); C55 comprada en k'+3 (llegada_antes_de_compra); C57 lote al barrer con reparto;
-- C58 con 24 entregas (max_entregas).
select pg_temp.mk_compra('C54', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L54a', 'C54', 200, pg_temp.m(-1));
select pg_temp.mk_ent('e54a', 'L54a', pg_temp.m(-1), 200);
select pg_temp.mk_linea('L54b', 'C54', 100, pg_temp.m(0));
select pg_temp.mk_ent('e54b', 'L54b', pg_temp.m(0), 100);
select pg_temp.mk_compra('C55', pg_temp.d(3, 1));
select pg_temp.mk_linea('L55', 'C55', 10, pg_temp.m(-1));
select pg_temp.mk_ent('e55', 'L55', pg_temp.m(-1), 10);
select pg_temp.mk_compra('C57', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L57', 'C57', 60, pg_temp.m(-1), 'barrer_marca');
select pg_temp.mk_ent('e57', 'L57', pg_temp.m(-1), 60);
insert into public.compra_linea_repartos (linea_id, entrega_id, marca_id, genero_mundo_linea_id, unidades)
  values (pg_temp.kk('L57'), pg_temp.kk('e57'), pg_temp.kk('beta'), pg_temp.kk('gml'), 60);
select pg_temp.mk_compra('C58', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L58', 'C58', 25, pg_temp.m(-1));
select pg_temp.mk_ent('e58', 'L58', pg_temp.m(-1), 2);
insert into public.compra_linea_entregas (linea_id, periodo, unidades) select pg_temp.kk('L58'), pg_temp.m(o), 1 from generate_series(1, 23) o;
-- R-19: C56 con 200 sueltos en k'-1 y 100 en k'+2; E11 planificado en k'-1 para intentar asignar.
select pg_temp.mk_compra('C56', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L56', 'C56', 300, pg_temp.m(-1));
select pg_temp.mk_ent('e56a', 'L56', pg_temp.m(-1), 200);
select pg_temp.mk_ent('e56b', 'L56', pg_temp.m(2), 100);
select pg_temp.mk_emb('H50E11', pg_temp.d(-1, 20));

-- Recepción heredada de 150 en k'-1 sobre C40 (por la vía de siempre: «Confirmar ingreso»). Se registra ANTES de publicar el stock:
-- con k'-1 ya publicado, `registrar_recepciones` la rechazaría con `mes_cerrado_usar_cierre` (defensa de 08e, sección 9b). Así se
-- reproduce una heredada de antes de 08e (o del importador, que la inserta directo) en un mes que después quedó cerrado.
insert into res values ('her', pg_temp.r_reg('C40', jsonb_build_array(jsonb_build_object(
  'linea_id', pg_temp.kk('L40'), 'recibida_periodo', pg_temp.m(-1), 'unidades', 150, 'fecha_recepcion', pg_temp.d(-1, 20)))));

-- Stock publicado de k'-2, k'-1 y k' (si ya hubiera uno publicado de ese mes, se usa).
insert into public.cargas_venta_stock (periodo, estado, publicada_at)
  select pg_temp.m(o), 'publicada', now() from generate_series(-2, 0) o
  where not exists (select 1 from public.cargas_venta_stock c where c.periodo = pg_temp.m(o) and c.estado = 'publicada');
-- Una carga reemplazada de k'+1 no cuenta para k'.
insert into public.cargas_venta_stock (periodo, estado) values (pg_temp.m(1), 'reemplazada');


insert into r (caso, ok) values
  ('fixture: la recepcion heredada de C40 se registra como siempre (evento recibir, origen manual, no dirigida)',
    pg_temp.good('her') and pg_temp.nev('C40', 'recibir') = 1
    and (select origen = 'manual' and entrega_id is null and asignacion_id is null and cierre_id is null
         from public.compra_linea_recepciones where linea_id = pg_temp.kk('L40'))),
  ('fixture: agrupadores_desalineados() en 0 filas al empezar', (select count(*) from public.agrupadores_desalineados()) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
create temp table funcs (n text primary key, nuevo boolean);
insert into funcs values ('cerrar_llegadas', true), ('deshacer_cierre_llegada', true), ('reprogramar_compra_suelta', true),
  ('flujo_k_prima', true), ('compra_mes_corto', true), ('tg_compra_cierre_llegada_inmutable', true),
  ('registrar_recepciones', false), ('quitar_recepcion', false), ('compra_foto', false), ('agrupador_mover_entregas', false), ('guardar_linea', false);

insert into r (caso, ok) values
  ('registro: 0050_cierre_llegadas queda una sola vez tras aplicar dos veces',
    (select count(*) from public.migraciones_aplicadas where nombre = '0050_cierre_llegadas') = 1),
  ('tabla compra_cierres_llegada: existe, RLS activo y sin politicas',
    (select relrowsecurity from pg_class where oid = 'public.compra_cierres_llegada'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public' and tablename = 'compra_cierres_llegada') = 0),
  ('tabla: service_role select, insert, update y nada mas; anon y authenticated nada',
    has_table_privilege('service_role', 'public.compra_cierres_llegada', 'select')
    and has_table_privilege('service_role', 'public.compra_cierres_llegada', 'insert')
    and has_table_privilege('service_role', 'public.compra_cierres_llegada', 'update')
    and not has_table_privilege('service_role', 'public.compra_cierres_llegada', 'delete')
    and not has_table_privilege('service_role', 'public.compra_cierres_llegada', 'truncate')
    and not has_table_privilege('service_role', 'public.compra_cierres_llegada', 'references')
    and not has_table_privilege('service_role', 'public.compra_cierres_llegada', 'trigger')
    and (select count(*) from unnest(array['anon', 'authenticated']) ro(rol)
          cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p(p)
          where has_table_privilege(ro.rol, 'public.compra_cierres_llegada', p.p)) = 0),
  ('anon y authenticated reciben 42501 al leer la tabla',
    pg_temp.estado('select 1 from public.compra_cierres_llegada', 'anon') = '42501'
    and pg_temp.estado('select 1 from public.compra_cierres_llegada', 'authenticated') = '42501'),
  ('columnas nuevas: recepciones.entrega_id y .cierre_id (con indice) y compra_eventos.causa',
    (select count(*) from information_schema.columns where table_schema = 'public'
       and ((table_name = 'compra_linea_recepciones' and column_name in ('entrega_id', 'cierre_id'))
         or (table_name = 'compra_eventos' and column_name = 'causa'))) = 3
    and to_regclass('public.compra_linea_recepciones_entrega_id_idx') is not null
    and to_regclass('public.compra_linea_recepciones_cierre_id_idx') is not null),
  ('check: una recepcion de cierre sin entrega_id choca (23514)',
    pg_temp.estado(format($q$insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion, cierre_id)
                           values (%L, %L, 1, %L, %L)$q$, pg_temp.kk('L52a'), pg_temp.m(-1), pg_temp.d(-1, 1), gen_random_uuid())) in ('23514', '23503')),
  ('las 11 funciones (6 nuevas, 5 reemplazadas) existen una vez, security invoker y search_path vacio',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs)
       and not p.prosecdef and 'search_path=""' = any (p.proconfig)) = 11
    and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs)) = 11),
  ('las 11 funciones: execute solo para service_role (ni anon, ni authenticated, ni PUBLIC)',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs)
       and has_function_privilege('service_role', p.oid, 'execute')
       and not has_function_privilege('anon', p.oid, 'execute')
       and not has_function_privilege('authenticated', p.oid, 'execute')
       and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)) = 11),
  ('las 11 funciones tienen comentario que menciona 08e y ningun cuerpo lleva comentarios con dos guiones',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs)
       and obj_description(p.oid, 'pg_proc') like '%08e%' and p.prosrc not like '%--%') = 11),
  ('las reemplazadas conservan el prefijo de su comentario (los humos viejos lo leen)',
    obj_description('public.guardar_linea(uuid, integer, jsonb, text, jsonb, text)'::regprocedure, 'pg_proc') like 'M8 08g (0049)%'
    and obj_description('public.registrar_recepciones(uuid, integer, jsonb, jsonb, text)'::regprocedure, 'pg_proc') like 'M8 0.13.0%'),
  ('firmas exactas (las que usa el backend)',
    to_regprocedure('public.cerrar_llegadas(jsonb, jsonb)') is not null
    and to_regprocedure('public.deshacer_cierre_llegada(uuid, text, jsonb)') is not null
    and to_regprocedure('public.reprogramar_compra_suelta(jsonb, jsonb)') is not null
    and to_regprocedure('public.flujo_k_prima(date)') is not null
    and to_regprocedure('public.registrar_recepciones(uuid, integer, jsonb, jsonb, text)') is not null
    and to_regprocedure('public.quitar_recepcion(uuid, uuid, integer, jsonb)') is not null
    and to_regprocedure('public.compra_foto(uuid)') is not null
    and to_regprocedure('public.agrupador_mover_entregas(jsonb, jsonb, jsonb)') is not null
    and to_regprocedure('public.guardar_linea(uuid, integer, jsonb, text, jsonb, text)') is not null),
  ('anon y authenticated reciben 42501 al llamar cada funcion nueva',
    pg_temp.estado($q$select public.cerrar_llegadas('{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.cerrar_llegadas('{}', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.deshacer_cierre_llegada(gen_random_uuid(), 'x', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.deshacer_cierre_llegada(gen_random_uuid(), 'x', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.reprogramar_compra_suelta('{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.reprogramar_compra_suelta('{}', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.flujo_k_prima()$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.flujo_k_prima()$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.compra_mes_corto(current_date)$q$, 'anon') = '42501'),
  ('anon y authenticated reciben 42501 en las reemplazadas',
    pg_temp.estado($q$select public.registrar_recepciones(gen_random_uuid(), 0, '[]', '{}', null)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.quitar_recepcion(gen_random_uuid(), gen_random_uuid(), 0, '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.compra_foto(gen_random_uuid())$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.agrupador_mover_entregas('[]')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.guardar_linea(gen_random_uuid(), 0, '{}', null, '{}')$q$, 'anon') = '42501'),
  ('compra_mes_corto: set para septiembre y el anio', public.compra_mes_corto(date '2026-09-01') = 'set-2026' and public.compra_mes_corto(date '2026-11-01') = 'nov-2026');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. flujo_k_prima (R-17, I-E8)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('R-17: hoy -> k prima = el mes anterior al de hoy (publicado); la carga reemplazada de k+1 no cuenta', public.flujo_k_prima() = pg_temp.m(0)),
  ('R-17: hoy = dia 4 del mes siguiente a k -> k', public.flujo_k_prima(pg_temp.d(1, 4)) = pg_temp.m(0)),
  ('R-17: hoy = ultimo dia de k -> k-1 (k aun no esta cerrado)', public.flujo_k_prima((pg_temp.m(1) - 1)) = pg_temp.m(-1)),
  ('R-17: sin cargas publicadas antes del mes de hoy -> nulo', public.flujo_k_prima(date '1990-01-15') is null);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. cerrar_llegadas: rechazos (ninguno escribe)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table stock0 as select
  (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.venta_stock_mensual t) as vsm,
  (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.cargas_venta_stock t) as cargas,
  (select md5(string_agg(concat_ws(',', id, fecha_salida_estimada, fecha_puerto_estimada, fecha_llegada_estimada, fecha_inicio_operativo_estimada,
                                   hora_inicio_operativo, fecha_ingreso_estimada, fecha_llegada_real, hito_confirmado), '|' order by id))
     from public.compra_embarques where codigo <> 'H50E10') as fechas;
create temp table h0 as select pg_temp.huella() as h;

-- Plan bueno de E1 (para mutarlo).
create or replace function pg_temp.p_e1(extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 300, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200), pg_temp.rec('L31', 'e31a', 'a31t1', 100)))),
                      extra) $f$;

insert into res values
  ('x_dem', pg_temp.r_cerrar(pg_temp.plan((select jsonb_agg(pg_temp.g_com('C52', 0)) from generate_series(1, 51)), '[]'))),
  ('x_noenc', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(jsonb_build_object('tipo', 'embarque', 'embarque_id', gen_random_uuid(), 'revision_embarque', 0, 'unidades', 0, 'estado_embarque_despues', 'recibido')), '[]'))),
  ('x_noenc_paq', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(jsonb_build_object('tipo', 'paquete', 'paquete_id', gen_random_uuid(), 'revision_embarque', 0, 'unidades', 0)), '[]'))),
  ('x_kp', pg_temp.r_cerrar(pg_temp.p_e1(jsonb_build_object('k_prima', pg_temp.mt(-1))))),
  ('x_agr', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 300, 'en_transito') || '{"revision_embarque": 99}'),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200), pg_temp.rec('L31', 'e31a', 'a31t1', 100))))))),
  ('x_crev', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 300, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200), pg_temp.rec('L31', 'e31a', 'a31t1', 100))) || '{"revision": 99}')))),
  ('x_falta', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E2', 250, 'recibido')),
                      jsonb_build_array(pg_temp.cc('C40', jsonb_build_array(pg_temp.rec('L40', 'e40', 'a40', 250))))))),
  ('x_cancel', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E7', 0, 'recibido')), '[]'))),
  ('x_pert_emb', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 400, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200), pg_temp.rec('L31', 'e31a', 'a31t1', 100))),
                                        pg_temp.cc('C40', jsonb_build_array(pg_temp.rec('L40', 'e40', 'a40', 100))))))),
  ('x_pert_ent', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 200)),
                      jsonb_build_array(pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52b', null, 200))))))),
  ('x_pert_com', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 200)),
                      jsonb_build_array(pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', 'a40', 200))))))),
  ('x_pert_sinasig', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 200, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', null, 200))))))),
  ('x_noconf', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('CB2', 10)),
                      jsonb_build_array(pg_temp.cc('CB2', jsonb_build_array(pg_temp.rec('LB2', 'eB2', null, 10))))))),
  ('x_novenc', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 500, 'recibido')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200), pg_temp.rec('L31', 'e31a', 'a31t1', 100),
                                                                            pg_temp.rec('L31', 'e31b', 'a31t2', 200))))))),
  ('x_antes', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C53', 10)),
                      jsonb_build_array(pg_temp.cc('C53', jsonb_build_array(pg_temp.rec('L53', 'e53', null, 10))))))),
  ('x_sinv_t2', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_paq('H50T2', 0)), jsonb_build_array(pg_temp.cc('C31'))))),
  ('x_sinv_com', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 0)), jsonb_build_array(pg_temp.cc('C52'))))),
  ('x_incoh', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_paq('H50T8', 50)),
                      jsonb_build_array(pg_temp.cc('C8', jsonb_build_array(pg_temp.rec('L8', 'e8', 'a8', 50))))))),
  ('x_exc_asig', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 301, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 201), pg_temp.rec('L31', 'e31a', 'a31t1', 100))))))),
  ('x_exc_linea', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 201)),
                      jsonb_build_array(pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', null, 201))))))),
  ('x_red', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E9', 0, 'recibido')), jsonb_build_array(pg_temp.cc('C9'))))),
  ('x_paq_otro', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_paq('H50T1X', 100), pg_temp.g_com('C52', 300)),
                      jsonb_build_array(pg_temp.cc('C10', jsonb_build_array(pg_temp.rec('L10', 'e10a', 'a10t1', 100))),
                                        pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', null, 200, 1), pg_temp.rec('L52b', 'e52b', null, 100, 1))))))),
  ('x_rep', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 0), pg_temp.g_com('C52', 0)), jsonb_build_array(pg_temp.cc('C52'))))),
  ('x_unid', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 250)),
                      jsonb_build_array(pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', null, 200), pg_temp.rec('L52b', 'e52b', null, 100))))))),
  ('x_fecha', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C52', 200)),
                      jsonb_build_array(pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', null, 200) || jsonb_build_object('recibida_periodo', pg_temp.m(0)))))))),
  ('x_kfmt', pg_temp.r_cerrar(pg_temp.p_e1('{"k_prima": "2026-13"}')));

insert into r (caso, ok) values
  ('cerrar: demasiados_grupos con 51 grupos', pg_temp.mot('x_dem') = 'demasiados_grupos'),
  ('cerrar: no_encontrado (embarque y paquete inexistentes)', pg_temp.mot('x_noenc') = 'no_encontrado' and pg_temp.mot('x_noenc_paq') = 'no_encontrado'),
  ('R-11: cerrar con un k_prima que ya no es el vigente -> periodo_cambio', pg_temp.mot('x_kp') = 'periodo_cambio'),
  ('cerrar: revision del embarque distinta -> agrupador_cambio', pg_temp.mot('x_agr') = 'agrupador_cambio'),
  ('cerrar: revision de la compra distinta -> compra_cambio', pg_temp.mot('x_crev') = 'compra_cambio'),
  ('cerrar: falta una compra activa del embarque (el borrador CB de E2) -> compra_cambio', pg_temp.mot('x_falta') = 'compra_cambio'),
  ('cerrar: embarque cancelado -> embarque_no_editable', pg_temp.mot('x_cancel') = 'embarque_no_editable'),
  ('cerrar: no_pertenece (asignacion de otro embarque, entrega de otra linea, asignacion en un grupo compra, embarque sin asignacion)',
    pg_temp.mot('x_pert_emb') = 'no_pertenece' and pg_temp.mot('x_pert_ent') = 'no_pertenece'
    and pg_temp.mot('x_pert_com') = 'no_pertenece' and pg_temp.mot('x_pert_sinasig') = 'no_pertenece'),
  ('cerrar: compra en borrador -> no_confirmada', pg_temp.mot('x_noconf') = 'no_confirmada'),
  ('I-E1: cerrar T2 (mes k+2) dentro del embarque -> no_vencida', pg_temp.mot('x_novenc') = 'no_vencida'),
  ('cerrar: entrega anterior al mes de la compra -> recepcion_antes_de_compra', pg_temp.mot('x_antes') = 'recepcion_antes_de_compra'),
  ('R-9: cerrar T2 sin nada vencido y una compra sin recepciones -> sin_vencido', pg_temp.mot('x_sinv_t2') = 'sin_vencido' and pg_temp.mot('x_sinv_com') = 'sin_vencido'),
  ('cerrar: paquete sin ingreso propio cuya fecha efectiva cae en otro mes que el del embarque -> fechas_incoherentes', pg_temp.mot('x_incoh') = 'fechas_incoherentes'),
  ('I-E4: mas que la asignacion -> excede_pendiente (despues de insertar el cierre: atomico)', pg_temp.mot('x_exc_asig') = 'excede_pendiente'),
  ('I-E3: mas que la linea -> excede_pendiente', pg_temp.mot('x_exc_linea') = 'excede_pendiente'),
  ('red de seguridad: recibido con una compra confirmada sin ninguna recepcion -> AG002 (plan mal armado, no se atrapa)', pg_temp.err('x_red') = 'AG002'),
  ('R-7: un paquete con otro grupo -> AG002', pg_temp.err('x_paq_otro') = 'AG002'),
  ('cerrar: grupos repetidos, unidades del grupo distintas de sus recepciones, recibida_periodo distinto del mes de la entrega y k_prima mal formado -> AG002',
    pg_temp.err('x_rep') = 'AG002' and pg_temp.err('x_unid') = 'AG002' and pg_temp.err('x_fecha') = 'AG002' and pg_temp.err('x_kfmt') = 'AG002'),
  ('ningun rechazo escribio nada (cierres, recepciones, eventos, revisiones, entregas, paquetes)', pg_temp.huella() = (select h from h0));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Atomicidad de un bloque
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.p_tres(c52_extra jsonb default '{}'::jsonb, rec52a integer default 200) returns jsonb language sql as $f$
  select pg_temp.plan(
    jsonb_build_array(pg_temp.g_emb('H50E1', 300, 'en_transito'), pg_temp.g_emb('H50E2', 250, 'recibido'), pg_temp.g_com('C52', rec52a + 100)),
    jsonb_build_array(
      pg_temp.cc('C31', jsonb_build_array(pg_temp.rec('L31', 'e31a', 'a31d', 200, 0), pg_temp.rec('L31', 'e31a', 'a31t1', 100, 0))),
      pg_temp.cc('C40', jsonb_build_array(pg_temp.rec('L40', 'e40', 'a40', 250, 1))),
      pg_temp.cc('CB'),
      pg_temp.cc('C52', jsonb_build_array(pg_temp.rec('L52a', 'e52a', null, rec52a, 2), pg_temp.rec('L52b', 'e52b', null, 100, 2))) || c52_extra),
    jsonb_build_object('nota', 'Llego todo en el stock'))
$f$;
insert into res values ('at_rev', pg_temp.r_cerrar(pg_temp.p_tres('{"revision": 99}')));
insert into res values ('at_exc', pg_temp.r_cerrar(pg_temp.p_tres('{}', 201)));
insert into r (caso, ok) values
  ('R-6: bloque de 3 con la compra C52 cambiada -> compra_cambio', pg_temp.mot('at_rev') = 'compra_cambio'),
  ('atomicidad: bloque de 3 que falla en registrar_recepciones de una compra (excede_pendiente) DESPUES de insertar los cierres',
    pg_temp.mot('at_exc') = 'excede_pendiente'),
  ('atomicidad: ninguno de los dos bloques dejo cierres, recepciones, eventos ni revisiones', pg_temp.huella() = (select h from h0));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. R-6 (bloque de 3) con R-3, R-4, R-5 y R-20
-- ---------------------------------------------------------------------------------------------------------------------
create temp table rev0 as select pg_temp.crev('C31') c31, pg_temp.crev('C40') c40, pg_temp.crev('CB') cb, pg_temp.crev('C52') c52,
  pg_temp.erev('H50E1') e1, pg_temp.erev('H50E2') e2;
insert into res values ('tres', pg_temp.r_cerrar(pg_temp.p_tres()));
insert into k values ('kE1', pg_temp.cierre_de('tres', 'H50E1')), ('kE2', pg_temp.cierre_de('tres', 'H50E2')), ('kC52', pg_temp.cierre_de('tres', 'C52'));

insert into r (caso, ok) values
  ('R-6: bloque de 3 ok: 3 cierres con el mismo lote_id (distinto de sus ids), unidades 300, 250 y 300',
    pg_temp.good('tres') and jsonb_array_length(pg_temp.rk('tres') -> 'cierres') = 3
    and (select count(distinct lote_id) = 1 and bool_and(lote_id = (pg_temp.rk('tres') ->> 'lote_id')::uuid) and bool_and(lote_id <> id)
         from public.compra_cierres_llegada where id in (pg_temp.kk('kE1'), pg_temp.kk('kE2'), pg_temp.kk('kC52')))
    and (select string_agg(tipo || ':' || unidades, ',' order by unidades, tipo) from public.compra_cierres_llegada
          where lote_id = (pg_temp.rk('tres') ->> 'lote_id')::uuid) = 'embarque:250,compra:300,embarque:300'),
  ('R-3: E1: 2 recepciones dirigidas (directa 200, T1 100), origen cierre, en k, fecha = ultimo dia de k, con cierre_id y nota',
    (select count(*) = 2 and sum(unidades) = 300 and bool_and(origen = 'cierre') and bool_and(recibida_periodo = pg_temp.m(0))
            and bool_and(fecha_recepcion = pg_temp.m(1) - 1) and bool_and(cierre_id = pg_temp.kk('kE1')) and bool_and(entrega_id = pg_temp.kk('e31a'))
            and bool_and(nota like 'Cerrada sin mover stock · Embarque H50E1 (stock de %') and bool_and(usuario_nombre = 'Humo 50 2')
     from public.compra_linea_recepciones where linea_id = pg_temp.kk('L31'))
    and (select string_agg(asignacion_id::text, ',' order by unidades) from public.compra_linea_recepciones where linea_id = pg_temp.kk('L31'))
        = pg_temp.kk('a31t1')::text || ',' || pg_temp.kk('a31d')::text),
  ('R-3: C31 sigue confirmada (le quedan 200 en k+2) con revision + 1; E1 sigue en_transito con revision + 1; T1 no tenia ingreso y no cambia',
    pg_temp.cest('C31') = 'confirmada' and pg_temp.crev('C31') = (select c31 from rev0) + 1
    and pg_temp.eest('H50E1') = 'en_transito' and pg_temp.erev('H50E1') = (select e1 from rev0) + 1
    and (select fecha_ingreso_estimada is null from public.compra_paquetes where id = pg_temp.kk('H50T1'))
    and pg_temp.ents('L31') = pg_temp.mt(0) || ':300,' || pg_temp.mt(2) || ':200'),
  ('R-4: E2: una dirigida de 250 a su asignacion (la heredada de 150 sigue); C40 pasa a recibida; E2 pasa a recibido',
    (select count(*) from public.compra_linea_recepciones where linea_id = pg_temp.kk('L40') and cierre_id = pg_temp.kk('kE2')
       and asignacion_id = pg_temp.kk('a40') and unidades = 250 and recibida_periodo = pg_temp.m(-1)) = 1
    and (select count(*) from public.compra_linea_recepciones where linea_id = pg_temp.kk('L40') and cierre_id is null and unidades = 150) = 1
    and pg_temp.cest('C40') = 'recibida' and pg_temp.eest('H50E2') = 'recibido'
    and (select estado_embarque_antes = 'planificado' and estado_embarque_despues = 'recibido' from public.compra_cierres_llegada where id = pg_temp.kk('kE2'))),
  ('R-20: el borrador CB asignado a E2 no se cierra (sin recepciones, misma revision, sigue borrador) y E2 pasa igual a recibido',
    (select count(*) from public.compra_linea_recepciones where linea_id = pg_temp.kk('LB')) = 0
    and pg_temp.crev('CB') = (select cb from rev0) and pg_temp.cest('CB') = 'borrador'),
  ('R-5: C52: 2 recepciones con entrega_id y sin asignacion (k-1 200, k 100), C52 pasa a recibida',
    (select count(*) = 2 and bool_and(r.asignacion_id is null) and bool_and(r.cierre_id = pg_temp.kk('kC52'))
            and string_agg(to_char(r.recibida_periodo, 'YYYY-MM') || ':' || r.unidades, ',' order by r.recibida_periodo) = pg_temp.mt(-1) || ':200,' || pg_temp.mt(0) || ':100'
     from public.compra_linea_recepciones r join public.compra_lineas l on l.id = r.linea_id where l.compra_id = pg_temp.kk('C52'))
    and pg_temp.cest('C52') = 'recibida'),
  ('cierre: compras = [{ compra_id, numero, revision_nueva, unidades }], k_prima = k, nota y autor; respuesta con compras y embarques',
    (select (compras -> 0 ->> 'compra_id')::uuid = pg_temp.kk('C31') and (compras -> 0 ->> 'revision_nueva')::integer = pg_temp.crev('C31')
            and (compras -> 0 ->> 'unidades')::integer = 300 and compras -> 0 ->> 'numero' like 'C-%'
            and k_prima = pg_temp.m(0) and nota = 'Llego todo en el stock' and perfil_id = pg_temp.id(2) and revertido_at is null
     from public.compra_cierres_llegada where id = pg_temp.kk('kE1'))
    and jsonb_array_length(pg_temp.rk('tres') -> 'compras') = 3 and jsonb_array_length(pg_temp.rk('tres') -> 'embarques') = 2
    and (select count(*) from jsonb_array_elements(pg_temp.rk('tres') -> 'embarques') e where e ->> 'estado' = 'recibido') = 1),
  ('I-E7: un evento cerrar_llegada por compra (C31, C40, C52; motivo = nota, resumen u cerradas) y uno de agrupador por embarque (E1, E2)',
    pg_temp.nev('C31', 'cerrar_llegada') = 1 and pg_temp.nev('C40', 'cerrar_llegada') = 1 and pg_temp.nev('C52', 'cerrar_llegada') = 1
    and pg_temp.nev('CB', 'cerrar_llegada') = 0
    and (select motivo = 'Llego todo en el stock' and resumen like '300 u cerradas en %'
         from public.compra_eventos where compra_id = pg_temp.kk('C52') and accion = 'cerrar_llegada')
    and (select resumen like '200 u cerradas en % y %' or resumen like '300 u cerradas en % y %'
         from public.compra_eventos where compra_id = pg_temp.kk('C52') and accion = 'cerrar_llegada')
    and pg_temp.nevag('H50E1', 'cerrar_llegada') = 1 and pg_temp.nevag('H50E2', 'cerrar_llegada') = 1
    and (select resumen like 'Embarque H50E2 cerrado sin mover stock: 250 u%pasa a recibido' and jsonb_array_length(compras) = 1
         from public.compra_agrupador_eventos where embarque_id = pg_temp.kk('H50E2') and accion = 'cerrar_llegada')),
  ('compra_foto: las recepciones traen entrega_id, asignacion_id y cierre_id',
    (select bool_and(x ? 'entrega_id' and x ? 'asignacion_id' and x ? 'cierre_id') from jsonb_array_elements(public.compra_foto(pg_temp.kk('C31')) -> 'recepciones') x)),
  ('I-E2: cerrar no cambia venta_stock_mensual, cargas_venta_stock ni ninguna fecha u hito de los embarques',
    (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.venta_stock_mensual t) = (select vsm from stock0)
    and (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.cargas_venta_stock t) = (select cargas from stock0)
    and (select md5(string_agg(concat_ws(',', id, fecha_salida_estimada, fecha_puerto_estimada, fecha_llegada_estimada, fecha_inicio_operativo_estimada,
                                         hora_inicio_operativo, fecha_ingreso_estimada, fecha_llegada_real, hito_confirmado), '|' order by id))
         from public.compra_embarques where codigo <> 'H50E10') = (select fechas from stock0)),
  ('I-E9: agrupadores_desalineados() sigue en 0 tras el bloque', (select count(*) from public.agrupadores_desalineados()) = 0);

-- R-19: cambiar fechas de E2 ya recibido -> embarque_no_editable.
insert into res values ('e2_fechas', pg_temp.r_mov(jsonb_build_object(
  'operacion', 'cambiar_fecha', 'motivo', 'se retraso', 'causa', 'naviera',
  'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H50E2'), 'revision', pg_temp.erev('H50E2'), 'fecha_ingreso_estimada', pg_temp.d(1, 5))),
  'compras', '[]'::jsonb, 'movimientos', '[]'::jsonb)));
-- R-14: quitar una recepción de cierre.
create temp table h1 as select pg_temp.huella() as h;
insert into res values ('quitar', pg_temp.r_quitar('C31', (select id from public.compra_linea_recepciones where cierre_id = pg_temp.kk('kE1') limit 1)));
-- R-9: cerrar E1 otra vez (ya cerrado, T2 no vencido) -> sin_vencido.
insert into res values ('e1_otra', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E1', 0, 'en_transito')), jsonb_build_array(pg_temp.cc('C31')))));
insert into r (caso, ok) values
  ('R-19: cambiar fechas de un embarque recibido -> embarque_no_editable', pg_temp.mot('e2_fechas') = 'embarque_no_editable'),
  ('R-14: quitar una recepcion de cierre -> recepcion_de_cierre', pg_temp.mot('quitar') = 'recepcion_de_cierre'),
  ('R-9: cerrar E1 ya cerrado -> sin_vencido', pg_temp.mot('e1_otra') = 'sin_vencido'),
  ('R-14 y R-9 no escriben nada', pg_temp.huella() = (select h from h1));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. R-10: embarques vacíos; conflicto_reintentar
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('e3', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E3', 0, 'recibido')), '[]')));
insert into res values ('e4', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E4', 0, 'recibido')), '[]')));
insert into res values ('e12_rep', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E12', 0, 'recibido')), '[]',
                                                                 jsonb_build_object('lote_id', pg_temp.rk('e3') -> 'cierres' -> 0 ->> 'id'))));
insert into r (caso, ok) values
  ('R-10: embarque vacio vencido -> cierre de 0 u, pasa a recibido; individual: lote_id = id; evento de agrupador',
    pg_temp.good('e3') and pg_temp.eest('H50E3') = 'recibido'
    and (select unidades = 0 and lote_id = id and compras = '[]'::jsonb and estado_embarque_antes = 'planificado'
         from public.compra_cierres_llegada where embarque_id = pg_temp.kk('H50E3'))
    and pg_temp.nevag('H50E3', 'cerrar_llegada') = 1),
  ('R-10: embarque vacio con ingreso en k+2 -> no_vencida', pg_temp.mot('e4') = 'no_vencida' and pg_temp.eest('H50E4') = 'planificado'),
  ('cierre individual con un lote_id ya usado como id -> conflicto_reintentar, sin escribir',
    pg_temp.mot('e12_rep') = 'conflicto_reintentar' and pg_temp.eest('H50E12') = 'planificado'
    and (select count(*) from public.compra_cierres_llegada where embarque_id = pg_temp.kk('H50E12')) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. R-7 (paquete solo y fijado) y R-8 (reprogramar el resto del embarque)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('t1x', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_paq('H50T1X', 100)),
                      jsonb_build_array(pg_temp.cc('C10', jsonb_build_array(pg_temp.rec('L10', 'e10a', 'a10t1', 100)))))));
insert into k values ('kT1X', (pg_temp.rk('t1x') -> 'cierres' -> 0 ->> 'id')::uuid);
insert into r (caso, ok) values
  ('R-7: cerrar T1X solo: 1 recepcion de 100 a su asignacion; T1X queda con ingreso propio = el Ingreso CD del embarque (paquete_ingreso_fijado)',
    pg_temp.good('t1x')
    and (select count(*) from public.compra_linea_recepciones where cierre_id = pg_temp.kk('kT1X') and asignacion_id = pg_temp.kk('a10t1') and unidades = 100) = 1
    and (select fecha_ingreso_estimada = pg_temp.d(0, 20) from public.compra_paquetes where id = pg_temp.kk('H50T1X'))
    and (select tipo = 'paquete' and paquete_id = pg_temp.kk('H50T1X') and embarque_id = pg_temp.kk('H50E10') and paquete_ingreso_fijado = pg_temp.d(0, 20)
            and estado_embarque_antes = 'en_transito' and estado_embarque_despues = 'en_transito'
         from public.compra_cierres_llegada where id = pg_temp.kk('kT1X'))),
  ('R-7: ninguna entrega se movio; E10 sigue en_transito con 200 directas vencidas; evento de agrupador con paquete_id y el ingreso fijado',
    pg_temp.ents('L10') = pg_temp.mt(0) || ':300,' || pg_temp.mt(2) || ':200' and pg_temp.eest('H50E10') = 'en_transito'
    and (select paquete_id = pg_temp.kk('H50T1X') and resumen like 'Paquete H50T1X de H50E10 cerrado sin mover stock: 100 u%ingreso propio fijado%'
         from public.compra_agrupador_eventos where embarque_id = pg_temp.kk('H50E10') and accion = 'cerrar_llegada')),
  ('I-E9 tras cerrar un paquete', (select count(*) from public.agrupadores_desalineados()) = 0);

-- R-8: reprogramar E10 al 5 de k+1 con el plan de fechas de 08b-1b (solo las directas se mueven).
insert into res values ('r8', pg_temp.r_mov(jsonb_build_object(
  'operacion', 'cambiar_fecha', 'motivo', 'no llego lo directo', 'causa', 'naviera',
  'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H50E10'), 'revision', pg_temp.erev('H50E10'), 'fecha_ingreso_estimada', pg_temp.d(1, 5))),
  'compras', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('C10'), 'revision', pg_temp.crev('C10'))),
  'movimientos', jsonb_build_array(jsonb_build_object('asignacion_id', pg_temp.kk('a10d'), 'entrega_id', pg_temp.kk('e10a'), 'linea_id', pg_temp.kk('L10'),
      'compra_id', pg_temp.kk('C10'), 'unidades', 200, 'destino', jsonb_build_object('periodo', pg_temp.mt(1), 'embarque_id', pg_temp.kk('H50E10'), 'paquete_id', null))))));
insert into r (caso, ok) values
  ('R-8: reprogramar el resto tras cerrar T1X: ok, sin embarque_con_recepciones; las 200 directas pasan a k+1; T1X (fijado) y T2X no se mueven',
    pg_temp.good('r8')
    and pg_temp.ents('L10') = pg_temp.mt(0) || ':100,' || pg_temp.mt(1) || ':200,' || pg_temp.mt(2) || ':200'
    and (select e.periodo = pg_temp.m(0) from public.compra_entrega_asignaciones a join public.compra_linea_entregas e on e.id = a.entrega_id where a.id = pg_temp.kk('a10t1'))
    and (select e.periodo = pg_temp.m(1) from public.compra_entrega_asignaciones a join public.compra_linea_entregas e on e.id = a.entrega_id where a.id = pg_temp.kk('a10d'))
    and (select fecha_ingreso_estimada = pg_temp.d(0, 20) from public.compra_paquetes where id = pg_temp.kk('H50T1X'))),
  ('R-8: agrupadores_desalineados() = 0', (select count(*) from public.agrupadores_desalineados()) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Deshacer (R-12, I-E6) y R-13
-- ---------------------------------------------------------------------------------------------------------------------
create temp table h2 as select pg_temp.huella() as h;
insert into res values
  ('d_sin', pg_temp.r_deshacer(pg_temp.kk('kE2'), '   ')),
  ('d_largo', pg_temp.r_deshacer(pg_temp.kk('kE2'), repeat('x', 301))),
  ('d_noenc', pg_temp.r_deshacer(gen_random_uuid(), 'motivo'));
insert into r (caso, ok) values
  ('deshacer: sin motivo o de mas de 300 -> motivo_requerido; id desconocido -> no_encontrado; sin escribir',
    pg_temp.mot('d_sin') = 'motivo_requerido' and pg_temp.mot('d_largo') = 'motivo_requerido' and pg_temp.mot('d_noenc') = 'no_encontrado'
    and pg_temp.huella() = (select h from h2));

create temp table rev1 as select pg_temp.crev('C40') c40, pg_temp.erev('H50E2') e2;
insert into res values ('d_e2', pg_temp.r_deshacer(pg_temp.kk('kE2'), 'No habia llegado'));
insert into res values ('d_e2_otra', pg_temp.r_deshacer(pg_temp.kk('kE2'), 'otra vez'));
insert into r (caso, ok) values
  ('R-12: deshacer E2: borra la recepcion de 250 (queda la heredada), C40 vuelve a confirmada, E2 vuelve a planificado, revisiones + 1',
    pg_temp.good('d_e2')
    and (select count(*) from public.compra_linea_recepciones where cierre_id = pg_temp.kk('kE2')) = 0
    and (select count(*) = 1 and sum(unidades) = 150 from public.compra_linea_recepciones where linea_id = pg_temp.kk('L40'))
    and pg_temp.cest('C40') = 'confirmada' and pg_temp.crev('C40') = (select c40 from rev1) + 1
    and pg_temp.eest('H50E2') = 'planificado' and pg_temp.erev('H50E2') = (select e2 from rev1) + 1
    and pg_temp.rk('d_e2') -> 'embarque' ->> 'estado' = 'planificado'),
  ('R-12 / I-E6: el cierre queda revertido (fecha, autor, motivo) y los otros dos del lote siguen vigentes',
    (select revertido_at is not null and revertido_por_id = pg_temp.id(2) and revertido_por_nombre = 'Humo 50 2' and motivo_reversion = 'No habia llegado'
     from public.compra_cierres_llegada where id = pg_temp.kk('kE2'))
    and (select count(*) from public.compra_cierres_llegada where id in (pg_temp.kk('kE1'), pg_temp.kk('kC52')) and revertido_at is null) = 2),
  ('R-12: eventos deshacer_cierre en la compra (con el motivo) y en el embarque', pg_temp.nev('C40', 'deshacer_cierre') = 1
    and (select motivo = 'No habia llegado' and resumen like 'Cierre deshecho: 250 u de Embarque H50E2%' from public.compra_eventos where compra_id = pg_temp.kk('C40') and accion = 'deshacer_cierre')
    and pg_temp.nevag('H50E2', 'deshacer_cierre') = 1),
  ('R-12: deshacer otra vez -> ya_revertido', pg_temp.mot('d_e2_otra') = 'ya_revertido'),
  ('I-E9 tras deshacer', (select count(*) from public.agrupadores_desalineados()) = 0);

insert into res values ('d_t1x', pg_temp.r_deshacer(pg_temp.kk('kT1X'), 'T1X no llego'));
insert into r (caso, ok) values
  ('R-12: deshacer el cierre de T1X no suelta su ingreso fijado; E10 no cambia de estado',
    pg_temp.good('d_t1x') and (select fecha_ingreso_estimada = pg_temp.d(0, 20) from public.compra_paquetes where id = pg_temp.kk('H50T1X'))
    and (select count(*) from public.compra_linea_recepciones where cierre_id = pg_temp.kk('kT1X')) = 0
    and pg_temp.eest('H50E10') = 'en_transito');

-- R-13: cerrar E6 (C41 línea A; C59 va sin recepciones), cancelar C41 (cierra el saldo) y deshacer -> saldo_cerrado.
insert into res values ('e6', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E6', 100, 'en_transito')),
                      jsonb_build_array(pg_temp.cc('C41', jsonb_build_array(pg_temp.rec('L41a', 'e41a', 'a41a', 100))), pg_temp.cc('C59')))));
insert into res values ('c41_cancel', pg_temp.r_cancel('C41', 'Se cancela el saldo'));
create temp table h3 as select pg_temp.huella() as h;
insert into res values ('d_e6', pg_temp.r_deshacer((pg_temp.rk('e6') -> 'cierres' -> 0 ->> 'id')::uuid, 'quiero deshacer'));
insert into r (caso, ok) values
  ('R-13: cerrar E6 con C59 sin recepciones ok (C59 no cambia de revision); cancelar C41 cierra el saldo',
    pg_temp.good('e6') and jsonb_array_length(pg_temp.rk('e6') -> 'compras') = 1 and pg_temp.good('c41_cancel')
    and (select estado = 'recibida' and cancelada_at is not null from public.compras where id = pg_temp.kk('C41'))),
  ('R-13: deshacer con saldo cerrado -> saldo_cerrado, sin escribir', pg_temp.mot('d_e6') = 'saldo_cerrado' and pg_temp.huella() = (select h from h3));

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. registrar_recepciones: claves dirigidas, I-E4 e I-E5, «Confirmar ingreso» de siempre
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.rr(l text, per integer, u integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk(l), 'recibida_periodo', pg_temp.m(per), 'unidades', u,
                                              'fecha_recepcion', pg_temp.d(per, 10)) || extra) $f$;
create temp table h4 as select pg_temp.huella() as h;
insert into res values
  ('g_orig', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, '{"origen": "cierre"}'))),
  ('g_cierre_rev', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'cierre_id', pg_temp.kk('kE2'))))),
  ('g_cierre_x', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'cierre_id', gen_random_uuid())))),
  ('g_cierre_sinent', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('cierre_id', pg_temp.kk('kE1'))))),
  ('g_ent_otra', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('entrega_id', pg_temp.kk('e41a'))))),
  ('g_asig_otra', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'asignacion_id', pg_temp.kk('a41a'))))),
  ('g_asig_sinent', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 1, jsonb_build_object('asignacion_id', pg_temp.kk('a59'))))),
  ('g_ie4', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 101, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'asignacion_id', pg_temp.kk('a59'))))),
  ('g_ie5', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 201, jsonb_build_object('entrega_id', pg_temp.kk('e59'))))),
  ('g_ie5b', pg_temp.r_reg('C56', pg_temp.rr('L56', 2, 101, jsonb_build_object('entrega_id', pg_temp.kk('e56b')))));
insert into r (caso, ok) values
  ('registrar: origen cierre sin cierre_id -> no_pertenece', pg_temp.mot('g_orig') = 'no_pertenece'),
  ('registrar: cierre revertido, inexistente o sin entrega_id -> no_pertenece',
    pg_temp.mot('g_cierre_rev') = 'no_pertenece' and pg_temp.mot('g_cierre_x') = 'no_pertenece' and pg_temp.mot('g_cierre_sinent') = 'no_pertenece'),
  ('registrar: entrega de otra linea, asignacion de otra entrega o asignacion sin entrega -> no_pertenece',
    pg_temp.mot('g_ent_otra') = 'no_pertenece' and pg_temp.mot('g_asig_otra') = 'no_pertenece' and pg_temp.mot('g_asig_sinent') = 'no_pertenece'),
  ('I-E4: dirigir a una asignacion de 100 mas de 100 -> excede_pendiente (la linea admitiria 300)', pg_temp.mot('g_ie4') = 'excede_pendiente'),
  ('I-E5: dirigir a la parte suelta mas que entrega - asignaciones (200), o a una entrega mas que sus unidades -> excede_pendiente',
    pg_temp.mot('g_ie5') = 'excede_pendiente' and pg_temp.mot('g_ie5b') = 'excede_pendiente'),
  ('registrar: los rechazos no escriben', pg_temp.huella() = (select h from h4));

insert into res values ('g_manual', pg_temp.r_reg('C59', pg_temp.rr('L59', 1, 10)));
insert into res values ('g_dir', pg_temp.r_reg('C59', pg_temp.rr('L59', 1, 20, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'origen', 'manual'))));
insert into r (caso, ok) values
  ('«Confirmar ingreso» de siempre: ok, evento recibir, origen manual, no dirigida',
    pg_temp.good('g_manual') and (select origen = 'manual' and entrega_id is null and cierre_id is null and unidades = 10
                                  from public.compra_linea_recepciones where linea_id = pg_temp.kk('L59') and unidades = 10)),
  ('una recepcion dirigida sin cierre: ok y el evento sigue siendo recibir (no todas traen cierre_id)',
    pg_temp.good('g_dir') and pg_temp.nev('C59', 'recibir') = 2 and pg_temp.nev('C59', 'cerrar_llegada') = 0
    and (select entrega_id = pg_temp.kk('e59') and asignacion_id is null from public.compra_linea_recepciones where linea_id = pg_temp.kk('L59') and unidades = 20));

-- ---------------------------------------------------------------------------------------------------------------------
-- 9b. Defensa en SQL: «Confirmar ingreso» en un mes <= k' sin cierre -> mes_cerrado_usar_cierre (decisión 253)
-- ---------------------------------------------------------------------------------------------------------------------
-- La ruta ya devuelve 409 mes_cerrado_usar_cierre antes de llamar; la función lo repite bajo el candado de la compra (si k' avanzó entre
-- la comprobación en TS y la llamada, o si alguien la llama por otro camino). `r_reg_seco` llama y deshace lo escrito (subtransacción que
-- termina en excepción) para probar que algo PASA sin dejar recepciones que alteren el resto del humo.
create or replace function pg_temp.r_reg_seco(c text, recs jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  begin
    v := pg_temp.r_reg(c, recs);
    raise exception 'deshacer' using errcode = 'P0001';
  exception when sqlstate 'P0001' then
    null;
  end;
  return v;
end $f$;
create temp table h4b as select pg_temp.huella() as h;
insert into res values
  ('m_k', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 5))),
  ('m_km1', pg_temp.r_reg('C59', pg_temp.rr('L59', -1, 5))),
  ('m_mix', pg_temp.r_reg('C59', pg_temp.rr('L59', 1, 5) || pg_temp.rr('L59', 0, 5))),
  ('m_dir', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 5, jsonb_build_object('entrega_id', pg_temp.kk('e59'), 'origen', 'manual')))),
  ('m_sug', pg_temp.r_reg('C59', pg_temp.rr('L59', 0, 5, '{"origen": "sugerencia"}')));
insert into r (caso, ok) values
  ('defensa: recepcion manual sin cierre en k (mes cerrado) -> mes_cerrado_usar_cierre; tambien en k-1',
    pg_temp.mot('m_k') = 'mes_cerrado_usar_cierre' and pg_temp.mot('m_km1') = 'mes_cerrado_usar_cierre'),
  ('defensa: un lote con una recepcion en k+1 y otra en k -> mes_cerrado_usar_cierre (todo o nada)', pg_temp.mot('m_mix') = 'mes_cerrado_usar_cierre'),
  ('defensa: dirigida a una entrega pero sin cierre_id, o con origen sugerencia, en k -> mes_cerrado_usar_cierre',
    pg_temp.mot('m_dir') = 'mes_cerrado_usar_cierre' and pg_temp.mot('m_sug') = 'mes_cerrado_usar_cierre'),
  ('defensa: los rechazos no escriben (ni recepcion, ni evento, ni revision)', pg_temp.huella() = (select h from h4b));

insert into res values
  ('m_cierre', pg_temp.r_reg_seco('C59', pg_temp.rr('L59', 0, 5, jsonb_build_object('entrega_id', pg_temp.kk('e59'),
                                                                                       'cierre_id', (pg_temp.rk('e6') -> 'cierres' -> 0 ->> 'id')::uuid)))),
  ('m_abierto', pg_temp.r_reg_seco('C59', pg_temp.rr('L59', 1, 5)));
insert into r (caso, ok) values
  ('defensa: la misma recepcion en k CON cierre_id vigente (la via de cerrar_llegadas) pasa (ok)',
    pg_temp.good('m_cierre')),
  ('defensa: en el mes abierto (k+1) la recepcion manual pasa como siempre (tambien g_manual, arriba)', pg_temp.good('m_abierto') and pg_temp.good('g_manual')),
  ('defensa: todas las recepciones de cierre de este humo (en meses <= k) entraron por registrar_recepciones con cierre_id',
    (select count(*) from public.compra_linea_recepciones where cierre_id is not null and recibida_periodo <= public.flujo_k_prima()) > 0
    and not exists (select 1 from public.compra_linea_recepciones r join public.compra_lineas l on l.id = r.linea_id
                     where r.cierre_id is null and r.recibida_periodo <= public.flujo_k_prima()
                       and l.id <> pg_temp.kk('L40'))),
  ('defensa: las pruebas en seco no dejaron nada', pg_temp.huella() = (select h from h4b));

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. R-19: lo cerrado no se mueve (asignar, reprogramar, guardar_linea)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('c56', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_com('C56', 200)),
                      jsonb_build_array(pg_temp.cc('C56', jsonb_build_array(pg_temp.rec('L56', 'e56a', null, 200)))))));
create temp table h5 as select pg_temp.huella() as h;
insert into res values ('asignar_cerrado', pg_temp.r_mov(jsonb_build_object(
  'operacion', 'asignar', 'motivo', 'asignar',
  'embarques', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('H50E11'), 'revision', pg_temp.erev('H50E11'))),
  'compras', jsonb_build_array(jsonb_build_object('id', pg_temp.kk('C56'), 'revision', pg_temp.crev('C56'))),
  'movimientos', jsonb_build_array(jsonb_build_object('asignacion_id', null, 'entrega_id', pg_temp.kk('e56a'), 'linea_id', pg_temp.kk('L56'),
      'compra_id', pg_temp.kk('C56'), 'unidades', 1, 'destino', jsonb_build_object('periodo', pg_temp.mt(-1), 'embarque_id', pg_temp.kk('H50E11'), 'paquete_id', null))))));
insert into res values ('repro_cerrado', pg_temp.r_repro(jsonb_build_object('compra_id', pg_temp.kk('C56'), 'revision', pg_temp.crev('C56'),
  'periodo', pg_temp.mt(3), 'motivo', 'm', 'causa', 'produccion',
  'movimientos', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('L56'), 'entrega_id', pg_temp.kk('e56a'), 'unidades', 1)))));
create or replace function pg_temp.l56(entregas jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('id', pg_temp.kk('L56'), 'tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'), 'marca_id', pg_temp.kk('alfa'),
                            'unidades', 300, 'entregas', entregas) $f$;
insert into res values
  ('gl_quita', pg_temp.r_gl('C56', pg_temp.l56(jsonb_build_array(jsonb_build_object('periodo', pg_temp.m(2), 'unidades', 300))), 'mover todo')),
  ('gl_baja', pg_temp.r_gl('C56', pg_temp.l56(jsonb_build_array(jsonb_build_object('periodo', pg_temp.m(-1), 'unidades', 150),
                                                                 jsonb_build_object('periodo', pg_temp.m(2), 'unidades', 150))), 'bajar'));
insert into r (caso, ok) values
  ('R-19: cerrar la parte suelta de C56 (sigue confirmada por los 100 de k+2)', pg_temp.good('c56') and pg_temp.cest('C56') = 'confirmada'),
  ('R-19: asignar a un embarque una parte suelta ya cerrada -> excede_entrega', pg_temp.mot('asignar_cerrado') = 'excede_entrega'),
  ('R-19: reprogramar una parte suelta ya cerrada -> excede_entrega (lo libre descuenta lo dirigido)', pg_temp.mot('repro_cerrado') = 'excede_entrega'),
  ('R-19: guardar_linea que quita la entrega cerrada -> entrega_con_cierre con detalle { periodo, cerradas }',
    pg_temp.mot('gl_quita') = 'entrega_con_cierre' and (pg_temp.rk('gl_quita') -> 'detalle' ->> 'periodo')::date = pg_temp.m(-1)
    and (pg_temp.rk('gl_quita') -> 'detalle' ->> 'cerradas')::integer = 200),
  ('R-19: guardar_linea que baja la entrega cerrada por debajo de lo cerrado -> entrega_con_cierre', pg_temp.mot('gl_baja') = 'entrega_con_cierre'),
  ('R-19: los tres rechazos no escriben', pg_temp.huella() = (select h from h5));
insert into res values ('gl_ok', pg_temp.r_gl('C56', pg_temp.l56(jsonb_build_array(jsonb_build_object('periodo', pg_temp.m(-1), 'unidades', 200),
                                                                                   jsonb_build_object('periodo', pg_temp.m(2), 'unidades', 100))), 'sin cambios de entregas'));
insert into r (caso, ok) values
  ('guardar_linea que conserva la entrega cerrada: ok y la recepcion sigue apuntandole',
    pg_temp.good('gl_ok') and (select count(*) from public.compra_linea_recepciones where entrega_id = pg_temp.kk('e56a') and unidades = 200) = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. reprogramar_compra_suelta (R-15) y cada motivo
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.p54(extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('compra_id', pg_temp.kk('C54'), 'revision', pg_temp.crev('C54'), 'periodo', pg_temp.mt(3), 'k_prima', pg_temp.mt(0),
    'motivo', 'El proveedor no despacho', 'causa', 'produccion',
    'movimientos', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('L54a'), 'entrega_id', pg_temp.kk('e54a'), 'unidades', 200),
                                     jsonb_build_object('linea_id', pg_temp.kk('L54b'), 'entrega_id', pg_temp.kk('e54b'), 'unidades', 100)),
    'repartos', '[]'::jsonb,
    'entregas', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('L54a'), 'periodo', pg_temp.mt(3), 'unidades', 200),
                                  jsonb_build_object('linea_id', pg_temp.kk('L54b'), 'periodo', pg_temp.mt(3), 'unidades', 100))) || extra $f$;
create or replace function pg_temp.mov1(l text, e text, u integer) returns jsonb language sql as $f$
  select jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk(l), 'entrega_id', pg_temp.kk(e), 'unidades', u)) $f$;
create temp table h6 as select pg_temp.huella() as h;
insert into res values
  ('s_rev', pg_temp.r_repro(pg_temp.p54('{"revision": 99}'))),
  ('s_noenc', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', gen_random_uuid())))),
  ('s_borr', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('CB2'), 'revision', pg_temp.crev('CB2'), 'movimientos', pg_temp.mov1('LB2', 'eB2', 10))))),
  ('s_kp', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('k_prima', pg_temp.mt(-1))))),
  ('s_venc', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('periodo', pg_temp.mt(0))))),
  ('s_antes', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('C55'), 'revision', pg_temp.crev('C55'), 'periodo', pg_temp.mt(1),
                                                             'movimientos', pg_temp.mov1('L55', 'e55', 10), 'entregas', '[]'::jsonb)))),
  ('s_mot', pg_temp.r_repro(pg_temp.p54('{"motivo": " "}'))),
  ('s_causa', pg_temp.r_repro(pg_temp.p54('{"causa": null}'))),
  ('s_causa_x', pg_temp.r_repro(pg_temp.p54('{"causa": "lluvia"}'))),
  ('s_vacio', pg_temp.r_repro(pg_temp.p54('{"movimientos": []}'))),
  ('s_pert', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('movimientos', pg_temp.mov1('L52a', 'e52a', 1))))),
  ('s_novenc', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('C56'), 'revision', pg_temp.crev('C56'), 'movimientos', pg_temp.mov1('L56', 'e56b', 1),
                                                              'entregas', '[]'::jsonb)))),
  ('s_exc', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('movimientos', pg_temp.mov1('L54a', 'e54a', 201), 'entregas', '[]'::jsonb)))),
  ('s_rep', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('C57'), 'revision', pg_temp.crev('C57'), 'movimientos', pg_temp.mov1('L57', 'e57', 60),
                                                           'entregas', '[]'::jsonb)))),
  ('s_max', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('C58'), 'revision', pg_temp.crev('C58'), 'periodo', pg_temp.mt(24),
                                                           'movimientos', pg_temp.mov1('L58', 'e58', 1), 'entregas', '[]'::jsonb)))),
  ('s_plan', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('entregas', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('L54a'), 'periodo', pg_temp.mt(3), 'unidades', 199)))))),
  ('s_per', pg_temp.r_repro(pg_temp.p54('{"periodo": "2026-1"}')));
insert into r (caso, ok) values
  ('reprogramar: compra_cambio, no_encontrada, no_editable (borrador)',
    pg_temp.mot('s_rev') = 'compra_cambio' and pg_temp.mot('s_noenc') = 'no_encontrada' and pg_temp.mot('s_borr') = 'no_editable'),
  ('reprogramar: k_prima que ya no es el vigente -> periodo_cambio', pg_temp.mot('s_kp') = 'periodo_cambio'),
  ('R-15: reprogramar a k (no posterior a k) -> sigue_vencida', pg_temp.mot('s_venc') = 'sigue_vencida'),
  ('reprogramar: mes anterior al de la compra -> llegada_antes_de_compra', pg_temp.mot('s_antes') = 'llegada_antes_de_compra'),
  ('R-15: sin motivo -> motivo_requerido; sin causa -> causa_requerida; causa fuera del catalogo -> AG002',
    pg_temp.mot('s_mot') = 'motivo_requerido' and pg_temp.mot('s_causa') = 'causa_requerida' and pg_temp.err('s_causa_x') = 'AG002'),
  ('reprogramar: sin movimientos -> sin_vencido; entrega de otra compra -> no_pertenece; entrega no vencida -> no_vencida',
    pg_temp.mot('s_vacio') = 'sin_vencido' and pg_temp.mot('s_pert') = 'no_pertenece' and pg_temp.mot('s_novenc') = 'no_vencida'),
  ('reprogramar: mas que el pendiente de la linea -> excede_entrega', pg_temp.mot('s_exc') = 'excede_entrega'),
  ('reprogramar: lote al barrer sin repartos para el mes destino -> reparto_sin_vector (despues de mover: atomico)', pg_temp.mot('s_rep') = 'reparto_sin_vector'),
  ('reprogramar: la linea pasaria de 24 entregas -> max_entregas (despues de mover: atomico)', pg_temp.mot('s_max') = 'max_entregas'),
  ('reprogramar: entregas del plan distintas de las que deja la base, o periodo mal formado -> AG002',
    pg_temp.err('s_plan') = 'AG002' and pg_temp.err('s_per') = 'AG002'),
  ('reprogramar: ningun rechazo escribio', pg_temp.huella() = (select h from h6));

insert into res values ('s_ok', pg_temp.r_repro(pg_temp.p54(), pg_temp.act(3)));
insert into r (caso, ok) values
  ('R-15: C54 a k+3 (el comprador tambien): k-1 y k se funden en k+3 por linea; 300 u; revision + 1; sigue confirmada',
    pg_temp.good('s_ok') and pg_temp.ents('L54a') = pg_temp.mt(3) || ':200' and pg_temp.ents('L54b') = pg_temp.mt(3) || ':100'
    and (pg_temp.rk('s_ok') ->> 'unidades')::integer = 300 and pg_temp.rk('s_ok') ->> 'hacia' = pg_temp.mt(3)
    and pg_temp.rk('s_ok') -> 'desde' = jsonb_build_array(pg_temp.mt(-1), pg_temp.mt(0)) and pg_temp.cest('C54') = 'confirmada'),
  ('R-15: evento reprogramar_suelta con motivo, causa, autor C1 y resumen «x y y → z (300 u)»',
    (select motivo = 'El proveedor no despacho' and causa = 'produccion' and perfil_id = pg_temp.id(3)
            and resumen = public.compra_mes_corto(pg_temp.m(-1)) || ' y ' || public.compra_mes_corto(pg_temp.m(0)) || ' → ' || public.compra_mes_corto(pg_temp.m(3)) || ' (300 u)'
            and despues ? 'entregas'
     from public.compra_eventos where compra_id = pg_temp.kk('C54') and accion = 'reprogramar_suelta'));

insert into res values ('s_lote', pg_temp.r_repro(pg_temp.p54(jsonb_build_object('compra_id', pg_temp.kk('C57'), 'revision', pg_temp.crev('C57'),
  'movimientos', pg_temp.mov1('L57', 'e57', 60), 'entregas', '[]'::jsonb,
  'repartos', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('L57'), 'periodo', pg_temp.mt(3),
      'filas', jsonb_build_array(jsonb_build_object('marca_id', pg_temp.kk('beta'), 'genero_mundo_linea_id', pg_temp.kk('gml'), 'unidades', 60))))))));
insert into r (caso, ok) values
  ('reprogramar un lote con su reparto del mes destino: ok, la entrega de origen se borra con su reparto y la nueva queda repartida',
    pg_temp.good('s_lote') and pg_temp.ents('L57') = pg_temp.mt(3) || ':60'
    and (select sum(unidades) = 60 from public.compra_linea_repartos where linea_id = pg_temp.kk('L57')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. I-E7: trigger de casi inmutabilidad (también para service_role y para el dueño)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('I-E7: service_role no puede cambiar otra columna de un cierre (23001)',
    pg_temp.estado(format('update public.compra_cierres_llegada set nota = %L where id = %L', 'otra', pg_temp.kk('kE1')), 'service_role') = '23001'),
  ('I-E7: service_role no tiene delete (42501); el duenio tampoco puede borrar (23001)',
    pg_temp.estado(format('delete from public.compra_cierres_llegada where id = %L', pg_temp.kk('kE1')), 'service_role') = '42501'
    and pg_temp.estado(format('delete from public.compra_cierres_llegada where id = %L', pg_temp.kk('kE1'))) = '23001'),
  ('I-E7: una segunda reversion o cambiar el motivo de una revertida falla (23001)',
    pg_temp.estado(format('update public.compra_cierres_llegada set revertido_at = now(), motivo_reversion = %L where id = %L', 'otra', pg_temp.kk('kE2'))) = '23001'),
  ('I-E7: revertir sin motivo choca con el check (23514)',
    pg_temp.estado(format('update public.compra_cierres_llegada set revertido_at = now(), revertido_por_nombre = %L where id = %L', 'X', pg_temp.kk('kE1'))) = '23514'),
  ('I-E7: el set null de perfil_id (borrado de un perfil) si pasa',
    pg_temp.estado(format('update public.compra_cierres_llegada set perfil_id = null where id = %L', pg_temp.kk('kE1'))) = 'ok'),
  ('I-E7: cada cierre vigente o deshecho tiene sus eventos (cerrar_llegada en compras = cierres con compras; de agrupador = cierres de embarque o paquete)',
    (select count(*) from public.compra_eventos where accion = 'cerrar_llegada')
      = (select count(distinct (c ->> 'compra_id') || coalesce(k.lote_id::text, '')) from public.compra_cierres_llegada k, jsonb_array_elements(k.compras) c)
    and (select count(*) from public.compra_agrupador_eventos where accion = 'cerrar_llegada')
      = (select count(*) from public.compra_cierres_llegada where embarque_id is not null)
    and (select count(*) from public.compra_agrupador_eventos where accion = 'deshacer_cierre')
      = (select count(*) from public.compra_cierres_llegada where embarque_id is not null and revertido_at is not null));

-- TRUNCATE en su propia sentencia: si la misma sentencia lee la tabla (las otras filas del `insert` de arriba), da 55006 (tabla en uso)
-- antes de llegar al trigger.
create temp table trunc as select pg_temp.estado('truncate public.compra_cierres_llegada cascade') as e;
insert into r (caso, ok) values
  ('I-E7: el duenio tampoco puede vaciar la tabla (23001, trigger before truncate)', (select e from trunc) = '23001');

-- ---------------------------------------------------------------------------------------------------------------------
-- 13. Invariantes al final
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('I-E6: ningun cierre revertido conserva recepciones',
    (select count(*) from public.compra_linea_recepciones r join public.compra_cierres_llegada k on k.id = r.cierre_id where k.revertido_at is not null) = 0),
  ('I-E4 / I-E5: ninguna asignacion ni entrega queda con mas dirigido que sus unidades',
    not exists (select 1 from public.compra_entrega_asignaciones a
                 where (select coalesce(sum(r.unidades), 0) from public.compra_linea_recepciones r where r.asignacion_id = a.id) > a.unidades)
    and not exists (select 1 from public.compra_linea_entregas e
                     where (select coalesce(sum(r.unidades), 0) from public.compra_linea_recepciones r where r.entrega_id = e.id and r.asignacion_id is null)
                           > e.unidades - (select coalesce(sum(a.unidades), 0) from public.compra_entrega_asignaciones a where a.entrega_id = e.id))),
  ('toda recepcion de cierre es origen cierre y dirigida; con asignacion, de su entrega',
    not exists (select 1 from public.compra_linea_recepciones r left join public.compra_entrega_asignaciones a on a.id = r.asignacion_id
                 where r.cierre_id is not null and (r.origen <> 'cierre' or r.entrega_id is null or (r.asignacion_id is not null and a.entrega_id <> r.entrega_id)))),
  ('I-E2 al final: el stock publicado no cambio',
    (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.venta_stock_mensual t) = (select vsm from stock0)
    and (select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.cargas_venta_stock t) = (select cargas from stock0)),
  ('I-E9: agrupadores_desalineados() en 0 filas al final', (select count(*) from public.agrupadores_desalineados()) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 14. R-11: k' que cambia después de cerrar (va después de las invariantes de la 13: toca cargas_venta_stock y las deja como estaban)
-- ---------------------------------------------------------------------------------------------------------------------
-- Ficha R-11: «Un cierre hecho con k' = nov sigue valiendo con k' = dic. Si se retira la carga de noviembre (k' = oct), la recepción de
-- cierre de nov suma 300 u en nov como ingreso del flujo». El flujo vive en TS (`ingresosPorFila`, src/lib/flujo/ingresos.ts); aquí se
-- usa su regla tal cual sobre lo que guarda la base (`flujo_l`): una entrega con pendiente se espera en max(periodo, k'+1); una recepción
-- con recibida_periodo > k' suma en su mes; una con recibida_periodo <= k' solo consume pendiente. El pendiente de cada entrega es
-- unidades - recepciones dirigidas a ella, exacto para L31, que solo tiene recepciones de cierre (se comprueba).
create or replace function pg_temp.flujo_l(l text, kp date) returns text language sql stable as $f$
  select coalesce(string_agg(to_char(x.mes, 'YYYY-MM') || ':' || x.u, ',' order by x.mes), '')
  from (
    select y.mes, sum(y.u) as u
    from (
      select greatest(e.periodo, (kp + interval '1 month')::date) as mes,
             e.unidades - coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.entrega_id = e.id), 0) as u
      from public.compra_linea_entregas e
      where e.linea_id = pg_temp.kk(l)
      union all
      select r.recibida_periodo, r.unidades
      from public.compra_linea_recepciones r
      where r.linea_id = pg_temp.kk(l) and r.recibida_periodo > kp
    ) y
    where y.u > 0
    group by y.mes
  ) x $f$;
create or replace function pg_temp.recs_de(cierre text) returns text language sql stable as $f$
  select string_agg(concat_ws(':', id, linea_id, entrega_id, asignacion_id, recibida_periodo, unidades, origen), ',' order by id)
  from public.compra_linea_recepciones where cierre_id = pg_temp.kk(cierre) $f$;
create temp table r11 as select pg_temp.recs_de('kE1') as recs, pg_temp.crev('C31') as c31, pg_temp.erev('H50E1') as e1;

insert into r (caso, ok) values
  ('R-11 (punto de partida): L31 solo tiene recepciones de cierre (las 300 de kE1 en k) y con k vigente el flujo espera solo las 200 de k+2',
    (select count(*) = 2 and bool_and(cierre_id = pg_temp.kk('kE1')) and bool_and(recibida_periodo = pg_temp.m(0))
     from public.compra_linea_recepciones where linea_id = pg_temp.kk('L31'))
    and public.flujo_k_prima() = pg_temp.m(0)
    and pg_temp.flujo_l('L31', public.flujo_k_prima()) = pg_temp.mt(2) || ':200');

-- k' avanza un mes: se publica k+1 y se mira con «hoy» = el 4 de k+2 (flujo_k_prima(p_hoy)).
insert into public.cargas_venta_stock (periodo, estado, publicada_at) values (pg_temp.m(1), 'publicada', now());
insert into r (caso, ok) values
  ('R-11: k avanza un mes (publicado k+1, hoy en k+2) -> flujo_k_prima = k+1', public.flujo_k_prima(pg_temp.d(2, 4)) = pg_temp.m(1)),
  ('R-11: el cierre sigue valiendo con k+1: vigente, mismo k_prima del historial, sus recepciones no cambian, ni la compra ni el embarque',
    (select revertido_at is null and k_prima = pg_temp.m(0) from public.compra_cierres_llegada where id = pg_temp.kk('kE1'))
    and pg_temp.recs_de('kE1') = (select recs from r11)
    and pg_temp.crev('C31') = (select c31 from r11) and pg_temp.erev('H50E1') = (select e1 from r11)),
  ('R-11: con k+1 el flujo NO vuelve a esperar las 300 cerradas (sin el cierre se esperarian en k+2): solo las 200 de k+2',
    pg_temp.flujo_l('L31', pg_temp.m(1)) = pg_temp.mt(2) || ':200'
    and (select e.unidades - coalesce(sum(r.unidades), 0) from public.compra_linea_entregas e
           left join public.compra_linea_recepciones r on r.entrega_id = e.id
          where e.id = pg_temp.kk('e31a') group by e.unidades) = 0);
update public.cargas_venta_stock set estado = 'retirada' where periodo = pg_temp.m(1) and estado = 'publicada';

-- k' retrocede: se retira la carga de k (M5) -> k' = k-1, y la recepción de cierre de k queda en un mes > k'.
create temp table r11c as select id from public.cargas_venta_stock where periodo = pg_temp.m(0) and estado = 'publicada';
update public.cargas_venta_stock set estado = 'retirada' where id in (select id from r11c);
insert into res values ('r11_kp', pg_temp.r_cerrar(pg_temp.p_e1()));
insert into res values ('r11_manual', pg_temp.r_reg_seco('C59', pg_temp.rr('L59', 0, 5)));
insert into r (caso, ok) values
  ('R-11: retirada la carga de k -> flujo_k_prima = k-1', public.flujo_k_prima() = pg_temp.m(-1)),
  ('R-11: nada se reabre solo: el cierre sigue vigente y sus recepciones (en k) no cambian',
    (select revertido_at is null from public.compra_cierres_llegada where id = pg_temp.kk('kE1'))
    and pg_temp.recs_de('kE1') = (select recs from r11)),
  ('R-11: con k-1 la recepcion de cierre de k suma sus 300 u en k como ingreso del flujo (y las 200 siguen en k+2)',
    pg_temp.flujo_l('L31', public.flujo_k_prima()) = pg_temp.mt(0) || ':300,' || pg_temp.mt(2) || ':200'),
  ('R-11: un plan armado con k_prima = k ya no vale -> periodo_cambio', pg_temp.mot('r11_kp') = 'periodo_cambio'),
  ('R-11 / defensa: con k-1, k vuelve a ser un mes abierto y la recepcion manual en k pasa', pg_temp.good('r11_manual'));
update public.cargas_venta_stock set estado = 'publicada' where id in (select id from r11c);
insert into r (caso, ok) values
  ('R-11: restaurada la carga de k, flujo_k_prima vuelve a k', public.flujo_k_prima() = pg_temp.m(0));

-- ---------------------------------------------------------------------------------------------------------------------
-- 15. R-24: validar un embarque (08f), cerrarlo y la validación queda desactualizada
-- ---------------------------------------------------------------------------------------------------------------------
-- La huella de contenido la calcula TS (`huellaContenido` en tarjetas.ts: periodo_llegada y estado del embarque y, por asignación, id,
-- unidades, pendiente, mes, paquete, estado y revisión de la compra). `huella_cont` arma esos mismos campos con lo que guarda la base
-- (pendiente = unidades - recepciones dirigidas a la asignación: exacto para E13, sin heredadas) para ver qué cambia al cerrar.
-- E13 (Ingreso CD el 10 de k, en tránsito) con C13: 100 u en k, todas en E13.
select pg_temp.mk_emb('H50E13', pg_temp.d(0, 10), 'en_transito');
select pg_temp.mk_compra('C13', pg_temp.d(-3, 5));
select pg_temp.mk_linea('L13', 'C13', 100, pg_temp.m(0));
select pg_temp.mk_ent('e13', 'L13', pg_temp.m(0), 100);
select pg_temp.mk_asig('a13', 'e13', 'H50E13', null, 100);
create or replace function pg_temp.huella_cont(e text) returns text language sql stable as $f$
  select md5(concat_ws(E'\n',
    (select 'embarque|' || to_char(b.periodo_llegada, 'YYYY-MM') || '|' || b.estado from public.compra_embarques b where b.id = pg_temp.kk(e)),
    (select string_agg(concat_ws('|', a.id, a.unidades,
                                 a.unidades - coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.asignacion_id = a.id), 0),
                                 to_char(coalesce(to_char(q.fecha_ingreso_estimada, 'YYYY-MM-01')::date, b.periodo_llegada), 'YYYY-MM'),
                                 coalesce(a.paquete_id::text, ''), c.estado, c.revision), E'\n' order by a.id::text)
       from public.compra_entrega_asignaciones a
       join public.compra_embarques b on b.id = a.embarque_id
       left join public.compra_paquetes q on q.id = a.paquete_id
       join public.compra_linea_entregas en on en.id = a.entrega_id
       join public.compra_lineas l on l.id = en.linea_id
       join public.compras c on c.id = l.compra_id
      where a.embarque_id = pg_temp.kk(e)))) $f$;
create temp table r24 as select pg_temp.huella_cont('H50E13') as h, pg_temp.erev('H50E13') as rev;
create or replace function pg_temp.r_validar(e text, h text) returns jsonb language plpgsql as $f$
declare v jsonb; eid uuid := pg_temp.kk(e); rev integer := pg_temp.erev(e);
begin
  set local role service_role;
  v := public.embarque_validar(eid, rev, h, 100,
                               jsonb_build_array(jsonb_build_object('mes', pg_temp.mt(0), 'unidades', 100)), 'revisado contra Por recibir', pg_temp.act(2));
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
insert into res values ('v13', pg_temp.r_validar('H50E13', (select h from r24)));
insert into res values ('c13', pg_temp.r_cerrar(pg_temp.plan(jsonb_build_array(pg_temp.g_emb('H50E13', 100, 'recibido')),
                      jsonb_build_array(pg_temp.cc('C13', jsonb_build_array(pg_temp.rec('L13', 'e13', 'a13', 100)))))));
insert into r (caso, ok) values
  ('R-24: validar E13 (08f) ok, con la revision y la huella de contenido de antes del cierre',
    pg_temp.good('v13')
    and (select validado_revision = (select rev from r24) and validado_huella = (select h from r24) and fin_at is null
         from public.compra_embarque_validaciones where id = (pg_temp.rk('v13') ->> 'validacion_id')::uuid)),
  ('R-24: cerrar E13 ok (C13 recibida, E13 recibido); el cierre no toca la validacion (sigue abierta, sin fin)',
    pg_temp.good('c13') and pg_temp.cest('C13') = 'recibida' and pg_temp.eest('H50E13') = 'recibido'
    and (select fin_at is null and fin is null from public.compra_embarque_validaciones where id = (pg_temp.rk('v13') ->> 'validacion_id')::uuid)),
  ('R-24: la validacion queda desactualizada por contenido: la huella cambio (pendiente 100 -> 0, revision y estado de C13, estado de E13)',
    pg_temp.huella_cont('H50E13') <> (select h from r24)
    and (select validado_huella <> pg_temp.huella_cont('H50E13') from public.compra_embarque_validaciones where id = (pg_temp.rk('v13') ->> 'validacion_id')::uuid)),
  ('R-24: la revision del embarque tambien subio (cerrar sube revision + 1, ficha 3.4 c): validado_revision ya no es la vigente',
    pg_temp.erev('H50E13') = (select rev from r24) + 1
    and (select validado_revision <> pg_temp.erev('H50E13') from public.compra_embarque_validaciones where id = (pg_temp.rk('v13') ->> 'validacion_id')::uuid));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
