-- Humo SQL de la migración 0064 (M8 · 08n, autoría de las marcas, marcador 08N1). Ficha:
-- docs/modulos/08n-importador-corrige-en-pantalla.md §2.2 y §6.1.
--   * idempotencia: la migración se aplica DOS veces seguidas dentro del humo, sin error; queda registrada una vez; la cuenta de marcas y
--     su `updated_at` no cambian (agregar columnas nulas no toca filas);
--   * estructura: `origen`, `perfil_id` y `usuario_nombre` existen, son nullable y sin default, con su tipo; las marcas que ya existían
--     quedan con las tres en nulo; RLS sigue activo y sin políticas; anon y authenticated siguen sin privilegios sobre `marcas`;
--   * `check` de `origen`: acepta los tres valores y nulo; rechaza 'otro' (23514);
--   * `check` de `usuario_nombre`: acepta 1 y 120 caracteres; rechaza '' y 121 (23514);
--   * FK `marcas_perfil_id_fkey`: a `perfiles(id)` con `on delete set null`; un perfil inexistente da 23503; borrar el perfil deja la marca
--     con `perfil_id` nulo y conserva `origen` y `usuario_nombre`;
--   * índice `marcas_perfil_id_idx` sobre `perfil_id`.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO (el humo incluye la
-- migración con `\i supabase/migrations/0064_autoria_marcas.sql`):
--   1. service postgresql start            (o pg_ctlcluster 16 main start)
--   2. bash scripts/validar-migraciones-local.sh
--   3. bash scripts/correr-humos.sh scripts/humo-0064.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Todo va dentro de UNA transacción que termina en `rollback`. Datos inventados (perfil «Humo 64 n», @example.invalid, marcas HUMO64-*).
\set ON_ERROR_STOP off
\pset pager off
begin;

alter role service_role bypassrls;

-- Foto de las marcas ANTES de volver a aplicar la migración (la base ya viene migrada por validar-migraciones-local.sh).
create temp table antes as
  select count(*)::integer as n, md5(coalesce(string_agg(id::text || ':' || updated_at::text, ',' order by id), '')) as huella
    from public.marcas;

\o /dev/null
\i supabase/migrations/0064_autoria_marcas.sql
\i supabase/migrations/0064_autoria_marcas.sql
\o

create temp table r (n serial, caso text, ok boolean);
create temp table privs (p text primary key);
insert into privs values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger');

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8064-' || lpad(n::text, 12, '0'))::uuid $f$;
-- Ejecuta y DESHACE siempre (para probar un `check` que debe aceptar sin dejar la fila): 'ok' o el SQLSTATE.
create or replace function pg_temp.prueba(q text) returns text language plpgsql as $f$
begin
  execute q;
  raise exception 'deshacer' using errcode = 'VT999';
exception when others then
  if sqlstate = 'VT999' then
    return 'ok';
  end if;
  return sqlstate;
end
$f$;
-- Un INSERT de marca válido salvo las tres columnas nuevas (texto SQL literal o `null`).
create or replace function pg_temp.ins(codigo text, origen text, perfil text, nombre_usuario text) returns text language sql as $f$
  select format('insert into public.marcas (codigo, nombre, agrupacion_marca_id, origen, perfil_id, usuario_nombre) values (%L, %L, (select id from public.agrupaciones_marca order by orden limit 1), %s, %s, %s)',
                codigo, 'Humo 64 ' || codigo, origen, perfil, nombre_usuario) $f$;

