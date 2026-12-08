-- Humo SQL de la migración 0043 (M7 07i, versión 0.21.0 · M7 j: seguimiento mensual del año en curso con alerta de desvío):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * `revisiones_seguimiento` (SG11, SG12): RLS activo y sin políticas; anon y authenticated sin ningún privilegio; service_role solo
--     select e insert; columnas, checks, FK (restrict y set null), índices y triggers; los checks uno por uno (`hasta_ventana` primer
--     día de mes y del mismo año, huella de 32 hex, qué ids lleva cada ámbito, confirmar exige nota de 10 caracteres sin contar los
--     bordes, `plan_corto` aceptado y `en_linea` no, semáforo, rol, foto objeto y hasta 16 KB); dos revisiones iguales caben (sin único);
--     inmutable: update, delete y truncate fallan para el dueño (23001) y para service_role (42501); borrar un perfil deja `perfil_id`
--     nulo sin tocar nada más; una proyección con revisiones no se borra (FK restrict);
--   * `venta_seguimiento` (SG14, SG16): estructura (sql, stable, security invoker, search_path vacío, work_mem 16MB, execute solo
--     service_role, sin `--` en el cuerpo, lee `venta_stock_vigente` y no nombra soles, costo ni stock); solo tiendas tipo Tienda (el CD
--     nunca entra); identidad GML/GMLE decidida por la REFERENCIA (no por el nivel de hoy del nodo; una fila GMLE inactiva no cuenta);
--     agrupación de marca por la UNIDAD de marca; grupo "m" de las mismas; un grupo por tienda en detalle; `por_mes`; rangos vacíos;
--     `gml_ids = []`; tuplas en cero omitidas; cargas solo publicadas de los dos rangos; cuadre contra la fuente; orden determinista;
--   * S1 y S2 en `devolver_cola_larga` (SG17): la sección 7 del humo de la 0043 abandonada de 07g §13 (`git show
--     'stash@{0}^3:scripts/humo-0043.sql'`, líneas 712 a 760) con los datos que necesita (filas H43-D1 y H43-D2, perfiles A, B y Z2) y
--     sus funciones `pg_temp`; además, que el cuerpo es el de la 0042 con S1 y S2 (marcas de los dos arreglos, lista fija de 26
--     columnas, códigos DC) y que `reaceptar_propuesta` NO existe;
--   * privilegios: anon y authenticated sin execute en las funciones; service_role ejecuta.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0043_seguimiento_mensual.sql`):
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh        (crea `vector_two_local` con todas las migraciones, dos veces)
--   3. bash scripts/correr-humos.sh scripts/humo-0043.sql   (o: su postgres -c "psql -d vector_two_local -f scripts/humo-0043.sql")
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
--
-- Carga su propio fixture (todo inventado: géneros, líneas, marcas, tiendas y unidades sintéticas; nada de datos reales de Lukers).
-- TODO va dentro de UNA transacción que termina en `rollback`: no deja nada escrito.
\set ON_ERROR_STOP off
\pset pager off
begin;

-- En Supabase `service_role` tiene BYPASSRLS; el rol de la base local no siempre (ver humo-0032).
alter role service_role bypassrls;

-- Dos aplicaciones seguidas de la migración (la doble pasada completa de todas la hace el validador local).
\o /dev/null
\i supabase/migrations/0043_seguimiento_mensual.sql
\i supabase/migrations/0043_seguimiento_mensual.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table tx (k text primary key, v text);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.tk(n text) returns text language sql as $f$ select v from tx where tx.k = $1 $f$;

-- SQLSTATE del error que da `q`, o 'ok' si no falla. `como` es el rol con el que se corre (null = el dueño).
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

-- Mensaje del error que da `q`, o 'ok' si no falla.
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
  return sqlerrm;
end
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('la migracion aplicada dos veces seguidas: un solo registro 0043_seguimiento_mensual en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0043_seguimiento_mensual' and nota like 'M7 07i 0.21.0%') = 1
    and not exists (select 1 from public.migraciones_aplicadas where nombre = '0043_reaceptar_propuesta')),
  ('reaceptar_propuesta NO existe (07g §13 abandonada): solo se tomo devolver_cola_larga del stash',
    to_regprocedure('public.reaceptar_propuesta(jsonb)') is null),
  ('revisiones_seguimiento existe con RLS activo y SIN politicas',
    (select c.relrowsecurity from pg_class c where c.oid = 'public.revisiones_seguimiento'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public' and tablename = 'revisiones_seguimiento') = 0),
  ('anon y authenticated sin NINGUN privilegio sobre revisiones_seguimiento',
    not exists (select 1 from privs, (values ('anon'), ('authenticated')) as x(rol)
                where has_table_privilege(x.rol, 'public.revisiones_seguimiento', privs.p))),
  ('service_role solo select e insert sobre revisiones_seguimiento (sin update, delete, truncate, references ni trigger)',
    (select array_agg(privs.p order by privs.p) from privs where has_table_privilege('service_role', 'public.revisiones_seguimiento', privs.p))
      = array['insert', 'select']),
  ('revisiones_seguimiento: las 20 columnas de la ficha 2.2, en orden, con hasta_ventana date not null',
    (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'revisiones_seguimiento')
      = array['id', 'proyeccion_id', 'anio', 'hasta_ventana', 'huella_cargas', 'ambito', 'genero_id', 'mundo_id', 'gml_id', 'accion',
              'nota', 'diagnostico', 'semaforo', 'foto', 'perfil_id', 'usuario_nombre', 'rol', 'activo', 'created_at', 'updated_at']
    and (select data_type = 'date' and is_nullable = 'NO' from information_schema.columns
          where table_schema = 'public' and table_name = 'revisiones_seguimiento' and column_name = 'hasta_ventana')
    and (select array_agg(column_name::text order by column_name) from information_schema.columns
          where table_schema = 'public' and table_name = 'revisiones_seguimiento' and is_nullable = 'YES')
      = array['genero_id', 'gml_id', 'mundo_id', 'nota', 'perfil_id']),
  ('revisiones_seguimiento: los 15 checks con su nombre',
    (select array_agg(conname::text order by conname::text collate "C") from pg_constraint
      where conrelid = 'public.revisiones_seguimiento'::regclass and contype = 'c')
      = array['revisiones_seguimiento_accion_check', 'revisiones_seguimiento_ambito_catalogo_check', 'revisiones_seguimiento_ambito_check',
              'revisiones_seguimiento_anio_check', 'revisiones_seguimiento_diagnostico_check', 'revisiones_seguimiento_foto_objeto_check',
              'revisiones_seguimiento_foto_tamano_check', 'revisiones_seguimiento_hasta_ventana_anio_check',
              'revisiones_seguimiento_hasta_ventana_dia_check', 'revisiones_seguimiento_huella_cargas_check',
              'revisiones_seguimiento_nota_check', 'revisiones_seguimiento_nota_len_check', 'revisiones_seguimiento_rol_check',
              'revisiones_seguimiento_semaforo_check', 'revisiones_seguimiento_usuario_nombre_len_check']),
  ('el check de diagnostico admite plan_corto (I4) y solo los cuatro que alertan',
    (select pg_get_constraintdef(oid) like '%plan_corto%' and pg_get_constraintdef(oid) like '%plan_inalcanzable%'
            and pg_get_constraintdef(oid) like '%venta_floja%' and pg_get_constraintdef(oid) like '%venta_fuerte%'
            and pg_get_constraintdef(oid) not like '%en_linea%'
       from pg_constraint where conname = 'revisiones_seguimiento_diagnostico_check')),
  ('FK: proyeccion, genero, mundo y gml con restrict; perfil con set null',
    (select array_agg(conname::text || '=' || confdeltype::text order by conname::text collate "C") from pg_constraint
      where conrelid = 'public.revisiones_seguimiento'::regclass and contype = 'f')
      = array['revisiones_seguimiento_genero_id_fkey=r', 'revisiones_seguimiento_gml_id_fkey=r', 'revisiones_seguimiento_mundo_id_fkey=r',
              'revisiones_seguimiento_perfil_id_fkey=n', 'revisiones_seguimiento_proyeccion_id_fkey=r']),
  ('indices: pkey, vigentes (proyeccion_id, hasta_ventana, ambito, created_at desc) y uno por cada FK que no cubre el anterior',
    (select array_agg(indexname::text order by indexname::text collate "C") from pg_indexes
      where schemaname = 'public' and tablename = 'revisiones_seguimiento')
      = array['revisiones_seguimiento_genero_id_idx', 'revisiones_seguimiento_gml_id_idx', 'revisiones_seguimiento_mundo_id_idx',
              'revisiones_seguimiento_perfil_id_idx', 'revisiones_seguimiento_pkey', 'revisiones_seguimiento_vigentes_idx']
    and (select indexdef like '%(proyeccion_id, hasta_ventana, ambito, created_at DESC)%' from pg_indexes
          where indexname = 'revisiones_seguimiento_vigentes_idx')),
  ('sin unico por (proyeccion, ventana, nodo): ningun indice unico salvo la pkey',
    (select count(*) from pg_index i where i.indrelid = 'public.revisiones_seguimiento'::regclass and i.indisunique) = 1),
  ('triggers: inmutable (fila), sin_vaciado (sentencia, truncate) y set_updated_at; inmutable corre antes que set_updated_at',
    (select array_agg(tgname::text order by tgname::text collate "C") from pg_trigger
      where tgrelid = 'public.revisiones_seguimiento'::regclass and not tgisinternal)
      = array['revisiones_seguimiento_inmutable', 'revisiones_seguimiento_sin_vaciado', 'set_updated_at']
    and (select tgtype & 32 = 32 from pg_trigger where tgname = 'revisiones_seguimiento_sin_vaciado'
           and tgrelid = 'public.revisiones_seguimiento'::regclass)),
  ('tg_revisiones_seguimiento_inmutable: security invoker, search_path vacio, execute solo service_role, sin -- en el cuerpo',
    exists (select 1 from pg_proc p where p.proname = 'tg_revisiones_seguimiento_inmutable' and not p.prosecdef
              and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
              and p.prosrc not like '%--%' and p.prosrc like '%restrict_violation%')
    and not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x
                     where p.proname = 'tg_revisiones_seguimiento_inmutable' and (x.grantee = 0
                       or x.grantee in ((select oid from pg_roles where rolname in ('anon', 'authenticated'))))) ),
  ('venta_seguimiento(p jsonb) returns jsonb: sql, stable, security invoker, search_path vacio, work_mem 16MB, una sola sobrecarga',
    (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = 'venta_seguimiento') = 1
    and exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
              where s.nspname = 'public' and p.proname = 'venta_seguimiento'
                and pg_get_function_identity_arguments(p.oid) = 'p jsonb' and p.prorettype = 'jsonb'::regtype
                and p.prolang = (select oid from pg_language where lanname = 'sql')
                and p.provolatile = 's' and not p.prosecdef
                and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
                and 'work_mem=16MB' = any (p.proconfig))),
  ('venta_seguimiento: execute solo para service_role (ni public, ni anon, ni authenticated)',
    has_function_privilege('service_role', 'public.venta_seguimiento(jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.venta_seguimiento(jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.venta_seguimiento(jsonb)', 'execute')
    and not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x
                     where p.proname = 'venta_seguimiento' and x.grantee = 0)),
  ('SG14 venta_seguimiento: lee venta_stock_vigente con tipo = Tienda; no nombra soles, costo, stock ni la tabla de hechos; sin SQL dinamico',
    (select prosrc like '%public.venta_stock_vigente%' and prosrc like '%t.tipo = ''Tienda''%'
            and prosrc !~* 'soles|costo|stock_unidades|valorizado|venta_stock_mensual'
            and prosrc !~* '\mexecute\M' and prosrc !~* '\mformat\s*\('
       from pg_proc where proname = 'venta_seguimiento')),
  ('los cuerpos de venta_seguimiento, tg_revisiones_seguimiento_inmutable y devolver_cola_larga no tienen comentarios --',
    (select bool_and(prosrc not like '%--%') and count(*) = 3 from pg_proc
      where proname in ('venta_seguimiento', 'tg_revisiones_seguimiento_inmutable', 'devolver_cola_larga'))),
  ('devolver_cola_larga sigue: security invoker, search_path vacio, execute solo service_role, una sola sobrecarga',
    (select count(*) from pg_proc where proname = 'devolver_cola_larga') = 1
    and exists (select 1 from pg_proc p where p.proname = 'devolver_cola_larga' and not p.prosecdef
              and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
              and pg_get_function_identity_arguments(p.oid) = 'p jsonb')
    and has_function_privilege('service_role', 'public.devolver_cola_larga(jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.devolver_cola_larga(jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.devolver_cola_larga(jsonb)', 'execute')
    and not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x
                     where p.proname = 'devolver_cola_larga' and x.grantee = 0)),
  ('devolver_cola_larga lleva S1 (fila_clave de fila_id) y S2 (v_por_esp, for key share del perfil) y conserva tipos y codigos DC',
    (select prosrc like '%fila_clave no es la clave de fila_id%' and prosrc like '%v_por_esp%' and prosrc like '%for key share%'
            and prosrc like '%v_x.decidido_por_id is distinct from v_por_esp%'
            and prosrc like '%v_tipo not in (''devolver_cola_larga'', ''revertir_cola_larga'')%' and prosrc !~ '''RA0'
            and prosrc like '%DC001%' and prosrc like '%DC004%' and prosrc like '%DC007%'
       from pg_proc where proname = 'devolver_cola_larga')),
  ('la lista fija de columnas de devolver_cola_larga es la de 07g (26 columnas, mismas asignaciones; desde la 0055 la tabla tiene evento_id, que no va en la lista fija: este humo reaplica la 0043, cuyo cuerpo no lo escribe)',
    (select (length(p.prosrc) - length(replace(p.prosrc, ' = case when v_set ? ''', ''))) / length(' = case when v_set ? ''') = 26
       from pg_proc p where p.proname = 'devolver_cola_larga')
    and not exists (select 1 from information_schema.columns c, pg_proc p
                     where c.table_schema = 'public' and c.table_name = 'proyeccion_fila_anios'
                       and c.column_name not in ('id', 'fila_id', 'anio', 'activo', 'created_at', 'updated_at', 'evento_id')
                       and p.proname = 'devolver_cola_larga'
                       and p.prosrc not like '%' || c.column_name || ' = case when v_set ? ''' || c.column_name || '''%')),
  ('aplicar_lote_proyeccion no cambio: sigue admitiendo solo aprobar, reaprobar y revertir',
    (select prosrc like '%v_tipo not in (''aprobar'', ''reaprobar'', ''revertir'')%' from pg_proc where proname = 'aplicar_lote_proyeccion'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture del seguimiento (cifras inventadas)
-- ---------------------------------------------------------------------------------------------------------------------
-- Árbol: N1 = G1 x M1 x L1 (nivel GML hoy y en la referencia), N2 = G1 x M1 x L2 (nivel GML HOY, pero la referencia lo cerró a GMLE:
-- manda la referencia), N3 = G2 x M1 x L3 (nivel GMLE HOY, pero la referencia lo cerró a GML). Equivalencias E11 y E12 (N1), E21 y E22
-- (N2) y E31 (N3). Marcas: X (AM-A), X2 (agrupación PROPIA AM-B, pero miembro del conjunto de X: su unidad es X, así que cuenta en AM-A)
-- y B1 (AM-B). Tiendas con id fijo: T1 y T2 (las «mismas»), T3 (con filas propias) y un CD. Cargas publicadas de 2025-10, 2025-11,
-- 2026-09, 2026-10 y 2026-11, y una REEMPLAZADA de 2026-11 (no cuenta nunca). Ventana = oct-nov 2026; año anterior = oct-nov 2025.
insert into generos (codigo, nombre) values ('S43G1', 'GENERO UNO S43'), ('S43G2', 'GENERO DOS S43');
insert into mundos (codigo, nombre) values ('S43M1', 'MUNDO UNO S43');
insert into lineas (codigo, nombre, temporada) values
  ('S43L1', 'LINEA UNO S43', 'Todo el año'), ('S43L2', 'LINEA DOS S43', 'Invierno'), ('S43L3', 'LINEA TRES S43', 'Verano');
insert into genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
select g.id, mu.id, l.id, v.nivel
from (values ('S43G1', 'S43L1', 'GML'), ('S43G1', 'S43L2', 'GML'), ('S43G2', 'S43L3', 'GMLE')) as v(g, l, nivel)
join generos g on g.codigo = v.g
join lineas l on l.codigo = v.l
join mundos mu on mu.codigo = 'S43M1';

create temp table nd as
select 'N' || right(l.codigo, 1) as cod, n.id from genero_mundo_linea n join lineas l on l.id = n.linea_id where l.codigo like 'S43L%';
create or replace function pg_temp.nodo(c text) returns uuid language sql as $f$ select id from nd where cod = c $f$;
create or replace function pg_temp.gen(c text) returns uuid language sql as $f$ select id from generos where codigo = 'S43' || c $f$;
create or replace function pg_temp.mun(c text) returns uuid language sql as $f$ select id from mundos where codigo = 'S43' || c $f$;

insert into equivalencias (genero_mundo_linea_id, codigo, nombre) values
  (pg_temp.nodo('N1'), 'S43E11', 'EQUIV 11 S43'), (pg_temp.nodo('N1'), 'S43E12', 'EQUIV 12 S43'),
  (pg_temp.nodo('N2'), 'S43E21', 'EQUIV 21 S43'), (pg_temp.nodo('N2'), 'S43E22', 'EQUIV 22 S43'),
  (pg_temp.nodo('N3'), 'S43E31', 'EQUIV 31 S43');
create temp table eqc as select right(codigo, 3) as cod, id from equivalencias where codigo like 'S43E%';
create or replace function pg_temp.eq(c text) returns uuid language sql as $f$ select id from eqc where cod = c $f$;

insert into agrupaciones_marca (codigo, nombre) values ('S43AMA', 'AM-A S43'), ('S43AMB', 'AM-B S43');
create or replace function pg_temp.am(c text) returns uuid language sql as $f$ select id from agrupaciones_marca where codigo = 'S43AM' || c $f$;
insert into marcas (codigo, nombre, agrupacion_marca_id) values
  ('S43X', 'MARCA X S43', pg_temp.am('A')), ('S43B1', 'MARCA B1 S43', pg_temp.am('B'));
insert into marcas (codigo, nombre, agrupacion_marca_id, conjunto_marca_id)
select 'S43X2', 'MARCA X2 S43', pg_temp.am('B'), id from marcas where codigo = 'S43X';
create or replace function pg_temp.mc(c text) returns uuid language sql as $f$ select id from marcas where codigo = 'S43' || c $f$;

insert into agrupaciones_talla (codigo, nombre) values ('S43TA', 'TALLA A S43'), ('S43TB', 'TALLA B S43');

insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values
  (pg_temp.id(43801), 'S43T1', 'TIENDA 1 S43', 'Tienda', date '2015-01-01'),
  (pg_temp.id(43802), 'S43T2', 'TIENDA 2 S43', 'Tienda', date '2015-01-01'),
  (pg_temp.id(43803), 'S43T3', 'TIENDA 3 S43', 'Tienda', date '2025-03-01'),
  (pg_temp.id(43809), 'S43CD', 'CD S43', 'Centro de Distribución', null);
create temp table tic as select replace(codigo, 'S43', '') as cod, id from tiendas where codigo like 'S43%';
create or replace function pg_temp.t(c text) returns uuid language sql as $f$ select id from tic where cod = c $f$;

insert into cargas_venta_stock (periodo, estado, publicada_at)
select d, 'publicada', now() from unnest(array[date '2025-10-01', date '2025-11-01', date '2026-09-01', date '2026-10-01', date '2026-11-01']) d;
insert into cargas_venta_stock (periodo, estado, publicada_at) values (date '2026-11-01', 'reemplazada', now());
create or replace function pg_temp.carga(d date, e text default 'publicada') returns uuid language sql as $f$
  select id from cargas_venta_stock where periodo = d and estado = e $f$;

-- Venta (periodo, tienda, equivalencia, marca, talla, unidades netas). Las que NO deben contar van marcadas.
insert into venta_stock_mensual (carga_id, tienda_id, equivalencia_id, marca_id, agrupacion_talla_id, unidades)
select pg_temp.carga(v.periodo, v.estado), pg_temp.t(v.tienda), pg_temp.eq(v.eq), pg_temp.mc(v.marca),
       (select id from agrupaciones_talla where codigo = 'S43T' || v.talla), v.u
from (values
  (date '2026-10-01', 'publicada', 'T1', 'E11', 'X', 'A', 100),
  (date '2026-10-01', 'publicada', 'T1', 'E11', 'X', 'B', 7),       -- otra talla de la misma combinación: se suma
  (date '2026-10-01', 'publicada', 'T1', 'E12', 'X2', 'A', 50),     -- X2 cuenta en AM-A (su unidad es X); E12 se funde en N1 (GML)
  (date '2026-11-01', 'publicada', 'T2', 'E11', 'B1', 'A', 30),
  (date '2026-11-01', 'publicada', 'T2', 'E11', 'X', 'A', -10),     -- devolución: resta
  (date '2026-10-01', 'publicada', 'T3', 'E21', 'X', 'A', 40),      -- N2 a nivel GMLE (la referencia)
  (date '2026-11-01', 'publicada', 'T3', 'E22', 'X', 'A', 25),
  (date '2026-10-01', 'publicada', 'T1', 'E31', 'B1', 'A', 60),     -- N3 a nivel GML (la referencia), aunque hoy es GMLE
  (date '2026-10-01', 'publicada', 'T3', 'E31', 'B1', 'A', 5),      -- 5 - 5 = 0 en la ventana: sin tupla en la suma
  (date '2026-11-01', 'publicada', 'T3', 'E31', 'B1', 'A', -5),
  (date '2025-10-01', 'publicada', 'T1', 'E11', 'X', 'A', 80),      -- año anterior
  (date '2025-11-01', 'publicada', 'T3', 'E21', 'X', 'A', 20),
  (date '2026-10-01', 'publicada', 'CD', 'E11', 'X', 'A', 999),     -- NO: CD
  (date '2026-09-01', 'publicada', 'T1', 'E11', 'X', 'A', 777),     -- NO: fuera de los dos rangos
  (date '2026-11-01', 'reemplazada', 'T1', 'E11', 'X', 'A', 555)    -- NO: carga reemplazada
) as v(periodo, estado, tienda, eq, marca, talla, u);

-- La referencia (archivada con cerrada_at para no chocar con el único de una cerrada por año). Filas activas: N1 a nivel GML, N2 a
-- nivel GMLE (E21) y N3 a nivel GML; más una fila GMLE INACTIVA de N1 (E11), que NO debe volver GMLE a N1.
insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, estado, cerrada_at)
values (pg_temp.id(43900), 2026, 'HUMO 43 S', date '2026-09-01', '{}'::jsonb, 'archivada', now());
insert into proyeccion_filas (proyeccion_id, gml_id, equivalencia_id, agrupacion_marca_id, clave, nivel_proyectado, historico, activo)
values
  (pg_temp.id(43900), pg_temp.nodo('N1'), null, pg_temp.am('A'), 'S43-N1-A', 'GML', '{}'::jsonb, true),
  (pg_temp.id(43900), pg_temp.nodo('N1'), pg_temp.eq('E11'), pg_temp.am('B'), 'S43-N1-E11-B', 'GMLE', '{}'::jsonb, false),
  (pg_temp.id(43900), pg_temp.nodo('N2'), pg_temp.eq('E21'), pg_temp.am('A'), 'S43-N2-E21-A', 'GMLE', '{}'::jsonb, true),
  (pg_temp.id(43900), pg_temp.nodo('N3'), null, pg_temp.am('B'), 'S43-N3-B', 'GML', '{}'::jsonb, true);

-- Documento de venta_seguimiento en texto canónico, solo con los nodos del fixture: «nodo/equivalencia/AM/grupo/mes/actual/anterior»,
-- tuplas separadas por espacio en orden "C". `-` = equivalencia nula; grupo `m` o el código de la tienda.
create or replace function pg_temp.vs(doc jsonb) returns text language sql as $f$
  select coalesce(string_agg(x.linea, ' ' order by x.linea collate "C"), '')
  from (
    select n.cod || '/' || coalesce(q.cod, '-') || '/' || right(am.codigo, 1) || '/' || coalesce(t.cod, g.g) || '/' || (e ->> 2) || '/'
           || (e ->> 3) || '/' || (e ->> 4) as linea
    from jsonb_array_elements(doc -> 'u') e
    cross join lateral (select doc -> 'claves' -> ((e ->> 0)::integer) as c, doc -> 'grupos' ->> ((e ->> 1)::integer) as g) g
    join nd n on n.id = (g.c ->> 0)::uuid
    left join eqc q on q.id = (g.c ->> 1)::uuid
    join agrupaciones_marca am on am.id = (g.c ->> 2)::uuid
    left join tic t on t.id::text = g.g
  ) x $f$;

create or replace function pg_temp.p(extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('proyeccion_id', pg_temp.id(43900), 'desde', '2026-10-01', 'hasta', '2026-11-01',
           'desde_ant', '2025-10-01', 'hasta_ant', '2025-11-01', 'gml_ids', null,
           'tiendas_mismas', jsonb_build_array(pg_temp.t('T1'), pg_temp.t('T2')), 'por_mes', false) || extra $f$;

-- Corre venta_seguimiento como service_role (la API corre con ese rol).
create or replace function pg_temp.vsg(p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  v := public.venta_seguimiento(p);
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. venta_seguimiento
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('lista', pg_temp.vsg(pg_temp.p())),
  ('lista_bis', pg_temp.vsg(pg_temp.p())),
  ('lista_nodos', pg_temp.vsg(pg_temp.p(jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.nodo('N1'), pg_temp.nodo('N2'), pg_temp.nodo('N3')))))),
  ('detalle', pg_temp.vsg(pg_temp.p(jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.nodo('N1')), 'tiendas_mismas', null, 'por_mes', true)))),
  ('detalle_n3', pg_temp.vsg(pg_temp.p(jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.nodo('N3')), 'tiendas_mismas', null, 'por_mes', true)))),
  ('sin_mismas', pg_temp.vsg(pg_temp.p(jsonb_build_object('tiendas_mismas', null, 'por_mes', true)))),
  ('sin_proy', pg_temp.vsg(pg_temp.p(jsonb_build_object('proyeccion_id', null, 'gml_ids', jsonb_build_array(pg_temp.nodo('N2')))))),
  ('vacio_act', pg_temp.vsg(pg_temp.p(jsonb_build_object('desde', '2026-12-01')))),
  ('vacio_todo', pg_temp.vsg(pg_temp.p(jsonb_build_object('desde', null, 'hasta', null, 'desde_ant', null, 'hasta_ant', null)))),
  ('gml_vacio', pg_temp.vsg(pg_temp.p(jsonb_build_object('gml_ids', '[]'::jsonb)))),
  ('minimo', pg_temp.vsg('{}'::jsonb));

insert into r (caso, ok) values
  ('lista (mismas T1+T2 en el grupo m, suma de la ventana): N1 sin equivalencia, N2 por equivalencia, N3 sin equivalencia, unidad de marca, CD fuera',
    pg_temp.vs(pg_temp.rk('lista'))
      = 'N1/-/A/m/0/147/80 N1/-/B/m/0/30/0 N2/E21/A/T3/0/40/20 N2/E22/A/T3/0/25/0 N3/-/B/m/0/60/0'),
  ('lista: la clave de N3 en T3 (5 - 5 = 0 en la ventana y nada el anio anterior) no sale: no se inventan ceros',
    pg_temp.vs(pg_temp.rk('lista')) not like '%N3/-/B/T3%'),
  ('lista con gml_ids explicitos = lista con todos (en los nodos del fixture); grupos exactos ["m", T3] con m primero',
    pg_temp.vs(pg_temp.rk('lista_nodos')) = pg_temp.vs(pg_temp.rk('lista'))
    and pg_temp.rk('lista_nodos') -> 'grupos' = jsonb_build_array('m', pg_temp.t('T3'))),
  ('claves: [gml, null, am] a nivel GML y [gml, equivalencia, am] a nivel GMLE; ordenadas por (gml, eq con null primero, am)',
    (select jsonb_agg(c order by i) from jsonb_array_elements(pg_temp.rk('lista_nodos') -> 'claves') with ordinality as x(c, i))
      = (select jsonb_agg(c order by (c ->> 0)::uuid, coalesce((c ->> 1)::uuid, '00000000-0000-0000-0000-000000000000'::uuid), (c ->> 2)::uuid)
           from jsonb_array_elements(pg_temp.rk('lista_nodos') -> 'claves') c)
    and pg_temp.rk('lista_nodos') -> 'claves' @> jsonb_build_array(jsonb_build_array(pg_temp.nodo('N1'), null, pg_temp.am('A')))
    and pg_temp.rk('lista_nodos') -> 'claves' @> jsonb_build_array(jsonb_build_array(pg_temp.nodo('N2'), pg_temp.eq('E21'), pg_temp.am('A')))
    and jsonb_array_length(pg_temp.rk('lista_nodos') -> 'claves') = 5),
  ('la identidad la decide la REFERENCIA: N2 (GML hoy) sale por equivalencia; N3 (GMLE hoy) sin ella; la fila GMLE inactiva de N1 no cuenta',
    pg_temp.vs(pg_temp.rk('lista')) like '%N2/E21/%' and pg_temp.vs(pg_temp.rk('lista')) like '%N3/-/%'
    and pg_temp.vs(pg_temp.rk('lista')) not like '%N1/E1%'),
  ('sin proyeccion_id todo va a nivel GML (N2 funde E21 y E22)',
    pg_temp.vs(pg_temp.rk('sin_proy')) = 'N2/-/A/T3/0/65/20'),
  ('detalle (un GML, cada tienda sola, por mes): mes de la ventana y del anio anterior en la misma tupla; grupos [T1, T2] en orden',
    pg_temp.vs(pg_temp.rk('detalle')) = 'N1/-/A/T1/10/157/80 N1/-/A/T2/11/-10/0 N1/-/B/T2/11/30/0'
    and pg_temp.rk('detalle') -> 'grupos' = jsonb_build_array(pg_temp.t('T1'), pg_temp.t('T2'))),
  ('detalle por mes: los meses que se compensan salen por separado (N3 en T3: +5 en octubre, -5 en noviembre)',
    pg_temp.vs(pg_temp.rk('detalle_n3')) = 'N3/-/B/T1/10/60/0 N3/-/B/T3/10/5/0 N3/-/B/T3/11/-5/0'),
  ('u: tuplas [i_clave, i_grupo, mes, u_actual, u_anterior] de enteros, ordenadas por (i_clave, i_grupo, mes)',
    (select bool_and(jsonb_array_length(e) = 5 and jsonb_typeof(e -> 0) = 'number' and jsonb_typeof(e -> 4) = 'number')
       from jsonb_array_elements(pg_temp.rk('detalle') -> 'u') e)
    and (select jsonb_agg(e order by i) from jsonb_array_elements(pg_temp.rk('detalle') -> 'u') with ordinality as x(e, i))
      = (select jsonb_agg(e order by (e ->> 0)::int, (e ->> 1)::int, (e ->> 2)::int) from jsonb_array_elements(pg_temp.rk('detalle') -> 'u') e)),
  ('SG14: el CD nunca entra (ni en lista ni en detalle por tienda) y el total cuadra con la fuente de tiendas tipo Tienda',
    not (pg_temp.rk('sin_mismas') -> 'grupos' ? pg_temp.t('CD')::text)
    and not (pg_temp.rk('lista') -> 'grupos' ? pg_temp.t('CD')::text)
    and (select sum((e ->> 3)::bigint) from jsonb_array_elements(pg_temp.rk('sin_mismas') -> 'u') e
          where (pg_temp.rk('sin_mismas') -> 'claves' -> ((e ->> 0)::int) ->> 0)::uuid in (select id from nd))
      = (select sum(v.unidades) from public.venta_stock_vigente v join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
          where v.equivalencia_id in (select id from eqc) and v.periodo between date '2026-10-01' and date '2026-11-01')
    and (select sum((e ->> 3)::bigint) from jsonb_array_elements(pg_temp.rk('sin_mismas') -> 'u') e
          where (pg_temp.rk('sin_mismas') -> 'claves' -> ((e ->> 0)::int) ->> 0)::uuid in (select id from nd)) = 302),
  ('cargas: solo las publicadas de los dos rangos (ni la de 2026-09 ni la reemplazada de 2026-11), mismo estado de datos',
    pg_temp.rk('lista') -> 'cargas' = jsonb_build_object(
      '2025-10', pg_temp.carga(date '2025-10-01'), '2025-11', pg_temp.carga(date '2025-11-01'),
      '2026-10', pg_temp.carga(date '2026-10-01'), '2026-11', pg_temp.carga(date '2026-11-01'))),
  ('rango vacio (desde > hasta): solo el anio anterior, con actual 0, y cargas solo de 2025',
    pg_temp.vs(pg_temp.rk('vacio_act')) = 'N1/-/A/m/0/0/80 N2/E21/A/T3/0/0/20'
    and pg_temp.rk('vacio_act') -> 'cargas' = jsonb_build_object('2025-10', pg_temp.carga(date '2025-10-01'), '2025-11', pg_temp.carga(date '2025-11-01'))),
  ('los dos rangos nulos (y el payload vacio): documento vacio con sus cuatro claves',
    pg_temp.rk('vacio_todo') = '{"u": [], "cargas": {}, "claves": [], "grupos": []}'::jsonb
    and pg_temp.rk('minimo') = '{"u": [], "cargas": {}, "claves": [], "grupos": []}'::jsonb),
  ('gml_ids = [] no lee ningun GML (u vacio) pero informa las cargas',
    pg_temp.rk('gml_vacio') -> 'u' = '[]'::jsonb and (select count(*) from jsonb_object_keys(pg_temp.rk('gml_vacio') -> 'cargas')) = 4),
  ('SG16: mismo estado de datos, mismo documento (dos llamadas iguales byte a byte)',
    pg_temp.rk('lista')::text = pg_temp.rk('lista_bis')::text and pg_temp.rk('lista') ->> 'error' is null),
  ('anon y authenticated no pueden ejecutar venta_seguimiento (42501); service_role si',
    pg_temp.estado($q$select public.venta_seguimiento('{}'::jsonb)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.venta_seguimiento('{}'::jsonb)$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.venta_seguimiento('{}'::jsonb)$q$, 'service_role') = 'ok');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. revisiones_seguimiento: checks (SG11) e inserción
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000043e01', 'humo43s1@example.invalid'),
  ('00000000-0000-4000-8000-000000043e02', 'humo43s2@example.invalid');
insert into perfiles (id, email, nombre, rol) values
  ('00000000-0000-4000-8000-000000043e01', 'humo43s1@example.invalid', 'Humo 43 S1', 'planner'),
  ('00000000-0000-4000-8000-000000043e02', 'humo43s2@example.invalid', 'Humo 43 S2', 'admin');

-- Revisión base válida (total, confirmar con nota, plan inalcanzable, ámbar); cada caso cambia lo que le toca.
create or replace function pg_temp.rev_base() returns jsonb language sql as $f$
  select jsonb_build_object('proyeccion_id', pg_temp.id(43900), 'anio', 2026, 'hasta_ventana', '2026-11-01',
           'huella_cargas', md5('humo43-cargas'), 'ambito', 'total', 'genero_id', null, 'mundo_id', null, 'gml_id', null,
           'accion', 'confirmar', 'nota', 'El plan sigue valiendo', 'diagnostico', 'plan_inalcanzable', 'semaforo', 'ambar',
           'foto', jsonb_build_object('plan_ventana', 1000, 'real_ventana', 900, 'version_seguimiento', 1),
           'perfil_id', '00000000-0000-4000-8000-000000043e01', 'usuario_nombre', 'Humo 43 S1', 'rol', 'planner') $f$;

-- Inserta una revisión (base || cambios) con el rol `como` y devuelve 'ok' o 'SQLSTATE:restricción'. El registro se arma ANTES de
-- cambiar de rol (las funciones pg_temp son de la sesión, no de service_role).
create or replace function pg_temp.rev(p jsonb, como text default null) returns text language plpgsql as $f$
declare
  v public.revisiones_seguimiento;
  v_c text;
begin
  v := jsonb_populate_record(null::public.revisiones_seguimiento, pg_temp.rev_base() || p);
  if como is not null then
    execute format('set local role %I', como);
  end if;
  insert into public.revisiones_seguimiento (proyeccion_id, anio, hasta_ventana, huella_cargas, ambito, genero_id, mundo_id, gml_id,
                                             accion, nota, diagnostico, semaforo, foto, perfil_id, usuario_nombre, rol)
  values (v.proyeccion_id, v.anio, v.hasta_ventana, v.huella_cargas, v.ambito, v.genero_id, v.mundo_id, v.gml_id,
          v.accion, v.nota, v.diagnostico, v.semaforo, v.foto, v.perfil_id, v.usuario_nombre, v.rol);
  reset role;
  return 'ok';
exception when others then
  get stacked diagnostics v_c = constraint_name;
  reset role;
  return sqlstate || ':' || coalesce(v_c, '');
end
$f$;

insert into tx values
  ('ok_total', pg_temp.rev('{}'::jsonb)),
  ('ok_total_bis', pg_temp.rev('{}'::jsonb)),
  ('ok_genero', pg_temp.rev(jsonb_build_object('ambito', 'genero', 'genero_id', pg_temp.gen('G1'), 'accion', 'ajustar', 'nota', null,
                                              'diagnostico', 'venta_floja', 'semaforo', 'rojo'))),
  ('ok_gm', pg_temp.rev(jsonb_build_object('ambito', 'genero_mundo', 'genero_id', pg_temp.gen('G1'), 'mundo_id', pg_temp.mun('M1'),
                                          'diagnostico', 'plan_corto', 'nota', '  1234567890  '))),
  ('ok_gml', pg_temp.rev(jsonb_build_object('ambito', 'gml', 'gml_id', pg_temp.nodo('N1'), 'diagnostico', 'venta_fuerte', 'semaforo', 'rojo',
                                           'perfil_id', '00000000-0000-4000-8000-000000043e02', 'usuario_nombre', 'Humo 43 S2', 'rol', 'admin'),
                         'service_role')),
  ('ok_hasta_dic', pg_temp.rev(jsonb_build_object('hasta_ventana', '2026-12-01'))),
  ('c_dia', pg_temp.rev('{"hasta_ventana": "2026-11-02"}'::jsonb)),
  ('c_anio_ventana', pg_temp.rev('{"hasta_ventana": "2027-01-01"}'::jsonb)),
  ('c_anio', pg_temp.rev('{"anio": 2023, "hasta_ventana": "2023-11-01"}'::jsonb)),
  ('c_huella', pg_temp.rev('{"huella_cargas": "ABCDEF0123456789ABCDEF0123456789"}'::jsonb)),
  ('c_huella_corta', pg_temp.rev('{"huella_cargas": "abc"}'::jsonb)),
  ('c_ambito_valor', pg_temp.rev('{"ambito": "tienda"}'::jsonb)),
  ('c_total_con_genero', pg_temp.rev(jsonb_build_object('genero_id', pg_temp.gen('G1')))),
  ('c_genero_sin_id', pg_temp.rev('{"ambito": "genero"}'::jsonb)),
  ('c_genero_con_mundo', pg_temp.rev(jsonb_build_object('ambito', 'genero', 'genero_id', pg_temp.gen('G1'), 'mundo_id', pg_temp.mun('M1')))),
  ('c_gm_sin_mundo', pg_temp.rev(jsonb_build_object('ambito', 'genero_mundo', 'genero_id', pg_temp.gen('G1')))),
  ('c_gml_sin_id', pg_temp.rev('{"ambito": "gml"}'::jsonb)),
  ('c_gml_con_genero', pg_temp.rev(jsonb_build_object('ambito', 'gml', 'gml_id', pg_temp.nodo('N1'), 'genero_id', pg_temp.gen('G1')))),
  ('c_sin_nota', pg_temp.rev('{"nota": null}'::jsonb)),
  ('c_nota_corta', pg_temp.rev('{"nota": "   corta     "}'::jsonb)),
  ('c_nota_9', pg_temp.rev('{"nota": "123456789"}'::jsonb)),
  ('c_nota_larga', pg_temp.rev(jsonb_build_object('nota', repeat('n', 501)))),
  ('c_diag_en_linea', pg_temp.rev('{"diagnostico": "en_linea"}'::jsonb)),
  ('c_diag_poco', pg_temp.rev('{"diagnostico": "poco_volumen"}'::jsonb)),
  ('c_semaforo', pg_temp.rev('{"semaforo": "verde"}'::jsonb)),
  ('c_accion', pg_temp.rev('{"accion": "revisar"}'::jsonb)),
  ('c_rol', pg_temp.rev('{"rol": "comprador"}'::jsonb)),
  ('c_foto_arreglo', pg_temp.rev('{"foto": [1, 2]}'::jsonb)),
  ('c_foto_grande', pg_temp.rev(jsonb_build_object('foto', jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 700) i))))),
  ('c_nombre', pg_temp.rev('{"usuario_nombre": ""}'::jsonb)),
  ('c_proyeccion', pg_temp.rev(jsonb_build_object('proyeccion_id', pg_temp.id(43999)))),
  ('c_gml_fk', pg_temp.rev(jsonb_build_object('ambito', 'gml', 'gml_id', pg_temp.id(43998)))),
  ('anon', pg_temp.rev('{}'::jsonb, 'anon')),
  ('authenticated', pg_temp.rev('{}'::jsonb, 'authenticated'));

insert into r (caso, ok) values
  ('validas: total con nota, la misma dos veces (sin unico), genero con ajustar sin nota, GM con plan_corto, GML como service_role, diciembre',
    (select count(*) = 6 and bool_and(v = 'ok') from tx
      where k in ('ok_total', 'ok_total_bis', 'ok_genero', 'ok_gm', 'ok_gml', 'ok_hasta_dic'))
    and (select count(*) from public.revisiones_seguimiento where proyeccion_id = pg_temp.id(43900)) = 6),
  ('plan_corto aceptado (I4) y la nota de 10 caracteres entre espacios vale (btrim)',
    exists (select 1 from public.revisiones_seguimiento where diagnostico = 'plan_corto' and ambito = 'genero_mundo')),
  ('hasta_ventana: primer dia de mes y del mismo anio que anio',
    pg_temp.tk('c_dia') = '23514:revisiones_seguimiento_hasta_ventana_dia_check'
    and pg_temp.tk('c_anio_ventana') = '23514:revisiones_seguimiento_hasta_ventana_anio_check'),
  ('anio entre 2024 y 2100', pg_temp.tk('c_anio') = '23514:revisiones_seguimiento_anio_check'),
  ('huella_cargas: 32 hex en minusculas',
    pg_temp.tk('c_huella') = '23514:revisiones_seguimiento_huella_cargas_check'
    and pg_temp.tk('c_huella_corta') = '23514:revisiones_seguimiento_huella_cargas_check'),
  ('ambito: catalogo cerrado', pg_temp.tk('c_ambito_valor') like '23514:revisiones_seguimiento_ambito%'),
  ('ambito: cada ambito lleva exactamente sus ids (total ninguno, genero solo genero, GM genero y mundo, GML solo gml)',
    (select count(*) = 6 and bool_and(v = '23514:revisiones_seguimiento_ambito_check') from tx
      where k in ('c_total_con_genero', 'c_genero_sin_id', 'c_genero_con_mundo', 'c_gm_sin_mundo', 'c_gml_sin_id', 'c_gml_con_genero'))),
  ('SG11 en la base: confirmar exige nota de 10 caracteres o mas sin contar los bordes',
    (select count(*) = 3 and bool_and(v = '23514:revisiones_seguimiento_nota_check') from tx where k in ('c_sin_nota', 'c_nota_corta', 'c_nota_9'))),
  ('nota de hasta 500 caracteres', pg_temp.tk('c_nota_larga') = '23514:revisiones_seguimiento_nota_len_check'),
  ('diagnostico: solo los cuatro que alertan (en_linea y poco_volumen no)',
    pg_temp.tk('c_diag_en_linea') = '23514:revisiones_seguimiento_diagnostico_check'
    and pg_temp.tk('c_diag_poco') = '23514:revisiones_seguimiento_diagnostico_check'),
  ('semaforo ambar o rojo; accion confirmar o ajustar; rol admin o planner; usuario_nombre de 1 a 200',
    pg_temp.tk('c_semaforo') = '23514:revisiones_seguimiento_semaforo_check'
    and pg_temp.tk('c_accion') = '23514:revisiones_seguimiento_accion_check'
    and pg_temp.tk('c_rol') = '23514:revisiones_seguimiento_rol_check'
    and pg_temp.tk('c_nombre') = '23514:revisiones_seguimiento_usuario_nombre_len_check'),
  ('foto: objeto y hasta 16 KB',
    pg_temp.tk('c_foto_arreglo') = '23514:revisiones_seguimiento_foto_objeto_check'
    and pg_temp.tk('c_foto_grande') = '23514:revisiones_seguimiento_foto_tamano_check'),
  ('FK: proyeccion y gml inexistentes rechazados',
    pg_temp.tk('c_proyeccion') = '23503:revisiones_seguimiento_proyeccion_id_fkey'
    and pg_temp.tk('c_gml_fk') = '23503:revisiones_seguimiento_gml_id_fkey'),
  ('anon y authenticated no insertan (42501)', pg_temp.tk('anon') like '42501:%' and pg_temp.tk('authenticated') like '42501:%');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Inmutabilidad (SG12)
-- ---------------------------------------------------------------------------------------------------------------------
insert into tx values ('una', (select id::text from public.revisiones_seguimiento where ambito = 'gml' and proyeccion_id = pg_temp.id(43900)));
create temp table antes_rev as
select md5(string_agg((to_jsonb(x) - 'perfil_id' - 'updated_at')::text, '|' order by x.id)) as h, count(*) as n
from public.revisiones_seguimiento x;

-- El truncate va en su propia sentencia: si otra fila del mismo `insert` abre la tabla, el truncate falla por «en uso» (55006) y no
-- llega al trigger.
insert into r (caso, ok) values
  ('el duenio no puede update, delete ni truncate (23001 restrict_violation, mensaje propio)',
    pg_temp.estado(format('update public.revisiones_seguimiento set nota = ''cambiada a mano'' where id = %L', pg_temp.tk('una'))) = '23001'
    and pg_temp.estado(format('update public.revisiones_seguimiento set activo = false where id = %L', pg_temp.tk('una'))) = '23001'
    and pg_temp.estado(format('delete from public.revisiones_seguimiento where id = %L', pg_temp.tk('una'))) = '23001'
    and pg_temp.estado('truncate public.revisiones_seguimiento') = '23001'
    and pg_temp.mensaje(format('update public.revisiones_seguimiento set semaforo = ''ambar'' where id = %L', pg_temp.tk('una')))
          = 'revisiones_seguimiento es un registro inmutable');
insert into r (caso, ok) values
  ('solo se admite poner perfil_id en NULL sin tocar nada mas (ni otro perfil, ni null con otro cambio)',
    pg_temp.estado(format('update public.revisiones_seguimiento set perfil_id = %L where id = %L', '00000000-0000-4000-8000-000000043e01', pg_temp.tk('una'))) = '23001'
    and pg_temp.estado(format('update public.revisiones_seguimiento set perfil_id = null, usuario_nombre = ''Otro'' where id = %L', pg_temp.tk('una'))) = '23001'),
  ('service_role no puede update, delete ni truncate (42501: sin privilegio)',
    pg_temp.estado(format('update public.revisiones_seguimiento set nota = ''cambiada a mano'' where id = %L', pg_temp.tk('una')), 'service_role') = '42501'
    and pg_temp.estado(format('delete from public.revisiones_seguimiento where id = %L', pg_temp.tk('una')), 'service_role') = '42501'
    and pg_temp.estado('truncate public.revisiones_seguimiento', 'service_role') = '42501'),
  ('service_role lee; anon y authenticated no',
    pg_temp.estado('select count(*) from public.revisiones_seguimiento', 'service_role') = 'ok'
    and pg_temp.estado('select count(*) from public.revisiones_seguimiento', 'anon') = '42501'
    and pg_temp.estado('select count(*) from public.revisiones_seguimiento', 'authenticated') = '42501'),
  ('una proyeccion con revisiones no se puede borrar (FK restrict)',
    pg_temp.mensaje(format('delete from public.proyecciones where id = %L', pg_temp.id(43900))) like '%revisiones_seguimiento_proyeccion_id_fkey%'),
  ('ningun intento cambio una revision', (select h from antes_rev) =
    (select md5(string_agg((to_jsonb(x) - 'perfil_id' - 'updated_at')::text, '|' order by x.id)) from public.revisiones_seguimiento x));

-- Borrar el perfil S2 (autor de la revisión GML): la FK `set null` pasa el trigger y deja todo lo demás igual.
insert into tx values ('borrar_perfil', pg_temp.estado($q$delete from public.perfiles where id = '00000000-0000-4000-8000-000000043e02'$q$));
insert into r (caso, ok) values
  ('borrar un perfil deja perfil_id en NULL (conserva nombre y rol) y no cambia nada mas',
    pg_temp.tk('borrar_perfil') = 'ok'
    and (select perfil_id is null and usuario_nombre = 'Humo 43 S2' and rol = 'admin' from public.revisiones_seguimiento where id = pg_temp.tk('una')::uuid)
    and (select h from antes_rev) =
      (select md5(string_agg((to_jsonb(x) - 'perfil_id' - 'updated_at')::text, '|' order by x.id)) from public.revisiones_seguimiento x)
    and (select n from antes_rev) = (select count(*) from public.revisiones_seguimiento));

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture de S1 y S2 (tomado del humo de la 0043 abandonada, solo lo que usa su sección 7; cifras inventadas)
-- ---------------------------------------------------------------------------------------------------------------------
-- Proyección A en trabajo con dos filas base de cola larga aceptadas «tal cual» en 2026 (propuesta de hoy | decisión):
--   D1: 180 | 400 tal cual con revision_cola_larga, autor Z2 (perfil que se borra: S2) · D2: 80 | 400 tal cual con
--   disponibilidad_bajo_minimo, autor B. Ambas con su 2027 sin decidir.
insert into generos (codigo, nombre) values ('H43H', 'HOMBRE H43');
insert into mundos (codigo, nombre) values ('H43U', 'URBANO H43');
insert into lineas (codigo, nombre, temporada) values ('H43L1', 'LINEA UNO H43', 'Todo el año');
insert into genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion)
select g.id, mu.id, l.id, 'GML' from lineas l, generos g, mundos mu where l.codigo = 'H43L1' and g.codigo = 'H43H' and mu.codigo = 'H43U';
insert into agrupaciones_marca (codigo, nombre) values ('H43AG1', 'AGRUPACION UNO H43');

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000043d01', 'humo43a@example.invalid'),
  ('00000000-0000-4000-8000-000000043d02', 'humo43b@example.invalid'),
  ('00000000-0000-4000-8000-000000043d0a', 'humo43z2@example.invalid');
insert into perfiles (id, email, nombre, rol) values
  ('00000000-0000-4000-8000-000000043d01', 'humo43a@example.invalid', 'Humo 43 A', 'admin'),
  ('00000000-0000-4000-8000-000000043d02', 'humo43b@example.invalid', 'Humo 43 B', 'planner'),
  ('00000000-0000-4000-8000-000000043d0a', 'humo43z2@example.invalid', 'Humo 43 Z2', 'planner');

insert into proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, calculado_at) values
  (2026, 'HUMO 43 A', date '2026-09-01', '{}'::jsonb, timestamptz '2026-11-30 09:00:00.434343+00');

insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico, curva_origen)
select p.id, n.id, a.id, null, v.clave, 'GML', '{}'::jsonb, jsonb_build_array(v.clave, 0.08)
from proyecciones p, genero_mundo_linea n, agrupaciones_marca a, (values ('H43-D1'), ('H43-D2')) as v(clave)
where a.codigo = 'H43AG1' and p.nombre = 'HUMO 43 A' and n.linea_id = (select id from lineas where codigo = 'H43L1');

-- Reparto sintético de una cifra en 12 meses que suman la cifra.
create or replace function pg_temp.mm(v integer) returns integer[] language sql immutable as $f$
  select array_fill(v / 12, array[11]) || (v - 11 * (v / 12)) $f$;

-- Registros con la propuesta de hoy y la decisión heredada. Se insertan de una vez (el trigger de updated_at es de UPDATE): cada
-- registro queda con un updated_at propio con microsegundos.
insert into proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses, meses_propuestos, avisos, updated_at,
    decidido, origen, propuesta_al_decidir, nota, decidido_at, decidido_por_id, decidido_por_nombre, decision_lote_id, decision_ia_fila_id)
select f.id, v.anio, 'mismas', 60, v.prop, 'avance', pg_temp.mm(coalesce(v.dec, v.prop)), null, v.avisos::jsonb,
       timestamptz '2026-11-30 08:00:00.100000+00' + (row_number() over (order by f.clave, v.anio)) * interval '1 millisecond' + interval '43 microseconds',
       v.dec, v.ori, v.pad, v.nota, timestamptz '2026-11-08 10:00:00.123456+00' + v.anio * interval '1 second',
       v.por::uuid, v.nom, null, null
from proyeccion_filas f
join (values
  ('H43-D1', 2026, 180, 400, 'propuesta', 400, 'nota d1', '00000000-0000-4000-8000-000000043d0a', 'Humo 43 Z2', '["revision_cola_larga"]'),
  ('H43-D2', 2026, 80, 400, 'propuesta', 400, null, '00000000-0000-4000-8000-000000043d02', 'Humo 43 B', '["disponibilidad_bajo_minimo"]')
) as v(clave, anio, prop, dec, ori, pad, nota, por, nom, avisos) on v.clave = f.clave;

-- 2027 sin decidir.
insert into proyeccion_fila_anios (fila_id, anio, bloque, propuesto, metodo, meses, avisos)
select f.id, 2027, 'mismas', 100, 'avance', pg_temp.mm(100), '[]'::jsonb
from proyeccion_filas f join proyecciones p on p.id = f.proyeccion_id
where p.nombre = 'HUMO 43 A';

-- Foto del estado inicial de los registros (para «intacto» y «restaurado exacto»).
create temp table antes as
select f.clave, a.anio, a.id, a.decidido, a.origen, a.propuesta_al_decidir, a.nota, a.decidido_at, a.decidido_por_id, a.decidido_por_nombre,
       a.decision_lote_id, a.decision_ia_fila_id, a.updated_at, a.meses, a.meses_propuestos, a.propuesto, a.avisos
  from proyeccion_fila_anios a join proyeccion_filas f on f.id = a.fila_id where f.clave like 'H43-%';

create temp table ids as
select (select id from proyecciones where nombre = 'HUMO 43 A') as proy_a;

-- ---------------------------------------------------------------------------------------------------------------------
-- Ayudantes del payload (imitan lo que hace el servicio: updated_at en texto ISO con microsegundos). Son los del humo del stash que
-- usa su sección 7: `iso`, `a`, `reg`, `fila_rev`, `fila_dev`, `lote`, `payload`, `dc`, `cod`, `intacto` y `decision_como_antes`
-- (`id` y `mm` están arriba). `reg` no es de «reaceptar»: arma un registro del payload y lo llaman `fila_dev` y `fila_rev`.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.iso(t timestamptz) returns text language sql as $f$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') $f$;

create or replace function pg_temp.a(p_clave text, p_anio integer) returns public.proyeccion_fila_anios language sql as $f$
  select a.* from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.reg(p_clave text, p_anio integer, p_obj boolean, p_set jsonb default '{}'::jsonb,
                                       p_desfase interval default interval '0') returns jsonb language sql as $f$
  select jsonb_build_object('id', a.id, 'updated_at_esperado', pg_temp.iso(a.updated_at + p_desfase), 'objetivo', p_obj, 'set', p_set)
    from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.clave = p_clave and a.anio = p_anio $f$;

-- Fila de deshacer: el set del objetivo = `anterior` de su línea en el lote deshecho sin `curva_lote` (lo que hace
-- restaurarDecision) + los meses viejos + ajuste.
create or replace function pg_temp.fila_rev(p_clave text, p_anio integer, p_lote uuid, p_ajuste jsonb default '{}'::jsonb)
  returns jsonb language sql as $f$
  select jsonb_build_object('fila_id', f.id, 'fila_clave', f.clave, 'gm_clave', 'GM-H43', 'anio', p_anio,
           'registros', jsonb_build_array(pg_temp.reg(p_clave, p_anio, true,
              coalesce((select lf.anterior - 'curva_lote' from public.proyeccion_lote_filas lf
                         where lf.lote_id = p_lote and lf.fila_clave = p_clave and lf.anio = p_anio and lf.resultado = 'aplicada'),
                       jsonb_build_object('decidido', null, 'origen', null, 'nota', null, 'propuesta_al_decidir', null, 'decidido_por_id', null,
                          'decidido_por_nombre', null, 'decidido_at', null, 'decision_lote_id', null, 'decision_ia_fila_id', null))
              || jsonb_build_object('meses', (select to_jsonb(b.meses) from antes b where b.clave = p_clave and b.anio = p_anio))
              || p_ajuste)))
    from public.proyeccion_filas f where f.clave = p_clave $f$;

-- Fila de devolver (0042): nueve columnas en null y meses rehechos.
create or replace function pg_temp.fila_dev(p_clave text, p_anio integer, p_esperado integer, p_extra jsonb default '{}'::jsonb)
  returns jsonb language sql as $f$
  select jsonb_build_object('fila_id', f.id, 'fila_clave', f.clave, 'gm_clave', 'GM-H43', 'anio', p_anio, 'decidido_esperado', p_esperado,
           'registros', jsonb_build_array(pg_temp.reg(p_clave, p_anio, true,
              jsonb_build_object('decidido', null, 'origen', null, 'nota', null, 'propuesta_al_decidir', null, 'decidido_por_id', null,
                'decidido_por_nombre', null, 'decidido_at', null, 'decision_lote_id', null, 'decision_ia_fila_id', null,
                'meses', to_jsonb(pg_temp.mm((pg_temp.a(p_clave, p_anio)).propuesto))))))
         || p_extra
    from public.proyeccion_filas f where f.clave = p_clave $f$;

create or replace function pg_temp.lote(p_id uuid, p_tipo text, p_anio integer, p_proy uuid default null, p_extra jsonb default '{}'::jsonb)
  returns jsonb language sql as $f$
  select jsonb_build_object('id', p_id, 'confirmacion_id', pg_temp.id(43999), 'proyeccion_id', pr.id, 'tipo', p_tipo, 'anio', p_anio,
           'huella_cuerpo', md5(p_id::text) || md5('humo43'), 'calculado_at_esperado', pg_temp.iso(pr.calculado_at),
           'filtro', '{}'::jsonb, 'efecto_gm_previsto', '[]'::jsonb, 'revision_confirmada', true, 'nota', 'humo 43',
           'perfil_id', '00000000-0000-4000-8000-000000043d01', 'usuario_nombre', 'Humo 43 A') || p_extra
    from public.proyecciones pr where pr.id = coalesce(p_proy, (select proy_a from ids)) $f$;

create or replace function pg_temp.payload(p_lote jsonb, p_filas jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('lote', p_lote, 'filas', p_filas) $f$;

create or replace function pg_temp.dc(p jsonb) returns jsonb language plpgsql as $f$
begin
  return public.devolver_cola_larga(p);
exception when others then
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end
$f$;

create or replace function pg_temp.cod(p_res jsonb, p_clave text, p_anio integer) returns text language sql as $f$
  select coalesce(e ->> 'codigo', e ->> 'resultado') from jsonb_array_elements(p_res -> 'filas') e
   where e ->> 'fila_clave' = p_clave and (e ->> 'anio')::integer = p_anio $f$;

-- «Columnas de decisión, meses y updated_at como al principio».
create or replace function pg_temp.intacto(p_clave text, p_anio integer) returns boolean language sql as $f$
  select not exists (select 1 from antes b join public.proyeccion_fila_anios a on a.id = b.id
                      where b.clave = p_clave and b.anio = p_anio
                        and (a.updated_at <> b.updated_at or a.decidido is distinct from b.decidido or a.origen is distinct from b.origen
                             or a.propuesta_al_decidir is distinct from b.propuesta_al_decidir or a.nota is distinct from b.nota
                             or a.decidido_at is distinct from b.decidido_at or a.decidido_por_id is distinct from b.decidido_por_id
                             or a.decidido_por_nombre is distinct from b.decidido_por_nombre or a.decision_lote_id is distinct from b.decision_lote_id
                             or a.decision_ia_fila_id is distinct from b.decision_ia_fila_id or a.meses is distinct from b.meses))
     and exists (select 1 from antes b where b.clave = p_clave and b.anio = p_anio) $f$;

-- «Las nueve columnas de decisión como al principio» (sin mirar updated_at ni meses).
create or replace function pg_temp.decision_como_antes(p_clave text, p_anio integer) returns boolean language sql as $f$
  select not exists (select 1 from antes b join public.proyeccion_fila_anios a on a.id = b.id
                      where b.clave = p_clave and b.anio = p_anio
                        and (a.decidido is distinct from b.decidido or a.origen is distinct from b.origen
                             or a.propuesta_al_decidir is distinct from b.propuesta_al_decidir or a.nota is distinct from b.nota
                             or a.decidido_at is distinct from b.decidido_at or a.decidido_por_id is distinct from b.decidido_por_id
                             or a.decidido_por_nombre is distinct from b.decidido_por_nombre or a.decision_lote_id is distinct from b.decision_lote_id
                             or a.decision_ia_fila_id is distinct from b.decision_ia_fila_id))
     and exists (select 1 from antes b where b.clave = p_clave and b.anio = p_anio) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. S1 y S2 en devolver_cola_larga (create or replace de la 0043; su contrato no cambia en nada más)
-- ---------------------------------------------------------------------------------------------------------------------
-- Copia de la sección 7 del humo del stash (líneas 712 a 760), sin cambios en los casos ni en las comprobaciones.
insert into res values
  ('dv_s1', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43501), 'devolver_cola_larga', 2026),
     jsonb_build_array(pg_temp.fila_dev('H43-D1', 2026, 400) || '{"fila_clave": "H43-D2"}'::jsonb)))),
  ('dv_s1_rech', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43502), 'devolver_cola_larga', 2026),
     jsonb_build_array(pg_temp.fila_dev('H43-D2', 2026, 400),
       jsonb_build_object('fila_id', (select id from proyeccion_filas where clave = 'H43-D1'), 'fila_clave', 'H43-NO-ES', 'gm_clave', 'GM-H43',
                          'anio', 2026, 'rechazo', 'cola_larga_revision', 'registros', '[]'::jsonb)))));
insert into r (caso, ok) values
  ('S1 (RA12) en devolver: fila_clave que no es la de fila_id (aplicable o con rechazo de TS): DC007 y nada escrito',
    (select count(*) = 2 and bool_and(v ->> 'error' = 'DC007' and v ->> 'msg' like '%fila_clave%') from res where k in ('dv_s1', 'dv_s1_rech'))
    and pg_temp.intacto('H43-D1', 2026) and pg_temp.intacto('H43-D2', 2026)
    and not exists (select 1 from proyeccion_lotes where id in (pg_temp.id(43501), pg_temp.id(43502))));

insert into res values ('dv', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43503), 'devolver_cola_larga', 2026),
  jsonb_build_array(pg_temp.fila_dev('H43-D1', 2026, 400), pg_temp.fila_dev('H43-D2', 2026, 400),
    jsonb_build_object('fila_id', null, 'fila_clave', 'H43-RECHAZO-DV', 'gm_clave', 'GM-H43', 'anio', 2026, 'rechazo', 'cola_larga_revision', 'registros', '[]'::jsonb)))));
-- El autor original de D1 (perfil Z2) se borra después de devolver.
delete from perfiles where id = '00000000-0000-4000-8000-000000043d0a';
insert into res values
  ('dv_r_id_borrado', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43504), 'revertir_cola_larga', 2026, null, jsonb_build_object('deshace_lote_id', pg_temp.id(43503))),
     jsonb_build_array(pg_temp.fila_rev('H43-D1', 2026, pg_temp.id(43503)))))),
  ('dv_r_null_vivo', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43505), 'revertir_cola_larga', 2026, null, jsonb_build_object('deshace_lote_id', pg_temp.id(43503))),
     jsonb_build_array(pg_temp.fila_rev('H43-D2', 2026, pg_temp.id(43503), '{"decidido_por_id": null}'::jsonb)))));
insert into res values ('dv_r', pg_temp.dc(pg_temp.payload(pg_temp.lote(pg_temp.id(43506), 'revertir_cola_larga', 2026, null, jsonb_build_object('deshace_lote_id', pg_temp.id(43503))),
  jsonb_build_array(pg_temp.fila_rev('H43-D1', 2026, pg_temp.id(43503), '{"decidido_por_id": null}'::jsonb), pg_temp.fila_rev('H43-D2', 2026, pg_temp.id(43503))))));
insert into r (caso, ok) values
  ('devolver con fila_id null en un rechazo de TS sigue valiendo (S1 solo mira fila_id de la proyeccion): D1 y D2 aplicadas',
    (select pg_temp.cod(v, 'H43-D1', 2026) = 'aplicada' and pg_temp.cod(v, 'H43-D2', 2026) = 'aplicada'
            and pg_temp.cod(v, 'H43-RECHAZO-DV', 2026) = 'cola_larga_revision' from res where k = 'dv')
    and (select valor is null and (anterior ->> 'decidido_por_id')::uuid = '00000000-0000-4000-8000-000000043d0a'
           from proyeccion_lote_filas where lote_id = pg_temp.id(43503) and fila_clave = 'H43-D1')),
  ('S2 en devolver: deshacer mandando el id del perfil borrado: DC007 (no un 500 por la FK)', (select v ->> 'error' = 'DC007' from res where k = 'dv_r_id_borrado')),
  ('S2 en devolver: deshacer mandando decidido_por_id null con el perfil vivo: DC007', (select v ->> 'error' = 'DC007' from res where k = 'dv_r_null_vivo')),
  ('S2 (RA12) en devolver: D1 vuelve a 400 tal cual con decidido_por_id null y el nombre Humo 43 Z2; D2 vuelve exacta con su autor B',
    (select pg_temp.cod(v, 'H43-D1', 2026) = 'aplicada' and pg_temp.cod(v, 'H43-D2', 2026) = 'aplicada' from res where k = 'dv_r')
    and (select a.decidido = 400 and a.origen = 'propuesta' and a.propuesta_al_decidir = 400 and a.decidido_por_id is null
                and a.decidido_por_nombre = 'Humo 43 Z2' and a.nota = 'nota d1'
                and a.decidido_at = timestamptz '2026-11-08 10:00:00.123456+00' + 2026 * interval '1 second'
           from (select (pg_temp.a('H43-D1', 2026)).*) a)
    and pg_temp.decision_como_antes('H43-D2', 2026)),
  ('devolver_cola_larga: resultados por fila y resumen con la forma de siempre (revertir {2, 800})',
    (select resumen = jsonb_build_object('pedidas', 2, 'aplicadas', 2, 'rechazadas', '{}'::jsonb,
              'por_fuente', jsonb_build_object('ia', jsonb_build_object('filas', 0, 'unidades', 0), 'metodo', jsonb_build_object('filas', 0, 'unidades', 0),
                                               'revertir', jsonb_build_object('filas', 2, 'unidades', 800)))
       from proyeccion_lotes where id = pg_temp.id(43506)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Privilegios de devolver_cola_larga
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('anon y authenticated siguen sin ejecutar devolver_cola_larga (42501); service_role llega a la validacion (DC007 con un payload vacio)',
    pg_temp.estado($q$select public.devolver_cola_larga('{}'::jsonb)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.devolver_cola_larga('{}'::jsonb)$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.devolver_cola_larga('{}'::jsonb)$q$, 'service_role') = 'DC007');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
