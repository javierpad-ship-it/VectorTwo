-- Humo SQL de la migración 0067 (M8 · 08p E2, importar la forma de pago, marcador 08P2). Ficha docs/modulos/08p-forma-de-pago.md §2.4
-- punto 7, §3.7, §5.1 y §15 (la parte de base de R-30, R-31 y R-33). Comprueba:
--   * idempotencia (la migración se aplica DOS veces dentro del humo), una sola firma por función, permisos, y que `importar_compra`,
--     `guardar_pagos_compra` y `compra_escribir_pagos` no cambian;
--   * `importar_compra_con_pagos`: `no_vienen` (igual que `importar_compra`), `definidos`, `completados`, `sin_cambios`, `distintos` (las
--     líneas nuevas quedan, los pagos no se tocan), rechazos sin escribir nada y atomicidad (CP002 y CP003 deshacen también la compra);
--   * `pagado_el`: aceptado a admin en la carga inicial; rechazado al comprador y en una compra sin OC emitida; el rol sale de `perfiles`;
--   * `completar_pagos_compra`: compra con OC emitida y sin partes que recibe partes ya pagadas (admin, planner y gerente), permisos,
--     motivo, revisión vieja, compra cancelada, propuesta o aprobación, y comparación sin escribir cuando ya hay partes;
--   * `guardar_pagos_compra` sigue rechazando `pagado_el`.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh
--   3. bash scripts/correr-humos.sh scripts/humo-0067.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfiles «Humo 67 …», @example.invalid, proveedores
-- «PROVEEDOR NORTE H67» y «TALLER SUR H67»).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

create temp table defs_antes as
  select p.proname, md5(pg_get_functiondef(p.oid)) as huella from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('importar_compra', 'guardar_pagos_compra', 'compra_escribir_pagos', 'compra_pagos_foto', 'crear_compra_con_pagos');

\o /dev/null
\i supabase/migrations/0067_importar_forma_de_pago.sql
\i supabase/migrations/0067_importar_forma_de_pago.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (n text primary key, v jsonb);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8067-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(x text) returns uuid language sql as $f$ select v from k where n = x $f$;
create or replace function pg_temp.rs(x text) returns jsonb language sql as $f$ select v from res where n = x $f$;
-- Primer día del mes de hoy + o meses.
create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', now() at time zone 'America/Lima') + make_interval(months => o))::date $f$;
create or replace function pg_temp.hoy() returns date language sql stable as $f$ select (now() at time zone 'America/Lima')::date $f$;
create or replace function pg_temp.f(d date) returns text language sql immutable as $f$ select to_char(d, 'YYYY-MM-DD') $f$;
-- Actor como lo arma la API (`perfil_id`, `nombre` y, para el comprador, `restringido`), con el nombre que se quiera para probar que la
-- base lo ignora donde debe.
create or replace function pg_temp.act(n integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('perfil_id', pg_temp.id(n), 'nombre', 'Cuerpo ' || n) || extra $f$;

-- Llama como la API (service_role). Devuelve el jsonb de la función, o { error: sqlstate, msg, detail } si lanzó; en ese caso la
-- subtransacción del bloque deshace TODO lo que la llamada escribió (así se prueba la atomicidad).
create or replace function pg_temp.api(q text) returns jsonb language plpgsql as $f$
declare v jsonb; d text;
begin
  set local role service_role;
  execute q into v;
  reset role;
  return v;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm, 'detail', d);
end $f$;
create or replace function pg_temp.importar(p jsonb, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.importar_compra_con_pagos(%L::jsonb, %L::jsonb)', p, a)) $f$;
create or replace function pg_temp.completar(c uuid, rev integer, con_igv boolean, pagos jsonb, motivo text, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.completar_pagos_compra(%L::uuid, %s, %s, %L::jsonb, %L, %L::jsonb)',
                            c, coalesce(rev::text, 'null'), coalesce(con_igv::text, 'null'), pagos, motivo, a)) $f$;