-- Fixture: un perfil inventado (planner: borrarlo no choca con `perfiles_conserva_admin`).
insert into auth.users (id, email) values (pg_temp.id(1), 'h64p@example.invalid');
insert into public.perfiles (id, email, nombre, rol, activo) values (pg_temp.id(1), 'h64p@example.invalid', 'Humo 64 P', 'planner', true);

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Idempotencia, estructura, filas viejas, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('idempotencia: aplicada dos veces dentro del humo sin error, registrada una sola vez en migraciones_aplicadas (con el marcador 08N1)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0064_autoria_marcas' and nota like '%08N1%') = 1),
  ('la cuenta de marcas y su updated_at no cambian al volver a aplicar la migracion',
    (select n from antes) = (select count(*) from public.marcas)
    and (select huella from antes) = (select md5(coalesce(string_agg(id::text || ':' || updated_at::text, ',' order by id), '')) from public.marcas)),
  ('las tres columnas existen, nullable y sin default: origen text, perfil_id uuid, usuario_nombre text',
    (select array_agg(column_name || ':' || udt_name || ':' || is_nullable || ':' || coalesce(column_default, '-') order by column_name)
       from information_schema.columns where table_schema = 'public' and table_name = 'marcas'
        and column_name in ('origen', 'perfil_id', 'usuario_nombre'))
    = array['origen:text:YES:-', 'perfil_id:uuid:YES:-', 'usuario_nombre:text:YES:-']),
  ('las tres columnas llevan comment que cita la 0064',
    (select count(*) from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'marcas' and c.column_name in ('origen', 'perfil_id', 'usuario_nombre')
        and col_description('public.marcas'::regclass, c.ordinal_position::integer) like '%0064%') = 3),
  ('las marcas que ya existian quedan con las tres columnas en nulo (sin relleno hacia atras)',
    (select count(*) from public.marcas where origen is not null or perfil_id is not null or usuario_nombre is not null) = 0),
  ('check marcas_origen_check con los tres valores de la ficha',
    (select pg_get_constraintdef(oid) like '%maestros%' and pg_get_constraintdef(oid) like '%carga_venta%'
            and pg_get_constraintdef(oid) like '%importador_compras%'
       from pg_constraint where conrelid = 'public.marcas'::regclass and conname = 'marcas_origen_check' and contype = 'c')),
  ('check marcas_usuario_nombre_len_check existe',
    (select count(*) from pg_constraint where conrelid = 'public.marcas'::regclass and conname = 'marcas_usuario_nombre_len_check' and contype = 'c') = 1),
  ('FK marcas_perfil_id_fkey: a perfiles con on delete set null (n); las FK de marcas son agrupacion y conjunto (restrict) y perfil (set null)',
    (select array_agg(conname::text || '=' || confrelid::regclass::text || '=' || confdeltype::text order by conname::text collate "C")
       from pg_constraint where conrelid = 'public.marcas'::regclass and contype = 'f')
    = array['marcas_agrupacion_marca_id_fkey=agrupaciones_marca=r', 'marcas_conjunto_marca_id_fkey=marcas=r', 'marcas_perfil_id_fkey=perfiles=n']),
  ('indice marcas_perfil_id_idx sobre perfil_id',
    (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'marcas' and indexname = 'marcas_perfil_id_idx'
       and indexdef like '%USING btree (perfil_id)') = 1),
  ('RLS activo en marcas y ninguna politica en public',
    (select relrowsecurity from pg_class where oid = 'public.marcas'::regclass)
    and (select count(*) from pg_policies where schemaname = 'public') = 0),
  ('anon y authenticated siguen sin ningun privilegio sobre marcas (ni sobre las columnas nuevas)',
    (select count(*) from privs cross join unnest(array['anon', 'authenticated']) ro(rol)
      where has_table_privilege(ro.rol, 'public.marcas', privs.p)) = 0
    and not has_column_privilege('authenticated', 'public.marcas', 'perfil_id', 'select')
    and not has_column_privilege('anon', 'public.marcas', 'usuario_nombre', 'select'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Los `check` en sus bordes
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('origen acepta maestros, carga_venta, importador_compras y nulo',
    pg_temp.prueba(pg_temp.ins('HUMO64-A', '''maestros''', 'null', 'null')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('HUMO64-B', '''carga_venta''', 'null', 'null')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('HUMO64-C', '''importador_compras''', 'null', 'null')) = 'ok'
    and pg_temp.prueba(pg_temp.ins('HUMO64-D', 'null', 'null', 'null')) = 'ok'),
  ('origen = ''otro'' (y en mayusculas) -> 23514',
    pg_temp.prueba(pg_temp.ins('HUMO64-E', '''otro''', 'null', 'null')) = '23514'
    and pg_temp.prueba(pg_temp.ins('HUMO64-F', '''MAESTROS''', 'null', 'null')) = '23514'),
  ('usuario_nombre acepta 1 y 120 caracteres; rechaza vacio y 121 (23514)',
    pg_temp.prueba(pg_temp.ins('HUMO64-G', 'null', 'null', quote_literal('x'))) = 'ok'
    and pg_temp.prueba(pg_temp.ins('HUMO64-H', 'null', 'null', quote_literal(repeat('x', 120)))) = 'ok'
    and pg_temp.prueba(pg_temp.ins('HUMO64-I', 'null', 'null', '''''')) = '23514'
    and pg_temp.prueba(pg_temp.ins('HUMO64-J', 'null', 'null', quote_literal(repeat('x', 121)))) = '23514'),
  ('perfil_id inexistente -> 23503',
    pg_temp.prueba(pg_temp.ins('HUMO64-K', '''maestros''', quote_literal(pg_temp.id(99)), '''Nadie''')) = '23503');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Borrar al usuario: la marca queda con perfil_id nulo y conserva origen y usuario_nombre
-- ---------------------------------------------------------------------------------------------------------------------
insert into public.marcas (codigo, nombre, agrupacion_marca_id, origen, perfil_id, usuario_nombre)
values ('HUMO64-Z', 'Humo 64 Z', (select id from public.agrupaciones_marca order by orden limit 1), 'importador_compras', pg_temp.id(1), 'Humo 64 P');

insert into r (caso, ok) values
  ('la marca de prueba queda con su autoria',
    (select count(*) from public.marcas where codigo = 'HUMO64-Z' and origen = 'importador_compras' and perfil_id = pg_temp.id(1)
       and usuario_nombre = 'Humo 64 P') = 1);

-- Como Auth: borrar el usuario borra el perfil en cascada, y el perfil pone en nulo `marcas.perfil_id`.
delete from auth.users where id = pg_temp.id(1);

insert into r (caso, ok) values
  ('borrar el usuario (cascada a perfiles) no falla y deja la marca con perfil_id nulo, origen y usuario_nombre intactos',
    (select count(*) from public.perfiles where id = pg_temp.id(1)) = 0
    and (select count(*) from public.marcas where codigo = 'HUMO64-Z' and origen = 'importador_compras' and perfil_id is null
           and usuario_nombre = 'Humo 64 P') = 1);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
select n, caso, ok from r order by n;
select count(*) as comprobaciones,
       count(*) filter (where ok is false) as fallos,
       count(*) filter (where ok is null) as sin_resultado
from r;

rollback;
