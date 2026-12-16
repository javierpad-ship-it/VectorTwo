-- Humo SQL de la migración 0059 (SEG 1, marcador `SEG1a`: `usuario_eventos`, `guardar_perfil_usuario` y `perfiles_conserva_admin`; ficha
-- docs/modulos/seg1-correcciones-diagnostico.md §2.1.5):
--   * la migración se aplica DOS veces más al empezar (idempotencia) y queda registrada una sola vez;
--   * estructura: los 4 triggers y las 4 funciones (security invoker, search_path vacío), RLS activo sin políticas, anon y authenticated
--     sin ningún privilegio (tampoco por PUBLIC) y service_role con exactamente select e insert sobre `usuario_eventos`;
--   * `usuario_eventos`: inserción válida; rechazados (check_violation, `usuario_eventos_invalido:`) una acción desconocida
--     (`cerrar_sesiones`), un rol de actor que no existe, la clave `password` en `antes` o en `despues` y `antes`/`despues` que no son
--     objeto (arreglo, texto, número); UPDATE, DELETE y TRUNCATE rechazados por el trigger (restrict_violation) para el dueño y para
--     service_role con todos los privilegios, y por el permiso para service_role tal como queda;
--   * último admin: ANTES de probarlo se desactivan los demás admins de la semilla (M4), para que quede exactamente uno activo; degradarlo,
--     desactivarlo, borrar su perfil y borrarlo vía `auth.users` (cascada, el stub local) se rechazan con `perfiles_conserva_admin`; con un
--     segundo admin activo, degradar a uno de los dos pasa; el candado de aviso solo se toma cuando el cambio quita a un admin activo;
--   * `guardar_perfil_usuario`: `crear` (perfil activo y un evento `crear` con las 4 claves), `editar` con 0, 1 y 3 cambios (con el mismo
--     `solicitud_id`), reactivar, nombre vacío = nulo, `email` en `cambios` de `editar` → UE002 sin cambiar nada, objetivo inexistente →
--     UE001, payloads mal armados → UE002, y un rechazo del trigger del último admin no deja ni el cambio ni los eventos.
-- La concurrencia REAL (dos admins que se degradan a la vez desde dos conexiones) la prueba la integración de §6.2
-- (tests/integracion/usuarios-auditoria.int.test.ts): un humo corre en una sola sesión.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh
--   3. bash scripts/correr-humos.sh scripts/humo-0059.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Datos inventados. TODO va dentro de UNA transacción que termina en `rollback`: no deja nada escrito.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0059_auditoria_usuarios.sql
\i supabase/migrations/0059_auditoria_usuarios.sql
\o

-- En Supabase `service_role` tiene BYPASSRLS; en la base local también lo pone el script de validación (se repite por si acaso).
alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8059-' || lpad(n::text, 12, '0'))::uuid $f$;
create or replace function pg_temp.rk(n text) returns jsonb language sql as $f$ select v from res where res.k = $1 $f$;
create or replace function pg_temp.actor() returns jsonb language sql as $f$
  select jsonb_build_object('id', pg_temp.id(900), 'email', 'actor-h59@ejemplo.test', 'nombre', 'Actor H59', 'rol', 'admin') $f$;
create or replace function pg_temp.nev(o uuid, acc text default null) returns integer language sql as $f$
  select count(*)::integer from public.usuario_eventos where objetivo_id = o and (acc is null or accion = acc) $f$;
create or replace function pg_temp.admins() returns integer language sql as $f$
  select count(*)::integer from public.perfiles where rol = 'admin' and activo $f$;
create or replace function pg_temp.candado() returns boolean language sql as $f$
  select exists (
    select 1 from pg_locks l
     where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
       and ((l.classid::bigint << 32) | l.objid::bigint) = hashtextextended('vector2:perfiles_conserva_admin', 0)) $f$;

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
-- Mensaje del error que da `q` (o 'ok').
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
-- Llama a guardar_perfil_usuario como service_role (el rol de la API) y guarda la respuesta o el error en `res`.
create or replace function pg_temp.gpu(clave text, p jsonb) returns void language plpgsql as $f$
declare v jsonb;
begin
  begin
    set local role service_role;
    v := public.guardar_perfil_usuario(p);
    reset role;
  exception when others then
    reset role;
    v := jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
  end;
  insert into res (k, v) values (clave, v) on conflict (k) do update set v = excluded.v;
