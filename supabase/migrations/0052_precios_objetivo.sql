-- 0052 · Precios objetivo de compra por GML × agrupación de marca y parámetros teóricos (M15 · E1).
--
-- Ficha: docs/modulos/15-precios-objetivo.md (§2 modelo, §2.5 funciones, §5 reglas R6 a R10 y R15). Decisiones propuestas 263 a 274.
-- Depende de 0000 (`perfiles`, `tg_set_updated_at`), 0001 (`generos`, `mundos`, `lineas`, `genero_mundo_linea`), 0002
-- (`agrupaciones_marca`) y 0035 (`migraciones_aplicadas` y el patrón de las tablas de solo inserción).
--
-- Qué hace (en este orden):
--   1. `precios_objetivo`: una fila por GML × agrupación de marca, PARA SIEMPRE (único sin filtrar por `activo`). Guarda solo PVP máximo,
--      PVP mínimo (soles, con IGV), marcaje y nota. «Quitar» pone `activo = false`; volver a definir reactiva la MISMA fila. Nunca se borra:
--      el historial la referencia (`on delete restrict`) y `service_role` no tiene `delete`.
--   2. `precio_objetivo_eventos`: historial de SOLO INSERCIÓN (trigger contra update, delete y truncate, también para `service_role`;
--      `service_role` con `select, insert`, patrón de la 0035). Un evento por escritura, con la foto del nombre de la combinación, el lote
--      de importación y la versión de parámetros vigente al escribir.
--   3. `parametros_teoricos`: configuración común de todo Vector2 (un factor de importación por origen, TC USD, TC EUR e IGV), versionada
--      y de SOLO INSERCIÓN. Vigente = la de `version` máxima. Se siembra la v1 con los valores de Javier (2026-12-05).
--   4. Funciones (todas `security invoker`, `search_path` vacío, solo `service_role`, `returns jsonb` con `{ ok: true, … }` o
--      `{ ok: false, motivo }`): `precio_objetivo_resumen` (ayudante, texto legible del evento), `guardar_precio_objetivo`,
--      `quitar_precio_objetivo`, `importar_precios_objetivo` y `guardar_parametros_teoricos`.
--   5. RLS activo sin políticas, privilegios explícitos y registro en `migraciones_aplicadas`.
--
-- QUÉ NO HACE: `paises_origen` (mapa país del proveedor -> origen) NO entra aquí: llega con la migración de la E2 de M15 con
-- `add column if not exists` sobre `parametros_teoricos` (§2.8, I1). Los precios objetivo de cada origen NO se guardan en ninguna tabla:
-- se calculan al leer (`src/lib/precios-objetivo/calculo.ts`) con los parámetros vigentes, y la moneda de cada origen vive en el código
-- (`origenes.ts`), no en la base (R17, decisiones 265 y 268).
--
-- CHECKS = ZOD. Los rangos de los `check` son los mismos de `src/lib/precios-objetivo/esquemas.ts` (§3.3): una escritura que pase la API
-- nunca choca con la base, ni al revés. Las funciones redondean a la precisión de cada columna ANTES de comparar (PVP a 2, marcaje a 3,
-- factores a 3, TC a 4 e IGV a 2 decimales), para que «sin cambios» se decida sobre lo que de verdad quedaría guardado.
--
-- ACTOR. Las funciones leen de `p_actor`: `perfil_id` (o `id`), `usuario_nombre` (o `nombre`, como en 08c) y `rol` (no lo usan: el guard
-- de la API decide quién escribe, decisión 270). El nombre se corta a 120 caracteres.
--
-- Idempotente: se corre dos veces sin error (`create table if not exists`, `create index if not exists`, `create or replace` de funciones
-- y triggers, `revoke`/`grant`/`comment` repetibles, semilla con `where not exists` y `on conflict do nothing`). Sin bloques `do $$`, sin
-- `drop`, `delete`, `update` ni `truncate` a nivel de migración (los `update` están dentro de las funciones, que es su trabajo). Los cuerpos
-- de las funciones no llevan comentarios `--` (se aplican por `execute_sql`): lo que hay que saber de cada una está en el comentario que
-- la precede.

-- ===========================================================================================================================================
-- 1. `precios_objetivo` (editable; una fila por GML × agrupación de marca)
-- ===========================================================================================================================================
-- `pvp_maximo` y `pvp_minimo`: precio de etiqueta en soles, CON IGV. `marcaje` = PVP sin IGV ÷ costo puesto en soles sin IGV (el inverso
-- del CV de COTV); lleva tres decimales porque hay valores reales así (el 13,4 de COTV equivale a 2,569 con TC 3,4) y el tope de 20 atrapa
-- un 25 escrito en vez de 2,5. Un solo marcaje para los cinco orígenes y para el máximo y el mínimo (pregunta 1 de la ficha).
-- `revision` es la concurrencia optimista (409 precio_cambio): empieza en 1 y cada escritura la sube. `updated_by_*` es quién guardó por
-- última vez (el nombre se conserva aunque se borre el usuario).
-- Las FK al árbol y a las agrupaciones son `restrict`: un GML o una agrupación con precios no se borran; se desactivan en M1 o M2 y la
-- definición queda «Fuera de vigencia».
create table if not exists public.precios_objetivo (
  id uuid primary key default gen_random_uuid(),
  genero_mundo_linea_id uuid not null
    constraint precios_objetivo_genero_mundo_linea_id_fkey
      references public.genero_mundo_linea(id) on delete restrict,
  agrupacion_marca_id uuid not null
    constraint precios_objetivo_agrupacion_marca_id_fkey
      references public.agrupaciones_marca(id) on delete restrict,
  pvp_maximo numeric(10,2) not null
    constraint precios_objetivo_pvp_maximo_check check (pvp_maximo > 0 and pvp_maximo <= 99999.99),
  pvp_minimo numeric(10,2) not null
    constraint precios_objetivo_pvp_minimo_check check (pvp_minimo > 0 and pvp_minimo <= 99999.99),
  marcaje numeric(6,3) not null
    constraint precios_objetivo_marcaje_check check (marcaje > 0 and marcaje <= 20),
  nota text
    constraint precios_objetivo_nota_len_check check (nota is null or char_length(nota) <= 200),
  revision integer not null default 1
    constraint precios_objetivo_revision_check check (revision >= 1),
  updated_by_id uuid
    constraint precios_objetivo_updated_by_id_fkey
      references public.perfiles(id) on delete set null,
  updated_by_nombre text
    constraint precios_objetivo_updated_by_nombre_len_check check (updated_by_nombre is null or char_length(updated_by_nombre) <= 120),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Mínimo igual al máximo = precio único.
  constraint precios_objetivo_rango_pvp_check check (pvp_minimo <= pvp_maximo)
);