create or replace function pg_temp.motivo(v jsonb) returns text language sql immutable as $f$ select coalesce(v ->> 'motivo', v ->> 'error') $f$;
create or replace function pg_temp.pp(tipo text, fecha date, monto numeric, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', tipo, 'fecha', to_char(fecha, 'YYYY-MM-DD'), 'monto', monto) || extra $f$;
create or replace function pg_temp.pagada(d date) returns jsonb language sql as $f$ select jsonb_build_object('pagado_el', to_char(d, 'YYYY-MM-DD')) $f$;
create or replace function pg_temp.npartes(c uuid) returns integer language sql as $f$
  select count(*)::integer from public.compra_pagos where compra_id = c $f$;
create or replace function pg_temp.nref(ref text) returns integer language sql as $f$
  select count(*)::integer from public.compras where referencia = ref $f$;
-- Huella de TODO lo que estas funciones podrían escribir: sirve para probar que un rechazo no dejó rastro.
create or replace function pg_temp.huella() returns text language sql as $f$
  select md5(concat_ws('|',
    (select string_agg(c::text, ',' order by c.id) from public.compras c),
    (select string_agg(p::text, ',' order by p.id) from public.compra_pagos p),
    (select count(*) from public.compra_lineas), (select count(*) from public.compra_eventos), (select count(*) from public.proveedores))) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture: perfiles, maestros mínimos y proveedores
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) select pg_temp.id(n), 'h67-' || n || '@example.invalid' from generate_series(1, 7) n;
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h67-1@example.invalid', 'Humo 67 A', 'admin', true),
  (pg_temp.id(2), 'h67-2@example.invalid', 'Humo 67 P', 'planner', true),
  (pg_temp.id(3), 'h67-3@example.invalid', 'Humo 67 G', 'gerente_compras', true),
  (pg_temp.id(4), 'h67-4@example.invalid', 'Humo 67 C1', 'comprador', true),
  (pg_temp.id(5), 'h67-5@example.invalid', 'Humo 67 C2', 'comprador', true),
  (pg_temp.id(6), 'h67-6@example.invalid', 'Humo 67 X', 'comprador', false),
  (pg_temp.id(7), 'h67-7@example.invalid', 'Humo 67 PI', 'planner', false);
insert into public.generos (codigo, nombre) values ('H67H', 'HOMBRE H67');
insert into public.mundos (codigo, nombre) values ('H67U', 'URBANO H67');
insert into public.lineas (codigo, nombre, temporada) values ('H67D', 'DENIM H67', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H67H' and m.codigo = 'H67U' and l.codigo = 'H67D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H67AG', 'AGRUPACION H67');
insert into public.marcas (codigo, nombre, agrupacion_marca_id) select 'H67ALFA', 'H67ALFA', a.id from public.agrupaciones_marca a where a.codigo = 'H67AG';
insert into public.proveedores (nombre, es_intercompany, activo) values ('PROVEEDOR NORTE H67', false, true), ('TALLER SUR H67', false, true);
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H67D')
  union all select 'alfa', id from public.marcas where codigo = 'H67ALFA'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H67'
  union all select 'taller', id from public.proveedores where nombre = 'TALLER SUR H67';


-- Una compra como la manda el importador: una línea de 500 u a 12.00, con su clave de importación.
create or replace function pg_temp.imp(ref text, linea integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object(
    'proveedor_id', pg_temp.kk('norte'), 'fecha_compra', pg_temp.f(pg_temp.m(-1)), 'moneda', 'USD', 'referencia', ref,
    'estado', 'borrador', 'origen', 'comprador',
    'lineas', jsonb_build_array(jsonb_build_object(
      'tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'), 'marca_id', pg_temp.kk('alfa'), 'unidades', 500,
      'costo_unitario', 12, 'clave_importacion', 'H67|' || ref || '|' || linea, 'huella_importacion', 'h',
      'entregas', jsonb_build_array(jsonb_build_object('periodo', pg_temp.f(pg_temp.m(2)), 'unidades', 500)))))
  || extra $f$;
create or replace function pg_temp.con(pagos jsonb, con_igv boolean default false) returns jsonb language sql as $f$
  select jsonb_build_object('pagos', pagos, 'pagos_con_igv', con_igv) $f$;
-- Dos partes: adelanto del mes+1 y crédito del mes+3.
create or replace function pg_temp.dos() returns jsonb language sql as $f$
  select jsonb_build_array(pg_temp.pp('adelanto', pg_temp.m(1), 2000), pg_temp.pp('credito', pg_temp.m(3), 4000)) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, firmas y permisos
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('aplicada dos veces sin error y registrada una sola vez (marcador 08P2)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0067_importar_forma_de_pago' and nota like '%08P2%') = 1),
  ('las cinco funciones que ya existian conservan su definicion exacta',
    (select count(*) from defs_antes a join pg_proc p on p.proname = a.proname and p.pronamespace = 'public'::regnamespace
      where md5(pg_get_functiondef(p.oid)) = a.huella) = 5),
  ('las tres funciones: una firma, security invoker, search_path vacio, comentario y execute solo para service_role',
    (select count(*) from (values ('public.compra_escribir_pagos_si_faltan(uuid, boolean, jsonb, text, jsonb, text)'),
                                  ('public.importar_compra_con_pagos(jsonb, jsonb)'),
                                  ('public.completar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text)')) f(sig)
       join pg_proc p on p.oid = to_regprocedure(f.sig)
      where not p.prosecdef and p.proconfig = array['search_path=""'] and obj_description(p.oid, 'pg_proc') is not null
        and (select count(*) from pg_proc q where q.pronamespace = p.pronamespace and q.proname = p.proname) = 1
        and has_function_privilege('service_role', f.sig, 'execute')
        and not has_function_privilege('anon', f.sig, 'execute')
        and not has_function_privilege('authenticated', f.sig, 'execute')) = 3);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. importar_compra_con_pagos: compra nueva
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('n_sin', pg_temp.importar(pg_temp.imp('H67-SIN', 1), pg_temp.act(4))),
  ('n_nulo', pg_temp.importar(pg_temp.imp('H67-NULO', 1, '{"pagos": null}'), pg_temp.act(2))),
  ('n_def', pg_temp.importar(pg_temp.imp('H67-DEF', 1, pg_temp.con(pg_temp.dos(), true)), pg_temp.act(4))),
  -- Carga inicial de A con el adelanto ya pagado. El cuerpo intenta firmar por otro: manda el actor.
  ('n_carga', pg_temp.importar(pg_temp.imp('H67-CARGA', 1, pg_temp.con(jsonb_build_array(
      pg_temp.pp('adelanto', pg_temp.m(-1), 2000, pg_temp.pagada(pg_temp.hoy() - 3) || jsonb_build_object('pagado_por_id', pg_temp.id(4), 'pagado_por_nombre', 'Otro')),
      pg_temp.pp('credito', pg_temp.m(3), 4000))) || '{"estado": "confirmada", "origen": "carga_inicial", "motivo": "Carga humo"}'), pg_temp.act(1)));
