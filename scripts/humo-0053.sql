-- Humo SQL de la migración 0053 (M0 · 00b, rol «Gerente de compras», `gerente_compras`):
--   * la migración se aplica DOS veces seguidas dentro del humo y la huella del esquema tocado (checks, funciones, comentarios,
--     privilegios, registro) es la MISMA antes, entre y después de las dos pasadas: aplicarla otra vez no cambia nada; un solo registro;
--   * el ARCHIVO (leído con `\set … `cat …``): los tres `drop constraint if exists` escritos literalmente dentro de su `alter table`, sin
--     `execute` dinámico ni `format(`, sin `drop` fuera de esos tres ni `delete`/`truncate`/`update` a nivel de migración, en el orden de
--     la ficha (checks -> funciones -> poscondición -> registro al final);
--   * checks: definición exacta de los tres ampliados y del de `aprobaciones_direccion` (sin cambios), un solo `check` sobre `rol` en
--     cada una de las cuatro tablas, validados; `lamina_gml_rol_check` intacto; `perfiles.rol` sigue con default `comprador`;
--   * funciones reemplazadas (4): misma firma y una sola versión, `security invoker`, `search_path` vacío, volatilidad y lenguaje de
--     siempre, `execute` solo para service_role, comentario que cita la 0053, cuerpo sin `--`, `gerente_compras` una sola vez y, quitado
--     ese literal, el md5 del cuerpo es EXACTAMENTE el de la versión anterior (0032, 0044, 0044 y 0046: nada más cambió); `v_es_admin`
--     intacto; ninguna otra función de `public` menciona `gerente_compras` (las que la ficha deja como están);
--   * datos (como service_role, igual que la API): perfil con el rol nuevo (alta, lectura, cambio de rol ida y vuelta) y rechazo de
--     valores parecidos; `agrupador_responsable_asignable`; `revisiones_seguimiento` y `decisiones_lamina` aceptan `gerente_compras` y
--     rechazan `comprador` con SU constraint; `guardar_corrida_mesa`, `registrar_decision_lamina` (guarda el rol REAL aunque el cuerpo
--     diga otro) y `aplicar_decision_mesa` aceptan al gerente activo y rechazan al comprador y al gerente inactivo;
--     `aprobaciones_direccion` (directo y por `registrar_aprobacion_direccion`) rechaza al gerente y acepta al admin (decisión 280);
--   * poscondición: el bloque `do $$` del archivo, ejecutado aparte, pasa con el esquema bueno y falla (P0001) con un `check` extra
--     sobre `rol`, con el `check` viejo, sin el constraint o con `gerente_compras` en `aprobaciones_direccion`; un `check` extra sobre el
--     `rol` de OTRA tabla (`lamina_gml`) no cuenta.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i` y la lee con `cat` para revisar el archivo):
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh        (crea `vector_two_local` con todas las migraciones, dos veces)
--   3. bash scripts/correr-humos.sh scripts/humo-0053.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfiles A, P, C, G y G inactivo; nada real).
\set ON_ERROR_STOP off
\pset pager off
begin;

-- En Supabase `service_role` tiene BYPASSRLS; el rol de la base local no siempre (ver humo-0032).
alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table tx (k text primary key, v text);

-- Las cuatro funciones que reemplaza la 0053, con su firma, retorno, lenguaje, volatilidad y el md5 del cuerpo ANTERIOR (prosrc de la
-- 0032, 0044, 0044 y 0046, medido en la base local antes de aplicar la 0053).
create temp table funcs (f text primary key, args text, ret text, lang text, vol text, md5_anterior text);
insert into funcs values
  ('agrupador_responsable_asignable', 'p_perfil uuid', 'boolean', 'sql', 's', '2e6bc7a39831ee15ec9d23c82affc7d6'),
  ('guardar_corrida_mesa', 'p jsonb', 'jsonb', 'plpgsql', 'v', '8ba5511b3c4c1b32e8e53425fe13bfa4'),
  ('registrar_decision_lamina', 'p jsonb', 'jsonb', 'plpgsql', 'v', '223aba5375df1c35d8769d04acf11478'),
  ('aplicar_decision_mesa', 'p jsonb', 'jsonb', 'plpgsql', 'v', '666c798d401267176ee7a3c516bca7cd');

-- Huella del esquema que toca la 0053: checks de las cuatro tablas con `rol`, las cuatro funciones (definición completa, comentario y
-- ACL) y el registro. Si una segunda pasada cambiara algo, la huella cambia.
-- Desde la 0055 (07k), `aplicar_decision_mesa` la reemplaza una migración POSTERIOR (suma `evento_id`): volver a aplicar la 0053
-- encima la devuelve, dentro de este rollback, a su cuerpo de la 0053, así que la huella de ANTES se compara sin las funciones que una
-- migración posterior ya reemplazó (`p_excluir`); entre la primera y la segunda pasada la comparación sigue siendo completa.
create temp table reemplazadas_despues (f text primary key);
insert into reemplazadas_despues
select 'aplicar_decision_mesa' where exists (select 1 from public.migraciones_aplicadas where nombre = '0055_proyeccion_viva');

create or replace function pg_temp.huella_esquema(p_excluir text[] default '{}') returns text language sql as $f$
  select md5(string_agg(x, '|' order by x)) from (
    select 'c:' || c.conrelid::regclass::text || ':' || c.conname || ':' || pg_get_constraintdef(c.oid) || ':' || c.convalidated::text
      from pg_constraint c
     where c.contype = 'c'
       and c.conrelid in ('public.perfiles'::regclass, 'public.revisiones_seguimiento'::regclass, 'public.decisiones_lamina'::regclass,
                          'public.aprobaciones_direccion'::regclass, 'public.lamina_gml'::regclass)
    union all
    select 'f:' || p.oid::regprocedure::text || ':' || md5(pg_get_functiondef(p.oid)) || ':' || coalesce(obj_description(p.oid, 'pg_proc'), '')
           || ':' || coalesce(p.proacl::text, '')
      from pg_proc p join funcs f on f.f = p.proname
     where p.pronamespace = 'public'::regnamespace and f.f <> all (p_excluir)
    union all
    select 'm:' || count(*)::text || ':' || coalesce(max(nota), '') from public.migraciones_aplicadas where nombre = '0053_rol_gerente_compras'
    union all
    select 'd:' || coalesce(column_default, '') from information_schema.columns
     where table_schema = 'public' and table_name = 'perfiles' and column_name = 'rol'
  ) s(x) $f$;

insert into tx values ('huella_0', pg_temp.huella_esquema());
insert into tx values ('huella_0x', pg_temp.huella_esquema((select coalesce(array_agg(f), '{}') from reemplazadas_despues)));
\o /dev/null
\i supabase/migrations/0053_rol_gerente_compras.sql
\o
insert into tx values ('huella_1', pg_temp.huella_esquema());
insert into tx values ('huella_1x', pg_temp.huella_esquema((select coalesce(array_agg(f), '{}') from reemplazadas_despues)));
\o /dev/null
\i supabase/migrations/0053_rol_gerente_compras.sql
\o
insert into tx values ('huella_2', pg_temp.huella_esquema());

-- El texto del archivo, para revisarlo (psql lo lee con `cat` desde la raíz del repo).
\set mig `cat supabase/migrations/0053_rol_gerente_compras.sql`
insert into tx values ('mig', :'mig');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8053-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.tk(n text) returns text language sql as $f$ select v from tx where tx.k = $1 $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
-- El archivo sin las líneas de comentario (lo que de verdad se ejecuta, salvo comentarios al final de una línea, que no hay).
create or replace function pg_temp.mig_sql() returns text language sql as $f$
  select regexp_replace(pg_temp.tk('mig'), '^\s*--[^\n]*$', '', 'gn') $f$;
-- Veces que aparece `s` en `t`.
create or replace function pg_temp.veces(t text, s text) returns integer language sql immutable as $f$
  select (length(t) - length(replace(t, s, ''))) / length(s) $f$;

-- 'ok' si `q` corre sin error, o 'SQLSTATE:constraint' (constraint vacío si el error no trae). `como` = rol con el que se corre.
create or replace function pg_temp.estado(q text, como text default null) returns text language plpgsql as $f$
declare v_c text;
begin
  if como is not null then
    execute format('set local role %I', como);
  end if;
  execute q;
  reset role;
  return 'ok';
exception when others then
  get stacked diagnostics v_c = constraint_name;
  reset role;
  return sqlstate || ':' || coalesce(v_c, '');
end
$f$;

-- Llama a una función jsonb -> jsonb de `public` como service_role (la API corre con ese rol): su jsonb, o { error, msg } si lanza.
create or replace function pg_temp.sr(fn text, p jsonb) returns jsonb language plpgsql as $f$
declare v jsonb;
begin
  set local role service_role;
  execute format('select public.%I($1)', fn) into v using p;
  reset role;
  return v;
exception when others then
  reset role;
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end
$f$;

-- `agrupador_responsable_asignable` con el rol `como` (service_role por defecto): 't', 'f' o el SQLSTATE si lanza.
create or replace function pg_temp.asig(p uuid, como text default 'service_role') returns text language plpgsql as $f$
declare v boolean;
begin
  execute format('set local role %I', como);
  select public.agrupador_responsable_asignable(p) into v;
  reset role;
  return coalesce(v::text, 'null');
exception when others then
  reset role;
  return sqlstate;
end
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia y registro
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('idempotencia: la huella del esquema tocado (checks, funciones, comentarios, ACL, registro, default) es la misma antes, entre y despues de aplicar la 0053 dos veces mas',
    pg_temp.tk('huella_0x') is not null and pg_temp.tk('huella_0x') = pg_temp.tk('huella_1x') and pg_temp.tk('huella_1') = pg_temp.tk('huella_2')
    and (pg_temp.tk('huella_0') = pg_temp.tk('huella_1') or exists (select 1 from reemplazadas_despues))),
  ('registro: un solo 0053_rol_gerente_compras en migraciones_aplicadas, con la nota de M0 00b T1',
    (select count(*) from public.migraciones_aplicadas where nombre = '0053_rol_gerente_compras' and nota like 'M0 00b T1:%') = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. El archivo de la migración (decisión 278: el DROP se ve; nada dinámico; orden de la ficha)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('archivo: se pudo leer (cat) y es la 0053',
    pg_temp.tk('mig') like '-- 0053 · Rol «Gerente de compras»%'),
  ('archivo: exactamente tres drop constraint if exists, cada uno literal dentro de alter table public.<t> drop ... <t>_rol_check, add constraint <t>_rol_check check (...)',
    regexp_count(pg_temp.mig_sql(), 'drop constraint if exists', 1, 'i') = 3
    and regexp_count(pg_temp.mig_sql(),
      'alter table public\.(perfiles|revisiones_seguimiento|decisiones_lamina)\n  drop constraint if exists \1_rol_check,\n  add constraint \1_rol_check check \(rol in \(') = 3
    and pg_temp.mig_sql() like '%alter table public.perfiles%drop constraint if exists perfiles_rol_check,%'
    and pg_temp.mig_sql() like '%alter table public.revisiones_seguimiento%drop constraint if exists revisiones_seguimiento_rol_check,%'
    and pg_temp.mig_sql() like '%alter table public.decisiones_lamina%drop constraint if exists decisiones_lamina_rol_check,%'),
  ('archivo: ningun drop fuera de esos tres (sin drop table, function, index, trigger ni otro constraint)',
    regexp_count(pg_temp.mig_sql(), '\mdrop\M', 1, 'i') = 3
    and pg_temp.mig_sql() not like '%aprobaciones_direccion_rol_check,%'),
  ('archivo: sin SQL dinamico (ningun execute con texto, format( ni quote_), solo revoke/grant execute on function',
    regexp_count(pg_temp.mig_sql(), '\mexecute\M', 1, 'i') = regexp_count(pg_temp.mig_sql(), '(revoke|grant) execute on function', 1, 'i')
    and regexp_count(pg_temp.mig_sql(), 'format\s*\(', 1, 'i') = 0
    and regexp_count(pg_temp.mig_sql(), 'quote_(literal|ident|nullable)', 1, 'i') = 0),
  ('archivo: sin delete, truncate ni update a nivel de migracion (columna 0); las unicas sentencias de columna 0 son alter table, create or replace function, revoke, grant, comment, do e insert into migraciones_aplicadas',
    regexp_count(pg_temp.mig_sql(), '^(delete|truncate|update|drop)\M', 1, 'in') = 0
    and regexp_count(pg_temp.mig_sql(), '^(alter table|create or replace function|revoke|grant|comment on|do|insert into)\M', 1, 'in')
        = 3 + 4 + 4 + 4 + 4 + 1 + 1
    and regexp_count(pg_temp.mig_sql(), '^insert into public\.migraciones_aplicadas', 1, 'n') = 1),
  ('archivo: orden de la ficha: checks -> funciones -> poscondicion (un solo do $$) -> registro, y el registro es la ultima sentencia',
    strpos(pg_temp.mig_sql(), 'alter table public.perfiles') < strpos(pg_temp.mig_sql(), 'create or replace function')
    and strpos(pg_temp.mig_sql(), 'create or replace function public.aplicar_decision_mesa') < strpos(pg_temp.mig_sql(), E'\ndo $$')
    and strpos(pg_temp.mig_sql(), E'\ndo $$') < strpos(pg_temp.mig_sql(), 'insert into public.migraciones_aplicadas')
    and regexp_count(pg_temp.mig_sql(), '^do \$\$$', 1, 'n') = 1
    and btrim(pg_temp.mig_sql(), E' \n') like '%on conflict (nombre) do nothing;'
    and regexp_count(substr(pg_temp.mig_sql(), strpos(pg_temp.mig_sql(), 'insert into public.migraciones_aplicadas')), ';[ ]*(\n|$)') = 1),
  ('archivo: la poscondicion no lleva comentarios -- dentro de $$ ni SQL dinamico',
    (select b !~ '--' and b !~* '\mexecute\M'
       from (select (regexp_match(pg_temp.mig_sql(), '\ndo \$\$\n(.*?)\n\$\$;'))[1] b) s));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Checks de rol
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.defc(t text) returns text language sql as $f$
  select pg_get_constraintdef(c.oid) from pg_constraint c
   where c.conrelid = ('public.' || split_part(t, '.', 1))::regclass and c.conname = split_part(t, '.', 2) and c.contype = 'c' $f$;
create or replace function pg_temp.checks_rol(t text) returns integer language sql as $f$
  select count(*)::integer from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attname = 'rol' and not a.attisdropped
   where c.conrelid = ('public.' || t)::regclass and c.contype = 'c' and c.conkey = array[a.attnum] $f$;

insert into r (caso, ok) values
  ('perfiles_rol_check = admin, planner, comprador, gerente_compras (definicion exacta)',
    pg_temp.defc('perfiles.perfiles_rol_check')
      = $$CHECK ((rol = ANY (ARRAY['admin'::text, 'planner'::text, 'comprador'::text, 'gerente_compras'::text])))$$),
  ('revisiones_seguimiento_rol_check = admin, planner, gerente_compras (definicion exacta)',
    pg_temp.defc('revisiones_seguimiento.revisiones_seguimiento_rol_check')
      = $$CHECK ((rol = ANY (ARRAY['admin'::text, 'planner'::text, 'gerente_compras'::text])))$$),
  ('decisiones_lamina_rol_check = admin, planner, gerente_compras (definicion exacta)',
    pg_temp.defc('decisiones_lamina.decisiones_lamina_rol_check')
      = $$CHECK ((rol = ANY (ARRAY['admin'::text, 'planner'::text, 'gerente_compras'::text])))$$),
  ('aprobaciones_direccion_rol_check SIN cambios: solo admin (decision 280)',
    pg_temp.defc('aprobaciones_direccion.aprobaciones_direccion_rol_check') = $$CHECK ((rol = 'admin'::text))$$),
  ('un solo check sobre la columna rol en perfiles, revisiones_seguimiento, decisiones_lamina y aprobaciones_direccion',
    pg_temp.checks_rol('perfiles') = 1 and pg_temp.checks_rol('revisiones_seguimiento') = 1
    and pg_temp.checks_rol('decisiones_lamina') = 1 and pg_temp.checks_rol('aprobaciones_direccion') = 1),
  ('los cuatro checks de rol de usuario estan validados (convalidated) y conservan su nombre',
    (select count(*) from pg_constraint where contype = 'c' and convalidated
      and conname in ('perfiles_rol_check', 'revisiones_seguimiento_rol_check', 'decisiones_lamina_rol_check', 'aprobaciones_direccion_rol_check')) = 4),
  ('lamina_gml_rol_check (propio / mal_clasificado, no es rol de usuario) intacto',
    pg_temp.defc('lamina_gml.lamina_gml_rol_check') = $$CHECK ((rol = ANY (ARRAY['propio'::text, 'mal_clasificado'::text])))$$),
  ('perfiles.rol sigue not null con default comprador (0013)',
    (select column_default = '''comprador''::text' and is_nullable = 'NO' from information_schema.columns
      where table_schema = 'public' and table_name = 'perfiles' and column_name = 'rol'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Funciones reemplazadas: estructura y cuerpo
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok)
select 'funcion ' || f.f || ': una sola version, misma firma (' || f.args || ') y retorno ' || f.ret || ', lenguaje ' || f.lang || ', volatilidad ' || f.vol,
       (select count(*) from pg_proc p where p.proname = f.f and p.pronamespace = 'public'::regnamespace) = 1
       and (select pg_get_function_identity_arguments(p.oid) = f.args and p.prorettype = f.ret::regtype and l.lanname = f.lang and p.provolatile::text = f.vol
              from pg_proc p join pg_language l on l.oid = p.prolang where p.proname = f.f and p.pronamespace = 'public'::regnamespace)
from funcs f order by f.f;

insert into r (caso, ok)
select 'funcion ' || f.f || ': security invoker, search_path vacio, execute solo service_role (ni public, ni anon, ni authenticated)',
       (select not p.prosecdef and p.proconfig = array['search_path=""']
               and has_function_privilege('service_role', p.oid, 'execute')
               and not has_function_privilege('anon', p.oid, 'execute')
               and not has_function_privilege('authenticated', p.oid, 'execute')
               and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
          from pg_proc p where p.proname = f.f and p.pronamespace = 'public'::regnamespace)
from funcs f order by f.f;

insert into r (caso, ok)
select 'funcion ' || f.f || ': gerente_compras aparece UNA vez y, quitado, el cuerpo es identico al anterior (md5); sin comentarios --; comentario cita la 0053',
       (select pg_temp.veces(p.prosrc, 'gerente_compras') = 1
               and md5(replace(p.prosrc, ', ''gerente_compras''', '')) = f.md5_anterior
               and strpos(p.prosrc, '--') = 0
               and obj_description(p.oid, 'pg_proc') like '%0053%' and obj_description(p.oid, 'pg_proc') like '%gerente_compras%'
          from pg_proc p where p.proname = f.f and p.pronamespace = 'public'::regnamespace)
from funcs f order by f.f;

insert into r (caso, ok) values
  ('agrupador_responsable_asignable: la lista es comprador, admin, gerente_compras (el planner no)',
    (select prosrc like '%p.rol in (''comprador'', ''admin'', ''gerente_compras'')%' from pg_proc where proname = 'agrupador_responsable_asignable')),
  ('guardar_corrida_mesa, registrar_decision_lamina y aplicar_decision_mesa: pf.rol in (admin, planner, gerente_compras)',
    (select bool_and(prosrc like '%pf.rol in (''admin'', ''planner'', ''gerente_compras'');%') and count(*) = 3 from pg_proc
      where proname in ('guardar_corrida_mesa', 'registrar_decision_lamina', 'aplicar_decision_mesa'))),
  ('aplicar_decision_mesa: v_es_admin sigue siendo pf.rol = admin (sobrescribir manual ajeno: decision 281)',
    (select prosrc like '%select (pf.rol = ''admin'') into v_es_admin%' from pg_proc where proname = 'aplicar_decision_mesa')),
  ('ninguna otra funcion de public menciona gerente_compras (importar_mesa_prototipo, registrar_aprobacion_direccion, quitar_foto_linea, las de actor restringido y guardar_proveedor quedan como estaban) [salvo que una migracion posterior a la 0053 lo haya cambiado]',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%gerente_compras%'
       and p.proname not in (select f from funcs)) = 0
    or exists (select 1 from public.migraciones_aplicadas where nombre > '0053_rol_gerente_compras')),
  ('las funciones que la ficha NO toca siguen existiendo con su firma',
    to_regprocedure('public.importar_mesa_prototipo(jsonb)') is not null
    and to_regprocedure('public.registrar_aprobacion_direccion(jsonb)') is not null
    and (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
          and proname in ('quitar_foto_linea', 'importar_compra', 'editar_compra', 'guardar_linea', 'quitar_linea', 'confirmar_compra', 'guardar_proveedor')) >= 7);

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (inventado): perfiles A, P, C, G (gerente activo), GI (gerente inactivo); un GML, una tienda, una lámina, dos proyecciones.
-- ---------------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  (pg_temp.id(1), 'admin-h53@ejemplo.test'), (pg_temp.id(2), 'planner-h53@ejemplo.test'), (pg_temp.id(3), 'comprador-h53@ejemplo.test'),
  (pg_temp.id(4), 'gerente-h53@ejemplo.test'), (pg_temp.id(5), 'gerente-inactivo-h53@ejemplo.test'), (pg_temp.id(6), 'nuevo-h53@ejemplo.test'),
  (pg_temp.id(7), 'malo-h53@ejemplo.test');

insert into tx values
  ('alta_A', pg_temp.estado(format($q$insert into public.perfiles (id, email, nombre, rol) values (%L, 'admin-h53@ejemplo.test', 'Admin H53', 'admin')$q$, pg_temp.id(1)), 'service_role')),
  ('alta_P', pg_temp.estado(format($q$insert into public.perfiles (id, email, nombre, rol) values (%L, 'planner-h53@ejemplo.test', 'Planner H53', 'planner')$q$, pg_temp.id(2)), 'service_role')),
  ('alta_C', pg_temp.estado(format($q$insert into public.perfiles (id, email, nombre, rol) values (%L, 'comprador-h53@ejemplo.test', 'Comprador H53', 'comprador')$q$, pg_temp.id(3)), 'service_role')),
  ('alta_G', pg_temp.estado(format($q$insert into public.perfiles (id, email, nombre, rol) values (%L, 'gerente-h53@ejemplo.test', 'Gerente H53', 'gerente_compras')$q$, pg_temp.id(4)), 'service_role')),
  ('alta_GI', pg_temp.estado(format($q$insert into public.perfiles (id, email, nombre, rol, activo) values (%L, 'gerente-inactivo-h53@ejemplo.test', 'Gerente Inactivo H53', 'gerente_compras', false)$q$, pg_temp.id(5)), 'service_role')),
  ('alta_gerente_mal', pg_temp.estado(format($q$insert into public.perfiles (id, email, rol) values (%L, 'malo-h53@ejemplo.test', 'gerente')$q$, pg_temp.id(7)), 'service_role')),
  ('alta_gerente_mayus', pg_temp.estado(format($q$insert into public.perfiles (id, email, rol) values (%L, 'malo-h53@ejemplo.test', 'Gerente_Compras')$q$, pg_temp.id(7)), 'service_role')),
  ('alta_gerente_espacio', pg_temp.estado(format($q$insert into public.perfiles (id, email, rol) values (%L, 'malo-h53@ejemplo.test', 'gerente_compras ')$q$, pg_temp.id(7)), 'service_role')),
  ('alta_vacio', pg_temp.estado(format($q$insert into public.perfiles (id, email, rol) values (%L, 'malo-h53@ejemplo.test', '')$q$, pg_temp.id(7)), 'service_role')),
  ('alta_nulo', pg_temp.estado(format($q$insert into public.perfiles (id, email, rol) values (%L, 'malo-h53@ejemplo.test', null)$q$, pg_temp.id(7)), 'service_role')),
  ('alta_default', pg_temp.estado(format($q$insert into public.perfiles (id, email) values (%L, 'nuevo-h53@ejemplo.test')$q$, pg_temp.id(6)), 'service_role'));

insert into tx values
  ('c_a_g', pg_temp.estado(format($q$update public.perfiles set rol = 'gerente_compras' where id = %L$q$, pg_temp.id(6)), 'service_role'));
insert into tx values ('rol_tras_c_a_g', (select rol from public.perfiles where id = pg_temp.id(6)));
insert into tx values
  ('g_a_c', pg_temp.estado(format($q$update public.perfiles set rol = 'comprador' where id = %L$q$, pg_temp.id(6)), 'service_role'));
insert into tx values ('rol_tras_g_a_c', (select rol from public.perfiles where id = pg_temp.id(6)));
insert into tx values
  ('g_a_admin_mal', pg_temp.estado(format($q$update public.perfiles set rol = 'gerente-compras' where id = %L$q$, pg_temp.id(6)), 'service_role'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. perfiles con el rol nuevo
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('perfiles: alta de los cuatro roles como service_role (admin, planner, comprador, gerente_compras activo e inactivo)',
    pg_temp.tk('alta_A') = 'ok' and pg_temp.tk('alta_P') = 'ok' and pg_temp.tk('alta_C') = 'ok' and pg_temp.tk('alta_G') = 'ok'
    and pg_temp.tk('alta_GI') = 'ok'),
  ('perfiles: el gerente se lee con rol gerente_compras (activo y no)',
    (select rol = 'gerente_compras' and activo from public.perfiles where id = pg_temp.id(4))
    and (select rol = 'gerente_compras' and not activo from public.perfiles where id = pg_temp.id(5))),
  ('perfiles: valores parecidos se rechazan con perfiles_rol_check (gerente, Gerente_Compras, con espacio, vacio)',
    pg_temp.tk('alta_gerente_mal') = '23514:perfiles_rol_check' and pg_temp.tk('alta_gerente_mayus') = '23514:perfiles_rol_check'
    and pg_temp.tk('alta_gerente_espacio') = '23514:perfiles_rol_check' and pg_temp.tk('alta_vacio') = '23514:perfiles_rol_check'),
  ('perfiles: rol nulo -> not null (23502); sin rol -> default comprador',
    pg_temp.tk('alta_nulo') like '23502:%' and pg_temp.tk('alta_default') = 'ok'
    and (select count(*) from public.perfiles where id = pg_temp.id(7)) = 0),
  ('perfiles: cambiar de comprador a gerente_compras y volver funciona; gerente-compras (guion) se rechaza',
    pg_temp.tk('c_a_g') = 'ok' and pg_temp.tk('rol_tras_c_a_g') = 'gerente_compras'
    and pg_temp.tk('g_a_c') = 'ok' and pg_temp.tk('rol_tras_g_a_c') = 'comprador'
    and pg_temp.tk('g_a_admin_mal') = '23514:perfiles_rol_check');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. agrupador_responsable_asignable (responsable de viaje, embarque y paquete; decisión 279)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('agrupador_responsable_asignable: gerente activo -> true',
    pg_temp.asig(pg_temp.id(4)) = 'true'),
  ('agrupador_responsable_asignable: gerente INACTIVO -> false',
    pg_temp.asig(pg_temp.id(5)) = 'false'),
  ('agrupador_responsable_asignable: comprador y admin siguen true; planner sigue false',
    pg_temp.asig(pg_temp.id(3)) = 'true' and pg_temp.asig(pg_temp.id(1)) = 'true' and pg_temp.asig(pg_temp.id(2)) = 'false'),
  ('agrupador_responsable_asignable: perfil inexistente y nulo -> false',
    pg_temp.asig(pg_temp.id(999)) = 'false' and pg_temp.asig(null) = 'false'),
  ('agrupador_responsable_asignable: anon y authenticated no la pueden ejecutar (42501)',
    pg_temp.asig(pg_temp.id(4), 'anon') = '42501' and pg_temp.asig(pg_temp.id(4), 'authenticated') = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. revisiones_seguimiento (07i): el gerente revisa desvíos con su rol real
-- ---------------------------------------------------------------------------------------------------------------------
insert into generos (codigo, nombre) values ('H53G1', 'GENERO UNO H53');
insert into mundos (codigo, nombre) values ('H53M1', 'MUNDO UNO H53');
insert into lineas (codigo, nombre, temporada) values ('H53L1', 'LINEA UNO H53', 'Todo el año');
insert into genero_mundo_linea (genero_id, mundo_id, linea_id)
select (select id from generos where codigo = 'H53G1'), (select id from mundos where codigo = 'H53M1'), (select id from lineas where codigo = 'H53L1');
create or replace function pg_temp.n1() returns uuid language sql as $f$
  select id from genero_mundo_linea where linea_id = (select id from lineas where codigo = 'H53L1') $f$;
insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values (pg_temp.id(801), 'H53T1', 'TIENDA UNO H53', 'Tienda', date '2015-01-01');
insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen)
values (pg_temp.id(901), 2026, 'Humo 53', '2026-11-01', '{}', '{}');

create or replace function pg_temp.rev(rol text) returns text language sql as $f$
  select pg_temp.estado(format($q$insert into public.revisiones_seguimiento (proyeccion_id, anio, hasta_ventana, huella_cargas, ambito,
           accion, nota, diagnostico, semaforo, foto, perfil_id, usuario_nombre, rol)
         values (%L, 2026, '2026-11-01', %L, 'total', 'confirmar', 'El plan sigue valiendo', 'plan_inalcanzable', 'ambar',
           '{"plan_ventana": 1000}', %L, 'Humo 53', %L)$q$, pg_temp.id(901), md5('h53'), pg_temp.id(4), rol), 'service_role') $f$;

insert into tx values
  ('rev_g', pg_temp.rev('gerente_compras')), ('rev_a', pg_temp.rev('admin')), ('rev_p', pg_temp.rev('planner')),
  ('rev_c', pg_temp.rev('comprador')), ('rev_mayus', pg_temp.rev('GERENTE_COMPRAS'));
insert into r (caso, ok) values
  ('revisiones_seguimiento: acepta rol gerente_compras (como service_role) y la fila lo guarda',
    pg_temp.tk('rev_g') = 'ok'
    and (select count(*) from public.revisiones_seguimiento where proyeccion_id = pg_temp.id(901) and rol = 'gerente_compras') = 1),
  ('revisiones_seguimiento: admin y planner siguen entrando',
    pg_temp.tk('rev_a') = 'ok' and pg_temp.tk('rev_p') = 'ok'),
  ('revisiones_seguimiento: comprador y GERENTE_COMPRAS se rechazan con revisiones_seguimiento_rol_check',
    pg_temp.tk('rev_c') = '23514:revisiones_seguimiento_rol_check' and pg_temp.tk('rev_mayus') = '23514:revisiones_seguimiento_rol_check');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Mesa: guardar_corrida_mesa (autor gerente)
-- ---------------------------------------------------------------------------------------------------------------------
insert into laminas (id, genero_id, mundo_id, titulo, origen)
values ('h53-a', (select id from generos where codigo = 'H53G1'), (select id from mundos where codigo = 'H53M1'), 'Polos H53', 'mesa');
insert into lamina_gml (lamina_id, gml_id) values ('h53-a', pg_temp.n1());

create or replace function pg_temp.pc(huella text, perfil uuid) returns jsonb language sql as $f$
  select jsonb_build_object('anio', 2026, 'k_prima', '2026-11-01', 'parametros', jsonb_build_object('K', 500), 'version_motor', 1,
           'bloques', '{}'::jsonb, 'huella_cargas', 'hc-' || huella, 'huella_maestros', 'hm-' || huella, 'huella', huella,
           'resumen', '{}'::jsonb, 'perfil_id', perfil, 'usuario_nombre', 'NOMBRE FALSO',
           'valores', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.n1(), 'tienda_id', pg_temp.id(801), 'tratamiento', 'antigua',
             'temporada', 'todo_el_ano', 'historia', jsonb_build_array(100, null, 110, 70), 'real_corte', 70, 'mismo_periodo_ant', 60,
             'ritmo', 1.1, 'ritmo_siguiente', 1.05, 'cierre', 90, 'siguiente', 120, 'venta_soles', 700.5, 'costo', 350.25))) $f$;

insert into res values
  ('corr_p', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h53-p', pg_temp.id(2)))),
  ('corr_c', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h53-c', pg_temp.id(3)))),
  ('corr_gi', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h53-gi', pg_temp.id(5))));
insert into res values
  ('corr_g', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h53-g', pg_temp.id(4))));
create or replace function pg_temp.corrida_g() returns uuid language sql as $f$ select (pg_temp.rk('corr_g') #>> '{corrida,id}')::uuid $f$;

insert into r (caso, ok) values
  ('guardar_corrida_mesa: el gerente activo crea la corrida (repetida false, 1 valor) firmada con su perfil y su nombre de perfiles',
    (select v ->> 'repetida' = 'false' and (v ->> 'valores')::integer = 1 and (v #>> '{corrida,perfil_id}')::uuid = pg_temp.id(4)
            and v #>> '{corrida,usuario_nombre}' = 'Gerente H53' from res where k = 'corr_g')
    and (select count(*) from public.mesa_valores_tienda where corrida_id = pg_temp.corrida_g()) = 1),
  ('guardar_corrida_mesa: el planner sigue pudiendo',
    (select v ->> 'repetida' = 'false' and (v #>> '{corrida,perfil_id}')::uuid = pg_temp.id(2) from res where k = 'corr_p')),
  ('guardar_corrida_mesa: comprador y gerente INACTIVO -> perfil_no_valido, sin insertar',
    pg_temp.rk('corr_c') ->> 'codigo' = 'perfil_no_valido' and pg_temp.rk('corr_gi') ->> 'codigo' = 'perfil_no_valido'
    and (select count(*) from public.mesa_corridas where huella in ('h53-c', 'h53-gi')) = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Mesa: registrar_decision_lamina (guarda el rol REAL de perfiles) y el check de decisiones_lamina
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.dec(perfil uuid, vista integer) returns jsonb language sql as $f$
  select jsonb_build_object('lamina_id', 'h53-a', 'anio', 2026, 'version_vista', vista, 'tipo', 'ajustes', 'corrida_id', pg_temp.corrida_g(),
           'gml_ids', jsonb_build_array(pg_temp.n1()), 'tiendas', '{}'::jsonb, 'mix', '{}'::jsonb, 'eqmix', '{}'::jsonb,
           'perfil_id', perfil, 'usuario_nombre', 'NOMBRE FALSO', 'rol', 'planner') $f$;

insert into res values ('dec_c', pg_temp.sr('registrar_decision_lamina', pg_temp.dec(pg_temp.id(3), 0)));
insert into res values ('dec_gi', pg_temp.sr('registrar_decision_lamina', pg_temp.dec(pg_temp.id(5), 0)));
insert into res values ('dec_g', pg_temp.sr('registrar_decision_lamina', pg_temp.dec(pg_temp.id(4), 0)));
insert into res values ('dec_p', pg_temp.sr('registrar_decision_lamina', pg_temp.dec(pg_temp.id(2), 1)));
insert into res values ('dec_a', pg_temp.sr('registrar_decision_lamina', pg_temp.dec(pg_temp.id(1), 2)));

create or replace function pg_temp.dl_directo(rol text, version integer) returns text language sql as $f$
  select pg_temp.estado(format($q$insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids,
           tiendas, mix, eqmix, perfil_id, usuario_nombre, rol)
         values ('h53-a', 2026, %s, 'ajustes', 'mesa', %L, array[%L]::uuid[], '{}', '{}', '{}', %L, 'Humo 53', %L)$q$,
         version, pg_temp.corrida_g(), pg_temp.n1(), pg_temp.id(4), rol), 'service_role') $f$;
insert into tx values
  ('dl_g', pg_temp.dl_directo('gerente_compras', 50)), ('dl_c', pg_temp.dl_directo('comprador', 51)),
  ('dl_vacio', pg_temp.dl_directo('', 52));

insert into r (caso, ok) values
  ('registrar_decision_lamina: el gerente activo registra ajustes (version 1) y la fila guarda rol gerente_compras y su nombre de perfiles aunque el cuerpo diga planner',
    (select v #>> '{decision,version}' = '1' and v #>> '{decision,rol}' = 'gerente_compras'
            and v #>> '{decision,usuario_nombre}' = 'Gerente H53' and (v #>> '{decision,perfil_id}')::uuid = pg_temp.id(4) from res where k = 'dec_g')
    and (select rol = 'gerente_compras' from public.decisiones_lamina where lamina_id = 'h53-a' and anio = 2026 and version = 1)),
  ('registrar_decision_lamina: planner (version 2) y admin (version 3) siguen guardando su propio rol',
    pg_temp.rk('dec_p') #>> '{decision,rol}' = 'planner' and pg_temp.rk('dec_p') #>> '{decision,version}' = '2'
    and pg_temp.rk('dec_a') #>> '{decision,rol}' = 'admin' and pg_temp.rk('dec_a') #>> '{decision,version}' = '3'),
  ('registrar_decision_lamina: comprador y gerente INACTIVO -> perfil_no_valido, sin insertar',
    pg_temp.rk('dec_c') ->> 'codigo' = 'perfil_no_valido' and pg_temp.rk('dec_gi') ->> 'codigo' = 'perfil_no_valido'
    and (select count(*) from public.decisiones_lamina where lamina_id = 'h53-a' and perfil_id in (pg_temp.id(3), pg_temp.id(5))) = 0),
  ('decisiones_lamina directo (service_role): gerente_compras entra; comprador y vacio -> decisiones_lamina_rol_check',
    pg_temp.tk('dl_g') = 'ok' and pg_temp.tk('dl_c') = '23514:decisiones_lamina_rol_check'
    and pg_temp.tk('dl_vacio') = '23514:decisiones_lamina_rol_check');

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. Mesa: aplicar_decision_mesa (el perfil pasa la comprobación de autor; luego falla en la proyección, que no existe: MD001)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.lote(perfil uuid) returns jsonb language sql as $f$
  select jsonb_build_object(
    'lote', jsonb_build_object('id', gen_random_uuid(), 'confirmacion_id', gen_random_uuid(), 'proyeccion_id', pg_temp.id(999),
              'tipo', 'mesa', 'anio', 2026, 'huella_cuerpo', repeat('a', 64), 'calculado_at_esperado', '2026-11-01 00:00:00.000000+00',
              'perfil_id', perfil),
    'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h53-a', 'resultado', 'omitida_manual_ajeno')),
    'registros', '[]'::jsonb, 'tiendas', '[]'::jsonb) $f$;
insert into res values
  ('ap_g', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(4)))),
  ('ap_p', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(2)))),
  ('ap_a', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(1)))),
  ('ap_c', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(3)))),
  ('ap_gi', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(5)))),
  ('ap_x', pg_temp.sr('aplicar_decision_mesa', pg_temp.lote(pg_temp.id(999))));
insert into r (caso, ok) values
  ('aplicar_decision_mesa: el gerente activo pasa la comprobacion de autor (llega a MD001 proyeccion_no_encontrada, no a perfil_no_valido)',
    pg_temp.rk('ap_g') ->> 'error' = 'MD001' and pg_temp.rk('ap_g') ->> 'msg' like 'proyeccion_no_encontrada%'),
  ('aplicar_decision_mesa: planner y admin igual que antes (MD001)',
    pg_temp.rk('ap_p') ->> 'error' = 'MD001' and pg_temp.rk('ap_a') ->> 'error' = 'MD001'),
  ('aplicar_decision_mesa: comprador, gerente INACTIVO y perfil inexistente -> MD011 perfil_no_valido',
    pg_temp.rk('ap_c') ->> 'error' = 'MD011' and pg_temp.rk('ap_c') ->> 'msg' = 'payload_invalido: perfil_no_valido'
    and pg_temp.rk('ap_gi') ->> 'error' = 'MD011' and pg_temp.rk('ap_gi') ->> 'msg' = 'payload_invalido: perfil_no_valido'
    and pg_temp.rk('ap_x') ->> 'error' = 'MD011' and pg_temp.rk('ap_x') ->> 'msg' = 'payload_invalido: perfil_no_valido');

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. aprobaciones_direccion (M14): solo el admin decide (decisión 280), también en la base
-- ---------------------------------------------------------------------------------------------------------------------
insert into tx values ('huella_p901', public.huella_proyeccion(pg_temp.id(901)));
create or replace function pg_temp.apro(perfil uuid, rol text) returns jsonb language sql as $f$
  select pg_temp.sr('registrar_aprobacion_direccion', jsonb_build_object('proyeccion_id', pg_temp.id(901), 'huella_vista', pg_temp.tk('huella_p901'),
           'resultado', 'aprobada', 'resumen', jsonb_build_object('huella', pg_temp.tk('huella_p901')), 'perfil_id', perfil,
           'usuario_nombre', 'Humo 53', 'rol', rol)) $f$;
insert into res values ('apro_g', pg_temp.apro(pg_temp.id(4), 'gerente_compras'));
insert into res values ('apro_p', pg_temp.apro(pg_temp.id(2), 'planner'));
insert into res values ('apro_a', pg_temp.apro(pg_temp.id(1), 'admin'));
insert into tx values
  ('ad_g', pg_temp.estado(format($q$insert into public.aprobaciones_direccion (proyeccion_id, anio_en_curso, estado_proyeccion, huella, resultado,
           resumen, perfil_id, usuario_nombre, rol) values (%L, 2026, 'en_trabajo', %L, 'aprobada', %L, %L, 'Humo 53', 'gerente_compras')$q$,
           pg_temp.id(901), md5('h53'), jsonb_build_object('huella', md5('h53')), pg_temp.id(4)), 'service_role'));
insert into r (caso, ok) values
  ('aprobaciones_direccion: registrar_aprobacion_direccion con rol gerente_compras -> 23514 aprobaciones_direccion_rol_check (y con planner igual)',
    pg_temp.tk('huella_p901') ~ '^[0-9a-f]{32}$'
    and pg_temp.rk('apro_g') ->> 'error' = '23514' and pg_temp.rk('apro_g') ->> 'msg' like '%aprobaciones_direccion_rol_check%'
    and pg_temp.rk('apro_p') ->> 'error' = '23514' and pg_temp.rk('apro_p') ->> 'msg' like '%aprobaciones_direccion_rol_check%'),
  ('aprobaciones_direccion: el admin sigue registrando (fila con rol admin)',
    pg_temp.rk('apro_a') ->> 'rol' = 'admin' and pg_temp.rk('apro_a') ->> 'id' is not null and pg_temp.rk('apro_a') ->> 'error' is null),
  ('aprobaciones_direccion: insert directo con rol gerente_compras -> 23514 aprobaciones_direccion_rol_check',
    pg_temp.tk('ad_g') = '23514:aprobaciones_direccion_rol_check'),
  ('aprobaciones_direccion: ninguna fila con un rol distinto de admin',
    (select count(*) from public.aprobaciones_direccion where rol <> 'admin') = 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. La poscondición del archivo, ejecutada aparte con el esquema bueno y con esquemas rotos a propósito
-- ---------------------------------------------------------------------------------------------------------------------
-- `pg_temp.poscond(cambio)`: aplica `cambio` (o nada), corre el bloque `do $$` del archivo y SIEMPRE revierte (subtransacción que
-- termina en un error propio HU053). Devuelve 'pasa' si la poscondición no lanzó, o 'SQLSTATE: mensaje' si lanzó.
insert into tx values ('bloque', (regexp_match(pg_temp.mig_sql(), '\n(do \$\$\n.*?\n\$\$);'))[1]);
create or replace function pg_temp.poscond(cambio text) returns text language plpgsql as $f$
begin
  begin
    if cambio is not null then
      execute cambio;
    end if;
    execute pg_temp.tk('bloque');
    raise exception 'pasa' using errcode = 'HU053';
  exception when others then
    if sqlstate = 'HU053' then
      return 'pasa';
    end if;
    return sqlstate || ': ' || sqlerrm;
  end;
end
$f$;

insert into tx values
  ('pc_bueno', pg_temp.poscond(null)),
  ('pc_extra_perfiles', pg_temp.poscond($q$alter table public.perfiles add constraint perfiles_rol_extra_check check (rol <> 'x')$q$)),
  ('pc_extra_decisiones', pg_temp.poscond($q$alter table public.decisiones_lamina add constraint decisiones_lamina_rol_viejo check (rol in ('admin', 'planner')) not valid$q$)),
  ('pc_viejo_revisiones', pg_temp.poscond($q$alter table public.revisiones_seguimiento drop constraint revisiones_seguimiento_rol_check, add constraint revisiones_seguimiento_rol_check check (rol in ('admin', 'planner')) not valid$q$)),
  ('pc_sin_perfiles', pg_temp.poscond($q$alter table public.perfiles drop constraint perfiles_rol_check$q$)),
  ('pc_aprobaciones_ampliado', pg_temp.poscond($q$alter table public.aprobaciones_direccion drop constraint aprobaciones_direccion_rol_check, add constraint aprobaciones_direccion_rol_check check (rol in ('admin', 'gerente_compras'))$q$)),
  ('pc_sin_aprobaciones', pg_temp.poscond($q$alter table public.aprobaciones_direccion drop constraint aprobaciones_direccion_rol_check$q$)),
  ('pc_extra_otra_tabla', pg_temp.poscond($q$alter table public.lamina_gml add constraint lamina_gml_rol_extra_check check (rol <> 'x')$q$));

insert into r (caso, ok) values
  ('poscondicion: el bloque do $$ se extrajo del archivo y pasa con el esquema de la 0053',
    pg_temp.tk('bloque') like 'do $$%' and pg_temp.tk('pc_bueno') = 'pasa'),
  ('poscondicion: un segundo check sobre perfiles.rol -> P0001 (2 checks)',
    pg_temp.tk('pc_extra_perfiles') like 'P0001: 0053 poscondicion: la tabla perfiles tiene 2 checks%'),
  ('poscondicion: el check viejo dejado al lado del nuevo en decisiones_lamina -> P0001 (2 checks)',
    pg_temp.tk('pc_extra_decisiones') like 'P0001: 0053 poscondicion: la tabla decisiones_lamina tiene 2 checks%'),
  ('poscondicion: revisiones_seguimiento_rol_check sin gerente_compras -> P0001 (no admite)',
    pg_temp.tk('pc_viejo_revisiones') like 'P0001: 0053 poscondicion: revisiones_seguimiento_rol_check no admite gerente_compras%'),
  ('poscondicion: perfiles_rol_check ausente -> P0001 (no existe)',
    pg_temp.tk('pc_sin_perfiles') like 'P0001: 0053 poscondicion: perfiles_rol_check no admite gerente_compras (definicion: no existe)%'),
  ('poscondicion: aprobaciones_direccion_rol_check con gerente_compras, o ausente -> P0001',
    pg_temp.tk('pc_aprobaciones_ampliado') like 'P0001: 0053 poscondicion: aprobaciones_direccion_rol_check debe existir y seguir sin gerente_compras%'
    and pg_temp.tk('pc_sin_aprobaciones') like 'P0001: 0053 poscondicion: aprobaciones_direccion_rol_check debe existir%(definicion: no existe)'),
  ('poscondicion: un check extra sobre el rol de OTRA tabla (lamina_gml) no cuenta: pasa',
    pg_temp.tk('pc_extra_otra_tabla') = 'pasa'),
  ('poscondicion: los cambios de prueba se revirtieron (el esquema sigue con la huella de la 0053)',
    pg_temp.huella_esquema() = pg_temp.tk('huella_2'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
