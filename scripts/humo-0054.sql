-- Humo SQL de la migración 0054 (M8 · 08h, T1: etapas de una compra). Ficha docs/modulos/08h-etapas-de-compra.md, reglas R-1 a R-14,
-- R-16, R-19 y R-26 a R-29. Comprueba:
--   * la precondición (una línea activa sin entregas activas hace fallar la migración y la lista), con el MISMO bloque `do` del archivo
--     (se lee entre las marcas PRECONDICION-INICIO y PRECONDICION-FIN);
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * el backfill sobre un juego sintético con las situaciones de §2.6 (borrador, confirmada, recibida con saldo cerrado, cancelada sin y
--     con confirmada_at, cancelada de carga inicial): etapa, etapa_desde, sin_aprobacion, una sola fila `migracion` por compra, `updated_at`
--     y `revision` intactos (trigger set_updated_at apagado durante el backfill y encendido al final), sin eventos, y la misma huella de
--     lo que cuenta en el flujo;
--   * estructura: columnas, índices, RLS sin políticas, privilegios exactos, triggers, funciones (security invoker, search_path vacío,
--     execute solo para service_role, cuerpo sin `--`);
--   * el trigger de coherencia (alta_sin_borrador, derivación, etapa_sin_aprobar, desestimada, etapa_incoherente);
--   * `cambiar_etapa_compra`: el recorrido completo, una MATRIZ de transiciones por rol y etapa (válidas e inválidas), cuatro ojos en la
--     ronda vigente, sustitución, motivos, devolver reinicia la ronda, concurrencia, sin_lineas y llegada_vencida;
--   * R-5 (`editar_compra`, `guardar_linea`, `quitar_linea`, importador), emitir la OC (sin_aprobacion, oc_requerida, sin_permiso),
--     `cancelar_compra` (usar_desestimar), desestimada terminal y OC liberada;
--   * `importar_compra` (R-26: datos_invalidos, alta_sin_borrador, solo_admin, motivo_requerido, carga inicial sin aprobación,
--     compra_con_oc, compra_en_aprobacion);
--   * `reprogramar_compra_suelta` en modo `previa_oc` (R-28);
--   * `compra_foto` con la etapa (R-27) y el historial inmutable (R-12), incluida la cascada `set null` al borrar un usuario.
--
-- CÓMO CORRERLO (solo en una base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i` y lee su precondición con `sed`):
--   * sobre una copia de una base con todas las migraciones HASTA LA 0053 (el caso de producción antes de aplicar):
--       DATABASE_URL=postgres://vt_test:vt_test@localhost:5432/<copia> bash scripts/correr-humos.sh scripts/humo-0054.sql
--   * o sobre la base de scripts/validar-migraciones-local.sh (ya con la 0054): el humo vuelve DENTRO de su transacción al estado previo
--     (apaga el trigger de coherencia y deja `etapa` nullable) para sembrar las compras «de antes» con etapa nula, y la migración, al
--     volver a aplicarse, las rellena y restituye ambas cosas.
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados: proveedores «Proveedor Norte H54» y «Taller Lima Centro
-- H54»; comprador C1 y C2, planner P, gerente de compras G, admin A; aprobador JPA J1, aprobador SA S1 (ambos compradores), D (planner,
-- designado en los dos pasos), X (designado JPA, desactivado).
\set ON_ERROR_STOP off
\pset pager off
\set precondicion `sed -n '/^-- PRECONDICION-INICIO$/,/^-- PRECONDICION-FIN$/p' supabase/migrations/0054_etapas_compra.sql | grep -v '^--'`
begin;

-- Sobre una base SIN la 0054, los ayudantes que nombran `compras.etapa` o `compra_etapa_cambios` no se validan al crearlos (se usan
-- solo después de aplicar la migración); `ultec`, que devuelve el tipo de la tabla, se crea tras el `\i`.
set local check_function_bodies = off;

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (k text primary key, v jsonb);
create temp table snap (k text primary key, v text);
grant all on r, k, res, snap to service_role;
grant usage, select on sequence r_n_seq to service_role;

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8054-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(n text) returns uuid language sql as $f$ select v from k where k.n = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.sn(n text) returns text language sql as $f$ select v from snap where snap.k = $1 $f$;
create or replace function pg_temp.good(n text) returns boolean language sql as $f$
  select coalesce((v ->> 'ok')::boolean, false) from res where res.k = $1 $f$;
create or replace function pg_temp.mot(n text) returns text language sql as $f$
  select coalesce(v ->> 'motivo', 'ERR:' || coalesce(v ->> 'error', '?') || ' ' || coalesce(v ->> 'msg', '')) from res where res.k = $1 $f$;
create or replace function pg_temp.act(n integer) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 54 ' || n) $f$;
-- k' = el mes anterior al de hoy en Lima (se publican k'-2, k'-1 y k'); m(o) = k' + o meses.
create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month' + make_interval(months => o))::date $f$;
create or replace function pg_temp.mt(o integer) returns text language sql stable as $f$ select to_char(pg_temp.m(o), 'YYYY-MM') $f$;
-- Consulta booleana con instantánea NUEVA. Un subselect escrito dentro del mismo `insert into r ... values` usa la instantánea del
-- comienzo de la sentencia y no ve lo que acaban de escribir pg_temp.estado / r_* en esa misma fila; esto sí (EXECUTE en una función
-- volátil toma instantánea propia). Las funciones sql volátiles de abajo (crev, cet, ...) también la toman.
create or replace function pg_temp.q(sql text) returns boolean language plpgsql as $f$
declare v boolean;
begin
  execute sql into v;
  return v;
end $f$;
create or replace function pg_temp.crev(c uuid) returns integer language sql as $f$ select revision from public.compras where id = c $f$;
create or replace function pg_temp.cest(c uuid) returns text language sql as $f$ select estado from public.compras where id = c $f$;
create or replace function pg_temp.cet(c uuid) returns text language sql as $f$ select etapa from public.compras where id = c $f$;
create or replace function pg_temp.nev(c uuid, acc text default null) returns integer language sql as $f$
  select count(*)::integer from public.compra_eventos where compra_id = c and (acc is null or accion = acc) $f$;
create or replace function pg_temp.nec(c uuid, acc text default null) returns integer language sql as $f$
  select count(*)::integer from public.compra_etapa_cambios where compra_id = c and (acc is null or accion = acc) $f$;
create or replace function pg_temp.ultev(c uuid) returns public.compra_eventos language sql as $f$
  select * from public.compra_eventos where compra_id = c
   order by coalesce((despues ->> 'revision')::integer, -1) desc, ctid desc limit 1 $f$;

-- SQLSTATE (o 'ok') de una sentencia, con el rol indicado (null = el dueño). `mensaje` devuelve el texto del error.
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
create or replace function pg_temp.mensaje(q text, como text default null) returns text language plpgsql as $f$
begin
  if como is not null then
    execute format('set local role %I', como);
  end if;
  execute q;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate || ' ' || sqlerrm;
end
$f$;

-- Llamadas con el rol de la API (service_role). Devuelven el jsonb de la función o { error, msg } si lanzó (y deshacen lo que hizo).
create or replace function pg_temp.r_cc(p jsonb, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.crear_compra(p, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ce(c uuid, accion text, a jsonb, motivo text default null, sust boolean default false, rev integer default null)
returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cambiar_etapa_compra(c, coalesce(rev, (select revision from public.compras where id = c)), accion, motivo, sust, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_cf(c uuid, a jsonb, rep jsonb default '[]'::jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.confirmar_compra(c, (select revision from public.compras where id = c), rep, null, '[]'::jsonb, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_oc(c uuid, oc text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.editar_oc_compra(c, (select numero_oc from public.compras where id = c), oc, null, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_cancel(c uuid, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cancelar_compra(c, (select revision from public.compras where id = c), motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ec(c uuid, cambios jsonb, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.editar_compra(c, (select revision from public.compras where id = c), cambios, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_gl(c uuid, l jsonb, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.guardar_linea(c, (select revision from public.compras where id = c), l, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ql(c uuid, l uuid, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.quitar_linea(c, l, (select revision from public.compras where id = c), motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ic(p jsonb, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.importar_compra(p, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_rs(p jsonb, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.reprogramar_compra_suelta(p, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. Estado previo a la 0054 y fixture «de antes»
-- ---------------------------------------------------------------------------------------------------------------------
-- Si la base ya tiene la 0054 (correr-humos sobre la base migrada): dentro de esta transacción, trigger de coherencia apagado y etapa
-- nullable, para que las compras «de antes» entren con etapa nula (la migración, al volver a aplicarse, deja ambas cosas como deben).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'compras' and column_name = 'etapa') then
    alter table public.compras disable trigger compras_etapa_coherente;
    alter table public.compras alter column etapa drop not null;
  end if;
end
$$;

insert into auth.users (id, email)
  select pg_temp.id(n), 'h54-' || n || '@example.invalid' from generate_series(1, 10) n;
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h54-1@example.invalid', 'Humo 54 A', 'admin', true),
  (pg_temp.id(2), 'h54-2@example.invalid', 'Humo 54 P', 'planner', true),
  (pg_temp.id(3), 'h54-3@example.invalid', 'Humo 54 G', 'gerente_compras', true),
  (pg_temp.id(4), 'h54-4@example.invalid', 'Humo 54 C1', 'comprador', true),
  (pg_temp.id(5), 'h54-5@example.invalid', 'Humo 54 C2', 'comprador', true),
  (pg_temp.id(6), 'h54-6@example.invalid', 'Humo 54 J1', 'comprador', true),
  (pg_temp.id(7), 'h54-7@example.invalid', 'Humo 54 S1', 'comprador', true),
  (pg_temp.id(8), 'h54-8@example.invalid', 'Humo 54 X', 'comprador', false),
  (pg_temp.id(9), 'h54-9@example.invalid', 'Humo 54 D', 'planner', true),
  (pg_temp.id(10), 'h54-10@example.invalid', 'Humo 54 T', 'comprador', true);
insert into public.generos (codigo, nombre) values ('H54H', 'HOMBRE H54');
insert into public.mundos (codigo, nombre) values ('H54U', 'URBANO H54');
insert into public.lineas (codigo, nombre, temporada) values ('H54D', 'DENIM H54', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H54H' and m.codigo = 'H54U' and l.codigo = 'H54D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H54AG', 'AGRUPACION H54');
insert into public.marcas (codigo, nombre, agrupacion_marca_id)
  select v.c, v.c, a.id from public.agrupaciones_marca a, (values ('H54ALFA'), ('H54BETA')) v(c) where a.codigo = 'H54AG';
insert into public.proveedores (nombre, es_intercompany, activo) values
  ('PROVEEDOR NORTE H54', false, true), ('TALLER LIMA CENTRO H54', true, true);
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H54D')
  union all select 'alfa', id from public.marcas where codigo = 'H54ALFA'
  union all select 'beta', id from public.marcas where codigo = 'H54BETA'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H54'
  union all select 'taller', id from public.proveedores where nombre = 'TALLER LIMA CENTRO H54';
insert into public.cargas_venta_stock (periodo, estado, publicada_at)
  select pg_temp.m(o), 'publicada', now() from generate_series(-2, 0) o
  where not exists (select 1 from public.cargas_venta_stock c where c.periodo = pg_temp.m(o) and c.estado = 'publicada');

-- Compras «de antes» (sin etapa), con fechas fijas en el pasado y `updated_at` fijo para comprobar que el backfill no lo mueve:
--   101 B1  borrador de carga inicial (como los 5 de producción)            -> negociacion, etapa_desde = created_at
--   102 CF  confirmada de carga inicial                                      -> oc_emitida, etapa_desde = confirmada_at
--   103 RS  recibida con saldo cerrado (cancelada_at)                        -> oc_emitida, etapa_desde = confirmada_at
--   104 CX  cancelada sin confirmada_at (origen comprador)                   -> desestimada, etapa_desde = cancelada_at
--   105 CY  cancelada con confirmada_at (cancelada después de la OC)         -> oc_emitida, etapa_desde = confirmada_at
--   106 CZ  cancelada sin confirmada_at pero de origen carga_inicial         -> oc_emitida, etapa_desde = created_at
--   107 CN  confirmada con confirmada_at nula                                -> oc_emitida, etapa_desde = created_at
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, confirmada_at, cancelada_at, motivo_cancelacion, revision,
                            perfil_id, created_at, updated_at) values
  (pg_temp.id(101), pg_temp.kk('norte'), 'carga_inicial', 'borrador', date '2026-01-05', null, null, null, 2, pg_temp.id(2),
   timestamptz '2026-01-05 09:00+00', timestamptz '2026-02-01 10:00+00'),
  (pg_temp.id(102), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-02-20', timestamptz '2026-03-01 08:00+00', null, null, 1,
   pg_temp.id(2), timestamptz '2026-02-20 09:00+00', timestamptz '2026-03-02 11:00+00'),
  (pg_temp.id(103), pg_temp.kk('norte'), 'carga_inicial', 'recibida', date '2026-03-01', timestamptz '2026-03-05 08:00+00',
   timestamptz '2026-05-01 08:00+00', 'saldo', 3, pg_temp.id(2), timestamptz '2026-03-01 09:00+00', timestamptz '2026-05-01 12:00+00'),
  (pg_temp.id(104), pg_temp.kk('norte'), 'comprador', 'cancelada', date '2026-03-20', null, timestamptz '2026-04-01 08:00+00', 'no va', 1,
   pg_temp.id(4), timestamptz '2026-03-20 09:00+00', timestamptz '2026-04-01 13:00+00'),
  (pg_temp.id(105), pg_temp.kk('norte'), 'comprador', 'cancelada', date '2026-03-02', timestamptz '2026-03-10 08:00+00',
   timestamptz '2026-04-02 08:00+00', 'anulada', 2, pg_temp.id(2), timestamptz '2026-03-02 09:00+00', timestamptz '2026-04-02 14:00+00'),
  (pg_temp.id(106), pg_temp.kk('norte'), 'carga_inicial', 'cancelada', date '2026-03-03', null, timestamptz '2026-04-03 08:00+00', 'error',
   1, pg_temp.id(2), timestamptz '2026-03-03 09:00+00', timestamptz '2026-04-03 15:00+00'),
  (pg_temp.id(107), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-03-04', null, null, null, 0,
   pg_temp.id(2), timestamptz '2026-03-04 09:00+00', timestamptz '2026-03-04 16:00+00');
insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo, unidades_recibidas, unidades_canceladas)
  select pg_temp.id(200 + n), pg_temp.id(100 + n), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 100, pg_temp.m(1),
         case when n = 3 then 60 else 0 end, case when n = 3 then 40 else 0 end
  from generate_series(1, 7) n;
insert into public.compra_linea_entregas (linea_id, periodo, unidades)
  select pg_temp.id(200 + n), pg_temp.m(1), case when n in (2, 7) then 70 else 100 end from generate_series(1, 7) n;
insert into public.compra_linea_entregas (linea_id, periodo, unidades)
  select pg_temp.id(200 + n), pg_temp.m(2), 30 from generate_series(1, 7) n where n in (2, 7);
insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion, origen)
  values (pg_temp.id(203), pg_temp.m(-1), 60, pg_temp.m(-1) + 10, 'manual');
insert into k select 'old' || n, pg_temp.id(100 + n) from generate_series(1, 7) n;

-- Huella de lo que cuenta en el flujo (entregas activas de compras confirmada o recibida: unidades y pendiente de línea por periodo),
-- conteo por estado y updated_at/revision de cada compra «de antes», ANTES de aplicar.
create or replace function pg_temp.huella_cuenta() returns text language sql as $f$
  select coalesce(string_agg(x.periodo || ':' || x.u || ':' || x.p, ',' order by x.periodo), '')
  from (
    select e.periodo, sum(e.unidades) as u, sum(l.unidades - l.unidades_recibidas - l.unidades_canceladas) as p
    from public.compra_linea_entregas e
    join public.compra_lineas l on l.id = e.linea_id and l.activo
    join public.compras c on c.id = l.compra_id and c.estado in ('confirmada', 'recibida')
    where e.activo and c.id in (select v from k where n like 'old%')
    group by e.periodo
  ) x $f$;
create or replace function pg_temp.huella_old() returns text language sql as $f$
  select string_agg(c.id::text || '|' || c.estado || '|' || c.revision || '|' || c.updated_at::text, ',' order by c.id)
  from public.compras c where c.id in (select v from k where n like 'old%') $f$;
insert into snap values
  ('huella_cuenta', pg_temp.huella_cuenta()),
  ('huella_old', pg_temp.huella_old()),
  ('eventos_old', (select count(*)::text from public.compra_eventos where compra_id in (select v from k where n like 'old%')));

-- Precondición (paso 1 de §2.6), con el bloque `do` literal de la migración: con una línea activa sin entregas activas falla y la lista;
-- sin ella pasa. La línea mala se siembra y se deshace dentro de la función (el error que se relanza revierte el bloque).
create or replace function pg_temp.prueba_precondicion(q text, con_mala boolean) returns text language plpgsql as $f$
declare v text;
begin
  begin
    if con_mala then
      insert into public.compras (id, proveedor_id, origen, estado, fecha_compra) values (pg_temp.id(190), pg_temp.kk('norte'), 'comprador', 'borrador', date '2026-01-10');
      insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo)
        values (pg_temp.id(290), pg_temp.id(190), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 25, date '2026-02-01');
    end if;
    begin
      execute q;
      v := 'ok';
    exception when others then
      v := sqlstate || ' ' || sqlerrm;
    end;
    raise exception '%', v using errcode = 'HU054';
  end;
exception when sqlstate 'HU054' then
  return sqlerrm;
end $f$;
insert into snap values
  ('prec_mala', pg_temp.prueba_precondicion(:'precondicion', true)),
  ('prec_buena', pg_temp.prueba_precondicion(:'precondicion', false));
insert into r (caso, ok) values
  ('precondicion (bloque literal de la migracion): una linea activa sin entregas activas -> falla (ET000) y lista numero, linea, llegada y unidades',
    pg_temp.sn('prec_mala') like 'ET000 0054 precondicion: 1 linea(s) activa(s) sin entregas activas%'
    and pg_temp.sn('prec_mala') like '%linea ' || pg_temp.id(290) || ' (llegada 2026-02, 25 u)%'),
  ('precondicion: sin lineas malas pasa, y la linea mala de la prueba no quedo escrita',
    pg_temp.sn('prec_buena') = 'ok' and not exists (select 1 from public.compras where id = pg_temp.id(190)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Aplicar la migración dos veces
-- ---------------------------------------------------------------------------------------------------------------------
\o /dev/null
reset check_function_bodies;
\i supabase/migrations/0054_etapas_compra.sql
\i supabase/migrations/0054_etapas_compra.sql

create or replace function pg_temp.ultec(c uuid) returns public.compra_etapa_cambios language sql as $f$
  select * from public.compra_etapa_cambios where compra_id = c order by revision desc, ctid desc limit 1 $f$;
\o

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Estructura
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('registro: 0054_etapas_compra queda una sola vez tras aplicar dos veces',
    (select count(*) from public.migraciones_aplicadas where nombre = '0054_etapas_compra') = 1),
  ('compras.etapa text not null sin default; etapa_desde timestamptz not null default now(); sin_aprobacion boolean not null default false',
    (select data_type = 'text' and is_nullable = 'NO' and column_default is null from information_schema.columns
      where table_schema = 'public' and table_name = 'compras' and column_name = 'etapa')
    and (select data_type = 'timestamp with time zone' and is_nullable = 'NO' and column_default = 'now()' from information_schema.columns
      where table_schema = 'public' and table_name = 'compras' and column_name = 'etapa_desde')
    and (select data_type = 'boolean' and is_nullable = 'NO' and column_default = 'false' from information_schema.columns
      where table_schema = 'public' and table_name = 'compras' and column_name = 'sin_aprobacion')),
  ('compras: indice compras_etapa_idx y ningun check sobre etapa (catalogo en zod, criterio I9)',
    to_regclass('public.compras_etapa_idx') is not null
    and not exists (select 1 from pg_constraint where conrelid = 'public.compras'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%etapa%')),
  ('compra_aprobadores: columnas de la convencion, FK cascade a perfiles, unico (paso, perfil_id), indice perfil_id, trigger set_updated_at',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'compra_aprobadores'
      and column_name in ('id', 'paso', 'perfil_id', 'activo', 'created_at', 'updated_at')) = 6
    and (select confdeltype = 'c' from pg_constraint where conname = 'compra_aprobadores_perfil_id_fkey')
    and (select indisunique from pg_index where indexrelid = 'public.compra_aprobadores_paso_perfil_uniq'::regclass)
    and to_regclass('public.compra_aprobadores_perfil_id_idx') is not null
    and exists (select 1 from pg_trigger where tgrelid = 'public.compra_aprobadores'::regclass and tgname = 'set_updated_at')),
  ('compra_etapa_cambios: columnas de la ficha, sin activo ni updated_at; FK compra restrict, evento restrict, perfil set null; checks de motivo y nombre',
    (select array_agg(column_name::text order by column_name::text) from information_schema.columns
      where table_schema = 'public' and table_name = 'compra_etapa_cambios')
      = array['accion', 'compra_evento_id', 'compra_id', 'created_at', 'desde', 'en_sustitucion', 'hacia', 'id', 'motivo', 'perfil_id',
              'revision', 'rol', 'sin_aprobacion', 'usuario_nombre']
    and (select confdeltype = 'r' from pg_constraint where conname = 'compra_etapa_cambios_compra_id_fkey')
    and (select confdeltype = 'r' from pg_constraint where conname = 'compra_etapa_cambios_compra_evento_id_fkey')
    and (select confdeltype = 'n' from pg_constraint where conname = 'compra_etapa_cambios_perfil_id_fkey')
    and to_regclass('public.compra_etapa_cambios_compra_created_idx') is not null
    and to_regclass('public.compra_etapa_cambios_perfil_id_idx') is not null
    and to_regclass('public.compra_etapa_cambios_compra_evento_id_idx') is not null
    and exists (select 1 from pg_constraint where conname = 'compra_etapa_cambios_motivo_len_check')
    and exists (select 1 from pg_constraint where conname = 'compra_etapa_cambios_usuario_nombre_len_check')),
  ('RLS activo y sin politicas en las dos tablas nuevas',
    (select bool_and(relrowsecurity) from pg_class where oid in ('public.compra_aprobadores'::regclass, 'public.compra_etapa_cambios'::regclass))
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('compra_aprobadores', 'compra_etapa_cambios'))),
  ('privilegios: compra_aprobadores select/insert/update/delete para service_role (sin truncate); compra_etapa_cambios solo select/insert; anon y authenticated nada',
    has_table_privilege('service_role', 'public.compra_aprobadores', 'select') and has_table_privilege('service_role', 'public.compra_aprobadores', 'insert')
    and has_table_privilege('service_role', 'public.compra_aprobadores', 'update') and has_table_privilege('service_role', 'public.compra_aprobadores', 'delete')
    and not has_table_privilege('service_role', 'public.compra_aprobadores', 'truncate')
    and has_table_privilege('service_role', 'public.compra_etapa_cambios', 'select') and has_table_privilege('service_role', 'public.compra_etapa_cambios', 'insert')
    and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'update')
    and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'delete')
    and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'truncate')
    and not exists (select 1 from unnest(array['anon', 'authenticated']) ro, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p,
                    unnest(array['public.compra_aprobadores', 'public.compra_etapa_cambios']) t
                    where has_table_privilege(ro, t, p))),
  ('triggers: compras_etapa_coherente (before insert or update of estado, etapa) y set_updated_at habilitados; inmutabilidad del historial (fila y vaciado)',
    (select tgenabled = 'O' and pg_get_triggerdef(oid) like '%BEFORE INSERT OR UPDATE OF estado, etapa ON public.compras FOR EACH ROW%'
       from pg_trigger where tgrelid = 'public.compras'::regclass and tgname = 'compras_etapa_coherente')
    and (select tgenabled = 'O' from pg_trigger where tgrelid = 'public.compras'::regclass and tgname = 'set_updated_at')
    and exists (select 1 from pg_trigger where tgrelid = 'public.compra_etapa_cambios'::regclass and tgname = 'compra_etapa_cambios_inmutable')
    and exists (select 1 from pg_trigger where tgrelid = 'public.compra_etapa_cambios'::regclass and tgname = 'compra_etapa_cambios_sin_vaciado'));

create temp table funcs (f regprocedure primary key);
insert into funcs values
  ('public.cambiar_etapa_compra(uuid, integer, text, text, boolean, jsonb)'),
  ('public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb)'),
  ('public.compras_migrar_etapas()'),
  ('public.tg_compras_etapa_coherente()'),
  ('public.tg_compra_etapa_cambios_inmutable()'),
  ('public.compra_foto(uuid)'),
  ('public.cancelar_compra(uuid, integer, text, jsonb)'),
  ('public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text)'),
  ('public.editar_compra(uuid, integer, jsonb, text, jsonb, text)'),
  ('public.guardar_linea(uuid, integer, jsonb, text, jsonb, text)'),
  ('public.quitar_linea(uuid, uuid, integer, text, jsonb, text)'),
  ('public.crear_compra(jsonb, jsonb)'),
  ('public.importar_compra(jsonb, jsonb)'),
  ('public.reprogramar_compra_suelta(jsonb, jsonb)');
insert into r (caso, ok)
select 'funcion ' || f::text || ': security invoker, search_path vacio, cuerpo sin dos guiones, comentario con 0054, execute solo service_role',
  (select not p.prosecdef and p.proconfig = array['search_path=""'] and p.prosrc not like '%--%'
          and obj_description(p.oid, 'pg_proc') like '%0054%'
          and has_function_privilege('service_role', p.oid, 'execute')
          and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
          and not has_function_privilege('public', p.oid, 'execute')
     from pg_proc p where p.oid = f)
from funcs;
insert into r (caso, ok) values
  ('una sola sobrecarga de cada funcion reemplazada (misma firma: no quedan versiones paralelas)',
    (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('cambiar_etapa_compra', 'compra_foto', 'cancelar_compra', 'confirmar_compra', 'editar_compra', 'guardar_linea',
                      'quitar_linea', 'crear_compra', 'importar_compra', 'reprogramar_compra_suelta')) = 10),
  ('anon y authenticated no ejecutan cambiar_etapa_compra (42501)',
    pg_temp.estado($q$select public.cambiar_etapa_compra(gen_random_uuid(), 0, 'proponer', null, false, '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.cambiar_etapa_compra(gen_random_uuid(), 0, 'proponer', null, false, '{}')$q$, 'authenticated') = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Backfill (R-16)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table esperado (n integer primary key, etapa text, desde timestamptz, sin_ap boolean);
insert into esperado values
  (1, 'negociacion', timestamptz '2026-01-05 09:00+00', false),
  (2, 'oc_emitida', timestamptz '2026-03-01 08:00+00', true),
  (3, 'oc_emitida', timestamptz '2026-03-05 08:00+00', true),
  (4, 'desestimada', timestamptz '2026-04-01 08:00+00', false),
  (5, 'oc_emitida', timestamptz '2026-03-10 08:00+00', true),
  (6, 'oc_emitida', timestamptz '2026-03-03 09:00+00', true),
  (7, 'oc_emitida', timestamptz '2026-03-04 09:00+00', true);
insert into r (caso, ok)
select format('backfill %s: %s -> etapa %s, etapa_desde %s, sin_aprobacion %s', e.n, c.estado, e.etapa, e.desde, e.sin_ap),
  c.etapa = e.etapa and c.etapa_desde = e.desde and c.sin_aprobacion = e.sin_ap
from esperado e join public.compras c on c.id = pg_temp.id(100 + e.n);
insert into r (caso, ok)
select format('backfill %s: exactamente una fila migracion (desde nulo, hacia = etapa, sin evento, Migracion 0054, rol sistema, revision vigente, sin_aprobacion = oc_emitida)', e.n),
  (select count(*) = 1 and bool_and(x.desde is null and x.hacia = e.etapa and x.compra_evento_id is null and x.usuario_nombre = 'Migración 0054'
          and x.rol = 'sistema' and x.perfil_id is null and x.revision = c.revision and x.sin_aprobacion = e.sin_ap and not x.en_sustitucion
          and x.motivo is null)
     from public.compra_etapa_cambios x where x.compra_id = c.id and x.accion = 'migracion')
  and (select count(*) from public.compra_etapa_cambios x where x.compra_id = c.id) = 1
from esperado e join public.compras c on c.id = pg_temp.id(100 + e.n);
insert into r (caso, ok) values
  ('backfill: updated_at, revision y estado de las compras de antes intactos (set_updated_at apagado durante el backfill)',
    pg_temp.huella_old() = pg_temp.sn('huella_old')),
  ('backfill: no escribe compra_eventos (no es una accion de una persona)',
    (select count(*)::text from public.compra_eventos where compra_id in (select v from k where n like 'old%')) = pg_temp.sn('eventos_old')),
  ('backfill: la misma huella de lo que cuenta en el flujo (unidades y pendiente por periodo de confirmadas y recibidas)',
    pg_temp.huella_cuenta() = pg_temp.sn('huella_cuenta') and pg_temp.huella_cuenta() <> ''),
  ('backfill: ninguna compra con etapa nula ni incoherente en toda la base',
    not exists (select 1 from public.compras where etapa is null)
    and not exists (select 1 from public.compras c where not (
        (c.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') and c.estado = 'borrador')
     or (c.etapa = 'oc_emitida' and c.estado in ('confirmada', 'recibida', 'cancelada'))
     or (c.etapa = 'desestimada' and c.estado = 'cancelada')))),
  ('compras_migrar_etapas otra vez no cambia nada (0 compras, 0 filas)',
    public.compras_migrar_etapas() = '{"compras": 0, "filas_migracion": 0}'::jsonb),
  ('set_updated_at vuelve a funcionar despues del backfill: tocar una compra de antes mueve su updated_at',
    pg_temp.estado($q$update public.compras set nota = 'tocada' where id = '00000000-0000-4000-8054-000000000107'$q$) = 'ok'
    and pg_temp.q($q$select updated_at > timestamptz '2026-03-05' from public.compras where id = pg_temp.id(107)$q$));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Trigger de coherencia (R-1, R-4, R-26 a)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('trigger: insert de una confirmada que no es carga inicial -> alta_sin_borrador (ET001), tambien llamando a la base directo',
    pg_temp.mensaje($q$insert into public.compras (proveedor_id, origen, estado, fecha_compra) select v, 'comprador', 'confirmada', current_date from k where n = 'norte'$q$)
      = 'ET001 alta_sin_borrador'
    and pg_temp.mensaje($q$insert into public.compras (proveedor_id, origen, estado, fecha_compra) select v, 'comprador', 'recibida', current_date from k where n = 'norte'$q$, 'service_role')
      = 'ET001 alta_sin_borrador'),
  ('trigger: un estado fuera de catalogo tampoco entra (etapa_incoherente)',
    pg_temp.mensaje($q$insert into public.compras (proveedor_id, origen, estado, fecha_compra) select v, 'carga_inicial', 'zzz', current_date from k where n = 'norte'$q$)
      = 'ET001 etapa_incoherente');
insert into public.compras (id, proveedor_id, estado, fecha_compra) values (pg_temp.id(301), pg_temp.kk('norte'), 'borrador', current_date);
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, confirmada_at) values (pg_temp.id(302), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', current_date, now());
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra) values (pg_temp.id(303), pg_temp.kk('norte'), 'comprador', 'borrador', current_date);
insert into r (caso, ok) values
  ('trigger: insert de un borrador sin etapa -> negociacion, sin_aprobacion false',
    (select etapa = 'negociacion' and not sin_aprobacion from public.compras where id = pg_temp.id(301))),
  ('trigger: insert de una confirmada de carga inicial sin etapa -> oc_emitida con sin_aprobacion',
    (select etapa = 'oc_emitida' and sin_aprobacion from public.compras where id = pg_temp.id(302))),
  ('trigger: borrador en negociacion -> confirmada directo en la base: etapa_sin_aprobar (R-4)',
    pg_temp.mensaje($q$update public.compras set estado = 'confirmada' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ET001 etapa_sin_aprobar'
    and pg_temp.cest(pg_temp.id(301)) = 'borrador'),
  ('trigger: borrador en propuesta o aprobacion_jpa -> confirmada: etapa_sin_aprobar',
    pg_temp.estado($q$update public.compras set etapa = 'propuesta' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ok'
    and pg_temp.mensaje($q$update public.compras set estado = 'confirmada' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ET001 etapa_sin_aprobar'
    and pg_temp.estado($q$update public.compras set etapa = 'aprobacion_jpa' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ok'
    and pg_temp.mensaje($q$update public.compras set estado = 'confirmada' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ET001 etapa_sin_aprobar'),
  ('trigger: borrador en aprobacion_sa -> confirmada: pone oc_emitida y etapa_desde = now()',
    pg_temp.estado($q$update public.compras set etapa = 'aprobacion_sa', etapa_desde = '2026-01-01' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ok'
    and pg_temp.estado($q$update public.compras set estado = 'confirmada' where id = '00000000-0000-4000-8054-000000000301'$q$) = 'ok'
    and pg_temp.q($q$select etapa = 'oc_emitida' and etapa_desde = now() and not sin_aprobacion from public.compras where id = pg_temp.id(301)$q$)),
  ('trigger: borrador -> cancelada pone desestimada y etapa_desde = now()',
    pg_temp.estado($q$update public.compras set estado = 'cancelada' where id = '00000000-0000-4000-8054-000000000303'$q$) = 'ok'
    and pg_temp.q($q$select etapa = 'desestimada' and etapa_desde = now() from public.compras where id = pg_temp.id(303)$q$)),
  ('trigger: confirmada -> cancelada conserva oc_emitida (cancelada despues de la OC); confirmada <-> recibida tambien',
    pg_temp.estado($q$update public.compras set estado = 'recibida' where id = '00000000-0000-4000-8054-000000000302'$q$) = 'ok'
    and pg_temp.estado($q$update public.compras set estado = 'cancelada' where id = '00000000-0000-4000-8054-000000000302'$q$) = 'ok'
    and pg_temp.cet(pg_temp.id(302)) = 'oc_emitida'),
  ('trigger: combinaciones incoherentes -> etapa_incoherente (pre-OC con OC, desestimada viva, oc_emitida en borrador, etapa fuera de catalogo)',
    pg_temp.mensaje($q$update public.compras set etapa = 'propuesta' where id = '00000000-0000-4000-8054-000000000302'$q$) = 'ET001 etapa_incoherente'
    and pg_temp.mensaje($q$update public.compras set etapa = 'desestimada' where id = '00000000-0000-4000-8054-000000000102'$q$) = 'ET001 etapa_incoherente'
    and pg_temp.mensaje($q$update public.compras set etapa = 'oc_emitida' where id = '00000000-0000-4000-8054-000000000101'$q$) = 'ET001 etapa_incoherente'
    and pg_temp.mensaje($q$update public.compras set etapa = 'zzz' where id = '00000000-0000-4000-8054-000000000101'$q$) = 'ET001 etapa_incoherente'
    and pg_temp.mensaje($q$update public.compras set estado = 'borrador' where id = '00000000-0000-4000-8054-000000000102'$q$) = 'ET001 etapa_incoherente');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Aprobadores designados
-- ---------------------------------------------------------------------------------------------------------------------
-- J1 (comprador) y X (comprador desactivado) son JPA; S1 (comprador) es SA; D (planner) es JPA y SA. T (comprador) es SA, para borrarlo.
insert into public.compra_aprobadores (paso, perfil_id) values
  ('jpa', pg_temp.id(6)), ('jpa', pg_temp.id(8)), ('sa', pg_temp.id(7)), ('jpa', pg_temp.id(9)), ('sa', pg_temp.id(9)), ('sa', pg_temp.id(10));
insert into r (caso, ok) values
  ('compra_aprobadores: la misma persona dos veces en el mismo paso -> 23505; en el otro paso si',
    pg_temp.estado($q$insert into public.compra_aprobadores (paso, perfil_id) values ('jpa', '00000000-0000-4000-8054-000000000006')$q$) = '23505'),
  ('compra_aprobadores: service_role reemplaza el conjunto de un paso (delete + insert)',
    pg_temp.estado($q$delete from public.compra_aprobadores where paso = 'sa' and perfil_id = '00000000-0000-4000-8054-000000000007'$q$, 'service_role') = 'ok'
    and pg_temp.estado($q$insert into public.compra_aprobadores (paso, perfil_id) values ('sa', '00000000-0000-4000-8054-000000000007')$q$, 'service_role') = 'ok'
    and pg_temp.q($q$select count(*) = 1 from public.compra_aprobadores where perfil_id = pg_temp.id(7)$q$));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Recorrido completo (C1 crea; propone; J1 aprueba JPA; S1 aprueba SA; P emite la OC)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.cab(dueno_prov text, lineas jsonb, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('proveedor_id', pg_temp.kk(dueno_prov), 'fecha_compra', to_char(pg_temp.m(-1), 'YYYY-MM-DD'), 'moneda', 'PEN', 'lineas', lineas) || extra $f$;
create or replace function pg_temp.lin(u integer, entregas jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'), 'marca_id', pg_temp.kk('alfa'),
                            'unidades', u, 'costo_unitario', 10, 'entregas', entregas) $f$;
create or replace function pg_temp.ent(o integer, u integer) returns jsonb language sql stable as $f$
  select jsonb_build_object('periodo', to_char(pg_temp.m(o), 'YYYY-MM-DD'), 'unidades', u) $f$;
-- Compra nueva de `dueno` con una línea de 100 u en k'+2; si `etapa` es pre-OC distinta de negociación, se pone directo (fixture).
create or replace function pg_temp.mk(dueno integer, etapa text default 'negociacion') returns uuid language plpgsql as $f$
declare v jsonb; c uuid;
begin
  v := pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lin(100, jsonb_build_array(pg_temp.ent(2, 100))))), pg_temp.act(dueno));
  c := (v ->> 'compra_id')::uuid;
  if c is null then
    raise exception 'mk: %', v;
  end if;
  if etapa <> 'negociacion' then
    update public.compras set etapa = mk.etapa where id = c;
  end if;
  return c;
end $f$;

insert into res values ('k1', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
  pg_temp.lin(100, jsonb_build_array(pg_temp.ent(2, 60), pg_temp.ent(3, 40))),
  pg_temp.lin(50, jsonb_build_array(pg_temp.ent(2, 50))))), pg_temp.act(4)));
insert into k values ('K1', (pg_temp.rk('k1') ->> 'compra_id')::uuid);
insert into r (caso, ok) values
  ('crear (C1): borrador en negociacion, respuesta con etapa, sin_aprobacion false, etapa_desde = now()',
    pg_temp.good('k1') and pg_temp.rk('k1') ->> 'etapa' = 'negociacion'
    and (select estado = 'borrador' and etapa = 'negociacion' and not sin_aprobacion and etapa_desde = now() from public.compras where id = pg_temp.kk('K1'))),
  ('crear: una fila crear (desde nulo, hacia negociacion) enlazada al evento crear, con el rol y el nombre del perfil, revision 0',
    (select x.accion = 'crear' and x.desde is null and x.hacia = 'negociacion' and x.revision = 0 and x.rol = 'comprador'
            and x.usuario_nombre = 'Humo 54 4' and x.perfil_id = pg_temp.id(4) and not x.sin_aprobacion
            and x.compra_evento_id = (select id from public.compra_eventos where compra_id = pg_temp.kk('K1') and accion = 'crear')
       from public.compra_etapa_cambios x where x.compra_id = pg_temp.kk('K1'))
    and pg_temp.nec(pg_temp.kk('K1')) = 1),
  ('R-27: la foto del evento crear lleva la etapa negociacion',
    (select despues ->> 'etapa' = 'negociacion' from public.compra_eventos where compra_id = pg_temp.kk('K1') and accion = 'crear'));

insert into res values ('k1_prop', pg_temp.r_ce(pg_temp.kk('K1'), 'proponer', pg_temp.act(4)));
insert into r (caso, ok) values
  ('proponer (C1, la suya): ok, propuesta, revision 1, etapa_anterior negociacion, estado borrador',
    pg_temp.good('k1_prop') and pg_temp.cet(pg_temp.kk('K1')) = 'propuesta' and pg_temp.crev(pg_temp.kk('K1')) = 1
    and pg_temp.rk('k1_prop') ->> 'etapa' = 'propuesta' and pg_temp.rk('k1_prop') ->> 'etapa_anterior' = 'negociacion'
    and pg_temp.rk('k1_prop') ->> 'estado' = 'borrador' and (pg_temp.rk('k1_prop') ->> 'revision')::integer = 1),
  ('proponer: un evento cambiar_etapa (resumen legible, motivo nulo) y una fila proponer con su id, la misma revision y el rol',
    (select e.accion = 'cambiar_etapa' and e.resumen = 'Enviada a aprobación por Humo 54 4' and e.motivo is null
            and (e.despues ->> 'revision')::integer = 1 from pg_temp.ultev(pg_temp.kk('K1')) e)
    and (select x.accion = 'proponer' and x.desde = 'negociacion' and x.hacia = 'propuesta' and x.revision = 1 and x.rol = 'comprador'
            and x.compra_evento_id = (pg_temp.ultev(pg_temp.kk('K1'))).id from pg_temp.ultec(pg_temp.kk('K1')) x)),
  ('R-27: antes y despues del cambio de etapa dicen la etapa anterior y la nueva; las demas claves de la foto no cambian de nombre',
    (select e.antes ->> 'etapa' = 'negociacion' and e.despues ->> 'etapa' = 'propuesta'
            and (select array_agg(x order by x) from jsonb_object_keys(e.despues) x)
              = array['asignaciones', 'entregas', 'estado', 'etapa', 'lineas', 'recepciones', 'repartos', 'revision', 'saldo_cerrado', 'viaje_id']
       from pg_temp.ultev(pg_temp.kk('K1')) e)),
  ('continuidad de la auditoria: el despues del evento crear es el antes del evento cambiar_etapa',
    (select e2.antes = e1.despues from public.compra_eventos e1, public.compra_eventos e2
      where e1.compra_id = pg_temp.kk('K1') and e1.accion = 'crear' and e2.compra_id = pg_temp.kk('K1') and e2.accion = 'cambiar_etapa'));

-- R-5 en propuesta: editar cabecera, agregar, editar y quitar linea -> en_aprobacion (dueño C1 y planner P), sin escribir.
insert into snap values ('k1_rev', pg_temp.crev(pg_temp.kk('K1'))::text), ('k1_ev', pg_temp.nev(pg_temp.kk('K1'))::text);
insert into res values
  ('r5_ec_c1', pg_temp.r_ec(pg_temp.kk('K1'), '{"referencia":"OTRA"}', null, pg_temp.act(4))),
  ('r5_ec_p', pg_temp.r_ec(pg_temp.kk('K1'), '{"referencia":"OTRA"}', 'motivo', pg_temp.act(2))),
  ('r5_gl_nueva', pg_temp.r_gl(pg_temp.kk('K1'), pg_temp.lin(10, jsonb_build_array(pg_temp.ent(2, 10))), null, pg_temp.act(4))),
  ('r5_gl_edit', pg_temp.r_gl(pg_temp.kk('K1'), pg_temp.lin(60, jsonb_build_array(pg_temp.ent(2, 60)))
                                 || jsonb_build_object('id', (select id from public.compra_lineas where compra_id = pg_temp.kk('K1') and unidades = 50)), null, pg_temp.act(2))),
  ('r5_ql', pg_temp.r_ql(pg_temp.kk('K1'), (select id from public.compra_lineas where compra_id = pg_temp.kk('K1') and unidades = 50), 'x', pg_temp.act(1)));
insert into r (caso, ok) values
  ('R-5: en propuesta editar_compra responde en_aprobacion (dueño y planner) con detalle.etapa',
    pg_temp.mot('r5_ec_c1') = 'en_aprobacion' and pg_temp.mot('r5_ec_p') = 'en_aprobacion'
    and pg_temp.rk('r5_ec_p') -> 'detalle' ->> 'etapa' = 'propuesta'),
  ('R-5: en propuesta guardar_linea (agregar y editar) y quitar_linea (admin) responden en_aprobacion',
    pg_temp.mot('r5_gl_nueva') = 'en_aprobacion' and pg_temp.mot('r5_gl_edit') = 'en_aprobacion' and pg_temp.mot('r5_ql') = 'en_aprobacion'),
  ('R-5: ninguno de los rechazos escribio (revision y eventos iguales)',
    pg_temp.crev(pg_temp.kk('K1'))::text = pg_temp.sn('k1_rev') and pg_temp.nev(pg_temp.kk('K1'))::text = pg_temp.sn('k1_ev')),
  ('R-5: la OC sigue abierta en propuesta (editar_oc_compra ok, no sube la revision)',
    (pg_temp.r_oc(pg_temp.kk('K1'), 'OC-H54-K1', pg_temp.act(4)) ->> 'ok')::boolean
    and pg_temp.q($q$select numero_oc = 'OC-H54-K1' from public.compras where id = pg_temp.kk('K1')$q$) and pg_temp.crev(pg_temp.kk('K1'))::text = pg_temp.sn('k1_rev'));

insert into res values
  ('k1_jpa_c1', pg_temp.r_ce(pg_temp.kk('K1'), 'aprobar_jpa', pg_temp.act(4))),
  ('k1_sa_antes', pg_temp.r_ce(pg_temp.kk('K1'), 'aprobar_sa', pg_temp.act(7))),
  ('k1_cf_prop', pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(2)));
insert into res values ('k1_jpa', pg_temp.r_ce(pg_temp.kk('K1'), 'aprobar_jpa', pg_temp.act(6)));
insert into r (caso, ok) values
  ('el dueño (C1) no aprueba sin estar designado (no_es_aprobador); aprobar_sa antes de JPA -> transicion_invalida; emitir OC en propuesta -> sin_aprobacion',
    pg_temp.mot('k1_jpa_c1') = 'no_es_aprobador' and pg_temp.mot('k1_sa_antes') = 'transicion_invalida'
    and pg_temp.rk('k1_sa_antes') -> 'detalle' = '{"etapa": "propuesta", "accion": "aprobar_sa"}'::jsonb
    and pg_temp.mot('k1_cf_prop') = 'sin_aprobacion' and pg_temp.rk('k1_cf_prop') -> 'detalle' ->> 'etapa' = 'propuesta'),
  ('aprobar_jpa (J1, comprador designado, compra ajena): ok, aprobacion_jpa, en_sustitucion false, fila aprobar_jpa con rol comprador',
    pg_temp.good('k1_jpa') and pg_temp.cet(pg_temp.kk('K1')) = 'aprobacion_jpa' and not (pg_temp.rk('k1_jpa') ->> 'en_sustitucion')::boolean
    and (select x.accion = 'aprobar_jpa' and x.desde = 'propuesta' and x.hacia = 'aprobacion_jpa' and not x.en_sustitucion
            and x.perfil_id = pg_temp.id(6) and x.rol = 'comprador' and x.motivo is null from pg_temp.ultec(pg_temp.kk('K1')) x)
    and (pg_temp.ultev(pg_temp.kk('K1'))).resumen = 'Aprobada como JPA por Humo 54 6');

insert into res values
  ('k1_sa_j1', pg_temp.r_ce(pg_temp.kk('K1'), 'aprobar_sa', pg_temp.act(6))),
  ('k1_cf_jpa', pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(2)));
insert into res values ('k1_sa', pg_temp.r_ce(pg_temp.kk('K1'), 'aprobar_sa', pg_temp.act(7)));
insert into r (caso, ok) values
  ('J1 (solo JPA) no aprueba SA: no_es_aprobador; emitir OC en aprobacion_jpa -> sin_aprobacion',
    pg_temp.mot('k1_sa_j1') = 'no_es_aprobador' and pg_temp.mot('k1_cf_jpa') = 'sin_aprobacion'),
  ('aprobar_sa (S1): ok, aprobacion_sa; resumen «Aprobada como SA por …»',
    pg_temp.good('k1_sa') and pg_temp.cet(pg_temp.kk('K1')) = 'aprobacion_sa'
    and (pg_temp.ultev(pg_temp.kk('K1'))).resumen = 'Aprobada como SA por Humo 54 7');

-- Emitir la OC: el comprador no (pregunta 6); sin numero de OC -> oc_requerida; con numero -> ok.
insert into res values ('k1_cf_c1', pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(4)));
select pg_temp.r_oc(pg_temp.kk('K1'), null, pg_temp.act(2));
insert into res values ('k1_cf_sin_oc', pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(2)));
select pg_temp.r_oc(pg_temp.kk('K1'), 'OC-H54-K1', pg_temp.act(2));
insert into snap values ('k1_rev_sa', pg_temp.crev(pg_temp.kk('K1'))::text);
insert into res values ('k1_cf', pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(2)));
insert into r (caso, ok) values
  ('emitir OC: el comprador recibe sin_permiso (pregunta 6); sin numero de OC guardado -> oc_requerida (R-14)',
    pg_temp.mot('k1_cf_c1') = 'sin_permiso' and pg_temp.mot('k1_cf_sin_oc') = 'oc_requerida'),
  ('emitir OC (planner, con OC): ok, confirmada en oc_emitida, respuesta con etapa y numero_oc, etapa_desde = now(), sin_aprobacion false',
    pg_temp.good('k1_cf') and pg_temp.rk('k1_cf') ->> 'etapa' = 'oc_emitida' and pg_temp.rk('k1_cf') ->> 'numero_oc' = 'OC-H54-K1'
    and (select estado = 'confirmada' and etapa = 'oc_emitida' and etapa_desde = now() and not sin_aprobacion and confirmada_por_id = pg_temp.id(2)
           from public.compras where id = pg_temp.kk('K1'))),
  ('emitir OC: evento confirmar (resumen «OC … emitida») y fila emitir_oc enlazada, sin_aprobacion false, revision = la de la compra',
    (select e.accion = 'confirmar' and e.resumen like 'OC OC-H54-K1 emitida: 2 linea(s), 150 u%' and e.despues ->> 'etapa' = 'oc_emitida'
            and e.antes ->> 'etapa' = 'aprobacion_sa' from pg_temp.ultev(pg_temp.kk('K1')) e)
    and (select x.accion = 'emitir_oc' and x.desde = 'aprobacion_sa' and x.hacia = 'oc_emitida' and not x.sin_aprobacion and x.rol = 'planner'
            and x.revision = pg_temp.crev(pg_temp.kk('K1')) and x.compra_evento_id = (pg_temp.ultev(pg_temp.kk('K1'))).id
       from pg_temp.ultec(pg_temp.kk('K1')) x)),
  ('R-12: el recorrido dejo una fila por cambio (crear, proponer, aprobar_jpa, aprobar_sa, emitir_oc), cada una con su evento y revision creciente',
    (select array_agg(accion order by revision) from public.compra_etapa_cambios where compra_id = pg_temp.kk('K1'))
      = array['crear', 'proponer', 'aprobar_jpa', 'aprobar_sa', 'emitir_oc']
    and not exists (select 1 from public.compra_etapa_cambios x left join public.compra_eventos e on e.id = x.compra_evento_id
                    where x.compra_id = pg_temp.kk('K1') and (e.id is null or e.compra_id <> x.compra_id))),
  ('con OC emitida: cambiar_etapa responde transicion_invalida para toda accion; confirmar otra vez -> ya_confirmada',
    pg_temp.r_ce(pg_temp.kk('K1'), 'devolver', pg_temp.act(1), 'x') ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ce(pg_temp.kk('K1'), 'desestimar', pg_temp.act(1), 'x') ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ce(pg_temp.kk('K1'), 'proponer', pg_temp.act(1)) ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_cf(pg_temp.kk('K1'), pg_temp.act(2)) ->> 'motivo' = 'ya_confirmada'),
  ('con OC emitida: editar vuelve a ser como hoy (pide motivo y lo acepta)',
    pg_temp.r_ec(pg_temp.kk('K1'), '{"referencia":"REF-K1"}', null, pg_temp.act(2)) ->> 'motivo' = 'motivo_requerido'
    and (pg_temp.r_ec(pg_temp.kk('K1'), '{"referencia":"REF-K1"}', 'ajuste', pg_temp.act(2)) ->> 'ok')::boolean);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Matriz de transiciones por rol y etapa (§3.1, R-2, R-7, R-9, R-10, R-29). Cada fila: compra nueva de `dueno` puesta en `etapa`,
--    `actor` intenta `accion`; esperado = ok o el motivo.
-- ---------------------------------------------------------------------------------------------------------------------
create temp table matriz (n serial, accion text, etapa text, dueno integer, actor integer, motivo text, sust boolean, esperado text);
insert into matriz (accion, etapa, dueno, actor, motivo, sust, esperado) values
  -- proponer (negociacion): dueño comprador, gestores; otro comprador y un aprobador comprador no
  ('proponer', 'negociacion', 4, 4, null, false, 'ok'),
  ('proponer', 'negociacion', 4, 5, null, false, 'solo_compra_propia'),
  ('proponer', 'negociacion', 4, 3, null, false, 'ok'),
  ('proponer', 'negociacion', 4, 2, null, false, 'ok'),
  ('proponer', 'negociacion', 4, 1, null, false, 'ok'),
  ('proponer', 'negociacion', 4, 6, null, false, 'solo_compra_propia'),
  ('proponer', 'negociacion', 4, 1, 'm', true, 'datos_invalidos'),
  ('proponer', 'negociacion', 4, 2, null, true, 'sin_permiso'),
  -- desestimar (en cada etapa pre-OC): dueño, gestores; otro comprador no; el aprobador designado comprador tampoco (R-29)
  ('desestimar', 'negociacion', 4, 4, 'no va', false, 'ok'),
  ('desestimar', 'propuesta', 4, 4, 'no va', false, 'ok'),
  ('desestimar', 'aprobacion_jpa', 4, 3, 'no va', false, 'ok'),
  ('desestimar', 'aprobacion_sa', 4, 2, 'no va', false, 'ok'),
  ('desestimar', 'propuesta', 4, 1, 'no va', false, 'ok'),
  ('desestimar', 'propuesta', 4, 5, 'no va', false, 'solo_compra_propia'),
  ('desestimar', 'propuesta', 4, 6, 'no va', false, 'sin_permiso'),
  ('desestimar', 'aprobacion_jpa', 4, 7, 'no va', false, 'sin_permiso'),
  ('desestimar', 'propuesta', 6, 6, 'no va', false, 'ok'),
  ('desestimar', 'propuesta', 4, 4, null, false, 'motivo_requerido'),
  -- devolver: dueño, gestores y el designado del paso PENDIENTE (JPA en propuesta, SA en aprobacion_jpa); nadie en aprobacion_sa por designación
  ('devolver', 'propuesta', 4, 4, 'falta talla', false, 'ok'),
  ('devolver', 'propuesta', 4, 5, 'falta talla', false, 'solo_compra_propia'),
  ('devolver', 'propuesta', 4, 3, 'falta talla', false, 'ok'),
  ('devolver', 'propuesta', 4, 2, 'falta talla', false, 'ok'),
  ('devolver', 'propuesta', 4, 1, 'falta talla', false, 'ok'),
  ('devolver', 'propuesta', 4, 6, 'precio alto', false, 'ok'),
  ('devolver', 'propuesta', 4, 7, 'precio alto', false, 'solo_compra_propia'),
  ('devolver', 'aprobacion_jpa', 4, 7, 'precio alto', false, 'ok'),
  ('devolver', 'aprobacion_jpa', 4, 6, 'precio alto', false, 'solo_compra_propia'),
  ('devolver', 'aprobacion_sa', 4, 7, 'precio alto', false, 'solo_compra_propia'),
  ('devolver', 'aprobacion_sa', 4, 4, 'precio alto', false, 'ok'),
  ('devolver', 'aprobacion_sa', 4, 9, 'precio alto', false, 'ok'),
  ('devolver', 'propuesta', 4, 6, null, false, 'motivo_requerido'),
  ('devolver', 'negociacion', 4, 4, 'x', false, 'transicion_invalida'),
  -- aprobar_jpa (propuesta): solo el designado JPA activo; el admin en sustitucion con motivo
  ('aprobar_jpa', 'propuesta', 4, 6, null, false, 'ok'),
  ('aprobar_jpa', 'propuesta', 4, 9, null, false, 'ok'),
  ('aprobar_jpa', 'propuesta', 4, 4, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 5, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 3, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 2, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 1, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 7, null, false, 'no_es_aprobador'),
  ('aprobar_jpa', 'propuesta', 4, 8, null, false, 'aprobador_inactivo'),
  ('aprobar_jpa', 'propuesta', 4, 1, 'JPA de vacaciones', true, 'ok'),
  ('aprobar_jpa', 'propuesta', 4, 1, null, true, 'motivo_requerido'),
  ('aprobar_jpa', 'propuesta', 4, 2, 'x', true, 'sin_permiso'),
  ('aprobar_jpa', 'propuesta', 4, 3, 'x', true, 'sin_permiso'),
  ('aprobar_jpa', 'propuesta', 6, 6, null, false, 'ok'),
  ('aprobar_jpa', 'negociacion', 4, 6, null, false, 'transicion_invalida'),
  ('aprobar_jpa', 'aprobacion_jpa', 4, 6, null, false, 'transicion_invalida'),
  -- aprobar_sa (aprobacion_jpa): solo el designado SA; el admin en sustitucion
  ('aprobar_sa', 'aprobacion_jpa', 4, 7, null, false, 'ok'),
  ('aprobar_sa', 'aprobacion_jpa', 4, 9, null, false, 'ok'),
  ('aprobar_sa', 'aprobacion_jpa', 4, 6, null, false, 'no_es_aprobador'),
  ('aprobar_sa', 'aprobacion_jpa', 4, 2, null, false, 'no_es_aprobador'),
  ('aprobar_sa', 'aprobacion_jpa', 4, 1, 'SA de viaje', true, 'ok'),
  ('aprobar_sa', 'propuesta', 4, 7, null, false, 'transicion_invalida'),
  ('aprobar_sa', 'aprobacion_sa', 4, 7, null, false, 'transicion_invalida'),
  -- proponer fuera de negociacion
  ('proponer', 'propuesta', 4, 4, null, false, 'transicion_invalida'),
  ('proponer', 'aprobacion_sa', 4, 2, null, false, 'transicion_invalida'),
  -- acciones fuera del catalogo
  ('emitir_oc', 'aprobacion_sa', 4, 2, null, false, 'datos_invalidos'),
  ('migracion', 'negociacion', 4, 1, null, false, 'datos_invalidos');

create or replace function pg_temp.caso_matriz(m matriz) returns text language plpgsql as $f$
declare c uuid; v jsonb;
begin
  c := pg_temp.mk(m.dueno, m.etapa);
  v := pg_temp.r_ce(c, m.accion, pg_temp.act(m.actor), m.motivo, m.sust);
  return case when coalesce((v ->> 'ok')::boolean, false) then 'ok' else coalesce(v ->> 'motivo', 'ERR ' || coalesce(v ->> 'msg', '?')) end;
end $f$;
create temp table matriz_res as select m.*, pg_temp.caso_matriz(m) as obtenido from matriz m order by m.n;
insert into r (caso, ok)
select format('matriz %s: %s desde %s por %s (compra de %s%s) -> %s', n, accion, etapa,
              case actor when 1 then 'A admin' when 2 then 'P planner' when 3 then 'G gerente' when 4 then 'C1' when 5 then 'C2'
                         when 6 then 'J1 (JPA, comprador)' when 7 then 'S1 (SA, comprador)' when 8 then 'X (JPA desactivado)' when 9 then 'D (JPA y SA, planner)' end,
              case dueno when 4 then 'C1' when 6 then 'J1' else dueno::text end,
              case when sust then ', sustitucion' else '' end, esperado),
  obtenido = esperado
from matriz_res order by n;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Desestimar, sustitución, cuatro ojos, devolver y concurrencia
-- ---------------------------------------------------------------------------------------------------------------------
-- Desestimar desde aprobacion_jpa con un motivo de 250 caracteres: cancelada, desestimada, motivo_cancelacion recortado a 200.
insert into k values ('DS', pg_temp.mk(4, 'aprobacion_jpa'));
select pg_temp.r_oc(pg_temp.kk('DS'), 'OC-H54-DS', pg_temp.act(4));
insert into res values ('ds', pg_temp.r_ce(pg_temp.kk('DS'), 'desestimar', pg_temp.act(4), repeat('m', 250)));
insert into r (caso, ok) values
  ('desestimar (C1, la suya, desde aprobacion_jpa): ok; estado cancelada, etapa desestimada, cancelada_*; motivo_cancelacion recortado a 200',
    pg_temp.good('ds') and pg_temp.rk('ds') ->> 'estado' = 'cancelada' and pg_temp.rk('ds') ->> 'etapa' = 'desestimada'
    and (select estado = 'cancelada' and etapa = 'desestimada' and cancelada_at = now() and cancelada_por_id = pg_temp.id(4)
            and cancelada_por_nombre = 'Humo 54 4' and motivo_cancelacion = repeat('m', 200) from public.compras where id = pg_temp.kk('DS'))),
  ('desestimar: el motivo completo (250) va al evento y a la fila; resumen «Desestimada por …»',
    (select e.motivo = repeat('m', 250) and e.resumen like 'Desestimada por Humo 54 4: mmm%' and e.despues ->> 'estado' = 'cancelada'
       from pg_temp.ultev(pg_temp.kk('DS')) e)
    and (select x.accion = 'desestimar' and x.desde = 'aprobacion_jpa' and x.hacia = 'desestimada' and x.motivo = repeat('m', 250)
       from pg_temp.ultec(pg_temp.kk('DS')) x)),
  ('R-3 desestimada terminal: ninguna accion la mueve, no se edita, no se emite, no se cancela',
    pg_temp.r_ce(pg_temp.kk('DS'), 'proponer', pg_temp.act(1)) ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ce(pg_temp.kk('DS'), 'desestimar', pg_temp.act(1), 'x') ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ce(pg_temp.kk('DS'), 'devolver', pg_temp.act(1), 'x') ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ec(pg_temp.kk('DS'), '{"nota":"x"}', 'x', pg_temp.act(1)) ->> 'motivo' = 'no_editable'
    and pg_temp.r_cf(pg_temp.kk('DS'), pg_temp.act(1)) ->> 'motivo' = 'no_editable'
    and pg_temp.r_cancel(pg_temp.kk('DS'), 'x', pg_temp.act(1)) ->> 'motivo' = 'no_editable'),
  ('R-3 desestimada libera su numero de OC: otra compra del mismo proveedor puede usarlo',
    (pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lin(10, jsonb_build_array(pg_temp.ent(2, 10)))), '{"numero_oc":"OC-H54-DS"}'), pg_temp.act(2)) ->> 'ok')::boolean),
  ('motivo de mas de 300 caracteres -> motivo_requerido',
    pg_temp.r_ce(pg_temp.mk(4, 'propuesta'), 'devolver', pg_temp.act(4), repeat('x', 301)) ->> 'motivo' = 'motivo_requerido');

-- Sustitución y cuatro ojos (R-8, R-9): A aprueba JPA en sustitución; A en sustitución no aprueba SA (mismo_aprobador); S1 sí.
insert into k values ('SU', pg_temp.mk(4, 'propuesta'));
insert into res values ('su_jpa', pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_jpa', pg_temp.act(1), 'JPA de vacaciones', true));
insert into res values ('su_sa_a', pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_sa', pg_temp.act(1), 'SA de viaje', true));
insert into r (caso, ok) values
  ('sustitucion: admin no designado aprueba JPA con motivo; fila en_sustitucion con motivo y rol admin; resumen «(en sustitución)»',
    pg_temp.good('su_jpa') and (pg_temp.rk('su_jpa') ->> 'en_sustitucion')::boolean
    and (select x.en_sustitucion and x.motivo = 'JPA de vacaciones' and x.rol = 'admin' from pg_temp.ultec(pg_temp.kk('SU')) x)
    and (pg_temp.ultev(pg_temp.kk('SU'))).resumen = 'Aprobada como JPA por Humo 54 1 (en sustitución)'
    and (pg_temp.ultev(pg_temp.kk('SU'))).motivo = 'JPA de vacaciones'),
  ('R-8: quien aprobo JPA no aprueba SA de la misma compra, tampoco en sustitucion (mismo_aprobador)',
    pg_temp.mot('su_sa_a') = 'mismo_aprobador' and pg_temp.cet(pg_temp.kk('SU')) = 'aprobacion_jpa');
insert into k values ('D2', pg_temp.mk(4, 'propuesta'));
insert into res values ('d2_jpa', pg_temp.r_ce(pg_temp.kk('D2'), 'aprobar_jpa', pg_temp.act(9)));
insert into res values ('d2_sa', pg_temp.r_ce(pg_temp.kk('D2'), 'aprobar_sa', pg_temp.act(9)));
insert into r (caso, ok) values
  ('R-8: D, designado en los dos pasos, aprueba JPA y luego no puede aprobar SA (mismo_aprobador)',
    pg_temp.good('d2_jpa') and pg_temp.mot('d2_sa') = 'mismo_aprobador');

-- R-6: devolver reinicia la ronda. En SU: S1 devuelve; vuelve a negociación; aprobar_sa ya no vale; nueva ronda con J1 como JPA; entonces el
-- admin SÍ puede aprobar SA en sustitución (su aprobación de JPA era de la ronda anterior).
insert into res values ('su_dev', pg_temp.r_ce(pg_temp.kk('SU'), 'devolver', pg_temp.act(7), 'precio fuera de objetivo'));
insert into r (caso, ok) values
  ('R-6 devolver (S1 desde aprobacion_jpa): negociacion; resumen «Devuelta a negociación por …: motivo»; las aprobaciones viejas quedan',
    pg_temp.good('su_dev') and pg_temp.cet(pg_temp.kk('SU')) = 'negociacion'
    and (pg_temp.ultev(pg_temp.kk('SU'))).resumen = 'Devuelta a negociación por Humo 54 7: precio fuera de objetivo'
    and (select x.accion = 'devolver' and x.desde = 'aprobacion_jpa' and x.hacia = 'negociacion' and x.motivo = 'precio fuera de objetivo'
       from pg_temp.ultec(pg_temp.kk('SU')) x)
    and pg_temp.nec(pg_temp.kk('SU'), 'aprobar_jpa') = 1),
  ('R-6: tras devolver, aprobar_sa y aprobar_jpa son transicion_invalida (hay que volver a proponer)',
    pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_sa', pg_temp.act(7)) ->> 'motivo' = 'transicion_invalida'
    and pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_jpa', pg_temp.act(6)) ->> 'motivo' = 'transicion_invalida'),
  ('R-5: de vuelta en negociacion el contenido se edita otra vez (C1, sin motivo)',
    (pg_temp.r_ec(pg_temp.kk('SU'), '{"referencia":"SU-2"}', null, pg_temp.act(4)) ->> 'ok')::boolean);
insert into res values ('su_prop2', pg_temp.r_ce(pg_temp.kk('SU'), 'proponer', pg_temp.act(4)));
insert into res values ('su_jpa2', pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_jpa', pg_temp.act(6)));
insert into res values ('su_sa2', pg_temp.r_ce(pg_temp.kk('SU'), 'aprobar_sa', pg_temp.act(1), 'SA de viaje', true));
insert into r (caso, ok) values
  ('R-6/R-8: en la ronda nueva JPA lo aprueba J1 y el admin si puede aprobar SA en sustitucion (los cuatro ojos miran la ronda vigente)',
    pg_temp.good('su_prop2') and pg_temp.good('su_jpa2') and pg_temp.good('su_sa2') and pg_temp.cet(pg_temp.kk('SU')) = 'aprobacion_sa'
    and pg_temp.nec(pg_temp.kk('SU'), 'aprobar_jpa') = 2 and pg_temp.nec(pg_temp.kk('SU'), 'aprobar_sa') = 1);

-- R-13: dos aprobaciones con la misma revisión: una gana, la otra compra_cambio; nunca dos aprobar_jpa seguidas.
insert into k values ('CC', pg_temp.mk(4, 'propuesta'));
insert into snap values ('cc_rev', pg_temp.crev(pg_temp.kk('CC'))::text);
insert into res values ('cc_1', pg_temp.r_ce(pg_temp.kk('CC'), 'aprobar_jpa', pg_temp.act(6), null, false, pg_temp.sn('cc_rev')::integer));
insert into res values ('cc_2', pg_temp.r_ce(pg_temp.kk('CC'), 'aprobar_jpa', pg_temp.act(9), null, false, pg_temp.sn('cc_rev')::integer));
insert into r (caso, ok) values
  ('R-13: dos aprobaciones JPA con la misma revision: la primera gana, la segunda compra_cambio; una sola fila aprobar_jpa',
    pg_temp.good('cc_1') and pg_temp.mot('cc_2') = 'compra_cambio' and pg_temp.nec(pg_temp.kk('CC'), 'aprobar_jpa') = 1),
  ('compra inexistente -> no_encontrada; actor sin perfil o con perfil inexistente -> sin_permiso; perfil desactivado no designado -> sin_permiso',
    pg_temp.r_ce(gen_random_uuid(), 'proponer', pg_temp.act(4), null, false, 0) ->> 'motivo' = 'no_encontrada'
    and pg_temp.r_ce(pg_temp.mk(4), 'proponer', '{"nombre":"anonimo"}'::jsonb) ->> 'motivo' = 'sin_permiso'
    and pg_temp.r_ce(pg_temp.mk(4), 'proponer', pg_temp.act(999)) ->> 'motivo' = 'sin_permiso'
    and pg_temp.r_ce(pg_temp.mk(8), 'proponer', pg_temp.act(8)) ->> 'motivo' = 'sin_permiso');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Proponer: sin_lineas y llegada_vencida (R-19)
-- ---------------------------------------------------------------------------------------------------------------------
insert into k values ('SL', pg_temp.mk(4));
select pg_temp.r_ql(pg_temp.kk('SL'), (select id from public.compra_lineas where compra_id = pg_temp.kk('SL')), null, pg_temp.act(4));
insert into res values ('sl', pg_temp.r_ce(pg_temp.kk('SL'), 'proponer', pg_temp.act(4)));
insert into res values ('lv_c', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
  pg_temp.lin(100, jsonb_build_array(pg_temp.ent(0, 30), pg_temp.ent(2, 70))))), pg_temp.act(4)));
insert into k values ('LV', (pg_temp.rk('lv_c') ->> 'compra_id')::uuid);
insert into res values ('lv', pg_temp.r_ce(pg_temp.kk('LV'), 'proponer', pg_temp.act(4)));
insert into r (caso, ok) values
  ('proponer una compra sin lineas activas -> sin_lineas',
    pg_temp.mot('sl') = 'sin_lineas' and pg_temp.cet(pg_temp.kk('SL')) = 'negociacion'),
  ('proponer con una entrega en un mes <= k prima -> llegada_vencida con k_prima y las entregas (linea y mes); en negociacion se pudo crear',
    pg_temp.good('lv_c') and pg_temp.mot('lv') = 'llegada_vencida'
    and pg_temp.rk('lv') -> 'detalle' ->> 'k_prima' = pg_temp.mt(0)
    and pg_temp.rk('lv') -> 'detalle' -> 'entregas'
      = jsonb_build_array(jsonb_build_object('linea_id', (select id from public.compra_lineas where compra_id = pg_temp.kk('LV')), 'periodo', pg_temp.mt(0)))
    and pg_temp.cet(pg_temp.kk('LV')) = 'negociacion');

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. cancelar_compra (usar_desestimar) y emitir con gerente y admin
-- ---------------------------------------------------------------------------------------------------------------------
insert into k values ('CA1', pg_temp.mk(4)), ('CA2', pg_temp.mk(4, 'aprobacion_sa'));
insert into r (caso, ok) values
  ('cancelar_compra antes de la OC -> usar_desestimar con detalle.etapa (negociacion y aprobacion_sa), sin escribir',
    pg_temp.r_cancel(pg_temp.kk('CA1'), 'x', pg_temp.act(2)) ->> 'motivo' = 'usar_desestimar'
    and pg_temp.r_cancel(pg_temp.kk('CA2'), 'x', pg_temp.act(2)) -> 'detalle' ->> 'etapa' = 'aprobacion_sa'
    and pg_temp.cest(pg_temp.kk('CA2')) = 'borrador' and pg_temp.crev(pg_temp.kk('CA2')) = 0);
select pg_temp.r_oc(pg_temp.kk('CA2'), 'OC-H54-CA2', pg_temp.act(3));
insert into res values ('ca2_cf', pg_temp.r_cf(pg_temp.kk('CA2'), pg_temp.act(3)));
insert into res values ('ca2_cancel', pg_temp.r_cancel(pg_temp.kk('CA2'), 'el proveedor no despacha', pg_temp.act(3)));
insert into r (caso, ok) values
  ('emitir OC con el gerente de compras (0053): ok; cancelar la OC emitida como hoy: cancelada que conserva la etapa oc_emitida',
    pg_temp.good('ca2_cf') and pg_temp.good('ca2_cancel')
    and (select estado = 'cancelada' and etapa = 'oc_emitida' from public.compras where id = pg_temp.kk('CA2'))
    and pg_temp.nec(pg_temp.kk('CA2'), 'emitir_oc') = 1 and pg_temp.nec(pg_temp.kk('CA2')) = 2);
insert into k values ('AD', pg_temp.mk(1, 'aprobacion_sa'));
select pg_temp.r_oc(pg_temp.kk('AD'), 'OC-H54-AD', pg_temp.act(1));
insert into r (caso, ok) values
  ('emitir OC con el admin: ok; la OC repetida para el proveedor la frena editar_oc_compra (oc_repetida)',
    (pg_temp.r_cf(pg_temp.kk('AD'), pg_temp.act(1)) ->> 'ok')::boolean
    and pg_temp.r_oc(pg_temp.mk(4, 'aprobacion_sa'), 'OC-H54-AD', pg_temp.act(2)) ->> 'motivo' = 'oc_repetida');

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. importar_compra (R-26)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.imp(ref text, clave text, extra jsonb default '{}'::jsonb) returns jsonb language sql stable as $f$
  select jsonb_build_object('proveedor_id', pg_temp.kk('taller'), 'referencia', ref, 'fecha_compra', to_char(pg_temp.m(-1), 'YYYY-MM-DD'),
    'estado', 'borrador', 'origen', 'comprador',
    'lineas', jsonb_build_array(jsonb_build_object('clave_importacion', clave, 'tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'),
      'marca_id', pg_temp.kk('alfa'), 'unidades', 40, 'entregas', jsonb_build_array(pg_temp.ent(2, 40))))) || extra $f$;
insert into snap values ('imp_ncomp', (select count(*)::text from public.compras));
insert into res values
  ('i_sin_estado', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1') - 'estado', pg_temp.act(1))),
  ('i_sin_origen', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1') - 'origen', pg_temp.act(1))),
  ('i_recibida', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"recibida","origen":"carga_inicial","motivo":"m"}'), pg_temp.act(1))),
  ('i_alta', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"comprador","motivo":"m"}'), pg_temp.act(1))),
  ('i_ci_p', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial","motivo":"m"}'), pg_temp.act(2))),
  ('i_ci_g', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial","motivo":"m"}'), pg_temp.act(3))),
  ('i_ci_c', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial","motivo":"m"}'), pg_temp.act(4))),
  ('i_ci_sin_motivo', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial"}'), pg_temp.act(1))),
  ('i_ci_motivo_largo', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', jsonb_build_object('estado', 'confirmada', 'origen', 'carga_inicial', 'motivo', repeat('m', 301))), pg_temp.act(1))),
  ('i_ci_sin_perfil', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial","motivo":"m"}'), '{"nombre":"x"}'::jsonb));
insert into r (caso, ok) values
  ('R-26 b: sin estado o sin origen -> datos_invalidos (ya no se suponen confirmada ni carga_inicial); estado recibida -> datos_invalidos',
    pg_temp.mot('i_sin_estado') = 'datos_invalidos' and pg_temp.mot('i_sin_origen') = 'datos_invalidos' and pg_temp.mot('i_recibida') = 'datos_invalidos'),
  ('R-26: confirmada sin origen carga_inicial -> alta_sin_borrador',
    pg_temp.mot('i_alta') = 'alta_sin_borrador'),
  ('R-26 b: carga inicial de planner, gerente, comprador o actor sin perfil -> solo_admin',
    pg_temp.mot('i_ci_p') = 'solo_admin' and pg_temp.mot('i_ci_g') = 'solo_admin' and pg_temp.mot('i_ci_c') = 'solo_admin'
    and pg_temp.mot('i_ci_sin_perfil') = 'solo_admin'),
  ('R-26 b: carga inicial del admin sin motivo o con mas de 300 -> motivo_requerido',
    pg_temp.mot('i_ci_sin_motivo') = 'motivo_requerido' and pg_temp.mot('i_ci_motivo_largo') = 'motivo_requerido'),
  ('R-26: ninguno de los rechazos creo compras',
    (select count(*)::text from public.compras) = pg_temp.sn('imp_ncomp'));
insert into res values ('i_ci', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|1', '{"estado":"confirmada","origen":"carga_inicial","motivo":"Compras de octubre ya hechas"}'), pg_temp.act(1)));
insert into k values ('ICI', (pg_temp.rk('i_ci') ->> 'compra_id')::uuid);
insert into r (caso, ok) values
  ('R-26 b: carga inicial del admin con motivo: crea la compra confirmada en oc_emitida con sin_aprobacion; respuesta con etapa',
    pg_temp.good('i_ci') and (pg_temp.rk('i_ci') ->> 'creada')::boolean and pg_temp.rk('i_ci') ->> 'etapa' = 'oc_emitida'
    and (select estado = 'confirmada' and etapa = 'oc_emitida' and sin_aprobacion and origen = 'carga_inicial' from public.compras where id = pg_temp.kk('ICI'))),
  ('R-26 b: el evento importar lleva el motivo y su resumen empieza con «Carga inicial sin aprobación»',
    (select motivo = 'Compras de octubre ya hechas' and resumen like 'Carga inicial sin aprobación. Importada: 1 linea(s) nueva(s), 40 u'
       from public.compra_eventos where compra_id = pg_temp.kk('ICI') and accion = 'importar')),
  ('R-26 b: fila importar hacia oc_emitida con sin_aprobacion = true, motivo, rol admin y el id del evento',
    (select x.accion = 'importar' and x.desde is null and x.hacia = 'oc_emitida' and x.sin_aprobacion and x.motivo = 'Compras de octubre ya hechas'
            and x.rol = 'admin' and x.compra_evento_id = (select id from public.compra_eventos where compra_id = pg_temp.kk('ICI') and accion = 'importar')
       from public.compra_etapa_cambios x where x.compra_id = pg_temp.kk('ICI'))
    and pg_temp.nec(pg_temp.kk('ICI')) = 1);
insert into res values ('i_nor', pg_temp.r_ic(pg_temp.imp('I-2', 'H54|I-2|1'), pg_temp.act(4)));
insert into k values ('INO', (pg_temp.rk('i_nor') ->> 'compra_id')::uuid);
insert into r (caso, ok) values
  ('importar normal (comprador): borrador en negociacion; fila importar sin sin_aprobacion ni motivo; evento sin «Carga inicial»',
    pg_temp.good('i_nor') and pg_temp.rk('i_nor') ->> 'etapa' = 'negociacion'
    and (select x.accion = 'importar' and x.hacia = 'negociacion' and not x.sin_aprobacion and x.motivo is null and x.rol = 'comprador'
       from public.compra_etapa_cambios x where x.compra_id = pg_temp.kk('INO'))
    and (select resumen = 'Importada: 1 linea(s) nueva(s), 40 u' and motivo is null from public.compra_eventos where compra_id = pg_temp.kk('INO'))
    and (select not sin_aprobacion from public.compras where id = pg_temp.kk('INO')));
insert into res values ('i_nor2', pg_temp.r_ic(pg_temp.imp('I-2', 'H54|I-2|2'), pg_temp.act(4)));
insert into r (caso, ok) values
  ('R-26 c: agregar lineas a una compra en negociacion: ok, revision + 1, sin fila nueva en el historial (la etapa no cambia)',
    pg_temp.good('i_nor2') and not (pg_temp.rk('i_nor2') ->> 'creada')::boolean and pg_temp.crev(pg_temp.kk('INO')) = 1
    and pg_temp.nec(pg_temp.kk('INO')) = 1);
select pg_temp.r_ce(pg_temp.kk('INO'), 'proponer', pg_temp.act(4));
insert into res values
  ('i_aprob_c', pg_temp.r_ic(pg_temp.imp('I-2', 'H54|I-2|3'), pg_temp.act(4))),
  ('i_aprob_a', pg_temp.r_ic(pg_temp.imp('I-2', 'H54|I-2|3'), pg_temp.act(1))),
  ('i_oc_c', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|2'), pg_temp.act(4))),
  ('i_oc_p', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|2'), pg_temp.act(2))),
  ('i_oc_ci', pg_temp.r_ic(pg_temp.imp('I-1', 'H54|I-1|2', '{"estado":"confirmada","origen":"carga_inicial","motivo":"m"}'), pg_temp.act(1)));
insert into r (caso, ok) values
  ('R-26 c / R-5: agregar a una compra en propuesta -> compra_en_aprobacion (comprador dueño y admin) con el numero y detalle.etapa',
    pg_temp.mot('i_aprob_c') = 'compra_en_aprobacion' and pg_temp.mot('i_aprob_a') = 'compra_en_aprobacion'
    and pg_temp.rk('i_aprob_a') ->> 'compra' = (select numero from public.compras where id = pg_temp.kk('INO'))
    and pg_temp.rk('i_aprob_a') -> 'detalle' ->> 'etapa' = 'propuesta'),
  ('R-26 c: agregar a una compra con OC emitida -> compra_con_oc para comprador, planner y la carga inicial del admin; nada escrito',
    pg_temp.mot('i_oc_c') = 'compra_con_oc' and pg_temp.mot('i_oc_p') = 'compra_con_oc' and pg_temp.mot('i_oc_ci') = 'compra_con_oc'
    and (select count(*) from public.compra_lineas where compra_id = pg_temp.kk('ICI')) = 1 and pg_temp.crev(pg_temp.kk('ICI')) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. reprogramar_compra_suelta, modo previa_oc (R-28)
-- ---------------------------------------------------------------------------------------------------------------------
-- RP: compra de C1 en aprobacion_jpa, línea de 100 u: 60 en k'+2 (suelta) y 40 en k'+3 (entera en un embarque).
insert into res values ('rp_c', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
  pg_temp.lin(100, jsonb_build_array(pg_temp.ent(2, 60), pg_temp.ent(3, 40))))), pg_temp.act(4)));
insert into k values ('RP', (pg_temp.rk('rp_c') ->> 'compra_id')::uuid);
insert into k select 'RPL', id from public.compra_lineas where compra_id = pg_temp.kk('RP');
insert into k select 'RPE2', id from public.compra_linea_entregas where linea_id = pg_temp.kk('RPL') and periodo = pg_temp.m(2);
insert into k select 'RPE3', id from public.compra_linea_entregas where linea_id = pg_temp.kk('RPL') and periodo = pg_temp.m(3);
insert into public.compra_embarques (codigo, nombre, fecha_llegada_estimada) values ('H54E1', 'Embarque H54', pg_temp.m(3) + 14);
insert into k select 'EMB', id from public.compra_embarques where codigo = 'H54E1';
insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, unidades) values (pg_temp.kk('RPE3'), pg_temp.kk('EMB'), 40);
update public.compras set etapa = 'aprobacion_jpa' where id = pg_temp.kk('RP');
create or replace function pg_temp.plan(c uuid, movs jsonb, per integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('compra_id', c, 'revision', (select revision from public.compras where id = c), 'periodo', pg_temp.mt(per),
    'k_prima', pg_temp.mt(0), 'motivo', 'El proveedor corre la produccion', 'causa', 'produccion', 'modo', 'previa_oc',
    'movimientos', movs, 'repartos', '[]'::jsonb) || extra $f$;
create or replace function pg_temp.mv(l uuid, e uuid, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('linea_id', l, 'entrega_id', e, 'unidades', u) $f$;
insert into res values
  ('rp_c2', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 60)), 4), pg_temp.act(5))),
  ('rp_vencida', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 60)), 0), pg_temp.act(4))),
  ('rp_sin_suelto', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE3'), 40)), 4), pg_temp.act(4))),
  ('rp_parcial', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 30)), 4), pg_temp.act(4))),
  ('rp_vacio', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), '[]'::jsonb, 4), pg_temp.act(4))),
  ('rp_modo', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 60)), 4, '{"modo":"otro"}'), pg_temp.act(4))),
  ('rp_sin_modo', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 60)), 4) - 'modo', pg_temp.act(2)));
insert into r (caso, ok) values
  ('R-28: un comprador con una compra ajena -> solo_compra_propia', pg_temp.mot('rp_c2') = 'solo_compra_propia'),
  ('R-28: destino <= k prima -> sigue_vencida', pg_temp.mot('rp_vencida') = 'sigue_vencida'),
  ('R-28: entrega entera en un embarque -> sin_suelto; sin movimientos -> sin_suelto',
    pg_temp.mot('rp_sin_suelto') = 'sin_suelto' and pg_temp.mot('rp_vacio') = 'sin_suelto'),
  ('R-28: mover solo parte de la parte suelta es un plan invalido (AG002); un modo desconocido tambien',
    pg_temp.rk('rp_parcial') ->> 'error' = 'AG002' and pg_temp.rk('rp_modo') ->> 'error' = 'AG002'),
  ('R-28: sin modo, un borrador sigue respondiendo no_editable (la ruta de hoy, intacta)', pg_temp.mot('rp_sin_modo') = 'no_editable'),
  ('R-28: ningun rechazo escribio (revision 0, entregas iguales)',
    pg_temp.crev(pg_temp.kk('RP')) = 0
    and (select string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo) from public.compra_linea_entregas where linea_id = pg_temp.kk('RPL'))
      = pg_temp.mt(2) || ':60,' || pg_temp.mt(3) || ':40');
insert into res values
  ('rp_ok', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('RP'), jsonb_build_array(pg_temp.mv(pg_temp.kk('RPL'), pg_temp.kk('RPE2'), 60)), 4,
     jsonb_build_object('entregas', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('RPL'), 'periodo', pg_temp.mt(4), 'unidades', 60)))), pg_temp.act(4)));
insert into r (caso, ok) values
  ('R-28: el dueño (C1) mueve la parte suelta entera de k+2 a k+4 en aprobacion_jpa: ok, modo previa_oc, la etapa NO cambia, revision + 1',
    pg_temp.good('rp_ok') and pg_temp.rk('rp_ok') ->> 'modo' = 'previa_oc' and pg_temp.rk('rp_ok') ->> 'etapa' = 'aprobacion_jpa'
    and pg_temp.cet(pg_temp.kk('RP')) = 'aprobacion_jpa' and pg_temp.crev(pg_temp.kk('RP')) = 1),
  ('R-28: las entregas quedan en k+3 (40, la del embarque, sin tocar) y k+4 (60); la linea sigue con 100 u',
    (select string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo) from public.compra_linea_entregas where linea_id = pg_temp.kk('RPL'))
      = pg_temp.mt(3) || ':40,' || pg_temp.mt(4) || ':60'
    and (select unidades from public.compra_lineas where id = pg_temp.kk('RPL')) = 100
    and (select unidades = 40 and entrega_id = pg_temp.kk('RPE3') from public.compra_entrega_asignaciones where embarque_id = pg_temp.kk('EMB'))),
  ('R-28: evento reprogramar_suelta con motivo y causa; ninguna fila nueva en el historial de etapas',
    (select accion = 'reprogramar_suelta' and motivo = 'El proveedor corre la produccion' and causa = 'produccion' from pg_temp.ultev(pg_temp.kk('RP')))
    and pg_temp.nec(pg_temp.kk('RP')) = 1);
-- Un lote (barrer_marca) en negociación sin reparto guardado se mueve sin repartos (desvío (f)); el planner puede mover cualquiera.
insert into res values ('lt_c', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
  jsonb_build_object('tipo', 'barrer_marca', 'marca_id', pg_temp.kk('beta'), 'unidades', 80, 'alcance', '{}'::jsonb,
                     'entregas', jsonb_build_array(pg_temp.ent(2, 80))))), pg_temp.act(4)));
insert into k values ('LT', (pg_temp.rk('lt_c') ->> 'compra_id')::uuid);
insert into k select 'LTL', id from public.compra_lineas where compra_id = pg_temp.kk('LT');
insert into res values ('lt_ok', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('LT'), jsonb_build_array(pg_temp.mv(pg_temp.kk('LTL'),
  (select id from public.compra_linea_entregas where linea_id = pg_temp.kk('LTL')), 80)), 3), pg_temp.act(2)));
insert into res values ('rp_oc', pg_temp.r_rs(pg_temp.plan(pg_temp.kk('K1'), jsonb_build_array(pg_temp.mv(
  (select id from public.compra_lineas where compra_id = pg_temp.kk('K1') and unidades = 50),
  (select e.id from public.compra_linea_entregas e join public.compra_lineas l on l.id = e.linea_id where l.compra_id = pg_temp.kk('K1') and l.unidades = 50), 50)), 4), pg_temp.act(2)));
insert into r (caso, ok) values
  ('R-28: un lote en negociacion sin reparto guardado se mueve (planner): ok, sin repartos, a k+3',
    pg_temp.good('lt_ok') and pg_temp.cet(pg_temp.kk('LT')) = 'negociacion'
    and (select count(*) = 1 and bool_and(periodo = pg_temp.m(3) and unidades = 80) from public.compra_linea_entregas where linea_id = pg_temp.kk('LTL'))
    and not exists (select 1 from public.compra_linea_repartos where linea_id = pg_temp.kk('LTL'))),
  ('R-28: modo previa_oc con una compra con OC emitida -> no_previa_oc', pg_temp.mot('rp_oc') = 'no_previa_oc');

-- ---------------------------------------------------------------------------------------------------------------------
-- 13. Historial inmutable (R-12) y cascada set null
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('R-12: service_role no actualiza, no borra ni vacia compra_etapa_cambios (sin privilegio: 42501)',
    pg_temp.estado($q$update public.compra_etapa_cambios set motivo = 'x'$q$, 'service_role') = '42501'
    and pg_temp.estado($q$delete from public.compra_etapa_cambios$q$, 'service_role') = '42501'
    and pg_temp.estado($q$truncate public.compra_etapa_cambios$q$, 'service_role') = '42501'),
  ('R-12: tampoco el dueño: update, delete y truncate los frena el trigger (inmutable)',
    pg_temp.mensaje($q$update public.compra_etapa_cambios set motivo = 'x'$q$) like '23001 compra_etapa_cambios es un registro inmutable%'
    and pg_temp.mensaje($q$delete from public.compra_etapa_cambios$q$) like '23001 compra_etapa_cambios es un registro inmutable%'
    and pg_temp.mensaje($q$truncate public.compra_etapa_cambios$q$) like '23001 compra_etapa_cambios es un registro inmutable%'),
  ('R-12: el trigger deja pasar solo el update que pone perfil_id en nulo (sin tocar nada mas)',
    pg_temp.mensaje($q$update public.compra_etapa_cambios set perfil_id = null, rol = 'otro' where perfil_id = '00000000-0000-4000-8054-000000000004'$q$)
      like '23001 %inmutable%');
insert into res values ('t_c', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lin(10, jsonb_build_array(pg_temp.ent(2, 10))))), pg_temp.act(10)));
insert into k values ('TC', (pg_temp.rk('t_c') ->> 'compra_id')::uuid);
insert into r (caso, ok) values
  ('borrar un usuario (auth.users -> perfiles): su designacion se borra en cascada y el historial queda con perfil_id nulo y el nombre copiado',
    pg_temp.estado($q$delete from auth.users where id = '00000000-0000-4000-8054-000000000010'$q$) = 'ok'
    and pg_temp.q($q$select not exists (select 1 from public.compra_aprobadores where perfil_id = pg_temp.id(10))$q$)
    and pg_temp.q($q$select perfil_id is null and usuario_nombre = 'Humo 54 10' and rol = 'comprador' from public.compra_etapa_cambios where compra_id = pg_temp.kk('TC')$q$));

-- ---------------------------------------------------------------------------------------------------------------------
-- 14. Invariantes finales
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('al final: toda compra con etapa coherente con su estado',
    not exists (select 1 from public.compras c where c.etapa is null or not (
        (c.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') and c.estado = 'borrador')
     or (c.etapa = 'oc_emitida' and c.estado in ('confirmada', 'recibida', 'cancelada'))
     or (c.etapa = 'desestimada' and c.estado = 'cancelada')))),
  ('al final: toda fila del historial que no es migracion apunta a un evento de su misma compra',
    not exists (select 1 from public.compra_etapa_cambios x left join public.compra_eventos e on e.id = x.compra_evento_id
                where x.accion <> 'migracion' and (e.id is null or e.compra_id <> x.compra_id))),
  ('al final: ninguna fila emitir_oc con sin_aprobacion; sin_aprobacion de compras solo en compras con OC emitida',
    not exists (select 1 from public.compra_etapa_cambios where accion = 'emitir_oc' and sin_aprobacion)
    and not exists (select 1 from public.compras where sin_aprobacion and etapa <> 'oc_emitida'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
