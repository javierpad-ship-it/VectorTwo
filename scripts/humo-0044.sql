-- Humo SQL de la migración 0044 (M7 07j, versión 0.22.0 · M7 k: mesa de decisión del objetivo anual por lámina, E1 SIN escritura):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura de las nueve tablas (§2.1): RLS activo y sin políticas; anon y authenticated sin ningún privilegio; service_role con
--     select, insert y update en las seis editables y SOLO select e insert en las tres de solo inserción (sin delete ni truncate en
--     ninguna); columnas, checks con su nombre, FK (restrict y set null), únicos parciales e índices, triggers (inmutables por fila y
--     por sentencia, set_updated_at solo en las editables);
--   * funciones (§2.3): las siete de E1 y los cuatro triggers con security invoker, search_path vacío, sin `--` en el cuerpo, sin SQL
--     dinámico, una sola sobrecarga, execute solo para service_role (anon y authenticated: 42501); lecturas `sql stable`, escrituras
--     `plpgsql`; `mesa_venta_motor` con work_mem 16MB y sin `stock_valorizado`; E1 no escribe en tablas de proyección y
--     `aplicar_decision_mesa` NO existe (es de la 0045, [D10]);
--   * R10: un GML en una sola lámina activa (también con service_role); únicos de título, «Otras», grupos, resto, equivalencia por grupo
--     y plan de Luis; checks uno por uno (slug, mundo, origen y división, rol y destino, signos, día 1, catálogos);
--   * R12: update, delete y truncate de `decisiones_lamina`, `mesa_valores_tienda` y `mesa_valores_prototipo` fallan para el dueño (23001)
--     y para service_role (42501); `mesa_corridas` solo admite cambiar `activo` (y perfil_id a NULL por la FK); borrar un perfil deja
--     `perfil_id` nulo sin tocar nada más;
--   * R31: `guardar_corrida_mesa` devuelve la VIGENTE con `repetida` si la huella es la suya (sin insertar), crea otra si la vigente es
--     otra aunque una anterior tuviera la misma huella, rechaza tiendas que no son tipo Tienda y valores vacíos; usa el candado de aviso;
--     los valores solo cuelgan de corridas motor;
--   * `mesa_venta_motor`: cubetas, unidades netas, solo tiendas (sin CD), solo cargas publicadas, soles y costo de Y a k', stock en k',
--     temporada por la equivalencia con más venta en Y-2 e Y-1 (o Y) y `pct_minoritaria`;
--   * `mesa_vector2`: vigente por GML, año, tienda, bloque y subbloque (filas y registros inactivos fuera), `q_sin_stock`, `puente`,
--     filtro de GML y proyección inexistente;
--   * R39 / I14: `mesa_leer_corrida` devuelve 1 500 valores en un solo jsonb (pasa el corte de 1 000 de PostgREST) y filtra por GML; en
--     una corrida prototipo, los valores por lámina;
--   * R13, R33 y versiones: `registrar_decision_lamina` con versión vista (`lamina_cambio`), reglas de aprobación (fuentes, suma de
--     `d_siguiente`, nota con manual, foto), retiro que exige aprobación vigente y COPIA tiendas, mix y eqmix; `mesa_estado_laminas`: la
--     vigente es la de mayor versión, la aprobación vigente es la última `aprobacion` sin `retiro` posterior, `ajustes_posteriores`, y
--     nunca devuelve `foto`;
--   * tamaño de una `foto` de 200 GML con `mix_por_gml` de 8 agrupaciones (≈ 135 KB, cabe en 256 KB) y una de más de 256 KB rechazada;
--   * R21 y R35: `importar_mesa_prototipo` crea láminas (Otras sin mundo, mal clasificado con destino, grupos «por definir»), plan de
--     Luis, corrida prototipo con sus valores y decisiones (eqmix traducido de nombre a id, autor leído de perfiles, proyeccion_id nulo);
--     omite con motivo; la SEGUNDA pasada con lo mismo inserta 0 filas en todas las tablas; otras cifras de Luis reemplazan la fila;
--     `usuarios_sin_perfil` y `destino_invalido` no escriben nada.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0044_mesa_decision.sql`):
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh        (crea `vector_two_local` con todas las migraciones, dos veces)
--   3. bash scripts/correr-humos.sh scripts/humo-0044.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
--
-- Carga su propio fixture (todo inventado: géneros, mundos, líneas, tiendas T1-T3, marcas y unidades sintéticas; nada de datos reales).
-- TODO va dentro de UNA transacción que termina en `rollback`: no deja nada escrito.
\set ON_ERROR_STOP off
\pset pager off
begin;

-- En Supabase `service_role` tiene BYPASSRLS; el rol de la base local no siempre (ver humo-0032).
alter role service_role bypassrls;

\o /dev/null
\i supabase/migrations/0044_mesa_decision.sql
\i supabase/migrations/0044_mesa_decision.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);
create temp table tx (k text primary key, v text);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');
create temp table tablas (t text primary key, solo_insercion boolean);
insert into tablas values
  ('laminas', false), ('lamina_gml', false), ('lamina_grupos_gmle', false), ('lamina_grupo_equivalencias', false), ('plan_luis', false),
  ('mesa_corridas', false), ('mesa_valores_tienda', true), ('mesa_valores_prototipo', true), ('decisiones_lamina', true);
create temp table funcs (f text primary key, lectura boolean);
insert into funcs values
  ('mesa_venta_motor', true), ('mesa_vector2', true), ('mesa_leer_corrida', true), ('mesa_estado_laminas', true),
  ('guardar_corrida_mesa', false), ('registrar_decision_lamina', false), ('importar_mesa_prototipo', false);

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

-- Llama a una función de la 0044 como service_role (la API corre con ese rol) y devuelve su jsonb, o { error, msg } si lanza.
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('la migracion aplicada dos veces seguidas: un solo registro 0044_mesa_decision en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0044_mesa_decision' and nota like 'M7 07j 0.22.0%') = 1),
  ('las nueve tablas existen con RLS activo y SIN politicas',
    (select count(*) from tablas t join pg_class c on c.relname = t.t and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      where c.relrowsecurity) = 9
    and (select count(*) from pg_policies where schemaname = 'public' and tablename in (select t from tablas)) = 0),
  ('anon y authenticated sin NINGUN privilegio sobre las nueve tablas',
    not exists (select 1 from tablas, privs, (values ('anon'), ('authenticated')) as x(rol)
                where has_table_privilege(x.rol, 'public.' || tablas.t, privs.p))),
  ('service_role: select, insert y update en 5 editables; mesa_corridas select e insert y update SOLO de activo (M-5); solo select e insert en las 3 de solo insercion; ninguna con delete ni truncate',
    not exists (
      select 1 from tablas t
       where (select array_agg(privs.p order by privs.p) from privs where has_table_privilege('service_role', 'public.' || t.t, privs.p))
             is distinct from (case when t.solo_insercion or t.t = 'mesa_corridas' then array['insert', 'select'] else array['insert', 'select', 'update'] end))
    and has_column_privilege('service_role', 'public.mesa_corridas', 'activo', 'update')
    and (select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'mesa_corridas'
          and has_column_privilege('service_role', 'public.mesa_corridas', c.column_name, 'update')) = 1),
  ('laminas: las 14 columnas de la ficha 2.1 a, en orden; id text pk',
    (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'laminas')
      = array['id', 'genero_id', 'mundo_id', 'titulo', 'es_otras', 'nota', 'luis_grupo', 'orden', 'origen', 'dividida_de',
              'version_composicion', 'activo', 'created_at', 'updated_at']
    and (select data_type = 'text' from information_schema.columns where table_schema = 'public' and table_name = 'laminas' and column_name = 'id')),
  ('decisiones_lamina: las 22 columnas de la ficha 2.1 g, en orden; sin activo ni updated_at (solo insercion)',
    (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'decisiones_lamina')
      = array['id', 'lamina_id', 'anio', 'version', 'tipo', 'origen', 'corrida_id', 'proyeccion_id', 'gml_ids', 'tiendas', 'mix', 'eqmix',
              'd_cierre', 'd_siguiente', 'foto', 'nota', 'perfil_id', 'usuario_nombre', 'rol', 'fecha_origen', 'huella_origen', 'created_at']),
  ('mesa_valores_tienda y mesa_valores_prototipo: columnas de la ficha 2.1 f y f2, en orden, sin activo ni updated_at',
    (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'mesa_valores_tienda')
      = array['corrida_id', 'gml_id', 'tienda_id', 'tratamiento', 'temporada', 'historia', 'real_corte', 'mismo_periodo_ant', 'ritmo',
              'ritmo_siguiente', 'cierre', 'siguiente', 'venta_soles', 'costo', 'avisos', 'created_at']
    and (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
          where table_schema = 'public' and table_name = 'mesa_valores_prototipo')
      = array['corrida_id', 'lamina_id', 'tienda_id', 'historia', 'real_corte', 'mismo_periodo_ant', 'cierre', 'siguiente', 'venta_soles',
              'margen', 'created_at']),
  ('mesa_corridas: las 18 columnas de la ficha 2.1 e, en orden',
    (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'mesa_corridas')
      = array['id', 'anio', 'k_prima', 'parametros', 'version_motor', 'origen', 'archivo_prototipo', 'bloques', 'huella_cargas',
              'huella_maestros', 'huella', 'resumen', 'perfil_id', 'usuario_nombre', 'activo', 'created_at', 'updated_at']),
  ('las 6 editables llevan activo, created_at y updated_at; las 3 de solo insercion no llevan activo ni updated_at',
    not exists (select 1 from tablas t where not t.solo_insercion and (
                  select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = t.t
                     and c.column_name in ('activo', 'created_at', 'updated_at')) <> 3)
    and not exists (select 1 from tablas t join information_schema.columns c on c.table_schema = 'public' and c.table_name = t.t
                     where t.solo_insercion and c.column_name in ('activo', 'updated_at'))),
  ('decisiones_lamina: los 24 checks con su nombre (5 de tamano por la auditoria I-2)',
    (select array_agg(conname::text order by conname::text collate "C") from pg_constraint
      where conrelid = 'public.decisiones_lamina'::regclass and contype = 'c')
      = array['decisiones_lamina_anio_check', 'decisiones_lamina_aprobacion_check', 'decisiones_lamina_d_cierre_check',
              'decisiones_lamina_d_cierre_tamano_check', 'decisiones_lamina_d_siguiente_check', 'decisiones_lamina_d_siguiente_tamano_check',
              'decisiones_lamina_eqmix_check', 'decisiones_lamina_eqmix_tamano_check', 'decisiones_lamina_foto_objeto_check',
              'decisiones_lamina_foto_tamano_check', 'decisiones_lamina_gml_ids_check', 'decisiones_lamina_huella_origen_check',
              'decisiones_lamina_huella_origen_origen_check', 'decisiones_lamina_mix_check', 'decisiones_lamina_mix_tamano_check',
              'decisiones_lamina_nota_check', 'decisiones_lamina_nota_len_check', 'decisiones_lamina_origen_check', 'decisiones_lamina_rol_check',
              'decisiones_lamina_tiendas_check', 'decisiones_lamina_tiendas_tamano_check', 'decisiones_lamina_tipo_check',
              'decisiones_lamina_usuario_nombre_len_check', 'decisiones_lamina_version_check']),
  ('I-2: topes de tamano en los jsonb de mesa_corridas (parametros y archivo 64 KB, bloques 256 KB, resumen 64 KB) y avisos de mesa_valores_tienda (32 y 4 KB)',
    (select count(*) from pg_constraint where contype = 'c' and conname in ('mesa_corridas_parametros_tamano_check', 'mesa_corridas_archivo_tamano_check',
       'mesa_corridas_bloques_tamano_check', 'mesa_corridas_resumen_tamano_check', 'mesa_valores_tienda_avisos_check')) = 5
    and (select pg_get_constraintdef(oid) like '%262144%' from pg_constraint where conname = 'mesa_corridas_bloques_tamano_check')
    and (select pg_get_constraintdef(oid) like '%262144%' from pg_constraint where conname = 'decisiones_lamina_tiendas_tamano_check')
    and (select pg_get_constraintdef(oid) like '%65536%' from pg_constraint where conname = 'decisiones_lamina_mix_tamano_check')),
  ('laminas: los 9 checks con su nombre (slug, mundo, division, origen, largos)',
    (select array_agg(conname::text order by conname::text collate "C") from pg_constraint
      where conrelid = 'public.laminas'::regclass and contype = 'c')
      = array['laminas_division_check', 'laminas_id_check', 'laminas_luis_grupo_len_check', 'laminas_mundo_check', 'laminas_nota_len_check',
              'laminas_origen_check', 'laminas_titulo_len_check', 'laminas_version_composicion_check']
    or (select count(*) from pg_constraint where conrelid = 'public.laminas'::regclass and contype = 'c') = 8),
  ('FK de las nueve tablas: 21, todas restrict salvo las tres perfil_id (set null)',
    (select count(*) from pg_constraint where contype = 'f' and conrelid in (select ('public.' || t)::regclass from tablas)) = 21
    and not exists (select 1 from pg_constraint where contype = 'f' and conrelid in (select ('public.' || t)::regclass from tablas)
                     and confdeltype <> case when conname like '%perfil_id_fkey' then 'n' else 'r' end)
    and (select count(*) from pg_constraint where contype = 'f' and conrelid in (select ('public.' || t)::regclass from tablas)
          and confdeltype = 'n') = 3),
  ('unicos parciales: GML activo, titulo activo, Otras activa, grupo activo, resto activo, equivalencia activa, Luis activo, corrida prototipo, version y huella_origen',
    (select count(*) from pg_indexes where schemaname = 'public' and indexname in (
       'lamina_gml_gml_activo_uniq', 'laminas_titulo_activa_uniq', 'laminas_otras_activa_uniq', 'lamina_grupos_gmle_grupo_activo_uniq',
       'lamina_grupos_gmle_resto_activo_uniq', 'lamina_grupo_equivalencias_eq_activa_uniq', 'plan_luis_grupo_anio_activo_uniq',
       'mesa_corridas_prototipo_huella_uniq', 'decisiones_lamina_version_uniq', 'decisiones_lamina_huella_origen_uniq')
       and indexdef like 'CREATE UNIQUE INDEX%') = 10
    and (select indexdef like '%WHERE activo%' from pg_indexes where indexname = 'lamina_gml_gml_activo_uniq')
    and (select indexdef like '%COALESCE(mundo_id%upper(titulo)%WHERE activo%' from pg_indexes where indexname = 'laminas_titulo_activa_uniq')
    and (select indexdef like '%(lamina_id, anio, version DESC)%' from pg_indexes where indexname = 'decisiones_lamina_version_uniq')
    and (select indexdef like '%WHERE (huella_origen IS NOT NULL)%' from pg_indexes where indexname = 'decisiones_lamina_huella_origen_uniq')),
  ('indices de la ficha: corridas (huella) y vigente (anio, k_prima, created_at desc) parcial; decisiones por corrida, proyeccion y perfil',
    (select indexdef like '%(huella)%' and indexdef not like '%UNIQUE%' from pg_indexes where indexname = 'mesa_corridas_huella_idx')
    and (select indexdef like '%(anio, k_prima, created_at DESC) WHERE activo%' from pg_indexes where indexname = 'mesa_corridas_vigente_idx')
    and (select count(*) from pg_indexes where indexname in ('decisiones_lamina_corrida_id_idx', 'decisiones_lamina_proyeccion_id_idx',
           'decisiones_lamina_perfil_id_idx', 'laminas_genero_activa_idx', 'laminas_dividida_de_idx')) = 5),
  ('toda FK de las nueve tablas tiene un indice que empieza por su columna (advisor de performance)',
    not exists (
      select 1 from pg_constraint k
       where k.contype = 'f' and k.conrelid in (select ('public.' || t)::regclass from tablas)
         and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indkey[0] = k.conkey[1] and i.indpred is null))),
  ('triggers: inmutable (fila) y sin_vaciado (sentencia) en las 3 de solo insercion y en mesa_corridas; set_updated_at solo en las 6 editables',
    (select array_agg(c.relname || ':' || g.tgname order by c.relname collate "C", g.tgname collate "C")
       from pg_trigger g join pg_class c on c.oid = g.tgrelid
      where not g.tgisinternal and c.relname in (select t from tablas))
    = array['decisiones_lamina:decisiones_lamina_inmutable', 'decisiones_lamina:decisiones_lamina_sin_vaciado',
            'lamina_gml:set_updated_at', 'lamina_grupo_equivalencias:set_updated_at', 'lamina_grupos_gmle:set_updated_at',
            'laminas:set_updated_at', 'mesa_corridas:mesa_corridas_inmutable', 'mesa_corridas:mesa_corridas_sin_vaciado',
            'mesa_corridas:set_updated_at', 'mesa_valores_prototipo:mesa_valores_prototipo_inmutable',
            'mesa_valores_prototipo:mesa_valores_prototipo_sin_vaciado', 'mesa_valores_tienda:mesa_valores_tienda_inmutable',
            'mesa_valores_tienda:mesa_valores_tienda_sin_vaciado', 'plan_luis:set_updated_at']
    and not exists (select 1 from pg_trigger g join pg_class c on c.oid = g.tgrelid
                     where c.relname in (select t from tablas) and g.tgname like '%sin_vaciado' and g.tgtype & 32 <> 32)),
  ('las 7 funciones y los 4 triggers: security invoker, search_path vacio, una sola sobrecarga, sin -- en el cuerpo, sin SQL dinamico',
    (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public'
        and p.proname in (select f from funcs union all select unnest(array['tg_mesa_corridas_inmutable', 'tg_mesa_valores_tienda_inmutable',
                                                                            'tg_mesa_valores_prototipo_inmutable', 'tg_decisiones_lamina_inmutable']))
        and not p.prosecdef
        and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
        and p.prosrc not like '%--%'
        and p.prosrc !~* '\mexecute\M' and p.prosrc !~* '\mformat\s*\(') = 11
    and (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
          where s.nspname = 'public' and p.proname in (select f from funcs)) = 7),
  ('firmas: las 7 reciben (p jsonb) y devuelven jsonb; lecturas sql stable, escrituras plpgsql volatile; work_mem 16MB en mesa_venta_motor',
    not exists (select 1 from funcs f join pg_proc p on p.proname = f.f and p.pronamespace = 'public'::regnamespace
                 where pg_get_function_identity_arguments(p.oid) <> 'p jsonb' or p.prorettype <> 'jsonb'::regtype
                    or (f.lectura and (p.provolatile <> 's' or p.prolang <> (select oid from pg_language where lanname = 'sql')))
                    or (not f.lectura and (p.provolatile <> 'v' or p.prolang <> (select oid from pg_language where lanname = 'plpgsql'))))
    and (select 'work_mem=16MB' = any (proconfig) from pg_proc where proname = 'mesa_venta_motor')),
  ('execute: solo service_role (ni public, ni anon, ni authenticated) en las 7 funciones y los 4 triggers',
    not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x
                 where p.pronamespace = 'public'::regnamespace
                   and p.proname in (select f from funcs union all select unnest(array['tg_mesa_corridas_inmutable', 'tg_mesa_valores_tienda_inmutable',
                                                                                       'tg_mesa_valores_prototipo_inmutable', 'tg_decisiones_lamina_inmutable']))
                   and (x.grantee = 0 or x.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated'))))
    and not exists (select 1 from funcs f where not has_function_privilege('service_role', 'public.' || f.f || '(jsonb)', 'execute')
                       or has_function_privilege('anon', 'public.' || f.f || '(jsonb)', 'execute')
                       or has_function_privilege('authenticated', 'public.' || f.f || '(jsonb)', 'execute'))),
  ('mesa_venta_motor lee venta_stock_vigente con tipo = Tienda y NUNCA stock_valorizado',
    (select prosrc like '%public.venta_stock_vigente%' and prosrc like '%t.tipo = ''Tienda''%' and prosrc !~* 'valorizado'
       from pg_proc where proname = 'mesa_venta_motor')),
  ('las escrituras de E1 toman candados de aviso: corrida por anio, decision por lamina (tambien el importador), importador por anio',
    (select prosrc like '%pg_advisory_xact_lock(hashtext(''mesa_corrida''), v_anio)%' from pg_proc where proname = 'guardar_corrida_mesa')
    and (select prosrc like '%pg_advisory_xact_lock(hashtext(''mesa_decision:'' || v_lid), v_anio)%' from pg_proc where proname = 'registrar_decision_lamina')
    and (select prosrc like '%pg_advisory_xact_lock(hashtext(''mesa_decision:'' || v_lid), v_anio)%'
                and prosrc like '%pg_advisory_xact_lock(hashtext(''mesa_importar''), v_anio)%' from pg_proc where proname = 'importar_mesa_prototipo')),
  ('[D10] E1 sin escritura en la proyeccion: ninguna funcion de la 0044 nombra tablas de proyeccion para escribir; aplicar_decision_mesa no existe; proyeccion_lote_filas sin decision_lamina_id',
    not exists (select 1 from pg_proc p where p.proname in (select f from funcs)
                 and p.prosrc ~* '(insert\s+into|update|delete\s+from)\s+public\.proyeccion')
    -- Desde la 0046 (E2) la escritura existe a propósito: estas dos condiciones solo valen en una base sin la 0046.
    and (exists (select 1 from public.migraciones_aplicadas where nombre = '0046_mesa_escritura')
         or (to_regprocedure('public.aplicar_decision_mesa(jsonb)') is null
             and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'proyeccion_lote_filas'
                              and column_name in ('decision_lamina_id', 'objetivo')))));

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (cifras inventadas). Año en curso Y = 2026, k' = noviembre de 2026.
-- ---------------------------------------------------------------------------------------------------------------------
-- Árbol: G1 x {M1, M2} y G2 x {M1, M2}. Nodos: N1 = G1 M1 L1, N2 = G1 M1 L2, N3 = G1 M2 L3, N4 = G1 M1 L4, N5 = G2 M1 L1, N6 = G1 M2 L5,
-- N7 = G2 M2 L2, N8 = G2 M1 L3, N9 = G2 M2 L4. Equivalencias: E11 (N1, AE todo el año), E12 (N1, AE invierno), E21 (N2, invierno),
-- E31 (N3, SIN agrupación), E41 (N4), E51 (N5). Tiendas T1, T2 (antiguas), T3 (nueva) y un CD. Agrupaciones de marca AMA y AMB.
insert into generos (codigo, nombre) values ('H44G1', 'GENERO UNO H44'), ('H44G2', 'GENERO DOS H44');
insert into mundos (codigo, nombre) values ('H44M1', 'MUNDO UNO H44'), ('H44M2', 'MUNDO DOS H44');
insert into lineas (codigo, nombre, temporada)
select 'H44L' || n, 'LINEA ' || n || ' H44', 'Todo el año' from generate_series(1, 5) n;
insert into genero_mundo_linea (genero_id, mundo_id, linea_id)
select g.id, mu.id, l.id
from (values ('N1', 'G1', 'M1', 1), ('N2', 'G1', 'M1', 2), ('N3', 'G1', 'M2', 3), ('N4', 'G1', 'M1', 4), ('N5', 'G2', 'M1', 1),
             ('N6', 'G1', 'M2', 5), ('N7', 'G2', 'M2', 2), ('N8', 'G2', 'M1', 3), ('N9', 'G2', 'M2', 4)) as v(cod, g, m, l)
join generos g on g.codigo = 'H44' || v.g
join mundos mu on mu.codigo = 'H44' || v.m
join lineas l on l.codigo = 'H44L' || v.l;

create temp table cod (c text primary key, id uuid unique);
insert into cod
select v.cod, n.id
from (values ('N1', 'G1', 'M1', 1), ('N2', 'G1', 'M1', 2), ('N3', 'G1', 'M2', 3), ('N4', 'G1', 'M1', 4), ('N5', 'G2', 'M1', 1),
             ('N6', 'G1', 'M2', 5), ('N7', 'G2', 'M2', 2), ('N8', 'G2', 'M1', 3), ('N9', 'G2', 'M2', 4)) as v(cod, g, m, l)
join genero_mundo_linea n on n.genero_id = (select id from generos where codigo = 'H44' || v.g)
                          and n.mundo_id = (select id from mundos where codigo = 'H44' || v.m)
                          and n.linea_id = (select id from lineas where codigo = 'H44L' || v.l);
insert into cod select replace(codigo, 'H44', ''), id from generos where codigo like 'H44G%';
insert into cod select replace(codigo, 'H44', ''), id from mundos where codigo like 'H44M%';
create or replace function pg_temp.c(x text) returns uuid language sql as $f$ select id from cod where c = x $f$;
create or replace function pg_temp.n(i uuid) returns text language sql as $f$ select c from cod where id = i $f$;

insert into agrupaciones_estacionalidad (codigo, nombre, temporada) values
  ('H44AET', 'AE TODO H44', 'todo_el_ano'), ('H44AEI', 'AE INVIERNO H44', 'invierno');
insert into equivalencias (genero_mundo_linea_id, codigo, nombre, agrupacion_estacionalidad_id)
select pg_temp.c(v.n), 'H44' || v.e, 'EQUIV ' || v.e || ' H44', (select id from agrupaciones_estacionalidad where codigo = v.ae)
from (values ('N1', 'E11', 'H44AET'), ('N1', 'E12', 'H44AEI'), ('N2', 'E21', 'H44AEI'), ('N3', 'E31', null), ('N4', 'E41', 'H44AET'),
             ('N5', 'E51', 'H44AET')) as v(n, e, ae);
insert into cod select replace(codigo, 'H44', ''), id from equivalencias where codigo like 'H44E%';

insert into agrupaciones_marca (codigo, nombre) values ('H44AMA', 'AM-A H44'), ('H44AMB', 'AM-B H44');
insert into cod select replace(codigo, 'H44', ''), id from agrupaciones_marca where codigo like 'H44AM%';
insert into marcas (codigo, nombre, agrupacion_marca_id) values ('H44MX', 'MARCA X H44', pg_temp.c('AMA'));
insert into agrupaciones_talla (codigo, nombre) values ('H44TA', 'TALLA A H44');

insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values
  (pg_temp.id(44801), 'H44T1', 'TIENDA 1 H44', 'Tienda', date '2015-01-01'),
  (pg_temp.id(44802), 'H44T2', 'TIENDA 2 H44', 'Tienda', date '2015-01-01'),
  (pg_temp.id(44803), 'H44T3', 'TIENDA 3 H44', 'Tienda', date '2025-11-20'),
  (pg_temp.id(44809), 'H44CD', 'CD H44', 'Centro de Distribución', null);
insert into cod select replace(codigo, 'H44', ''), id from tiendas where codigo like 'H44%';

insert into auth.users (id, email) values
  (pg_temp.id(44901), 'admin-h44@ejemplo.test'), (pg_temp.id(44902), 'planner-h44@ejemplo.test'),
  (pg_temp.id(44903), 'comprador-h44@ejemplo.test'), (pg_temp.id(44904), 'borrable-h44@ejemplo.test');
insert into perfiles (id, email, nombre, rol) values
  (pg_temp.id(44901), 'admin-h44@ejemplo.test', 'Admin H44', 'admin'),
  (pg_temp.id(44902), 'planner-h44@ejemplo.test', 'Planner H44', 'planner'),
  (pg_temp.id(44903), 'comprador-h44@ejemplo.test', 'Comprador H44', 'comprador'),
  (pg_temp.id(44904), 'borrable-h44@ejemplo.test', 'Borrable H44', 'planner');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Láminas, vínculos, grupos y plan de Luis (checks y únicos; R10)
-- ---------------------------------------------------------------------------------------------------------------------
insert into laminas (id, genero_id, mundo_id, titulo, origen) values
  ('h44-a', pg_temp.c('G1'), pg_temp.c('M1'), 'Polos H44', 'mesa'),
  ('h44-b', pg_temp.c('G1'), pg_temp.c('M1'), 'Casacas H44', 'mesa');
insert into laminas (id, genero_id, mundo_id, titulo, es_otras, origen) values
  ('h44-otras', pg_temp.c('G1'), null, 'Otras lineas menores H44', true, 'mesa');
insert into lamina_gml (lamina_id, gml_id) values ('h44-a', pg_temp.c('N1')), ('h44-b', pg_temp.c('N2')), ('h44-otras', pg_temp.c('N3'));

insert into tx values
  ('slug_mayus', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('H44-mal', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X1', 'mesa')$q$)),
  ('slug_guion_final', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X2', 'mesa')$q$)),
  ('slug_doble_guion', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44--x', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X3', 'mesa')$q$)),
  ('slug_81', pg_temp.estado(format($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values (%L, (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X4', 'mesa')$q$, repeat('a', 81)))),
  ('slug_80', pg_temp.estado(format($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values (%L, (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X5', 'mesa')$q$, repeat('a', 80)))),
  ('sin_mundo_no_otras', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-sinmundo', (select id from public.generos where codigo = 'H44G1'), null, 'X6', 'mesa')$q$)),
  ('titulo_repetido_mayus', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-a2', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'POLOS h44', 'mesa')$q$)),
  ('titulo_repetido_sr', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-a3', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'polos H44', 'mesa')$q$, 'service_role')),
  ('titulo_otro_mundo', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-a4', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M2'), 'Polos H44', 'mesa')$q$)),
  ('titulo_repetido_inactiva', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen, activo) values ('h44-a5', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'Polos H44', 'mesa', false)$q$)),
  ('dos_otras', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, es_otras, origen) values ('h44-otras2', (select id from public.generos where codigo = 'H44G1'), null, 'Otras dos H44', true, 'mesa')$q$)),
  ('otras_otro_genero', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, es_otras, origen) values ('h44-otras-g2', (select id from public.generos where codigo = 'H44G2'), null, 'Otras G2 H44', true, 'mesa')$q$)),
  ('origen_malo', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-o1', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X7', 'excel')$q$)),
  ('division_sin_padre', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-d1', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X8', 'division')$q$)),
  ('division_con_padre', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen, dividida_de) values ('h44-d2', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X9', 'division', 'h44-b')$q$)),
  ('padre_sin_division', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen, dividida_de) values ('h44-d3', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X10', 'mesa', 'h44-b')$q$)),
  ('division_de_si_misma', pg_temp.estado($q$insert into public.laminas (id, genero_id, mundo_id, titulo, origen, dividida_de) values ('h44-d4', (select id from public.generos where codigo = 'H44G1'), (select id from public.mundos where codigo = 'H44M1'), 'X11', 'division', 'h44-d4')$q$)),
  ('borrar_lamina_sr', pg_temp.estado($q$delete from public.laminas where id = 'h44-a4'$q$, 'service_role')),
  ('editar_nota_sr', pg_temp.estado($q$update public.laminas set nota = 'nota H44' where id = 'h44-a4'$q$, 'service_role'));

insert into r (caso, ok) values
  ('laminas_id_check: slug con mayusculas, guion final o doble guion y de 81 caracteres -> 23514; de 80 entra',
    pg_temp.tk('slug_mayus') = '23514' and pg_temp.tk('slug_guion_final') = '23514' and pg_temp.tk('slug_doble_guion') = '23514'
    and pg_temp.tk('slug_81') = '23514' and pg_temp.tk('slug_80') = 'ok'),
  ('laminas_mundo_check: mundo nulo solo en Otras (23514)', pg_temp.tk('sin_mundo_no_otras') = '23514'),
  ('titulo unico entre activas por genero, mundo y mayusculas (23505, tambien con service_role); otro mundo o inactiva: entra',
    pg_temp.tk('titulo_repetido_mayus') = '23505' and pg_temp.tk('titulo_repetido_sr') = '23505'
    and pg_temp.tk('titulo_otro_mundo') = 'ok' and pg_temp.tk('titulo_repetido_inactiva') = 'ok'),
  ('una sola Otras activa por genero (23505); otra en otro genero entra', pg_temp.tk('dos_otras') = '23505' and pg_temp.tk('otras_otro_genero') = 'ok'),
  ('origen fuera del catalogo (23514); division exige dividida_de y al reves, nunca la propia (23514)',
    pg_temp.tk('origen_malo') = '23514' and pg_temp.tk('division_sin_padre') = '23514' and pg_temp.tk('division_con_padre') = 'ok'
    and pg_temp.tk('padre_sin_division') = '23514' and pg_temp.tk('division_de_si_misma') = '23514'),
  ('service_role no borra laminas (42501) y si las edita', pg_temp.tk('borrar_lamina_sr') = '42501' and pg_temp.tk('editar_nota_sr') = 'ok');

insert into tx values
  ('gml_en_dos_activas', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id) values ('h44-b', %L)$q$, pg_temp.c('N1')))),
  ('gml_en_dos_activas_sr', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id) values ('h44-otras', %L)$q$, pg_temp.c('N1')), 'service_role')),
  ('gml_n4_b', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id) values ('h44-b', %L)$q$, pg_temp.c('N4')))),
  ('gml_n4_a_choca', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id) values ('h44-a', %L)$q$, pg_temp.c('N4')))),
  ('gml_n4_b_inactivo', pg_temp.estado(format($q$update public.lamina_gml set activo = false where lamina_id = 'h44-b' and gml_id = %L$q$, pg_temp.c('N4')), 'service_role')),
  ('gml_n4_a_tras_desactivar', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id) values ('h44-a', %L)$q$, pg_temp.c('N4')))),
  ('mal_sin_destino', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id, rol) values ('h44-otras', %L, 'mal_clasificado')$q$, pg_temp.c('N6')))),
  ('propio_con_destino', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id, rol, destino_gml_id) values ('h44-otras', %L, 'propio', %L)$q$, pg_temp.c('N6'), pg_temp.c('N3')))),
  ('mal_destino_propio', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id, rol, destino_gml_id) values ('h44-otras', %L, 'mal_clasificado', %L)$q$, pg_temp.c('N6'), pg_temp.c('N6')))),
  ('rol_malo', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id, rol) values ('h44-otras', %L, 'ajeno')$q$, pg_temp.c('N6')))),
  ('mal_con_destino', pg_temp.estado(format($q$insert into public.lamina_gml (lamina_id, gml_id, rol, destino_gml_id) values ('h44-otras', %L, 'mal_clasificado', %L)$q$, pg_temp.c('N6'), pg_temp.c('N3'))));

insert into r (caso, ok) values
  ('R10: un GML en a lo sumo una lamina ACTIVA (23505, tambien con service_role)',
    pg_temp.tk('gml_en_dos_activas') = '23505' and pg_temp.tk('gml_en_dos_activas_sr') = '23505'
    and pg_temp.tk('gml_n4_b') = 'ok' and pg_temp.tk('gml_n4_a_choca') = '23505'),
  ('R10: desactivado el vinculo, el GML puede ir a otra lamina activa',
    pg_temp.tk('gml_n4_b_inactivo') = 'ok' and pg_temp.tk('gml_n4_a_tras_desactivar') = 'ok'
    and (select count(*) from lamina_gml where gml_id = pg_temp.c('N4')) = 2
    and (select count(*) from lamina_gml where gml_id = pg_temp.c('N4') and activo) = 1),
  ('lamina_gml_destino_check: mal clasificado exige destino; propio no lleva; destino distinto del propio GML; rol del catalogo',
    pg_temp.tk('mal_sin_destino') = '23514' and pg_temp.tk('propio_con_destino') = '23514' and pg_temp.tk('mal_destino_propio') = '23514'
    and pg_temp.tk('rol_malo') = '23514' and pg_temp.tk('mal_con_destino') = 'ok');

insert into lamina_grupos_gmle (id, lamina_id, grupo) values (pg_temp.id(44601), 'h44-a', 'Basicos');
insert into lamina_grupos_gmle (id, lamina_id, grupo, es_resto) values (pg_temp.id(44602), 'h44-a', 'Resto de GMLE', true);
insert into lamina_grupos_gmle (id, lamina_id, grupo) values (pg_temp.id(44603), 'h44-b', 'Basicos');
insert into lamina_grupo_equivalencias (grupo_id, equivalencia_id) values (pg_temp.id(44601), pg_temp.c('E11'));
insert into tx values
  ('grupo_repetido', pg_temp.estado($q$insert into public.lamina_grupos_gmle (lamina_id, grupo) values ('h44-a', 'BASICOS')$q$)),
  ('grupo_repetido_inactivo', pg_temp.estado($q$insert into public.lamina_grupos_gmle (lamina_id, grupo, activo) values ('h44-a', 'basicos', false)$q$)),
  ('dos_restos', pg_temp.estado($q$insert into public.lamina_grupos_gmle (lamina_id, grupo, es_resto) values ('h44-a', 'Otro resto', true)$q$)),
  ('grupo_61', pg_temp.estado(format($q$insert into public.lamina_grupos_gmle (lamina_id, grupo) values ('h44-a', %L)$q$, repeat('g', 61)))),
  ('eq_en_dos_grupos', pg_temp.estado(format($q$insert into public.lamina_grupo_equivalencias (grupo_id, equivalencia_id) values (%L, %L)$q$, pg_temp.id(44603), pg_temp.c('E11')), 'service_role')),
  ('eq_desactivada', pg_temp.estado(format($q$update public.lamina_grupo_equivalencias set activo = false where equivalencia_id = %L$q$, pg_temp.c('E11')), 'service_role')),
  ('eq_tras_desactivar', pg_temp.estado(format($q$insert into public.lamina_grupo_equivalencias (grupo_id, equivalencia_id) values (%L, %L)$q$, pg_temp.id(44603), pg_temp.c('E11'))));

insert into r (caso, ok) values
  ('grupos de GMLE: nombre unico entre activos por lamina sin importar mayusculas (23505); inactivo entra; un solo resto activo; <= 60',
    pg_temp.tk('grupo_repetido') = '23505' and pg_temp.tk('grupo_repetido_inactivo') = 'ok' and pg_temp.tk('dos_restos') = '23505'
    and pg_temp.tk('grupo_61') = '23514'),
  ('lamina_grupo_equivalencias: una equivalencia en un solo grupo activo (23505 con service_role); desactivada, entra en otro',
    pg_temp.tk('eq_en_dos_grupos') = '23505' and pg_temp.tk('eq_desactivada') = 'ok' and pg_temp.tk('eq_tras_desactivar') = 'ok');

insert into plan_luis (luis_grupo, anio, cierre, siguiente, archivo, origen) values ('h44-a', 2026, 100, 120, 'datos.json', 'prototipo');
insert into tx values
  ('luis_repetido', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen) values ('h44-a', 2026, 'otro.json', 'prototipo')$q$, 'service_role')),
  ('luis_otro_anio', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen) values ('h44-a', 2027, 'otro.json', 'csv')$q$)),
  ('luis_incluye_malo', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen, incluye_aperturas) values ('h44-z1', 2026, 'x', 'prototipo', 'quizas')$q$)),
  ('luis_negativo', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen, cierre) values ('h44-z2', 2026, 'x', 'prototipo', -1)$q$)),
  ('luis_ytd_dia', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen, ytd_hasta) values ('h44-z3', 2026, 'x', 'prototipo', date '2026-10-15')$q$)),
  ('luis_origen_malo', pg_temp.estado($q$insert into public.plan_luis (luis_grupo, anio, archivo, origen) values ('h44-z4', 2026, 'x', 'excel')$q$));
insert into r (caso, ok) values
  ('plan_luis: unico entre activos por (luis_grupo, anio) (23505 con service_role); otro anio entra; checks de catalogo, signo, dia 1 y origen',
    pg_temp.tk('luis_repetido') = '23505' and pg_temp.tk('luis_otro_anio') = 'ok' and pg_temp.tk('luis_incluye_malo') = '23514'
    and pg_temp.tk('luis_negativo') = '23514' and pg_temp.tk('luis_ytd_dia') = '23514' and pg_temp.tk('luis_origen_malo') = '23514'
    and (select incluye_aperturas = 'desconocido' from plan_luis where luis_grupo = 'h44-a' and anio = 2026));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Corridas: guardar_corrida_mesa (R31), inmutabilidad (R12) y mesa_leer_corrida (R39)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.valor(g text, t text, cierre integer) returns jsonb language sql as $f$
  select jsonb_build_object('gml_id', pg_temp.c(g), 'tienda_id', pg_temp.c(t), 'tratamiento', case when t = 'T3' then 'nueva' else 'antigua' end,
           'temporada', 'todo_el_ano', 'historia', jsonb_build_array(100, null, 110, 70), 'real_corte', 70, 'mismo_periodo_ant', 60,
           'ritmo', 1.1, 'ritmo_siguiente', 1.05, 'cierre', cierre, 'siguiente', 120, 'venta_soles', 700.5, 'costo', 350.25,
           'avisos', jsonb_build_array('ritmo_acotado')) $f$;
create or replace function pg_temp.pc(huella text, valores jsonb, kp text default '2026-11-01', vm integer default 1) returns jsonb language sql as $f$
  select jsonb_build_object('anio', 2026, 'k_prima', kp, 'parametros', jsonb_build_object('K', 500, 'k', 150), 'version_motor', vm,
           'bloques', jsonb_build_object('2026', jsonb_build_object('mismas', jsonb_build_array())), 'huella_cargas', 'hc-' || huella,
           'huella_maestros', 'hm-' || huella, 'huella', huella, 'resumen', jsonb_build_object('duracion_ms', 10),
           'perfil_id', pg_temp.id(44904), 'usuario_nombre', 'NOMBRE FALSO', 'valores', valores) $f$;

insert into res values
  ('c1', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h1', jsonb_build_array(pg_temp.valor('N1', 'T1', 90), pg_temp.valor('N1', 'T2', 80), pg_temp.valor('N2', 'T1', 10)))));
insert into res values
  ('c1b', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h1', jsonb_build_array(pg_temp.valor('N1', 'T1', 999)))));
insert into res values
  ('c2', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h2', jsonb_build_array(pg_temp.valor('N1', 'T1', 91)))));
insert into res values
  ('c3', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h1', jsonb_build_array(pg_temp.valor('N1', 'T1', 92)))));
insert into res values
  ('c_cd', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h9', jsonb_build_array(pg_temp.valor('N1', 'T1', 1), pg_temp.valor('N1', 'CD', 1))))),
  ('c_vacia', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h8', '[]'::jsonb))),
  ('c_sin_huella', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h7', jsonb_build_array(pg_temp.valor('N1', 'T1', 1))) - 'huella')),
  ('c_repetido', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h6', jsonb_build_array(pg_temp.valor('N1', 'T1', 1), pg_temp.valor('N1', 'T1', 2))))),
  ('c_motor0', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h5', jsonb_build_array(pg_temp.valor('N1', 'T1', 1)), '2026-11-01', 0))),
  ('c_comprador', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h4', jsonb_build_array(pg_temp.valor('N1', 'T1', 1))) || jsonb_build_object('perfil_id', pg_temp.id(44903)))),
  ('c_sin_perfil', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h3', jsonb_build_array(pg_temp.valor('N1', 'T1', 1))) - 'perfil_id')),
  ('c_perfil_inexistente', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h2x', jsonb_build_array(pg_temp.valor('N1', 'T1', 1))) || jsonb_build_object('perfil_id', pg_temp.id(44999)))),
  ('c_parametros_grandes', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h1x', jsonb_build_array(pg_temp.valor('N1', 'T1', 1)))
     || jsonb_build_object('parametros', jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 2100) i))))),
  ('c_avisos', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h0x', jsonb_build_array(pg_temp.valor('N1', 'T1', 1)
     || jsonb_build_object('avisos', (select jsonb_agg('aviso_' || i) from generate_series(1, 33) i))))));
insert into res values
  ('c_oct', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h1', jsonb_build_array(pg_temp.valor('N1', 'T1', 93)), '2026-10-01')));

create or replace function pg_temp.cid(k text) returns uuid language sql as $f$ select (pg_temp.rk(k) #>> '{corrida,id}')::uuid $f$;

insert into r (caso, ok) values
  ('R31 guardar_corrida_mesa: la primera corrida se crea (repetida false, 3 valores, origen motor); I-3: el usuario_nombre del cuerpo se ignora y sale de perfiles',
    (select v ->> 'repetida' = 'false' and (v ->> 'valores')::integer = 3 and v #>> '{corrida,origen}' = 'motor'
            and v #>> '{corrida,usuario_nombre}' = 'Borrable H44' and (v #>> '{corrida,perfil_id}')::uuid = pg_temp.id(44904) from res where k = 'c1')
    and (select count(*) from mesa_valores_tienda where corrida_id = pg_temp.cid('c1')) = 3),
  ('R31: misma huella que la VIGENTE -> devuelve la vigente con repetida true y no inserta nada (ni corrida ni valores)',
    (select v ->> 'repetida' = 'true' and (v ->> 'valores')::integer = 0 from res where k = 'c1b')
    and pg_temp.cid('c1b') = pg_temp.cid('c1')
    and (select count(*) from mesa_valores_tienda where corrida_id = pg_temp.cid('c1')) = 3
    and (select count(*) from mesa_valores_tienda v where v.corrida_id = pg_temp.cid('c1') and v.cierre = 999) = 0),
  ('R31: otra huella crea otra corrida; volver a la huella h1 con la h2 vigente crea OTRA corrida (la anterior con h1 no es la vigente)',
    (select v ->> 'repetida' = 'false' from res where k = 'c2') and pg_temp.cid('c2') <> pg_temp.cid('c1')
    and (select v ->> 'repetida' = 'false' from res where k = 'c3') and pg_temp.cid('c3') not in (pg_temp.cid('c1'), pg_temp.cid('c2'))
    and (select count(*) from mesa_corridas where huella = 'h1' and k_prima = date '2026-11-01') = 2),
  ('la vigente (mas reciente activa motor del anio y k_prima) es la ultima creada aunque todo pase en una transaccion',
    (select id from mesa_corridas where activo and origen = 'motor' and anio = 2026 and k_prima = date '2026-11-01'
      order by created_at desc, id desc limit 1) = pg_temp.cid('c3')),
  ('la vigente es por k_prima: con otro mes publicado la misma huella crea su propia corrida',
    (select v ->> 'repetida' = 'false' from res where k = 'c_oct')),
  ('guardar_corrida_mesa rechaza sin insertar: tienda que no es tipo Tienda (tienda_no_valida), valores vacios (sin_valores), sin huella (payload_invalido)',
    (select v ->> 'codigo' = 'tienda_no_valida' from res where k = 'c_cd') and (select v ->> 'codigo' = 'sin_valores' from res where k = 'c_vacia')
    and (select v ->> 'codigo' = 'payload_invalido' from res where k = 'c_sin_huella')
    and not exists (select 1 from mesa_corridas where huella in ('h9', 'h8', 'h7'))),
  ('un par GML x tienda repetido (PK, 23505) o version_motor 0 en una motor (23514) revierten todo: ninguna corrida a medias',
    (select v ->> 'error' = '23505' from res where k = 'c_repetido') and (select v ->> 'error' = '23514' from res where k = 'c_motor0')
    and not exists (select 1 from mesa_corridas where huella in ('h6', 'h5'))),
  ('I-3 guardar_corrida_mesa: perfil comprador, sin perfil o inexistente -> perfil_no_valido sin insertar',
    (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'c_comprador') and (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'c_sin_perfil')
    and (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'c_perfil_inexistente')
    and not exists (select 1 from mesa_corridas where huella in ('h4', 'h3', 'h2x'))),
  ('I-2: parametros de mas de 64 KB o 33 avisos en un valor -> 23514 y nada a medias',
    (select v ->> 'error' = '23514' from res where k = 'c_parametros_grandes') and (select v ->> 'error' = '23514' from res where k = 'c_avisos')
    and not exists (select 1 from mesa_corridas where huella in ('h1x', 'h0x'))),
  ('mesa_valores_tienda solo cuelga de corridas motor',
    not exists (select 1 from mesa_valores_tienda v join mesa_corridas c on c.id = v.corrida_id where c.origen <> 'motor'));

insert into tx values
  ('corr_activo', pg_temp.estado(format($q$update public.mesa_corridas set activo = false where id = %L$q$, pg_temp.cid('c_oct')), 'service_role')),
  ('corr_huella', pg_temp.estado(format($q$update public.mesa_corridas set huella = 'otra' where id = %L$q$, pg_temp.cid('c1')))),
  ('corr_huella_sr', pg_temp.estado(format($q$update public.mesa_corridas set parametros = '{}'::jsonb where id = %L$q$, pg_temp.cid('c1')), 'service_role')),
  ('corr_perfil_null_sr', pg_temp.estado(format($q$update public.mesa_corridas set perfil_id = null where id = %L$q$, pg_temp.cid('c1')), 'service_role')),
  ('corr_bloques_grande', pg_temp.estado(format($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 1, 'motor', %L::jsonb, 'a', 'b', 'c', '{}')$q$, jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 8300) i))))),
  ('corr_bloques_cabe', pg_temp.estado(format($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 1, 'motor', %L::jsonb, 'a', 'b', 'c-cabe', '{}')$q$, jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 4000) i))))),
  ('corr_archivo_grande', pg_temp.estado(format($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, archivo_prototipo, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 0, 'prototipo', %L::jsonb, '{}', 'a', 'b', 'c', '{}')$q$, jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 2100) i))))),
  ('corr_perfil_otro', pg_temp.estado(format($q$update public.mesa_corridas set perfil_id = %L where id = %L$q$, pg_temp.id(44901), pg_temp.cid('c1')))),
  ('corr_delete', pg_temp.estado(format($q$delete from public.mesa_corridas where id = %L$q$, pg_temp.cid('c_oct')))),
  ('corr_delete_sr', pg_temp.estado(format($q$delete from public.mesa_corridas where id = %L$q$, pg_temp.cid('c_oct')), 'service_role')),
  ('corr_truncate', pg_temp.estado($q$truncate public.mesa_corridas cascade$q$)),
  ('corr_truncate_sr', pg_temp.estado($q$truncate public.mesa_corridas cascade$q$, 'service_role')),
  ('corr_k_dia', pg_temp.estado($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-15', '{}', 1, 'motor', '{}', 'a', 'b', 'c', '{}')$q$)),
  ('corr_k_anio', pg_temp.estado($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2025-11-01', '{}', 1, 'motor', '{}', 'a', 'b', 'c', '{}')$q$)),
  ('corr_motor_con_archivo', pg_temp.estado($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, archivo_prototipo, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 1, 'motor', '{}', '{}', 'a', 'b', 'c', '{}')$q$)),
  ('corr_proto_sin_archivo', pg_temp.estado($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 0, 'prototipo', '{}', 'a', 'b', 'c', '{}')$q$)),
  ('corr_resumen_grande', pg_temp.estado(format($q$insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}', 1, 'motor', '{}', 'a', 'b', 'c', %L::jsonb)$q$, jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 2100) i)))));

insert into r (caso, ok) values
  ('R12 mesa_corridas: service_role cambia activo; otra columna: 23001 para el dueno (trigger) y 42501 para service_role (M-5: update solo de activo, tampoco perfil_id a NULL)',
    pg_temp.tk('corr_activo') = 'ok' and (select not activo from mesa_corridas where id = pg_temp.cid('c_oct'))
    and pg_temp.tk('corr_huella') = '23001' and pg_temp.tk('corr_huella_sr') = '42501' and pg_temp.tk('corr_perfil_otro') = '23001'
    and pg_temp.tk('corr_perfil_null_sr') = '42501' and (select perfil_id is not null from mesa_corridas where id = pg_temp.cid('c1'))),
  ('I-2 mesa_corridas: bloques de mas de 256 KB y archivo_prototipo de mas de 64 KB -> 23514; bloques de ~130 KB entran',
    pg_temp.tk('corr_bloques_grande') = '23514' and pg_temp.tk('corr_archivo_grande') = '23514' and pg_temp.tk('corr_bloques_cabe') = 'ok'),
  ('R12 mesa_corridas: delete falla (23001 dueno, 42501 service_role); truncate falla para los dos',
    pg_temp.tk('corr_delete') = '23001' and pg_temp.tk('corr_delete_sr') = '42501'
    and pg_temp.tk('corr_truncate') <> 'ok' and pg_temp.tk('corr_truncate_sr') = '42501'
    and exists (select 1 from mesa_corridas where id = pg_temp.cid('c_oct'))),
  ('mesa_corridas checks: k_prima dia 1 y del mismo anio; archivo_prototipo solo y siempre en prototipo; resumen <= 64 KB',
    pg_temp.tk('corr_k_dia') = '23514' and pg_temp.tk('corr_k_anio') = '23514' and pg_temp.tk('corr_motor_con_archivo') = '23514'
    and pg_temp.tk('corr_proto_sin_archivo') = '23514' and pg_temp.tk('corr_resumen_grande') = '23514');

-- Borrar un perfil pone perfil_id en NULL en la corrida sin tocar nada más (la FK set null pasa el trigger).
create temp table corr_antes as select to_jsonb(c) - 'perfil_id' - 'updated_at' - 'activo' as j from mesa_corridas c where c.id = pg_temp.cid('c1');

insert into tx values
  ('vt_update', pg_temp.estado(format($q$update public.mesa_valores_tienda set cierre = 1 where corrida_id = %L$q$, pg_temp.cid('c1')))),
  ('vt_update_sr', pg_temp.estado(format($q$update public.mesa_valores_tienda set cierre = 1 where corrida_id = %L$q$, pg_temp.cid('c1')), 'service_role')),
  ('vt_delete', pg_temp.estado(format($q$delete from public.mesa_valores_tienda where corrida_id = %L$q$, pg_temp.cid('c1')))),
  ('vt_delete_sr', pg_temp.estado(format($q$delete from public.mesa_valores_tienda where corrida_id = %L$q$, pg_temp.cid('c1')), 'service_role')),
  ('vt_truncate', pg_temp.estado($q$truncate public.mesa_valores_tienda$q$)),
  ('vt_truncate_sr', pg_temp.estado($q$truncate public.mesa_valores_tienda$q$, 'service_role')),
  ('vt_historia3', pg_temp.estado(format($q$insert into public.mesa_valores_tienda (corrida_id, gml_id, tienda_id, tratamiento, historia) values (%L, %L, %L, 'antigua', array[1, 2, 3])$q$, pg_temp.cid('c2'), pg_temp.c('N2'), pg_temp.c('T2')))),
  ('vt_cierre_neg', pg_temp.estado(format($q$insert into public.mesa_valores_tienda (corrida_id, gml_id, tienda_id, tratamiento, historia, cierre) values (%L, %L, %L, 'antigua', array[1, 2, 3, 4], -1)$q$, pg_temp.cid('c2'), pg_temp.c('N2'), pg_temp.c('T2')))),
  ('vt_tratamiento', pg_temp.estado(format($q$insert into public.mesa_valores_tienda (corrida_id, gml_id, tienda_id, tratamiento, historia) values (%L, %L, %L, 'apertura', array[1, 2, 3, 4])$q$, pg_temp.cid('c2'), pg_temp.c('N2'), pg_temp.c('T2')))),
  ('vt_temporada', pg_temp.estado(format($q$insert into public.mesa_valores_tienda (corrida_id, gml_id, tienda_id, tratamiento, historia, temporada) values (%L, %L, %L, 'antigua', array[1, 2, 3, 4], 'otono')$q$, pg_temp.cid('c2'), pg_temp.c('N2'), pg_temp.c('T2')))),
  ('borrar_perfil', pg_temp.estado(format($q$delete from public.perfiles where id = %L$q$, pg_temp.id(44904)), 'service_role'));

insert into r (caso, ok) values
  ('R12 mesa_valores_tienda: update, delete y truncate fallan (23001 dueno, 42501 service_role); los 3 valores siguen',
    pg_temp.tk('vt_update') = '23001' and pg_temp.tk('vt_update_sr') = '42501' and pg_temp.tk('vt_delete') = '23001'
    and pg_temp.tk('vt_delete_sr') = '42501' and pg_temp.tk('vt_truncate') = '23001' and pg_temp.tk('vt_truncate_sr') = '42501'
    and (select count(*) from mesa_valores_tienda where corrida_id = pg_temp.cid('c1')) = 3),
  ('mesa_valores_tienda checks: historia de 4, cierre >= 0, tratamiento antigua/nueva, temporada del catalogo',
    pg_temp.tk('vt_historia3') = '23514' and pg_temp.tk('vt_cierre_neg') = '23514' and pg_temp.tk('vt_tratamiento') = '23514'
    and pg_temp.tk('vt_temporada') = '23514'),
  ('borrar un perfil (como service_role, que solo tiene update de activo: M-5) pone perfil_id NULL en sus corridas por la FK y no cambia nada mas',
    pg_temp.tk('borrar_perfil') = 'ok'
    and (select perfil_id is null and usuario_nombre = 'Borrable H44' from mesa_corridas where id = pg_temp.cid('c1'))
    and (select to_jsonb(c) - 'perfil_id' - 'updated_at' - 'activo' from mesa_corridas c where c.id = pg_temp.cid('c1')) = (select j from corr_antes));

-- mesa_leer_corrida: forma compacta; R39 con 1 500 valores en una sola llamada.
insert into res values
  ('lc1', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.cid('c1')))),
  ('lc1_n2', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.cid('c1'), 'gml_ids', jsonb_build_array(pg_temp.c('N2'))))),
  ('lc_nada', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.id(44999))));

insert into r (caso, ok) values
  ('mesa_leer_corrida: cabecera, diccionarios (2 GML, 2 tiendas) y 3 tuplas de 14 campos con historia y avisos como arreglos',
    (select v #>> '{corrida,id}' = pg_temp.cid('c1')::text and v #>> '{corrida,origen}' = 'motor'
            and jsonb_array_length(v -> 'gml') = 2 and jsonb_array_length(v -> 'tiendas') = 2 and jsonb_array_length(v -> 'v') = 3
            and jsonb_array_length(v -> 'laminas') = 0
            and (select bool_and(jsonb_array_length(t) = 14) from jsonb_array_elements(v -> 'v') t)
            and exists (select 1 from jsonb_array_elements(v -> 'v') t
                         where (v -> 'gml' ->> (t ->> 0)::integer)::uuid = pg_temp.c('N1') and (v -> 'tiendas' ->> (t ->> 1)::integer)::uuid = pg_temp.c('T1')
                           and t -> 4 = '[100, null, 110, 70]'::jsonb and t -> 13 = '["ritmo_acotado"]'::jsonb and (t ->> 9)::integer = 90
                           and (t ->> 11)::numeric = 700.50 and (t ->> 2) = 'antigua')
       from res where k = 'lc1')),
  ('mesa_leer_corrida filtra por gml_ids; corrida inexistente -> corrida null y listas vacias',
    (select jsonb_array_length(v -> 'v') = 1 and (v -> 'gml' ->> 0)::uuid = pg_temp.c('N2') from res where k = 'lc1_n2')
    and (select v -> 'corrida' = 'null'::jsonb and v -> 'v' = '[]'::jsonb from res where k = 'lc_nada'));

-- R39: 150 nodos x 10 tiendas = 1 500 valores en una corrida.
insert into lineas (codigo, nombre, temporada) select 'H44X' || n, 'LINEA X' || n || ' H44', 'Verano' from generate_series(1, 150) n;
insert into genero_mundo_linea (genero_id, mundo_id, linea_id)
select pg_temp.c('G2'), pg_temp.c('M2'), l.id from lineas l where l.codigo like 'H44X%';
insert into tiendas (codigo, nombre, tipo, fecha_apertura) select 'H44R' || n, 'TIENDA R' || n || ' H44', 'Tienda', date '2015-01-01' from generate_series(1, 10) n;
-- (el perfil 44904 ya se borró: la corrida la firma el planner)
insert into res values ('c_grande', pg_temp.sr('guardar_corrida_mesa', pg_temp.pc('h-grande', (
  select jsonb_agg(jsonb_build_object('gml_id', n.id, 'tienda_id', t.id, 'tratamiento', 'antigua', 'historia', jsonb_build_array(1, 2, 3, 4),
                                      'cierre', 5, 'siguiente', 6))
  from genero_mundo_linea n join lineas l on l.id = n.linea_id and l.codigo like 'H44X%'
  cross join tiendas t where t.codigo like 'H44R%')) || jsonb_build_object('perfil_id', pg_temp.id(44902), 'usuario_nombre', 'Planner H44')));
insert into res values ('lc_grande', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.cid('c_grande'))));
insert into r (caso, ok) values
  ('R39: una corrida de 1 500 valores se guarda en una llamada y mesa_leer_corrida la devuelve entera en un jsonb (150 GML x 10 tiendas)',
    (select (v ->> 'valores')::integer = 1500 from res where k = 'c_grande')
    and (select jsonb_array_length(v -> 'v') = 1500 and jsonb_array_length(v -> 'gml') = 150 and jsonb_array_length(v -> 'tiendas') = 10
       from res where k = 'lc_grande'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. mesa_venta_motor
-- ---------------------------------------------------------------------------------------------------------------------
-- Cargas publicadas de 2024-03 (Y-2), 2025-07, 2025-12, 2026-01 y 2026-11 (k'), y una REEMPLAZADA de 2026-11 que nunca cuenta.
insert into cargas_venta_stock (periodo, estado, publicada_at)
select d, 'publicada', now() from unnest(array[date '2024-03-01', date '2025-07-01', date '2025-12-01', date '2026-01-01', date '2026-11-01']) d;
insert into cargas_venta_stock (periodo, estado, publicada_at) values (date '2026-11-01', 'reemplazada', now());
create or replace function pg_temp.carga(d date, e text default 'publicada') returns uuid language sql as $f$
  select id from cargas_venta_stock where periodo = d and estado = e $f$;

insert into venta_stock_mensual (carga_id, tienda_id, equivalencia_id, marca_id, agrupacion_talla_id, unidades, venta_soles, costo_vendido,
                                 stock_unidades, stock_valorizado)
select pg_temp.carga(v.periodo, v.estado), pg_temp.c(v.tienda), pg_temp.c(v.eq), (select id from marcas where codigo = 'H44MX'),
       (select id from agrupaciones_talla where codigo = 'H44TA'), v.u, v.soles, v.costo, v.st, 0
from (values
  (date '2025-07-01', 'publicada', 'T1', 'E11', 100, 1000, 600, 5),
  (date '2026-01-01', 'publicada', 'T1', 'E11', 40, 400, 200, 3),
  (date '2026-11-01', 'publicada', 'T1', 'E11', 30, 300, 150, 20),
  (date '2025-07-01', 'publicada', 'T1', 'E12', 10, 100, 60, 0),
  (date '2024-03-01', 'publicada', 'T1', 'E12', 15, 150, 90, 0),
  (date '2025-12-01', 'publicada', 'T2', 'E11', 50, 500, 300, 0),
  (date '2026-11-01', 'publicada', 'T2', 'E11', -5, -50, -30, 0),
  (date '2026-11-01', 'publicada', 'T1', 'E21', 8, 80, 40, 2),
  (date '2025-07-01', 'publicada', 'T2', 'E31', 12, 120, 70, 0),
  (date '2026-11-01', 'publicada', 'CD', 'E11', 999, 9990, 5000, 99),
  (date '2026-11-01', 'reemplazada', 'T1', 'E11', 777, 7770, 4000, 77)
) as v(periodo, estado, tienda, eq, u, soles, costo, st);

create or replace function pg_temp.vm(doc jsonb) returns text language sql as $f$
  select coalesce(string_agg(x.linea, ' ' order by x.linea collate "C"), '')
  from (
    select pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid) || '/' || pg_temp.n((doc -> 'tiendas' ->> (e ->> 1)::integer)::uuid) || '/'
           || (e -> 2)::text || '/' || (e ->> 3) || '/' || (e ->> 4) || '/' || (e ->> 5) as linea
    from jsonb_array_elements(doc -> 'v') e
    where pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid) is not null
  ) x $f$;
create or replace function pg_temp.vtemp(doc jsonb) returns text language sql as $f$
  select coalesce(string_agg(x.linea, ' ' order by x.linea collate "C"), '')
  from (
    select pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid) || '/' || coalesce(e ->> 1, '-') || '/' || (e ->> 2) as linea
    from jsonb_array_elements(doc -> 'temporadas') e
    where pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid) is not null
  ) x $f$;

insert into res values ('vm', pg_temp.sr('mesa_venta_motor', jsonb_build_object('anio', 2026, 'k_prima', '2026-11-01', 'cubetas', jsonb_build_array(
  jsonb_build_object('c', 'y25', 'desde', '2025-01-01', 'hasta', '2025-12-01'),
  jsonb_build_object('c', 'A', 'desde', '2026-01-01', 'hasta', '2026-11-01'),
  jsonb_build_object('c', 'k', 'desde', '2026-11-01', 'hasta', '2026-11-01')))));
insert into tx values ('vm_txt', pg_temp.vm(pg_temp.rk('vm'))), ('vm_temp', pg_temp.vtemp(pg_temp.rk('vm')));
insert into res values
  ('vm17', pg_temp.sr('mesa_venta_motor', jsonb_build_object('anio', 2026, 'k_prima', '2026-11-01', 'cubetas',
     (select jsonb_agg(jsonb_build_object('c', 'c' || i, 'desde', '2026-01-01', 'hasta', '2026-11-01')) from generate_series(1, 17) i)))),
  ('vm16', pg_temp.sr('mesa_venta_motor', jsonb_build_object('anio', 2026, 'k_prima', '2026-11-01', 'cubetas',
     (select jsonb_agg(jsonb_build_object('c', 'c' || i, 'desde', '2026-01-01', 'hasta', '2026-11-01')) from generate_series(1, 16) i))));

insert into r (caso, ok) values
  ('mesa_venta_motor: unidades netas por cubeta en su orden, soles y costo de Y ene-k, stock en k; solo tiendas (sin CD); sin la carga reemplazada',
    pg_temp.tk('vm_txt') = 'N1/T1/[110, 70, 30]/700.00/350.00/20 N1/T2/[50, -5, -5]/-50.00/-30.00/0 N2/T1/[0, 8, 8]/80.00/40.00/2 N3/T2/[12, 0, 0]/0.00/0.00/0'),
  ('mesa_venta_motor: devuelve los nombres de las cubetas y las cargas publicadas del rango (Y-2 a k), cada periodo con su carga publicada',
    (select v -> 'cubetas' = '["y25", "A", "k"]'::jsonb and v -> 'k_prima' = '"2026-11-01"'::jsonb
            and v -> 'cargas' ->> '2026-11' = pg_temp.carga(date '2026-11-01')::text and v -> 'cargas' ? '2024-03' and v -> 'cargas' ? '2025-07'
       from res where k = 'vm')),
  ('M-7 mesa_venta_motor: 17 cubetas -> demasiadas_cubetas (maximo 16) sin datos; 16 responden con 16 unidades por tupla',
    (select v = '{"codigo": "demasiadas_cubetas", "maximo": 16}'::jsonb from res where k = 'vm17')
    and (select jsonb_array_length(v -> 'cubetas') = 16 and jsonb_array_length(v #> '{v,0,2}') = 16 from res where k = 'vm16')),
  ('mesa_venta_motor: el CD nunca aparece en el diccionario de tiendas',
    (select not (v -> 'tiendas' @> jsonb_build_array(pg_temp.c('CD'))) from res where k = 'vm')),
  ('temporada del GML: la de la equivalencia con mas unidades en Y-2 e Y-1 (N1: todo el anio 150 u, invierno 25 u -> 14.29 %); sin venta previa, la de Y (N2); equivalencia sin agrupacion -> null (N3)',
    pg_temp.tk('vm_temp') = 'N1/todo_el_ano/14.29 N2/invierno/0.00 N3/-/0.00');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. mesa_vector2
-- ---------------------------------------------------------------------------------------------------------------------
insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, estado, calculado_at)
values (pg_temp.id(44700), 2026, 'HUMO 44', date '2026-09-01', '{"bloques": {"2026": {"mismas": []}}}'::jsonb, 'en_trabajo', timestamptz '2026-11-30 10:00:00+00');
insert into proyeccion_filas (id, proyeccion_id, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, clave, nivel_proyectado, historico, activo)
values
  (pg_temp.id(44711), pg_temp.id(44700), null, pg_temp.c('N1'), null, pg_temp.c('AMA'), 'H44-N1-A', 'GML', '{}'::jsonb, true),
  (pg_temp.id(44712), pg_temp.id(44700), pg_temp.c('T3'), pg_temp.c('N1'), null, pg_temp.c('AMB'), 'H44-N1-T3-B', 'GML', '{}'::jsonb, true),
  (pg_temp.id(44713), pg_temp.id(44700), pg_temp.c('T2'), pg_temp.c('N1'), null, pg_temp.c('AMA'), 'H44-N1-T2-A', 'GML', '{}'::jsonb, true),
  (pg_temp.id(44714), pg_temp.id(44700), null, pg_temp.c('N2'), pg_temp.c('E21'), pg_temp.c('AMA'), 'H44-N2-E21-A', 'GMLE', '{}'::jsonb, true),
  (pg_temp.id(44715), pg_temp.id(44700), null, pg_temp.c('N1'), null, pg_temp.c('AMB'), 'H44-N1-B-INACTIVA', 'GML', '{}'::jsonb, false),
  (pg_temp.id(44716), pg_temp.id(44700), null, pg_temp.c('N1'), null, pg_temp.c('AMB'), 'H44-N1-B', 'GML', '{}'::jsonb, true);
insert into proyeccion_fila_anios (fila_id, anio, bloque, subbloque, propuesto, decidido, origen, metodo, meses, avisos, activo)
values
  (pg_temp.id(44711), 2026, 'mismas', null, 100, 120, 'manual', 'avance', array[10,10,10,10,10,10,10,10,10,10,10,10], '["revision_cola_larga"]'::jsonb, true),
  (pg_temp.id(44711), 2027, 'mismas', null, 200, null, null, 'avance', null, '[]'::jsonb, true),
  (pg_temp.id(44712), 2026, 'nuevas', 'nuevas_anterior', 30, null, null, 'avance', null, '[]'::jsonb, true),
  (pg_temp.id(44712), 2027, 'mismas', null, 40, null, null, 'avance', null, '[]'::jsonb, true),
  (pg_temp.id(44713), 2027, 'nuevas', 'aperturas', 15, null, null, 'apertura', null, '[]'::jsonb, true),
  (pg_temp.id(44714), 2026, 'mismas', null, 50, null, null, 'avance', array[1,2,3,4,5,6,7,8,9,10,11,12], '["disponibilidad_bajo_minimo"]'::jsonb, true),
  (pg_temp.id(44715), 2026, 'mismas', null, 999, null, null, 'avance', array[90,90,90,90,90,90,90,90,90,90,90,90], '[]'::jsonb, true),
  (pg_temp.id(44716), 2026, 'mismas', null, 555, null, null, 'avance', array[50,50,50,50,50,50,50,50,50,50,50,50], '[]'::jsonb, false),
  (pg_temp.id(44716), 2025, 'mismas', null, 333, null, null, 'avance', null, '[]'::jsonb, true);

create or replace function pg_temp.v2(doc jsonb) returns text language sql as $f$
  select coalesce(string_agg(x.linea, ' ' order by x.linea collate "C"), '')
  from (
    select pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid) || '/' || (e ->> 1) || '/'
           || coalesce(pg_temp.n((doc -> 'tiendas' ->> (e ->> 2)::integer)::uuid), '-') || '/' || (e ->> 3) || '/' || coalesce(e ->> 4, '-')
           || '/' || (e ->> 5) as linea
    from jsonb_array_elements(doc -> 'filas') e
  ) x $f$;
create or replace function pg_temp.v2q(doc jsonb, campo text) returns text language sql as $f$
  select coalesce(string_agg(x.linea, ' ' order by x.linea collate "C"), '')
  from (
    select pg_temp.n((doc -> 'gml' ->> (e ->> 0)::integer)::uuid)
           || case when campo = 'puente' then '/' || coalesce(pg_temp.n((e ->> 1)::uuid), '-') || '/' || pg_temp.n((e ->> 2)::uuid) || '/' || (e ->> 3)
                   else '/' || (e ->> 1) end as linea
    from jsonb_array_elements(doc -> campo) e
  ) x $f$;

insert into res values
  ('v2', pg_temp.sr('mesa_vector2', jsonb_build_object('proyeccion_id', pg_temp.id(44700), 'gml_ids', null,
                                                        'puente', jsonb_build_object('desde', '2026-10-01', 'hasta', '2026-11-01')))),
  ('v2_n2', pg_temp.sr('mesa_vector2', jsonb_build_object('proyeccion_id', pg_temp.id(44700), 'gml_ids', jsonb_build_array(pg_temp.c('N2'))))),
  ('v2_puente_otro_anio', pg_temp.sr('mesa_vector2', jsonb_build_object('proyeccion_id', pg_temp.id(44700),
                                                        'puente', jsonb_build_object('desde', '2026-12-01', 'hasta', '2027-01-01')))),
  ('v2_nada', pg_temp.sr('mesa_vector2', jsonb_build_object('proyeccion_id', pg_temp.id(44799))));

insert into r (caso, ok) values
  ('mesa_vector2: vigente (decidido o propuesto) por GML, anio, tienda, bloque y subbloque de Y e Y+1; sin filas ni registros inactivos ni otros anios',
    pg_temp.v2(pg_temp.rk('v2')) = 'N1/2026/-/mismas/-/120 N1/2026/T3/nuevas/nuevas_anterior/30 N1/2027/-/mismas/-/200 N1/2027/T2/nuevas/aperturas/15 N1/2027/T3/mismas/-/40 N2/2026/-/mismas/-/50'),
  ('mesa_vector2: q_sin_stock = vigente de Y con aviso de cola larga; puente = meses de oct-nov de Y por GML, equivalencia y agrupacion',
    pg_temp.v2q(pg_temp.rk('v2'), 'q_sin_stock') = 'N1/120 N2/50'
    and pg_temp.v2q(pg_temp.rk('v2'), 'puente') = 'N1/-/AMA/20 N2/E21/AMA/21'),
  ('mesa_vector2: cabecera con anio, estado, calculado_at y bloques; filtro de GML; puente fuera de Y vacio; proyeccion inexistente -> null',
    (select v #>> '{proyeccion,estado}' = 'en_trabajo' and (v #>> '{proyeccion,anio}')::integer = 2026
            and v #> '{proyeccion,bloques}' = '{"2026": {"mismas": []}}'::jsonb and v #>> '{proyeccion,calculado_at}' is not null
       from res where k = 'v2')
    and pg_temp.v2(pg_temp.rk('v2_n2')) = 'N2/2026/-/mismas/-/50' and (select v -> 'puente' = '[]'::jsonb from res where k = 'v2_n2')
    and (select v -> 'puente' = '[]'::jsonb from res where k = 'v2_puente_otro_anio')
    and (select v -> 'proyeccion' = 'null'::jsonb and v -> 'filas' = '[]'::jsonb from res where k = 'v2_nada'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. registrar_decision_lamina y mesa_estado_laminas (R12, R13, R33, versiones)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.dl(tipo text, vista integer, extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('lamina_id', 'h44-a', 'anio', 2026, 'version_vista', vista, 'tipo', tipo, 'corrida_id', pg_temp.cid('c3'),
           'proyeccion_id', pg_temp.id(44700), 'gml_ids', jsonb_build_array(pg_temp.c('N1'), pg_temp.c('N4')),
           'tiendas', jsonb_build_object('cierre', jsonb_build_object(pg_temp.c('T1'), 90), 'siguiente', jsonb_build_object()),
           'mix', jsonb_build_object(pg_temp.c('AMA'), 60), 'eqmix', jsonb_build_object(pg_temp.id(44601), 40),
           'perfil_id', pg_temp.id(44902), 'usuario_nombre', 'NOMBRE FALSO', 'rol', 'admin',
           'nota', null) || case when tipo = 'aprobacion' then jsonb_build_object(
             'd_cierre', jsonb_build_object('fuente', 'claudio', 'valor', 170),
             'd_siguiente', jsonb_build_object('fuente', 'vector2', 'tiendas', 240, 'aperturas', 15, 'valor', 255),
             'foto', jsonb_build_object('vector', jsonb_build_object('cierre', jsonb_build_object(), 'siguiente', jsonb_build_object()),
                                        'mix_efectivo', jsonb_build_object(pg_temp.c('AMA'), 60, pg_temp.c('AMB'), 40), 'mix_origen', 'mesa'))
           else '{}'::jsonb end || extra $f$;
create or replace function pg_temp.est(ids jsonb default null) returns jsonb language sql as $f$
  select pg_temp.sr('mesa_estado_laminas', jsonb_build_object('anio', 2026, 'lamina_ids', ids)) $f$;
create or replace function pg_temp.esta(doc jsonb, lam text) returns jsonb language sql as $f$
  select e from jsonb_array_elements(doc -> 'laminas') e where e ->> 'lamina_id' = lam $f$;

insert into res values ('d1', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0)));
insert into res values ('d_stale', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0)));
insert into res values
  ('d_suma', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_siguiente', jsonb_build_object('fuente', 'vector2', 'tiendas', 240, 'aperturas', 10, 'valor', 255))))),
  ('d_manual', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'manual', 'valor', 170), 'nota', '  corta  ')))),
  ('d_fuente', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'otra', 'valor', 170))))),
  ('d_sinfoto', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1) - 'foto')),
  ('d_sincorrida', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('corrida_id', pg_temp.id(44998))))),
  ('d_origen', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('origen', 'prototipo')))),
  ('d_nolamina', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0, jsonb_build_object('lamina_id', 'h44-no-existe')))),
  ('d_inactiva', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0, jsonb_build_object('lamina_id', 'h44-a5')))),
  ('d_retiro_sin', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('retiro', 1, jsonb_build_object('nota', 'Retiro sin aprobacion previa')))),
  ('d_retiro_cero', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('retiro', 0, jsonb_build_object('lamina_id', 'h44-b', 'nota', 'Retiro sin ninguna version', 'corrida_id', null)))),
  ('d_comprador', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('perfil_id', pg_temp.id(44903), 'rol', 'planner')))),
  ('d_sin_perfil', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1) - 'perfil_id')),
  ('d_perfil_inexistente', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('perfil_id', pg_temp.id(44999))))),
  ('d_corrida_inactiva', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('corrida_id', pg_temp.cid('c_oct'))))),
  ('d_gml_otro', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.c('N1'), pg_temp.c('N2')))))),
  ('d_gml_rep', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.c('N1'), pg_temp.c('N4'), pg_temp.c('N1')))))),
  ('d_gml_falso', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('gml_ids', jsonb_build_array(pg_temp.c('N1'), pg_temp.c('N4'), pg_temp.id(44997)))))),
  ('d_valor_neg', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'claudio', 'valor', -1))))),
  ('d_valor_dec', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'claudio', 'valor', 170.5))))),
  ('d_valor_enorme', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_siguiente', jsonb_build_object('fuente', 'vector2', 'tiendas', 100000000, 'aperturas', 1, 'valor', 100000001))))),
  ('d_valor_texto', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'claudio', 'valor', '170'))))),
  ('d_mix_grande', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 1, jsonb_build_object('mix', jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 2100) i))))));
insert into res values ('d2', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1)));
insert into res values ('e2', pg_temp.est());
insert into res values ('d3', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 2, jsonb_build_object(
  'tiendas', jsonb_build_object('cierre', jsonb_build_object(pg_temp.c('T1'), 95), 'siguiente', jsonb_build_object(pg_temp.c('T2'), 12)),
  'mix', jsonb_build_object(pg_temp.c('AMA'), 55), 'eqmix', jsonb_build_object(pg_temp.id(44601), 35)))));
insert into res values ('e3', pg_temp.est());
insert into res values ('d_ret_corta', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('retiro', 3, jsonb_build_object('nota', 'no'))));
-- El retiro manda tiendas, gml_ids y corrida PROPIOS: se ignoran (I3 y M-1: copia todo de la versión anterior).
insert into res values ('d4', pg_temp.sr('registrar_decision_lamina', jsonb_build_object('lamina_id', 'h44-a', 'anio', 2026, 'version_vista', 3,
  'tipo', 'retiro', 'nota', 'Se retira para revisar el cierre', 'tiendas', jsonb_build_object('cierre', jsonb_build_object(pg_temp.c('T1'), 1)),
  'gml_ids', jsonb_build_array(pg_temp.c('N2')), 'corrida_id', pg_temp.cid('c1'),
  'perfil_id', pg_temp.id(44901), 'usuario_nombre', 'Planner falso', 'rol', 'planner')));
insert into res values ('e4', pg_temp.est());
insert into res values ('d_ret_dos', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('retiro', 4, jsonb_build_object('nota', 'Otra vez retirar sin nada'))));
insert into res values ('d5', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 4)));
insert into res values ('e5', pg_temp.est());
insert into res values ('d6', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 5, jsonb_build_object('d_cierre', jsonb_build_object('fuente', 'manual', 'valor', 170), 'nota', 'Cifra acordada con direccion'))));
insert into res values ('d7', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('retiro', 6, jsonb_build_object('nota', 'Se retira la aprobacion 6'))));
insert into res values ('d8', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 7)));
insert into res values ('e8', pg_temp.est()), ('e8_b', pg_temp.est(jsonb_build_array('h44-b')));

create or replace function pg_temp.dv(k text) returns public.decisiones_lamina language sql as $f$
  select d.* from decisiones_lamina d where d.lamina_id = 'h44-a' and d.anio = 2026 and d.version = (pg_temp.rk(k) #>> '{decision,version}')::integer $f$;

insert into r (caso, ok) values
  ('registrar: la primera version (vista 0) es la 1, tipo ajustes, origen mesa, sin d_* ni foto; la respuesta no trae foto',
    (select (v #>> '{decision,version}')::integer = 1 and v #>> '{decision,tipo}' = 'ajustes' and v #>> '{decision,origen}' = 'mesa'
            and not (v -> 'decision' ? 'foto') from res where k = 'd1')
    and (select d_cierre is null and d_siguiente is null and foto is null from pg_temp.dv('d1'))),
  ('I-3 registrar: usuario_nombre y rol del cuerpo (NOMBRE FALSO, admin) se ignoran: salen de perfiles (Planner H44, planner)',
    (select usuario_nombre = 'Planner H44' and rol = 'planner' and perfil_id = pg_temp.id(44902) from pg_temp.dv('d1'))
    and (select v #>> '{decision,usuario_nombre}' = 'Planner H44' and v #>> '{decision,rol}' = 'planner' from res where k = 'd1')),
  ('I-3 registrar: perfil comprador, sin perfil o inexistente -> perfil_no_valido sin insertar',
    (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'd_comprador') and (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'd_sin_perfil')
    and (select v ->> 'codigo' = 'perfil_no_valido' from res where k = 'd_perfil_inexistente')),
  ('M-3 registrar: una corrida motor INACTIVA -> sin_corrida',
    (select v ->> 'codigo' = 'sin_corrida' from res where k = 'd_corrida_inactiva')),
  ('I-4 registrar: gml_ids distintos de la composicion activa -> gml_fuera_de_lamina con sobran y faltan; GML inventado tambien; repetidos -> decision_invalida gml_ids',
    (select v ->> 'codigo' = 'gml_fuera_de_lamina' and v -> 'sobran' = jsonb_build_array(pg_temp.c('N2')) and v -> 'faltan' = jsonb_build_array(pg_temp.c('N4'))
       from res where k = 'd_gml_otro')
    and (select v ->> 'codigo' = 'gml_fuera_de_lamina' and v -> 'sobran' = jsonb_build_array(pg_temp.id(44997)) and v -> 'faltan' = '[]'::jsonb
       from res where k = 'd_gml_falso')
    and (select v ->> 'codigo' = 'decision_invalida' and v ->> 'detalle' = 'gml_ids' from res where k = 'd_gml_rep')),
  ('M-4 registrar: cifra negativa, con decimales, sobre 100 000 000 o como texto -> decision_invalida valores',
    (select bool_and(v ->> 'codigo' = 'decision_invalida' and v ->> 'detalle' = 'valores') = true and count(*) = 4
       from res where k in ('d_valor_neg', 'd_valor_dec', 'd_valor_enorme', 'd_valor_texto'))),
  ('I-2 registrar: un mix de mas de 64 KB -> 23514 (decisiones_lamina_mix_tamano_check) sin insertar',
    (select v ->> 'error' = '23514' and v ->> 'msg' like '%decisiones_lamina_mix_tamano_check%' from res where k = 'd_mix_grande')),
  ('R12 version vista vieja -> lamina_cambio con la version actual, quien y cuando; no inserta',
    (select v ->> 'codigo' = 'lamina_cambio' and (v ->> 'version')::integer = 1 and v ->> 'usuario_nombre' = 'Planner H44' and v ? 'created_at'
       from res where k = 'd_stale')
    and (select count(*) from decisiones_lamina where lamina_id = 'h44-a') >= 1
    and not exists (select 1 from decisiones_lamina where lamina_id = 'h44-a' and version = 2 and tipo = 'ajustes')),
  ('R13/R14 aprobar: d_siguiente.valor distinto de tiendas + aperturas, fuente fuera del catalogo o sin foto -> decision_invalida',
    (select v ->> 'codigo' = 'decision_invalida' and v ->> 'detalle' = 'd_siguiente_valor' from res where k = 'd_suma')
    and (select v ->> 'codigo' = 'decision_invalida' and v ->> 'detalle' = 'fuente' from res where k = 'd_fuente')
    and (select v ->> 'codigo' = 'decision_invalida' from res where k = 'd_sinfoto')),
  ('R13 aprobar con fuente manual exige nota de 10 caracteres sin contar los bordes (nota_requerida)',
    (select v ->> 'codigo' = 'nota_requerida' from res where k = 'd_manual')),
  ('registrar: corrida inexistente -> sin_corrida; origen prototipo -> decision_invalida; lamina inexistente o inactiva -> lamina_no_encontrada',
    (select v ->> 'codigo' = 'sin_corrida' from res where k = 'd_sincorrida')
    and (select v ->> 'codigo' = 'decision_invalida' and v ->> 'detalle' = 'origen' from res where k = 'd_origen')
    and (select v ->> 'codigo' = 'lamina_no_encontrada' from res where k = 'd_nolamina')
    and (select v ->> 'codigo' = 'lamina_no_encontrada' from res where k = 'd_inactiva')),
  ('retirar sin aprobacion vigente -> sin_aprobacion; M-2: retirar una lamina sin ninguna version tambien (no sin_corrida)',
    (select v ->> 'codigo' = 'sin_aprobacion' from res where k = 'd_retiro_sin') and (select v ->> 'codigo' = 'sin_aprobacion' from res where k = 'd_retiro_cero')),
  ('aprobar: version 2 con d_cierre, d_siguiente y foto; el estado da aprobacion vigente 2, ultima 2, ultimo ajuste 1, sin ajustes posteriores',
    (select (v #>> '{decision,version}')::integer = 2 from res where k = 'd2')
    and (select foto is not null and (d_siguiente ->> 'valor')::integer = 255 from pg_temp.dv('d2'))
    and (select (e #>> '{ultima,version}')::integer = 2 and (e #>> '{aprobacion,version}')::integer = 2
                and (e #>> '{ultimo_ajuste,version}')::integer = 1 and e ->> 'ajustes_posteriores' = 'false'
                and (e #>> '{aprobacion,d_siguiente,valor}')::integer = 255
           from pg_temp.esta(pg_temp.rk('e2'), 'h44-a') e)),
  ('R33/I4 aprobacion -> ajustes: la aprobacion vigente sigue siendo la 2 y ajustes_posteriores = true (aprobada con cambios)',
    (select (e #>> '{ultima,version}')::integer = 3 and e #>> '{ultima,tipo}' = 'ajustes' and (e #>> '{aprobacion,version}')::integer = 2
                and e ->> 'ajustes_posteriores' = 'true'
           from pg_temp.esta(pg_temp.rk('e3'), 'h44-a') e)),
  ('retiro con nota corta -> nota_requerida; otro retiro sin aprobacion vigente -> sin_aprobacion',
    (select v ->> 'codigo' = 'nota_requerida' from res where k = 'd_ret_corta')
    and (select v ->> 'codigo' = 'sin_aprobacion' from res where k = 'd_ret_dos')),
  ('R33/I3/M-1 el retiro (v4) COPIA tiendas, mix, eqmix, corrida y gml_ids de la version anterior (v3) aunque el cuerpo traiga otros; sin d_* ni foto; autor de perfiles (Admin H44)',
    (select (v #>> '{decision,version}')::integer = 4 from res where k = 'd4')
    and (select r4.tiendas = r3.tiendas and r4.mix = r3.mix and r4.eqmix = r3.eqmix and r4.corrida_id = r3.corrida_id
                and r4.gml_ids = r3.gml_ids and r4.d_cierre is null and r4.foto is null and r4.rol = 'admin' and r4.usuario_nombre = 'Admin H44'
                and (r4.tiendas #>> array['siguiente', pg_temp.c('T2')::text])::integer = 12
           from pg_temp.dv('d4') r4, pg_temp.dv('d3') r3)),
  ('R33 aprobacion -> retiro: sin aprobacion vigente; -> ajustes (v5): sigue sin aprobacion vigente (con_ajustes)',
    (select e -> 'aprobacion' = 'null'::jsonb and e #>> '{ultima,tipo}' = 'retiro' and e ->> 'ajustes_posteriores' = 'false'
       from pg_temp.esta(pg_temp.rk('e4'), 'h44-a') e)
    and (select e -> 'aprobacion' = 'null'::jsonb and (e #>> '{ultima,version}')::integer = 5
       from pg_temp.esta(pg_temp.rk('e5'), 'h44-a') e)),
  ('aprobar (v6, manual con nota) -> retirar (v7) -> aprobar (v8): la aprobacion vigente es la 8 (la ultima sin retiro posterior)',
    (select (v #>> '{decision,version}')::integer = 6 from res where k = 'd6')
    and (select (v #>> '{decision,version}')::integer = 7 from res where k = 'd7')
    and (select (e #>> '{aprobacion,version}')::integer = 8 and (e #>> '{ultima,version}')::integer = 8
           from pg_temp.esta(pg_temp.rk('e8'), 'h44-a') e)),
  ('version vigente = mayor version: la ultima del estado es el max de la tabla; filtro por lamina_ids; sin decisiones -> lista vacia',
    (select (e #>> '{ultima,version}')::integer = (select max(version) from decisiones_lamina where lamina_id = 'h44-a' and anio = 2026)
       from pg_temp.esta(pg_temp.rk('e8'), 'h44-a') e)
    and (select v -> 'laminas' = '[]'::jsonb from res where k = 'e8_b')),
  ('mesa_estado_laminas NUNCA devuelve foto (ninguna clave foto en ningun estado)',
    not exists (select 1 from res where k in ('e2', 'e3', 'e4', 'e5', 'e8') and v::text like '%"foto"%'));

-- Decisiones: checks, único de versión e inmutabilidad (R12).
create or replace function pg_temp.ins_dec(cols text, vals text) returns text language sql as $f$
  select format('insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, usuario_nombre, rol%s) values (''h44-b'', 2026, 1, %s)', cols, vals) $f$;
insert into tx values
  ('dec_version_dup', pg_temp.estado(format($q$insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, usuario_nombre, rol) values ('h44-a', 2026, 1, 'ajustes', 'mesa', %L, array[%L]::uuid[], 'X', 'admin')$q$, pg_temp.cid('c1'), pg_temp.c('N1')), 'service_role')),
  ('dec_aprob_sin_foto', pg_temp.estado(pg_temp.ins_dec(', d_cierre, d_siguiente', format($q$'aprobacion', 'mesa', %L, array[%L]::uuid[], 'X', 'admin', '{}', '{}'$q$, pg_temp.cid('c1'), pg_temp.c('N2'))))),
  ('dec_ajustes_con_d', pg_temp.estado(pg_temp.ins_dec(', d_cierre', format($q$'ajustes', 'mesa', %L, array[%L]::uuid[], 'X', 'admin', '{}'$q$, pg_temp.cid('c1'), pg_temp.c('N2'))))),
  ('dec_retiro_nota', pg_temp.estado(pg_temp.ins_dec(', nota', format($q$'retiro', 'mesa', %L, array[%L]::uuid[], 'X', 'admin', '  nueve 9  '$q$, pg_temp.cid('c1'), pg_temp.c('N2'))))),
  ('dec_rol_comprador', pg_temp.estado(pg_temp.ins_dec('', format($q$'ajustes', 'mesa', %L, array[%L]::uuid[], 'X', 'comprador'$q$, pg_temp.cid('c1'), pg_temp.c('N2'))), 'service_role')),
  ('dec_huella_en_mesa', pg_temp.estado(pg_temp.ins_dec(', huella_origen', format($q$'ajustes', 'mesa', %L, array[%L]::uuid[], 'X', 'admin', %L$q$, pg_temp.cid('c1'), pg_temp.c('N2'), repeat('a', 64))))),
  ('dec_proto_sin_huella', pg_temp.estado(pg_temp.ins_dec('', format($q$'ajustes', 'prototipo', %L, array[%L]::uuid[], 'X', 'admin'$q$, pg_temp.cid('c1'), pg_temp.c('N2'))))),
  ('dec_huella_mala', pg_temp.estado(pg_temp.ins_dec(', huella_origen', format($q$'ajustes', 'prototipo', %L, array[%L]::uuid[], 'X', 'admin', %L$q$, pg_temp.cid('c1'), pg_temp.c('N2'), repeat('A', 64))))),
  ('dec_sin_gml', pg_temp.estado(pg_temp.ins_dec('', format($q$'ajustes', 'mesa', %L, '{}'::uuid[], 'X', 'admin'$q$, pg_temp.cid('c1'))))),
  ('dec_tiendas_arreglo', pg_temp.estado(pg_temp.ins_dec(', tiendas', format($q$'ajustes', 'mesa', %L, array[%L]::uuid[], 'X', 'admin', '[]'$q$, pg_temp.cid('c1'), pg_temp.c('N2'))))),
  ('dec_update', pg_temp.estado($q$update public.decisiones_lamina set nota = 'cambiada' where lamina_id = 'h44-a' and version = 1$q$)),
  ('dec_update_sr', pg_temp.estado($q$update public.decisiones_lamina set nota = 'cambiada' where lamina_id = 'h44-a' and version = 1$q$, 'service_role')),
  ('dec_delete', pg_temp.estado($q$delete from public.decisiones_lamina where lamina_id = 'h44-a' and version = 1$q$)),
  ('dec_delete_sr', pg_temp.estado($q$delete from public.decisiones_lamina where lamina_id = 'h44-a' and version = 1$q$, 'service_role')),
  ('dec_truncate', pg_temp.estado($q$truncate public.decisiones_lamina$q$)),
  ('dec_truncate_sr', pg_temp.estado($q$truncate public.decisiones_lamina$q$, 'service_role')),
  ('dec_perfil_otro', pg_temp.estado(format($q$update public.decisiones_lamina set perfil_id = %L where lamina_id = 'h44-a' and version = 1$q$, pg_temp.id(44901))));

insert into r (caso, ok) values
  ('R12 dos actos con la misma version: el unico (lamina, anio, version) lo impide tambien con service_role (23505)',
    pg_temp.tk('dec_version_dup') = '23505'),
  ('decisiones_lamina_aprobacion_check: aprobacion sin foto y ajustes con d_cierre -> 23514; retiro con nota de menos de 10 sin bordes -> 23514',
    pg_temp.tk('dec_aprob_sin_foto') = '23514' and pg_temp.tk('dec_ajustes_con_d') = '23514' and pg_temp.tk('dec_retiro_nota') = '23514'),
  ('R13 rol admin o planner tambien con service_role (comprador 23514); huella_origen solo y siempre en prototipo, 64 hex; gml_ids 1-200; tiendas objeto',
    pg_temp.tk('dec_rol_comprador') = '23514' and pg_temp.tk('dec_huella_en_mesa') = '23514' and pg_temp.tk('dec_proto_sin_huella') = '23514'
    and pg_temp.tk('dec_huella_mala') = '23514' and pg_temp.tk('dec_sin_gml') = '23514' and pg_temp.tk('dec_tiendas_arreglo') = '23514'),
  -- truncate como dueño: 23001 (el trigger) hasta la 0045; desde la 0046 la FK proyeccion_lote_filas.decision_lamina_id lo frena antes (0A000).
  ('R12 decisiones_lamina: update, delete y truncate fallan (23001 o, con la FK de la 0046, 0A000 dueno; 42501 service_role); perfil_id solo a NULL',
    pg_temp.tk('dec_update') = '23001' and pg_temp.tk('dec_update_sr') = '42501' and pg_temp.tk('dec_delete') = '23001'
    and pg_temp.tk('dec_delete_sr') = '42501' and pg_temp.tk('dec_truncate') in ('23001', '0A000') and pg_temp.tk('dec_truncate_sr') = '42501'
    and pg_temp.tk('dec_perfil_otro') = '23001'
    and (select nota is null from decisiones_lamina where lamina_id = 'h44-a' and version = 1));

create temp table dec_antes as select to_jsonb(d) - 'perfil_id' as j from decisiones_lamina d where d.lamina_id = 'h44-a' and d.version = 4;
insert into tx values ('borrar_admin', pg_temp.estado(format($q$delete from public.perfiles where id = %L$q$, pg_temp.id(44901))));
insert into r (caso, ok) values
  ('borrar un perfil pone perfil_id NULL en sus decisiones y no cambia nada mas (la FK set null pasa el trigger)',
    pg_temp.tk('borrar_admin') = 'ok'
    and (select perfil_id is null and usuario_nombre = 'Admin H44' and rol = 'admin' from decisiones_lamina where lamina_id = 'h44-a' and version = 4)
    and (select to_jsonb(d) - 'perfil_id' from decisiones_lamina d where d.lamina_id = 'h44-a' and d.version = 4) = (select j from dec_antes));
-- El perfil admin vuelve para el importador.
insert into perfiles (id, email, nombre, rol) values (pg_temp.id(44901), 'admin-h44@ejemplo.test', 'Admin H44', 'admin');

-- Tamaño de la foto (R13 de riesgos): una lámina de 200 GML con mix_por_gml de 8 agrupaciones y pesos de 3 bloques. Como `gml_ids` debe
-- ser la composición activa (I-4), se arma `h44-grande` con los 150 GML de las líneas X (sección 3) y 50 más (líneas Y).
insert into lineas (codigo, nombre, temporada) select 'H44Y' || n, 'LINEA Y' || n || ' H44', 'Verano' from generate_series(1, 50) n;
insert into genero_mundo_linea (genero_id, mundo_id, linea_id)
select pg_temp.c('G2'), pg_temp.c('M2'), l.id from lineas l where l.codigo like 'H44Y%';
insert into laminas (id, genero_id, mundo_id, titulo, origen) values ('h44-grande', pg_temp.c('G2'), pg_temp.c('M2'), 'Grande H44', 'mesa');
insert into lamina_gml (lamina_id, gml_id)
select 'h44-grande', n.id from genero_mundo_linea n join lineas l on l.id = n.linea_id where l.codigo like 'H44X%' or l.codigo like 'H44Y%';
create temp table gml_grande as select array_agg(gml_id order by gml_id) as ids from lamina_gml where lamina_id = 'h44-grande';
create or replace function pg_temp.foto(ngml integer, nam integer) returns jsonb language sql as $f$
  with g as (select pg_temp.id(450000 + i) as id from generate_series(1, ngml) i),
       a as (select pg_temp.id(460000 + j) as id from generate_series(1, nam) j),
       t as (select pg_temp.id(470000 + k) as id from generate_series(1, 11) k)
  select jsonb_build_object(
    'vector', jsonb_build_object('cierre', (select jsonb_object_agg(t.id, 12345) from t), 'siguiente', (select jsonb_object_agg(t.id, 23456) from t)),
    'pesos_gml', (select jsonb_object_agg(b, (select jsonb_object_agg(g.id, 1234.5678) from g)) from unnest(array['base_y', 'base_y1', 'aperturas']) b),
    'pesos_origen', 'claudio',
    'mix_efectivo', (select jsonb_object_agg(a.id, 20.0) from a),
    'mix_origen', 'mesa', 'mix_normalizado', false,
    'mix_por_gml', (select jsonb_object_agg(g.id, (select jsonb_object_agg(a.id, 19.9) from a)) from g),
    'eqmix_efectivo', '{}'::jsonb,
    'fuentes_vistas', jsonb_build_object('cierre', jsonb_build_object('claudio', 1, 'vector2', 2, 'luis', 3), 'siguiente', jsonb_build_object('claudio', 1, 'vector2', 2, 'luis', 3)),
    'k_prima', '2026-11-01', 'huella_corrida', md5('x')) $f$;
insert into tx values ('foto200_bytes', pg_column_size(pg_temp.foto(200, 8))::text), ('foto_grande_bytes', pg_column_size(pg_temp.foto(800, 8))::text);
insert into res values
  ('d_foto200', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 0, jsonb_build_object('lamina_id', 'h44-grande', 'foto', pg_temp.foto(200, 8),
     'gml_ids', (select to_jsonb(ids) from gml_grande))))),
  ('d_foto_grande', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('aprobacion', 1, jsonb_build_object('lamina_id', 'h44-grande', 'foto', pg_temp.foto(800, 8),
     'gml_ids', (select to_jsonb(ids) from gml_grande)))));
insert into r (caso, ok) values
  ('una foto de 200 GML con mix_por_gml (8 agrupaciones) y pesos de 3 bloques (mas de 128 KB) cabe en 256 KB y se aprueba con 200 GML',
    pg_temp.tk('foto200_bytes')::integer between 131073 and 262144
    and (select (v #>> '{decision,version}')::integer = 1 from res where k = 'd_foto200')
    and (select cardinality(gml_ids) = 200 from decisiones_lamina where lamina_id = 'h44-grande' and version = 1)),
  ('una foto de mas de 256 KB se rechaza (23514, decisiones_lamina_foto_tamano_check)',
    pg_temp.tk('foto_grande_bytes')::integer > 262144 and (select v ->> 'error' = '23514' from res where k = 'd_foto_grande'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. importar_mesa_prototipo (R21, R35)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.imp(extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object(
    'anio', 2026, 'perfil_id', pg_temp.id(44901), 'usuario_nombre', 'Admin H44',
    'laminas', jsonb_build_array(
      jsonb_build_object('id', 'h44-imp-uno', 'genero_id', pg_temp.c('G2'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Uno importada H44',
                         'es_otras', false, 'nota', 'del prototipo', 'luis_grupo', 'h44-imp-uno',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N5'), 'rol', 'propio')),
                         'grupos', jsonb_build_array(jsonb_build_object('grupo', 'Basicos', 'es_resto', false, 'descripcion', 'texto libre del prototipo', 'orden', 1),
                                                     jsonb_build_object('grupo', 'Resto de GMLE', 'es_resto', true, 'orden', 2))),
      jsonb_build_object('id', 'h44-imp-otras', 'genero_id', pg_temp.c('G2'), 'mundo_id', null, 'titulo', 'Otras lineas menores G2 H44',
                         'es_otras', true, 'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N7'), 'rol', 'propio'))),
      jsonb_build_object('id', 'h44-imp-mal', 'genero_id', pg_temp.c('G2'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Pijamas H44',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N8'), 'rol', 'propio'),
                                                  jsonb_build_object('gml_id', pg_temp.c('N9'), 'rol', 'mal_clasificado', 'destino_gml_id', pg_temp.c('N8')))),
      jsonb_build_object('id', 'h44-imp-choca', 'genero_id', pg_temp.c('G1'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Choca H44',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N1'), 'rol', 'propio'))),
      jsonb_build_object('id', 'h44-a', 'genero_id', pg_temp.c('G1'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Polos H44 cambiada',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N1'), 'rol', 'propio'))),
      jsonb_build_object('id', 'h44-imp-dup', 'genero_id', pg_temp.c('G1'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'POLOS h44',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id',
                                  (select n.id from genero_mundo_linea n join lineas l on l.id = n.linea_id where l.codigo = 'H44Z1'), 'rol', 'propio'))),
      jsonb_build_object('id', 'h44-a5', 'genero_id', pg_temp.c('G1'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Polos H44',
                         'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N6'), 'rol', 'propio')))),
    'plan_luis', jsonb_build_array(jsonb_build_object('luis_grupo', 'h44-imp-uno', 'real_anterior', 100, 'real_ytd', 80, 'cierre', 120,
                                                      'siguiente', 130, 'archivo', 'datos.json', 'fecha_archivo', '2026-11-12')),
    'corrida', jsonb_build_object('k_prima', '2026-11-01', 'huella', repeat('9', 64), 'parametros', '{}'::jsonb, 'bloques', '{}'::jsonb,
                                  'archivo_prototipo', jsonb_build_object('nombre', 'datos.json', 'huella', repeat('9', 64), 'corte', '2026-11-12',
                                                                          'proyeccion_referencia', 'proyeccion de octubre'),
                                  'resumen', jsonb_build_object('laminas', 3),
                                  'valores', jsonb_build_array(
                                    jsonb_build_object('lamina_id', 'h44-imp-uno', 'tienda_id', pg_temp.c('T1'), 'historia', jsonb_build_array(1, 2, 3, 4), 'cierre', 50, 'siguiente', 60, 'venta_soles', 500.5, 'margen', 0.4512),
                                    jsonb_build_object('lamina_id', 'h44-imp-uno', 'tienda_id', pg_temp.c('T2'), 'historia', jsonb_build_array(null, 2, 3, 4), 'cierre', 70, 'siguiente', 70),
                                    jsonb_build_object('lamina_id', 'h44-imp-mal', 'tienda_id', pg_temp.c('T1'), 'historia', jsonb_build_array(1, 1, 1, 1), 'cierre', 5, 'siguiente', 6),
                                    jsonb_build_object('lamina_id', 'h44-imp-choca', 'tienda_id', pg_temp.c('T1'), 'historia', jsonb_build_array(1, 1, 1, 1)),
                                    jsonb_build_object('lamina_id', 'h44-imp-uno', 'tienda_id', pg_temp.c('CD'), 'historia', jsonb_build_array(1, 1, 1, 1)))),
    'decisiones', jsonb_build_array(
      jsonb_build_object('lamina_id', 'h44-imp-uno', 'tipo', 'aprobacion', 'gml_ids', jsonb_build_array(pg_temp.c('N5')),
                         'tiendas', jsonb_build_object('cierre', jsonb_build_object(pg_temp.c('T1'), 55), 'siguiente', jsonb_build_object()),
                         'mix', jsonb_build_object(pg_temp.c('AMA'), 70), 'eqmix', jsonb_build_object('basicos', 40),
                         'd_cierre', jsonb_build_object('fuente', 'claudio', 'valor', 125),
                         'd_siguiente', jsonb_build_object('fuente', 'luis', 'tiendas', 130, 'aperturas', 10, 'valor', 140),
                         'foto', jsonb_build_object('vector', '{}'::jsonb, 'mix_origen', 'prototipo', 'mix_normalizado', true,
                                                    'eqmix_efectivo', jsonb_build_object('Basicos', 40, 'RESTO DE GMLE', 60)),
                         'nota', 'Aprobada en el prototipo · importada del prototipo', 'perfil_id', pg_temp.id(44902),
                         'usuario_nombre', 'NOMBRE FALSO', 'rol', 'admin',
                         'fecha_origen', '2026-11-12T10:00:00-05:00', 'huella_origen', repeat('a', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-mal', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N8'), pg_temp.c('N9')),
                         'tiendas', jsonb_build_object('cierre', jsonb_build_object(), 'siguiente', jsonb_build_object(pg_temp.c('T1'), 7)),
                         'nota', 'importada del prototipo', 'perfil_id', pg_temp.id(44901), 'fecha_origen', '2026-11-10T09:00:00-05:00',
                         'huella_origen', repeat('b', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-choca', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N1')), 'perfil_id', pg_temp.id(44901),
                         'huella_origen', repeat('c', 64)),
      jsonb_build_object('lamina_id', 'h44-a', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N1')), 'perfil_id', pg_temp.id(44901),
                         'nota', 'importada del prototipo', 'huella_origen', repeat('d', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-otras', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N7')), 'perfil_id', pg_temp.id(44901),
                         'eqmix', jsonb_build_object('Fantasma', 10), 'nota', 'importada del prototipo', 'huella_origen', repeat('e', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-otras', 'tipo', 'aprobacion', 'gml_ids', jsonb_build_array(pg_temp.c('N7')), 'perfil_id', pg_temp.id(44901),
                         'd_cierre', jsonb_build_object('fuente', 'claudio', 'valor', 1),
                         'd_siguiente', jsonb_build_object('fuente', 'claudio', 'tiendas', 1, 'aperturas', 1, 'valor', 5),
                         'foto', '{}'::jsonb, 'nota', 'importada del prototipo', 'huella_origen', repeat('f', 64)),
      jsonb_build_object('lamina_id', 'h44-a5', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N6')), 'perfil_id', pg_temp.id(44901),
                         'nota', 'importada del prototipo', 'huella_origen', repeat('0', 64)),
      jsonb_build_object('lamina_id', 'h44-b', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N2')), 'perfil_id', pg_temp.id(44901),
                         'nota', 'importada del prototipo', 'huella_origen', repeat('2', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-uno', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N5'), pg_temp.c('N7')), 'perfil_id', pg_temp.id(44901),
                         'nota', 'importada del prototipo', 'huella_origen', repeat('3', 64)),
      jsonb_build_object('lamina_id', 'h44-imp-mal', 'tipo', 'aprobacion', 'gml_ids', jsonb_build_array(pg_temp.c('N8'), pg_temp.c('N9')), 'perfil_id', pg_temp.id(44901),
                         'd_cierre', jsonb_build_object('fuente', 'claudio', 'valor', 1.5),
                         'd_siguiente', jsonb_build_object('fuente', 'claudio', 'tiendas', 1, 'aperturas', 1, 'valor', 2),
                         'foto', '{}'::jsonb, 'nota', 'importada del prototipo', 'huella_origen', repeat('4', 64)))
  ) || extra $f$;

create or replace function pg_temp.conteo_tablas() returns jsonb language sql as $f$
  select jsonb_build_object(
    'laminas', (select count(*) from public.laminas), 'lamina_gml', (select count(*) from public.lamina_gml),
    'lamina_grupos_gmle', (select count(*) from public.lamina_grupos_gmle), 'lamina_grupo_equivalencias', (select count(*) from public.lamina_grupo_equivalencias),
    'plan_luis', (select count(*) from public.plan_luis), 'mesa_corridas', (select count(*) from public.mesa_corridas),
    'mesa_valores_tienda', (select count(*) from public.mesa_valores_tienda), 'mesa_valores_prototipo', (select count(*) from public.mesa_valores_prototipo),
    'decisiones_lamina', (select count(*) from public.decisiones_lamina)) $f$;

-- La «Otras» de G2 creada en la sección 2 se desactiva (edición normal) para que el prototipo traiga la suya. La línea Z1 da un GML libre a
-- la lámina con título repetido (`h44-imp-dup`).
update laminas set activo = false where id = 'h44-otras-g2';
insert into lineas (codigo, nombre, temporada) values ('H44Z1', 'LINEA Z1 H44', 'Verano');
insert into genero_mundo_linea (genero_id, mundo_id, linea_id) select pg_temp.c('G2'), pg_temp.c('M2'), id from lineas where codigo = 'H44Z1';
insert into res values ('cnt0', pg_temp.conteo_tablas());
-- I-1: topes (antes del candado, sin escribir nada).
create or replace function pg_temp.imp_grande(arreglo text, n integer) returns jsonb language sql as $f$
  select case arreglo
    when 'laminas' then pg_temp.imp(jsonb_build_object('laminas', (select jsonb_agg(jsonb_build_object('id', 'h44-t' || i, 'gml', '[]'::jsonb)) from generate_series(1, n) i)))
    when 'decisiones' then pg_temp.imp(jsonb_build_object('decisiones', (select jsonb_agg(jsonb_build_object('lamina_id', 'h44-t' || i, 'perfil_id', pg_temp.id(44901))) from generate_series(1, n) i)))
    when 'plan_luis' then pg_temp.imp(jsonb_build_object('plan_luis', (select jsonb_agg(jsonb_build_object('luis_grupo', 'h44-t' || i)) from generate_series(1, n) i)))
    when 'valores' then pg_temp.imp(jsonb_build_object('corrida', pg_temp.imp() -> 'corrida' || jsonb_build_object('valores',
                          (select jsonb_agg(jsonb_build_object('lamina_id', 'h44-t' || i)) from generate_series(1, n) i))))
    when 'gml' then pg_temp.imp(jsonb_build_object('laminas', jsonb_build_array(jsonb_build_object('id', 'h44-t1', 'gml',
                          (select jsonb_agg(jsonb_build_object('gml_id', pg_temp.id(480000 + i))) from generate_series(1, n) i)))))
    when 'grupos' then pg_temp.imp(jsonb_build_object('laminas', jsonb_build_array(jsonb_build_object('id', 'h44-t1', 'gml', '[]'::jsonb, 'grupos',
                          (select jsonb_agg(jsonb_build_object('grupo', 'g' || i)) from generate_series(1, n) i)))))
    when 'gml_total' then pg_temp.imp(jsonb_build_object('laminas', (select jsonb_agg(jsonb_build_object('id', 'h44-t' || j, 'gml',
                          (select jsonb_agg(jsonb_build_object('gml_id', pg_temp.id(480000 + j * 1000 + i))) from generate_series(1, 200) i))) from generate_series(1, 11) j)))
    when 'cuerpo' then pg_temp.imp(jsonb_build_object('relleno', repeat('x', 17000000)))
  end $f$;
insert into res
select 'imp_tope_' || x.a, pg_temp.sr('importar_mesa_prototipo', pg_temp.imp_grande(x.a, x.n))
from (values ('laminas', 401), ('decisiones', 401), ('plan_luis', 401), ('valores', 20001), ('gml', 201), ('grupos', 61), ('gml_total', 0),
             ('cuerpo', 0)) as x(a, n);
insert into res values ('imp_gml_rep', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp(jsonb_build_object('laminas', jsonb_build_array(
  jsonb_build_object('id', 'h44-imp-rep', 'genero_id', pg_temp.c('G2'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Repetido H44',
                     'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N8'), 'rol', 'propio'),
                                              jsonb_build_object('gml_id', pg_temp.c('N9'), 'rol', 'mal_clasificado', 'destino_gml_id', pg_temp.c('N8')),
                                              jsonb_build_object('gml_id', pg_temp.c('N9'), 'rol', 'propio'))))))));
insert into res values ('imp_sin_perfil', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp(jsonb_build_object('decisiones', jsonb_build_array(
  jsonb_build_object('lamina_id', 'h44-imp-uno', 'tipo', 'ajustes', 'gml_ids', jsonb_build_array(pg_temp.c('N5')), 'perfil_id', pg_temp.id(44903),
                     'huella_origen', repeat('1', 64)))))));
insert into res values ('imp_destino', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp(jsonb_build_object('laminas', jsonb_build_array(
  jsonb_build_object('id', 'h44-imp-destino', 'genero_id', pg_temp.c('G2'), 'mundo_id', pg_temp.c('M1'), 'titulo', 'Destino malo H44',
                     'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.c('N8'), 'rol', 'propio'),
                                              jsonb_build_object('gml_id', pg_temp.c('N9'), 'rol', 'mal_clasificado', 'destino_gml_id', pg_temp.c('N1')))))))));
insert into res values ('imp_sin_corrida', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp() - 'corrida'));
insert into res values ('cnt_err', pg_temp.conteo_tablas());
insert into res values ('imp1', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp()));
insert into res values ('cnt1', pg_temp.conteo_tablas());
insert into res values ('imp2', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp()));
insert into res values ('cnt2', pg_temp.conteo_tablas());
insert into res values ('imp3', pg_temp.sr('importar_mesa_prototipo', pg_temp.imp(jsonb_build_object('plan_luis', jsonb_build_array(
  jsonb_build_object('luis_grupo', 'h44-imp-uno', 'real_anterior', 100, 'real_ytd', 85, 'cierre', 125, 'siguiente', 130, 'archivo', 'datos2.json'))))));
insert into res values ('lc_proto', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.rk('imp1') ->> 'corrida_id')));
insert into res values ('lc_proto_mal', pg_temp.sr('mesa_leer_corrida', jsonb_build_object('corrida_id', pg_temp.rk('imp1') ->> 'corrida_id', 'lamina_ids', jsonb_build_array('h44-imp-mal'))));
insert into res values ('e_imp', pg_temp.est(jsonb_build_array('h44-imp-uno', 'h44-imp-mal')));
insert into res values ('d_corrida_proto', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0, jsonb_build_object('lamina_id', 'h44-b',
  'gml_ids', jsonb_build_array(pg_temp.c('N2')), 'corrida_id', pg_temp.rk('imp1') ->> 'corrida_id'))));
insert into res values ('d_corrida_motor_b', pg_temp.sr('registrar_decision_lamina', pg_temp.dl('ajustes', 0, jsonb_build_object('lamina_id', 'h44-b',
  'gml_ids', jsonb_build_array(pg_temp.c('N2'))))));

create or replace function pg_temp.omit(doc jsonb) returns text language sql as $f$
  select coalesce(string_agg(x.l, ' ' order by x.l collate "C"), '')
  from (select (e ->> 'tipo') || ':' || coalesce(e ->> 'id', e ->> 'n') || ':' || (e ->> 'motivo') || coalesce('/' || (e ->> 'detalle'), '') as l
          from jsonb_array_elements(doc -> 'omitidos') e) x $f$;

insert into r (caso, ok) values
  ('importador: perfil asignado que no es admin ni planner activo -> usuarios_sin_perfil con la lista; destino fuera de la lamina -> destino_invalido; sin corrida -> payload_invalido; NADA escrito',
    (select v ->> 'codigo' = 'usuarios_sin_perfil' and v -> 'perfiles' = jsonb_build_array(pg_temp.id(44903)) from res where k = 'imp_sin_perfil')
    and (select v ->> 'codigo' = 'destino_invalido' and v ->> 'lamina_id' = 'h44-imp-destino' and (v ->> 'gml_id')::uuid = pg_temp.c('N9')
           from res where k = 'imp_destino')
    and (select v ->> 'codigo' = 'payload_invalido' from res where k = 'imp_sin_corrida')
    and pg_temp.rk('cnt_err') = pg_temp.rk('cnt0')),
  ('I-1 importador: topes -> demasiado_grande con detalle y maximo (laminas 400, decisiones 400, plan_luis 400, valores 20000, gml 200 y grupos 60 por lamina, gml_total 2000, cuerpo 16 MB); NADA escrito',
    (select count(*) = 8 and bool_and(v ->> 'codigo' = 'demasiado_grande') from res where k like 'imp_tope_%')
    and (select v ->> 'detalle' = 'laminas' and (v ->> 'maximo')::integer = 400 from res where k = 'imp_tope_laminas')
    and (select v ->> 'detalle' = 'decisiones' and (v ->> 'maximo')::integer = 400 from res where k = 'imp_tope_decisiones')
    and (select v ->> 'detalle' = 'plan_luis' and (v ->> 'maximo')::integer = 400 from res where k = 'imp_tope_plan_luis')
    and (select v ->> 'detalle' = 'valores' and (v ->> 'maximo')::integer = 20000 from res where k = 'imp_tope_valores')
    and (select v ->> 'detalle' = 'gml' and (v ->> 'maximo')::integer = 200 from res where k = 'imp_tope_gml')
    and (select v ->> 'detalle' = 'grupos' and (v ->> 'maximo')::integer = 60 from res where k = 'imp_tope_grupos')
    and (select v ->> 'detalle' = 'gml_total' and (v ->> 'maximo')::integer = 2000 from res where k = 'imp_tope_gml_total')
    and (select v ->> 'detalle' = 'cuerpo' and (v ->> 'maximo')::integer = 16777216 from res where k = 'imp_tope_cuerpo')
    and pg_temp.rk('cnt_err') = pg_temp.rk('cnt0')),
  ('M-9 importador: un GML repetido en la misma lamina -> destino_invalido gml_repetido, NADA escrito',
    (select v ->> 'codigo' = 'destino_invalido' and v ->> 'detalle' = 'gml_repetido' and v ->> 'lamina_id' = 'h44-imp-rep'
            and (v ->> 'gml_id')::uuid = pg_temp.c('N9') from res where k = 'imp_gml_rep')
    and not exists (select 1 from laminas where id = 'h44-imp-rep')),
  ('importador, primera pasada: 3 laminas nuevas, 2 existentes sin tocar (una inactiva), 4 vinculos, 2 grupos, 1 plan de Luis, corrida prototipo, 3 valores y 2 decisiones',
    (select v ->> 'repetida' = 'false'
            and v -> 'conteos' = jsonb_build_object('laminas_creadas', 3, 'laminas_existentes', 2, 'vinculos', 4, 'grupos', 2,
                                                    'plan_luis_nuevos', 1, 'plan_luis_iguales', 0, 'plan_luis_reemplazados', 0,
                                                    'corrida_creada', true, 'valores', 3, 'decisiones', 2, 'decisiones_ya_importadas', 0)
       from res where k = 'imp1')
    and (select titulo = 'Polos H44' from laminas where id = 'h44-a')),
  ('importador: omitidos con motivo (GML en otra lamina, titulo ya tomado, valores de lamina inexistente y de tienda no valida, decision huerfana, con versiones de la mesa, grupo desconocido, d_siguiente descuadrado; I-4: lamina inactiva, lamina fuera del archivo, gml_ids distintos de la composicion; M-4: cifra con decimales)',
    pg_temp.omit(pg_temp.rk('imp1')) = 'decision:h44-a5:lamina_inactiva decision:h44-a:con_versiones_posteriores decision:h44-b:lamina_fuera_del_archivo decision:h44-imp-choca:lamina_inexistente decision:h44-imp-mal:decision_invalida/valores decision:h44-imp-otras:decision_invalida/d_siguiente_valor decision:h44-imp-otras:grupo_desconocido decision:h44-imp-uno:decision_invalida/gml_fuera_de_lamina lamina:h44-imp-choca:gml_en_otra_lamina lamina:h44-imp-dup:lamina_duplicada valores:1:lamina_inexistente valores:1:tienda_no_valida'
    and not exists (select 1 from decisiones_lamina where lamina_id in ('h44-a5', 'h44-b') and origen = 'prototipo')
    and pg_temp.omit(pg_temp.rk('imp2')) = pg_temp.omit(pg_temp.rk('imp1'))
    and not exists (select 1 from laminas where id = 'h44-imp-dup')),
  ('R35: Otras sin mundo con sus GML resueltos; mal clasificado guardado con su destino; laminas con origen prototipo y luis_grupo',
    (select es_otras and mundo_id is null and origen = 'prototipo' from laminas where id = 'h44-imp-otras')
    and (select rol = 'mal_clasificado' and destino_gml_id = pg_temp.c('N8') and activo from lamina_gml where lamina_id = 'h44-imp-mal' and gml_id = pg_temp.c('N9'))
    and (select rol = 'propio' and destino_gml_id is null from lamina_gml where lamina_id = 'h44-imp-mal' and gml_id = pg_temp.c('N8'))
    and (select luis_grupo = 'h44-imp-uno' and nota = 'del prototipo' from laminas where id = 'h44-imp-uno')),
  ('R35/I2: grupos «por definir» (sin vinculos de equivalencias), con descripcion libre y resto marcado',
    (select count(*) = 2 and bool_or(es_resto and grupo = 'Resto de GMLE') and bool_or(descripcion = 'texto libre del prototipo')
       from lamina_grupos_gmle where lamina_id = 'h44-imp-uno')
    and not exists (select 1 from lamina_grupo_equivalencias e join lamina_grupos_gmle g on g.id = e.grupo_id where g.lamina_id = 'h44-imp-uno')),
  ('corrida prototipo: version_motor 0, huellas de cargas y maestros = prototipo, archivo_prototipo, k_prima del corte; sus valores solo de laminas existentes y tiendas',
    (select origen = 'prototipo' and version_motor = 0 and huella_cargas = 'prototipo' and huella_maestros = 'prototipo'
            and archivo_prototipo ->> 'corte' = '2026-11-12' and k_prima = date '2026-11-01'
       from mesa_corridas where id = (pg_temp.rk('imp1') ->> 'corrida_id')::uuid)
    and (select count(*) from mesa_valores_prototipo where corrida_id = (pg_temp.rk('imp1') ->> 'corrida_id')::uuid) = 3
    and not exists (select 1 from mesa_valores_prototipo v join mesa_corridas c on c.id = v.corrida_id where c.origen <> 'prototipo')),
  ('R35 decision importada: version 1, origen prototipo, proyeccion_id NULL, corrida prototipo, autor y rol LEIDOS de perfiles (no del cuerpo), fecha_origen y huella',
    (select version = 1 and tipo = 'aprobacion' and origen = 'prototipo' and proyeccion_id is null
            and corrida_id = (pg_temp.rk('imp1') ->> 'corrida_id')::uuid and usuario_nombre = 'Planner H44' and rol = 'planner'
            and perfil_id = pg_temp.id(44902) and fecha_origen = timestamptz '2026-11-12 15:00:00+00' and huella_origen = repeat('a', 64)
            and foto ->> 'mix_origen' = 'prototipo' and (d_siguiente ->> 'valor')::integer = 140
       from decisiones_lamina where lamina_id = 'h44-imp-uno')),
  ('eqmix y foto.eqmix_efectivo traducidos de NOMBRE de grupo (sin importar mayusculas) al id del grupo de esa lamina',
    (select d.eqmix = jsonb_build_object(g1.id, 40) and d.foto -> 'eqmix_efectivo' = jsonb_build_object(g1.id, 40, g2.id, 60)
       from decisiones_lamina d
       join lamina_grupos_gmle g1 on g1.lamina_id = d.lamina_id and g1.grupo = 'Basicos'
       join lamina_grupos_gmle g2 on g2.lamina_id = d.lamina_id and g2.grupo = 'Resto de GMLE'
      where d.lamina_id = 'h44-imp-uno')),
  ('plan de Luis importado: incluye_aperturas desconocido por defecto, origen prototipo, quien importa, fecha del archivo',
    (select incluye_aperturas = 'desconocido' and origen = 'prototipo' and usuario_nombre = 'Admin H44' and fecha_archivo = date '2026-11-12'
       from plan_luis where luis_grupo = 'h44-imp-uno' and real_ytd = 80)),
  ('R21: la SEGUNDA pasada con lo mismo inserta 0 filas en las nueve tablas (repetida true, decisiones ya importadas 2, Luis igual 1)',
    (select v ->> 'repetida' = 'true' and (v #>> '{conteos,laminas_creadas}')::integer = 0 and (v #>> '{conteos,laminas_existentes}')::integer = 5
            and (v #>> '{conteos,vinculos}')::integer = 0 and (v #>> '{conteos,grupos}')::integer = 0 and (v #>> '{conteos,valores}')::integer = 0
            and (v #>> '{conteos,decisiones}')::integer = 0 and (v #>> '{conteos,decisiones_ya_importadas}')::integer = 2
            and (v #>> '{conteos,plan_luis_iguales}')::integer = 1 and (v #>> '{conteos,corrida_creada}') = 'false'
            and v ->> 'corrida_id' = pg_temp.rk('imp1') ->> 'corrida_id'
       from res where k = 'imp2')
    and pg_temp.rk('cnt2') = pg_temp.rk('cnt1')),
  ('importador: otras cifras de Luis desactivan la fila anterior e insertan otra (una sola activa por grupo y anio)',
    (select (v #>> '{conteos,plan_luis_reemplazados}')::integer = 1 from res where k = 'imp3')
    and (select count(*) = 2 and count(*) filter (where activo) = 1 and bool_and(activo = (real_ytd = 85)) from plan_luis where luis_grupo = 'h44-imp-uno')),
  ('mesa_leer_corrida de la corrida prototipo: valores por lamina x tienda (9 campos) y filtro por lamina_ids',
    (select v #>> '{corrida,origen}' = 'prototipo' and jsonb_array_length(v -> 'v') = 3 and jsonb_array_length(v -> 'laminas') = 2
            and jsonb_array_length(v -> 'gml') = 0 and (select bool_and(jsonb_array_length(t) = 9) from jsonb_array_elements(v -> 'v') t)
       from res where k = 'lc_proto')
    and (select jsonb_array_length(v -> 'v') = 1 and v -> 'laminas' = '["h44-imp-mal"]'::jsonb from res where k = 'lc_proto_mal')),
  ('M-3 registrar: la corrida PROTOTIPO del importador no sirve para ajustar ni aprobar (sin_corrida); la motor activa si',
    (select v ->> 'codigo' = 'sin_corrida' from res where k = 'd_corrida_proto')
    and (select (v #>> '{decision,version}')::integer = 1 from res where k = 'd_corrida_motor_b')),
  ('mesa_estado_laminas de las importadas: aprobacion vigente de origen prototipo (uno) y ajustes sin aprobacion (mal)',
    (select (e #>> '{aprobacion,version}')::integer = 1 and e #>> '{aprobacion,origen}' = 'prototipo' and e #>> '{aprobacion,proyeccion_id}' is null
       from pg_temp.esta(pg_temp.rk('e_imp'), 'h44-imp-uno') e)
    and (select e -> 'aprobacion' = 'null'::jsonb and e #>> '{ultima,tipo}' = 'ajustes'
       from pg_temp.esta(pg_temp.rk('e_imp'), 'h44-imp-mal') e));

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Privilegios de las funciones
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('anon y authenticated no ejecutan ninguna de las 7 funciones (42501); service_role si (lecturas con payload vacio responden)',
    not exists (select 1 from funcs f, (values ('anon'), ('authenticated')) as x(rol)
                 where pg_temp.estado(format('select public.%I(''{}''::jsonb)', f.f), x.rol) <> '42501')
    and pg_temp.estado($q$select public.mesa_estado_laminas('{}'::jsonb)$q$, 'service_role') = 'ok'
    and pg_temp.estado($q$select public.mesa_leer_corrida('{}'::jsonb)$q$, 'service_role') = 'ok'
    and pg_temp.estado($q$select public.mesa_vector2('{}'::jsonb)$q$, 'service_role') = 'ok'
    and (select (pg_temp.sr('registrar_decision_lamina', '{}'::jsonb)) ->> 'codigo' = 'decision_invalida')
    and (select (pg_temp.sr('guardar_corrida_mesa', '{}'::jsonb)) ->> 'codigo' = 'payload_invalido')
    and (select (pg_temp.sr('importar_mesa_prototipo', '{}'::jsonb)) ->> 'codigo' = 'payload_invalido'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
