-- 0061 · Predeterminados de Necesidades de compra por IMI (M8 · 08l, marcador `08L1`).
--
-- Ficha: docs/modulos/08l-necesidades-de-compra-imi.md (§2.3 tabla y función, §3.3 y §3.4 contratos, R25). Decisiones 513 y 525.
-- Depende de 0000 (`perfiles`) y 0035 (`migraciones_aplicadas` y el patrón de las tablas de solo inserción). Copia el patrón de
-- `parametros_teoricos` de la 0052 (tabla versionada de solo inserción + función de guardado bajo candado consultivo).
--
-- Qué hace (en este orden):
--   1. `necesidades_parametros`: los predeterminados de la pantalla /compras/necesidades (IMI objetivo, punto de reposición, ventana en
--      offsets desde el mes actual de Lima, meses de anticipación y base de venta), versionados y de SOLO INSERCIÓN. Vigente = la de
--      `version` máxima. Se siembra la v1 (6 · 3 · 1 · 7 · 2 · decidido_o_propuesto · «Sistema»).
--   2. Trigger de inmutabilidad (update, delete y truncate rechazados para todos, `service_role` incluido; única excepción: poner
--      `perfil_id` en NULL, que emite la FK `on delete set null` al borrar un usuario).
--   3. `guardar_parametros_necesidades(p_base_version, p_parametros, p_actor)`: la ÚNICA escritura (la usa `src/lib/necesidades/consultas.ts`).
--   4. RLS activo sin políticas, privilegios explícitos y registro en `migraciones_aplicadas`.
--
-- POR QUÉ NO `flujo_parametros` (ficha §2.3): `flujo_huella_base()` incluye `max(updated_at)` de TODAS sus filas, así que cada guardado
-- tiraría las cachés del Flujo, Huecos, Compras, Inicio › Cobertura y Precios objetivo; allí `imi_min`/`imi_max` significan otra cosa; y no
-- tiene historial. Esta tabla NO entra en ninguna huella ni en la época de maestros de REND 1.
--
-- INOCUA: no toca tablas ni funciones existentes, no cambia `flujo_huella_base()` y no hace backfill. Se puede aplicar antes del código.
--
-- CHECKS = ZOD. Los rangos son los de `guardarParametrosNecesidadesSchema` (`src/lib/necesidades/esquemas.ts`, `LIMITES_NECESIDADES`):
-- objetivo 4..12 y reposición 1..6 con un decimal; offsets y anticipación enteros 0..23; `objetivo >= reposicion` (P0: la IGUALDAD vale),
-- `desde_offset <= hasta_offset` y `lead_meses <= hasta_offset`. Una escritura que pase la API nunca choca con la base.
--
-- NO GUARDA «Incluir compras sin OC»: la pantalla siempre abre con el interruptor encendido, como el Flujo (`incluyeSinOc`, decisión 469).
--
-- ACTOR. La función lee de `p_actor`: `perfil_id` (o `id`) y `usuario_nombre` (o `nombre`), como la 0052. A diferencia de
-- `parametros_teoricos`, aquí `usuario_nombre` es NOT NULL (ficha §2.3): sin nombre la función rechaza con `invalid_parameter_value`
-- (el backend siempre lo manda: `actorDe` usa el nombre o, si falta, el correo).
--
-- Idempotente: se corre dos veces sin error (`create table if not exists`, `create index if not exists`, `create or replace` de funciones y
-- triggers, `revoke`/`grant`/`comment` repetibles, semilla con `where not exists` y `on conflict do nothing`). Sin bloques `do $$`, sin
-- ninguna sentencia destructiva ni de borrado de objetos (los triggers se recrean con `create or replace trigger`: regla del 2026-10-05 en
-- docs/DECISIONES.md) ni modificaciones de filas a nivel de migración, y sin SQL dinámico. Los cuerpos de las funciones no llevan comentarios `--` (se aplican por `execute_sql`): lo que hay que
-- saber de cada una está en el comentario que la precede.