end
$f$;
-- Un evento válido de prueba (para insertar a mano), con lo que se quiera sobrescribir.
create or replace function pg_temp.ev_sql(accion text default 'cambiar_clave', antes text default 'null', despues text default 'null',
                                          actor_rol text default 'admin') returns text language sql as $f$
  select format($q$insert into public.usuario_eventos (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_nombre, actor_rol, antes, despues)
                  values (%L, %L, %L, 'objetivo-h59@ejemplo.test', %L, 'actor-h59@ejemplo.test', 'Actor H59', %L, %s, %s)$q$,
                pg_temp.id(800), accion, pg_temp.id(801), pg_temp.id(900), actor_rol, antes, despues) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura, RLS y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0059 aplicada tres veces (validacion + 2 en el humo) sin error y registrada UNA vez',
    (select count(*) from public.migraciones_aplicadas where nombre = '0059_auditoria_usuarios') = 1),
  ('los 4 triggers existen en su tabla: usuario_eventos_valida, usuario_eventos_inmutable, usuario_eventos_inmutable_truncate y perfiles_conserva_admin',
    (select count(*) from pg_trigger t where not t.tgisinternal and (
       (t.tgrelid = 'public.usuario_eventos'::regclass and t.tgname in ('usuario_eventos_valida', 'usuario_eventos_inmutable', 'usuario_eventos_inmutable_truncate'))
       or (t.tgrelid = 'public.perfiles'::regclass and t.tgname = 'perfiles_conserva_admin'))) = 4),
  ('usuario_eventos_inmutable_truncate es por sentencia y before truncate; perfiles_conserva_admin es before update of rol, activo or delete',
    exists (select 1 from pg_trigger where tgname = 'usuario_eventos_inmutable_truncate' and (tgtype & 1) = 0 and (tgtype & 32) = 32)
    and pg_get_triggerdef((select oid from pg_trigger where tgname = 'perfiles_conserva_admin')) ilike '%BEFORE DELETE OR UPDATE OF rol, activo ON public.perfiles%'),
  ('las 4 funciones son security invoker con search_path vacio',
    (select count(*) from pg_proc where oid in ('public.tg_usuario_eventos_valida()'::regprocedure, 'public.tg_usuario_eventos_inmutable()'::regprocedure,
       'public.tg_perfiles_conserva_admin()'::regprocedure, 'public.guardar_perfil_usuario(jsonb)'::regprocedure)
       and not prosecdef and proconfig = array['search_path=""']) = 4),
  ('anon y authenticated no ejecutan ninguna de las 4 funciones; service_role si ejecuta guardar_perfil_usuario',
    not exists (select 1 from (values ('anon'), ('authenticated')) x(rol),
                  (values ('public.tg_usuario_eventos_valida()'), ('public.tg_usuario_eventos_inmutable()'), ('public.tg_perfiles_conserva_admin()'),
                          ('public.guardar_perfil_usuario(jsonb)')) f(fn)
                 where has_function_privilege(x.rol, f.fn, 'EXECUTE'))
    and has_function_privilege('service_role', 'public.guardar_perfil_usuario(jsonb)', 'EXECUTE')),
  ('usuario_eventos: RLS activo y SIN politicas',
    (select relrowsecurity from pg_class where oid = 'public.usuario_eventos'::regclass)
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'usuario_eventos')),
  ('usuario_eventos: anon y authenticated sin ningun privilegio',
    not exists (select 1 from (values ('anon'), ('authenticated')) x(rol),
                  (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
                 where has_table_privilege(x.rol, 'public.usuario_eventos', p.priv))),
  ('usuario_eventos: service_role con exactamente select e insert',
    has_table_privilege('service_role', 'public.usuario_eventos', 'SELECT') and has_table_privilege('service_role', 'public.usuario_eventos', 'INSERT')
    and not exists (select 1 from (values ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
                     where has_table_privilege('service_role', 'public.usuario_eventos', p.priv))),
  ('usuario_eventos: objetivo_id y actor_id SIN clave foranea (la tabla no tiene ninguna FK)',
    not exists (select 1 from pg_constraint where conrelid = 'public.usuario_eventos'::regclass and contype = 'f'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. `usuario_eventos`: lista blanca e inmutabilidad
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('insercion valida como service_role (cambiar_clave, sin antes ni despues)', pg_temp.estado(pg_temp.ev_sql(), 'service_role') = 'ok'),
  ('insercion valida con antes y despues de las 4 claves permitidas',
    pg_temp.estado(pg_temp.ev_sql('editar_nombre', $j$'{"email":"a@b.c","nombre":"X","rol":"admin","activo":true}'$j$, $j$'{"nombre":null}'$j$), 'service_role') = 'ok'),
  ('las 8 acciones del catalogo se aceptan',
    (select bool_and(pg_temp.estado(pg_temp.ev_sql(a), 'service_role') = 'ok')
       from unnest(array['crear', 'editar_nombre', 'cambiar_rol', 'desactivar', 'reactivar', 'cambiar_clave', 'eliminar', 'cambiar_clave_propia']) a)),
  ('los 4 roles de actor se aceptan (cambiar_clave_propia la hace cualquier rol)',
    (select bool_and(pg_temp.estado(pg_temp.ev_sql('cambiar_clave_propia', 'null', 'null', x), 'service_role') = 'ok')
       from unnest(array['admin', 'planner', 'comprador', 'gerente_compras']) x)),
  ('accion desconocida (cerrar_sesiones) rechazada: 23514 y mensaje usuario_eventos_invalido:',
    pg_temp.estado(pg_temp.ev_sql('cerrar_sesiones'), 'service_role') = '23514'
    and pg_temp.mensaje(pg_temp.ev_sql('cerrar_sesiones'), 'service_role') like 'usuario_eventos_invalido:%'),
  ('actor_rol que no existe (root) rechazado: 23514', pg_temp.estado(pg_temp.ev_sql('crear', 'null', 'null', 'root'), 'service_role') = '23514'),
  ('clave password en antes rechazada: 23514, y el mensaje no repite el valor',
    pg_temp.estado(pg_temp.ev_sql('cambiar_clave', $j$'{"password":"secreta-h59"}'$j$), 'service_role') = '23514'
    and pg_temp.mensaje(pg_temp.ev_sql('cambiar_clave', $j$'{"password":"secreta-h59"}'$j$), 'service_role') not like '%secreta-h59%'),
  ('clave password en despues (junto a claves validas) rechazada: 23514',
    pg_temp.estado(pg_temp.ev_sql('cambiar_clave', 'null', $j$'{"nombre":"X","password":"x"}'$j$), 'service_role') = '23514'),
  ('token en despues rechazado: 23514', pg_temp.estado(pg_temp.ev_sql('cambiar_clave', 'null', $j$'{"access_token":"x"}'$j$), 'service_role') = '23514'),
  ('antes no objeto rechazado: arreglo, texto y numero (23514)',
    pg_temp.estado(pg_temp.ev_sql('crear', $j$'["email"]'$j$), 'service_role') = '23514'
    and pg_temp.estado(pg_temp.ev_sql('crear', $j$'"email"'$j$), 'service_role') = '23514'
    and pg_temp.estado(pg_temp.ev_sql('crear', $j$'1'$j$), 'service_role') = '23514'),
  ('despues no objeto rechazado (arreglo vacio): 23514', pg_temp.estado(pg_temp.ev_sql('crear', 'null', $j$'[]'$j$), 'service_role') = '23514'),
  ('anon y authenticated no insertan ni leen (42501)',
    pg_temp.estado(pg_temp.ev_sql(), 'anon') = '42501' and pg_temp.estado(pg_temp.ev_sql(), 'authenticated') = '42501'
    and pg_temp.estado('select * from public.usuario_eventos', 'anon') = '42501'
    and pg_temp.estado('select * from public.usuario_eventos', 'authenticated') = '42501');

insert into r (caso, ok) values
  ('UPDATE, DELETE y TRUNCATE como dueño: rechazados por el trigger (23001, mensaje inmutable)',
    pg_temp.estado($q$update public.usuario_eventos set actor_nombre = 'x'$q$) = '23001'
    and pg_temp.estado('delete from public.usuario_eventos') = '23001'
    and pg_temp.estado('truncate table public.usuario_eventos') = '23001'
    and pg_temp.mensaje('truncate table public.usuario_eventos') like '%inmutable%'),
  ('UPDATE, DELETE y TRUNCATE como service_role tal como queda: rechazados por el permiso (42501)',
    pg_temp.estado($q$update public.usuario_eventos set actor_nombre = 'x'$q$, 'service_role') = '42501'
    and pg_temp.estado('delete from public.usuario_eventos', 'service_role') = '42501'
    and pg_temp.estado('truncate table public.usuario_eventos', 'service_role') = '42501');

-- Segunda barrera: con TODOS los privilegios devueltos a service_role (se deshace con el rollback), el trigger sigue rechazando.
grant all on public.usuario_eventos to service_role;
insert into r (caso, ok) values
  ('UPDATE, DELETE y TRUNCATE como service_role con todos los privilegios: rechazados por el trigger (23001)',
    pg_temp.estado($q$update public.usuario_eventos set actor_nombre = 'x'$q$, 'service_role') = '23001'
    and pg_temp.estado('delete from public.usuario_eventos', 'service_role') = '23001'
    and pg_temp.estado('truncate table public.usuario_eventos', 'service_role') = '23001');
-- En una sentencia APARTE: si la misma sentencia leyera `usuario_eventos`, el TRUNCATE de arriba fallaría con 55006 («being used by active
-- queries») antes de llegar al trigger.
insert into r (caso, ok) values
  ('las filas insertadas siguen ahi, intactas', (select count(*) from public.usuario_eventos where objetivo_id = pg_temp.id(801)) = 14
    and not exists (select 1 from public.usuario_eventos where actor_nombre = 'x'));
revoke all on public.usuario_eventos from service_role;
grant select, insert on public.usuario_eventos to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. `guardar_perfil_usuario`
-- ---------------------------------------------------------------------------------------------------------------------
-- Usuarios de Auth del stub local (el perfil tiene FK a auth.users). 1 = admin H1, 2 = admin H2, 3 = planner P3.
insert into auth.users (id, email) values
  (pg_temp.id(1), 'admin1-h59@ejemplo.test'), (pg_temp.id(2), 'admin2-h59@ejemplo.test'), (pg_temp.id(3), 'planner3-h59@ejemplo.test');

select pg_temp.gpu('crear_h1', jsonb_build_object('modo', 'crear', 'objetivo_id', pg_temp.id(1), 'solicitud_id', pg_temp.id(101), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'admin1-h59@ejemplo.test', 'nombre', '  Admin Uno  ', 'rol', 'admin')));
select pg_temp.gpu('crear_p3', jsonb_build_object('modo', 'crear', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(103), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'planner3-h59@ejemplo.test', 'nombre', '', 'rol', 'planner')));

insert into r (caso, ok) values
  ('crear: devuelve el perfil activo y eventos = 1',
    (pg_temp.rk('crear_h1') -> 'eventos')::int = 1 and (pg_temp.rk('crear_h1') -> 'perfil' ->> 'activo')::boolean
    and pg_temp.rk('crear_h1') -> 'perfil' ->> 'rol' = 'admin' and pg_temp.rk('crear_h1') -> 'perfil' ->> 'id' = pg_temp.id(1)::text),
  ('crear: el perfil existe con nombre recortado; un nombre vacio queda nulo',
    (select nombre from public.perfiles where id = pg_temp.id(1)) = 'Admin Uno'
    and (select nombre is null from public.perfiles where id = pg_temp.id(3))),
  ('crear: un evento crear con antes nulo, despues {email, nombre, rol, activo} y el actor y la solicitud del payload',
    pg_temp.nev(pg_temp.id(1)) = 1
    and exists (select 1 from public.usuario_eventos e where e.objetivo_id = pg_temp.id(1) and e.accion = 'crear' and e.antes is null
                  and e.despues = jsonb_build_object('email', 'admin1-h59@ejemplo.test', 'nombre', 'Admin Uno', 'rol', 'admin', 'activo', true)
                  and e.solicitud_id = pg_temp.id(101) and e.actor_id = pg_temp.id(900) and e.actor_email = 'actor-h59@ejemplo.test'
                  and e.actor_nombre = 'Actor H59' and e.actor_rol = 'admin' and e.objetivo_email = 'admin1-h59@ejemplo.test'));

-- Ninguna de las operaciones de arriba quita a un admin activo: el candado de aviso todavía no se tomó.
update public.perfiles set nombre = 'Admin Uno bis' where id = pg_temp.id(1);
update public.perfiles set rol = 'comprador' where id = pg_temp.id(3);
update public.perfiles set rol = 'planner' where id = pg_temp.id(3);
insert into r (caso, ok) values
  ('el candado de aviso NO se toma con cambios que no quitan a un admin activo (crear, nombre de un admin, rol de un no admin)', not pg_temp.candado());
update public.perfiles set nombre = 'Admin Uno' where id = pg_temp.id(1);

-- editar sin cambios efectivos (mismos valores) y con cambios vacíos: no escribe nada.
select pg_temp.gpu('ed0', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(110), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', null, 'rol', 'planner', 'activo', true)));
select pg_temp.gpu('ed0b', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(111), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', '   ')));
select pg_temp.gpu('ed0c', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(112), 'actor', pg_temp.actor(),
  'cambios', '{}'::jsonb));
-- editar con 1 cambio (nombre).
select pg_temp.gpu('ed1', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(113), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', 'Planner Tres')));
-- editar con 3 cambios (nombre, rol y activo).
select pg_temp.gpu('ed3', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(114), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', 'Comprador Tres', 'rol', 'comprador', 'activo', false)));
-- reactivar.
select pg_temp.gpu('edr', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(115), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('activo', true)));

insert into r (caso, ok) values
  ('editar con los mismos valores: eventos = 0 y devuelve el perfil tal cual',
    (pg_temp.rk('ed0') -> 'eventos')::int = 0 and pg_temp.rk('ed0') -> 'perfil' ->> 'rol' = 'planner'),
  ('editar con nombre solo espacios sobre un nombre nulo: eventos = 0 (vacio = nulo)', (pg_temp.rk('ed0b') -> 'eventos')::int = 0),
  ('editar con cambios {}: eventos = 0', (pg_temp.rk('ed0c') -> 'eventos')::int = 0),
  ('editar sin cambios efectivos no dejo eventos (P3 solo tiene el de crear antes del primer cambio)',
    (select count(*) from public.usuario_eventos where objetivo_id = pg_temp.id(3) and solicitud_id in (pg_temp.id(110), pg_temp.id(111), pg_temp.id(112))) = 0),
  ('editar con 1 cambio: eventos = 1, editar_nombre con antes {nombre: null} y despues {nombre: Planner Tres}',
    (pg_temp.rk('ed1') -> 'eventos')::int = 1 and pg_temp.rk('ed1') -> 'perfil' ->> 'nombre' = 'Planner Tres'
    and exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(113) and accion = 'editar_nombre'
                  and antes = '{"nombre": null}'::jsonb and despues = '{"nombre": "Planner Tres"}'::jsonb)),
  ('editar con 3 cambios: eventos = 3 (editar_nombre, cambiar_rol, desactivar) con el MISMO solicitud_id, cada uno con solo su clave',
    (pg_temp.rk('ed3') -> 'eventos')::int = 3
    and (select array_agg(accion order by accion) from public.usuario_eventos where solicitud_id = pg_temp.id(114)) = array['cambiar_rol', 'desactivar', 'editar_nombre']
    and exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(114) and accion = 'cambiar_rol'
                  and antes = '{"rol": "planner"}'::jsonb and despues = '{"rol": "comprador"}'::jsonb)
    and exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(114) and accion = 'desactivar'
                  and antes = '{"activo": true}'::jsonb and despues = '{"activo": false}'::jsonb)),
  ('editar con 3 cambios: el perfil devuelto refleja los tres (el guardado, nombre y rol: despues se reactiva)',
    pg_temp.rk('ed3') -> 'perfil' ->> 'nombre' = 'Comprador Tres' and pg_temp.rk('ed3') -> 'perfil' ->> 'rol' = 'comprador'
    and not (pg_temp.rk('ed3') -> 'perfil' ->> 'activo')::boolean
    and exists (select 1 from public.perfiles where id = pg_temp.id(3) and nombre = 'Comprador Tres' and rol = 'comprador')),
  ('reactivar: un evento reactivar con antes {activo: false} y despues {activo: true}',
    (pg_temp.rk('edr') -> 'eventos')::int = 1
    and exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(115) and accion = 'reactivar'
                  and antes = '{"activo": false}'::jsonb and despues = '{"activo": true}'::jsonb));

