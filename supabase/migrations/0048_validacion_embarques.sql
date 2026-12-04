-- 0048 · Validación de embarques contra «Por recibir» (M8 · 08f, tarjetas de embarques; versión propuesta 0.22.4 · M8 f).
--
-- Ficha: docs/modulos/08f-tarjetas-de-embarques.md (§2 conceptos: validación y huella de contenido; §3.1 tabla; §3.2 funciones;
-- §6 reglas R-6 a R-9; §7 casos borde). Decisión propuesta D-08f-4. NUMERACIÓN: la 0047 sigue reservada para E3a de 07j; esta toma la
-- 0048 que la ficha le asigna (la 08e, que la proponía, pasa a la siguiente libre). Depende de 0000 (`tg_set_updated_at`), 0006
-- (`perfiles`), 0032 (`compra_embarques`, `compra_agrupador_eventos`), 0035 (`migraciones_aplicadas`) y 0036 (candados `for no key
-- update` de embarques).
--
-- SE APLICA ANTES DEL CÓDIGO DE 08f y es inocua para el código desplegado: una tabla NUEVA vacía y dos funciones NUEVAS. No toca tablas,
-- columnas, funciones ni triggers existentes. Sin seed ni backfill (ningún embarque nace validado).
--
-- Qué hace:
--   1. `compra_embarque_validaciones`: una fila por validación (quién revisó el embarque contra «Por recibir», con qué `revision` y qué
--      huella de contenido), con su cierre (`fin` = quitada | reemplazada). Una sola ABIERTA por embarque (índice único parcial).
--   2. Trigger de casi inmutabilidad `tg_compra_embarque_validacion_inmutable` (por fila y por sentencia).
--   3. Funciones `embarque_validar` y `embarque_quitar_validacion`, con su evento en `compra_agrupador_eventos` (acciones `validar` y
--      `quitar_validacion`; la columna `accion` no tiene `check`: el catálogo vive en zod).
--   4. RLS activo sin políticas, privilegios exactos, comentarios y registro en `migraciones_aplicadas`.
--
-- POR QUÉ TABLA Y NO COLUMNAS EN `compra_embarques` (ficha §3.1): escribir en el embarque dispararía `set_updated_at` y movería su
-- «Modificado por» sin que nadie lo modificara, tomaría el candado de fila de los movimientos y, si subiera la `revision`, invalidaría
-- los formularios abiertos de otros. Validar y quitar NO escriben en `compra_embarques`: solo lo BLOQUEAN (`for no key update`, 0036)
-- para serializarse con quien lo edita y leer una `revision` firme. La tabla guarda además el historial sin parsear eventos.
--
-- POR QUÉ LA HUELLA LA CALCULA TYPESCRIPT (ficha §2 y §3.2): la huella cubre lo que la `revision` del embarque no ve (editar una compra,
-- registrar recepciones, recargar «Por recibir») y depende del pendiente FIFO de M8, que vive en TypeScript. La base solo la guarda (32
-- hexadecimales en minúscula, el md5 de `src/lib/curvas/huellas.ts`). El servicio la recalcula con una lectura fresca justo antes del
-- RPC; el hueco que queda (una compra editada entre esa lectura y el candado) solo produce una validación que nace desactualizada.
--
-- Idempotente: `create table if not exists`, `create index if not exists`, `create or replace function`, `create or replace trigger`,
-- `revoke`/`grant`/`comment` repetibles y registro final con `on conflict do nothing`. Sin `do $$ ... $$`. Sin `drop`, `delete`,
-- `truncate` ni `update` A NIVEL DE MIGRACIÓN; dentro de las funciones sí hay `insert` y `update` (es su trabajo).
--
-- Seguridad: RLS activo y SIN políticas (solo entra el backend con `service_role`); `revoke all` a public, anon, authenticated y
-- service_role y luego el `grant` exacto (`select, insert, update`: sin `delete`, `truncate`, `trigger` ni `references`). Funciones
-- `security invoker`, `search_path` vacío, todo calificado, sin SQL dinámico, `execute` solo para `service_role`. Las funciones NO
-- comprueban el rol de la persona: lo hace el guard `requirePlanner` de la ruta (ficha §4.3, R-10).
--
-- Los cuerpos de las funciones van sin comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`): lo que hay que saber
-- de cada una está aquí, encima. Todos los identificadores miden <= 63 caracteres.

-- ===========================================================================================================================================
-- 1. `compra_embarque_validaciones` (ficha §3.1)
-- ===========================================================================================================================================
-- Una fila por validación. `created_at` es «validado el». Abierta = `fin_at is null`; al quitarla o reemplazarla se llenan, UNA vez,
-- `fin`, `fin_at` y `fin_por_*` (el trigger de §2 lo exige). `fin` (zod `FINES_VALIDACION`): quitada | reemplazada, sin `check` de
-- catálogo, como el resto de catálogos de M8.
--   * `embarque_id`: `restrict` (un embarque con validaciones no se borra; de todos modos los embarques nunca se borran, se cancelan).
--   * `validado_revision`: `compra_embarques.revision` al validar. Vigente si sigue igual Y la huella también (ficha §2, R-5).
--   * `validado_huella`: huella de contenido de la ficha §2. El `check` exige el md5 hexadecimal en minúscula (32 caracteres): más
--     estricto que el «char_length = 32» de la ficha e igual al regex del zod `validarEmbarqueSchema`.
--   * `unidades_por_ingresar` y `resumen` (copia de `ingreso.por_mes`: `[{ mes, unidades }]`): lo que se vio al validar, para el historial.
--   * `validado_por_id` y `fin_por_id`: `set null` si se borra el perfil (decisión 60); el nombre queda en `*_nombre`.
--   * `fin_por_check`: sin cierre no hay autor de cierre (red de seguridad; la función siempre los escribe juntos).
create table if not exists public.compra_embarque_validaciones (
  id uuid primary key default gen_random_uuid(),
  embarque_id uuid not null
    constraint compra_embarque_validaciones_embarque_id_fkey
      references public.compra_embarques(id) on delete restrict,
  validado_revision integer not null
    constraint compra_embarque_validaciones_revision_check
      check (validado_revision >= 0),
  validado_huella text not null
    constraint compra_embarque_validaciones_huella_check
      check (validado_huella ~ '^[0-9a-f]{32}$'),
  unidades_por_ingresar integer not null
    constraint compra_embarque_validaciones_unidades_check
      check (unidades_por_ingresar >= 0),
  resumen jsonb not null default '[]'::jsonb
    constraint compra_embarque_validaciones_resumen_check
      check (jsonb_typeof(resumen) = 'array'),
  nota text
    constraint compra_embarque_validaciones_nota_len_check
      check (nota is null or char_length(nota) <= 200),
  validado_por_id uuid
    constraint compra_embarque_validaciones_validado_por_id_fkey
      references public.perfiles(id) on delete set null,
  validado_por_nombre text not null,
  fin text,
  fin_at timestamptz,
  fin_por_id uuid
    constraint compra_embarque_validaciones_fin_por_id_fkey
      references public.perfiles(id) on delete set null,
  fin_por_nombre text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compra_embarque_validaciones_fin_check
    check ((fin is null) = (fin_at is null)),
  constraint compra_embarque_validaciones_fin_por_check
    check (fin is not null or (fin_por_id is null and fin_por_nombre is null))
);

-- Historial de un embarque (las últimas 10 del detalle) y FK de `embarque_id`.
create index if not exists compra_embarque_validaciones_embarque_created_idx
  on public.compra_embarque_validaciones (embarque_id, created_at desc);
-- R-6: como máximo UNA validación abierta por embarque. `embarque_id` es `not null`, así que no hace falta el truco del `coalesce`. Sirve
-- también a `leerValidacionesAbiertas` (todas las abiertas de la lista, una sola sentencia).
create unique index if not exists compra_embarque_validaciones_abierta_uidx
  on public.compra_embarque_validaciones (embarque_id) where fin_at is null;
-- FK a perfiles (advisor `unindexed_foreign_keys`; además, el `set null` al borrar un perfil busca por ellas).
create index if not exists compra_embarque_validaciones_validado_por_id_idx
  on public.compra_embarque_validaciones (validado_por_id);
create index if not exists compra_embarque_validaciones_fin_por_id_idx
  on public.compra_embarque_validaciones (fin_por_id);

create or replace trigger set_updated_at before update on public.compra_embarque_validaciones
  for each row execute function public.tg_set_updated_at();

comment on table public.compra_embarque_validaciones is
  'M8 08f: validaciones de un embarque contra Por recibir (una fila por validacion; created_at = validado el). Abierta = fin_at nulo; como maximo una abierta por embarque (compra_embarque_validaciones_abierta_uidx). Vigente si compra_embarques.revision = validado_revision y la huella de contenido (TS) = validado_huella. Casi inmutable: tg_compra_embarque_validacion_inmutable solo admite el cierre unico (fin, fin_at, fin_por_*) y el set null de validado_por_id/fin_por_id por borrado de perfil; rechaza delete y truncate, tambien para service_role. La escriben solo embarque_validar y embarque_quitar_validacion.';
comment on column public.compra_embarque_validaciones.validado_revision is
  'compra_embarques.revision al validar. Si cambia, la validacion esta desactualizada por revision.';
comment on column public.compra_embarque_validaciones.validado_huella is
  'Huella de contenido del embarque al validar (md5 hexadecimal en minuscula calculado en TypeScript: periodo_llegada, estado y por asignacion activa id, unidades, pendiente, mes de ingreso, paquete, estado y revision de la compra). Si cambia, desactualizada por contenido.';
comment on column public.compra_embarque_validaciones.unidades_por_ingresar is
  'Unidades por ingresar (solo compras que cuentan) que se vieron al validar. Historial.';
comment on column public.compra_embarque_validaciones.resumen is
  'Copia de ingreso.por_mes al validar: [{ mes aaaa-mm, unidades }]. Historial.';
comment on column public.compra_embarque_validaciones.fin is
  'Catalogo en zod (FINES_VALIDACION): quitada | reemplazada. Nulo mientras esta abierta.';

-- ===========================================================================================================================================
-- 2. Trigger de casi inmutabilidad (ficha §3.1, R-9)
-- ===========================================================================================================================================
-- Patrón de `tg_compra_agrupador_inmutable` (0032), con dos excepciones en vez de una. Rechaza DELETE, TRUNCATE (trigger por sentencia:
-- uno por fila no lo cubre) y todo UPDATE salvo:
--   (a) EL CIERRE, una sola vez: la fila estaba abierta (`fin`, `fin_at`, `fin_por_id` y `fin_por_nombre` nulos), queda con `fin` y
--       `fin_at` llenos y no cambia ninguna otra columna (salvo `fin_por_*` y `updated_at`). Un segundo cierre falla: ya no estaba abierta.
--   (b) EL BORRADO DE UN PERFIL: la FK `on delete set null` pone `validado_por_id` o `fin_por_id` en nulo; no cambia nada más (salvo
--       `updated_at`) y al menos una de las dos pasa de un valor a nulo (un UPDATE que no cambia nada también se rechaza).
-- `updated_at` se excluye de la comparación porque lo mueve `set_updated_at` (que corre DESPUÉS: los triggers `before` de fila se
-- disparan por orden alfabético y `compra_embarque_validaciones_inmutable` < `set_updated_at`) o quien escribe. Vale también para
-- `service_role` y para el dueño. SQLSTATE `restrict_violation`. Las ramas de DELETE y TRUNCATE no tocan `old` ni `new`.
create or replace function public.tg_compra_embarque_validacion_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.fin is null and old.fin_at is null and old.fin_por_id is null and old.fin_por_nombre is null
       and new.fin is not null and new.fin_at is not null
       and (to_jsonb(new) - array['fin', 'fin_at', 'fin_por_id', 'fin_por_nombre', 'updated_at'])
         = (to_jsonb(old) - array['fin', 'fin_at', 'fin_por_id', 'fin_por_nombre', 'updated_at']) then
      return new;
    end if;
    if (to_jsonb(new) - array['validado_por_id', 'fin_por_id', 'updated_at'])
         = (to_jsonb(old) - array['validado_por_id', 'fin_por_id', 'updated_at'])
       and (new.validado_por_id is null or new.validado_por_id = old.validado_por_id)
       and (new.fin_por_id is null or new.fin_por_id = old.fin_por_id)
       and (new.validado_por_id is distinct from old.validado_por_id or new.fin_por_id is distinct from old.fin_por_id) then
      return new;
    end if;
  end if;
  raise exception '% es un registro casi inmutable: solo admite cerrar una validacion abierta (una vez) y el set null por borrado de perfil', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_compra_embarque_validacion_inmutable() from public, anon, authenticated;
grant execute on function public.tg_compra_embarque_validacion_inmutable() to service_role;

comment on function public.tg_compra_embarque_validacion_inmutable() is
  'M8 08f: trigger de compra_embarque_validaciones. Rechaza delete, truncate y todo update salvo (a) el cierre unico de una validacion abierta (fin, fin_at, fin_por_id, fin_por_nombre) y (b) poner validado_por_id o fin_por_id en NULL (FK set null al borrar un perfil). Vale tambien para service_role.';

create or replace trigger compra_embarque_validaciones_inmutable
  before update or delete on public.compra_embarque_validaciones
  for each row execute function public.tg_compra_embarque_validacion_inmutable();
create or replace trigger compra_embarque_validaciones_sin_vaciado
  before truncate on public.compra_embarque_validaciones
  for each statement execute function public.tg_compra_embarque_validacion_inmutable();

-- ===========================================================================================================================================
-- 3. `embarque_validar` (ficha §3.2, R-6, R-7, R-8)
-- ===========================================================================================================================================
-- `p_actor = { perfil_id, nombre }`, como el resto de funciones de agrupadores. Orden:
--   1. Bloquea el embarque `for no key update` (0036: misma exclusión entre escritores que `for update`, sin chocar con el `key share`
--      de las FK que apuntan al embarque, incluida la de esta tabla y la de `compra_agrupador_eventos`). Solo espera al embarque: no
--      puede cerrar un ciclo con otra función de agrupadores (orden global viajes -> embarques -> compras).
--   2. `no_encontrado` si no existe; `agrupador_cambio` si `revision <> p_revision` (o nula): el que valida vio otro embarque; después
--      `no_editable` si está cancelado (mismo orden que `cambiar_estado_agrupador`: primero la revisión, después el estado).
--   3. Si hay una abierta, la cierra con `fin = 'reemplazada'` (R-6: en la misma transacción; el índice único parcial es la segunda
--      barrera). Dos personas que validan a la vez se serializan en el candado: la segunda reemplaza a la primera si la revisión sigue
--      igual (ficha §7).
--   4. Inserta la validación y el evento `validar` (`despues` = { validacion_id, revision, huella, unidades, resumen }, `antes` = la
--      reemplazada o nulo, `motivo` = nota, `resumen` «Validado: 12.400 u por ingresar (mar-2027 y abr-2027)»; con 0 u, «Validado: sin
--      unidades por ingresar»). Los meses salen de `p_resumen` ordenados (`aaaa-mm` -> `mmm-aaaa` con los meses cortos de es-PE: «set»
--      para septiembre, como `MESES_CORTOS`); las unidades con punto de miles.
--   5. NO escribe en `compra_embarques`: no sube la `revision` ni toca `updated_at` / `updated_by_*` (R-7).
-- Devuelve { ok: true, validacion_id, reemplazada_id } o { ok: false, motivo }. Un `p_huella`, `p_unidades`, `p_resumen` o `p_nota`
-- fuera de forma (que zod ya rechaza) lo frenan los `check` de la tabla con un error: es un fallo del llamador y debe verse.
create or replace function public.embarque_validar(
  p_embarque_id uuid,
  p_revision integer,
  p_huella text,
  p_unidades integer,
  p_resumen jsonb,
  p_nota text,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_nota text := nullif(btrim(p_nota), '');
  v_resumen jsonb := coalesce(p_resumen, '[]'::jsonb);
  v_emb public.compra_embarques%rowtype;
  v_ant public.compra_embarque_validaciones%rowtype;
  v_antes jsonb;
  v_id uuid;
  v_meses text;
  v_texto text;
begin
  select * into v_emb from public.compra_embarques where id = p_embarque_id for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;
  if p_revision is null or v_emb.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'agrupador_cambio');
  end if;
  if v_emb.estado = 'cancelado' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;

  select * into v_ant
    from public.compra_embarque_validaciones
   where embarque_id = p_embarque_id and fin_at is null
   for update;
  if found then
    v_antes := jsonb_build_object(
      'validacion_id', v_ant.id, 'revision', v_ant.validado_revision, 'huella', v_ant.validado_huella,
      'unidades', v_ant.unidades_por_ingresar, 'resumen', v_ant.resumen
    );
    update public.compra_embarque_validaciones
       set fin = 'reemplazada', fin_at = now(), fin_por_id = v_perfil, fin_por_nombre = v_nombre_actor
     where id = v_ant.id;
  end if;

  insert into public.compra_embarque_validaciones (
    embarque_id, validado_revision, validado_huella, unidades_por_ingresar, resumen, nota, validado_por_id, validado_por_nombre
  )
  values (
    p_embarque_id, v_emb.revision, p_huella, p_unidades, v_resumen, v_nota, v_perfil, v_nombre_actor
  )
  returning id into v_id;

  if jsonb_typeof(v_resumen) = 'array' then
    select string_agg(x.etiqueta, ', ' order by x.mes)
      into v_meses
      from (
        select
          m.mes,
          case
            when m.mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
              (array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'])[substr(m.mes, 6, 2)::integer]
              || '-' || substr(m.mes, 1, 4)
            else m.mes
          end as etiqueta
        from (
          select distinct e ->> 'mes' as mes
          from jsonb_array_elements(v_resumen) e
          where jsonb_typeof(e) = 'object' and nullif(e ->> 'mes', '') is not null
        ) m
      ) x;
  end if;
  if v_meses is not null and position(', ' in v_meses) > 0 then
    v_meses := regexp_replace(v_meses, ', ([^,]*)$', ' y \1');
  end if;

  if coalesce(p_unidades, 0) = 0 then
    v_texto := 'Validado: sin unidades por ingresar';
  else
    v_texto := 'Validado: ' || replace(to_char(p_unidades, 'FM999,999,999,990'), ',', '.') || ' u por ingresar';
    if v_meses is not null then
      v_texto := v_texto || ' (' || v_meses || ')';
    end if;
  end if;

  insert into public.compra_agrupador_eventos (embarque_id, viaje_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_embarque_id, v_emb.viaje_id, 'validar', v_antes,
    jsonb_build_object('validacion_id', v_id, 'revision', v_emb.revision, 'huella', p_huella, 'unidades', p_unidades, 'resumen', v_resumen),
    left(v_nota, 300), left(v_texto, 300), v_perfil, v_nombre_actor
  );

  return jsonb_build_object('ok', true, 'validacion_id', v_id, 'reemplazada_id', v_ant.id);
end;
$$;

revoke execute on function public.embarque_validar(uuid, integer, text, integer, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.embarque_validar(uuid, integer, text, integer, jsonb, text, jsonb) to service_role;

comment on function public.embarque_validar(uuid, integer, text, integer, jsonb, text, jsonb) is
  'M8 08f: valida un embarque contra Por recibir. Bloquea el embarque (for no key update, 0036); exige que exista, revision = p_revision y estado distinto de cancelado. Cierra la validacion abierta como reemplazada, inserta la nueva (validado_revision = revision vigente, huella calculada en TS) y deja el evento validar en compra_agrupador_eventos (motivo = nota). No escribe en compra_embarques (ni revision ni updated_at). Devuelve { ok, validacion_id, reemplazada_id } o { ok: false, motivo }: no_encontrado, agrupador_cambio, no_editable. Solo service_role.';

-- ===========================================================================================================================================
-- 4. `embarque_quitar_validacion` (ficha §3.2, R-8)
-- ===========================================================================================================================================
-- Bloquea el embarque igual que `embarque_validar` (serializa con validar y con quien lo edita). `no_encontrado` si no existe;
-- `sin_validacion` si no tiene una abierta (incluido el caso de que `p_validacion_id` sea una ya cerrada); `validacion_cambio` si la
-- abierta es otra (alguien revalidó entretanto). La cierra con `fin = 'quitada'` y deja el evento `quitar_validacion` (`antes` = la
-- quitada, `despues` = { validacion_id, fin }, `resumen` «Validación quitada (la hizo X el d/m/aaaa)», fecha de Lima). Vale también en un
-- embarque CANCELADO (limpia la marca; ficha §7) y no mira la `revision`: quitar no depende de lo que se vio. No escribe en
-- `compra_embarques`. Devuelve { ok: true, validacion_id } o { ok: false, motivo }.
create or replace function public.embarque_quitar_validacion(
  p_embarque_id uuid,
  p_validacion_id uuid,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_emb public.compra_embarques%rowtype;
  v_val public.compra_embarque_validaciones%rowtype;
begin
  select * into v_emb from public.compra_embarques where id = p_embarque_id for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;

  select * into v_val
    from public.compra_embarque_validaciones
   where embarque_id = p_embarque_id and fin_at is null
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sin_validacion');
  end if;
  if p_validacion_id is null or v_val.id <> p_validacion_id then
    return jsonb_build_object('ok', false, 'motivo', 'validacion_cambio');
  end if;

  update public.compra_embarque_validaciones
     set fin = 'quitada', fin_at = now(), fin_por_id = v_perfil, fin_por_nombre = v_nombre_actor
   where id = v_val.id;

  insert into public.compra_agrupador_eventos (embarque_id, viaje_id, accion, antes, despues, resumen, perfil_id, usuario_nombre)
  values (
    p_embarque_id, v_emb.viaje_id, 'quitar_validacion',
    jsonb_build_object(
      'validacion_id', v_val.id, 'revision', v_val.validado_revision, 'huella', v_val.validado_huella,
      'unidades', v_val.unidades_por_ingresar, 'resumen', v_val.resumen
    ),
    jsonb_build_object('validacion_id', v_val.id, 'fin', 'quitada'),
    left(format('Validación quitada (la hizo %s el %s)', v_val.validado_por_nombre,
                to_char(v_val.created_at at time zone 'America/Lima', 'FMDD/FMMM/YYYY')), 300),
    v_perfil, v_nombre_actor
  );

  return jsonb_build_object('ok', true, 'validacion_id', v_val.id);
end;
$$;

revoke execute on function public.embarque_quitar_validacion(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.embarque_quitar_validacion(uuid, uuid, jsonb) to service_role;

comment on function public.embarque_quitar_validacion(uuid, uuid, jsonb) is
  'M8 08f: quita la validacion abierta de un embarque. Bloquea el embarque (for no key update, 0036); la abierta debe ser p_validacion_id. La cierra con fin = quitada y deja el evento quitar_validacion en compra_agrupador_eventos. Vale tambien en un embarque cancelado; no mira la revision ni escribe en compra_embarques. Devuelve { ok, validacion_id } o { ok: false, motivo }: no_encontrado, sin_validacion, validacion_cambio. Solo service_role.';

-- ===========================================================================================================================================
-- 5. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
-- `revoke all ... from service_role` y luego el grant exacto: repetible. `update` hace falta para el cierre (y para el `set null` de la
-- FK, que corre con los privilegios del dueño); el trigger limita qué puede cambiar. Sin `delete`, `truncate`, `trigger` ni `references`.
alter table public.compra_embarque_validaciones enable row level security;

revoke all on public.compra_embarque_validaciones from public, anon, authenticated, service_role;
grant select, insert, update on public.compra_embarque_validaciones to service_role;

-- ===========================================================================================================================================
-- 6. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0048_validacion_embarques', 'M8 08f 0.22.4: compra_embarque_validaciones (una abierta por embarque, casi inmutable), embarque_validar y embarque_quitar_validacion con eventos validar y quitar_validacion')
on conflict (nombre) do nothing;