-- ===========================================================================================================================================
-- 1. `necesidades_parametros` (solo inserción, versionada)
-- ===========================================================================================================================================
-- Excepción documentada a la convención de tablas, la misma de `parametros_teoricos` y de las tablas de eventos: sin `activo` ni
-- `updated_at` (nunca se edita una versión; guardar crea la siguiente).
-- `objetivo` y `reposicion` son meses de inventario (IMI) con un decimal: numeric(3,1) llega a 99.9 y el `check` acota.
-- `desde_offset`, `hasta_offset` y `lead_meses` son meses contados desde el mes actual de Lima (0 = el mes en curso). Offsets y no meses
-- fijos para que una versión guardada nunca quede vencida (con 1, 7 y 2: en diciembre, ene–jul con primer mes febrero; en enero, feb–ago).
-- `lead_meses < desde_offset` es válido: el primer mes efectivo es el mayor de los dos (R9), por eso no hay `check` entre ellos.
-- `usuario_nombre` es la copia del nombre al guardar (se conserva aunque se borre el usuario; `perfil_id` pasa a NULL).
create table if not exists public.necesidades_parametros (
  id uuid primary key default gen_random_uuid(),
  version integer not null
    constraint necesidades_parametros_version_check check (version >= 1),
  objetivo numeric(3,1) not null
    constraint necesidades_parametros_objetivo_check check (objetivo between 4 and 12),
  reposicion numeric(3,1) not null
    constraint necesidades_parametros_reposicion_check check (reposicion between 1 and 6),
  desde_offset smallint not null
    constraint necesidades_parametros_desde_offset_check check (desde_offset between 0 and 23),
  hasta_offset smallint not null
    constraint necesidades_parametros_hasta_offset_check check (hasta_offset between 0 and 23),
  lead_meses smallint not null
    constraint necesidades_parametros_lead_meses_check check (lead_meses between 0 and 23),
  base_venta text not null
    constraint necesidades_parametros_base_venta_check check (base_venta in ('decidido_o_propuesto', 'solo_decididas')),
  nota text
    constraint necesidades_parametros_nota_len_check check (nota is null or char_length(nota) <= 200),
  perfil_id uuid
    constraint necesidades_parametros_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null
    constraint necesidades_parametros_usuario_nombre_len_check check (char_length(usuario_nombre) between 1 and 120),
  created_at timestamptz not null default now(),
  constraint necesidades_parametros_version_key unique (version),
  -- P0 (Javier, 2026-12-16): el objetivo puede ser IGUAL al punto de reposición; solo es error que sea menor.
  constraint necesidades_parametros_objetivo_reposicion_check check (objetivo >= reposicion),
  constraint necesidades_parametros_ventana_check check (desde_offset <= hasta_offset),
  -- El primer mes en que se puede sugerir tiene que caer dentro de la ventana (o antes de su inicio, R9).
  constraint necesidades_parametros_lead_check check (lead_meses <= hasta_offset)
);

-- Índice de la FK (advisor `unindexed_foreign_keys`). La lectura «últimas 20 por version desc» usa el índice del `unique (version)`.
create index if not exists necesidades_parametros_perfil_id_idx on public.necesidades_parametros (perfil_id);

comment on table public.necesidades_parametros is
  'M8 08l (0061): predeterminados de Necesidades de compra, versionados y de solo insercion (vigente = version maxima). IMI objetivo, punto de reposicion, ventana en offsets desde el mes actual de Lima, meses de anticipacion y base de venta. No guarda el interruptor de compras sin OC. Fuera de toda huella (no es flujo_parametros). Solo la escribe guardar_parametros_necesidades. Triggers contra update, delete y truncate; excepcion: perfil_id a NULL.';
comment on column public.necesidades_parametros.version is
  'Unica. La siguiente la asigna guardar_parametros_necesidades bajo pg_advisory_xact_lock. Vigente = la maxima.';
comment on column public.necesidades_parametros.objetivo is
  'IMI objetivo en meses (4 a 12, un decimal). >= reposicion: la igualdad vale (P0).';
comment on column public.necesidades_parametros.reposicion is
  'Punto de reposicion en meses de IMI (1 a 6, un decimal). Se sugiere comprar cuando el IMI base cae por debajo.';
comment on column public.necesidades_parametros.desde_offset is
  'Meses desde el mes actual de Lima al primer mes de la ventana (0 a 23; 0 = mes en curso). <= hasta_offset.';
comment on column public.necesidades_parametros.hasta_offset is
  'Meses desde el mes actual de Lima al ultimo mes de la ventana (0 a 23).';
comment on column public.necesidades_parametros.lead_meses is
  'Meses desde el mes actual al primer mes en que se puede sugerir (0 a 23). <= hasta_offset; puede ser menor que desde_offset (manda el mayor, R9).';
comment on column public.necesidades_parametros.base_venta is
  'Venta que alimenta el calculo: decidido_o_propuesto (la decision o, si no hay, la propuesta) o solo_decididas.';