-- Errores de payload (UE002) y objetivo inexistente (UE001). Ninguno escribe.
create temp table snap as select (select count(*) from public.usuario_eventos) as nev, (select md5(string_agg(to_jsonb(p)::text, ',' order by id)) from public.perfiles p) as hp;
select pg_temp.gpu('e_email', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(120), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'otro-h59@ejemplo.test')));
select pg_temp.gpu('e_email2', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(121), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', 'Con correo', 'email', 'otro-h59@ejemplo.test')));
select pg_temp.gpu('e_noex', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(777), 'solicitud_id', pg_temp.id(122), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('rol', 'planner')));
select pg_temp.gpu('e_modo', jsonb_build_object('modo', 'borrar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(123), 'actor', pg_temp.actor(), 'cambios', '{}'::jsonb));
select pg_temp.gpu('e_extra', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(124), 'actor', pg_temp.actor(), 'cambios', '{}'::jsonb, 'password', 'x'));
select pg_temp.gpu('e_clave', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(125), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('password', 'secreta-h59')));
select pg_temp.gpu('e_rol', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(126), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('rol', 'root')));
select pg_temp.gpu('e_activo', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(127), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('activo', 'false')));
select pg_temp.gpu('e_actor', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(128),
  'actor', pg_temp.actor() || '{"rol": "jefe"}', 'cambios', jsonb_build_object('nombre', 'X')));