-- Único SIN filtrar por `activo`: una combinación tiene a lo sumo una fila en toda su vida y un solo historial. Con el GML al frente cubre
-- también la búsqueda por GML. Las dos columnas son `not null`, así que no hace falta el truco del `coalesce`.
create unique index if not exists precios_objetivo_par_uidx
  on public.precios_objetivo (genero_mundo_linea_id, agrupacion_marca_id);
create index if not exists precios_objetivo_agrupacion_marca_id_idx on public.precios_objetivo (agrupacion_marca_id);
create index if not exists precios_objetivo_updated_by_id_idx on public.precios_objetivo (updated_by_id);

create or replace trigger set_updated_at before update on public.precios_objetivo
  for each row execute function public.tg_set_updated_at();

comment on table public.precios_objetivo is
  'M15 (0052): PVP maximo, PVP minimo (soles con IGV) y marcaje por GML x agrupacion de marca. Una fila por par para siempre (unico sin filtrar por activo); quitar = activo false, volver a definir reactiva la misma fila. Los objetivos por origen NO se guardan: se calculan al leer con parametros_teoricos. Solo la escriben guardar_precio_objetivo, quitar_precio_objetivo e importar_precios_objetivo.';
comment on column public.precios_objetivo.pvp_maximo is
  'Precio de etiqueta en soles, con IGV (0 < x <= 99999.99, igual que zod). Con el sale el objetivo maximo de cada origen.';
comment on column public.precios_objetivo.pvp_minimo is
  'Precio de etiqueta en soles, con IGV; <= pvp_maximo. Con el sale el objetivo minimo de cada origen.';
comment on column public.precios_objetivo.marcaje is
  'PVP sin IGV / costo puesto en soles sin IGV (inverso del CV de COTV). 0 < x <= 20, tres decimales. Uno solo para los cinco origenes.';
comment on column public.precios_objetivo.revision is
  'Concurrencia optimista: empieza en 1 y cada escritura la sube (409 precio_cambio si otro guardo antes).';
comment on column public.precios_objetivo.activo is
  'Con uso: quitar pone false y conserva los valores; volver a definir con la revision de la fila inactiva la reactiva. Sin fila o inactiva = Sin definir.';

-- ===========================================================================================================================================
-- 2. `precio_objetivo_eventos` (solo inserción; el historial de cada fila)
-- ===========================================================================================================================================
-- Excepción documentada a la convención de tablas, la misma que `compra_eventos` y `proveedor_eventos`: sin `activo` ni `updated_at`.
-- `combinacion` es la FOTO del nombre al escribir («HOMBRE · URBANO · DENIM × RECONOCIDO»): el historial se lee igual aunque después se
-- renombre la línea o la agrupación (se corta a 300). `lote_id` es el mismo en todos los eventos de una importación aplicada y nulo desde la
-- pantalla (el `check` ata `origen` y `lote_id`). `antes` y `despues` son `{ pvp_maximo, pvp_minimo, marcaje, nota, activo }`; `antes` es
-- nulo al crear. `parametros_version` permite reconstruir qué objetivo veía quien guardó. `precio_objetivo_id` es `restrict`: la fila de
-- `precios_objetivo` nunca se borra.
create table if not exists public.precio_objetivo_eventos (
  id uuid primary key default gen_random_uuid(),
  precio_objetivo_id uuid not null
    constraint precio_objetivo_eventos_precio_objetivo_id_fkey
      references public.precios_objetivo(id) on delete restrict,
  combinacion text not null
    constraint precio_objetivo_eventos_combinacion_len_check check (char_length(combinacion) between 1 and 300),
  accion text not null
    constraint precio_objetivo_eventos_accion_check check (accion in ('crear', 'editar', 'quitar', 'reactivar')),
  origen text not null
    constraint precio_objetivo_eventos_origen_check check (origen in ('pantalla', 'importacion')),
  lote_id uuid,
  archivo_nombre text
    constraint precio_objetivo_eventos_archivo_nombre_len_check check (archivo_nombre is null or char_length(archivo_nombre) between 1 and 200),
  antes jsonb,
  despues jsonb,
  resumen text
    constraint precio_objetivo_eventos_resumen_len_check check (resumen is null or char_length(resumen) <= 500),
  parametros_version integer not null
    constraint precio_objetivo_eventos_parametros_version_check check (parametros_version >= 1),
  perfil_id uuid
    constraint precio_objetivo_eventos_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text
    constraint precio_objetivo_eventos_usuario_nombre_len_check check (usuario_nombre is null or char_length(usuario_nombre) <= 120),
  created_at timestamptz not null default now(),
  -- Importación <=> lote: un evento de importación siempre trae su lote y uno de pantalla nunca.
  constraint precio_objetivo_eventos_lote_check check ((origen = 'importacion') = (lote_id is not null)),
  -- El nombre del archivo solo tiene sentido en una importación.
  constraint precio_objetivo_eventos_archivo_check check (archivo_nombre is null or origen = 'importacion')
);

-- Historial de una fila y general, paginados por cursor (created_at, id) descendente (§2.7). El de `lote_id` es parcial: solo las
-- importaciones lo llevan («Ver esta importación»).
create index if not exists precio_objetivo_eventos_precio_created_idx
  on public.precio_objetivo_eventos (precio_objetivo_id, created_at desc, id desc);
create index if not exists precio_objetivo_eventos_created_idx
  on public.precio_objetivo_eventos (created_at desc, id desc);
create index if not exists precio_objetivo_eventos_lote_id_idx
  on public.precio_objetivo_eventos (lote_id) where lote_id is not null;
create index if not exists precio_objetivo_eventos_perfil_id_idx on public.precio_objetivo_eventos (perfil_id);

-- Inmutable: rechaza DELETE, TRUNCATE (trigger por sentencia; uno por fila no lo cubre) y todo UPDATE salvo el que SOLO pone `perfil_id`
-- en NULL (lo emite la FK `on delete set null` al borrar un usuario, decisión 60), con todo lo demás igual. Vale para TODOS los roles,
-- `service_role` incluido. SQLSTATE `restrict_violation` (23001). Las ramas de DELETE y TRUNCATE no tocan `old` ni `new`.
create or replace function public.tg_precio_objetivo_eventos_inmutable()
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

revoke execute on function public.tg_precio_objetivo_eventos_inmutable() from public, anon, authenticated;
grant execute on function public.tg_precio_objetivo_eventos_inmutable() to service_role;

comment on function public.tg_precio_objetivo_eventos_inmutable() is
  'M15 (0052): trigger de precio_objetivo_eventos. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL (FK set null al borrar un usuario). Vale tambien para service_role.';

create or replace trigger precio_objetivo_eventos_inmutable
  before update or delete on public.precio_objetivo_eventos
  for each row execute function public.tg_precio_objetivo_eventos_inmutable();
create or replace trigger precio_objetivo_eventos_sin_vaciado
  before truncate on public.precio_objetivo_eventos
  for each statement execute function public.tg_precio_objetivo_eventos_inmutable();