comment on column public.necesidades_parametros.usuario_nombre is
  'Copia del nombre de quien guardo (Sistema en la semilla). Se conserva aunque se borre el usuario. Solo viaja a admin, planner y gerente.';

-- ===========================================================================================================================================
-- 2. Inmutabilidad
-- ===========================================================================================================================================
-- Rechaza DELETE, TRUNCATE (trigger por sentencia; uno por fila no lo cubre) y todo UPDATE salvo el que SOLO pone `perfil_id` en NULL
-- (lo emite la FK `on delete set null` al borrar un usuario, decisión 60), con todo lo demás igual. Vale para TODOS los roles,
-- `service_role` incluido. SQLSTATE `restrict_violation` (23001). Las ramas de DELETE y TRUNCATE no tocan `old` ni `new`. Mismo cuerpo que
-- `tg_parametros_teoricos_inmutable` (0052); función propia para que cada tabla sea independiente.
create or replace function public.tg_necesidades_parametros_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and old.perfil_id is not null
     and new.perfil_id is null
     and (to_jsonb(new) - 'perfil_id') = (to_jsonb(old) - 'perfil_id') then
    return new;
  end if;
  raise exception '% es un registro inmutable: no admite cambios, borrados ni vaciado', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_necesidades_parametros_inmutable() from public, anon, authenticated;
grant execute on function public.tg_necesidades_parametros_inmutable() to service_role;

comment on function public.tg_necesidades_parametros_inmutable() is
  'M8 08l (0061): trigger de necesidades_parametros. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL (FK set null al borrar un usuario). Vale tambien para service_role.';

-- `create or replace trigger` (Postgres 14+), nunca borrar y recrear el trigger (regla del 2026-10-05).
create or replace trigger necesidades_parametros_inmutable
  before update or delete on public.necesidades_parametros
  for each row execute function public.tg_necesidades_parametros_inmutable();
create or replace trigger necesidades_parametros_sin_vaciado
  before truncate on public.necesidades_parametros
  for each statement execute function public.tg_necesidades_parametros_inmutable();

-- ===========================================================================================================================================
-- 3. Semilla v1
-- ===========================================================================================================================================
-- Los predeterminados del spec (ficha §2.3; los mismos de `SEMILLA_PREDETERMINADOS` en `src/lib/necesidades/parametros.ts`). Así siempre
-- hay una vigente y la pantalla no depende de valores por defecto del código. `where not exists` siembra solo en una tabla vacía (una
-- segunda pasada, o una base que ya tiene la v2, no crea nada) y `on conflict do nothing` es la segunda barrera.
insert into public.necesidades_parametros (
  version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, nota, perfil_id, usuario_nombre)
select 1, 6.0, 3.0, 1, 7, 2, 'decidido_o_propuesto', null, null, 'Sistema'
where not exists (select 1 from public.necesidades_parametros)
on conflict (version) do nothing;