select pg_temp.gpu('e_uuid', jsonb_build_object('modo', 'editar', 'objetivo_id', 'no-es-uuid', 'solicitud_id', pg_temp.id(129), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', 'X')));
select pg_temp.gpu('e_crear_sin_rol', jsonb_build_object('modo', 'crear', 'objetivo_id', pg_temp.id(2), 'solicitud_id', pg_temp.id(130), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'admin2-h59@ejemplo.test')));
select pg_temp.gpu('e_crear_activo', jsonb_build_object('modo', 'crear', 'objetivo_id', pg_temp.id(2), 'solicitud_id', pg_temp.id(131), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'admin2-h59@ejemplo.test', 'rol', 'admin', 'activo', false)));
select pg_temp.gpu('e_nombre_largo', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(3), 'solicitud_id', pg_temp.id(132), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', repeat('x', 121))));

insert into r (caso, ok) values
  ('editar con email en cambios: UE002 payload_invalido', pg_temp.rk('e_email') ->> 'error' = 'UE002' and pg_temp.rk('e_email') ->> 'msg' like 'payload_invalido:%'),
  ('editar con nombre y email: UE002 (no aplica el nombre)', pg_temp.rk('e_email2') ->> 'error' = 'UE002'),
  ('editar un objetivo inexistente: UE001 objetivo_no_encontrado', pg_temp.rk('e_noex') ->> 'error' = 'UE001' and pg_temp.rk('e_noex') ->> 'msg' = 'objetivo_no_encontrado'),
  ('modo desconocido, clave extra en p y password en cambios: UE002',
    pg_temp.rk('e_modo') ->> 'error' = 'UE002' and pg_temp.rk('e_extra') ->> 'error' = 'UE002' and pg_temp.rk('e_clave') ->> 'error' = 'UE002'),
  ('el mensaje de UE002 no repite la contraseña', pg_temp.rk('e_clave') ->> 'msg' not like '%secreta-h59%'),
  ('rol desconocido, activo como texto, rol de actor desconocido y objetivo_id que no es uuid: UE002',
    pg_temp.rk('e_rol') ->> 'error' = 'UE002' and pg_temp.rk('e_activo') ->> 'error' = 'UE002'
    and pg_temp.rk('e_actor') ->> 'error' = 'UE002' and pg_temp.rk('e_uuid') ->> 'error' = 'UE002'),
  ('crear sin rol y crear con activo: UE002', pg_temp.rk('e_crear_sin_rol') ->> 'error' = 'UE002' and pg_temp.rk('e_crear_activo') ->> 'error' = 'UE002'),
  ('nombre de mas de 120 caracteres: UE002', pg_temp.rk('e_nombre_largo') ->> 'error' = 'UE002'),
  ('ningun error escribio: ni eventos ni perfiles cambiaron',
    (select nev from snap) = (select count(*) from public.usuario_eventos)
    and (select hp from snap) = (select md5(string_agg(to_jsonb(p)::text, ',' order by id)) from public.perfiles p)),
  ('anon y authenticated no ejecutan guardar_perfil_usuario (42501)',
    pg_temp.estado($q$select public.guardar_perfil_usuario('{}'::jsonb)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.guardar_perfil_usuario('{}'::jsonb)$q$, 'authenticated') = '42501');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. `perfiles_conserva_admin`: el último admin activo
-- ---------------------------------------------------------------------------------------------------------------------
-- M4: ANTES de probar «el único admin», se desactivan los demás admins de la semilla (y cualquier otro admin activo) para que quede
-- EXACTAMENTE uno activo: H1. Cada desactivación pasa porque H1 sigue activo, y toma el candado de aviso.
update public.perfiles set activo = false where rol = 'admin' and activo and id <> pg_temp.id(1);
insert into r (caso, ok) values
  ('preparacion: queda exactamente un admin activo (H1) tras desactivar a los demas de la semilla',
    pg_temp.admins() = 1 and exists (select 1 from public.perfiles where id = pg_temp.id(1) and rol = 'admin' and activo)),
  ('quitar a un admin activo (habiendo otro) toma el candado de aviso hashtextextended(vector2:perfiles_conserva_admin, 0)', pg_temp.candado());

insert into r (caso, ok) values
  ('degradar al unico admin activo: rechazado (23514, perfiles_conserva_admin)',
    pg_temp.estado(format($q$update public.perfiles set rol = 'planner' where id = %L$q$, pg_temp.id(1)), 'service_role') = '23514'
    and pg_temp.mensaje(format($q$update public.perfiles set rol = 'planner' where id = %L$q$, pg_temp.id(1)), 'service_role') like 'perfiles_conserva_admin:%'),
  ('desactivar al unico admin activo: rechazado (23514)',
    pg_temp.estado(format($q$update public.perfiles set activo = false where id = %L$q$, pg_temp.id(1)), 'service_role') = '23514'),
  ('degradar y desactivar a la vez al unico admin activo: rechazado (23514)',
    pg_temp.estado(format($q$update public.perfiles set rol = 'comprador', activo = false where id = %L$q$, pg_temp.id(1))) = '23514'),
  ('borrar el perfil del unico admin activo: rechazado (23514)',
    pg_temp.estado(format($q$delete from public.perfiles where id = %L$q$, pg_temp.id(1))) = '23514'),
  ('borrar al unico admin activo via auth.users (cascada, como GoTrue): rechazado (23514, perfiles_conserva_admin) y auth.users intacto',
    pg_temp.estado(format($q$delete from auth.users where id = %L$q$, pg_temp.id(1))) = '23514'
    and pg_temp.mensaje(format($q$delete from auth.users where id = %L$q$, pg_temp.id(1))) like 'perfiles_conserva_admin:%'
    and exists (select 1 from auth.users where id = pg_temp.id(1))),
  ('cambiar el nombre del unico admin y re-escribir su rol y estado sin cambiarlos: pasa',
    pg_temp.estado(format($q$update public.perfiles set nombre = 'Admin Uno', rol = 'admin', activo = true where id = %L$q$, pg_temp.id(1)), 'service_role') = 'ok');

-- Vía guardar_perfil_usuario: el rechazo del trigger deshace la transacción entera (ni el cambio de nombre previo ni los eventos).
create temp table snap2 as select (select count(*) from public.usuario_eventos) as nev;
select pg_temp.gpu('ultimo', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(1), 'solicitud_id', pg_temp.id(140), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('nombre', 'No debe quedar', 'rol', 'planner')));
insert into r (caso, ok) values
  ('guardar_perfil_usuario que degradaria al unico admin: 23514 perfiles_conserva_admin',
    pg_temp.rk('ultimo') ->> 'error' = '23514' and pg_temp.rk('ultimo') ->> 'msg' like 'perfiles_conserva_admin:%'),
  ('...y no deja ni el cambio de nombre (que va antes en la funcion) ni ningun evento',
    (select nev from snap2) = (select count(*) from public.usuario_eventos)
    and not exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(140))
    and exists (select 1 from public.perfiles where id = pg_temp.id(1) and nombre = 'Admin Uno' and rol = 'admin' and activo));

