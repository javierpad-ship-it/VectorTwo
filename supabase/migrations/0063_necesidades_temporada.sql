-- 0063 · Necesidades de compra por temporada (M8 · 08l2, marcador `08L2`; versión: el parche siguiente, `· Temporada`; decisiones 551,
-- 553 y 558).
--
-- Ficha: docs/modulos/08l2-necesidades-por-temporada.md (§2.2 por qué un parámetro propio, §2.3 columnas y función, §3.4 contrato, R42).
-- Depende de 0035 (`migraciones_aplicadas`) y 0061 (`necesidades_parametros` y `guardar_parametros_necesidades`).
--
-- Qué hace (en este orden):
--   1. Tres columnas en `necesidades_parametros`, cada una con su `check` en línea y con nombre propio:
--        `fin_verano`     smallint     not null default 4    (1..12): mes en que el verano se agota (abril);
--        `fin_invierno`   smallint     not null default 9    (1..12): mes en que el invierno se agota (septiembre);
--        `objetivo_fuera` numeric(3,1) not null default 5.0  (1..12): IMI objetivo fuera de temporada, medido con la venta baja (R36).
--      Las filas existentes (la semilla y las guardadas) quedan con 4, 9 y 5.0, que es lo que se pidió: no hace falta una versión nueva.
--   2. `create or replace` de `guardar_parametros_necesidades` con la MISMA firma (integer, jsonb, jsonb): lee las tres claves nuevas de
--      `p_parametros` y, si falta alguna, toma la de la vigente (`coalesce`); compara los NUEVE valores para `sin_cambios` e inserta los nueve.
--   3. Poscondición (solo lee; falla en voz alta) y registro en `migraciones_aplicadas`.
--
-- POR QUÉ NO `flujo_parametros.temporadas` (ficha §2.2): la temporada global es CUÁNDO SE VENDE (la usan los repartos de M12 y aquí el mes de
-- inicio); el fin de Necesidades es HASTA CUÁNDO DEBE DURAR EL STOCK comprado en temporada. Cambiar el global deja obsoletos los repartos de
-- M12 y tira las cachés del Flujo (`flujo_huella_base()` incluye `max(updated_at)` de `flujo_parametros`). Esta tabla sigue fuera de toda huella.
--
-- SIN `check` ENTRE `objetivo_fuera` Y `reposicion`: el punto de reposición fuera de temporada es `min(reposicion, objetivo_fuera)` (R36), así
-- que cualquier combinación tiene un comportamiento definido; además, un `check` cruzado podría fallar al aplicar la migración sobre una
-- versión guardada con reposición 6.
--
-- INMUTABILIDAD INTACTA: agregar una columna con default constante es un cambio de catálogo (no reescribe filas ni dispara el trigger por
-- fila). El trigger `tg_necesidades_parametros_inmutable` compara `to_jsonb(new) - 'perfil_id'` con `to_jsonb(old) - 'perfil_id'`: cubre las
-- columnas nuevas sin tocarlo.
--
-- CHECKS = ZOD. Los rangos son los de `guardarParametrosNecesidadesSchema` (`src/lib/necesidades/esquemas.ts`, `LIMITES_NECESIDADES`): fines
-- enteros 1..12 y `objetivo_fuera` 1..12 con un decimal. Una escritura que pase la API nunca choca con la base.
--
-- INOCUA para el código desplegado: el código de la 0.37 no lee las columnas nuevas y su `PUT` (sin las claves nuevas) conserva las de la
-- vigente. Se aplica en Vector2 ANTES de publicar el código de la 08l2 (que sí las lee).
--
-- Idempotente: se corre dos veces sin error (`add column if not exists … constraint … check` salta el subcomando entero, `check` incluido,
-- si la columna ya existe; `create or replace` de la función; `revoke`/`grant`/`comment` repetibles; registro con `on conflict do nothing`).
-- Sin bloques `do $$`, sin SQL dinámico, sin sentencias destructivas ni de borrado de objetos y sin modificar filas. El cuerpo de la función
-- no lleva comentarios `--` (se aplica por `execute_sql`): lo que hay que saber está en el comentario que la precede.

-- ===========================================================================================================================================
-- 1. Columnas nuevas
-- ===========================================================================================================================================
alter table public.necesidades_parametros
  add column if not exists fin_verano smallint not null default 4
    constraint necesidades_parametros_fin_verano_check check (fin_verano between 1 and 12);