insert into k select x, (pg_temp.rs(x) ->> 'compra_id')::uuid from unnest(array['n_sin', 'n_nulo', 'n_def', 'n_carga']) x;
insert into r (caso, ok) values
  ('sin pagos (ausente o nulo): no_vienen, la compra se crea sin partes, pagos_revision 0 y sin evento de pagos',
    (select bool_and((pg_temp.rs(x) ->> 'ok')::boolean and (pg_temp.rs(x) ->> 'creada')::boolean and pg_temp.rs(x) ->> 'pagos' = 'no_vienen'
                     and (pg_temp.rs(x) ->> 'pagos_revision')::integer = 0 and pg_temp.npartes(pg_temp.kk(x)) = 0
                     and not exists (select 1 from public.compra_eventos where compra_id = pg_temp.kk(x) and accion = 'definir_pagos'))
       from unnest(array['n_sin', 'n_nulo']) x)),
  ('compra nueva con pagos: definidos, mas la respuesta entera de importar_compra',
    pg_temp.rs('n_def') ->> 'pagos' = 'definidos' and (pg_temp.rs('n_def') ->> 'pagos_revision')::integer = 1
    and pg_temp.rs('n_def') ?& array['ok', 'compra_id', 'numero', 'revision', 'estado', 'etapa', 'creada', 'proveedor_id', 'proveedor_creado', 'lineas']),
  ('compra nueva con pagos: 2 partes, casilla con IGV, pagos_revision 1 y revision 0',
    pg_temp.npartes(pg_temp.kk('n_def')) = 2
    and (select pagos_con_igv and pagos_revision = 1 and revision = 0 from public.compras where id = pg_temp.kk('n_def'))),
  ('historial: importar y despues definir_pagos, con foto vacia antes y 2 partes despues, a nombre del perfil (no del cuerpo)',
    (select array_agg(accion order by created_at) from public.compra_eventos where compra_id = pg_temp.kk('n_def')) = array['importar', 'definir_pagos']
    and (select antes -> 'partes' = '[]'::jsonb and jsonb_array_length(despues -> 'partes') = 2 and usuario_nombre = 'Humo 67 C1' and motivo is null
                and resumen = 'Forma de pago importada: 2 parte(s), total USD 6,000.00, con IGV'
           from public.compra_eventos where compra_id = pg_temp.kk('n_def') and accion = 'definir_pagos')),
  ('carga inicial de admin con PAGADO_EL: definidos; la parte queda pagada por el actor aunque el cuerpo diga otro',
    pg_temp.rs('n_carga') ->> 'pagos' = 'definidos' and pg_temp.rs('n_carga') ->> 'etapa' = 'oc_emitida'
    and (select pagado_el = pg_temp.hoy() - 3 and pagado_por_id = pg_temp.id(1) and pagado_por_nombre = 'Humo 67 A' and pagado_registrado_at is not null
           from public.compra_pagos where compra_id = pg_temp.kk('n_carga') and tipo = 'adelanto')
    and (select pagado_el is null and pagado_por_id is null and pagado_por_nombre is null and pagado_registrado_at is null
           from public.compra_pagos where compra_id = pg_temp.kk('n_carga') and tipo = 'credito')),
  ('carga inicial: el evento de pagos lleva el motivo de la carga y cuenta las pagadas',
    (select motivo = 'Carga humo' and resumen like '%; 1 ya pagada(s)' from public.compra_eventos
      where compra_id = pg_temp.kk('n_carga') and accion = 'definir_pagos'));