comment on table public.precio_objetivo_eventos is
  'M15 (0052): historial de precios_objetivo, solo insercion. Un evento por crear, editar, quitar o reactivar, con la foto del nombre (combinacion), antes y despues, resumen legible, origen pantalla o importacion (con lote_id y archivo_nombre) y la version de parametros_teoricos vigente al escribir. Triggers contra update, delete y truncate, tambien para service_role; excepcion: perfil_id a NULL (FK set null).';
comment on column public.precio_objetivo_eventos.combinacion is
  'Foto del nombre al escribir: GENERO · MUNDO · LINEA × AGRUPACION (cortada a 300). No cambia si despues se renombra algo.';
comment on column public.precio_objetivo_eventos.lote_id is
  'Mismo valor en todos los eventos de una importacion aplicada; nulo desde la pantalla. check: (origen = importacion) = (lote_id is not null).';
comment on column public.precio_objetivo_eventos.parametros_version is
  'Version de parametros_teoricos vigente al escribir: permite reconstruir que objetivo veia quien guardo.';

-- ===========================================================================================================================================
-- 3. `parametros_teoricos` (solo inserción, versionada; la configuración común de todo Vector2)
-- ===========================================================================================================================================
-- Un factor de importación por origen (Perú cumple el papel del factor local de 08c), soles por dólar, soles por euro e IGV en porcentaje
-- (guarda 18, no 0,18). NO hay `factor_importacion` ni `factor_local` sueltos, ni moneda por origen (la moneda es fija y vive en
-- `origenes.ts`: cambiarla cambiaría el significado del historial, no un valor). Es la única fuente de factores, TC e IGV de Vector2
-- (decisión 267): la 08c E2 (`parametros_precio`) ya no los tendrá.
-- Nunca se edita una versión: guardar crea la siguiente (`guardar_parametros_teoricos`, bajo candado consultivo). Excepción a la
-- convención de tablas igual que las de eventos: sin `activo` ni `updated_at`.
create table if not exists public.parametros_teoricos (
  id uuid primary key default gen_random_uuid(),
  version integer not null
    constraint parametros_teoricos_version_check check (version >= 1),
  factor_peru numeric(6,3) not null
    constraint parametros_teoricos_factor_peru_check check (factor_peru between 0.5 and 5),
  factor_panama numeric(6,3) not null
    constraint parametros_teoricos_factor_panama_check check (factor_panama between 0.5 and 5),
  factor_usa numeric(6,3) not null
    constraint parametros_teoricos_factor_usa_check check (factor_usa between 0.5 and 5),
  factor_europa numeric(6,3) not null
    constraint parametros_teoricos_factor_europa_check check (factor_europa between 0.5 and 5),
  factor_asia numeric(6,3) not null
    constraint parametros_teoricos_factor_asia_check check (factor_asia between 0.5 and 5),
  tipo_cambio_usd numeric(8,4) not null
    constraint parametros_teoricos_tipo_cambio_usd_check check (tipo_cambio_usd between 0.5 and 20),
  tipo_cambio_eur numeric(8,4) not null
    constraint parametros_teoricos_tipo_cambio_eur_check check (tipo_cambio_eur between 0.5 and 20),
  igv_pct numeric(5,2) not null
    constraint parametros_teoricos_igv_pct_check check (igv_pct between 0 and 100),
  nota text
    constraint parametros_teoricos_nota_len_check check (nota is null or char_length(nota) <= 200),
  perfil_id uuid
    constraint parametros_teoricos_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text
    constraint parametros_teoricos_usuario_nombre_len_check check (usuario_nombre is null or char_length(usuario_nombre) <= 120),
  created_at timestamptz not null default now(),
  constraint parametros_teoricos_version_key unique (version)
);

create index if not exists parametros_teoricos_perfil_id_idx on public.parametros_teoricos (perfil_id);

-- Mismo trigger que `precio_objetivo_eventos`, con la misma excepción de `perfil_id`.
create or replace function public.tg_parametros_teoricos_inmutable()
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

revoke execute on function public.tg_parametros_teoricos_inmutable() from public, anon, authenticated;
grant execute on function public.tg_parametros_teoricos_inmutable() to service_role;

comment on function public.tg_parametros_teoricos_inmutable() is
  'M15 (0052): trigger de parametros_teoricos. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL (FK set null al borrar un usuario). Vale tambien para service_role.';

create or replace trigger parametros_teoricos_inmutable
  before update or delete on public.parametros_teoricos
  for each row execute function public.tg_parametros_teoricos_inmutable();
create or replace trigger parametros_teoricos_sin_vaciado
  before truncate on public.parametros_teoricos
  for each statement execute function public.tg_parametros_teoricos_inmutable();

comment on table public.parametros_teoricos is
  'M15 (0052): parametros teoricos de Vector2, versionados y de solo insercion (vigente = version maxima). Factor de importacion por origen (peru, panama, usa, europa, asia), soles por dolar, soles por euro e IGV %. La moneda de cada origen es fija y vive en el codigo (origenes.ts). Unica fuente de factores, TC e IGV (decision 267). Triggers contra update, delete y truncate; excepcion: perfil_id a NULL.';
comment on column public.parametros_teoricos.version is
  'Unica. La siguiente la asigna guardar_parametros_teoricos bajo pg_advisory_xact_lock. Vigente = la maxima.';
comment on column public.parametros_teoricos.factor_peru is
  'Factor de importacion de Peru (compra local, soles). Cumple el papel del factor local de 08c. Entre 0.5 y 5.';
comment on column public.parametros_teoricos.tipo_cambio_usd is
  'Soles por dolar. Lo usan Panama, USA y Asia. Entre 0.5 y 20.';
comment on column public.parametros_teoricos.tipo_cambio_eur is
  'Soles por euro. Lo usa solo Europa. Entre 0.5 y 20.';
comment on column public.parametros_teoricos.igv_pct is
  'IGV en porcentaje (18, no 0.18). El PVP incluye IGV; la formula lo quita: objetivo = PVP / (1 + igv/100) / marcaje / factor / TC.';

-- Semilla v1 (Javier, 2026-12-05): Perú 1 · Panamá 1,25 · USA 1,35 · Europa 1,30 · Asia 1,30 · USD 3,5 · EUR 4,1 · IGV 18 %. A diferencia
-- de 08c §2.6, que no sembraba: así siempre hay una versión que citar (`parametros_version not null` en los eventos) y el código no
-- necesita valores por defecto. `where not exists` hace que solo se siembre en una tabla vacía (una segunda pasada, o una base que ya tiene
-- la v2, no crea nada) y `on conflict do nothing` es la segunda barrera.
insert into public.parametros_teoricos (
  version, factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct, nota,
  perfil_id, usuario_nombre)
select 1, 1.000, 1.250, 1.350, 1.300, 1.300, 3.5000, 4.1000, 18.00, 'Valores de Javier (2026-12-05)', null, 'Sistema'
where not exists (select 1 from public.parametros_teoricos)
on conflict (version) do nothing;

