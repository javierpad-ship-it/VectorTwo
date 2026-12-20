-- Humo SQL de la migración 0065 (M8 · 08p E1, forma de pago de las compras, marcador 08P1). Ficha docs/modulos/08p-forma-de-pago.md
-- §2.2 a §2.5, §5.1 y §9.1 (T1: la parte de base de R-6, R-7, R-8, R-9, R-13, R-14, R-15, R-16 y R-26). Comprueba:
--   * idempotencia: la migración se aplica DOS veces seguidas dentro del humo, sin error, y queda registrada una vez (marcador 08P1); la
--     cuenta de compras y su `updated_at` no cambian; toda compra que ya existía queda con `pagos_revision = 0`, `pagos_con_igv = false`
--     y sin partes;
--   * estructura: columnas de `compras` y de `compra_pagos` (sin `activo`), restricciones, índices, trigger, RLS sin políticas,
--     privilegios exactos de la tabla y de las seis funciones (security invoker, search_path vacío, execute solo para service_role);
--   * `crear_compra_con_pagos`: crea compra y partes, `pagos_revision = 1`, evento `definir_pagos` después de `crear`; si los pagos fallan
--     (CP003, CP002) la excepción deshace también la compra; sin `pagos_con_igv`, `datos_invalidos` sin crear nada; un `ok:false` de
--     `crear_compra` vuelve tal cual;
--   * `compra_escribir_pagos`: forma (1 a 24 partes, monto con dos decimales, fecha inexistente, id ajeno o repetido), orden de lectura
--     estable (fecha, tipo, orden de escritura), parte pagada inmutable (CP001) y `pagado_no_admitido` (CP002);
--   * `guardar_pagos_compra`: permisos derivados de `perfiles` (comprador ajeno aunque no diga `restringido`, perfil inactivo), compra
--     cancelada, `pagos_cambio`, `en_aprobacion` solo con partes, `motivo_requerido` con OC, sube `pagos_revision` y `updated_by_*` y NO
--     `revision`; cambiar solo la casilla es `editar_pagos` y la foto difiere solo en `con_igv`;
--   * `marcar_pago_compra`: comprador en compra ajena con OC, nombre leído de `perfiles` (no del cuerpo), fecha futura, borrador,
--     desestimada, cancelada después de la OC, `esperado` distinto, dos veces, perfil inactivo, dos partes de la misma compra sin chocar;
--   * `desmarcar_pago_compra`: perfil comprador aunque el actor diga admin, sin motivo, ok con evento y motivo, parte sin pagar, parte de
--     otra compra.
-- Desde la 0066 (marcador 08P1b, ajustes tras QA y seguridad) el humo aplica también la 0066 (dos veces) después de la 0065, para probar
-- las funciones VIGENTES, y suma la sección 8:
--   * lista blanca de roles: un rol que no es ninguno de los cuatro (se simula ampliando `perfiles_rol_check` dentro de la transacción)
--     recibe `sin_permiso` en `guardar_pagos_compra` y en `marcar_pago_compra` sin escribir nada; admin y gerente_compras siguen sin
--     restricción en el borrador de otro;
--   * textos del historial: los resúmenes de `marcar_pago` y `desmarcar_pago` llevan la fecha «15-mar-27» (comparación exacta, con una
--     lista de meses propia del humo) y «se quitó» con tilde.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0065_forma_de_pago.sql` y luego la 0066):
--   1. service postgresql start            (o pg_ctlcluster 16 main start)
--   2. bash scripts/validar-migraciones-local.sh
--   3. bash scripts/correr-humos.sh scripts/humo-0065.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfiles «Humo 65 …», @example.invalid, proveedores
-- «PROVEEDOR NORTE H65» y «TALLER SUR H65»).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

-- Foto de las compras ANTES de volver a aplicar la migración (la base ya viene migrada por validar-migraciones-local.sh).
create temp table antes as
  select count(*)::integer as n, md5(coalesce(string_agg(id::text || ':' || updated_at::text || ':' || revision, ',' order by id), '')) as huella
    from public.compras;

\o /dev/null
\i supabase/migrations/0065_forma_de_pago.sql
\i supabase/migrations/0065_forma_de_pago.sql
-- La 0065 deja las funciones de su versión; la 0066 las reemplaza por las vigentes (y también se aplica dos veces: idempotente).
\i supabase/migrations/0066_forma_de_pago_ajustes.sql
\i supabase/migrations/0066_forma_de_pago_ajustes.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table k (n text primary key, v uuid);
create temp table res (n text primary key, v jsonb);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8065-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.kk(x text) returns uuid language sql as $f$ select v from k where n = x $f$;
create or replace function pg_temp.rs(x text) returns jsonb language sql as $f$ select v from res where n = x $f$;
-- Primer día del mes de hoy + o meses.
create or replace function pg_temp.m(o integer) returns date language sql stable as $f$
  select (date_trunc('month', now() at time zone 'America/Lima') + make_interval(months => o))::date $f$;
create or replace function pg_temp.hoy() returns date language sql stable as $f$ select (now() at time zone 'America/Lima')::date $f$;
create or replace function pg_temp.f(d date) returns text language sql immutable as $f$ select to_char(d, 'YYYY-MM-DD') $f$;
-- «15-mar-27», el rótulo de fecha del historial de pagos (0066), con su PROPIA lista de meses es-PE («set» para septiembre): así el humo no
-- se compara contra la misma expresión que prueba.
create or replace function pg_temp.fc(d date) returns text language sql immutable as $f$
  select to_char(d, 'DD') || '-' || (array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'])[extract(month from d)::integer]
         || '-' || to_char(d, 'YY') $f$;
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
-- Ejecuta `q` con otro rol y devuelve 'ok' o el SQLSTATE (para probar privilegios).
create or replace function pg_temp.como(rol text, q text) returns text language plpgsql as $f$
begin
  execute format('set local role %I', rol);
  execute q;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end $f$;
create or replace function pg_temp.crear(p jsonb, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.crear_compra_con_pagos(%L::jsonb, %L::jsonb)', p, a)) $f$;
create or replace function pg_temp.guardar(c uuid, rev integer, con_igv boolean, pagos jsonb, motivo text, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.guardar_pagos_compra(%L::uuid, %s, %s, %L::jsonb, %L, %L::jsonb)',
                            c, coalesce(rev::text, 'null'), coalesce(con_igv::text, 'null'), pagos, motivo, a)) $f$;
create or replace function pg_temp.marcar(c uuid, p uuid, fecha date, esperado jsonb, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.marcar_pago_compra(%L::uuid, %L::uuid, %L::date, %L::jsonb, %L::jsonb)', c, p, fecha, esperado, a)) $f$;
create or replace function pg_temp.desmarcar(c uuid, p uuid, motivo text, esperado jsonb, a jsonb) returns jsonb language sql as $f$
  select pg_temp.api(format('select public.desmarcar_pago_compra(%L::uuid, %L::uuid, %L, %L::jsonb, %L::jsonb)', c, p, motivo, esperado, a)) $f$;
-- `esperado` de una parte tal como está guardada.
create or replace function pg_temp.esp(p uuid) returns jsonb language sql as $f$
  select jsonb_build_object('fecha', to_char(fecha, 'YYYY-MM-DD'), 'monto', monto) from public.compra_pagos where id = p $f$;
create or replace function pg_temp.motivo(v jsonb) returns text language sql immutable as $f$ select coalesce(v ->> 'motivo', v ->> 'error') $f$;
-- Parte i (desde 0) de la compra c en el orden de lectura de la foto.
create or replace function pg_temp.parte(c uuid, i integer) returns uuid language sql as $f$
  select ((public.compra_pagos_foto(c) -> 'partes' -> i) ->> 'id')::uuid $f$;
create or replace function pg_temp.pp(tipo text, fecha date, monto numeric, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('tipo', tipo, 'fecha', to_char(fecha, 'YYYY-MM-DD'), 'monto', monto) || extra $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture: perfiles, maestros mínimos y proveedores
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) select pg_temp.id(n), 'h65-' || n || '@example.invalid' from generate_series(1, 7) n;
insert into public.perfiles (id, email, nombre, rol, activo) values
  (pg_temp.id(1), 'h65-1@example.invalid', 'Humo 65 A', 'admin', true),
  (pg_temp.id(2), 'h65-2@example.invalid', 'Humo 65 P', 'planner', true),
  (pg_temp.id(3), 'h65-3@example.invalid', 'Humo 65 G', 'gerente_compras', true),
  (pg_temp.id(4), 'h65-4@example.invalid', 'Humo 65 C1', 'comprador', true),
  (pg_temp.id(5), 'h65-5@example.invalid', 'Humo 65 C2', 'comprador', true),
  (pg_temp.id(6), 'h65-6@example.invalid', 'Humo 65 X', 'comprador', false),
  (pg_temp.id(7), 'h65-7@example.invalid', 'Humo 65 PI', 'planner', false);
insert into public.generos (codigo, nombre) values ('H65H', 'HOMBRE H65');
insert into public.mundos (codigo, nombre) values ('H65U', 'URBANO H65');
insert into public.lineas (codigo, nombre, temporada) values ('H65D', 'DENIM H65', 'Todo el año');
insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
  select g.id, m.id, l.id, 'GML' from public.generos g, public.mundos m, public.lineas l
  where g.codigo = 'H65H' and m.codigo = 'H65U' and l.codigo = 'H65D';
insert into public.agrupaciones_marca (codigo, nombre) values ('H65AG', 'AGRUPACION H65');
insert into public.marcas (codigo, nombre, agrupacion_marca_id) select 'H65ALFA', 'H65ALFA', a.id from public.agrupaciones_marca a where a.codigo = 'H65AG';
insert into public.proveedores (nombre, es_intercompany, activo) values ('PROVEEDOR NORTE H65', false, true), ('TALLER SUR H65', false, true);
insert into k
  select 'gml', id from public.genero_mundo_linea where linea_id = (select id from public.lineas where codigo = 'H65D')
  union all select 'alfa', id from public.marcas where codigo = 'H65ALFA'
  union all select 'norte', id from public.proveedores where nombre = 'PROVEEDOR NORTE H65'
  union all select 'taller', id from public.proveedores where nombre = 'TALLER SUR H65';

-- Cabecera de compra con una línea de 500 u a 12.00 y entrega en el mes + 2.
create or replace function pg_temp.cab(prov text, ref text, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object(
    'proveedor_id', pg_temp.kk(prov), 'fecha_compra', pg_temp.f(pg_temp.m(-1)), 'moneda', 'USD', 'referencia', ref,
    'lineas', jsonb_build_array(jsonb_build_object(
      'tipo', 'especifica', 'genero_mundo_linea_id', pg_temp.kk('gml'), 'marca_id', pg_temp.kk('alfa'), 'unidades', 500,
      'costo_unitario', 12, 'entregas', jsonb_build_array(jsonb_build_object('periodo', pg_temp.f(pg_temp.m(2)), 'unidades', 500)))))
  || extra $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, estructura, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('idempotencia: aplicada dos veces dentro del humo sin error, registrada una sola vez en migraciones_aplicadas (marcador 08P1)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0065_forma_de_pago' and nota like '%08P1%') = 1),
  ('la cuenta de compras, su updated_at y su revision no cambian al volver a aplicar la migracion',
    (select n from antes) = (select count(*) from public.compras)
    and (select huella from antes) = (select md5(coalesce(string_agg(id::text || ':' || updated_at::text || ':' || revision, ',' order by id), '')) from public.compras)),
  ('compras.pagos_revision integer not null default 0 y compras.pagos_con_igv boolean not null default false',
    (select array_agg(column_name || ':' || udt_name || ':' || is_nullable || ':' || coalesce(column_default, '-') order by column_name)
       from information_schema.columns where table_schema = 'public' and table_name = 'compras'
        and column_name in ('pagos_revision', 'pagos_con_igv'))
    = array['pagos_con_igv:bool:NO:false', 'pagos_revision:int4:NO:0']),
  ('check compras_pagos_revision_check (pagos_revision >= 0)',
    (select pg_get_constraintdef(oid) like '%pagos_revision >= 0%' from pg_constraint
      where conrelid = 'public.compras'::regclass and conname = 'compras_pagos_revision_check')),
  ('las compras que ya existian quedan con pagos_revision 0, pagos_con_igv falso y sin partes',
    (select count(*) from public.compras where pagos_revision <> 0 or pagos_con_igv) = 0
    and (select count(*) from public.compra_pagos) = 0),
  ('compra_pagos: columnas exactas, sin activo',
    (select array_agg(column_name::text || ':' || udt_name || ':' || is_nullable order by ordinal_position)
       from information_schema.columns where table_schema = 'public' and table_name = 'compra_pagos')
    = array['id:uuid:NO', 'compra_id:uuid:NO', 'tipo:text:NO', 'fecha:date:NO', 'monto:numeric:NO', 'nota:text:YES', 'pagado_el:date:YES',
            'pagado_por_id:uuid:YES', 'pagado_por_nombre:text:YES', 'pagado_registrado_at:timestamptz:YES', 'created_at:timestamptz:NO',
            'updated_at:timestamptz:NO']),
  ('compra_pagos.monto es numeric(14,2)',
    (select numeric_precision = 14 and numeric_scale = 2 from information_schema.columns
      where table_schema = 'public' and table_name = 'compra_pagos' and column_name = 'monto')),
  ('compra_pagos: FK a compras restrict y a perfiles set null; checks de monto, nota y pagado',
    (select array_agg(conname::text || '=' || contype::text || '=' || coalesce(confrelid::regclass::text, '-') || '=' || confdeltype::text
                      order by conname::text collate "C")
       from pg_constraint where conrelid = 'public.compra_pagos'::regclass and contype in ('f', 'c'))
    = array['compra_pagos_compra_id_fkey=f=compras=r', 'compra_pagos_monto_check=c=-= ', 'compra_pagos_nota_len_check=c=-= ',
            'compra_pagos_pagado_check=c=-= ', 'compra_pagos_pagado_por_id_fkey=f=perfiles=n']),
  ('indices compra_pagos_compra_id_idx y compra_pagos_pagado_por_id_idx',
    (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'compra_pagos'
       and ((indexname = 'compra_pagos_compra_id_idx' and indexdef like '%(compra_id)')
         or (indexname = 'compra_pagos_pagado_por_id_idx' and indexdef like '%(pagado_por_id)'))) = 2),
  ('trigger set_updated_at en compra_pagos con tg_set_updated_at',
    (select count(*) from pg_trigger where tgrelid = 'public.compra_pagos'::regclass and tgname = 'set_updated_at'
       and tgfoid = 'public.tg_set_updated_at()'::regprocedure) = 1),
  ('RLS activo en compra_pagos y ninguna politica en public',
    (select relrowsecurity from pg_class where oid = 'public.compra_pagos'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public') = 0),
  ('privilegios de compra_pagos: service_role select, insert, update, delete; anon y authenticated ninguno',
    (select array_agg(p order by p) from privs where has_table_privilege('service_role', 'public.compra_pagos', p))
      = array['delete', 'insert', 'select', 'update']
    and (select count(*) from privs cross join unnest(array['anon', 'authenticated']) ro(rol)
          where has_table_privilege(ro.rol, 'public.compra_pagos', privs.p)) = 0),
  ('las seis funciones: security invoker, search_path vacio, execute solo service_role',
    (select count(*) from (values ('public.compra_pagos_foto(uuid)'), ('public.compra_escribir_pagos(uuid, jsonb, boolean)'),
                                  ('public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text)'),
                                  ('public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb)'),
                                  ('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)'),
                                  ('public.crear_compra_con_pagos(jsonb, jsonb)')) f(sig)
       join pg_proc p on p.oid = to_regprocedure(f.sig)
      where not p.prosecdef and p.proconfig = array['search_path=""']
        and has_function_privilege('service_role', f.sig, 'execute')
        and not has_function_privilege('anon', f.sig, 'execute')
        and not has_function_privilege('authenticated', f.sig, 'execute')) = 6),
  ('una sola firma de cada funcion nueva (sin sobrecargas)',
    (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
       and proname in ('compra_pagos_foto', 'compra_escribir_pagos', 'guardar_pagos_compra', 'marcar_pago_compra',
                       'desmarcar_pago_compra', 'crear_compra_con_pagos')) = 6),
  ('crear_compra e importar_compra siguen intactas (una firma cada una)',
    (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('crear_compra', 'importar_compra')) = 2);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. crear_compra_con_pagos (R-13) y orden de lectura (R-4)
-- ---------------------------------------------------------------------------------------------------------------------
-- C1 crea con las partes desordenadas: crédito 30 del mes+4, adelanto 15 del mes+1, crédito 31 del mes+3 (dos créditos misma fecha no).
insert into res values ('c1', pg_temp.crear(pg_temp.cab('norte', 'H65-C1', jsonb_build_object('pagos_con_igv', false, 'pagos', jsonb_build_array(
  pg_temp.pp('credito', pg_temp.m(4) + 29, 4200),
  pg_temp.pp('adelanto', pg_temp.m(1) + 14, 3600, '{"nota": "  al pedir  "}'),
  pg_temp.pp('credito', pg_temp.m(3) + 27, 4200)))), pg_temp.act(4, '{"restringido": true}')));
insert into k values ('C1', (pg_temp.rs('c1') ->> 'compra_id')::uuid);

insert into r (caso, ok) values
  ('crear_compra_con_pagos: ok con la respuesta de crear_compra mas pagos_revision 1 y pagos_con_igv',
    (pg_temp.rs('c1') ->> 'ok')::boolean and pg_temp.rs('c1') ->> 'etapa' = 'negociacion'
    and (pg_temp.rs('c1') ->> 'pagos_revision')::integer = 1 and (pg_temp.rs('c1') ->> 'pagos_con_igv')::boolean = false
    and pg_temp.rs('c1') ? 'lineas'),
  ('la compra queda con 3 partes, pagos_revision 1, revision 0 y pagos_con_igv falso',
    (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('C1')) = 3
    and (select pagos_revision = 1 and revision = 0 and not pagos_con_igv from public.compras where id = pg_temp.kk('C1'))),
  ('foto: partes en orden de lectura (adelanto, credito mes+3, credito mes+4), nota recortada',
    (select array_agg(e ->> 'tipo' || '@' || (e ->> 'fecha') order by o)
       from jsonb_array_elements(public.compra_pagos_foto(pg_temp.kk('C1')) -> 'partes') with ordinality x(e, o))
    = array['adelanto@' || pg_temp.f(pg_temp.m(1) + 14), 'credito@' || pg_temp.f(pg_temp.m(3) + 27), 'credito@' || pg_temp.f(pg_temp.m(4) + 29)]
    and public.compra_pagos_foto(pg_temp.kk('C1')) -> 'partes' -> 0 ->> 'nota' = 'al pedir'
    and public.compra_pagos_foto(pg_temp.kk('C1')) ->> 'con_igv' = 'false'),
  ('eventos: crear y despues definir_pagos (antes = foto vacia, despues = foto con 3 partes), a nombre del actor',
    (select array_agg(accion order by created_at, id) from public.compra_eventos where compra_id = pg_temp.kk('C1')) = array['crear', 'definir_pagos']
    and (select antes = '{"con_igv": false, "partes": []}'::jsonb and jsonb_array_length(despues -> 'partes') = 3
               and perfil_id = pg_temp.id(4) and resumen like 'Forma de pago definida: 3 parte(s), total USD 12,000.00, sin IGV'
           from public.compra_eventos where compra_id = pg_temp.kk('C1') and accion = 'definir_pagos'));

-- Misma fecha y mismo tipo: se conserva el orden en que se escribieron (created_at = clock_timestamp()).
insert into res values ('c_orden', pg_temp.crear(pg_temp.cab('norte', 'H65-ORDEN', jsonb_build_object('pagos_con_igv', true, 'pagos', jsonb_build_array(
  pg_temp.pp('credito', pg_temp.m(3), 1, '{"nota": "primera"}'), pg_temp.pp('credito', pg_temp.m(3), 2, '{"nota": "segunda"}'),
  pg_temp.pp('contado', pg_temp.m(3), 3, '{"nota": "contado"}'), pg_temp.pp('adelanto', pg_temp.m(3), 4, '{"nota": "adelanto"}')))), pg_temp.act(2)));
insert into r (caso, ok) values
  ('misma fecha: adelanto, contado, credito; dos creditos iguales en el orden en que se escribieron',
    (select array_agg(e ->> 'nota' order by o)
       from jsonb_array_elements(public.compra_pagos_foto((pg_temp.rs('c_orden') ->> 'compra_id')::uuid) -> 'partes') with ordinality x(e, o))
    = array['adelanto', 'contado', 'primera', 'segunda']);

-- Atomicidad: si los pagos fallan, no queda la compra.
insert into res values
  ('c_monto0', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL1', jsonb_build_object('pagos_con_igv', false, 'pagos', jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 0)))), pg_temp.act(2))),
  ('c_pagado', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL2', jsonb_build_object('pagos_con_igv', false, 'pagos', jsonb_build_array(
      pg_temp.pp('credito', pg_temp.m(3), 10, jsonb_build_object('pagado_el', pg_temp.f(pg_temp.hoy())))))), pg_temp.act(2))),
  ('c_vacio', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL3', jsonb_build_object('pagos_con_igv', false, 'pagos', '[]'::jsonb)), pg_temp.act(2))),
  ('c_sinpagos', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL4', jsonb_build_object('pagos_con_igv', false)), pg_temp.act(2))),
  ('c_sinigv', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL5', jsonb_build_object('pagos', jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)))), pg_temp.act(2))),
  ('c_sinlineas', pg_temp.crear(pg_temp.cab('norte', 'H65-MAL6', jsonb_build_object('pagos_con_igv', false, 'lineas', '[]'::jsonb,
      'pagos', jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)))), pg_temp.act(2)));
insert into r (caso, ok) values
  ('monto 0 -> CP003 pagos_invalidos y la compra NO queda (se deshace con los pagos)',
    pg_temp.rs('c_monto0') ->> 'error' = 'CP003' and pg_temp.rs('c_monto0') ->> 'msg' = 'pagos_invalidos'
    and not exists (select 1 from public.compras where referencia = 'H65-MAL1')),
  ('parte con pagado_el al crear -> CP002 pagado_no_admitido (detail = posicion 0) y la compra NO queda',
    pg_temp.rs('c_pagado') ->> 'error' = 'CP002' and pg_temp.rs('c_pagado') ->> 'detail' = '0'
    and not exists (select 1 from public.compras where referencia = 'H65-MAL2')),
  ('pagos vacios o ausentes -> CP003 y la compra NO queda',
    pg_temp.rs('c_vacio') ->> 'error' = 'CP003' and pg_temp.rs('c_sinpagos') ->> 'error' = 'CP003'
    and not exists (select 1 from public.compras where referencia in ('H65-MAL3', 'H65-MAL4'))),
  ('sin pagos_con_igv -> ok:false datos_invalidos sin crear nada',
    pg_temp.rs('c_sinigv') = '{"ok": false, "motivo": "datos_invalidos"}'::jsonb
    and not exists (select 1 from public.compras where referencia = 'H65-MAL5')),
  ('un ok:false de crear_compra (sin_lineas) vuelve tal cual, sin compra',
    pg_temp.rs('c_sinlineas') = '{"ok": false, "motivo": "sin_lineas"}'::jsonb
    and not exists (select 1 from public.compras where referencia = 'H65-MAL6'));

-- Forma: más de 24 partes, tres decimales, fecha inexistente, monto como texto, nota larga, id ajeno o repetido.
insert into res values
  ('f_25', pg_temp.guardar(pg_temp.kk('C1'), 1, false, (select jsonb_agg(pg_temp.pp('credito', pg_temp.m(3), 1)) from generate_series(1, 25)), null, pg_temp.act(4))),
  ('f_dec', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10.005)), null, pg_temp.act(4))),
  ('f_fecha', pg_temp.guardar(pg_temp.kk('C1'), 1, false, '[{"tipo": "credito", "fecha": "2027-02-30", "monto": 10}]'::jsonb, null, pg_temp.act(4))),
  ('f_texto', pg_temp.guardar(pg_temp.kk('C1'), 1, false, '[{"tipo": "credito", "fecha": "2027-02-10", "monto": "10"}]'::jsonb, null, pg_temp.act(4))),
  ('f_nota', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10, jsonb_build_object('nota', repeat('x', 121)))), null, pg_temp.act(4))),
  ('f_tipo', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(pg_temp.pp('  ', pg_temp.m(3), 10)), null, pg_temp.act(4))),
  ('f_ajeno', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10,
      jsonb_build_object('id', pg_temp.parte((pg_temp.rs('c_orden') ->> 'compra_id')::uuid, 0)))), null, pg_temp.act(4))),
  ('f_rep', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(
      pg_temp.pp('credito', pg_temp.m(3), 10, jsonb_build_object('id', pg_temp.parte(pg_temp.kk('C1'), 0))),
      pg_temp.pp('credito', pg_temp.m(3), 10, jsonb_build_object('id', pg_temp.parte(pg_temp.kk('C1'), 0)))), null, pg_temp.act(4)));
insert into r (caso, ok) values
  ('25 partes, 10.005, 2027-02-30, monto como texto, nota de 121, tipo vacio, id de otra compra e id repetido -> CP003',
    (select count(*) from unnest(array['f_25', 'f_dec', 'f_fecha', 'f_texto', 'f_nota', 'f_tipo', 'f_ajeno', 'f_rep']) x
      where pg_temp.rs(x) ->> 'error' = 'CP003') = 8),
  ('los CP003 no dejaron rastro: C1 sigue con sus 3 partes y pagos_revision 1',
    (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('C1')) = 3
    and (select pagos_revision from public.compras where id = pg_temp.kk('C1')) = 1);
insert into res values
  ('f_001', pg_temp.guardar(pg_temp.kk('C1'), 1, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 0.01)), null, pg_temp.act(4)));
insert into r (caso, ok) values
  ('0.01 pasa (C1 queda con una sola parte y pagos_revision 2: quitar partes borra las filas)',
    (pg_temp.rs('f_001') ->> 'ok')::boolean and (pg_temp.rs('f_001') ->> 'pagos_revision')::integer = 2
    and pg_temp.rs('f_001') ->> 'accion' = 'editar_pagos'
    and (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('C1')) = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. guardar_pagos_compra: permisos, concurrencia, aprobación, motivo y revisión (R-6, R-14, R-15, R-16, R-26)
-- ---------------------------------------------------------------------------------------------------------------------
-- C1 vuelve a poner 3 partes (ids de la que queda + dos nuevas).
insert into res values ('g_c1', pg_temp.guardar(pg_temp.kk('C1'), 2, false, jsonb_build_array(
  pg_temp.pp('adelanto', pg_temp.m(1) + 14, 3600, jsonb_build_object('id', pg_temp.parte(pg_temp.kk('C1'), 0))),
  pg_temp.pp('credito', pg_temp.m(3) + 27, 4200), pg_temp.pp('credito', pg_temp.m(4) + 29, 4200)), null, pg_temp.act(4)));
insert into res values
  ('g_c2', pg_temp.guardar(pg_temp.kk('C1'), 3, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, pg_temp.act(5))),
  ('g_viejo', pg_temp.guardar(pg_temp.kk('C1'), 2, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, pg_temp.act(4))),
  ('g_inact', pg_temp.guardar(pg_temp.kk('C1'), 3, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, pg_temp.act(7))),
  ('g_sinperfil', pg_temp.guardar(pg_temp.kk('C1'), 3, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, '{"nombre": "Nadie"}'::jsonb)),
  ('g_nulo', pg_temp.guardar(pg_temp.kk('C1'), 3, null, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, pg_temp.act(4))),
  ('g_noexiste', pg_temp.guardar(pg_temp.id(999), 0, false, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(3), 10)), null, pg_temp.act(2))),
  ('g_cero', pg_temp.guardar(pg_temp.kk('C1'), 3, false, '[]'::jsonb, null, pg_temp.act(4)));
insert into r (caso, ok) values
  ('C1 edita los pagos de su borrador: ok, editar_pagos, pagos_revision 3, revision intacta, updated_by de perfiles',
    (pg_temp.rs('g_c1') ->> 'ok')::boolean and (pg_temp.rs('g_c1') ->> 'pagos_revision')::integer = 3
    and (select revision = 0 and updated_by_id = pg_temp.id(4) and updated_by_nombre = 'Humo 65 C1' from public.compras where id = pg_temp.kk('C1'))),
  ('C2 (comprador, SIN restringido en el actor) en el borrador de C1 -> solo_borrador_propio',
    pg_temp.motivo(pg_temp.rs('g_c2')) = 'solo_borrador_propio'),
  ('pagos_revision vieja -> pagos_cambio',
    pg_temp.motivo(pg_temp.rs('g_viejo')) = 'pagos_cambio'),
  ('perfil inactivo y actor sin perfil -> sin_permiso',
    pg_temp.motivo(pg_temp.rs('g_inact')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('g_sinperfil')) = 'sin_permiso'),
  ('p_con_igv nulo -> datos_invalidos; compra inexistente -> no_encontrada',
    pg_temp.motivo(pg_temp.rs('g_nulo')) = 'datos_invalidos' and pg_temp.motivo(pg_temp.rs('g_noexiste')) = 'no_encontrada'),
  ('una compra con partes no vuelve a cero (CP003) y no cambia nada',
    pg_temp.rs('g_cero') ->> 'error' = 'CP003'
    and (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('C1')) = 3
    and (select pagos_revision from public.compras where id = pg_temp.kk('C1')) = 3);

-- Ojo: todo el humo es UNA transacción, así que los eventos escritos con `now()` comparten `created_at` y no se pueden ordenar por él
-- (en producción cada llamada es su propia transacción). Por eso los eventos se buscan por contenido, no por orden.
-- Solo la casilla (R-26): editar_pagos, sube pagos_revision, la foto difiere solo en con_igv.
insert into res values ('g_igv', pg_temp.guardar(pg_temp.kk('C1'), 3, true,
  (select jsonb_agg(jsonb_build_object('id', e ->> 'id', 'tipo', e ->> 'tipo', 'fecha', e ->> 'fecha', 'monto', (e ->> 'monto')::numeric, 'nota', e -> 'nota') order by o)
     from jsonb_array_elements(public.compra_pagos_foto(pg_temp.kk('C1')) -> 'partes') with ordinality x(e, o)), null, pg_temp.act(4)));
insert into r (caso, ok) values
  ('cambiar solo la casilla: editar_pagos, pagos_revision 4, antes y despues iguales salvo con_igv',
    (pg_temp.rs('g_igv') ->> 'ok')::boolean and (pg_temp.rs('g_igv') ->> 'pagos_revision')::integer = 4
    and pg_temp.rs('g_igv') ->> 'accion' = 'editar_pagos'
    and (select antes - 'con_igv' = despues - 'con_igv' and antes ->> 'con_igv' = 'false' and despues ->> 'con_igv' = 'true'
           from public.compra_eventos where compra_id = pg_temp.kk('C1') and accion = 'editar_pagos' and despues ->> 'con_igv' = 'true')
    and (select count(*) from public.compra_eventos where compra_id = pg_temp.kk('C1') and accion = 'editar_pagos' and despues ->> 'con_igv' = 'true') = 1);

-- Aprobación JPA sin partes: P completa (definir_pagos); con partes, en_aprobacion. Comprador dueño también completa la suya.
insert into res values ('jpa', pg_temp.api(format('select public.crear_compra(%L::jsonb, %L::jsonb)', pg_temp.cab('norte', 'H65-JPA'), pg_temp.act(4))));
insert into k values ('JPA', (pg_temp.rs('jpa') ->> 'compra_id')::uuid);
update public.compras set etapa = 'aprobacion_jpa' where id = pg_temp.kk('JPA');
insert into res values ('jpa_c2', pg_temp.guardar(pg_temp.kk('JPA'), 0, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 6000)), null, pg_temp.act(5)));
insert into res values ('jpa_p', pg_temp.guardar(pg_temp.kk('JPA'), 0, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 6000)), null, pg_temp.act(2)));
insert into res values ('jpa_p2', pg_temp.guardar(pg_temp.kk('JPA'), 1, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 6000)), null, pg_temp.act(2)));
insert into r (caso, ok) values
  ('aprobacion JPA sin partes: C2 (no es suya) -> solo_borrador_propio; P completa -> ok, definir_pagos sin motivo',
    pg_temp.motivo(pg_temp.rs('jpa_c2')) = 'solo_borrador_propio'
    and (pg_temp.rs('jpa_p') ->> 'ok')::boolean and pg_temp.rs('jpa_p') ->> 'accion' = 'definir_pagos'
    and (select count(*) from public.compra_eventos where compra_id = pg_temp.kk('JPA') and accion = 'definir_pagos' and motivo is null) = 1),
  ('aprobacion JPA con partes ya guardadas -> en_aprobacion con detalle.etapa',
    pg_temp.motivo(pg_temp.rs('jpa_p2')) = 'en_aprobacion' and pg_temp.rs('jpa_p2') -> 'detalle' ->> 'etapa' = 'aprobacion_jpa');

-- Compra con OC emitida (carga inicial confirmada) sin partes, y otra que se cancelará después de la OC; una desestimada.
insert into public.compras (id, proveedor_id, origen, estado, fecha_compra, moneda, referencia, perfil_id) values
  (pg_temp.id(101), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H65-OC', pg_temp.id(2)),
  (pg_temp.id(102), pg_temp.kk('taller'), 'carga_inicial', 'confirmada', pg_temp.m(-1), 'PEN', 'H65-OCX', pg_temp.id(2)),
  (pg_temp.id(103), pg_temp.kk('taller'), 'comprador', 'borrador', pg_temp.m(-1), 'PEN', 'H65-DES', pg_temp.id(4));
insert into k values ('OC', pg_temp.id(101)), ('OCX', pg_temp.id(102)), ('DES', pg_temp.id(103));
insert into res values
  ('oc_sinmotivo', pg_temp.guardar(pg_temp.kk('OC'), 0, true, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(1), 4720), pg_temp.pp('credito', pg_temp.m(2), 4720)), null, pg_temp.act(2))),
  ('oc_c1', pg_temp.guardar(pg_temp.kk('OC'), 0, true, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(1), 4720)), 'quiero', pg_temp.act(4))),
  ('oc_p', pg_temp.guardar(pg_temp.kk('OC'), 0, true, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(1), 4720), pg_temp.pp('credito', pg_temp.m(2), 4720)), '  Condiciones del proveedor  ', pg_temp.act(2))),
  ('ocx_g', pg_temp.guardar(pg_temp.kk('OCX'), 0, false, jsonb_build_array(pg_temp.pp('adelanto', pg_temp.m(-1) + 3, 1000), pg_temp.pp('contado', pg_temp.m(1), 2000)), 'carga', pg_temp.act(3))),
  ('des_c1', pg_temp.guardar(pg_temp.kk('DES'), 0, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 500)), null, pg_temp.act(4)));
update public.compras set estado = 'cancelada', cancelada_at = now(), motivo_cancelacion = 'humo' where id = pg_temp.id(103);
update public.compras set estado = 'cancelada', cancelada_at = now(), motivo_cancelacion = 'humo' where id = pg_temp.id(102);
insert into res values ('des_p', pg_temp.guardar(pg_temp.kk('DES'), 1, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 600)), 'x', pg_temp.act(2)));
insert into r (caso, ok) values
  ('fixture: OC en oc_emitida, OCX cancelada despues de la OC (oc_emitida) y DES desestimada',
    (select array_agg(referencia || ':' || estado || ':' || etapa order by referencia) from public.compras where id in (pg_temp.id(101), pg_temp.id(102), pg_temp.id(103)))
    = array['H65-DES:cancelada:desestimada', 'H65-OC:confirmada:oc_emitida', 'H65-OCX:cancelada:oc_emitida']),
  ('con OC: P sin motivo -> motivo_requerido; C1 -> solo_borrador_propio',
    pg_temp.motivo(pg_temp.rs('oc_sinmotivo')) = 'motivo_requerido' and pg_temp.motivo(pg_temp.rs('oc_c1')) = 'solo_borrador_propio'),
  ('con OC: P con motivo -> ok, definir_pagos con el motivo recortado; revision intacta, pagos_con_igv verdadero',
    (pg_temp.rs('oc_p') ->> 'ok')::boolean
    and (select count(*) from public.compra_eventos where compra_id = pg_temp.kk('OC') and accion = 'definir_pagos' and motivo = 'Condiciones del proveedor'
           and resumen = 'Forma de pago definida: 2 parte(s), total PEN 9,440.00, con IGV' and usuario_nombre = 'Humo 65 P') = 1
    and (select revision = 0 and pagos_con_igv and pagos_revision = 1 from public.compras where id = pg_temp.kk('OC'))),
  ('desestimada y cancelada despues de la OC -> compra_cancelada',
    pg_temp.motivo(pg_temp.rs('des_p')) = 'compra_cancelada'
    and pg_temp.motivo(pg_temp.guardar(pg_temp.kk('OCX'), 1, false, jsonb_build_array(pg_temp.pp('contado', pg_temp.m(1), 2000)), 'x', pg_temp.act(2))) = 'compra_cancelada');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. marcar_pago_compra (R-7, R-15)
-- ---------------------------------------------------------------------------------------------------------------------
insert into k values ('OC_1', pg_temp.parte(pg_temp.kk('OC'), 0)), ('OC_2', pg_temp.parte(pg_temp.kk('OC'), 1));
create temp table snap as
  select revision, pagos_revision, updated_at from public.compras where id = pg_temp.id(101);

insert into res values
  ('m_futura', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy() + 1, pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(4))),
  ('m_2019', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), date '2019-12-31', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(4))),
  ('m_monto', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy(), jsonb_build_object('fecha', pg_temp.f(pg_temp.m(1)), 'monto', 4000), pg_temp.act(4))),
  ('m_fecha', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy(), jsonb_build_object('fecha', pg_temp.f(pg_temp.m(1) + 1), 'monto', 4720), pg_temp.act(4))),
  ('m_montotexto', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy(), jsonb_build_object('fecha', pg_temp.f(pg_temp.m(1)), 'monto', 'mucho'), pg_temp.act(4))),
  ('m_inact', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy(), pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(6))),
  ('m_ajena', pg_temp.marcar(pg_temp.kk('C1'), pg_temp.kk('OC_1'), pg_temp.hoy(), pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(4))),
  ('m_borr', pg_temp.marcar(pg_temp.kk('C1'), pg_temp.parte(pg_temp.kk('C1'), 0), pg_temp.hoy(), pg_temp.esp(pg_temp.parte(pg_temp.kk('C1'), 0)), pg_temp.act(2))),
  ('m_des', pg_temp.marcar(pg_temp.kk('DES'), pg_temp.parte(pg_temp.kk('DES'), 0), pg_temp.hoy(), pg_temp.esp(pg_temp.parte(pg_temp.kk('DES'), 0)), pg_temp.act(2)));
insert into r (caso, ok) values
  ('marcar con fecha futura o anterior a 2020 -> fecha_invalida',
    pg_temp.motivo(pg_temp.rs('m_futura')) = 'fecha_invalida' and pg_temp.motivo(pg_temp.rs('m_2019')) = 'fecha_invalida'),
  ('esperado con otro monto, otra fecha o un monto que no es numero -> pago_cambio',
    pg_temp.motivo(pg_temp.rs('m_monto')) = 'pago_cambio' and pg_temp.motivo(pg_temp.rs('m_fecha')) = 'pago_cambio'
    and pg_temp.motivo(pg_temp.rs('m_montotexto')) = 'pago_cambio'),
  ('perfil inactivo -> sin_permiso; parte de otra compra -> pago_no_encontrado',
    pg_temp.motivo(pg_temp.rs('m_inact')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('m_ajena')) = 'pago_no_encontrado'),
  ('borrador y desestimada -> sin_oc_emitida',
    pg_temp.motivo(pg_temp.rs('m_borr')) = 'sin_oc_emitida' and pg_temp.motivo(pg_temp.rs('m_des')) = 'sin_oc_emitida'),
  ('los rechazos no tocaron nada (partes sin pagar, pagos_revision igual)',
    (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('OC') and pagado_el is not null) = 0
    and (select pagos_revision from public.compras where id = pg_temp.kk('OC')) = (select pagos_revision from snap));

-- C1 (comprador) marca la parte 1 de una compra con OC que no creó; el nombre del cuerpo («Cuerpo 4») NO se usa.
insert into res values ('m_c1', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy() - 1, pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(4)));
-- G marca la parte 2 con el `esperado` de esa parte: no choca con la marca de C1 (sin pagos_revision).
insert into res values ('m_g', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_2'), pg_temp.hoy(), pg_temp.esp(pg_temp.kk('OC_2')), pg_temp.act(3)));
insert into res values ('m_dos', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), pg_temp.hoy(), pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(2)));
insert into res values ('m_ocx', pg_temp.marcar(pg_temp.kk('OCX'), pg_temp.parte(pg_temp.kk('OCX'), 0), pg_temp.hoy(), pg_temp.esp(pg_temp.parte(pg_temp.kk('OCX'), 0)), pg_temp.act(5)));
insert into r (caso, ok) values
  ('C1 marca en compra ajena con OC: ok; pagado_el ayer, pagado_por C1 y su nombre leido de perfiles (no del cuerpo)',
    (pg_temp.rs('m_c1') ->> 'ok')::boolean and (pg_temp.rs('m_c1') ->> 'pago_id')::uuid = pg_temp.kk('OC_1')
    and (select pagado_el = pg_temp.hoy() - 1 and pagado_por_id = pg_temp.id(4) and pagado_por_nombre = 'Humo 65 C1' and pagado_registrado_at is not null
           from public.compra_pagos where id = pg_temp.kk('OC_1'))),
  ('marcar sube pagos_revision y updated_by_*, NO revision; evento marcar_pago con antes/despues de la parte y resumen «Crédito 1 de 2»',
    (select revision = (select revision from snap) and pagos_revision = (select pagos_revision from snap) + 2
            and updated_by_id = pg_temp.id(3) and updated_by_nombre = 'Humo 65 G'
       from public.compras where id = pg_temp.kk('OC'))
    and (select antes ->> 'pagado_el' is null and despues ->> 'pagado_el' = pg_temp.f(pg_temp.hoy() - 1) and linea_id is null
                and resumen = 'Pagos: Crédito 1 de 2 (PEN 4,720.00) · pagado el ' || pg_temp.fc(pg_temp.hoy() - 1) and usuario_nombre = 'Humo 65 C1' and perfil_id = pg_temp.id(4)
           from public.compra_eventos where compra_id = pg_temp.kk('OC') and accion = 'marcar_pago' and antes ->> 'id' = pg_temp.kk('OC_1')::text)),
  ('dos personas marcan dos partes distintas de la misma compra: las dos pasan (G marca «Crédito 2 de 2»)',
    (pg_temp.rs('m_g') ->> 'ok')::boolean
    and (select resumen like 'Pagos: Crédito 2 de 2 %' from public.compra_eventos where compra_id = pg_temp.kk('OC') and accion = 'marcar_pago' and antes ->> 'id' = pg_temp.kk('OC_2')::text)),
  ('marcar dos veces -> ya_pagado', pg_temp.motivo(pg_temp.rs('m_dos')) = 'ya_pagado'),
  ('compra cancelada despues de la OC: C2 marca -> ok', (pg_temp.rs('m_ocx') ->> 'ok')::boolean);

-- Después de que alguien marcó, un PUT con la pagos_revision vieja choca (R-15).
insert into res values ('g_tras_marca', pg_temp.guardar(pg_temp.kk('OC'), 1, true, jsonb_build_array(pg_temp.pp('credito', pg_temp.m(1), 4720)), 'x', pg_temp.act(2)));
insert into r (caso, ok) values
  ('guardar con la pagos_revision de antes de las marcas -> pagos_cambio', pg_temp.motivo(pg_temp.rs('g_tras_marca')) = 'pagos_cambio');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Parte pagada inmutable (R-9)
-- ---------------------------------------------------------------------------------------------------------------------
-- OC: parte 1 y 2 pagadas. Se agrega una tercera sin pagar para probar que las otras sí se cambian.
create or replace function pg_temp.lista_oc(monto1 numeric, fecha1 date, con_2 boolean, extra jsonb default '[]'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_array(pg_temp.pp('credito', fecha1, monto1, jsonb_build_object('id', pg_temp.kk('OC_1'), 'nota', 'pagada, nota nueva')))
         || case when con_2 then jsonb_build_array(pg_temp.pp('credito', pg_temp.m(2), 4720, jsonb_build_object('id', pg_temp.kk('OC_2')))) else '[]'::jsonb end
         || extra $f$;
insert into res values
  ('i_monto', pg_temp.guardar(pg_temp.kk('OC'), 3, true, pg_temp.lista_oc(4000, pg_temp.m(1), true), 'x', pg_temp.act(2))),
  ('i_fecha', pg_temp.guardar(pg_temp.kk('OC'), 3, true, pg_temp.lista_oc(4720, pg_temp.m(1) + 5, true), 'x', pg_temp.act(2))),
  ('i_tipo', pg_temp.guardar(pg_temp.kk('OC'), 3, true, jsonb_set(pg_temp.lista_oc(4720, pg_temp.m(1), true), '{0,tipo}', '"contado"'), 'x', pg_temp.act(2))),
  ('i_falta', pg_temp.guardar(pg_temp.kk('OC'), 3, true, pg_temp.lista_oc(4720, pg_temp.m(1), false), 'x', pg_temp.act(2))),
  ('i_entrada', pg_temp.guardar(pg_temp.kk('OC'), 3, true, pg_temp.lista_oc(4720, pg_temp.m(1), true,
      jsonb_build_array(pg_temp.pp('credito', pg_temp.m(5), 100, jsonb_build_object('pagado_el', pg_temp.f(pg_temp.hoy()))))), 'x', pg_temp.act(2))),
  ('i_ok', pg_temp.guardar(pg_temp.kk('OC'), 3, true, pg_temp.lista_oc(4720, pg_temp.m(1), true,
      jsonb_build_array(pg_temp.pp('credito', pg_temp.m(5), 100))), 'Tercera cuota', pg_temp.act(2)));
insert into r (caso, ok) values
  ('cambiar monto, fecha o tipo de una parte pagada, o quitarla -> CP001 pago_pagado con el id de la parte',
    pg_temp.rs('i_monto') ->> 'error' = 'CP001' and pg_temp.rs('i_monto') ->> 'msg' = 'pago_pagado'
    and pg_temp.rs('i_monto') ->> 'detail' = pg_temp.kk('OC_1')::text
    and pg_temp.rs('i_fecha') ->> 'error' = 'CP001' and pg_temp.rs('i_tipo') ->> 'error' = 'CP001'
    and pg_temp.rs('i_falta') ->> 'error' = 'CP001' and pg_temp.rs('i_falta') ->> 'detail' = pg_temp.kk('OC_2')::text),
  ('una parte de entrada con pagado_el -> CP002 pagado_no_admitido (detail = posicion 2)',
    pg_temp.rs('i_entrada') ->> 'error' = 'CP002' and pg_temp.rs('i_entrada') ->> 'detail' = '2'),
  ('agregar otra parte y cambiar la nota de una pagada: ok, editar_pagos; las pagadas conservan su marca',
    (pg_temp.rs('i_ok') ->> 'ok')::boolean and pg_temp.rs('i_ok') ->> 'accion' = 'editar_pagos'
    and (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('OC')) = 3
    and (select pagado_el is not null and pagado_por_id = pg_temp.id(4) and nota = 'pagada, nota nueva' from public.compra_pagos where id = pg_temp.kk('OC_1'))
    and (select pagado_el is not null and pagado_por_id = pg_temp.id(3) from public.compra_pagos where id = pg_temp.kk('OC_2'))),
  ('la foto de pagos lleva pagado_el', (select count(*) from jsonb_array_elements(public.compra_pagos_foto(pg_temp.kk('OC')) -> 'partes') e
                                          where e ->> 'pagado_el' is not null) = 2);

-- `p_admite_pagado = true` (lo usará la E2, `importar_compra_con_pagos`; en la E1 nadie lo pasa): una parte nueva con `pagado_el` queda
-- pagada con el `pagado_por_*` que pone el envoltorio; una fecha futura es CP003; cambiar el `pagado_el` de una parte pagada es CP001.
-- Se prueba llamando a la función interna y deshaciendo todo al final (el error propio HU065 revierte el bloque).
create or replace function pg_temp.admite() returns text language plpgsql as $f$
declare
  v text; e1 text; e2 text;
  -- Se leen ANTES de cambiar de rol: service_role no ve las tablas temporales del humo.
  c uuid := pg_temp.kk('JPA');
  p0 uuid := pg_temp.parte(pg_temp.kk('JPA'), 0);
  p_ok jsonb := jsonb_build_array(
      jsonb_build_object('id', p0, 'tipo', 'contado', 'fecha', pg_temp.f(pg_temp.m(2)), 'monto', 6000,
                         'pagado_el', pg_temp.f(pg_temp.hoy()), 'pagado_por_id', pg_temp.id(2), 'pagado_por_nombre', 'Humo 65 P'),
      jsonb_build_object('tipo', 'adelanto', 'fecha', pg_temp.f(pg_temp.m(-1)), 'monto', 10,
                         'pagado_el', pg_temp.f(pg_temp.hoy() - 3), 'pagado_por_id', pg_temp.id(2), 'pagado_por_nombre', 'Humo 65 P'));
  p_fut jsonb := jsonb_build_array(jsonb_build_object('tipo', 'contado', 'fecha', pg_temp.f(pg_temp.m(2)), 'monto', 6000,
                                                      'pagado_el', pg_temp.f(pg_temp.hoy() + 1)));
  p_cambio jsonb;
begin
  begin
    set local role service_role;
    perform public.compra_escribir_pagos(c, p_ok, true);
    select string_agg(tipo || ':' || pagado_el::text || ':' || pagado_por_nombre || ':' || (pagado_registrado_at is not null)::text, ',' order by tipo)
      into v from public.compra_pagos where compra_id = c;
    select jsonb_agg(jsonb_build_object('id', p.id, 'tipo', p.tipo, 'fecha', p.fecha, 'monto', p.monto, 'pagado_el', p.pagado_el - 1))
      into p_cambio from public.compra_pagos p where p.compra_id = c;
    begin
      perform public.compra_escribir_pagos(c, p_fut, true);
      e1 := 'ok';
    exception when others then e1 := sqlstate;
    end;
    begin
      perform public.compra_escribir_pagos(c, p_cambio, true);
      e2 := 'ok';
    exception when others then e2 := sqlstate;
    end;
    raise exception '%', v || '|' || e1 || '|' || e2 using errcode = 'HU065';
  end;
exception
  when sqlstate 'HU065' then
    reset role;
    return sqlerrm;
  when others then
    reset role;
    return 'ERR ' || sqlstate || ' ' || sqlerrm;
end $f$;
insert into r (caso, ok) values
  ('p_admite_pagado = true: marca la parte guardada y la nueva con pagado_por del envoltorio; pagado_el futuro -> CP003; cambiar pagado_el -> CP001',
    pg_temp.admite() = 'adelanto:' || (pg_temp.hoy() - 3)::text || ':Humo 65 P:true,contado:' || pg_temp.hoy()::text || ':Humo 65 P:true|CP003|CP001'),
  ('y no dejo rastro: JPA sigue con una parte sin pagar',
    (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('JPA')) = 1
    and (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('JPA') and pagado_el is not null) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. desmarcar_pago_compra (R-8)
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('d_c1', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), 'me equivoque', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(4, '{"rol": "admin", "restringido": false}'))),
  ('d_pi', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), 'x', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(7))),
  ('d_sinmotivo', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), '   ', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(2))),
  ('d_largo', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), repeat('x', 301), pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(2))),
  ('d_cambio', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), 'x', jsonb_build_object('fecha', pg_temp.f(pg_temp.m(1)), 'monto', 1), pg_temp.act(2))),
  ('d_ajena', pg_temp.desmarcar(pg_temp.kk('OCX'), pg_temp.kk('OC_1'), 'x', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(2))),
  ('d_nopag', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.parte(pg_temp.kk('OC'), 2), 'x', pg_temp.esp(pg_temp.parte(pg_temp.kk('OC'), 2)), pg_temp.act(2)));
insert into r (caso, ok) values
  ('perfil comprador aunque el actor diga rol admin -> sin_permiso; planner inactivo -> sin_permiso',
    pg_temp.motivo(pg_temp.rs('d_c1')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('d_pi')) = 'sin_permiso'),
  ('P sin motivo o con 301 caracteres -> motivo_requerido; esperado distinto -> pago_cambio; parte de otra compra -> pago_no_encontrado',
    pg_temp.motivo(pg_temp.rs('d_sinmotivo')) = 'motivo_requerido' and pg_temp.motivo(pg_temp.rs('d_largo')) = 'motivo_requerido'
    and pg_temp.motivo(pg_temp.rs('d_cambio')) = 'pago_cambio' and pg_temp.motivo(pg_temp.rs('d_ajena')) = 'pago_no_encontrado'),
  ('parte sin pagar -> no_pagado', pg_temp.motivo(pg_temp.rs('d_nopag')) = 'no_pagado'),
  ('los rechazos no tocaron la parte pagada',
    (select pagado_el is not null from public.compra_pagos where id = pg_temp.kk('OC_1')));

create temp table snap2 as select revision, pagos_revision from public.compras where id = pg_temp.id(101);
insert into res values ('d_g', pg_temp.desmarcar(pg_temp.kk('OC'), pg_temp.kk('OC_1'), '  Pago devuelto por el banco  ', pg_temp.esp(pg_temp.kk('OC_1')), pg_temp.act(3)));
insert into r (caso, ok) values
  ('G desmarca con motivo: ok; las cuatro columnas de pagado quedan nulas',
    (pg_temp.rs('d_g') ->> 'ok')::boolean
    and (select pagado_el is null and pagado_por_id is null and pagado_por_nombre is null and pagado_registrado_at is null
           from public.compra_pagos where id = pg_temp.kk('OC_1'))),
  ('desmarcar sube pagos_revision, no revision; evento desmarcar_pago con el motivo recortado y la parte antes/despues',
    (select revision = (select revision from snap2) and pagos_revision = (select pagos_revision from snap2) + 1 from public.compras where id = pg_temp.kk('OC'))
    and (select motivo = 'Pago devuelto por el banco' and antes ->> 'pagado_el' is not null and despues ->> 'pagado_el' is null
                and despues ? 'pagado_el' and perfil_id = pg_temp.id(3)
                and resumen = 'Pagos: Crédito 1 de 3 (PEN 4,720.00) · se quitó la marca de pagado del ' || pg_temp.fc(pg_temp.hoy() - 1)
           from public.compra_eventos where compra_id = pg_temp.kk('OC') and accion = 'desmarcar_pago')),
  ('una vez desmarcada, la parte ya se puede cambiar (guardar con la pagos_revision vigente)',
    (pg_temp.guardar(pg_temp.kk('OC'), (select pagos_revision from public.compras where id = pg_temp.kk('OC')), true,
       pg_temp.lista_oc(4000, pg_temp.m(1), true), 'ajuste', pg_temp.act(2)) ->> 'ok')::boolean);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Historial e integridad
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('las acciones nuevas solo aparecen en compras del humo y con linea_id nulo',
    (select count(*) from public.compra_eventos where accion in ('definir_pagos', 'editar_pagos', 'marcar_pago', 'desmarcar_pago') and linea_id is not null) = 0),
  ('check de la tabla: monto 0 directo -> 23514; pagado_el sin pagado_registrado_at -> 23514',
    pg_temp.api(format('insert into public.compra_pagos (compra_id, tipo, fecha, monto) values (%L, ''credito'', current_date, 0) returning null::jsonb', pg_temp.kk('OC'))) ->> 'error' = '23514'
    and pg_temp.api(format('insert into public.compra_pagos (compra_id, tipo, fecha, monto, pagado_el) values (%L, ''credito'', current_date, 1, current_date) returning null::jsonb', pg_temp.kk('OC'))) ->> 'error' = '23514'),
  ('authenticated y anon no pueden ejecutar crear_compra_con_pagos ni guardar_pagos_compra (42501)',
    pg_temp.como('authenticated', 'select public.crear_compra_con_pagos(''{}''::jsonb, ''{}''::jsonb)') = '42501'
    and pg_temp.como('anon', format('select public.guardar_pagos_compra(%L::uuid, 0, true, ''[]''::jsonb, null, ''{}''::jsonb)', pg_temp.kk('OC'))) = '42501'
    and pg_temp.como('authenticated', 'select count(*) from public.compra_pagos') = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Ajustes de la 0066 (08P1b): lista blanca de roles y textos del historial
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0066 aplicada dos veces dentro del humo sin error, registrada una sola vez en migraciones_aplicadas (marcador 08P1b)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0066_forma_de_pago_ajustes' and nota like '%08P1b%') = 1),
  ('0066: las definiciones vigentes ya no llevan DD/MM/YYYY ni «se quito» sin tilde, y usan compra_mes_corto',
    (select bool_and(pg_get_functiondef(to_regprocedure(sig)) not like '%DD/MM/YYYY%'
                     and pg_get_functiondef(to_regprocedure(sig)) like '%compra_mes_corto%')
       from (values ('public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb)'), ('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)')) v(sig))
    and pg_get_functiondef('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)'::regprocedure) like '%se quitó la marca de pagado%'
    and pg_get_functiondef('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)'::regprocedure) not like '%se quito %'),
  ('rotulo de fecha: 15-mar-27 y 01-set-26 (septiembre como «set», igual que MESES_CORTOS)',
    pg_temp.fc(date '2027-03-15') = '15-mar-27' and pg_temp.fc(date '2026-09-01') = '01-set-26');

-- Un rol que no es ninguno de los cuatro: se simula el «rol nuevo de mañana» ampliando el check de `perfiles` DENTRO de la transacción del
-- humo (termina en rollback; la base local no cambia).
alter table public.perfiles
  drop constraint if exists perfiles_rol_check,
  add constraint perfiles_rol_check check (rol in ('admin', 'planner', 'comprador', 'gerente_compras', 'lector_humo'));
insert into auth.users (id, email) values (pg_temp.id(8), 'h65-8@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values (pg_temp.id(8), 'h65-8@example.invalid', 'Humo 65 L', 'lector_humo', true);

insert into k
  select 'OC_libre', p.id from public.compra_pagos p where p.compra_id = pg_temp.kk('OC') and p.pagado_el is null order by p.fecha, p.id limit 1;
create temp table snap3 as
  select id, pagos_revision, updated_at from public.compras where id in (pg_temp.kk('C1'), pg_temp.kk('OC'));
create temp table eventos3 as select count(*)::integer as n from public.compra_eventos;

insert into res values
  ('l_guardar_borr', pg_temp.guardar(pg_temp.kk('C1'), (select pagos_revision from public.compras where id = pg_temp.kk('C1')), false,
      jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 12000)), null, pg_temp.act(8))),
  ('l_guardar_oc', pg_temp.guardar(pg_temp.kk('OC'), (select pagos_revision from public.compras where id = pg_temp.kk('OC')), true,
      pg_temp.lista_oc(4000, pg_temp.m(1), true), 'x', pg_temp.act(8, '{"rol": "admin", "restringido": false}'))),
  ('l_marcar', pg_temp.marcar(pg_temp.kk('OC'), pg_temp.kk('OC_libre'), pg_temp.hoy(), pg_temp.esp(pg_temp.kk('OC_libre')),
      pg_temp.act(8, '{"rol": "admin"}')));
insert into r (caso, ok) values
  ('rol fuera de la lista blanca (aunque el actor diga admin): guardar_pagos_compra -> sin_permiso, en borrador y con OC',
    pg_temp.motivo(pg_temp.rs('l_guardar_borr')) = 'sin_permiso' and pg_temp.motivo(pg_temp.rs('l_guardar_oc')) = 'sin_permiso'),
  ('rol fuera de la lista blanca: marcar_pago_compra -> sin_permiso',
    pg_temp.motivo(pg_temp.rs('l_marcar')) = 'sin_permiso'),
  ('los rechazos del rol desconocido no escribieron nada (partes, pagos_revision, updated_at, eventos)',
    (select count(*) from snap3 s join public.compras c using (id)
      where c.pagos_revision = s.pagos_revision and c.updated_at = s.updated_at) = 2
    and (select pagado_el is null from public.compra_pagos where id = pg_temp.kk('OC_libre'))
    and (select count(*) from public.compra_eventos) = (select n from eventos3));

-- Control: los roles de la lista siguen como antes. G (gerente_compras) y A (admin) guardan en el borrador de C1, que no es suyo.
insert into res values ('l_g', pg_temp.guardar(pg_temp.kk('C1'), (select pagos_revision from public.compras where id = pg_temp.kk('C1')), false,
    jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 12000)), null, pg_temp.act(3)));
insert into res values ('l_a', pg_temp.guardar(pg_temp.kk('C1'), (select pagos_revision from public.compras where id = pg_temp.kk('C1')), false,
    jsonb_build_array(pg_temp.pp('contado', pg_temp.m(2), 11000)), null, pg_temp.act(1)));
insert into r (caso, ok) values
  ('gerente_compras y admin guardan en el borrador de otro: ok (sin restricción por su rol)',
    (pg_temp.rs('l_g') ->> 'ok')::boolean and (pg_temp.rs('l_a') ->> 'ok')::boolean
    and (select count(*) from public.compra_pagos where compra_id = pg_temp.kk('C1')) = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