-- Rechazos: nada queda escrito (ni compra, ni líneas, ni proveedor, ni eventos).
create temp table h1 as select pg_temp.huella() as v;
insert into res values
  ('x_forma', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 10.005)))
      || '{"proveedor_id": null, "proveedor_nombre": "PROVEEDOR NUEVO H67"}'), pg_temp.act(2))),
  ('x_vacio', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con('[]')), pg_temp.act(2))),
  ('x_texto', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con('"no"')), pg_temp.act(2))),
  ('x_noobj', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con('[5]')), pg_temp.act(2))),
  ('x_futuro', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 10, pg_temp.pagada(pg_temp.hoy() + 1))))
      || '{"estado": "confirmada", "origen": "carga_inicial", "motivo": "m"}'), pg_temp.act(1))),
  ('x_pag_c', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(jsonb_build_array(pg_temp.pp('credito', pg_temp.m(1), 10),
      pg_temp.pp('contado', pg_temp.m(1), 10, pg_temp.pagada(pg_temp.hoy()))))), pg_temp.act(4, '{"rol": "admin"}'))),
  ('x_pag_p', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 10, pg_temp.pagada(pg_temp.hoy()))))), pg_temp.act(2))),
  ('x_inact', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(pg_temp.dos())), pg_temp.act(7))),
  ('x_sinperfil', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(pg_temp.dos())), '{"nombre": "nadie"}')),
  ('x_sinigv', pg_temp.importar(pg_temp.imp('H67-X', 1, jsonb_build_object('pagos', pg_temp.dos())), pg_temp.act(2))),
  ('x_arreglo', pg_temp.importar('[]', pg_temp.act(2))),
  ('x_sinlineas', pg_temp.importar(pg_temp.imp('H67-X', 1, pg_temp.con(pg_temp.dos()) || '{"lineas": []}'), pg_temp.act(2)));