-- ===========================================================================================================================================
-- 4. Funciones
-- ===========================================================================================================================================
-- 4.1 `precio_objetivo_resumen(p_accion, p_antes, p_despues)`: texto legible del evento (≤ 500), el mismo para la pantalla y la
-- importación. `p_antes` y `p_despues` son las fotos `{ pvp_maximo, pvp_minimo, marcaje, nota, activo }`. Números con punto decimal
-- (`to_char` con `.` literal, no depende del locale): PVP con 2 decimales, marcaje con 3.
--   editar: solo lo que cambió, separado por « · »: «PVP máx 89.90 → 99.90 · marcaje 2.400 → 2.500 · nota «solo outlet»» («sin nota» si
--     se borró). Si no cambió nada visible, «Sin cambios de valores».
--   crear, reactivar y quitar: «Crea · PVP 99.90 – 49.90 · marcaje 2.500» (+ « · nota «…»»), con los valores que quedan (crear y
--     reactivar) o los que tenía (quitar).
-- Ayudante puro (`immutable`), sin escritura. Solo service_role.
create or replace function public.precio_objetivo_resumen(p_accion text, p_antes jsonb, p_despues jsonb)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select left(
    case
      when p_accion = 'editar' then
        coalesce(nullif(concat_ws(' · ',
          case when (p_antes ->> 'pvp_maximo')::numeric is distinct from (p_despues ->> 'pvp_maximo')::numeric then
            format('PVP máx %s → %s', to_char((p_antes ->> 'pvp_maximo')::numeric, 'FM99999990.00'), to_char((p_despues ->> 'pvp_maximo')::numeric, 'FM99999990.00'))
          end,
          case when (p_antes ->> 'pvp_minimo')::numeric is distinct from (p_despues ->> 'pvp_minimo')::numeric then
            format('PVP mín %s → %s', to_char((p_antes ->> 'pvp_minimo')::numeric, 'FM99999990.00'), to_char((p_despues ->> 'pvp_minimo')::numeric, 'FM99999990.00'))
          end,
          case when (p_antes ->> 'marcaje')::numeric is distinct from (p_despues ->> 'marcaje')::numeric then
            format('marcaje %s → %s', to_char((p_antes ->> 'marcaje')::numeric, 'FM990.000'), to_char((p_despues ->> 'marcaje')::numeric, 'FM990.000'))
          end,
          case when (p_antes ->> 'nota') is distinct from (p_despues ->> 'nota') then
            case when (p_despues ->> 'nota') is null then 'sin nota' else format('nota «%s»', p_despues ->> 'nota') end
          end), ''), 'Sin cambios de valores')
      else
        format('%s · PVP %s – %s · marcaje %s%s',
          case p_accion when 'crear' then 'Crea' when 'reactivar' then 'Reactiva' when 'quitar' then 'Quita' else p_accion end,
          to_char((coalesce(p_despues, p_antes) ->> 'pvp_maximo')::numeric, 'FM99999990.00'),
          to_char((coalesce(p_despues, p_antes) ->> 'pvp_minimo')::numeric, 'FM99999990.00'),
          to_char((coalesce(p_despues, p_antes) ->> 'marcaje')::numeric, 'FM990.000'),
          case when (coalesce(p_despues, p_antes) ->> 'nota') is not null then format(' · nota «%s»', coalesce(p_despues, p_antes) ->> 'nota') else '' end)
    end, 500)
$$;