-- Con un segundo admin activo (H2, creado con la función), degradar a uno de los dos pasa; el otro queda como único admin.
select pg_temp.gpu('crear_h2', jsonb_build_object('modo', 'crear', 'objetivo_id', pg_temp.id(2), 'solicitud_id', pg_temp.id(102), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('email', 'admin2-h59@ejemplo.test', 'nombre', 'Admin Dos', 'rol', 'admin')));
select pg_temp.gpu('degradar_h1', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(1), 'solicitud_id', pg_temp.id(141), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('rol', 'planner')));
select pg_temp.gpu('ultimo2', jsonb_build_object('modo', 'editar', 'objetivo_id', pg_temp.id(2), 'solicitud_id', pg_temp.id(142), 'actor', pg_temp.actor(),
  'cambios', jsonb_build_object('activo', false)));
insert into r (caso, ok) values
  ('con dos admins activos, degradar a uno pasa (guardar_perfil_usuario, eventos = 1, cambiar_rol admin -> planner)',
    (pg_temp.rk('crear_h2') -> 'eventos')::int = 1 and (pg_temp.rk('degradar_h1') -> 'eventos')::int = 1
    and exists (select 1 from public.usuario_eventos where solicitud_id = pg_temp.id(141) and accion = 'cambiar_rol'
                  and antes = '{"rol": "admin"}'::jsonb and despues = '{"rol": "planner"}'::jsonb)),
  ('al final queda exactamente un admin activo (H2)', pg_temp.admins() = 1 and exists (select 1 from public.perfiles where id = pg_temp.id(2) and rol = 'admin' and activo)),
  ('ahora H2 es el unico: desactivarlo con la funcion es 23514 y borrarlo via auth.users tambien',
    pg_temp.rk('ultimo2') ->> 'error' = '23514'
    and pg_temp.estado(format($q$delete from auth.users where id = %L$q$, pg_temp.id(2))) = '23514');