insert into r (caso, ok) values
  ('forma de pago invalida (monto con tres decimales, vacia, no arreglo, parte que no es objeto, pagado futuro) -> CP003',
    (select bool_and(pg_temp.rs(x) ->> 'error' = 'CP003') from unnest(array['x_forma', 'x_vacio', 'x_texto', 'x_noobj', 'x_futuro']) x)),
  ('PAGADO_EL de un comprador (aunque el cuerpo diga admin) -> CP002 con la posicion de la parte',
    pg_temp.rs('x_pag_c') ->> 'error' = 'CP002' and pg_temp.rs('x_pag_c') ->> 'detail' = '1'),
  ('PAGADO_EL de un planner en una compra en negociacion -> CP002', pg_temp.rs('x_pag_p') ->> 'error' = 'CP002'),
  ('perfil inactivo o ausente -> sin_permiso; sin pagos_con_igv o cuerpo que no es objeto -> datos_invalidos',
    pg_temp.motivo(pg_temp.rs('x_inact')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('x_sinperfil')) = 'sin_permiso'
    and pg_temp.motivo(pg_temp.rs('x_sinigv')) = 'datos_invalidos' and pg_temp.motivo(pg_temp.rs('x_arreglo')) = 'datos_invalidos'),
  ('un ok:false de importar_compra vuelve tal cual, sin la clave pagos',
    pg_temp.rs('x_sinlineas') = '{"ok": false, "motivo": "sin_lineas"}'::jsonb),
  ('ATOMICIDAD: tras los doce rechazos no queda compra, linea, proveedor, parte ni evento',
    pg_temp.huella() = (select v from h1) and pg_temp.nref('H67-X') = 0
    and not exists (select 1 from public.proveedores where nombre = 'PROVEEDOR NUEVO H67'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. importar_compra_con_pagos: compra existente con líneas nuevas
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('e_comp', pg_temp.importar(pg_temp.imp('H67-SIN', 2, pg_temp.con(pg_temp.dos())), pg_temp.act(4)));
create temp table p1 as select md5(string_agg(p::text, ',' order by p.id)) as v from public.compra_pagos p where p.compra_id = pg_temp.kk('n_sin');
insert into res values
  ('e_igual', pg_temp.importar(pg_temp.imp('H67-SIN', 3, pg_temp.con(jsonb_build_array(pg_temp.dos() -> 1, pg_temp.dos() -> 0))), pg_temp.act(4))),
  ('e_dist', pg_temp.importar(pg_temp.imp('H67-SIN', 4, pg_temp.con(jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 6000)))), pg_temp.act(4))),
  ('e_no', pg_temp.importar(pg_temp.imp('H67-SIN', 5), pg_temp.act(4))),
  ('e_ajena', pg_temp.importar(pg_temp.imp('H67-SIN', 6, pg_temp.con(pg_temp.dos())), pg_temp.act(5))),
  ('e_atom', pg_temp.importar(pg_temp.imp('H67-NULO', 2, pg_temp.con(jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), -1)))), pg_temp.act(2))),
  ('e_oc', pg_temp.importar(pg_temp.imp('H67-CARGA', 2, pg_temp.con(pg_temp.dos())), pg_temp.act(2)));
insert into r (caso, ok) values
  ('existente sin partes que recibe lineas: completados, pagos_revision 1',
    pg_temp.rs('e_comp') ->> 'pagos' = 'completados' and not (pg_temp.rs('e_comp') ->> 'creada')::boolean
    and (pg_temp.rs('e_comp') ->> 'pagos_revision')::integer = 1),
  ('existente con las mismas partes en otro orden: sin_cambios', pg_temp.rs('e_igual') ->> 'pagos' = 'sin_cambios'),
  ('existente con otras partes: distintos, ok:true', pg_temp.rs('e_dist') ->> 'pagos' = 'distintos' and (pg_temp.rs('e_dist') ->> 'ok')::boolean),
  ('existente con partes y archivo sin pagos: no_vienen, con la pagos_revision guardada',
    pg_temp.rs('e_no') ->> 'pagos' = 'no_vienen' and (pg_temp.rs('e_no') ->> 'pagos_revision')::integer = 1),
  ('sin_cambios, distintos y no_vienen: las lineas nuevas quedan (5) y las partes no se tocan (fila por fila), un solo definir_pagos',
    (select count(*) from public.compra_lineas where compra_id = pg_temp.kk('n_sin')) = 5
    and (select v from p1) = (select md5(string_agg(p::text, ',' order by p.id)) from public.compra_pagos p where p.compra_id = pg_temp.kk('n_sin'))
    and (select pagos_revision from public.compras where id = pg_temp.kk('n_sin')) = 1
    and (select count(*) from public.compra_eventos where compra_id = pg_temp.kk('n_sin') and accion = 'definir_pagos') = 1),
  ('comprador en el borrador de otro -> compra_no_borrador (la regla de importar_compra)', pg_temp.motivo(pg_temp.rs('e_ajena')) = 'compra_no_borrador'),
  ('ATOMICIDAD en existente: si fallan los pagos tampoco queda la linea nueva',
    pg_temp.rs('e_atom') ->> 'error' = 'CP003' and (select count(*) from public.compra_lineas where compra_id = pg_temp.kk('n_nulo')) = 1
    and (select revision from public.compras where id = pg_temp.kk('n_nulo')) = 0),
  ('compra con OC emitida y lineas nuevas -> compra_con_oc tal cual (se completa con completar_pagos_compra)',
    pg_temp.motivo(pg_temp.rs('e_oc')) = 'compra_con_oc');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. completar_pagos_compra: compra con OC emitida, sin partes y sin líneas nuevas (el uso principal de PAGADO_EL)