revoke execute on function public.precio_objetivo_resumen(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.precio_objetivo_resumen(text, jsonb, jsonb) to service_role;

comment on function public.precio_objetivo_resumen(text, jsonb, jsonb) is
  'M15 (0052): resumen legible de un evento de precio objetivo (<= 500). editar: solo lo que cambio («PVP máx 89.90 → 99.90 · marcaje 2.400 → 2.500»); crear, reactivar y quitar: «Crea · PVP 99.90 – 49.90 · marcaje 2.500». Ayudante puro de las funciones de escritura. Solo service_role.';

-- 4.2 `guardar_precio_objetivo(p_gml, p_agrupacion, p_revision, p_valores, p_actor)`: define, edita o reactiva UNA combinación.
--   p_valores = `{ pvp_maximo, pvp_minimo, marcaje, nota }` (ya validados por zod; se redondean a 2, 2 y 3 decimales y la nota vacía es
--   nula). Un valor fuera de rango lo rechaza el `check` de la tabla (error de Postgres, no motivo: la API ya lo filtró).
--   Orden: (1) el GML existe (`gml_no_encontrado`) y la agrupación existe (`agrupacion_no_encontrada`); (2) GML vigente (nodo, género,
--   mundo y línea activos) y agrupación activa (`combinacion_no_vigente`, R6); (3) bloquea la fila del par (`for update`):
--     sin fila: exige `p_revision` nulo (si no, `precio_cambio` con `revision: null`), inserta con `revision = 1` y evento `crear`. Si otra
--       sesión creó el mismo par a la vez, la inserción espera su commit y choca con `precios_objetivo_par_uidx`: se atrapa el
--       `unique_violation` y responde `precio_cambio` con la revisión de la fila ganadora (R8);
--     con fila: exige `p_revision = revision` (nulo o vieja -> `precio_cambio` con la revisión actual; I4). Inactiva -> la reactiva con los
--       valores nuevos (`reactivar`); activa y con cambios -> `editar`; activa e igual -> no escribe nada (`accion: sin_cambios`, `ok: true`).
--   Al escribir: `revision + 1`, `updated_by_*` y UN evento (`origen = 'pantalla'`) con `combinacion`, `antes`, `despues`, `resumen` y la
--   `parametros_version` vigente.
-- Devuelve `{ ok: true, accion, definicion (la fila entera), parametros_version }` o `{ ok: false, motivo[, revision] }`.
create or replace function public.guardar_precio_objetivo(
  p_gml uuid,
  p_agrupacion uuid,
  p_revision integer,
  p_valores jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(nullif(p_actor ->> 'perfil_id', ''), nullif(p_actor ->> 'id', ''))::uuid;
  v_actor text := left(coalesce(nullif(btrim(p_actor ->> 'usuario_nombre'), ''), nullif(btrim(p_actor ->> 'nombre'), '')), 120);
  v_max numeric;
  v_min numeric;
  v_marcaje numeric;
  v_nota text;
  v_gml_vigente boolean;
  v_agr_activa boolean;
  v_nombre_gml text;
  v_combinacion text;
  v_version integer;
  v_fila public.precios_objetivo%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_accion text;
  v_rev integer;
begin
  if p_valores is null or jsonb_typeof(p_valores) <> 'object' then
    raise exception 'guardar_precio_objetivo: p_valores debe ser un objeto' using errcode = 'invalid_parameter_value';
  end if;
  v_max := round((p_valores ->> 'pvp_maximo')::numeric, 2);
  v_min := round((p_valores ->> 'pvp_minimo')::numeric, 2);
  v_marcaje := round((p_valores ->> 'marcaje')::numeric, 3);
  v_nota := nullif(btrim(p_valores ->> 'nota'), '');

  select (x.activo and g.activo and m.activo and l.activo), g.nombre || ' · ' || m.nombre || ' · ' || l.nombre
    into v_gml_vigente, v_nombre_gml
  from public.genero_mundo_linea x
  join public.generos g on g.id = x.genero_id
  join public.mundos m on m.id = x.mundo_id
  join public.lineas l on l.id = x.linea_id
  where x.id = p_gml;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'gml_no_encontrado');
  end if;

  select a.activo, left(v_nombre_gml || ' × ' || a.nombre, 300)
    into v_agr_activa, v_combinacion
  from public.agrupaciones_marca a
  where a.id = p_agrupacion;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'agrupacion_no_encontrada');
  end if;

  if not (v_gml_vigente and v_agr_activa) then
    return jsonb_build_object('ok', false, 'motivo', 'combinacion_no_vigente');
  end if;

  select max(t.version) into v_version from public.parametros_teoricos t;

  select p.* into v_fila
  from public.precios_objetivo p
  where p.genero_mundo_linea_id = p_gml and p.agrupacion_marca_id = p_agrupacion
  for update;

  if not found then
    if p_revision is not null then
      return jsonb_build_object('ok', false, 'motivo', 'precio_cambio', 'revision', null);
    end if;
    begin
      insert into public.precios_objetivo (
        genero_mundo_linea_id, agrupacion_marca_id, pvp_maximo, pvp_minimo, marcaje, nota, revision, updated_by_id, updated_by_nombre)
      values (p_gml, p_agrupacion, v_max, v_min, v_marcaje, v_nota, 1, v_perfil, v_actor)
      returning * into v_fila;
    exception when unique_violation then
      select p.revision into v_rev
      from public.precios_objetivo p
      where p.genero_mundo_linea_id = p_gml and p.agrupacion_marca_id = p_agrupacion;
      return jsonb_build_object('ok', false, 'motivo', 'precio_cambio', 'revision', v_rev);
    end;
    v_accion := 'crear';
    v_antes := null;
  else
    if p_revision is null or p_revision <> v_fila.revision then
      return jsonb_build_object('ok', false, 'motivo', 'precio_cambio', 'revision', v_fila.revision);
    end if;
    if v_fila.activo
       and v_fila.pvp_maximo = v_max
       and v_fila.pvp_minimo = v_min
       and v_fila.marcaje = v_marcaje
       and v_fila.nota is not distinct from v_nota then
      return jsonb_build_object('ok', true, 'accion', 'sin_cambios', 'definicion', to_jsonb(v_fila), 'parametros_version', v_version);
    end if;
    v_antes := jsonb_build_object(
      'pvp_maximo', v_fila.pvp_maximo, 'pvp_minimo', v_fila.pvp_minimo, 'marcaje', v_fila.marcaje, 'nota', v_fila.nota,
      'activo', v_fila.activo);
    v_accion := case when v_fila.activo then 'editar' else 'reactivar' end;
    update public.precios_objetivo p
       set pvp_maximo = v_max,
           pvp_minimo = v_min,
           marcaje = v_marcaje,
           nota = v_nota,
           activo = true,
           revision = p.revision + 1,
           updated_by_id = v_perfil,
           updated_by_nombre = v_actor
     where p.id = v_fila.id
    returning * into v_fila;
  end if;

  v_despues := jsonb_build_object(
    'pvp_maximo', v_fila.pvp_maximo, 'pvp_minimo', v_fila.pvp_minimo, 'marcaje', v_fila.marcaje, 'nota', v_fila.nota,
    'activo', v_fila.activo);

  insert into public.precio_objetivo_eventos (
    precio_objetivo_id, combinacion, accion, origen, lote_id, archivo_nombre, antes, despues, resumen, parametros_version, perfil_id,
    usuario_nombre)
  values (
    v_fila.id, v_combinacion, v_accion, 'pantalla', null, null, v_antes, v_despues,
    public.precio_objetivo_resumen(v_accion, v_antes, v_despues), v_version, v_perfil, v_actor);

  return jsonb_build_object('ok', true, 'accion', v_accion, 'definicion', to_jsonb(v_fila), 'parametros_version', v_version);
end;
$$;