alter table public.necesidades_parametros
  add column if not exists fin_invierno smallint not null default 9
    constraint necesidades_parametros_fin_invierno_check check (fin_invierno between 1 and 12);
alter table public.necesidades_parametros
  add column if not exists objetivo_fuera numeric(3,1) not null default 5.0
    constraint necesidades_parametros_objetivo_fuera_check check (objetivo_fuera between 1 and 12);

comment on column public.necesidades_parametros.fin_verano is
  'M8 08l2 (0063): mes (1 a 12) en que las lineas de verano deben quedar agotadas (abril por defecto). Es de Necesidades, no la temporada global de flujo_parametros.';
comment on column public.necesidades_parametros.fin_invierno is
  'M8 08l2 (0063): mes (1 a 12) en que las lineas de invierno deben quedar agotadas (septiembre por defecto). Es de Necesidades, no la temporada global de flujo_parametros.';
comment on column public.necesidades_parametros.objetivo_fuera is
  'M8 08l2 (0063): IMI objetivo fuera de temporada (1 a 12, un decimal; 5.0 por defecto), medido con la venta baja. El punto de reposicion fuera de temporada es min(reposicion, objetivo_fuera): sin check cruzado.';
comment on table public.necesidades_parametros is
  'M8 08l (0061) y 08l2 (0063): predeterminados de Necesidades de compra, versionados y de solo insercion (vigente = version maxima). IMI objetivo, punto de reposicion, ventana en offsets desde el mes actual de Lima, meses de anticipacion, base de venta, fines de temporada e IMI objetivo fuera de temporada. No guarda el interruptor de compras sin OC ni el de agotar las lineas de temporada. Fuera de toda huella (no es flujo_parametros). Solo la escribe guardar_parametros_necesidades. Triggers contra update, delete y truncate; excepcion: perfil_id a NULL.';

-- ===========================================================================================================================================
-- 2. `guardar_parametros_necesidades(p_base_version, p_parametros, p_actor)`
-- ===========================================================================================================================================
-- Igual que la de la 0061, más las tres claves nuevas:
--   Toma `pg_advisory_xact_lock` propio (`vector2:necesidades_parametros`). Si la vigente no es `p_base_version` -> `{ ok: false, motivo:
--   'parametros_cambiaron', version: <vigente> }`.
--   p_parametros = `{ objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, nota, fin_verano?, fin_invierno?,
--   objetivo_fuera? }`. `objetivo`, `reposicion` y `objetivo_fuera` se redondean a 1 decimal ANTES de comparar; offsets y fines se convierten
--   a smallint (un decimal en el texto es `invalid_text_representation`: zod ya exige enteros).
--   CLAVES NUEVAS OPCIONALES: si `fin_verano`, `fin_invierno` u `objetivo_fuera` faltan (o vienen nulas), se toma el valor de la vigente
--   (`coalesce`). Así un navegador con el código de la 0.37 durante el despliegue guarda sin borrar lo nuevo.
--   Si los NUEVE valores coinciden con la vigente, no escribe (`accion: 'sin_cambios'`; la nota sola no crea versión). Si no, inserta
--   `version + 1` con los nueve; un valor fuera de rango o `objetivo < reposicion` lo rechaza la tabla (error de Postgres, no motivo).
-- Devuelve `{ ok: true, accion: 'guardada' | 'sin_cambios', vigente: to_jsonb(fila) }` o `{ ok: false, motivo, version }`.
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
  v_fin_verano smallint;
  v_fin_invierno smallint;
  v_objetivo_fuera numeric;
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
  v_fin_verano := coalesce((p_parametros ->> 'fin_verano')::smallint, v_vig.fin_verano);
  v_fin_invierno := coalesce((p_parametros ->> 'fin_invierno')::smallint, v_vig.fin_invierno);
  v_objetivo_fuera := round(coalesce((p_parametros ->> 'objetivo_fuera')::numeric, v_vig.objetivo_fuera), 1);

  if v_objetivo = v_vig.objetivo
     and v_reposicion = v_vig.reposicion
     and v_desde = v_vig.desde_offset
     and v_hasta = v_vig.hasta_offset
     and v_lead = v_vig.lead_meses
     and v_base = v_vig.base_venta
     and v_fin_verano = v_vig.fin_verano
     and v_fin_invierno = v_vig.fin_invierno
     and v_objetivo_fuera = v_vig.objetivo_fuera then
    return jsonb_build_object('ok', true, 'accion', 'sin_cambios', 'vigente', to_jsonb(v_vig));
  end if;

  insert into public.necesidades_parametros (
    version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, fin_verano, fin_invierno, objetivo_fuera, nota,
    perfil_id, usuario_nombre)
  values (
    v_vig.version + 1, v_objetivo, v_reposicion, v_desde, v_hasta, v_lead, v_base, v_fin_verano, v_fin_invierno, v_objetivo_fuera,
    nullif(btrim(p_parametros ->> 'nota'), ''), v_perfil, v_actor)
  returning * into v_nueva;

  return jsonb_build_object('ok', true, 'accion', 'guardada', 'vigente', to_jsonb(v_nueva));