-- ---------------------------------------------------------------------------------------------------------------------
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, moneda, referencia, perfil_id) values
  (pg_temp.id(101), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H67-OC1', pg_temp.id(2)),
  (pg_temp.id(102), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H67-OC2', pg_temp.id(4)),
  (pg_temp.id(103), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H67-OC3', pg_temp.id(2)),
  (pg_temp.id(104), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H67-OCX', pg_temp.id(2)),
  (pg_temp.id(105), pg_temp.kk('taller'), 'comprador', 'borrador', pg_temp.m(-1), 'PEN', 'H67-BORR', pg_temp.id(4)),
  (pg_temp.id(106), pg_temp.kk('taller'), 'comprador', 'borrador', pg_temp.m(-1), 'PEN', 'H67-JPA', pg_temp.id(4));
insert into k select 'OC1', pg_temp.id(101) union all select 'OC2', pg_temp.id(102) union all select 'OC3', pg_temp.id(103)
  union all select 'OCX', pg_temp.id(104) union all select 'BORR', pg_temp.id(105) union all select 'JPA', pg_temp.id(106);
update public.compras set estado = 'cancelada', cancelada_at = now(), motivo_cancelacion = 'humo' where id = pg_temp.kk('OCX');
update public.compras set etapa = 'aprobacion_jpa' where id = pg_temp.kk('JPA');
-- Dos cuotas idénticas ya pagadas (una) y un saldo por pagar.
create or replace function pg_temp.pag(dia date) returns jsonb language sql as $f$
  select jsonb_build_array(pg_temp.pp('credito', pg_temp.m(-1), 3000, pg_temp.pagada(dia)), pg_temp.pp('credito', pg_temp.m(-1), 3000),
                           pg_temp.pp('credito', pg_temp.m(2), 3440)) $f$;

create temp table h2 as select pg_temp.huella() as v;
insert into res values
  ('r_motivo', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy()), '  ', pg_temp.act(2))),
  ('r_rev', pg_temp.completar(pg_temp.kk('OC1'), 7, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))),
  ('r_revnula', pg_temp.completar(pg_temp.kk('OC1'), null, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))),
  ('r_igv', pg_temp.completar(pg_temp.kk('OC1'), 0, null, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))),
  ('r_noexiste', pg_temp.completar(pg_temp.id(999), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))),
  ('r_inact', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(7))),
  ('r_sinperfil', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', '{}')),
  ('r_canc', pg_temp.completar(pg_temp.kk('OCX'), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(1))),
  ('r_c_oc', pg_temp.completar(pg_temp.kk('OC2'), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(4, '{"rol": "admin", "restringido": false}'))),
  ('r_c_ajena', pg_temp.completar(pg_temp.kk('BORR'), 0, true, pg_temp.dos(), null, pg_temp.act(5))),
  ('r_restr', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2, '{"restringido": true}'))),
  ('r_c_pag', pg_temp.completar(pg_temp.kk('BORR'), 0, true, pg_temp.pag(pg_temp.hoy()), null, pg_temp.act(4))),
  ('r_p_pag', pg_temp.completar(pg_temp.kk('BORR'), 0, true, pg_temp.pag(pg_temp.hoy()), null, pg_temp.act(2))),
  ('r_jpa_pag', pg_temp.completar(pg_temp.kk('JPA'), 0, true, pg_temp.pag(pg_temp.hoy()), null, pg_temp.act(1))),
  ('r_futuro', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy() + 1), 'm', pg_temp.act(2))),
  ('r_nulos', pg_temp.completar(pg_temp.kk('OC1'), 0, true, null, 'm', pg_temp.act(2))),
  ('r_guardar', pg_temp.api(format('select public.guardar_pagos_compra(%L::uuid, 0, true, %L::jsonb, %L, %L::jsonb)',
      pg_temp.kk('OC1'), pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))));