revoke execute on function public.guardar_precio_objetivo(uuid, uuid, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_precio_objetivo(uuid, uuid, integer, jsonb, jsonb) to service_role;

comment on function public.guardar_precio_objetivo(uuid, uuid, integer, jsonb, jsonb) is
  'M15 (0052): define, edita o reactiva el precio objetivo de un GML x agrupacion. Exige GML vigente y agrupacion activa. Sin fila: p_revision nulo, crea (revision 1). Con fila: p_revision = revision; inactiva -> reactivar, activa con cambios -> editar, igual -> sin_cambios (ok, no escribe). unique_violation de una creacion simultanea -> precio_cambio. Un evento por escritura (origen pantalla, parametros_version vigente). Motivos: gml_no_encontrado, agrupacion_no_encontrada, combinacion_no_vigente, precio_cambio (con revision). Devuelve { ok, accion, definicion, parametros_version }. Solo service_role.';

-- 4.3 `quitar_precio_objetivo(p_id, p_revision, p_actor)`: bloquea la fila (`for update`) y la desactiva. Se permite también en
-- combinaciones que ya no son vigentes (limpiar, R6). Orden: no existe -> `no_encontrado`; ya inactiva -> `ya_quitado` (aunque la revisión
-- también haya cambiado: es lo más informativo para quien quitó); revisión nula o distinta -> `precio_cambio` (con la actual). Si no:
-- `activo = false`, `revision + 1`, `updated_by_*` y UN evento `quitar` (los valores se conservan, `despues.activo = false`).
-- Devuelve `{ ok: true, definicion, parametros_version }`.
create or replace function public.quitar_precio_objetivo(p_id uuid, p_revision integer, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(nullif(p_actor ->> 'perfil_id', ''), nullif(p_actor ->> 'id', ''))::uuid;
  v_actor text := left(coalesce(nullif(btrim(p_actor ->> 'usuario_nombre'), ''), nullif(btrim(p_actor ->> 'nombre'), '')), 120);
  v_fila public.precios_objetivo%rowtype;
  v_combinacion text;
  v_version integer;
  v_antes jsonb;
  v_despues jsonb;
begin
  select p.* into v_fila from public.precios_objetivo p where p.id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;
  if not v_fila.activo then
    return jsonb_build_object('ok', false, 'motivo', 'ya_quitado', 'revision', v_fila.revision);
  end if;
  if p_revision is null or p_revision <> v_fila.revision then
    return jsonb_build_object('ok', false, 'motivo', 'precio_cambio', 'revision', v_fila.revision);
  end if;

  select left(g.nombre || ' · ' || m.nombre || ' · ' || l.nombre || ' × ' || a.nombre, 300)
    into v_combinacion
  from public.genero_mundo_linea x
  join public.generos g on g.id = x.genero_id
  join public.mundos m on m.id = x.mundo_id
  join public.lineas l on l.id = x.linea_id
  cross join public.agrupaciones_marca a
  where x.id = v_fila.genero_mundo_linea_id and a.id = v_fila.agrupacion_marca_id;

  select max(t.version) into v_version from public.parametros_teoricos t;

  v_antes := jsonb_build_object(
    'pvp_maximo', v_fila.pvp_maximo, 'pvp_minimo', v_fila.pvp_minimo, 'marcaje', v_fila.marcaje, 'nota', v_fila.nota, 'activo', true);

  update public.precios_objetivo p
     set activo = false,
         revision = p.revision + 1,
         updated_by_id = v_perfil,
         updated_by_nombre = v_actor
   where p.id = v_fila.id
  returning * into v_fila;

  v_despues := v_antes || jsonb_build_object('activo', false);

  insert into public.precio_objetivo_eventos (
    precio_objetivo_id, combinacion, accion, origen, lote_id, archivo_nombre, antes, despues, resumen, parametros_version, perfil_id,
    usuario_nombre)
  values (
    v_fila.id, v_combinacion, 'quitar', 'pantalla', null, null, v_antes, v_despues,
    public.precio_objetivo_resumen('quitar', v_antes, v_despues), v_version, v_perfil, v_actor);

  return jsonb_build_object('ok', true, 'definicion', to_jsonb(v_fila), 'parametros_version', v_version);
end;
$$;

revoke execute on function public.quitar_precio_objetivo(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.quitar_precio_objetivo(uuid, integer, jsonb) to service_role;

comment on function public.quitar_precio_objetivo(uuid, integer, jsonb) is
  'M15 (0052): quita (activo false) una definicion de precio objetivo, tambien si la combinacion ya no es vigente. Bloquea la fila, compara revision, sube revision y escribe el evento quitar. Motivos: no_encontrado, ya_quitado (con revision), precio_cambio (con revision). Devuelve { ok, definicion, parametros_version }. Solo service_role.';

-- 4.4 `importar_precios_objetivo(p_filas, p_archivo, p_actor)`: aplica una importación TODO O NADA (R10).
--   p_filas: arreglo de hasta 5 000 `{ gml_id, agrupacion_marca_id, revision_esperada (nula si no había fila), pvp_maximo, pvp_minimo,
--   marcaje, nota }`, ya validadas por la API y que solo traen cambios. Más de 5 000 -> `demasiadas_filas`. Un par repetido o un elemento
--   que no es objeto es un error de programación de la API: lanza `invalid_parameter_value` (no hay motivo para eso). Arreglo vacío:
--   `ok` sin escribir nada y `lote_id` nulo.
--   Pasos, en este orden:
--     (1) bloquea las filas existentes de los pares (`for update`) en orden (genero_mundo_linea_id, agrupacion_marca_id): dos importaciones
--         que se cruzan, o una importación y un guardado, esperan en el mismo orden y no se interbloquean;
--     (2) vigencia de TODAS (GML existente y vigente, agrupación existente y activa): si alguna falla, `combinacion_no_vigente` con
--         `claves` y no escribe nada;
--     (3) revisión de TODAS contra `revision_esperada` (fila ausente <-> esperada nula; fila presente <-> esperada igual): si alguna no
--         coincide, `precios_cambiaron` con `claves` y no escribe nada;
--     (4) genera un `lote_id` y crea, edita o reactiva cada fila con su evento (`origen = 'importacion'`, `lote_id`, `archivo_nombre`), en
--         el mismo orden. Una fila activa idéntica a lo guardado (no debería llegar) no escribe y cuenta en `sin_cambios`. Importar nunca
--         quita (R10 j).
--   Si alguien creó un par entre la vista previa y el candado (no había fila que bloquear), la inserción choca con
--   `precios_objetivo_par_uidx`: se atrapa el `unique_violation`, se deshace TODO lo escrito en el paso 4 (subtransacción del bloque) y
--   responde `precios_cambiaron` (I9).
--   `claves` = arreglo de `{ gml_id, agrupacion_marca_id }` ordenado; en el `unique_violation` son los pares que se iban a crear.
-- Devuelve `{ ok: true, lote_id, parametros_version, conteos: { crear, editar, reactivar, sin_cambios } }` o `{ ok: false, motivo[, claves] }`.
create or replace function public.importar_precios_objetivo(p_filas jsonb, p_archivo text, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(nullif(p_actor ->> 'perfil_id', ''), nullif(p_actor ->> 'id', ''))::uuid;
  v_actor text := left(coalesce(nullif(btrim(p_actor ->> 'usuario_nombre'), ''), nullif(btrim(p_actor ->> 'nombre'), '')), 120);
  v_archivo text := left(nullif(btrim(p_archivo), ''), 200);
  v_n integer;
  v_claves jsonb;
  v_lote uuid;
  v_version integer;
  v_f record;
  v_fila public.precios_objetivo%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_accion text;
  v_crear integer := 0;
  v_editar integer := 0;
  v_reactivar integer := 0;
  v_sin integer := 0;
begin
  if p_filas is null or jsonb_typeof(p_filas) <> 'array' then
    raise exception 'importar_precios_objetivo: p_filas debe ser un arreglo' using errcode = 'invalid_parameter_value';
  end if;
  v_n := jsonb_array_length(p_filas);
  if v_n > 5000 then
    return jsonb_build_object('ok', false, 'motivo', 'demasiadas_filas');
  end if;
  if exists (select 1 from jsonb_array_elements(p_filas) as e(value) where jsonb_typeof(e.value) <> 'object') then
    raise exception 'importar_precios_objetivo: cada fila debe ser un objeto' using errcode = 'invalid_parameter_value';
  end if;
  if v_n = 0 then
    return jsonb_build_object('ok', true, 'lote_id', null, 'parametros_version', (select max(t.version) from public.parametros_teoricos t),
      'conteos', jsonb_build_object('crear', 0, 'editar', 0, 'reactivar', 0, 'sin_cambios', 0));
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_filas) as x(gml_id uuid, agrupacion_marca_id uuid)
    group by x.gml_id, x.agrupacion_marca_id
    having count(*) > 1 or x.gml_id is null or x.agrupacion_marca_id is null
  ) then
    raise exception 'importar_precios_objetivo: par repetido o incompleto en p_filas' using errcode = 'invalid_parameter_value';
  end if;

  perform 1
  from public.precios_objetivo p
  where (p.genero_mundo_linea_id, p.agrupacion_marca_id) in (
    select x.gml_id, x.agrupacion_marca_id from jsonb_to_recordset(p_filas) as x(gml_id uuid, agrupacion_marca_id uuid))
  order by p.genero_mundo_linea_id, p.agrupacion_marca_id
  for update;

  select coalesce(jsonb_agg(jsonb_build_object('gml_id', x.gml_id, 'agrupacion_marca_id', x.agrupacion_marca_id)
                            order by x.gml_id, x.agrupacion_marca_id), '[]'::jsonb)
    into v_claves
  from jsonb_to_recordset(p_filas) as x(gml_id uuid, agrupacion_marca_id uuid)
  where not exists (
    select 1
    from public.genero_mundo_linea gml
    join public.generos g on g.id = gml.genero_id
    join public.mundos m on m.id = gml.mundo_id
    join public.lineas l on l.id = gml.linea_id
    join public.agrupaciones_marca a on a.id = x.agrupacion_marca_id
    where gml.id = x.gml_id and gml.activo and g.activo and m.activo and l.activo and a.activo);
  if jsonb_array_length(v_claves) > 0 then
    return jsonb_build_object('ok', false, 'motivo', 'combinacion_no_vigente', 'claves', v_claves);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('gml_id', x.gml_id, 'agrupacion_marca_id', x.agrupacion_marca_id)
                            order by x.gml_id, x.agrupacion_marca_id), '[]'::jsonb)
    into v_claves
  from jsonb_to_recordset(p_filas) as x(gml_id uuid, agrupacion_marca_id uuid, revision_esperada integer)
  left join public.precios_objetivo p on p.genero_mundo_linea_id = x.gml_id and p.agrupacion_marca_id = x.agrupacion_marca_id
  where (p.id is null and x.revision_esperada is not null)
     or (p.id is not null and x.revision_esperada is distinct from p.revision);
  if jsonb_array_length(v_claves) > 0 then
    return jsonb_build_object('ok', false, 'motivo', 'precios_cambiaron', 'claves', v_claves);
  end if;

  v_lote := gen_random_uuid();
  select max(t.version) into v_version from public.parametros_teoricos t;

  begin
    for v_f in
      select x.gml_id,
             x.agrupacion_marca_id,
             round(x.pvp_maximo, 2) as pvp_maximo,
             round(x.pvp_minimo, 2) as pvp_minimo,
             round(x.marcaje, 3) as marcaje,
             nullif(btrim(x.nota), '') as nota,
             p.id as precio_id,
             left(g.nombre || ' · ' || m.nombre || ' · ' || l.nombre || ' × ' || a.nombre, 300) as combinacion
      from jsonb_to_recordset(p_filas) as x(
        gml_id uuid, agrupacion_marca_id uuid, pvp_maximo numeric, pvp_minimo numeric, marcaje numeric, nota text)
      join public.genero_mundo_linea gml on gml.id = x.gml_id
      join public.generos g on g.id = gml.genero_id
      join public.mundos m on m.id = gml.mundo_id
      join public.lineas l on l.id = gml.linea_id
      join public.agrupaciones_marca a on a.id = x.agrupacion_marca_id
      left join public.precios_objetivo p on p.genero_mundo_linea_id = x.gml_id and p.agrupacion_marca_id = x.agrupacion_marca_id
      order by x.gml_id, x.agrupacion_marca_id
    loop
      if v_f.precio_id is null then
        insert into public.precios_objetivo (
          genero_mundo_linea_id, agrupacion_marca_id, pvp_maximo, pvp_minimo, marcaje, nota, revision, updated_by_id, updated_by_nombre)
        values (v_f.gml_id, v_f.agrupacion_marca_id, v_f.pvp_maximo, v_f.pvp_minimo, v_f.marcaje, v_f.nota, 1, v_perfil, v_actor)
        returning * into v_fila;
        v_accion := 'crear';
        v_antes := null;
        v_crear := v_crear + 1;
      else
        select p.* into v_fila from public.precios_objetivo p where p.id = v_f.precio_id;
        if v_fila.activo
           and v_fila.pvp_maximo = v_f.pvp_maximo
           and v_fila.pvp_minimo = v_f.pvp_minimo
           and v_fila.marcaje = v_f.marcaje
           and v_fila.nota is not distinct from v_f.nota then
          v_sin := v_sin + 1;
          continue;
        end if;
        v_antes := jsonb_build_object(
          'pvp_maximo', v_fila.pvp_maximo, 'pvp_minimo', v_fila.pvp_minimo, 'marcaje', v_fila.marcaje, 'nota', v_fila.nota,
          'activo', v_fila.activo);
        if v_fila.activo then
          v_accion := 'editar';
          v_editar := v_editar + 1;
        else
          v_accion := 'reactivar';
          v_reactivar := v_reactivar + 1;
        end if;
        update public.precios_objetivo p
           set pvp_maximo = v_f.pvp_maximo,
               pvp_minimo = v_f.pvp_minimo,
               marcaje = v_f.marcaje,
               nota = v_f.nota,
               activo = true,
               revision = p.revision + 1,
               updated_by_id = v_perfil,
               updated_by_nombre = v_actor
         where p.id = v_fila.id
        returning * into v_fila;
      end if;

      v_despues := jsonb_build_object(
        'pvp_maximo', v_fila.pvp_maximo, 'pvp_minimo', v_fila.pvp_minimo, 'marcaje', v_fila.marcaje, 'nota', v_fila.nota,
        'activo', v_fila.activo);

      insert into public.precio_objetivo_eventos (
        precio_objetivo_id, combinacion, accion, origen, lote_id, archivo_nombre, antes, despues, resumen, parametros_version, perfil_id,
        usuario_nombre)
      values (
        v_fila.id, v_f.combinacion, v_accion, 'importacion', v_lote, v_archivo, v_antes, v_despues,
        public.precio_objetivo_resumen(v_accion, v_antes, v_despues), v_version, v_perfil, v_actor);
    end loop;
  exception when unique_violation then
    select coalesce(jsonb_agg(jsonb_build_object('gml_id', x.gml_id, 'agrupacion_marca_id', x.agrupacion_marca_id)
                              order by x.gml_id, x.agrupacion_marca_id), '[]'::jsonb)
      into v_claves
    from jsonb_to_recordset(p_filas) as x(gml_id uuid, agrupacion_marca_id uuid, revision_esperada integer)
    where x.revision_esperada is null;
    return jsonb_build_object('ok', false, 'motivo', 'precios_cambiaron', 'claves', v_claves);
  end;

  return jsonb_build_object(
    'ok', true,
    'lote_id', case when v_crear + v_editar + v_reactivar > 0 then v_lote end,
    'parametros_version', v_version,
    'conteos', jsonb_build_object('crear', v_crear, 'editar', v_editar, 'reactivar', v_reactivar, 'sin_cambios', v_sin));