-- ===========================================================================================================================================
-- 4. `guardar_parametros_necesidades(p_base_version, p_parametros, p_actor)`
-- ===========================================================================================================================================
-- Crea la versión siguiente de los predeterminados. Igual que `guardar_parametros_teoricos` (0052):
--   Toma `pg_advisory_xact_lock` propio (`vector2:necesidades_parametros`): dos guardados simultáneos se serializan y el segundo ve la
--   versión del primero. Si la vigente no es `p_base_version` -> `{ ok: false, motivo: 'parametros_cambiaron', version: <vigente> }` (la API
--   responde 409 con `detalle.version`).
--   p_parametros = `{ objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, nota }` (lo arma `servicio.ts` con el cuerpo
--   ya validado por zod, sin `base_version`). `objetivo` y `reposicion` se redondean a 1 decimal (la precisión de la columna) ANTES de
--   comparar; los offsets se convierten a smallint (un decimal en el texto es un error de Postgres, `invalid_text_representation`: zod ya
--   exige enteros). La nota vacía es nula.
--   Si los SEIS valores coinciden con la vigente, no escribe (`accion: 'sin_cambios'`, `ok: true`, `vigente` = la fila vigente): la nota
--   sola no crea versión. Si no, inserta `version + 1`; un valor fuera de rango, una clave que falta (NOT NULL) o `objetivo < reposicion`
--   los rechaza la tabla (error de Postgres, no motivo: la API ya los filtró).
-- Devuelve `{ ok: true, accion: 'guardada' | 'sin_cambios', vigente: to_jsonb(fila) }` o `{ ok: false, motivo, version }`. `vigente` trae la
-- fila entera (`id` y `perfil_id` incluidos); `servicio.ts` (`filaDeJson`) toma solo las columnas que viajan a la API.
create or replace function public.guardar_parametros_necesidades(p_base_version integer, p_parametros jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(nullif(p_actor ->> 'perfil_id', ''), nullif(p_actor ->> 'id', ''))::uuid;
  v_actor text := left(coalesce(nullif(btrim(p_actor ->> 'usuario_nombre'), ''), nullif(btrim(p_actor ->> 'nombre'), '')), 120);
  v_vig public.necesidades_parametros%rowtype;
  v_nueva public.necesidades_parametros%rowtype;
  v_objetivo numeric;
  v_reposicion numeric;
  v_desde smallint;
  v_hasta smallint;
  v_lead smallint;
  v_base text;
begin
  if p_parametros is null or jsonb_typeof(p_parametros) <> 'object' then
    raise exception 'guardar_parametros_necesidades: p_parametros debe ser un objeto' using errcode = 'invalid_parameter_value';
  end if;
  if v_actor is null then
    raise exception 'guardar_parametros_necesidades: p_actor.usuario_nombre es obligatorio' using errcode = 'invalid_parameter_value';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('vector2:necesidades_parametros', 0));

  select t.* into v_vig from public.necesidades_parametros t order by t.version desc limit 1;
  if not found or p_base_version is distinct from v_vig.version then
    return jsonb_build_object('ok', false, 'motivo', 'parametros_cambiaron', 'version', v_vig.version);
  end if;

  v_objetivo := round((p_parametros ->> 'objetivo')::numeric, 1);
  v_reposicion := round((p_parametros ->> 'reposicion')::numeric, 1);
  v_desde := (p_parametros ->> 'desde_offset')::smallint;
  v_hasta := (p_parametros ->> 'hasta_offset')::smallint;
  v_lead := (p_parametros ->> 'lead_meses')::smallint;
  v_base := p_parametros ->> 'base_venta';

  if v_objetivo = v_vig.objetivo
     and v_reposicion = v_vig.reposicion
     and v_desde = v_vig.desde_offset
     and v_hasta = v_vig.hasta_offset
     and v_lead = v_vig.lead_meses
     and v_base = v_vig.base_venta then
    return jsonb_build_object('ok', true, 'accion', 'sin_cambios', 'vigente', to_jsonb(v_vig));
  end if;

  insert into public.necesidades_parametros (
    version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, nota, perfil_id, usuario_nombre)
  values (
    v_vig.version + 1, v_objetivo, v_reposicion, v_desde, v_hasta, v_lead, v_base, nullif(btrim(p_parametros ->> 'nota'), ''),
    v_perfil, v_actor)
  returning * into v_nueva;

  return jsonb_build_object('ok', true, 'accion', 'guardada', 'vigente', to_jsonb(v_nueva));
end;
$$;

revoke execute on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) to service_role;

comment on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) is
  'M8 08l (0061): guarda la version siguiente de necesidades_parametros bajo pg_advisory_xact_lock. Exige p_base_version = vigente (si no, parametros_cambiaron con version). Redondea objetivo y reposicion a 1 decimal; si los seis valores son iguales a la vigente no escribe (sin_cambios; la nota sola no crea version). p_actor: perfil_id y usuario_nombre (obligatorio). Devuelve { ok, accion guardada | sin_cambios, vigente }. Solo service_role.';

-- ===========================================================================================================================================
-- 5. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
alter table public.necesidades_parametros enable row level security;

-- `revoke all` primero: los privilegios por defecto de Supabase (y de la 0013) dan `all` a anon, authenticated y service_role sobre toda
-- tabla nueva. La función es `security invoker`: corre con los permisos de service_role, que necesita `select` (leer la vigente) e
-- `insert` (la versión siguiente). SIN update, delete ni truncate (solo inserción, patrón de la 0035). La FK `on delete set null` de
-- `perfil_id` no exige update a service_role: la acción referencial corre con los privilegios del dueño de la tabla.
revoke all on public.necesidades_parametros from public, anon, authenticated, service_role;
grant select, insert on public.necesidades_parametros to service_role;

-- ===========================================================================================================================================
-- 6. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0061_necesidades_parametros', 'M8 08l (08L1): necesidades_parametros versionada y de solo insercion (v1 sembrada: 6 · 3 · 1 · 7 · 2 · decidido_o_propuesto; inmutable por trigger salvo perfil_id a NULL) y guardar_parametros_necesidades bajo candado consultivo (guardada, sin_cambios, parametros_cambiaron)')
on conflict (nombre) do nothing;