insert into r (caso, ok) values
  ('con OC y sin motivo -> motivo_requerido', pg_temp.motivo(pg_temp.rs('r_motivo')) = 'motivo_requerido'),
  ('pagos_revision vieja o nula -> pagos_cambio',
    pg_temp.motivo(pg_temp.rs('r_rev')) = 'pagos_cambio' and pg_temp.motivo(pg_temp.rs('r_revnula')) = 'pagos_cambio'),
  ('casilla nula -> datos_invalidos; compra inexistente -> no_encontrada; cancelada despues de la OC -> compra_cancelada',
    pg_temp.motivo(pg_temp.rs('r_igv')) = 'datos_invalidos' and pg_temp.motivo(pg_temp.rs('r_noexiste')) = 'no_encontrada'
    and pg_temp.motivo(pg_temp.rs('r_canc')) = 'compra_cancelada'),
  ('perfil inactivo o ausente -> sin_permiso',
    pg_temp.motivo(pg_temp.rs('r_inact')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('r_sinperfil')) = 'sin_permiso'),
  ('comprador en SU compra con OC (el cuerpo dice admin), en borrador ajeno, y gestion restringida -> solo_borrador_propio',
    pg_temp.motivo(pg_temp.rs('r_c_oc')) = 'solo_borrador_propio' and pg_temp.motivo(pg_temp.rs('r_c_ajena')) = 'solo_borrador_propio'
    and pg_temp.motivo(pg_temp.rs('r_restr')) = 'solo_borrador_propio'),
  ('PAGADO_EL: comprador en su borrador, planner en negociacion y admin en aprobacion -> CP002',
    (select bool_and(pg_temp.rs(x) ->> 'error' = 'CP002') from unnest(array['r_c_pag', 'r_p_pag', 'r_jpa_pag']) x)),
  ('PAGADO_EL futuro y pagos nulos -> CP003', pg_temp.rs('r_futuro') ->> 'error' = 'CP003' and pg_temp.rs('r_nulos') ->> 'error' = 'CP003'),
  ('guardar_pagos_compra sigue rechazando PAGADO_EL en una compra con OC -> CP002', pg_temp.rs('r_guardar') ->> 'error' = 'CP002'),
  ('ninguno de los 17 rechazos escribio nada', pg_temp.huella() = (select v from h2));

insert into res values
  ('ok_p', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy() - 5), '  Importado de humo.xlsx  ', pg_temp.act(2, '{"rol": "comprador"}'))),
  ('ok_g', pg_temp.completar(pg_temp.kk('OC2'), 0, false, pg_temp.pag(pg_temp.hoy()), 'Importado de humo.xlsx', pg_temp.act(3))),
  ('ok_a', pg_temp.completar(pg_temp.kk('OC3'), 0, false, pg_temp.pag(pg_temp.hoy()), 'Importado de humo.xlsx', pg_temp.act(1))),
  ('ok_c', pg_temp.completar(pg_temp.kk('BORR'), 0, true, pg_temp.dos(), null, pg_temp.act(4))),
  ('ok_jpa', pg_temp.completar(pg_temp.kk('JPA'), 0, true, pg_temp.dos(), null, pg_temp.act(4)));
insert into r (caso, ok) values
  ('compra CON OC sin partes ni lineas nuevas: planner, gerente y admin cargan partes ya pagadas -> completados',
    (select bool_and(pg_temp.rs(x) ->> 'pagos' = 'completados' and (pg_temp.rs(x) ->> 'ok')::boolean and (pg_temp.rs(x) ->> 'pagos_revision')::integer = 1)
       from unnest(array['ok_p', 'ok_g', 'ok_a']) x)),
  ('quedan 3 partes, una pagada en su fecha por el planner, casilla con IGV, updated_by del perfil y revision sin mover',
    pg_temp.npartes(pg_temp.kk('OC1')) = 3
    and (select count(*) = 1 and bool_and(pagado_el = pg_temp.hoy() - 5 and pagado_por_id = pg_temp.id(2) and pagado_por_nombre = 'Humo 67 P')
           from public.compra_pagos where compra_id = pg_temp.kk('OC1') and pagado_el is not null)
    and (select pagos_con_igv and pagos_revision = 1 and revision = 0 and updated_by_id = pg_temp.id(2) and updated_by_nombre = 'Humo 67 P'
           from public.compras where id = pg_temp.kk('OC1'))),
  ('historial: un definir_pagos con el motivo recortado, la foto con pagado_el y el resumen con las pagadas',
    (select count(*) = 1 and bool_and(accion = 'definir_pagos' and motivo = 'Importado de humo.xlsx' and usuario_nombre = 'Humo 67 P'
                and antes -> 'partes' = '[]'::jsonb and despues::text like '%' || pg_temp.f(pg_temp.hoy() - 5) || '%'
                and resumen = 'Forma de pago importada: 3 parte(s), total PEN 9,440.00, con IGV; 1 ya pagada(s)')
           from public.compra_eventos where compra_id = pg_temp.kk('OC1'))),
  ('comprador completa su borrador y el suyo en aprobacion JPA (sin partes), sin motivo',
    pg_temp.rs('ok_c') ->> 'pagos' = 'completados' and pg_temp.rs('ok_jpa') ->> 'pagos' = 'completados');

