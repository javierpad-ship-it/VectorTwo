-- 0059 · Auditoría de la administración de usuarios y último admin (SEG 1, marcador `SEG1a`; versión `0.36.0 · SEG 1`; decisión 509).
--
-- Ficha: docs/modulos/seg1-correcciones-diagnostico.md §2.1 (D-06 y D-11), con la revisión del `arquitecto-revisor` (§13: I5, M3, M4 y
-- M5) y las respuestas de Javier (§12). Depende de 0000 (`perfiles`, `tg_set_updated_at`), 0013 (privilegios por defecto endurecidos),
-- 0035 (`migraciones_aplicadas`) y 0053 (rol `gerente_compras` en `perfiles_rol_check`).
--
-- QUÉ CREA:
--   1. Tabla `usuario_eventos`: historial de solo inserción de la administración de usuarios (crear, editar nombre, cambiar rol,
--      desactivar, reactivar, cambiar la contraseña de otro, eliminar y cambiar la propia contraseña).
--   2. Triggers `usuario_eventos_valida` (lista blanca de acción, rol del actor y claves de `antes`/`despues`), `usuario_eventos_inmutable`
--      (update y delete por fila) y `usuario_eventos_inmutable_truncate` (truncate por sentencia).
--   3. Función `guardar_perfil_usuario(p jsonb) returns jsonb`: el cambio de un perfil y sus eventos en UNA transacción (UE001, UE002).
--   4. Trigger `perfiles_conserva_admin` sobre `perfiles`: nunca queda el sistema sin un admin activo, ni con dos admins actuando a la
--      vez ni con el borrado en cascada desde `auth.users` (GoTrue).
--   5. Poscondición y registro en `migraciones_aplicadas`.
--
-- POR QUÉ `usuario_eventos` NO TIENE `activo` NI `updated_at`: es la excepción documentada de los historiales (`compra_eventos`,
-- `proveedor_eventos`): la fila nunca se edita.
-- POR QUÉ `objetivo_id` Y `actor_id` NO TIENEN FK: la auditoría tiene que sobrevivir al borrado de cualquiera de los dos y CONSERVAR el id.
-- Con `on delete set null` (el patrón de `proveedor_eventos`) se perdería justo el dato que ata los eventos de una cuenta borrada; además
-- el evento `eliminar` se inserta DESPUÉS de que Auth borró al usuario y su perfil en cascada, y con FK esa inserción fallaría. Las copias
-- `*_email` y `actor_nombre` dejan el historial legible. Sin FK, la tabla es inmutable sin excepciones (no hace falta el «salvo poner
-- `perfil_id` en nulo» de los otros historiales).
-- POR QUÉ LA LISTA BLANCA VA EN UN TRIGGER Y NO EN UN `check`: decisión 284. Un `check` solo se amplía con `drop constraint`; el trigger
-- se amplía con `create or replace function`. Que nunca entre una contraseña ni un token en `antes`/`despues` es un invariante de
-- seguridad: vive en la base y además en zod (R9).
--
-- REGLAS DE LA CASA: idempotente (`if not exists`, `create or replace`, `revoke`/`grant`/`comment` repetibles, registro con `on conflict
-- do nothing`); SIN `drop`, `delete`, `truncate` ni `update` a nivel de migración; funciones `security invoker` con `search_path = ''`,
-- todo calificado con `public.`, cuerpos SIN comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`); RLS activo sin
-- políticas (solo entra el backend con `service_role`). La poscondición es un bloque `do $$` que solo lee y falla en voz alta, como en
-- la 0055 a la 0058 (la ficha lo pide así, §2.1.5).
-- INOCUA PARA LA 0.35.6 · UX 12 (§2.5): la tabla y la función son nuevas y nadie las usa; el trigger solo actúa en el caso que la app ya
-- rechaza en TypeScript (`motivoRechazo`); en una carrera la 0.35.6 respondería un 400 genérico en vez del 409, pero nunca deja al
-- sistema sin admin.

-- ===========================================================================================================================================
-- 1. Tabla `usuario_eventos`
-- ===========================================================================================================================================
-- `solicitud_id` agrupa los eventos de una misma petición (un PATCH que cambia el rol y desactiva deja dos filas con el mismo valor).
-- `actor_rol` es el rol del actor AL ACTUAR: `cambiar_clave_propia` la hace cualquier rol, y el admin de hoy puede no serlo mañana.
-- Sin retención automática: los correos copiados son datos personales y entran en D-13 (fuera de alcance, §7).
create table if not exists public.usuario_eventos (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null,
  accion text not null,
  objetivo_id uuid not null,
  objetivo_email text not null
    constraint usuario_eventos_objetivo_email_len_check check (char_length(objetivo_email) between 3 and 320),
  actor_id uuid not null,
  actor_email text not null
    constraint usuario_eventos_actor_email_len_check check (char_length(actor_email) between 3 and 320),
  actor_nombre text
    constraint usuario_eventos_actor_nombre_len_check check (actor_nombre is null or char_length(actor_nombre) <= 120),
  actor_rol text not null,
  antes jsonb,
  despues jsonb,
  created_at timestamptz not null default now()
);

-- La lista del Historial (de lo más nuevo a lo más viejo, «Mostrar más» con cursor) y el filtro por usuario con la lista de usuarios
-- distintos (§3.5.5). Decenas de filas al año: no hacen falta más índices.
create index if not exists usuario_eventos_created_idx on public.usuario_eventos (created_at desc, id desc);
create index if not exists usuario_eventos_objetivo_idx on public.usuario_eventos (objetivo_id, created_at desc);

comment on table public.usuario_eventos is
  'SEG 1 (0059): historial de solo insercion de la administracion de usuarios. accion: crear, editar_nombre, cambiar_rol, desactivar, reactivar, cambiar_clave, eliminar, cambiar_clave_propia. objetivo_id y actor_id SIN FK a proposito (la auditoria sobrevive al borrado y conserva el id). antes y despues solo con email, nombre, rol y activo (trigger usuario_eventos_valida). Inmutable para todos los roles, service_role incluido.';

-- ===========================================================================================================================================
-- 2. Triggers de `usuario_eventos`
-- ===========================================================================================================================================
-- 2.1 Lista blanca (before insert, por fila). Rechaza con `check_violation` y mensaje `usuario_eventos_invalido: …` cuando la acción no
-- está en el catálogo de ocho, el rol del actor no es uno de los cuatro, o `antes`/`despues` no son nulos y no son un objeto o tienen
-- alguna clave fuera de {email, nombre, rol, activo}. El tipo se comprueba en un `if` aparte ANTES de restar claves: `jsonb - text[]`
-- falla con un escalar y con un arreglo resta elementos, no claves, y SQL no garantiza el orden de evaluación de un `or`. El mensaje no
-- repite valores ni claves de la fila (D-12: nada de datos de filas en los logs).
create or replace function public.tg_usuario_eventos_valida()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.accion is null or new.accion not in (
    'crear', 'editar_nombre', 'cambiar_rol', 'desactivar', 'reactivar', 'cambiar_clave', 'eliminar', 'cambiar_clave_propia'
  ) then
    raise exception 'usuario_eventos_invalido: accion fuera del catalogo' using errcode = 'check_violation';
  end if;
  if new.actor_rol is null or new.actor_rol not in ('admin', 'planner', 'comprador', 'gerente_compras') then
    raise exception 'usuario_eventos_invalido: actor_rol no es un rol valido' using errcode = 'check_violation';
  end if;
  if new.antes is not null then
    if pg_catalog.jsonb_typeof(new.antes) <> 'object' then
      raise exception 'usuario_eventos_invalido: antes no es un objeto' using errcode = 'check_violation';
    end if;
    if (new.antes operator(pg_catalog.-) array['email', 'nombre', 'rol', 'activo']) <> '{}'::jsonb then
      raise exception 'usuario_eventos_invalido: antes lleva claves fuera de email, nombre, rol y activo' using errcode = 'check_violation';
    end if;
  end if;
  if new.despues is not null then
    if pg_catalog.jsonb_typeof(new.despues) <> 'object' then
      raise exception 'usuario_eventos_invalido: despues no es un objeto' using errcode = 'check_violation';
    end if;
    if (new.despues operator(pg_catalog.-) array['email', 'nombre', 'rol', 'activo']) <> '{}'::jsonb then
      raise exception 'usuario_eventos_invalido: despues lleva claves fuera de email, nombre, rol y activo' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.tg_usuario_eventos_valida() from public, anon, authenticated;
grant execute on function public.tg_usuario_eventos_valida() to service_role;

comment on function public.tg_usuario_eventos_valida() is
  'SEG 1 (0059): trigger before insert de usuario_eventos. Lista blanca: accion en el catalogo de ocho, actor_rol en los cuatro roles, antes y despues nulos u objetos con claves solo de email, nombre, rol y activo. check_violation con mensaje usuario_eventos_invalido. Se amplia con create or replace (decision 284).';

create or replace trigger usuario_eventos_valida
  before insert on public.usuario_eventos
  for each row execute function public.tg_usuario_eventos_valida();

-- 2.2 Inmutable: el patrón de `tg_proveedor_eventos_inmutable` (0039) SIN la excepción de las FK (aquí no hay FK). Una sola función para
-- dos triggers: por fila (update y delete) y por sentencia (truncate: uno por fila no lo cubre). Vale para TODOS los roles, el dueño y
-- `service_role` incluidos. SQLSTATE `restrict_violation`. No toca `old` ni `new` (en TRUNCATE no existen).
create or replace function public.tg_usuario_eventos_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception '% es un registro inmutable: no admite cambios, borrados ni vaciado', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_usuario_eventos_inmutable() from public, anon, authenticated;
grant execute on function public.tg_usuario_eventos_inmutable() to service_role;

comment on function public.tg_usuario_eventos_inmutable() is
  'SEG 1 (0059): triggers usuario_eventos_inmutable (update y delete por fila) y usuario_eventos_inmutable_truncate (truncate por sentencia). Rechaza siempre con restrict_violation, tambien para service_role. Sin excepciones: la tabla no tiene FK.';

create or replace trigger usuario_eventos_inmutable
  before update or delete on public.usuario_eventos
  for each row execute function public.tg_usuario_eventos_inmutable();
create or replace trigger usuario_eventos_inmutable_truncate
  before truncate on public.usuario_eventos
  for each statement execute function public.tg_usuario_eventos_inmutable();

-- 2.3 RLS y privilegios: RLS activo sin políticas; `revoke all` a todos y después el grant exacto (patrón de la 0035 y la 0039): repetible
-- y sin depender de los privilegios por defecto. `service_role` solo `select` e `insert` (primera barrera; el trigger es la segunda).
alter table public.usuario_eventos enable row level security;
revoke all on public.usuario_eventos from public, anon, authenticated, service_role;
grant select, insert on public.usuario_eventos to service_role;

-- ===========================================================================================================================================
-- 3. `guardar_perfil_usuario(p jsonb) returns jsonb`
-- ===========================================================================================================================================
-- El cambio del perfil y sus eventos en UNA transacción: un cambio de rol o de estado nunca queda sin rastro, ni un rastro sin cambio.
-- Llamada desde la ruta: db.rpc("guardar_perfil_usuario", { p: { modo, objetivo_id, solicitud_id, actor, cambios } }).
--
-- ENTRADA (la arma solo el servidor, nunca el navegador):
--   p = { modo: 'crear' | 'editar', objetivo_id: uuid, solicitud_id: uuid,
--         actor: { id: uuid, email: text (3 a 320), nombre?: text (<= 120) | null, rol: uno de los cuatro },
--         cambios: crear  → { email (3 a 320), nombre?, rol }   (el perfil nace activo)
--                  editar → { nombre?, rol?, activo? } }
--   Cualquier clave fuera de la lista de su nivel o de su modo es UE002 `payload_invalido`: en particular `email` en `editar` (I5). El
--   correo no se edita desde Vector2 (lo gobierna Auth, S-02): así nadie deja el correo del perfil distinto del de Auth por esta vía.
--   `nombre` se recorta y el vacío vale nulo (como hace hoy la ruta con `nombre || null`), para que «calcular qué cambia de verdad» no
--   vea un cambio entre '' y nulo.
-- CREAR: inserta en `perfiles` (id, email, nombre, rol) y un evento `crear` con `despues = {email, nombre, rol, activo}`.
-- EDITAR: `select … for update` del perfil (UE001 `objetivo_no_encontrado` si no existe), calcula qué cambia de verdad, hace un `update`
--   por cada columna que cambia (solo de esa columna: el trigger `perfiles_conserva_admin` es `before update of rol, activo` y así solo se
--   dispara cuando de verdad se toca rol o activo) e inserta un evento por cambio efectivo: `editar_nombre`, `cambiar_rol` y `desactivar`
--   o `reactivar`, cada uno con solo la clave que cambió en `antes` y `despues`. Si nada cambia, no escribe nada.
-- SALIDA: { perfil: <fila de perfiles>, eventos: n }.
-- ERRORES: UE001 `objetivo_no_encontrado` (404 en la ruta); UE002 `payload_invalido: …` (500, error de programación); el `check_violation`
--   de `perfiles_conserva_admin` (409 en la ruta), que deshace la transacción entera, eventos incluidos. Un correo repetido al crear sale
--   con el 23505 de `perfiles_email_uniq`.
-- Las acciones que solo tocan Auth (`cambiar_clave`, `eliminar`, `cambiar_clave_propia`) NO pasan por aquí: la ruta las inserta directo en
-- `usuario_eventos` apenas Auth responde bien (R7).
create or replace function public.guardar_perfil_usuario(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  c_roles constant text[] := array['admin', 'planner', 'comprador', 'gerente_compras'];
  c_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_modo text;
  v_obj uuid;
  v_sol uuid;
  v_actor jsonb;
  v_actor_id uuid;
  v_actor_email text;
  v_actor_nombre text;
  v_actor_rol text;
  v_cambios jsonb;
  v_perfil public.perfiles%rowtype;
  v_email text;
  v_nombre text;
  v_rol text;
  v_activo boolean;
  v_n integer := 0;
begin
  if p is null or pg_catalog.jsonb_typeof(p) <> 'object' then
    raise exception 'payload_invalido: p no es un objeto' using errcode = 'UE002';
  end if;
  if (p operator(pg_catalog.-) array['modo', 'objetivo_id', 'solicitud_id', 'actor', 'cambios']) <> '{}'::jsonb then
    raise exception 'payload_invalido: p lleva claves fuera de modo, objetivo_id, solicitud_id, actor y cambios' using errcode = 'UE002';
  end if;
  if pg_catalog.jsonb_typeof(p -> 'modo') is distinct from 'string' or (p ->> 'modo') not in ('crear', 'editar') then
    raise exception 'payload_invalido: modo debe ser crear o editar' using errcode = 'UE002';
  end if;
  v_modo := p ->> 'modo';
  if pg_catalog.jsonb_typeof(p -> 'objetivo_id') is distinct from 'string' or (p ->> 'objetivo_id') !~ c_uuid then
    raise exception 'payload_invalido: objetivo_id no es uuid' using errcode = 'UE002';
  end if;
  v_obj := (p ->> 'objetivo_id')::uuid;
  if pg_catalog.jsonb_typeof(p -> 'solicitud_id') is distinct from 'string' or (p ->> 'solicitud_id') !~ c_uuid then
    raise exception 'payload_invalido: solicitud_id no es uuid' using errcode = 'UE002';
  end if;
  v_sol := (p ->> 'solicitud_id')::uuid;

  v_actor := p -> 'actor';
  if pg_catalog.jsonb_typeof(v_actor) is distinct from 'object' then
    raise exception 'payload_invalido: actor no es un objeto' using errcode = 'UE002';
  end if;
  if (v_actor operator(pg_catalog.-) array['id', 'email', 'nombre', 'rol']) <> '{}'::jsonb then
    raise exception 'payload_invalido: actor lleva claves fuera de id, email, nombre y rol' using errcode = 'UE002';
  end if;
  if pg_catalog.jsonb_typeof(v_actor -> 'id') is distinct from 'string' or (v_actor ->> 'id') !~ c_uuid then
    raise exception 'payload_invalido: actor.id no es uuid' using errcode = 'UE002';
  end if;
  v_actor_id := (v_actor ->> 'id')::uuid;
  if pg_catalog.jsonb_typeof(v_actor -> 'email') is distinct from 'string'
     or pg_catalog.char_length(v_actor ->> 'email') not between 3 and 320 then
    raise exception 'payload_invalido: actor.email falta o no tiene entre 3 y 320 caracteres' using errcode = 'UE002';
  end if;
  v_actor_email := v_actor ->> 'email';
  if coalesce(pg_catalog.jsonb_typeof(v_actor -> 'nombre'), 'null') not in ('string', 'null') then
    raise exception 'payload_invalido: actor.nombre no es texto' using errcode = 'UE002';
  end if;
  v_actor_nombre := nullif(pg_catalog.btrim(v_actor ->> 'nombre'), '');
  if pg_catalog.char_length(v_actor_nombre) > 120 then
    raise exception 'payload_invalido: actor.nombre tiene mas de 120 caracteres' using errcode = 'UE002';
  end if;
  if pg_catalog.jsonb_typeof(v_actor -> 'rol') is distinct from 'string' or not ((v_actor ->> 'rol') = any (c_roles)) then
    raise exception 'payload_invalido: actor.rol no es un rol valido' using errcode = 'UE002';
  end if;
  v_actor_rol := v_actor ->> 'rol';

  v_cambios := p -> 'cambios';
  if pg_catalog.jsonb_typeof(v_cambios) is distinct from 'object' then
    raise exception 'payload_invalido: cambios no es un objeto' using errcode = 'UE002';
  end if;
  if v_modo = 'crear' then
    if (v_cambios operator(pg_catalog.-) array['email', 'nombre', 'rol']) <> '{}'::jsonb then
      raise exception 'payload_invalido: cambios de crear lleva claves fuera de email, nombre y rol' using errcode = 'UE002';
    end if;
  else
    if (v_cambios operator(pg_catalog.-) array['nombre', 'rol', 'activo']) <> '{}'::jsonb then
      raise exception 'payload_invalido: cambios de editar lleva claves fuera de nombre, rol y activo' using errcode = 'UE002';
    end if;
  end if;
  if v_cambios ? 'nombre' then
    if pg_catalog.jsonb_typeof(v_cambios -> 'nombre') not in ('string', 'null') then
      raise exception 'payload_invalido: cambios.nombre no es texto' using errcode = 'UE002';
    end if;
    v_nombre := nullif(pg_catalog.btrim(v_cambios ->> 'nombre'), '');
    if pg_catalog.char_length(v_nombre) > 120 then
      raise exception 'payload_invalido: cambios.nombre tiene mas de 120 caracteres' using errcode = 'UE002';
    end if;
  end if;
  if v_cambios ? 'rol' or v_modo = 'crear' then
    if pg_catalog.jsonb_typeof(v_cambios -> 'rol') is distinct from 'string' or not ((v_cambios ->> 'rol') = any (c_roles)) then
      raise exception 'payload_invalido: cambios.rol falta o no es un rol valido' using errcode = 'UE002';
    end if;
    v_rol := v_cambios ->> 'rol';
  end if;
  if v_cambios ? 'activo' then
    if pg_catalog.jsonb_typeof(v_cambios -> 'activo') is distinct from 'boolean' then
      raise exception 'payload_invalido: cambios.activo no es booleano' using errcode = 'UE002';
    end if;
    v_activo := (v_cambios ->> 'activo')::boolean;
  end if;

  if v_modo = 'crear' then
    if pg_catalog.jsonb_typeof(v_cambios -> 'email') is distinct from 'string'
       or pg_catalog.char_length(v_cambios ->> 'email') not between 3 and 320 then
      raise exception 'payload_invalido: cambios.email falta o no tiene entre 3 y 320 caracteres' using errcode = 'UE002';
    end if;
    v_email := v_cambios ->> 'email';
    insert into public.perfiles (id, email, nombre, rol)
    values (v_obj, v_email, v_nombre, v_rol)
    returning * into v_perfil;
    insert into public.usuario_eventos
      (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_nombre, actor_rol, antes, despues)
    values
      (v_sol, 'crear', v_obj, v_perfil.email, v_actor_id, v_actor_email, v_actor_nombre, v_actor_rol, null,
       pg_catalog.jsonb_build_object('email', v_perfil.email, 'nombre', v_perfil.nombre, 'rol', v_perfil.rol, 'activo', v_perfil.activo));
    return pg_catalog.jsonb_build_object('perfil', pg_catalog.to_jsonb(v_perfil), 'eventos', 1);
  end if;

  select * into v_perfil from public.perfiles where id = v_obj for update;
  if not found then
    raise exception 'objetivo_no_encontrado' using errcode = 'UE001';
  end if;

  if v_cambios ? 'nombre' and v_nombre is distinct from v_perfil.nombre then
    update public.perfiles set nombre = v_nombre where id = v_obj;
    insert into public.usuario_eventos
      (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_nombre, actor_rol, antes, despues)
    values
      (v_sol, 'editar_nombre', v_obj, v_perfil.email, v_actor_id, v_actor_email, v_actor_nombre, v_actor_rol,
       pg_catalog.jsonb_build_object('nombre', v_perfil.nombre), pg_catalog.jsonb_build_object('nombre', v_nombre));
    v_n := v_n + 1;
  end if;
  if v_cambios ? 'rol' and v_rol is distinct from v_perfil.rol then
    update public.perfiles set rol = v_rol where id = v_obj;
    insert into public.usuario_eventos
      (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_nombre, actor_rol, antes, despues)
    values
      (v_sol, 'cambiar_rol', v_obj, v_perfil.email, v_actor_id, v_actor_email, v_actor_nombre, v_actor_rol,
       pg_catalog.jsonb_build_object('rol', v_perfil.rol), pg_catalog.jsonb_build_object('rol', v_rol));
    v_n := v_n + 1;
  end if;
  if v_cambios ? 'activo' and v_activo is distinct from v_perfil.activo then
    update public.perfiles set activo = v_activo where id = v_obj;
    insert into public.usuario_eventos
      (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_nombre, actor_rol, antes, despues)
    values
      (v_sol, case when v_activo then 'reactivar' else 'desactivar' end, v_obj, v_perfil.email, v_actor_id, v_actor_email,
       v_actor_nombre, v_actor_rol, pg_catalog.jsonb_build_object('activo', v_perfil.activo), pg_catalog.jsonb_build_object('activo', v_activo));
    v_n := v_n + 1;
  end if;

  if v_n > 0 then
    select * into v_perfil from public.perfiles where id = v_obj;
  end if;
  return pg_catalog.jsonb_build_object('perfil', pg_catalog.to_jsonb(v_perfil), 'eventos', v_n);
end;
$$;

revoke execute on function public.guardar_perfil_usuario(jsonb) from public, anon, authenticated;
grant execute on function public.guardar_perfil_usuario(jsonb) to service_role;

comment on function public.guardar_perfil_usuario(jsonb) is
  'SEG 1 (0059): cambio de un perfil y sus eventos en UNA transaccion. p = { modo crear|editar, objetivo_id, solicitud_id, actor { id, email, nombre, rol }, cambios }. crear: { email, nombre?, rol }, perfil activo y evento crear. editar: { nombre?, rol?, activo? } (email NO), for update del perfil, un update y un evento por cambio efectivo (editar_nombre, cambiar_rol, desactivar o reactivar); sin cambios no escribe. Devuelve { perfil, eventos }. UE001 objetivo_no_encontrado, UE002 payload_invalido; el check_violation de perfiles_conserva_admin deshace todo. Solo service_role.';

-- ===========================================================================================================================================
-- 4. Trigger `perfiles_conserva_admin` (D-11)
-- ===========================================================================================================================================
-- Barrera dura de «al menos un admin activo» (`motivoRechazo` de src/lib/usuarios/reglas.ts sigue como primera barrera, con los mensajes
-- buenos). Solo actúa cuando el cambio QUITA a un admin activo (degradarlo, desactivarlo o borrarlo); los demás `update` de `perfiles` no
-- esperan nada.
-- POR QUÉ EL CANDADO: es un candado de aviso de transacción. Con «A degrada a B» y «B degrada a A» a la vez, la segunda transacción
-- espera el `commit` de la primera y, como la función es `volatile`, su `exists` toma una instantánea nueva y ya ve el cambio confirmado:
-- queda aplicada exactamente una de las dos. La llave `hashtextextended('vector2:perfiles_conserva_admin', 0)` es un bigint estable,
-- derivado de un nombre con prefijo propio (M3): no choca con otros candados de aviso ni depende de una constante elegida a mano.
-- POR QUÉ UN TRIGGER Y NO SOLO LA FUNCIÓN: el DELETE de un usuario lo hace GoTrue (`auth.admin.deleteUser`) en `auth.users`, y el perfil
-- cae en cascada dentro de la transacción de GoTrue, fuera de cualquier función nuestra. El trigger es lo único que la alcanza: si el
-- borrado dejaría el sistema sin admin, GoTrue recibe el error y lo deshace todo (§3.5.4). La acción referencial corre con el rol dueño
-- de `perfiles` (`postgres`), igual que la cascada de hoy; se verifica en el hito (BC-G3).
create or replace function public.tg_perfiles_conserva_admin()
returns trigger
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol is distinct from 'admin' or not new.activo) then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vector2:perfiles_conserva_admin', 0));
    if not exists (select 1 from public.perfiles p where p.id <> old.id and p.rol = 'admin' and p.activo) then
      raise exception 'perfiles_conserva_admin: el sistema debe conservar al menos un administrador activo'
        using errcode = 'check_violation';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function public.tg_perfiles_conserva_admin() from public, anon, authenticated;
grant execute on function public.tg_perfiles_conserva_admin() to service_role;

comment on function public.tg_perfiles_conserva_admin() is
  'SEG 1 (0059, D-11): trigger before update of rol, activo or delete de perfiles. Si el cambio quita a un admin activo, toma pg_advisory_xact_lock(hashtextextended(''vector2:perfiles_conserva_admin'', 0)) y rechaza con check_violation (mensaje perfiles_conserva_admin) si no queda otro admin activo. Alcanza tambien el borrado en cascada desde auth.users.';

create or replace trigger perfiles_conserva_admin
  before update of rol, activo or delete on public.perfiles
  for each row execute function public.tg_perfiles_conserva_admin();

-- ===========================================================================================================================================
-- 5. Poscondición (falla en voz alta: aplicada como UNA consulta, como `execute_sql`, el `raise` revierte el archivo entero)
-- ===========================================================================================================================================
-- Solo lee. Los cuatro triggers por nombre y tabla (M5), las cuatro funciones; RLS activo; anon y authenticated sin ningún privilegio sobre
-- `usuario_eventos` ni sobre las funciones (tampoco por PUBLIC); `service_role` con exactamente `select` e `insert` sobre la tabla (se mira
-- solo si los roles existen, como en la 0057).
do $$
declare
  v_falta text;
  v_fn text;
  v_oid oid;
begin
  select string_agg(t.nombre, ', ' order by t.nombre) into v_falta
    from (values ('usuario_eventos_valida', 'public.usuario_eventos'),
                 ('usuario_eventos_inmutable', 'public.usuario_eventos'),
                 ('usuario_eventos_inmutable_truncate', 'public.usuario_eventos'),
                 ('perfiles_conserva_admin', 'public.perfiles')) as t(nombre, tabla)
   where not exists (
     select 1 from pg_catalog.pg_trigger tg
      where tg.tgname = t.nombre and tg.tgrelid = pg_catalog.to_regclass(t.tabla) and not tg.tgisinternal and tg.tgenabled <> 'D'
   );
  if v_falta is not null then
    raise exception '0059 poscondicion: faltan triggers: %', v_falta;
  end if;

  foreach v_fn in array array['public.tg_usuario_eventos_valida()', 'public.tg_usuario_eventos_inmutable()',
                              'public.tg_perfiles_conserva_admin()', 'public.guardar_perfil_usuario(jsonb)'] loop
    v_oid := pg_catalog.to_regprocedure(v_fn);
    if v_oid is null then
      raise exception '0059 poscondicion: falta la funcion %', v_fn;
    end if;
    if not exists (
      select 1 from pg_catalog.pg_proc p
       where p.oid = v_oid and not p.prosecdef and p.proconfig = array['search_path=""']
    ) then
      raise exception '0059 poscondicion: % no es security invoker con search_path vacio', v_fn;
    end if;
    select string_agg(r.rolname, ', ' order by r.rolname) into v_falta
      from pg_catalog.pg_roles r
     where r.rolname in ('anon', 'authenticated')
       and pg_catalog.has_function_privilege(r.oid, v_oid, 'EXECUTE');
    if v_falta is not null then
      raise exception '0059 poscondicion: ejecutan %: %', v_fn, v_falta;
    end if;
    if exists (
      select 1 from pg_catalog.pg_proc p, pg_catalog.aclexplode(p.proacl) x
       where p.oid = v_oid and x.grantee = 0 and x.privilege_type = 'EXECUTE'
    ) then
      raise exception '0059 poscondicion: PUBLIC ejecuta %', v_fn;
    end if;
  end loop;

  if not (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.usuario_eventos'::regclass) then
    raise exception '0059 poscondicion: usuario_eventos sin RLS';
  end if;

  select string_agg(r.rolname || ':' || pv.priv, ', ' order by r.rolname, pv.priv) into v_falta
    from pg_catalog.pg_roles r
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as pv(priv)
   where r.rolname in ('anon', 'authenticated')
     and pg_catalog.has_table_privilege(r.oid, 'public.usuario_eventos'::regclass, pv.priv);
  if v_falta is not null then
    raise exception '0059 poscondicion: anon o authenticated tienen privilegios sobre usuario_eventos: %', v_falta;
  end if;
  if exists (
    select 1 from pg_catalog.pg_class c, pg_catalog.aclexplode(c.relacl) x
     where c.oid = 'public.usuario_eventos'::regclass and x.grantee = 0
  ) then
    raise exception '0059 poscondicion: PUBLIC tiene privilegios sobre usuario_eventos';
  end if;

  if exists (select 1 from pg_catalog.pg_roles r where r.rolname = 'service_role') then
    select string_agg(pv.priv, ', ' order by pv.priv) into v_falta
      from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as pv(priv)
     where pg_catalog.has_table_privilege('service_role', 'public.usuario_eventos'::regclass, pv.priv)
           is distinct from (pv.priv in ('SELECT', 'INSERT'));
    if v_falta is not null then
      raise exception '0059 poscondicion: service_role sobre usuario_eventos no es exactamente select e insert (difiere en: %)', v_falta;
    end if;
  end if;
end
$$;

-- ===========================================================================================================================================
-- 6. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0059_auditoria_usuarios', 'SEG 1 (SEG1a): usuario_eventos de solo insercion (sin FK; lista blanca de accion, rol y claves por trigger; inmutable por fila y truncate), guardar_perfil_usuario (perfil y eventos en una transaccion; UE001, UE002; email no se edita) y trigger perfiles_conserva_admin con candado de aviso (al menos un admin activo, tambien con el borrado en cascada desde auth.users)')
on conflict (nombre) do nothing;
