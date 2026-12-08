-- Humo SQL de la migración 0049 (M8 · 08g, captura manual, edición y confirmación de compras; versión propuesta 0.23.0 · M8 g):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura: las cinco funciones existen, `security invoker`, `search_path` vacío, `execute` solo para service_role (ni anon, ni
--     authenticated, ni PUBLIC), con comentario y sin `--` en el cuerpo; anon y authenticated reciben 42501;
--   * `crear_compra`: borrador a nombre del actor, origen comprador / intercompany_cd, entregas `manual`, repartos por entrega, evento
--     `crear`; motivos sin_lineas, max_lineas, oc_invalida, proveedor_inexistente, proveedor_inactivo, tipo_no_disponible, linea_invalida,
--     max_entregas, entregas_no_cuadran (suma y mes repetido), entrega_antes_de_compra, sin_reparto, oc_repetida (con el número de la otra
--     compra; una cancelada no bloquea; otro proveedor no choca); ATOMICIDAD (una FK rota en la segunda línea no deja ni la compra);
--   * `editar_compra`: regla restringido (C1 su borrador sí, el de C2 no, una confirmada no, aunque mande `restringido: false`),
--     compra_cambio sin escribir, sin_cambios, motivo_requerido, origen al cambiar de proveedor (carga_inicial se conserva),
--     proveedor_inactivo, oc_repetida al cambiar de proveedor, fecha_posterior_a_recepcion, entrega_antes_de_compra, no_editable;
--   * `guardar_linea`: agregar (descripcion y modelo), editar (conserva descripcion, modelo y clave_importacion), repartos nulos se
--     conservan y un arreglo los reemplaza, pasar a específica borra repartos, unidades_menores_que_recibidas, R8 (pendiente y vuelve a
--     confirmada), saldo_cerrado, entrega_asignada (mover y bajar) y subir una entrega asignada en el lugar (misma entrega, misma
--     asignación), sin_reparto en una confirmada, no_pertenece, linea_inactiva, motivo_requerido; atomicidad;
--   * `quitar_linea`: linea_con_recepciones, entrega_asignada, ultima_linea, motivo_requerido, desactiva sin borrar;
--   * `confirmar_compra`: sin_permiso (comprador), compra_cambio, sin_reparto (vacío y parcial), no_pertenece, exceso_sin_justificar,
--     confirma con justificación (repartos reemplazados, confirmada_*, justificacion_exceso, excede_tope_al_confirmar), ya_confirmada,
--     sin_lineas, no_editable;
--   * R7: cada escritura correcta deja EXACTAMENTE un evento con `antes`/`despues` que incluyen entregas; un rechazo no deja ninguno;
--   * ninguna función escribe `compra_entrega_asignaciones` y `agrupadores_desalineados()` sigue en 0 filas.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0049_compras_captura.sql`):
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh        (crea la base local con todas las migraciones, dos veces)
--   3. bash scripts/correr-humos.sh scripts/humo-0049.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
--
-- Las funciones se llaman con `set local role service_role` (la API corre con ese rol). Todo va dentro de UNA transacción que termina
-- en `rollback`: no deja nada escrito. Datos inventados (Proveedor Norte, Taller Lima Centro, marcas ALFA y BETA, perfiles A, P, C1, C2).
\set ON_ERROR_STOP off
\pset pager off
begin;

-- En Supabase `service_role` tiene BYPASSRLS; el rol de la base local no siempre (ver humo-0032).
alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0049_compras_captura.sql
\i supabase/migrations/0049_compras_captura.sql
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
create or replace function pg_temp.cid(n text) returns uuid language sql as $f$ select (v ->> 'compra_id')::uuid from res where res.k = $1 $f$;
create or replace function pg_temp.lid(n text) returns uuid language sql as $f$ select (v ->> 'linea_id')::uuid from res where res.k = $1 $f$;
create or replace function pg_temp.crev(c uuid) returns integer language sql as $f$ select revision from public.compras where id = c $f$;
create or replace function pg_temp.cest(c uuid) returns text language sql as $f$ select estado from public.compras where id = c $f$;
create or replace function pg_temp.nev(c uuid, acc text default null) returns integer language sql as $f$
  select count(*)::integer from public.compra_eventos where compra_id = c and (acc is null or accion = acc) $f$;
create or replace function pg_temp.nevtot() returns integer language sql as $f$ select count(*)::integer from public.compra_eventos $f$;
create or replace function pg_temp.ultev(c uuid) returns public.compra_eventos language sql as $f$
  select * from public.compra_eventos where compra_id = c
   order by coalesce((despues ->> 'revision')::integer, -1) desc, ctid desc limit 1 $f$;
-- (Último evento = el de revisión más alta; `created_at` es el mismo en toda la transacción y el `ctid` solo no basta: una fila nueva
-- puede ocupar el hueco de una insertada por una subtransacción deshecha. Se ajustó con la 0054, cuando el tamaño de las fotos cambió.)
create or replace function pg_temp.ents(l uuid) returns text language sql as $f$
  select coalesce(string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo), '') from public.compra_linea_entregas where linea_id = l $f$;
create or replace function pg_temp.nrep(l uuid) returns integer language sql as $f$
  select count(*)::integer from public.compra_linea_repartos where linea_id = l $f$;
create or replace function pg_temp.act(n integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Humo 49 ' || n) || extra $f$;
create or replace function pg_temp.ent(per text, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('periodo', per || '-01', 'unidades', u) $f$;

-- Devuelve el SQLSTATE del error que da `q`, o 'ok' si no falla. `como` es el rol con el que se corre (null = el dueño).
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

-- `ultev`: dentro de una sola transacción `created_at` (now()) es el mismo para todos los eventos; `compra_eventos` es solo inserción, así
-- que el orden físico (`ctid`) es el de inserción.
-- Llamadas con el rol de la API. Devuelven el jsonb de la función o { error, msg } si lanzó una excepción (y deshacen lo que hizo).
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
create or replace function pg_temp.r_ec(c uuid, rev integer, cambios jsonb, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.editar_compra(c, rev, cambios, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_gl(c uuid, rev integer, l jsonb, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.guardar_linea(c, rev, l, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_ql(c uuid, l uuid, rev integer, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.quitar_linea(c, l, rev, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_cf(c uuid, rev integer, rep jsonb, just text, exc jsonb, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.confirmar_compra(c, rev, rep, just, exc, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_desest(c uuid, rev integer, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cambiar_etapa_compra(c, rev, 'desestimar', motivo, false, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;
create or replace function pg_temp.r_cancel(c uuid, rev integer, motivo text, a jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.cancelar_compra(c, rev, motivo, a);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture: perfiles A (1), P (2), C1 (3), C2 (4); un nodo GML; marcas ALFA (específica) y BETA (al barrer) con su agrupación;
-- proveedores Norte (activo), Taller Lima Centro (intercompany) e Inactivo; un embarque de noviembre.
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  (pg_temp.id(1), 'h49a@example.invalid'), (pg_temp.id(2), 'h49p@example.invalid'),
  (pg_temp.id(3), 'h49c1@example.invalid'), (pg_temp.id(4), 'h49c2@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h49a@example.invalid', 'Humo 49 A', 'admin', true),
  (pg_temp.id(2), 'h49p@example.invalid', 'Humo 49 P', 'planner', true),
  (pg_temp.id(3), 'h49c1@example.invalid', 'Humo 49 C1', 'comprador', true),
  (pg_temp.id(4), 'h49c2@example.invalid', 'Humo 49 C2', 'comprador', true);
insert into public.generos (codigo, nombre) values ('H49H', 'HOMBRE H49');
insert into public.mundos (codigo, nombre) values ('H49U', 'URBANO H49');
insert into public.lineas (codigo, nombre, temporada) values ('H49D', 'DENIM H49', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H49H' and m.codigo = 'H49U' and l.codigo = 'H49D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H49AG', 'AGRUPACION H49');
insert into public.marcas (codigo, nombre, agrupacion_marca_id)
  select v.c, v.c, a.id from public.agrupaciones_marca a, (values ('H49ALFA'), ('H49BETA')) v(c) where a.codigo = 'H49AG';
insert into public.proveedores (nombre, es_intercompany, activo) values
  ('PROVEEDOR NORTE H49', false, true), ('TALLER LIMA CENTRO H49', true, true), ('PROVEEDOR INACTIVO H49', false, false);
insert into public.compra_embarques (codigo, nombre, fecha_llegada_estimada) values ('H49E1', 'Embarque H49 noviembre', date '2026-11-15');

insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H49D')
  union all select 'alfa', id from public.marcas where codigo = 'H49ALFA'
  union all select 'beta', id from public.marcas where codigo = 'H49BETA'
  union all select 'ag', id from public.agrupaciones_marca where codigo = 'H49AG'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H49'
  union all select 'taller', id from public.proveedores where nombre = 'TALLER LIMA CENTRO H49'
  union all select 'inactivo', id from public.proveedores where nombre = 'PROVEEDOR INACTIVO H49'
  union all select 'emb', id from public.compra_embarques where codigo = 'H49E1';

-- Líneas tipo, como las arma la API.
create or replace function pg_temp.lalfa(u integer, entregas jsonb, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'), 'marca_id', pg_temp.kk('alfa'),
                            'unidades', u, 'costo_unitario', 12.5, 'entregas', entregas) || extra $f$;
create or replace function pg_temp.rbeta(per text, u integer) returns jsonb language sql as $f$
  select jsonb_build_object('entrega_periodo', per || '-01', 'marca_id', pg_temp.kk('beta'), 'genero_mundo_linea_id', pg_temp.kk('gml'),
                            'unidades', u, 'reparto_version', 2, 'temporada', 'verano') $f$;
create or replace function pg_temp.lbeta(u integer, entregas jsonb, repartos jsonb, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', 'barrer_marca', 'marca_id', pg_temp.kk('beta'), 'unidades', u, 'entregas', entregas,
                            'alcance', '{}'::jsonb) || case when repartos is null then '{}'::jsonb else jsonb_build_object('repartos', repartos) end || extra $f$;
create or replace function pg_temp.cab(prov text, lineas jsonb, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('proveedor_id', pg_temp.kk(prov), 'fecha_compra', '2026-10-05', 'moneda', 'PEN', 'lineas', lineas) || extra $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
create temp table funcs5 (n text primary key);
insert into funcs5 values ('crear_compra'), ('editar_compra'), ('guardar_linea'), ('quitar_linea'), ('confirmar_compra');

insert into r (caso, ok) values
  ('registro: 0049_compras_captura queda una sola vez tras aplicar dos veces',
    (select count(*) from public.migraciones_aplicadas where nombre = '0049_compras_captura') = 1),
  ('las 5 funciones existen una sola vez, plpgsql, security invoker y search_path vacio',
    (select count(*) from pg_proc p join pg_language lg on lg.oid = p.prolang
      where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs5)
        and lg.lanname = 'plpgsql' and not p.prosecdef and 'search_path=""' = any (p.proconfig)) = 5
    and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs5)) = 5),
  ('las 5 funciones: execute solo para service_role (ni anon, ni authenticated, ni PUBLIC)',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs5)
       and has_function_privilege('service_role', p.oid, 'execute')
       and not has_function_privilege('anon', p.oid, 'execute')
       and not has_function_privilege('authenticated', p.oid, 'execute')
       and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)) = 5),
  ('las 5 funciones tienen comentario y ningun cuerpo lleva comentarios con dos guiones',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from funcs5)
       and obj_description(p.oid, 'pg_proc') like 'M8 08g (0049)%' and p.prosrc not like '%--%') = 5),
  ('firmas exactas (las que usa el backend)',
    to_regprocedure('public.crear_compra(jsonb, jsonb)') is not null
    and to_regprocedure('public.editar_compra(uuid, integer, jsonb, text, jsonb, text)') is not null
    and to_regprocedure('public.guardar_linea(uuid, integer, jsonb, text, jsonb, text)') is not null
    and to_regprocedure('public.quitar_linea(uuid, uuid, integer, text, jsonb, text)') is not null
    and to_regprocedure('public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text)') is not null),
  ('anon y authenticated reciben 42501 al llamar cada funcion',
    pg_temp.estado($q$select public.crear_compra('{}', '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.crear_compra('{}', '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.editar_compra(gen_random_uuid(), 0, '{}', null, '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.guardar_linea(gen_random_uuid(), 0, '{}', null, '{}')$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.quitar_linea(gen_random_uuid(), gen_random_uuid(), 0, null, '{}')$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.confirmar_compra(gen_random_uuid(), 0, '[]', null, '[]', '{}')$q$, 'anon') = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. crear_compra
-- ---------------------------------------------------------------------------------------------------------------------
create temp table base_c as select (select count(*) from public.compras) as compras, pg_temp.nevtot() as eventos;

-- Caso (a) de la ficha: P crea a Proveedor Norte ALFA 600 u en nov y BETA al barrer 1 000 u nov-dic (reparto solo de nov: borrador).
insert into res values ('a', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
    pg_temp.lalfa(600, jsonb_build_array(pg_temp.ent('2026-11', 600)), '{"descripcion":" Jean recto ","modelo":"JR-1"}'),
    pg_temp.lbeta(1000, jsonb_build_array(pg_temp.ent('2026-11', 600), pg_temp.ent('2026-12', 400)),
                  jsonb_build_array(pg_temp.rbeta('2026-11', 600)))
  ), '{"referencia":"REF-A","numero_oc":" OC-49 ","viaje_id":"00000000-0000-4000-8000-000000000999"}'), pg_temp.act(2)));
insert into k select 'cA', pg_temp.cid('a');
insert into k select 'lA1', (pg_temp.rk('a') -> 'lineas' ->> 0)::uuid;
insert into k select 'lA2', (pg_temp.rk('a') -> 'lineas' ->> 1)::uuid;

insert into r (caso, ok) values
  ('(a) crear: ok, borrador, revision 0, numero C-, origen comprador, a nombre de P, sin confirmada_*, viaje ignorado, OC recortada',
    pg_temp.good('a') and pg_temp.rk('a') ->> 'estado' = 'borrador' and (pg_temp.rk('a') ->> 'revision')::integer = 0
    and pg_temp.rk('a') ->> 'numero' like 'C-%'
    and (select origen = 'comprador' and perfil_id = pg_temp.id(2) and usuario_nombre = 'Humo 49 2' and updated_by_id = pg_temp.id(2)
            and confirmada_at is null and confirmada_por_id is null and viaje_id is null and numero_oc = 'OC-49'
            and referencia = 'REF-A' and moneda = 'PEN' and fecha_compra = date '2026-10-05'
         from public.compras where id = pg_temp.kk('cA'))),
  ('(a) crear: 2 lineas en orden, 3 entregas origen manual, 1 reparto, llegada = primera entrega, descripcion y modelo guardados',
    (select count(*) from public.compra_lineas where compra_id = pg_temp.kk('cA')) = 2
    and pg_temp.ents(pg_temp.kk('lA1')) = '2026-11:600' and pg_temp.ents(pg_temp.kk('lA2')) = '2026-11:600,2026-12:400'
    and (select count(*) from public.compra_linea_entregas e join public.compra_lineas l on l.id = e.linea_id
          where l.compra_id = pg_temp.kk('cA') and e.origen = 'manual') = 3
    and pg_temp.nrep(pg_temp.kk('lA1')) = 0 and pg_temp.nrep(pg_temp.kk('lA2')) = 1
    and (select descripcion = 'Jean recto' and modelo = 'JR-1' and llegada_periodo = date '2026-11-01' and tipo = 'especifica'
           and costo_unitario = 12.5 and tallas = 'ambas' and destino = 'cd' and clave_importacion is null
         from public.compra_lineas where id = pg_temp.kk('lA1'))
    and (select tipo = 'barrer_marca' and genero_mundo_linea_id is null and llegada_periodo = date '2026-11-01'
         from public.compra_lineas where id = pg_temp.kk('lA2'))),
  ('(a) crear: exactamente un evento crear, antes nulo, despues con lineas y entregas, autor P',
    pg_temp.nev(pg_temp.kk('cA')) = 1 and pg_temp.nev(pg_temp.kk('cA'), 'crear') = 1
    and (select antes is null and jsonb_array_length(despues -> 'lineas') = 2 and jsonb_array_length(despues -> 'entregas') = 3
           and perfil_id = pg_temp.id(2) and resumen like 'Compra creada en borrador%'
         from pg_temp.ultev(pg_temp.kk('cA')))),
  ('(a) la respuesta trae lineas = ids en el orden enviado',
    jsonb_array_length(pg_temp.rk('a') -> 'lineas') = 2);

insert into res values ('ic', pg_temp.r_cc(pg_temp.cab('taller', jsonb_build_array(pg_temp.lalfa(100, jsonb_build_array(pg_temp.ent('2026-11', 100))))), pg_temp.act(3, '{"restringido":true}')));
insert into k select 'cIC', pg_temp.cid('ic');
insert into r (caso, ok) values
  ('crear con proveedor intercompany: origen intercompany_cd; el comprador tambien crea (restringido no limita crear)',
    pg_temp.good('ic') and (select origen = 'intercompany_cd' and perfil_id = pg_temp.id(3) and estado = 'borrador'
                            from public.compras where id = pg_temp.kk('cIC')));

create temp table base_c2 as select (select count(*) from public.compras) as compras, pg_temp.nevtot() as eventos;
insert into res values
  ('c_sinl', pg_temp.r_cc(pg_temp.cab('norte', '[]'), pg_temp.act(2))),
  ('c_sinl2', pg_temp.r_cc(jsonb_build_object('proveedor_id', pg_temp.kk('norte'), 'fecha_compra', '2026-10-05'), pg_temp.act(2))),
  ('c_maxl', pg_temp.r_cc(pg_temp.cab('norte', (select jsonb_agg(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))) from generate_series(1, 51))), pg_temp.act(2))),
  ('c_ocinv', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))), jsonb_build_object('numero_oc', repeat('9', 41))), pg_temp.act(2))),
  ('c_provx', pg_temp.r_cc(jsonb_build_object('proveedor_id', pg_temp.id(777), 'fecha_compra', '2026-10-05', 'lineas', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))))), pg_temp.act(2))),
  ('c_provnull', pg_temp.r_cc(jsonb_build_object('fecha_compra', '2026-10-05', 'lineas', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))))), pg_temp.act(2))),
  ('c_provin', pg_temp.r_cc(pg_temp.cab('inactivo', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))))), pg_temp.act(2))),
  ('c_tipo', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))), jsonb_build_object('tipo', 'barrer_mezcla', 'unidades', 1, 'entregas', jsonb_build_array(pg_temp.ent('2026-11', 1))))), pg_temp.act(2))),
  ('c_inv_dos', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)), jsonb_build_object('agrupacion_marca_id', pg_temp.kk('ag'))))), pg_temp.act(2))),
  ('c_inv_sin_gml', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)), '{"genero_mundo_linea_id":null}'))), pg_temp.act(2))),
  ('c_inv_lote_gml', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lbeta(1, jsonb_build_array(pg_temp.ent('2026-11', 1)), null, jsonb_build_object('genero_mundo_linea_id', pg_temp.kk('gml'))))), pg_temp.act(2))),
  ('c_inv_u0', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(0, '[]'))), pg_temp.act(2))),
  ('c_maxe', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(25, (select jsonb_agg(pg_temp.ent(to_char(date '2026-11-01' + (g || ' month')::interval, 'YYYY-MM'), 1)) from generate_series(0, 24) g)))), pg_temp.act(2))),
  ('c_suma', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(600, jsonb_build_array(pg_temp.ent('2026-11', 300), pg_temp.ent('2026-12', 200))))), pg_temp.act(2))),
  ('c_sin_ent', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(600, '[]'))), pg_temp.act(2))),
  ('c_rep_mes', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(600, jsonb_build_array(pg_temp.ent('2026-11', 300), pg_temp.ent('2026-11', 300))))), pg_temp.act(2))),
  ('c_antes', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(600, jsonb_build_array(pg_temp.ent('2026-09', 600))))), pg_temp.act(2))),
  ('c_rep_sin_ent', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lbeta(100, jsonb_build_array(pg_temp.ent('2026-11', 100)), jsonb_build_array(pg_temp.rbeta('2027-01', 100))))), pg_temp.act(2))),
  ('c_fk', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(
      pg_temp.lalfa(10, jsonb_build_array(pg_temp.ent('2026-11', 10))),
      pg_temp.lalfa(10, jsonb_build_array(pg_temp.ent('2026-11', 10)), jsonb_build_object('marca_id', pg_temp.id(778))))), pg_temp.act(2))),
  ('c_oc_rep', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))), '{"numero_oc":"oc-49"}'), pg_temp.act(2)));

insert into r (caso, ok) values
  ('crear: sin_lineas (arreglo vacio y sin la clave)', pg_temp.mot('c_sinl') = 'sin_lineas' and pg_temp.mot('c_sinl2') = 'sin_lineas'),
  ('crear: max_lineas con 51 lineas', pg_temp.mot('c_maxl') = 'max_lineas'),
  ('crear: oc_invalida con una OC de 41 caracteres', pg_temp.mot('c_ocinv') = 'oc_invalida'),
  ('crear: proveedor_inexistente (id desconocido y sin id)', pg_temp.mot('c_provx') = 'proveedor_inexistente' and pg_temp.mot('c_provnull') = 'proveedor_inexistente'),
  ('crear: proveedor_inactivo', pg_temp.mot('c_provin') = 'proveedor_inactivo'),
  ('crear: tipo_no_disponible (barrer_mezcla) con detalle.linea = 1',
    pg_temp.mot('c_tipo') = 'tipo_no_disponible' and (pg_temp.rk('c_tipo') -> 'detalle' ->> 'linea')::integer = 1),
  ('crear: linea_invalida (especifica con marca y agrupacion, especifica sin GML, lote con GML, unidades 0)',
    pg_temp.mot('c_inv_dos') = 'linea_invalida' and pg_temp.mot('c_inv_sin_gml') = 'linea_invalida'
    and pg_temp.mot('c_inv_lote_gml') = 'linea_invalida' and pg_temp.mot('c_inv_u0') = 'linea_invalida'),
  ('crear: max_entregas con 25 entregas', pg_temp.mot('c_maxe') = 'max_entregas'),
  ('crear: entregas_no_cuadran (suma distinta, ninguna entrega, mes repetido con periodo_repetido)',
    pg_temp.mot('c_suma') = 'entregas_no_cuadran' and pg_temp.mot('c_sin_ent') = 'entregas_no_cuadran'
    and pg_temp.mot('c_rep_mes') = 'entregas_no_cuadran' and pg_temp.rk('c_rep_mes') -> 'detalle' ->> 'periodo_repetido' = '2026-11-01'),
  ('crear: entrega_antes_de_compra (entrega en sep con compra de oct)', pg_temp.mot('c_antes') = 'entrega_antes_de_compra'),
  ('crear: sin_reparto (reparto de un mes sin entrega)', pg_temp.mot('c_rep_sin_ent') = 'sin_reparto'),
  ('crear: ATOMICIDAD, una marca inexistente en la segunda linea lanza 23503 y no deja compra, lineas ni evento',
    pg_temp.rk('c_fk') ->> 'error' = '23503'),
  ('crear: oc_repetida (misma OC del mismo proveedor, otra capitalizacion) con el numero de la compra que ya la tiene',
    pg_temp.mot('c_oc_rep') = 'oc_repetida' and pg_temp.rk('c_oc_rep') ->> 'compra' = pg_temp.rk('a') ->> 'numero'
    and pg_temp.rk('c_oc_rep') -> 'detalle' ->> 'compra' = pg_temp.rk('a') ->> 'numero'),
  ('crear: ningun rechazo deja compra ni evento',
    (select count(*) from public.compras) = (select compras from base_c2) and pg_temp.nevtot() = (select eventos from base_c2));

insert into res values ('c_oc_otro', pg_temp.r_cc(pg_temp.cab('taller', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))), '{"numero_oc":"OC-49"}'), pg_temp.act(2)));
insert into k select 'cOC2', pg_temp.cid('c_oc_otro');
insert into r (caso, ok) values ('crear: la misma OC en OTRO proveedor no choca', pg_temp.good('c_oc_otro'));

-- Una compra cancelada libera su OC (R12).
insert into res values ('c_oc_x', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))), '{"numero_oc":"OC-CAN"}'), pg_temp.act(2)));
-- (Desde la 0054 un borrador no se cancela: se desestima con cambiar_etapa_compra, que también libera la OC; R-3 de 08h.)
insert into res values ('c_oc_x_can', pg_temp.r_desest(pg_temp.cid('c_oc_x'), 0, 'humo', pg_temp.act(2)));
insert into res values ('c_oc_x2', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1)))), '{"numero_oc":"OC-CAN"}'), pg_temp.act(2)));
insert into r (caso, ok) values
  ('crear: una compra cancelada no bloquea su OC', pg_temp.good('c_oc_x') and pg_temp.good('c_oc_x_can') and pg_temp.good('c_oc_x2'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. editar_compra
-- ---------------------------------------------------------------------------------------------------------------------
-- B1: borrador de C1; B2: borrador de C2.
insert into res values ('b1', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-11', 300))))), pg_temp.act(3, '{"restringido":true}')));
insert into res values ('b2', pg_temp.r_cc(pg_temp.cab('norte', jsonb_build_array(pg_temp.lalfa(200, jsonb_build_array(pg_temp.ent('2026-11', 200))))), pg_temp.act(4, '{"restringido":true}')));
insert into k select 'cB1', pg_temp.cid('b1');
insert into k select 'cB2', pg_temp.cid('b2');
insert into k select 'lB1', (pg_temp.rk('b1') -> 'lineas' ->> 0)::uuid;
insert into k select 'lB2', (pg_temp.rk('b2') -> 'lineas' ->> 0)::uuid;

insert into res values ('e_c1', pg_temp.r_ec(pg_temp.kk('cB1'), 0, '{"referencia":"REF-B1","nota":"  "}', null, pg_temp.act(3, '{"restringido":true}')));
insert into res values ('e_c1_otro', pg_temp.r_ec(pg_temp.kk('cB2'), 0, '{"referencia":"X"}', null, pg_temp.act(3, '{"restringido":true}')));
insert into res values ('e_c1_sinclave', pg_temp.r_ec(pg_temp.kk('cB2'), 0, '{"referencia":"X"}', null, pg_temp.act(3, '{"restringido":false}')));
insert into res values ('e_stale', pg_temp.r_ec(pg_temp.kk('cB1'), 0, '{"referencia":"OTRA"}', null, pg_temp.act(2)));
insert into res values ('e_sin', pg_temp.r_ec(pg_temp.kk('cB1'), 1, '{"referencia":"REF-B1","moneda":null}', null, pg_temp.act(2)));
insert into res values ('e_vacio', pg_temp.r_ec(pg_temp.kk('cB1'), 1, '{}', null, pg_temp.act(2)));
insert into r (caso, ok) values
  ('editar: C1 edita su borrador (sin motivo), revision 0 -> 1, referencia nueva, nota vacia queda nula, evento editar_cabecera',
    pg_temp.good('e_c1') and (pg_temp.rk('e_c1') ->> 'revision')::integer = 1 and pg_temp.crev(pg_temp.kk('cB1')) = 1
    and (select referencia = 'REF-B1' and nota is null and updated_by_id = pg_temp.id(3) from public.compras where id = pg_temp.kk('cB1'))
    and pg_temp.nev(pg_temp.kk('cB1'), 'editar_cabecera') = 1
    and (select motivo is null and resumen = 'Cabecera editada: referencia' and despues ? 'entregas' and antes ? 'entregas'
         from pg_temp.ultev(pg_temp.kk('cB1')))
    and pg_temp.rk('e_c1') -> 'cambios' = '["referencia"]'::jsonb and pg_temp.rk('e_c1') ->> 'estado_anterior' = 'borrador'),
  ('editar: C1 no edita el borrador de C2 (solo_borrador_propio), tampoco con restringido false (su perfil es comprador)',
    pg_temp.mot('e_c1_otro') = 'solo_borrador_propio' and pg_temp.mot('e_c1_sinclave') = 'solo_borrador_propio'
    and pg_temp.crev(pg_temp.kk('cB2')) = 0 and pg_temp.nev(pg_temp.kk('cB2')) = 1),
  ('editar: revision vieja -> compra_cambio sin escribir', pg_temp.mot('e_stale') = 'compra_cambio'
    and (select referencia from public.compras where id = pg_temp.kk('cB1')) = 'REF-B1' and pg_temp.nev(pg_temp.kk('cB1')) = 2),
  ('editar: sin_cambios (mismo valor; moneda nula se ignora) y con un objeto vacio',
    pg_temp.mot('e_sin') = 'sin_cambios' and pg_temp.mot('e_vacio') = 'sin_cambios' and pg_temp.crev(pg_temp.kk('cB1')) = 1);

-- Compra confirmada de carga inicial con recepciones: C-CONF (Norte, fecha 2026-09-10), línea 500 u (nov 300, dic 200) con 300 recibidas
-- en oct; otra línea 100 u nov sin recepciones; una línea de lote BETA 200 u con reparto completo.
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, referencia, confirmada_at, perfil_id, numero_oc)
  values (pg_temp.id(5001), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-09-10', 'H49-CONF', now(), pg_temp.id(1), 'OC-CONF');
insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo, costo_unitario, clave_importacion, huella_importacion, descripcion, modelo)
  values (pg_temp.id(5101), pg_temp.id(5001), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 500, date '2026-11-01', 10, 'NORTE|H49-CONF|1', 'h1', 'Desc importada', 'M-1'),
         (pg_temp.id(5102), pg_temp.id(5001), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 100, date '2026-11-01', 10, null, null, null, null);
insert into public.compra_lineas (id, compra_id, tipo, marca_id, unidades, llegada_periodo)
  values (pg_temp.id(5103), pg_temp.id(5001), 'barrer_marca', pg_temp.kk('beta'), 200, date '2026-11-01');
insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen) values
  (pg_temp.id(5101), date '2026-11-01', 300, 'importada'), (pg_temp.id(5101), date '2026-12-01', 200, 'importada'),
  (pg_temp.id(5102), date '2026-11-01', 100, 'importada'), (pg_temp.id(5103), date '2026-11-01', 200, 'importada');
insert into public.compra_linea_repartos (linea_id, entrega_id, marca_id, genero_mundo_linea_id, unidades)
  select pg_temp.id(5103), e.id, pg_temp.kk('beta'), pg_temp.kk('gml'), 200 from public.compra_linea_entregas e where e.linea_id = pg_temp.id(5103);
insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion)
  values (pg_temp.id(5101), date '2026-10-01', 300, date '2026-10-20');
select public.compra_recalcular_estado(pg_temp.id(5001));
insert into k values ('cConf', pg_temp.id(5001)), ('lC1', pg_temp.id(5101)), ('lC2', pg_temp.id(5102)), ('lC3', pg_temp.id(5103));

insert into res values ('e_conf_sinmot', pg_temp.r_ec(pg_temp.kk('cConf'), 0, '{"nota":"cambio"}', '  ', pg_temp.act(2)));
insert into res values ('e_conf_c1', pg_temp.r_ec(pg_temp.kk('cConf'), 0, '{"nota":"cambio"}', 'motivo', pg_temp.act(3)));
insert into res values ('e_fecha_rec', pg_temp.r_ec(pg_temp.kk('cConf'), 0, '{"fecha_compra":"2026-11-03"}', 'motivo', pg_temp.act(2)));
insert into res values ('e_fecha_ent', pg_temp.r_ec(pg_temp.kk('cB1'), 1, '{"fecha_compra":"2026-12-03"}', null, pg_temp.act(2)));
insert into res values ('e_provin', pg_temp.r_ec(pg_temp.kk('cConf'), 0, jsonb_build_object('proveedor_id', pg_temp.kk('inactivo')), 'motivo', pg_temp.act(2)));
insert into res values ('e_provx', pg_temp.r_ec(pg_temp.kk('cConf'), 0, jsonb_build_object('proveedor_id', pg_temp.id(779)), 'motivo', pg_temp.act(2)));
insert into res values ('e_conf_ok', pg_temp.r_ec(pg_temp.kk('cConf'), 0, jsonb_build_object('proveedor_id', pg_temp.kk('taller'), 'nota', 'pasa a Taller'), ' por OC ', pg_temp.act(2)));
insert into r (caso, ok) values
  ('editar: confirmada sin motivo -> motivo_requerido; comprador en confirmada -> solo_borrador_propio',
    pg_temp.mot('e_conf_sinmot') = 'motivo_requerido' and pg_temp.mot('e_conf_c1') = 'solo_borrador_propio'),
  ('editar: fecha_posterior_a_recepcion (recepcion de oct y fecha nueva en nov)', pg_temp.mot('e_fecha_rec') = 'fecha_posterior_a_recepcion'),
  ('editar: entrega_antes_de_compra (entrega de nov y fecha nueva en dic)', pg_temp.mot('e_fecha_ent') = 'entrega_antes_de_compra'),
  ('editar: proveedor_inactivo y proveedor_inexistente', pg_temp.mot('e_provin') = 'proveedor_inactivo' and pg_temp.mot('e_provx') = 'proveedor_inexistente'),
  ('editar: confirmada con motivo cambia de proveedor; origen carga_inicial se conserva; motivo recortado en el evento; estado confirmada',
    pg_temp.good('e_conf_ok') and (select proveedor_id = pg_temp.kk('taller') and origen = 'carga_inicial' and estado = 'confirmada'
                                    and revision = 1 from public.compras where id = pg_temp.kk('cConf'))
    and (select motivo = 'por OC' from pg_temp.ultev(pg_temp.kk('cConf')))
    and pg_temp.rk('e_conf_ok') -> 'cambios' = '["proveedor_id", "nota"]'::jsonb);

-- Origen al cambiar de proveedor en una compra del comprador: Norte -> Taller (intercompany) -> Norte.
insert into res values ('e_ic1', pg_temp.r_ec(pg_temp.kk('cB1'), 1, jsonb_build_object('proveedor_id', pg_temp.kk('taller')), null, pg_temp.act(3)));
insert into r (caso, ok) values ('editar: comprador -> intercompany_cd al pasar a un proveedor intercompany',
  pg_temp.good('e_ic1') and (select origen from public.compras where id = pg_temp.kk('cB1')) = 'intercompany_cd');
insert into res values ('e_ic2', pg_temp.r_ec(pg_temp.kk('cB1'), 2, jsonb_build_object('proveedor_id', pg_temp.kk('norte')), null, pg_temp.act(3)));
insert into r (caso, ok) values ('editar: intercompany_cd -> comprador al volver a Norte',
  pg_temp.good('e_ic2') and (select origen from public.compras where id = pg_temp.kk('cB1')) = 'comprador');

-- OC repetida al cambiar de proveedor: cOC2 (Taller, OC-49) pasa a Norte, donde cA ya tiene OC-49.
insert into res values ('e_oc', pg_temp.r_ec(pg_temp.kk('cOC2'), 0, jsonb_build_object('proveedor_id', pg_temp.kk('norte')), null, pg_temp.act(2)));
insert into r (caso, ok) values ('editar: oc_repetida al cambiar de proveedor, con el numero de la otra compra, sin escribir',
  pg_temp.mot('e_oc') = 'oc_repetida' and pg_temp.rk('e_oc') ->> 'compra' = pg_temp.rk('a') ->> 'numero'
  and (select proveedor_id from public.compras where id = pg_temp.kk('cOC2')) = pg_temp.kk('taller') and pg_temp.crev(pg_temp.kk('cOC2')) = 0
  and pg_temp.nev(pg_temp.kk('cOC2')) = 1);

-- Cancelada: no_editable en las cinco funciones.
insert into res values
  ('x_ec', pg_temp.r_ec(pg_temp.cid('c_oc_x'), 1, '{"nota":"x"}', 'm', pg_temp.act(2))),
  ('x_gl', pg_temp.r_gl(pg_temp.cid('c_oc_x'), 1, pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))), 'm', pg_temp.act(2))),
  ('x_ql', pg_temp.r_ql(pg_temp.cid('c_oc_x'), (select id from public.compra_lineas where compra_id = pg_temp.cid('c_oc_x')), 1, 'm', pg_temp.act(2))),
  ('x_cf', pg_temp.r_cf(pg_temp.cid('c_oc_x'), 1, '[]', null, '[]', pg_temp.act(2)));
insert into r (caso, ok) values ('cancelada es inmutable: no_editable en editar, guardar, quitar y confirmar (R5)',
  pg_temp.mot('x_ec') = 'no_editable' and pg_temp.mot('x_gl') = 'no_editable' and pg_temp.mot('x_ql') = 'no_editable' and pg_temp.mot('x_cf') = 'no_editable');
insert into res values ('x_noenc', pg_temp.r_ec(pg_temp.id(780), 0, '{"nota":"x"}', 'm', pg_temp.act(2)));
insert into r (caso, ok) values ('no_encontrada con una compra inexistente', pg_temp.mot('x_noenc') = 'no_encontrada');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. guardar_linea
-- ---------------------------------------------------------------------------------------------------------------------
-- Agregar a un borrador (B1, revision 3) por P.
insert into res values ('g_add', pg_temp.r_gl(pg_temp.kk('cB1'), 3,
  pg_temp.lalfa(120, jsonb_build_array(pg_temp.ent('2026-12', 120)), '{"descripcion":"Polo","modelo":"P-9","avisos":[{"codigo":"x"}]}'), null, pg_temp.act(2)));
insert into k select 'lB1b', pg_temp.lid('g_add');
insert into r (caso, ok) values
  ('guardar (agregar): ok, linea_id, revision 4, descripcion y modelo, entrega manual, evento agregar_linea con linea_id',
    pg_temp.good('g_add') and (pg_temp.rk('g_add') ->> 'revision')::integer = 4
    and (select descripcion = 'Polo' and modelo = 'P-9' and compra_id = pg_temp.kk('cB1') and activo and avisos = '[{"codigo":"x"}]'::jsonb
         from public.compra_lineas where id = pg_temp.kk('lB1b'))
    and pg_temp.ents(pg_temp.kk('lB1b')) = '2026-12:120'
    and (select accion = 'agregar_linea' and linea_id = pg_temp.kk('lB1b') from pg_temp.ultev(pg_temp.kk('cB1'))));

-- Editar en borrador: partir en dos entregas, cambiar costo; descripcion y modelo NO cambian aunque vengan.
insert into res values ('g_ed', pg_temp.r_gl(pg_temp.kk('cB1'), 4,
  pg_temp.lalfa(120, jsonb_build_array(pg_temp.ent('2027-01', 60), pg_temp.ent('2027-02', 60)),
                jsonb_build_object('id', pg_temp.kk('lB1b'), 'costo_unitario', 20, 'descripcion', 'NO', 'modelo', 'NO')), null, pg_temp.act(3)));
insert into r (caso, ok) values
  ('guardar (editar borrador): entregas reemplazadas (dic se borra, ene y feb nuevas), costo nuevo, llegada ene, descripcion/modelo/avisos intactos',
    pg_temp.good('g_ed') and pg_temp.ents(pg_temp.kk('lB1b')) = '2027-01:60,2027-02:60'
    and (select costo_unitario = 20 and descripcion = 'Polo' and modelo = 'P-9' and llegada_periodo = date '2027-01-01'
           and avisos = '[{"codigo":"x"}]'::jsonb from public.compra_lineas where id = pg_temp.kk('lB1b'))
    and (select accion = 'editar_linea' and linea_id = pg_temp.kk('lB1b') from pg_temp.ultev(pg_temp.kk('cB1'))));

insert into res values
  ('g_nopert', pg_temp.r_gl(pg_temp.kk('cB1'), 5, pg_temp.lalfa(200, jsonb_build_array(pg_temp.ent('2026-11', 200)), jsonb_build_object('id', pg_temp.kk('lB2'))), null, pg_temp.act(2))),
  ('g_c2', pg_temp.r_gl(pg_temp.kk('cB1'), 5, pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))), null, pg_temp.act(4))),
  ('g_stale', pg_temp.r_gl(pg_temp.kk('cB1'), 4, pg_temp.lalfa(1, jsonb_build_array(pg_temp.ent('2026-11', 1))), null, pg_temp.act(2))),
  ('g_fk', pg_temp.r_gl(pg_temp.kk('cB1'), 5, pg_temp.lalfa(120, jsonb_build_array(pg_temp.ent('2027-03', 120)),
      jsonb_build_object('id', pg_temp.kk('lB1b'), 'genero_mundo_linea_id', pg_temp.id(781))), null, pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar: no_pertenece con la linea de otra compra (ids cruzados)', pg_temp.mot('g_nopert') = 'no_pertenece'),
  ('guardar: C2 en el borrador de C1 -> solo_borrador_propio', pg_temp.mot('g_c2') = 'solo_borrador_propio'),
  ('guardar: revision vieja -> compra_cambio', pg_temp.mot('g_stale') = 'compra_cambio'),
  ('guardar: ATOMICIDAD, un GML inexistente lanza 23503 y no cambia ni la linea, ni sus entregas, ni la revision, ni deja evento',
    pg_temp.rk('g_fk') ->> 'error' = '23503' and pg_temp.ents(pg_temp.kk('lB1b')) = '2027-01:60,2027-02:60'
    and pg_temp.crev(pg_temp.kk('cB1')) = 5 and pg_temp.nev(pg_temp.kk('cB1')) = 6);

-- Caso (d): C-CONF (revision 1), línea lC1 500 u con 300 recibidas.
insert into res values ('g_menos', pg_temp.r_gl(pg_temp.kk('cConf'), 1,
  pg_temp.lalfa(200, jsonb_build_array(pg_temp.ent('2026-11', 200)), jsonb_build_object('id', pg_temp.kk('lC1'))), 'baja', pg_temp.act(2)));
insert into res values ('g_sinmot', pg_temp.r_gl(pg_temp.kk('cConf'), 1,
  pg_temp.lalfa(400, jsonb_build_array(pg_temp.ent('2026-11', 300), pg_temp.ent('2026-12', 100)), jsonb_build_object('id', pg_temp.kk('lC1'))), null, pg_temp.act(2)));
insert into res values ('g_400', pg_temp.r_gl(pg_temp.kk('cConf'), 1,
  pg_temp.lalfa(400, jsonb_build_array(pg_temp.ent('2026-11', 300), pg_temp.ent('2026-12', 100)), jsonb_build_object('id', pg_temp.kk('lC1'))), 'ajuste proveedor', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar (d): bajar a 200 con 300 recibidas -> unidades_menores_que_recibidas con detalle.recibidas',
    pg_temp.mot('g_menos') = 'unidades_menores_que_recibidas' and (pg_temp.rk('g_menos') -> 'detalle' ->> 'recibidas')::integer = 300),
  ('guardar (d): confirmada sin motivo -> motivo_requerido', pg_temp.mot('g_sinmot') = 'motivo_requerido'),
  ('guardar (d): bajar a 400 con motivo -> pendiente 100, sigue confirmada, dic en el lugar (mismo id), conserva clave, huella, descripcion y modelo',
    pg_temp.good('g_400') and pg_temp.cest(pg_temp.kk('cConf')) = 'confirmada'
    and (select unidades - unidades_recibidas = 100 and clave_importacion = 'NORTE|H49-CONF|1' and huella_importacion = 'h1'
           and descripcion = 'Desc importada' and modelo = 'M-1' from public.compra_lineas where id = pg_temp.kk('lC1'))
    and pg_temp.ents(pg_temp.kk('lC1')) = '2026-11:300,2026-12:100'
    and (select count(*) from public.compra_linea_entregas where linea_id = pg_temp.kk('lC1') and origen = 'importada') = 2
    and (select motivo = 'ajuste proveedor' from pg_temp.ultev(pg_temp.kk('cConf'))));

-- Lote en una confirmada (revision 2): editar unidades sin repartos -> sin_reparto; con repartos que suman -> ok; null conserva.
insert into res values ('g_lote_sin', pg_temp.r_gl(pg_temp.kk('cConf'), 2,
  pg_temp.lbeta(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), null, jsonb_build_object('id', pg_temp.kk('lC3'))), 'm', pg_temp.act(2)));
insert into res values ('g_lote_parcial', pg_temp.r_gl(pg_temp.kk('cConf'), 2,
  pg_temp.lbeta(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), jsonb_build_array(pg_temp.rbeta('2026-11', 250)), jsonb_build_object('id', pg_temp.kk('lC3'))), 'm', pg_temp.act(2)));
insert into res values ('g_lote_add_sin', pg_temp.r_gl(pg_temp.kk('cConf'), 2,
  pg_temp.lbeta(50, jsonb_build_array(pg_temp.ent('2026-11', 50)), '[]'), 'm', pg_temp.act(2)));
insert into res values ('g_lote_nota', pg_temp.r_gl(pg_temp.kk('cConf'), 2,
  pg_temp.lbeta(200, jsonb_build_array(pg_temp.ent('2026-11', 200)), null, jsonb_build_object('id', pg_temp.kk('lC3'), 'nota', 'solo nota')), 'm', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar: lote en confirmada que cambia unidades sin repartos, con repartos que no suman o agregado sin repartos -> sin_reparto (D-08g-3)',
    pg_temp.mot('g_lote_sin') = 'sin_reparto' and pg_temp.mot('g_lote_parcial') = 'sin_reparto' and pg_temp.mot('g_lote_add_sin') = 'sin_reparto'),
  ('guardar: lote con repartos nulos y mismas entregas conserva el reparto guardado (R10)',
    pg_temp.good('g_lote_nota') and pg_temp.nrep(pg_temp.kk('lC3')) = 1
    and (select nota from public.compra_lineas where id = pg_temp.kk('lC3')) = 'solo nota');
insert into res values ('g_lote_ok', pg_temp.r_gl(pg_temp.kk('cConf'), 3,
  pg_temp.lbeta(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), jsonb_build_array(pg_temp.rbeta('2026-11', 180), pg_temp.rbeta('2026-11', 120) || jsonb_build_object('marca_id', pg_temp.kk('alfa'))),
                jsonb_build_object('id', pg_temp.kk('lC3'))), 'm', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar: lote con repartos que suman reemplaza el reparto (2 filas, 300 u)',
    pg_temp.good('g_lote_ok') and pg_temp.nrep(pg_temp.kk('lC3')) = 2
    and (select sum(unidades) from public.compra_linea_repartos where linea_id = pg_temp.kk('lC3')) = 300);
insert into res values ('g_a_esp', pg_temp.r_gl(pg_temp.kk('cConf'), 4,
  pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), jsonb_build_object('id', pg_temp.kk('lC3'))), 'pasa a especifica', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar: un lote que pasa a especifica pierde sus repartos y su alcance',
    pg_temp.good('g_a_esp') and pg_temp.nrep(pg_temp.kk('lC3')) = 0
    and (select tipo = 'especifica' and alcance = '{}'::jsonb and genero_mundo_linea_id = pg_temp.kk('gml') from public.compra_lineas where id = pg_temp.kk('lC3')));

-- Caso (e): lC2 (100 u nov) se sube a 300 u nov y su entrega se asigna al embarque H49E1 (300 u). C-CONF revision 5.
insert into res values ('g_lc2', pg_temp.r_gl(pg_temp.kk('cConf'), 5,
  pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), jsonb_build_object('id', pg_temp.kk('lC2'))), 'sube', pg_temp.act(2)));
insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, unidades)
  select e.id, pg_temp.kk('emb'), 300 from public.compra_linea_entregas e where e.linea_id = pg_temp.kk('lC2');
create temp table asig0 as
  select a.id as asig, a.entrega_id, (select count(*) from public.compra_entrega_asignaciones) as total,
         (select count(*) from public.agrupadores_desalineados()) as desal
  from public.compra_entrega_asignaciones a join public.compra_linea_entregas e on e.id = a.entrega_id where e.linea_id = pg_temp.kk('lC2');

insert into res values ('g_mover', pg_temp.r_gl(pg_temp.kk('cConf'), 6,
  pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-12', 300)), jsonb_build_object('id', pg_temp.kk('lC2'))), 'mover', pg_temp.act(2)));
insert into res values ('g_bajar', pg_temp.r_gl(pg_temp.kk('cConf'), 6,
  pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-11', 200), pg_temp.ent('2026-12', 100)), jsonb_build_object('id', pg_temp.kk('lC2'))), 'bajar', pg_temp.act(2)));
insert into res values ('g_subir', pg_temp.r_gl(pg_temp.kk('cConf'), 6,
  pg_temp.lalfa(450, jsonb_build_array(pg_temp.ent('2026-11', 400), pg_temp.ent('2026-12', 50)), jsonb_build_object('id', pg_temp.kk('lC2'), 'costo_unitario', 11)), 'subir', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar (e): mover a dic una entrega asignada -> entrega_asignada con detalle { periodo, asignadas, embarque }',
    pg_temp.good('g_lc2') and pg_temp.mot('g_mover') = 'entrega_asignada'
    and pg_temp.rk('g_mover') -> 'detalle' = jsonb_build_object('periodo', '2026-11-01', 'asignadas', 300, 'embarque', 'H49E1')),
  ('guardar (e): bajar la entrega asignada por debajo de lo asignado -> entrega_asignada', pg_temp.mot('g_bajar') = 'entrega_asignada'),
  ('guardar (e): subir nov a 400 y agregar dic pasa; la entrega de nov es la MISMA fila y la asignacion sigue igual',
    pg_temp.good('g_subir') and pg_temp.ents(pg_temp.kk('lC2')) = '2026-11:400,2026-12:50'
    and exists (select 1 from public.compra_entrega_asignaciones a join asig0 on asig0.asig = a.id
                where a.entrega_id = asig0.entrega_id and a.unidades = 300)
    and (select periodo from public.compra_linea_entregas where id = (select entrega_id from asig0)) = date '2026-11-01'),
  ('R11: ninguna funcion escribio compra_entrega_asignaciones y agrupadores_desalineados() sigue sin filas',
    (select count(*) from public.compra_entrega_asignaciones) = (select total from asig0)
    and (select count(*) from public.agrupadores_desalineados()) = 0 and (select desal from asig0) = 0);

-- Línea inactiva y quitar línea (C-CONF revision 7): lC1 con recepciones, lC2 con asignación, lC3 libre.
insert into res values
  ('q_rec', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC1'), 7, 'm', pg_temp.act(2))),
  ('q_asig', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC2'), 7, 'm', pg_temp.act(2))),
  ('q_sinmot', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC3'), 7, null, pg_temp.act(2))),
  ('q_c1', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC3'), 7, 'm', pg_temp.act(3))),
  ('q_nopert', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lB2'), 7, 'm', pg_temp.act(2))),
  ('q_stale', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC3'), 6, 'm', pg_temp.act(2)));
insert into r (caso, ok) values
  ('quitar: linea_con_recepciones', pg_temp.mot('q_rec') = 'linea_con_recepciones'),
  ('quitar: entrega_asignada con el embarque', pg_temp.mot('q_asig') = 'entrega_asignada' and pg_temp.rk('q_asig') -> 'detalle' ->> 'embarque' = 'H49E1'),
  ('quitar: confirmada sin motivo -> motivo_requerido; comprador -> solo_borrador_propio; ids cruzados -> no_pertenece; revision vieja -> compra_cambio',
    pg_temp.mot('q_sinmot') = 'motivo_requerido' and pg_temp.mot('q_c1') = 'solo_borrador_propio'
    and pg_temp.mot('q_nopert') = 'no_pertenece' and pg_temp.mot('q_stale') = 'compra_cambio'),
  ('quitar/guardar: ningun rechazo movio la revision de C-CONF', pg_temp.crev(pg_temp.kk('cConf')) = 7);
insert into res values ('q_ok', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC3'), 7, 'ya no va', pg_temp.act(2)));
insert into res values ('q_otra', pg_temp.r_ql(pg_temp.kk('cConf'), pg_temp.kk('lC3'), 8, 'otra vez', pg_temp.act(2)));
insert into res values ('g_inact', pg_temp.r_gl(pg_temp.kk('cConf'), 8,
  pg_temp.lalfa(300, jsonb_build_array(pg_temp.ent('2026-11', 300)), jsonb_build_object('id', pg_temp.kk('lC3'))), 'm', pg_temp.act(2)));
insert into r (caso, ok) values
  ('quitar: desactiva sin borrar (la linea, sus entregas siguen), evento quitar_linea con linea_id y motivo',
    pg_temp.good('q_ok') and (select not activo from public.compra_lineas where id = pg_temp.kk('lC3'))
    and pg_temp.ents(pg_temp.kk('lC3')) = '2026-11:300'
    and (select accion = 'quitar_linea' and linea_id = pg_temp.kk('lC3') and motivo = 'ya no va' from pg_temp.ultev(pg_temp.kk('cConf')))),
  ('quitar y guardar sobre una linea inactiva -> linea_inactiva', pg_temp.mot('q_otra') = 'linea_inactiva' and pg_temp.mot('g_inact') = 'linea_inactiva');

-- ultima_linea: compra confirmada de una sola línea.
-- (Desde la 0054 solo la carga inicial nace confirmada: las compras confirmadas sembradas directo llevan origen carga_inicial.)
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, confirmada_at) values (pg_temp.id(5002), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-10-01', now());
insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo) values (pg_temp.id(5201), pg_temp.id(5002), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 50, date '2026-11-01');
insert into public.compra_linea_entregas (linea_id, periodo, unidades) values (pg_temp.id(5201), date '2026-11-01', 50);
insert into res values ('q_ultima', pg_temp.r_ql(pg_temp.id(5002), pg_temp.id(5201), 0, 'm', pg_temp.act(2)));
insert into res values ('q_borr', pg_temp.r_ql(pg_temp.kk('cB2'), pg_temp.kk('lB2'), 0, null, pg_temp.act(4, '{"restringido":true}')));
insert into r (caso, ok) values
  ('quitar: la unica linea activa de una confirmada -> ultima_linea', pg_temp.mot('q_ultima') = 'ultima_linea'),
  ('quitar: en un borrador propio el comprador quita la ultima linea sin motivo', pg_temp.good('q_borr')
    and (select count(*) from public.compra_lineas where compra_id = pg_temp.kk('cB2') and activo) = 0);

-- Saldo cerrado y recibida: compra con dos líneas, una 100/100 recibida y otra 100 sin recibir; se cierra el saldo.
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, confirmada_at) values (pg_temp.id(5003), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-09-01', now());
insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo) values
  (pg_temp.id(5301), pg_temp.id(5003), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 100, date '2026-10-01'),
  (pg_temp.id(5302), pg_temp.id(5003), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 100, date '2026-10-01');
insert into public.compra_linea_entregas (linea_id, periodo, unidades) values (pg_temp.id(5301), date '2026-10-01', 100), (pg_temp.id(5302), date '2026-10-01', 100);
insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion) values (pg_temp.id(5301), date '2026-10-01', 100, date '2026-10-10');
select public.compra_recalcular_estado(pg_temp.id(5003));
insert into res values ('sc_cancel', pg_temp.r_cancel(pg_temp.id(5003), 0, 'cierre de saldo', pg_temp.act(2)));
insert into res values ('sc_unid', pg_temp.r_gl(pg_temp.id(5003), 1, pg_temp.lalfa(150, jsonb_build_array(pg_temp.ent('2026-10', 150)), jsonb_build_object('id', pg_temp.id(5301))), 'm', pg_temp.act(2)));
insert into res values ('sc_ent', pg_temp.r_gl(pg_temp.id(5003), 1, pg_temp.lalfa(100, jsonb_build_array(pg_temp.ent('2026-11', 100)), jsonb_build_object('id', pg_temp.id(5301))), 'm', pg_temp.act(2)));
insert into res values ('sc_add', pg_temp.r_gl(pg_temp.id(5003), 1, pg_temp.lalfa(10, jsonb_build_array(pg_temp.ent('2026-11', 10))), 'm', pg_temp.act(2)));
insert into res values ('sc_costo', pg_temp.r_gl(pg_temp.id(5003), 1, pg_temp.lalfa(100, jsonb_build_array(pg_temp.ent('2026-10', 100)), jsonb_build_object('id', pg_temp.id(5301), 'costo_unitario', 9)), 'costo', pg_temp.act(2)));
insert into r (caso, ok) values
  ('saldo cerrado: la compra queda recibida con cancelada_at', pg_temp.good('sc_cancel') and pg_temp.cest(pg_temp.id(5003)) = 'recibida'),
  ('saldo cerrado: cambiar unidades, cambiar entregas o agregar linea -> saldo_cerrado',
    pg_temp.mot('sc_unid') = 'saldo_cerrado' and pg_temp.mot('sc_ent') = 'saldo_cerrado' and pg_temp.mot('sc_add') = 'saldo_cerrado'),
  ('saldo cerrado: cambiar solo el costo pasa y la compra sigue recibida',
    pg_temp.good('sc_costo') and pg_temp.cest(pg_temp.id(5003)) = 'recibida'
    and (select costo_unitario from public.compra_lineas where id = pg_temp.id(5301)) = 9);

-- R8: una recibida (todo llegó) vuelve a confirmada si se suben unidades.
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, confirmada_at) values (pg_temp.id(5004), pg_temp.kk('norte'), 'carga_inicial', 'confirmada', date '2026-09-01', now());
insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, marca_id, unidades, llegada_periodo) values (pg_temp.id(5401), pg_temp.id(5004), 'especifica', pg_temp.kk('gml'), pg_temp.kk('alfa'), 100, date '2026-10-01');
insert into public.compra_linea_entregas (linea_id, periodo, unidades) values (pg_temp.id(5401), date '2026-10-01', 100);
insert into public.compra_linea_recepciones (linea_id, recibida_periodo, unidades, fecha_recepcion) values (pg_temp.id(5401), date '2026-10-01', 100, date '2026-10-10');
select public.compra_recalcular_estado(pg_temp.id(5004));
insert into res values ('rc_mas', pg_temp.r_gl(pg_temp.id(5004), 0, pg_temp.lalfa(150, jsonb_build_array(pg_temp.ent('2026-10', 100), pg_temp.ent('2026-11', 50)), jsonb_build_object('id', pg_temp.id(5401))), 'faltan 50', pg_temp.act(1)));
insert into r (caso, ok) values
  ('R8: una recibida a la que se le suben unidades vuelve a confirmada (estado_anterior recibida)',
    pg_temp.cest(pg_temp.id(5004)) = 'confirmada' and pg_temp.good('rc_mas')
    and pg_temp.rk('rc_mas') ->> 'estado_anterior' = 'recibida' and pg_temp.rk('rc_mas') ->> 'estado' = 'confirmada');
-- La comprobación de arriba lee el estado DESPUÉS de la llamada: el `recibida` previo lo confirma estado_anterior.

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. confirmar_compra (caso (a) -> (c) y (f))
-- ---------------------------------------------------------------------------------------------------------------------
-- cA: borrador revision 0, lA1 ALFA 600 nov, lA2 BETA 1 000 (nov 600, dic 400) con reparto solo de nov (versión 2).
-- Desde la 0054 el trigger de etapas solo deja confirmar un borrador en aprobacion_sa (R-4 de 08h). Este humo prueba la confirmación de
-- la 0049 (que reaplica arriba), no el recorrido de etapas (humo-0054): los borradores que se confirman se ponen en aprobacion_sa
-- directo, sin tocar su revision.
update public.compras set etapa = 'aprobacion_sa' where id in (pg_temp.kk('cA'), pg_temp.kk('cB2'), pg_temp.kk('cIC'));
insert into res values
  ('f_c1', pg_temp.r_cf(pg_temp.kk('cA'), 0, '[]', null, '[]', pg_temp.act(3))),
  ('f_c1b', pg_temp.r_cf(pg_temp.kk('cA'), 0, '[]', null, '[]', pg_temp.act(1, '{"restringido":true}'))),
  ('f_stale', pg_temp.r_cf(pg_temp.kk('cA'), 9, '[]', null, '[]', pg_temp.act(2))),
  ('f_vacio', pg_temp.r_cf(pg_temp.kk('cA'), 0, '[]', null, '[]', pg_temp.act(2))),
  ('f_null', pg_temp.r_cf(pg_temp.kk('cA'), 0, null, null, null, pg_temp.act(2))),
  ('f_parcial', pg_temp.r_cf(pg_temp.kk('cA'), 0,
      jsonb_build_array(pg_temp.rbeta('2026-11', 600) || jsonb_build_object('linea_id', pg_temp.kk('lA2')),
                        pg_temp.rbeta('2026-12', 300) || jsonb_build_object('linea_id', pg_temp.kk('lA2'))), null, '[]', pg_temp.act(2))),
  ('f_mes', pg_temp.r_cf(pg_temp.kk('cA'), 0,
      jsonb_build_array(pg_temp.rbeta('2026-11', 600) || jsonb_build_object('linea_id', pg_temp.kk('lA2')),
                        pg_temp.rbeta('2026-12', 400) || jsonb_build_object('linea_id', pg_temp.kk('lA2')),
                        pg_temp.rbeta('2027-01', 1) || jsonb_build_object('linea_id', pg_temp.kk('lA2'))), null, '[]', pg_temp.act(2))),
  ('f_nopert', pg_temp.r_cf(pg_temp.kk('cA'), 0,
      jsonb_build_array(pg_temp.rbeta('2026-11', 600) || jsonb_build_object('linea_id', pg_temp.kk('lA1'))), null, '[]', pg_temp.act(2))),
  ('f_exc', pg_temp.r_cf(pg_temp.kk('cA'), 0,
      jsonb_build_array(pg_temp.rbeta('2026-11', 600) || jsonb_build_object('linea_id', pg_temp.kk('lA2'), 'reparto_version', 3),
                        pg_temp.rbeta('2026-12', 400) || jsonb_build_object('linea_id', pg_temp.kk('lA2'), 'reparto_version', 3)),
      '  ', jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('lA1'), 'fila', 'HOMBRE · URBANO · DENIM × RECONOCIDO', 'periodo', '2026-11', 'imi', 15.1, 'exceso', 1127)),
      pg_temp.act(2)));
insert into r (caso, ok) values
  ('confirmar: el comprador no confirma (sin_permiso), ni por la clave ni por su perfil', pg_temp.mot('f_c1') = 'sin_permiso' and pg_temp.mot('f_c1b') = 'sin_permiso'),
  ('confirmar: revision vieja -> compra_cambio', pg_temp.mot('f_stale') = 'compra_cambio'),
  ('confirmar: sin_reparto con repartos vacios o nulos, con detalle.lineas = [lote]',
    pg_temp.mot('f_vacio') = 'sin_reparto' and pg_temp.mot('f_null') = 'sin_reparto'
    and pg_temp.rk('f_vacio') -> 'detalle' -> 'lineas' = jsonb_build_array(pg_temp.kk('lA2'))),
  ('confirmar: sin_reparto si una entrega no suma (dic 300 de 400) o si hay un reparto de un mes sin entrega',
    pg_temp.mot('f_parcial') = 'sin_reparto' and pg_temp.mot('f_mes') = 'sin_reparto'),
  ('confirmar: un reparto de una linea especifica -> no_pertenece', pg_temp.mot('f_nopert') = 'no_pertenece'),
  ('confirmar: exceso sin justificacion -> exceso_sin_justificar con excede_tope', pg_temp.mot('f_exc') = 'exceso_sin_justificar'
    and jsonb_array_length(pg_temp.rk('f_exc') -> 'detalle' -> 'excede_tope') = 1),
  ('confirmar: ningun rechazo escribio (sigue borrador, revision 0, un solo evento, 1 reparto v2)',
    pg_temp.cest(pg_temp.kk('cA')) = 'borrador' and pg_temp.crev(pg_temp.kk('cA')) = 0 and pg_temp.nev(pg_temp.kk('cA')) = 1
    and pg_temp.nrep(pg_temp.kk('lA2')) = 1);

insert into res values ('f_ok', pg_temp.r_cf(pg_temp.kk('cA'), 0,
  jsonb_build_array(pg_temp.rbeta('2026-11', 600) || jsonb_build_object('linea_id', pg_temp.kk('lA2'), 'reparto_version', 3),
                    pg_temp.rbeta('2026-12', 400) || jsonb_build_object('linea_id', pg_temp.kk('lA2'), 'reparto_version', 3)),
  ' Temporada alta, pedido del dueño ',
  jsonb_build_array(jsonb_build_object('linea_id', pg_temp.kk('lA1'), 'fila', 'HOMBRE · URBANO · DENIM × RECONOCIDO', 'periodo', '2026-11', 'imi', 15.1, 'exceso', 1127)),
  pg_temp.act(2)));
insert into r (caso, ok) values
  ('(c) confirmar con justificacion: confirmada, revision 1, confirmada_por P, justificacion recortada y foto del exceso guardadas',
    pg_temp.good('f_ok') and pg_temp.rk('f_ok') ->> 'estado' = 'confirmada' and (pg_temp.rk('f_ok') ->> 'revision')::integer = 1
    and (select estado = 'confirmada' and confirmada_at is not null and confirmada_por_id = pg_temp.id(2) and confirmada_por_nombre = 'Humo 49 2'
           and justificacion_exceso = 'Temporada alta, pedido del dueño' and jsonb_array_length(excede_tope_al_confirmar) = 1
         from public.compras where id = pg_temp.kk('cA'))),
  ('(f) confirmar reemplaza los repartos del lote con la version de hoy (2 filas v3, suman 1 000)',
    pg_temp.nrep(pg_temp.kk('lA2')) = 2
    and (select bool_and(reparto_version = 3) and sum(unidades) = 1000 from public.compra_linea_repartos where linea_id = pg_temp.kk('lA2'))),
  ('(c) confirmar deja un evento confirmar con la justificacion en motivo y antes borrador / despues confirmada',
    pg_temp.nev(pg_temp.kk('cA')) = 2 and pg_temp.nev(pg_temp.kk('cA'), 'confirmar') = 1
    and (select motivo = 'Temporada alta, pedido del dueño' and antes ->> 'estado' = 'borrador' and despues ->> 'estado' = 'confirmada'
           and despues ? 'repartos' from pg_temp.ultev(pg_temp.kk('cA'))));

insert into res values ('f_otra', pg_temp.r_cf(pg_temp.kk('cA'), 1, '[]', null, '[]', pg_temp.act(2)));
insert into res values ('f_sinl', pg_temp.r_cf(pg_temp.kk('cB2'), (select revision from public.compras where id = pg_temp.kk('cB2')), '[]', null, '[]', pg_temp.act(2)));
insert into res values ('f_ic', pg_temp.r_cf(pg_temp.kk('cIC'), 0, '[]', null, '[]', pg_temp.act(1)));
insert into r (caso, ok) values
  ('confirmar: otra vez -> ya_confirmada', pg_temp.mot('f_otra') = 'ya_confirmada'),
  ('confirmar: borrador sin lineas activas -> sin_lineas', pg_temp.mot('f_sinl') = 'sin_lineas'),
  ('confirmar: borrador sin lotes y sin exceso confirma con repartos vacios y justificacion nula (admin)',
    pg_temp.good('f_ic') and (select estado = 'confirmada' and justificacion_exceso is null and excede_tope_al_confirmar = '[]'::jsonb
                              from public.compras where id = pg_temp.kk('cIC')));

-- Editar la compra ya confirmada exige motivo (R6) y no recalcula el exceso (D-08g-4).
insert into res values ('f_ed_sin', pg_temp.r_gl(pg_temp.kk('cA'), 1, pg_temp.lalfa(700, jsonb_build_array(pg_temp.ent('2026-11', 700)), jsonb_build_object('id', pg_temp.kk('lA1'))), null, pg_temp.act(2)));
insert into res values ('f_ed_ok', pg_temp.r_gl(pg_temp.kk('cA'), 1, pg_temp.lalfa(700, jsonb_build_array(pg_temp.ent('2026-11', 700)), jsonb_build_object('id', pg_temp.kk('lA1'))), 'sube 100', pg_temp.act(2)));
insert into r (caso, ok) values
  ('R6: editar una confirmada exige motivo; con motivo pasa y queda en compra_eventos.motivo',
    pg_temp.mot('f_ed_sin') = 'motivo_requerido' and pg_temp.good('f_ed_ok')
    and (select motivo = 'sube 100' and accion = 'editar_linea' from pg_temp.ultev(pg_temp.kk('cA'))));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. R7: cada escritura correcta deja exactamente un evento; los rechazos ninguno
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('R7: cada compra tiene tantos eventos como escrituras correctas (cA 3, cB1 6, C-CONF 8; la carga directa del fixture no deja eventos)',
    pg_temp.nev(pg_temp.kk('cA')) = 3 and pg_temp.nev(pg_temp.kk('cB1')) = 6 and pg_temp.nev(pg_temp.kk('cConf')) = 8),
  ('R7: todos los eventos de las cinco funciones tienen resumen de 1 a 300, autor y despues con entregas',
    (select count(*) from public.compra_eventos
      where accion in ('crear', 'editar_cabecera', 'agregar_linea', 'editar_linea', 'quitar_linea', 'confirmar')
        and (resumen is null or char_length(resumen) not between 1 and 300 or usuario_nombre is null or not (despues ? 'entregas'))) = 0),
  ('la revision de cada compra coincide con sus eventos que la suben (crear no la sube)',
    pg_temp.crev(pg_temp.kk('cA')) = 2 and pg_temp.crev(pg_temp.kk('cB1')) = 5 and pg_temp.crev(pg_temp.kk('cConf')) = 8),
  ('agrupadores_desalineados() sin filas al final', (select count(*) from public.agrupadores_desalineados()) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