-- El borrado va en su propia sentencia: una subconsulta de la misma sentencia leería con la instantánea de antes del borrado.
insert into res (k, v) values ('borrar_h1_p3', to_jsonb(pg_temp.estado(format($q$delete from auth.users where id in (%L, %L)$q$, pg_temp.id(1), pg_temp.id(3)))));
insert into r (caso, ok) values
  ('borrar via auth.users a un admin que NO es el ultimo (H1 ya degradado) y a un no admin: pasa, con cascada al perfil',
    pg_temp.rk('borrar_h1_p3') #>> '{}' = 'ok'
    and not exists (select 1 from public.perfiles where id in (pg_temp.id(1), pg_temp.id(3)))),
  ('los eventos de las cuentas borradas sobreviven con su id (sin FK)',
    pg_temp.nev(pg_temp.id(1)) >= 2 and pg_temp.nev(pg_temp.id(3)) >= 5),
  ('un evento eliminar se inserta DESPUES de borrar al usuario (sin FK no falla)',
    pg_temp.estado(format($q$insert into public.usuario_eventos (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_rol, antes)
      values (%L, 'eliminar', %L, 'planner3-h59@ejemplo.test', %L, 'actor-h59@ejemplo.test', 'admin', '{"email": "planner3-h59@ejemplo.test", "rol": "comprador", "activo": true}')$q$,
      pg_temp.id(150), pg_temp.id(3), pg_temp.id(900)), 'service_role') = 'ok');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