-- Con partes ya guardadas: compara y no escribe.
create temp table h3 as select pg_temp.huella() as v;
insert into res values
  ('s_igual', pg_temp.completar(pg_temp.kk('OC1'), 1, true, pg_temp.pag(pg_temp.hoy() - 5), 'm', pg_temp.act(2))),
  ('s_sinmarca', pg_temp.completar(pg_temp.kk('OC1'), 1, true, (select jsonb_agg(e - 'pagado_el') from jsonb_array_elements(pg_temp.pag(pg_temp.hoy())) e), null, pg_temp.act(2))),
  ('s_nota', pg_temp.completar(pg_temp.kk('OC1'), 1, true, (select jsonb_agg(e || '{"nota": "otra"}') from jsonb_array_elements(pg_temp.pag(pg_temp.hoy() - 5)) e), 'm', pg_temp.act(2))),
  ('s_jpa', pg_temp.completar(pg_temp.kk('JPA'), 1, true, pg_temp.dos(), null, pg_temp.act(4))),
  ('d_fecha', pg_temp.completar(pg_temp.kk('OC1'), 1, true, pg_temp.pag(pg_temp.hoy()), 'm', pg_temp.act(2))),
  ('d_dospagadas', pg_temp.completar(pg_temp.kk('OC1'), 1, true,
      jsonb_set(pg_temp.pag(pg_temp.hoy() - 5), '{1,pagado_el}', to_jsonb(pg_temp.f(pg_temp.hoy() - 5))), 'm', pg_temp.act(2))),
  ('d_igv', pg_temp.completar(pg_temp.kk('OC1'), 1, false, pg_temp.pag(pg_temp.hoy() - 5), 'm', pg_temp.act(2))),
  ('d_menos', pg_temp.completar(pg_temp.kk('OC1'), 1, true, pg_temp.pag(pg_temp.hoy() - 5) - 1, 'm', pg_temp.act(2))),
  ('d_monto', pg_temp.completar(pg_temp.kk('OC1'), 1, true, jsonb_set(pg_temp.pag(pg_temp.hoy() - 5), '{2,monto}', '3441'), null, pg_temp.act(2))),
  ('d_malformada', pg_temp.completar(pg_temp.kk('OC1'), 1, true, '[{"tipo": 1, "fecha": "ayer", "monto": "x"}, 5]', 'm', pg_temp.act(2))),
  ('s_vieja', pg_temp.completar(pg_temp.kk('OC1'), 0, true, pg_temp.pag(pg_temp.hoy() - 5), 'm', pg_temp.act(2)));
insert into r (caso, ok) values
  ('iguales; iguales sin PAGADO_EL en el archivo (y sin motivo); iguales con otra nota; en aprobacion -> sin_cambios',
    (select bool_and(pg_temp.rs(x) ->> 'pagos' = 'sin_cambios' and (pg_temp.rs(x) ->> 'pagos_revision')::integer = 1)
       from unnest(array['s_igual', 's_sinmarca', 's_nota', 's_jpa']) x)),
  ('otra fecha de pagado, mas pagadas que las guardadas, otra casilla, una cuota repetida de menos, otro monto o malformadas -> distintos',
    (select bool_and(pg_temp.rs(x) ->> 'pagos' = 'distintos' and (pg_temp.rs(x) ->> 'ok')::boolean)
       from unnest(array['d_fecha', 'd_dospagadas', 'd_igv', 'd_menos', 'd_monto', 'd_malformada']) x)),
  ('segunda llamada con la revision de antes de completar -> pagos_cambio', pg_temp.motivo(pg_temp.rs('s_vieja')) = 'pagos_cambio'),
  ('ninguna comparacion escribio nada (compras, partes, eventos)', pg_temp.huella() = (select v from h3));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