end;
$$;

revoke execute on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) to service_role;

comment on function public.guardar_parametros_necesidades(integer, jsonb, jsonb) is
  'M8 08l (0061) y 08l2 (0063): guarda la version siguiente de necesidades_parametros bajo pg_advisory_xact_lock. Exige p_base_version = vigente (si no, parametros_cambiaron con version). Redondea objetivo, reposicion y objetivo_fuera a 1 decimal; fin_verano, fin_invierno y objetivo_fuera son opcionales (si faltan, los de la vigente). Si los nueve valores son iguales a la vigente no escribe (sin_cambios; la nota sola no crea version). p_actor: perfil_id y usuario_nombre (obligatorio). Devuelve { ok, accion guardada | sin_cambios, vigente }. Solo service_role.';

-- ===========================================================================================================================================
-- 3. Poscondición (solo lee; falla en voz alta). Sin `do $$`, como la 0062.
-- ===========================================================================================================================================
-- (a) Las tres columnas con su tipo, NOT NULL, su default y su `check` con nombre. Si falta algo, el `select` devuelve una fila y el cast del
-- mensaje a `integer` aborta con «invalid input syntax for type integer: "0063 poscondicion: …"».
select ('0063 poscondicion: la columna ' || e.col || ' de necesidades_parametros no tiene el tipo, el not null, el default o el check de la ficha')::integer
  from (values ('fin_verano', 'int2', '4', 'necesidades_parametros_fin_verano_check'),
               ('fin_invierno', 'int2', '9', 'necesidades_parametros_fin_invierno_check'),
               ('objetivo_fuera', 'numeric', '5.0', 'necesidades_parametros_objetivo_fuera_check')) as e(col, tipo, def, chk)
 where not exists (
         select 1
           from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = 'necesidades_parametros' and c.column_name = e.col
            and c.udt_name = e.tipo and c.is_nullable = 'NO' and c.column_default = e.def)
    or not exists (
         select 1 from pg_catalog.pg_constraint k
          where k.conrelid = 'public.necesidades_parametros'::regclass and k.conname = e.chk and k.contype = 'c');

-- (b) La función: si no existe, el cast a `regprocedure` ya falla. Si no es `security invoker` con `search_path` vacío, o la ejecutan PUBLIC,
-- anon o authenticated, o no la ejecuta service_role, o no lee las claves nuevas, aborta igual.
select ('0063 poscondicion: ' || p.oid::regprocedure::text
        || ' debe ser security invoker con search_path vacio, leer fin_verano, fin_invierno y objetivo_fuera y ser ejecutable solo por service_role')::integer
  from pg_catalog.pg_proc p
 where p.oid = 'public.guardar_parametros_necesidades(integer, jsonb, jsonb)'::regprocedure
   and (p.prosecdef
        or p.proconfig is distinct from array['search_path=""']
        or p.prorettype <> 'jsonb'::regtype
        or p.prosrc not like '%fin_verano%'
        or p.prosrc not like '%fin_invierno%'
        or p.prosrc not like '%objetivo_fuera%'
        or exists (select 1 from pg_catalog.aclexplode(p.proacl) x where x.grantee = 0 and x.privilege_type = 'EXECUTE')
        or exists (select 1 from pg_catalog.pg_roles r
                    where r.rolname in ('anon', 'authenticated')
                      and pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE'))
        or exists (select 1 from pg_catalog.pg_roles r
                    where r.rolname = 'service_role'
                      and not pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE')));

-- ===========================================================================================================================================
-- 4. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0063_necesidades_temporada', 'M8 08l2 (08L2): necesidades_parametros suma fin_verano (4), fin_invierno (9) y objetivo_fuera (5.0) con sus check 1..12; guardar_parametros_necesidades compara nueve valores y toma de la vigente las claves nuevas que falten')
on conflict (nombre) do nothing;