end;
$$;

revoke execute on function public.importar_precios_objetivo(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.importar_precios_objetivo(jsonb, text, jsonb) to service_role;

comment on function public.importar_precios_objetivo(jsonb, text, jsonb) is
  'M15 (0052): aplica una importacion de precios objetivo todo o nada (hasta 5000 filas que solo traen cambios). Bloquea las filas existentes en orden (gml, agrupacion), comprueba vigencia y revision_esperada de todas y, si cuadra, crea, edita o reactiva cada una con su evento (origen importacion, mismo lote_id, archivo_nombre). unique_violation (alguien creo un par entre la vista previa y el candado) -> deshace todo y precios_cambiaron. Nunca quita. Motivos: demasiadas_filas, combinacion_no_vigente (claves), precios_cambiaron (claves). Devuelve { ok, lote_id, parametros_version, conteos }. Solo service_role.';

-- 4.5 `guardar_parametros_teoricos(p_base_version, p_parametros, p_actor)`: crea la versión siguiente de los parámetros.
--   Toma `pg_advisory_xact_lock` propio (`vector2:parametros_teoricos`): dos guardados simultáneos se serializan y el segundo ve la versión
--   del primero. Si la vigente no es `p_base_version` -> `parametros_cambiaron` (con la `version` vigente).
--   p_parametros = `{ factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct, nota }`.
--   Redondea cada valor a la precisión de su columna (3 los factores, 4 los TC, 2 el IGV). Si los OCHO valores coinciden con la vigente,
--   no escribe (`accion: sin_cambios`, `ok: true`): la nota sola no crea versión («No cambiaste ningún valor»). Si no, inserta
--   `version + 1`; un valor fuera de rango lo rechaza el `check` (la API ya lo filtró).
-- Devuelve `{ ok: true, accion: 'guardada' | 'sin_cambios', vigente (la fila entera) }` o `{ ok: false, motivo, version }`.
create or replace function public.guardar_parametros_teoricos(p_base_version integer, p_parametros jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := coalesce(nullif(p_actor ->> 'perfil_id', ''), nullif(p_actor ->> 'id', ''))::uuid;
  v_actor text := left(coalesce(nullif(btrim(p_actor ->> 'usuario_nombre'), ''), nullif(btrim(p_actor ->> 'nombre'), '')), 120);
  v_vig public.parametros_teoricos%rowtype;
  v_nueva public.parametros_teoricos%rowtype;
  v_peru numeric;
  v_panama numeric;
  v_usa numeric;
  v_europa numeric;
  v_asia numeric;
  v_usd numeric;
  v_eur numeric;
  v_igv numeric;
begin
  if p_parametros is null or jsonb_typeof(p_parametros) <> 'object' then
    raise exception 'guardar_parametros_teoricos: p_parametros debe ser un objeto' using errcode = 'invalid_parameter_value';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('vector2:parametros_teoricos', 0));

  select t.* into v_vig from public.parametros_teoricos t order by t.version desc limit 1;
  if not found or p_base_version is distinct from v_vig.version then
    return jsonb_build_object('ok', false, 'motivo', 'parametros_cambiaron', 'version', v_vig.version);
  end if;

  v_peru := round((p_parametros ->> 'factor_peru')::numeric, 3);
  v_panama := round((p_parametros ->> 'factor_panama')::numeric, 3);
  v_usa := round((p_parametros ->> 'factor_usa')::numeric, 3);
  v_europa := round((p_parametros ->> 'factor_europa')::numeric, 3);
  v_asia := round((p_parametros ->> 'factor_asia')::numeric, 3);
  v_usd := round((p_parametros ->> 'tipo_cambio_usd')::numeric, 4);
  v_eur := round((p_parametros ->> 'tipo_cambio_eur')::numeric, 4);
  v_igv := round((p_parametros ->> 'igv_pct')::numeric, 2);

  if v_peru = v_vig.factor_peru
     and v_panama = v_vig.factor_panama
     and v_usa = v_vig.factor_usa
     and v_europa = v_vig.factor_europa
     and v_asia = v_vig.factor_asia
     and v_usd = v_vig.tipo_cambio_usd
     and v_eur = v_vig.tipo_cambio_eur
     and v_igv = v_vig.igv_pct then
    return jsonb_build_object('ok', true, 'accion', 'sin_cambios', 'vigente', to_jsonb(v_vig));
  end if;

  insert into public.parametros_teoricos (
    version, factor_peru, factor_panama, factor_usa, factor_europa, factor_asia, tipo_cambio_usd, tipo_cambio_eur, igv_pct, nota,
    perfil_id, usuario_nombre)
  values (
    v_vig.version + 1, v_peru, v_panama, v_usa, v_europa, v_asia, v_usd, v_eur, v_igv, nullif(btrim(p_parametros ->> 'nota'), ''),
    v_perfil, v_actor)
  returning * into v_nueva;

  return jsonb_build_object('ok', true, 'accion', 'guardada', 'vigente', to_jsonb(v_nueva));
end;
$$;

revoke execute on function public.guardar_parametros_teoricos(integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_parametros_teoricos(integer, jsonb, jsonb) to service_role;

comment on function public.guardar_parametros_teoricos(integer, jsonb, jsonb) is
  'M15 (0052): guarda la version siguiente de parametros_teoricos bajo pg_advisory_xact_lock. Exige p_base_version = vigente (si no, parametros_cambiaron con version). Redondea factores a 3, TC a 4 e IGV a 2 decimales; si los ocho valores son iguales a la vigente no escribe (sin_cambios; la nota sola no crea version). Devuelve { ok, accion guardada | sin_cambios, vigente }. Solo service_role.';

-- ===========================================================================================================================================
-- 5. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
alter table public.precios_objetivo enable row level security;
alter table public.precio_objetivo_eventos enable row level security;
alter table public.parametros_teoricos enable row level security;

-- `revoke all` primero: los privilegios por defecto de Supabase (y de la 0013) dan `all` a anon, authenticated y service_role sobre toda
-- tabla nueva. Las funciones son `security invoker`: corren con los permisos de service_role, así que necesita:
--   precios_objetivo: select, insert y update (crear, editar, reactivar, quitar y el `for update`). SIN delete: la fila nunca se borra.
--   precio_objetivo_eventos y parametros_teoricos: select e insert (solo inserción, patrón de la 0035). La FK `on delete set null` de
--   `perfil_id` no exige update a service_role: la acción referencial corre con los privilegios del dueño de la tabla.
-- `references`, `trigger` y `truncate` no se dan a nadie: el dueño crea las FK y los triggers.
revoke all on public.precios_objetivo from public, anon, authenticated, service_role;
grant select, insert, update on public.precios_objetivo to service_role;

revoke all on public.precio_objetivo_eventos from public, anon, authenticated, service_role;
grant select, insert on public.precio_objetivo_eventos to service_role;

revoke all on public.parametros_teoricos from public, anon, authenticated, service_role;
grant select, insert on public.parametros_teoricos to service_role;

-- ===========================================================================================================================================
-- 6. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0052_precios_objetivo', 'M15 E1: precios_objetivo, precio_objetivo_eventos y parametros_teoricos (v1 sembrada); guardar, quitar e importar precios objetivo y guardar parametros teoricos')
on conflict (nombre) do nothing;
