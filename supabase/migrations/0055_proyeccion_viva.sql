-- 0055 · Una sola proyección viva (M7 · 07k, entrega E1, marcador `07K1`; decisiones propuestas 334 a 348).
--
-- Ficha: docs/modulos/07k-proyeccion-continua.md (§2 modelo de datos, §2.6 triggers, §2.7 funciones, §2.9 paso de los datos).
-- NUMERACIÓN: la ficha la preveía como `0056`; se construye como la `0055` para no quedar detrás de una de número mayor (la `0054` es de 08h;
-- M16 tomará la siguiente libre si llega a necesitar su tabla de parámetros, que es condicional).
-- Depende de 0000 (`tg_set_updated_at`, `perfiles`), 0018 (`proyecciones` y sus tablas hijas), 0023/0027/0029 (`proyeccion_crecimientos`),
-- 0025 (`flujo_huella_base`), 0031 (`proyeccion_lotes`, `aplicar_lote_proyeccion`), 0035 (`migraciones_aplicadas`), 0041
-- (`aprobaciones_direccion`, `huella_proyeccion`, `registrar_aprobacion_direccion`), 0043 (`devolver_cola_larga`, `revisiones_seguimiento`),
-- 0046/0053 (`aplicar_decision_mesa`) y 0050 (`flujo_k_prima`).
--
-- MODELO (§2.1, alternativa del revisor adoptada): la VIVA es la proyección `en_trabajo` con `es_viva = true` (a lo sumo una en todo el
-- sistema); una FOTO es una `archivada` con `foto_motivo` no nulo (inmutable por trigger). El `check` de estados NO cambia y ningún `check`
-- existente se toca: no hay `drop` de ninguna clase en este archivo, tampoco dentro de SQL dinámico (no hay SQL dinámico).
--
-- Qué crea o cambia:
--   1. `proyecciones`: `es_viva` (+ índice único parcial `proyecciones_viva_uniq`), los metadatos de foto (`foto_motivo`, `foto_de_id`,
--      `foto_huella`, `foto_tomada_at`, `foto_por_id`, `foto_por_nombre`) y `calculo_incompleto`. Columnas nuevas con sus propios `check`.
--   2. `proyeccion_eventos` (solo inserción): un acto sobre una proyección (decisión, lote, foto, paso…).
--   3. `proyeccion_cambios` (solo inserción): antes → después de cada registro decidido de la viva que cambió (sin las escaladas).
--   4. `evento_id` en `proyeccion_fila_anios` y `proyeccion_tiendas` (quién escribió por última vez la decisión).
--   5. `proyeccion_fotos_referencia` (solo inserción): (año, mes) → foto; la foto de referencia de cada mes publicado.
--   6. `proyeccion_revision` (editable): un contador por proyección que sube UNA vez por transacción que escribe en sus tablas hijas.
--   7. `aprobaciones_direccion.foto_id`: la foto de las cifras aprobadas (M14 sobre la viva).
--   8. Triggers: fotos inmutables (`proyecciones` y las cuatro hijas, también contra `truncate`), guardia + revisión (por fila, con bandera
--      por transacción), historial de cambios (por fila, ignora `origen = 'escalada'`) e inmutabilidad de eventos, cambios y referencias.
--   9. Funciones: `tomar_foto_proyeccion`, `aprobar_direccion_con_foto`, `pasar_a_proyeccion_viva` y `revertir_paso_a_viva` (nuevas);
--      `aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa` y `flujo_huella_base` (`create or replace`, misma firma).
--  10. RLS y privilegios; poscondición en un bloque `do $$ … $$`; registro en `migraciones_aplicadas`.
--
-- INOCUA PARA EL CÓDIGO VIGENTE (0.26.1): ninguna proyección queda con `es_viva` ni con `foto_motivo`, así que la guardia no encuentra viva,
-- el trigger de cambios no actúa, la revisión sube en las en trabajo (no la lee nadie todavía), las tres funciones de escritura aceptan lo
-- mismo que hoy (sin `evento_id` en el cuerpo escriben `evento_id = null`) y `flujo_huella_base` conserva `cerradas` (solo cambia la huella:
-- una recarga de caché del Flujo). EL PASO DE LOS DATOS NO SE EJECUTA AQUÍ: `pasar_a_proyeccion_viva` se crea pero se invoca después, con el
-- código nuevo publicado, el reporte T0 (`scripts/t0-0055.sql`) a la vista y el «sí» de Javier.
--
-- Idempotente: `add column if not exists` (con sus `check`/FK en línea: si la columna existe la cláusula entera se omite),
-- `create table if not exists`, `create index if not exists`, `create or replace function`/`trigger`, `revoke`/`grant`/`comment`
-- repetibles, `alter column … set default` (repetible), la poscondición solo lee y el registro va con `on conflict do nothing`. Sin `drop`,
-- `delete`, `truncate` ni `update` a nivel de migración. Los cuerpos de las funciones van sin comentarios `--` (el SQL Editor de Supabase los
-- parsea mal dentro de `$$`); lo que hay que saber de cada una está encima. `security invoker`, `search_path` vacío, todo calificado.
--
-- BANDERAS LOCALES DE TRANSACCIÓN (`set_config(…, true)`; se borran solas al terminar la transacción):
--   * `vector2.tomando_foto`      '1' mientras `tomar_foto_proyeccion` copia; la función la devuelve a '0' al terminar (una escritura
--                                  posterior en la misma transacción vuelve a pasar por la guardia).
--   * `vector2.vista_<id>`        '1' = esta transacción ya pasó la guardia y subió la revisión de la proyección <id> (sin guiones).
--   * `vector2.revirtiendo_paso`  '1' solo dentro de `revertir_paso_a_viva`: la única que puede devolver la ex-cerrada a `cerrada`.
--   * `vector2.aprobacion_foto_id` el `foto_id` que `aprobar_direccion_con_foto` deja para el `insert` de `registrar_aprobacion_direccion`
--                                  (default de la columna), y que vacía enseguida.

-- ===========================================================================================================================================
-- 1. `proyecciones`: la viva, los metadatos de foto y el cálculo incompleto (§2.2)
-- ===========================================================================================================================================
-- `es_viva`: a lo sumo una (índice único parcial sobre una constante) y siempre `en_trabajo`. Cerrar o archivar la viva con el código viejo
-- choca con el `check` (salvaguarda: la API nueva responde 410 antes).
alter table public.proyecciones
  add column if not exists es_viva boolean not null default false
    constraint proyecciones_es_viva_check check (not es_viva or estado = 'en_trabajo');

create unique index if not exists proyecciones_viva_uniq
  on public.proyecciones ((true))
  where es_viva;

-- `foto_motivo`: cinco motivos en la base (cuatro tipos en pantalla: `cerrada_anterior` se muestra como «Mensual»). Una foto es SIEMPRE una
-- archivada que no es la viva. El `check` cruza columnas: Postgres lo admite en línea (queda como `check` de la tabla).
alter table public.proyecciones
  add column if not exists foto_motivo text
    constraint proyecciones_foto_motivo_check
      check (foto_motivo is null or foto_motivo in ('mensual', 'manual', 'aprobacion', 'cierre_anio', 'cerrada_anterior'))
    constraint proyecciones_foto_estado_check
      check (foto_motivo is null or (estado = 'archivada' and not es_viva));

-- De qué viva sale la foto. Nula en `cerrada_anterior` y `cierre_anio` (la foto ES la proyección que cambió de estado). `restrict`: una viva
-- con fotos no se elimina (tampoco se puede: el trigger lo impide).
alter table public.proyecciones
  add column if not exists foto_de_id uuid
    constraint proyecciones_foto_de_id_fkey
      references public.proyecciones(id) on delete restrict;

-- `huella_proyeccion` de la foto en el instante de la copia (= la de la viva en ese instante, R3). Con ella se reutiliza una foto.
alter table public.proyecciones
  add column if not exists foto_huella text
    constraint proyecciones_foto_huella_check check (foto_huella is null or foto_huella ~ '^[0-9a-f]{32}$');

alter table public.proyecciones
  add column if not exists foto_tomada_at timestamptz;

alter table public.proyecciones
  add column if not exists foto_por_id uuid
    constraint proyecciones_foto_por_id_fkey
      references public.perfiles(id) on delete set null;

-- El `check` de campos obligatorios de una foto va en línea con la última columna de foto: se crea una sola vez, con ella. Las automáticas
-- llevan `foto_por_id` nulo y el nombre «Automática».
alter table public.proyecciones
  add column if not exists foto_por_nombre text
    constraint proyecciones_foto_por_nombre_len_check
      check (foto_por_nombre is null or char_length(foto_por_nombre) between 1 and 200)
    constraint proyecciones_foto_campos_check
      check (
        foto_motivo is null
        or (foto_huella is not null
            and foto_tomada_at is not null
            and foto_por_nombre is not null
            and ((foto_de_id is null) = (foto_motivo in ('cerrada_anterior', 'cierre_anio'))))
      );

-- `calcular` lo pone en true al empezar y en false solo si termina bien (R11). Mientras está en true el Flujo lee la foto de referencia.
-- Dato de la API: esta migración nunca lo escribe.
alter table public.proyecciones
  add column if not exists calculo_incompleto boolean not null default false;

-- Reutilizar una foto busca por (viva, huella); el orden por fecha lo resuelve el mismo índice con pocas filas.
create index if not exists proyecciones_foto_de_huella_idx
  on public.proyecciones (foto_de_id, foto_huella);
create index if not exists proyecciones_foto_por_id_idx
  on public.proyecciones (foto_por_id);

comment on column public.proyecciones.es_viva is
  'M7 07k (0055): la proyeccion viva, la unica que leen Compras, Flujo, Huecos, Mesa, Seguimiento, M12 a M16. A lo sumo una (proyecciones_viva_uniq) y siempre en_trabajo. Fuera del cambio de anio es la unica en trabajo.';
comment on column public.proyecciones.foto_motivo is
  'M7 07k (0055): no nulo = es una FOTO (archivada inmutable por trigger). mensual, manual, aprobacion (copias de la viva), cierre_anio (la viva saliente en el cambio de anio) y cerrada_anterior (la cerrada del 7-nov en el paso de los datos).';
comment on column public.proyecciones.foto_huella is
  'M7 07k (0055): huella_proyeccion de la foto al copiarla (igual a la de la viva en ese instante). Una foto se reutiliza si la viva tiene la misma huella.';
comment on column public.proyecciones.calculo_incompleto is
  'M7 07k (0055): calcular lo pone en true al empezar y en false solo si termina bien. Mientras es true, el Flujo lee la foto de referencia (R14). Dato de la API, nunca de una migracion.';

-- ===========================================================================================================================================
-- 2. `proyeccion_eventos` (solo inserción; §2.4)
-- ===========================================================================================================================================
-- Un acto sobre una proyección: quién, qué, cuándo y su Δ (lo calcula el servidor en `resumen`). `on delete cascade` SOLO para retirar una
-- en preparación que falló (§5.6): la viva y las fotos no se eliminan (trigger de `proyecciones`) y el trigger de esta tabla solo deja pasar
-- el borrado cuando la proyección ya no existe (la cascada).
-- `lote_id` NO lleva FK a `proyeccion_lotes` (la ficha la pedía): el evento de un lote se inserta ANTES que el lote, que nace dentro de la
-- RPC con el id que generó el navegador, y el `evento_id` de los registros exige que el evento exista antes. Una FK lo haría imposible sin
-- transacción en TypeScript. Las tres funciones de escritura comprueban que el `lote_id` del evento, si viene, sea el del lote.
create table if not exists public.proyeccion_eventos (
  id uuid primary key default gen_random_uuid(),
  proyeccion_id uuid not null
    constraint proyeccion_eventos_proyeccion_id_fkey
      references public.proyecciones(id) on delete cascade,
  tipo text not null
    constraint proyeccion_eventos_tipo_check
      check (tipo in ('decision', 'decision_tienda', 'ia', 'aplicar_curva', 'parametros', 'recalcular', 'avanzar_corte',
                      'lote_aprobacion', 'lote_cola_larga', 'lote_mesa', 'deshacer', 'foto', 'cambio_de_anio', 'paso_a_viva')),
  lote_id uuid,
  deshace_evento_id uuid
    constraint proyeccion_eventos_deshace_evento_id_fkey
      references public.proyeccion_eventos(id) on delete no action,
  foto_id uuid
    constraint proyeccion_eventos_foto_id_fkey
      references public.proyecciones(id) on delete no action,
  resumen jsonb not null default '{}'::jsonb
    constraint proyeccion_eventos_resumen_objeto_check check (jsonb_typeof(resumen) = 'object')
    constraint proyeccion_eventos_resumen_tamano_check check (pg_column_size(resumen) <= 16384),
  nota text
    constraint proyeccion_eventos_nota_len_check check (nota is null or char_length(nota) <= 300),
  perfil_id uuid
    constraint proyeccion_eventos_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null
    constraint proyeccion_eventos_usuario_nombre_len_check check (char_length(usuario_nombre) between 1 and 200),
  rol text not null
    constraint proyeccion_eventos_rol_check check (rol in ('admin', 'planner', 'gerente_compras', 'sistema')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proyeccion_eventos_deshace_tipo_check check (deshace_evento_id is null or tipo = 'deshacer')
);

create index if not exists proyeccion_eventos_proyeccion_created_idx
  on public.proyeccion_eventos (proyeccion_id, created_at desc);
create index if not exists proyeccion_eventos_lote_id_idx
  on public.proyeccion_eventos (lote_id);
create index if not exists proyeccion_eventos_foto_id_idx
  on public.proyeccion_eventos (foto_id);
create index if not exists proyeccion_eventos_perfil_id_idx
  on public.proyeccion_eventos (perfil_id);
-- Un evento se deshace una sola vez (R18); el índice cubre también la FK.
create unique index if not exists proyeccion_eventos_deshace_uniq
  on public.proyeccion_eventos (deshace_evento_id)
  where deshace_evento_id is not null;

create or replace trigger set_updated_at before update on public.proyeccion_eventos
  for each row execute function public.tg_set_updated_at();

comment on table public.proyeccion_eventos is
  'M7 07k (0055): un acto sobre una proyeccion (decision, lote, foto, recalculo, paso a viva...). INMUTABLE (insert-only): solo admite poner perfil_id en NULL y el borrado en cascada de una proyeccion que ya no existe (una en preparacion retirada). lote_id sin FK a proposito: el evento nace antes que el lote de la RPC.';

-- ===========================================================================================================================================
-- 3. `proyeccion_cambios` (solo inserción; §2.5)
-- ===========================================================================================================================================
-- Una fila por registro decidido de la VIVA cuya decisión cambió (la escribe el trigger `historial_cambios`). FK `no action`: el historial
-- no se pierde por cascada (la viva no se elimina). `clave`, `anio` y `tienda_id` van copiados para leer aunque la fila quede inactiva;
-- `tienda_id` sin FK (es una copia, no una relación). `clave` es nula en un total de tienda.
create table if not exists public.proyeccion_cambios (
  id uuid primary key default gen_random_uuid(),
  proyeccion_id uuid not null
    constraint proyeccion_cambios_proyeccion_id_fkey
      references public.proyecciones(id) on delete no action,
  evento_id uuid
    constraint proyeccion_cambios_evento_id_fkey
      references public.proyeccion_eventos(id) on delete no action,
  objetivo text not null
    constraint proyeccion_cambios_objetivo_check check (objetivo in ('registro', 'total_tienda')),
  fila_anio_id uuid
    constraint proyeccion_cambios_fila_anio_id_fkey
      references public.proyeccion_fila_anios(id) on delete no action,
  proyeccion_tienda_id uuid
    constraint proyeccion_cambios_proyeccion_tienda_id_fkey
      references public.proyeccion_tiendas(id) on delete no action,
  clave text,
  anio integer not null,
  tienda_id uuid,
  antes jsonb not null
    constraint proyeccion_cambios_antes_check check (jsonb_typeof(antes) = 'object'),
  despues jsonb not null
    constraint proyeccion_cambios_despues_check check (jsonb_typeof(despues) = 'object'),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proyeccion_cambios_objetivo_ids_check
    check ((objetivo = 'registro') = (fila_anio_id is not null)
           and (objetivo = 'total_tienda') = (proyeccion_tienda_id is not null))
);

create index if not exists proyeccion_cambios_proyeccion_created_idx
  on public.proyeccion_cambios (proyeccion_id, created_at desc);
create index if not exists proyeccion_cambios_evento_id_idx
  on public.proyeccion_cambios (evento_id);
create index if not exists proyeccion_cambios_fila_anio_id_idx
  on public.proyeccion_cambios (fila_anio_id);
create index if not exists proyeccion_cambios_proyeccion_tienda_id_idx
  on public.proyeccion_cambios (proyeccion_tienda_id);

create or replace trigger set_updated_at before update on public.proyeccion_cambios
  for each row execute function public.tg_set_updated_at();

comment on table public.proyeccion_cambios is
  'M7 07k (0055): antes -> despues de cada registro (proyeccion_fila_anios) o total de tienda (proyeccion_tiendas) de la VIVA cuya decision (decidido, origen, nota, crecimiento_pct) cambio. La escribe el trigger historial_cambios; ignora las filas escaladas (las reescribe el recalculo). INMUTABLE (insert-only).';

-- ===========================================================================================================================================
-- 4. `evento_id` en los registros (§2.5)
-- ===========================================================================================================================================
-- Quién escribió por última vez la decisión del registro. La escriben solo las escrituras de decisión (TypeScript con su evento; las tres
-- funciones SQL desde `p.evento_id`). Si una decisión cambia sin que cambie `evento_id`, la guardia lo pone en NULL: un camino que olvidó su
-- evento nunca hereda el del acto anterior (deshacer lo verá como «cambiado después»).
alter table public.proyeccion_fila_anios
  add column if not exists evento_id uuid
    constraint proyeccion_fila_anios_evento_id_fkey
      references public.proyeccion_eventos(id) on delete no action;
alter table public.proyeccion_tiendas
  add column if not exists evento_id uuid
    constraint proyeccion_tiendas_evento_id_fkey
      references public.proyeccion_eventos(id) on delete no action;

create index if not exists proyeccion_fila_anios_evento_id_idx
  on public.proyeccion_fila_anios (evento_id);
create index if not exists proyeccion_tiendas_evento_id_idx
  on public.proyeccion_tiendas (evento_id);

comment on column public.proyeccion_fila_anios.evento_id is
  'M7 07k (0055): evento de la ultima escritura de la decision de este registro. NULL si un camino no lo puso (la guardia lo anula si la decision cambia sin evento nuevo).';
comment on column public.proyeccion_tiendas.evento_id is
  'M7 07k (0055): evento de la ultima escritura de la decision de este total de tienda. NULL si un camino no lo puso.';

-- ===========================================================================================================================================
-- 5. `proyeccion_fotos_referencia` (solo inserción; §2.3)
-- ===========================================================================================================================================
-- «Lo que Compras leía cuando `periodo` pasó a ser el último mes publicado», por año de la viva (en el cambio de año la saliente y la nueva
-- tienen cada una la suya). Varias referencias pueden apuntar a la misma foto (reutilización: octubre y noviembre, publicados el mismo día).
-- Único PARCIAL `where activo` (la ficha pedía un único simple): la vuelta del paso (`revertir_paso_a_viva`) retira la referencia de la
-- ex-cerrada poniendo `activo = false` en lugar de borrarla. Así ninguna función de este archivo lleva un `delete`.
create table if not exists public.proyeccion_fotos_referencia (
  id uuid primary key default gen_random_uuid(),
  anio_en_curso integer not null
    constraint proyeccion_fotos_referencia_anio_check check (anio_en_curso between 2024 and 2100),
  periodo date not null
    constraint proyeccion_fotos_referencia_periodo_check check (extract(day from periodo) = 1),
  foto_id uuid not null
    constraint proyeccion_fotos_referencia_foto_id_fkey
      references public.proyecciones(id) on delete restrict,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists proyeccion_fotos_referencia_mes_uniq
  on public.proyeccion_fotos_referencia (anio_en_curso, periodo)
  where activo;
create index if not exists proyeccion_fotos_referencia_foto_id_idx
  on public.proyeccion_fotos_referencia (foto_id);

create or replace trigger set_updated_at before update on public.proyeccion_fotos_referencia
  for each row execute function public.tg_set_updated_at();

comment on table public.proyeccion_fotos_referencia is
  'M7 07k (0055): (anio de la viva, mes publicado) -> foto de referencia: lo que Compras leia cuando ese mes paso a ser el ultimo publicado. Una activa por (anio_en_curso, periodo). INMUTABLE: solo revertir_paso_a_viva puede poner activo = false.';

-- ===========================================================================================================================================
-- 6. `proyeccion_revision` (editable; §2.6)
-- ===========================================================================================================================================
-- Sube UNA vez por transacción y proyección que escribe en sus tablas hijas (la guardia). Va aparte y no como columna de `proyecciones`:
-- subirla allí dispararía `set_updated_at` en cada escritura, rompería el PATCH condicional por `updated_at` (`servicio.ts:645`),
-- reordenaría `proyeccionesDestino` y bloquearía la fila de la proyección en cada sentencia. `id` por convención; la clave natural es
-- `proyeccion_id` (único: es el `on conflict` del upsert de la guardia).
create table if not exists public.proyeccion_revision (
  id uuid primary key default gen_random_uuid(),
  proyeccion_id uuid not null
    constraint proyeccion_revision_proyeccion_id_fkey
      references public.proyecciones(id) on delete cascade
    constraint proyeccion_revision_proyeccion_id_key unique,
  revision bigint not null default 0
    constraint proyeccion_revision_revision_check check (revision >= 0),
  cambiada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace trigger set_updated_at before update on public.proyeccion_revision
  for each row execute function public.tg_set_updated_at();

comment on table public.proyeccion_revision is
  'M7 07k (0055): contador por proyeccion que sube una vez por transaccion que escribe en proyeccion_filas, proyeccion_fila_anios, proyeccion_tiendas o proyeccion_crecimientos (trigger guardia_proyeccion). Lo lee flujo_huella_base. Nunca toca proyecciones.updated_at.';

-- ===========================================================================================================================================
-- 7. `aprobaciones_direccion.foto_id` (§2.7, M14)
-- ===========================================================================================================================================
-- La foto de las cifras aprobadas. `aprobar_direccion_con_foto` reutiliza `registrar_aprobacion_direccion` SIN cambiarla (ficha §2.7), así
-- que el `foto_id` entra por el DEFAULT de la columna, leído de la bandera local `vector2.aprobacion_foto_id` que la función pone justo
-- antes y vacía justo después. Fuera de esa función la bandera no existe y el default es NULL (la ruta vieja sobre una cerrada, igual que
-- hoy). El trigger de inmutabilidad de la tabla y el `check` de `estado_proyeccion` no cambian.
alter table public.aprobaciones_direccion
  add column if not exists foto_id uuid
    constraint aprobaciones_direccion_foto_id_fkey
      references public.proyecciones(id) on delete restrict;
alter table public.aprobaciones_direccion
  alter column foto_id set default nullif(current_setting('vector2.aprobacion_foto_id', true), '')::uuid;

create index if not exists aprobaciones_direccion_foto_id_idx
  on public.aprobaciones_direccion (foto_id);

comment on column public.aprobaciones_direccion.foto_id is
  'M7 07k (0055): foto (archivada inmutable) de las cifras aprobadas sobre la viva. La pone aprobar_direccion_con_foto (por el default de la columna, bandera local vector2.aprobacion_foto_id). NULL en las aprobaciones de antes de 07k.';

-- ===========================================================================================================================================
-- 8. Triggers
-- ===========================================================================================================================================
-- ORDEN: los `before` de una tabla corren por orden alfabético de nombre. `foto_inmutable` y `guardia_proyeccion` corren ANTES que
-- `set_updated_at` (f, g < s): comparan `new` con `old` sin el `updated_at` movido. Igual se excluye `updated_at` de las comparaciones.
--
-- 8.1 `tg_proyeccion_foto_inmutable()` en `proyecciones` (before insert, update o delete, por fila; R2 y R7):
--   * INSERT con `foto_motivo`: solo dentro de `tomar_foto_proyeccion` (`vector2.tomando_foto = '1'`).
--   * DELETE de la viva o de una foto: `restrict_violation` (ni la viva ni las fotos se eliminan).
--   * UPDATE de una foto: solo pasa (a) el que pone en NULL una FK que se anula sola (`perfil_id`, `cerrada_por_id`, `foto_por_id`,
--     `copiada_de_id`) sin tocar nada más, (b) el que corrige `foto_huella` dentro de la copia y (c) la vuelta del paso
--     (`vector2.revirtiendo_paso = '1'`) sobre la `cerrada_anterior`. Las archivadas SIN `foto_motivo` no se tocan (por si algún camino
--     viejo las escribe; T0 lo inventaría).
create or replace function public.tg_proyeccion_foto_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_dif text[];
begin
  if tg_op = 'INSERT' then
    if new.foto_motivo is not null and coalesce(current_setting('vector2.tomando_foto', true), '') <> '1' then
      raise exception 'foto_inmutable: una foto solo nace de tomar_foto_proyeccion' using errcode = 'restrict_violation';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.es_viva then
      raise exception 'viva_no_se_elimina: la proyeccion viva no se elimina' using errcode = 'restrict_violation';
    end if;
    if old.foto_motivo is not null then
      raise exception 'foto_inmutable: una foto no se elimina' using errcode = 'restrict_violation';
    end if;
    return old;
  end if;
  if old.foto_motivo is null then
    return new;
  end if;
  if coalesce(current_setting('vector2.revirtiendo_paso', true), '') = '1' and old.foto_motivo = 'cerrada_anterior' then
    return new;
  end if;
  v_old := to_jsonb(old) - 'updated_at';
  v_new := to_jsonb(new) - 'updated_at';
  select coalesce(array_agg(k.k), '{}'::text[])
    into v_dif
    from jsonb_object_keys(v_new) as k(k)
   where (v_new -> k.k) is distinct from (v_old -> k.k);
  if v_dif <@ array['perfil_id', 'cerrada_por_id', 'foto_por_id', 'copiada_de_id']::text[]
     and not exists (select 1 from unnest(v_dif) as d(c) where (v_new -> d.c) <> 'null'::jsonb) then
    return new;
  end if;
  if v_dif = array['foto_huella']::text[] and coalesce(current_setting('vector2.tomando_foto', true), '') = '1' then
    return new;
  end if;
  raise exception 'foto_inmutable: una foto (%) no se modifica', old.foto_motivo using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_proyeccion_foto_inmutable() from public, anon, authenticated;
grant execute on function public.tg_proyeccion_foto_inmutable() to service_role;
comment on function public.tg_proyeccion_foto_inmutable() is
  'M7 07k (0055): trigger de proyecciones. Una foto (foto_motivo no nulo) solo nace dentro de tomar_foto_proyeccion; ni la viva ni una foto se eliminan; una foto no se modifica salvo FK a NULL, la correccion de foto_huella dentro de la copia y la vuelta del paso sobre la cerrada_anterior. restrict_violation.';

-- 8.2 `tg_proyeccion_hija_guardia()` en las cuatro tablas hijas (before insert, update o delete, por fila; §2.6):
--   0. INSERT con `vector2.tomando_foto = '1'`: sale enseguida (la copia de una foto no paga la guardia fila a fila).
--   1. `evento_id` caduco (solo `proyeccion_fila_anios` y `proyeccion_tiendas`): si en un UPDATE cambia la decisión (decidido, origen, nota
--      o crecimiento_pct) y `evento_id` no cambió, lo pone en NULL.
--   2. Resuelve la proyección (en `proyeccion_fila_anios`, por `fila_id`: una lectura por índice). Sin proyección (una cascada que ya la
--      borró, o una fila que no existe) no hace nada.
--   3. Si la bandera `vector2.vista_<id>` está puesta, termina: la proyección ya pasó la guardia en esta transacción (y no es una foto).
--   4. Si la proyección es una FOTO: rechaza (`restrict_violation`) salvo el UPDATE que solo anula una FK a `perfiles` (`decidido_por_id`,
--      `perfil_id`). También rechaza mover una fila desde o hacia una foto.
--   5. Pone la bandera y, si es la VIVA, no se está tomando una foto, no hay cálculo en curso ni incompleto y falta la referencia de
--      (`anio_en_curso`, `flujo_k_prima()`), llama a `tomar_foto_proyeccion` (motivo `mensual`) ANTES de que cambie la primera fila (R5).
--      La guardia NUNCA hace fallar la escritura: si la foto no se puede tomar, sigue (la toman antes M5, `calcular` y «Avanzar el corte»).
--   6. Sube la revisión (`insert … on conflict do update`, una vez por transacción y proyección; R10).
create or replace function public.tg_proyeccion_hija_guardia()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_fila uuid;
  v_fila_old uuid;
  v_proy_id uuid;
  v_otra uuid;
  v_bandera text;
  v_p public.proyecciones%rowtype;
  v_k date;
  v_old jsonb;
  v_new jsonb;
  v_dif text[];
begin
  if tg_op = 'INSERT' and coalesce(current_setting('vector2.tomando_foto', true), '') = '1' then
    return new;
  end if;

  if tg_op = 'UPDATE' and tg_table_name = 'proyeccion_fila_anios' then
    if (new.decidido is distinct from old.decidido or new.origen is distinct from old.origen
        or new.nota is distinct from old.nota or new.crecimiento_pct is distinct from old.crecimiento_pct)
       and new.evento_id is not distinct from old.evento_id then
      new.evento_id := null;
    end if;
  elsif tg_op = 'UPDATE' and tg_table_name = 'proyeccion_tiendas' then
    if (new.decidido is distinct from old.decidido or new.origen is distinct from old.origen or new.nota is distinct from old.nota)
       and new.evento_id is not distinct from old.evento_id then
      new.evento_id := null;
    end if;
  end if;

  if tg_table_name = 'proyeccion_fila_anios' then
    if tg_op = 'DELETE' then
      v_fila := old.fila_id;
    else
      v_fila := new.fila_id;
      if tg_op = 'UPDATE' then
        v_fila_old := old.fila_id;
      end if;
    end if;
    select f.proyeccion_id into v_proy_id from public.proyeccion_filas f where f.id = v_fila;
    if v_fila_old is not null and v_fila_old is distinct from v_fila then
      select f.proyeccion_id into v_otra from public.proyeccion_filas f where f.id = v_fila_old;
    end if;
  else
    if tg_op = 'DELETE' then
      v_proy_id := old.proyeccion_id;
    else
      v_proy_id := new.proyeccion_id;
      if tg_op = 'UPDATE' and old.proyeccion_id is distinct from new.proyeccion_id then
        v_otra := old.proyeccion_id;
      end if;
    end if;
  end if;

  if v_proy_id is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  v_bandera := 'vector2.vista_' || replace(v_proy_id::text, '-', '');
  if v_otra is null and coalesce(current_setting(v_bandera, true), '') = '1' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  select * into v_p from public.proyecciones where id = v_proy_id;
  if not found then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if v_p.foto_motivo is not null
     or (v_otra is not null and exists (select 1 from public.proyecciones x where x.id = v_otra and x.foto_motivo is not null)) then
    if tg_op = 'UPDATE' and v_otra is null then
      v_old := to_jsonb(old) - 'updated_at';
      v_new := to_jsonb(new) - 'updated_at';
      select coalesce(array_agg(k.k), '{}'::text[])
        into v_dif
        from jsonb_object_keys(v_new) as k(k)
       where (v_new -> k.k) is distinct from (v_old -> k.k);
      if v_dif <@ array['decidido_por_id', 'perfil_id']::text[]
         and not exists (select 1 from unnest(v_dif) as d(c) where (v_new -> d.c) <> 'null'::jsonb) then
        return new;
      end if;
    end if;
    raise exception 'foto_inmutable: % de una foto no admite % (es solo lectura)', tg_table_name, lower(tg_op)
      using errcode = 'restrict_violation';
  end if;

  perform set_config(v_bandera, '1', true);

  if v_p.es_viva
     and coalesce(current_setting('vector2.tomando_foto', true), '') <> '1'
     and not v_p.calculo_incompleto
     and not (v_p.calculando_desde is not null and v_p.calculando_desde > now() - interval '15 minutes') then
    v_k := public.flujo_k_prima(null);
    if v_k is not null and not exists (
      select 1 from public.proyeccion_fotos_referencia r
       where r.anio_en_curso = v_p.anio_en_curso
         and r.periodo = v_k
         and r.activo
    ) then
      begin
        perform public.tomar_foto_proyeccion(jsonb_build_object(
          'proyeccion_id', v_p.id, 'motivo', 'mensual', 'periodo', v_k, 'usuario_nombre', 'Automática', 'rol', 'sistema',
          'nota', 'Tomada por la guardia antes de la primera escritura con el mes publicado'));
      exception when others then
        null;
      end;
    end if;
  end if;

  insert into public.proyeccion_revision (proyeccion_id, revision, cambiada_at)
  values (v_p.id, 1, now())
  on conflict (proyeccion_id) do update
    set revision = public.proyeccion_revision.revision + 1,
        cambiada_at = now();

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke execute on function public.tg_proyeccion_hija_guardia() from public, anon, authenticated;
grant execute on function public.tg_proyeccion_hija_guardia() to service_role;
comment on function public.tg_proyeccion_hija_guardia() is
  'M7 07k (0055): trigger por fila de proyeccion_filas, proyeccion_fila_anios, proyeccion_tiendas y proyeccion_crecimientos. Anula evento_id caduco; rechaza escribir en una foto (salvo FK a perfiles a NULL); una vez por transaccion y proyeccion (bandera vector2.vista_<id>): en la viva toma la foto de referencia de flujo_k_prima si falta (sin hacer fallar la escritura) y sube proyeccion_revision.';

-- 8.3 `tg_proyeccion_cambios()` en `proyeccion_fila_anios` y `proyeccion_tiendas` (after update, por fila, con `when` sobre las columnas de
-- decisión; §2.5): solo en la VIVA. Ignora el registro si NI antes NI después tiene `origen` en (propuesta, manual) y no cambió ni `nota`
-- ni `crecimiento_pct`: así quedan fuera las filas `escalada` (las reescriben el recálculo y los totales de tienda, 2 233 en la viva) y los
-- registros sin decidir, pero se conserva el override de % de una fila sin decidir (la ficha solo hablaba del origen: desvío anotado).
create or replace function public.tg_proyeccion_cambios()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_proy uuid;
  v_clave text;
  v_tienda uuid;
  v_viva boolean;
begin
  if tg_table_name = 'proyeccion_fila_anios' then
    if not (coalesce(old.origen in ('propuesta', 'manual'), false) or coalesce(new.origen in ('propuesta', 'manual'), false))
       and old.nota is not distinct from new.nota
       and old.crecimiento_pct is not distinct from new.crecimiento_pct then
      return null;
    end if;
    select f.proyeccion_id, f.clave, f.tienda_id into v_proy, v_clave, v_tienda
      from public.proyeccion_filas f
     where f.id = new.fila_id;
    select p.es_viva into v_viva from public.proyecciones p where p.id = v_proy;
    if not coalesce(v_viva, false) then
      return null;
    end if;
    insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, tienda_id, antes, despues)
    values (
      v_proy, new.evento_id, 'registro', new.id, v_clave, new.anio, v_tienda,
      jsonb_build_object(
        'decidido', old.decidido, 'origen', old.origen, 'nota', old.nota, 'crecimiento_pct', old.crecimiento_pct,
        'propuesta_al_decidir', old.propuesta_al_decidir, 'vigente', coalesce(old.decidido, old.propuesto),
        'decidido_por_id', old.decidido_por_id, 'decidido_por_nombre', old.decidido_por_nombre, 'decision_lote_id', old.decision_lote_id),
      jsonb_build_object(
        'decidido', new.decidido, 'origen', new.origen, 'nota', new.nota, 'crecimiento_pct', new.crecimiento_pct,
        'propuesta_al_decidir', new.propuesta_al_decidir, 'vigente', coalesce(new.decidido, new.propuesto),
        'decidido_por_id', new.decidido_por_id, 'decidido_por_nombre', new.decidido_por_nombre, 'decision_lote_id', new.decision_lote_id)
    );
    return null;
  end if;

  if not (coalesce(old.origen in ('propuesta', 'manual'), false) or coalesce(new.origen in ('propuesta', 'manual'), false))
     and old.nota is not distinct from new.nota then
    return null;
  end if;
  select p.es_viva into v_viva from public.proyecciones p where p.id = new.proyeccion_id;
  if not coalesce(v_viva, false) then
    return null;
  end if;
  insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, proyeccion_tienda_id, clave, anio, tienda_id, antes, despues)
  values (
    new.proyeccion_id, new.evento_id, 'total_tienda', new.id, null, new.anio, new.tienda_id,
    jsonb_build_object(
      'decidido', old.decidido, 'origen', old.origen, 'nota', old.nota, 'crecimiento_pct', null,
      'propuesta_al_decidir', old.propuesta_al_decidir, 'vigente', coalesce(old.decidido, old.propuesto),
      'decidido_por_id', old.decidido_por_id, 'decidido_por_nombre', old.decidido_por_nombre, 'decision_lote_id', null),
    jsonb_build_object(
      'decidido', new.decidido, 'origen', new.origen, 'nota', new.nota, 'crecimiento_pct', null,
      'propuesta_al_decidir', new.propuesta_al_decidir, 'vigente', coalesce(new.decidido, new.propuesto),
      'decidido_por_id', new.decidido_por_id, 'decidido_por_nombre', new.decidido_por_nombre, 'decision_lote_id', null)
  );
  return null;
end;
$$;

revoke execute on function public.tg_proyeccion_cambios() from public, anon, authenticated;
grant execute on function public.tg_proyeccion_cambios() to service_role;
comment on function public.tg_proyeccion_cambios() is
  'M7 07k (0055): trigger after update por fila de proyeccion_fila_anios y proyeccion_tiendas. En la viva, inserta en proyeccion_cambios el antes y despues de la decision, salvo que ni antes ni despues el origen sea propuesta o manual y no cambien nota ni crecimiento_pct (fuera las escaladas).';

-- 8.4 `tg_proyeccion_historial_inmutable()` en `proyeccion_eventos`, `proyeccion_cambios` y `proyeccion_fotos_referencia` (before update o
-- delete por fila, y before truncate por sentencia). Patrón de `tg_proyeccion_lote_inmutable` (0031). Excepciones:
--   * eventos: UPDATE que solo pone `perfil_id` en NULL; DELETE cuando la proyección ya no existe (la cascada de una en preparación);
--   * referencias: UPDATE que solo pasa `activo` de true a false dentro de `revertir_paso_a_viva`.
create or replace function public.tg_proyeccion_historial_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and tg_table_name = 'proyeccion_eventos' then
    if old.perfil_id is not null and new.perfil_id is null
       and (to_jsonb(new) - 'perfil_id' - 'updated_at') = (to_jsonb(old) - 'perfil_id' - 'updated_at') then
      return new;
    end if;
  elsif tg_op = 'DELETE' and tg_table_name = 'proyeccion_eventos' then
    if not exists (select 1 from public.proyecciones p where p.id = old.proyeccion_id) then
      return old;
    end if;
  elsif tg_op = 'UPDATE' and tg_table_name = 'proyeccion_fotos_referencia' then
    if coalesce(current_setting('vector2.revirtiendo_paso', true), '') = '1' and old.activo and not new.activo
       and (to_jsonb(new) - 'activo' - 'updated_at') = (to_jsonb(old) - 'activo' - 'updated_at') then
      return new;
    end if;
  end if;
  raise exception '% es un registro inmutable: no admite cambios, borrados ni vaciado', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_proyeccion_historial_inmutable() from public, anon, authenticated;
grant execute on function public.tg_proyeccion_historial_inmutable() to service_role;
comment on function public.tg_proyeccion_historial_inmutable() is
  'M7 07k (0055): inmutabilidad de proyeccion_eventos (salvo perfil_id a NULL y la cascada de una proyeccion borrada), proyeccion_cambios y proyeccion_fotos_referencia (salvo activo a false dentro de revertir_paso_a_viva). Tambien contra truncate.';

-- 8.5 `tg_proyeccion_fotos_sin_vaciado()`: before truncate por sentencia en `proyecciones` y sus cuatro hijas. Un `truncate` se saltaría los
-- triggers por fila y borraría las fotos: se rechaza mientras exista alguna foto.
create or replace function public.tg_proyeccion_fotos_sin_vaciado()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (select 1 from public.proyecciones p where p.foto_motivo is not null) then
    raise exception 'foto_inmutable: % no se vacia mientras haya fotos', tg_table_name using errcode = 'restrict_violation';
  end if;
  return null;
end;
$$;

revoke execute on function public.tg_proyeccion_fotos_sin_vaciado() from public, anon, authenticated;
grant execute on function public.tg_proyeccion_fotos_sin_vaciado() to service_role;
comment on function public.tg_proyeccion_fotos_sin_vaciado() is
  'M7 07k (0055): before truncate de proyecciones y sus tablas hijas: rechaza el vaciado mientras exista una foto (foto_motivo no nulo).';

-- ===========================================================================================================================================
-- 9. Funciones
-- ===========================================================================================================================================
-- 9.1 `tomar_foto_proyeccion(p jsonb) returns jsonb` (§2.7). Solo `service_role` (la API y la guardia, que corre con el rol de quien escribe).
-- ENTRADA: { proyeccion_id, motivo: 'mensual'|'manual'|'aprobacion', anio?, periodo?: 'aaaa-mm-01', nombre? (manual, 1-60),
--            nota? (<= 300), perfil_id?, usuario_nombre? (por defecto «Automática»), rol? (por defecto 'sistema'), con_historico?: boolean }
-- SALIDA:  { foto_id, repetida, reutilizada, huella, anio, periodo }
-- ERRORES (raise, como `aplicar_lote_proyeccion`): FT001 `calculo_en_curso` (calculando hace menos de 15 min o `calculo_incompleto`),
--   FT002 `no_es_viva`, FT003 `payload_invalido: …`, FT004 `nombre_repetido` (manual).
-- PASOS: bloquea la viva `for no key update` (dos pedidos simultáneos se ordenan: el segundo encuentra la referencia y sale `repetida`).
--   * mensual: `anio` = el de la viva (otro es FT003) y `periodo` por defecto `flujo_k_prima()`. Si ya hay referencia activa de
--     (anio, periodo), la devuelve (`repetida`). Si la huella de la viva es la `foto_huella` de su foto MÁS RECIENTE, solo inserta la
--     referencia (`reutilizada`). Si no, copia.
--   * aprobacion: reutiliza la foto `aprobacion` más reciente de la viva con la misma huella (no una mensual ni una manual: lo aprobado
--     tiene que aparecer en Fotos como «Aprobación de dirección»); si no hay, copia.
--   * manual: copia siempre, con su nombre (único por año, sin distinguir mayúsculas: FT004).
-- LA COPIA: una sola sentencia con CTE de modificación (una sola instantánea) de las cuatro tablas hijas, con `vector2.tomando_foto = '1'`
--   (la guardia sale enseguida en cada fila copiada) y vuelta a '0' al terminar. Copia todo tal cual (también `decision_lote_id`,
--   `decision_ia_fila_id` y `evento_id`: FK válidas, M14 clasifica igual) salvo `historico`, que va como '{}' si no se pide
--   `con_historico` (P3: ni la Matriz, ni la Mensual, ni el Flujo, ni M14, ni 07i lo leen; T0 mide su peso). Las filas se emparejan por
--   `clave` (única por proyección). Después recalcula la huella de la foto y la guarda (si la viva cambió entre la lectura y la copia, la
--   foto guarda la huella de lo que copió de verdad).
-- `foto_tomada_at` = `clock_timestamp()` (no `now()`): ordena bien dos fotos de una misma transacción (la de la guardia y la de una
-- aprobación), que es lo que mira la reutilización «con su foto más reciente».
-- Nombre automático: «Foto nov-26 · 2026-12-07 20:15» (mensual) o «Aprobación de dirección · …» (hora de Lima); si choca con otro del año,
-- se le agregan cuatro caracteres del id. Inserta el evento `foto` en la viva (también cuando reutiliza; no cuando es `repetida`).
create or replace function public.tomar_foto_proyeccion(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_motivo text := p ->> 'motivo';
  v_viva public.proyecciones%rowtype;
  v_anio integer;
  v_periodo date;
  v_huella text;
  v_huella_foto text;
  v_foto uuid;
  v_previa public.proyecciones%rowtype;
  v_reut boolean := false;
  v_nombre text;
  v_usuario text := coalesce(nullif(btrim(coalesce(p ->> 'usuario_nombre', '')), ''), 'Automática');
  v_rol text := coalesce(nullif(p ->> 'rol', ''), 'sistema');
  v_perfil uuid;
  v_nota text := nullif(btrim(coalesce(p ->> 'nota', '')), '');
  v_hist boolean;
  v_ahora text := to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI');
  v_meses text[] := array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  v_n jsonb := '{}'::jsonb;
begin
  begin
    v_id := nullif(p ->> 'proyeccion_id', '')::uuid;
    v_perfil := nullif(p ->> 'perfil_id', '')::uuid;
    v_hist := coalesce((p ->> 'con_historico')::boolean, false);
    v_anio := nullif(p ->> 'anio', '')::integer;
    v_periodo := nullif(p ->> 'periodo', '')::date;
  exception when others then
    raise exception 'payload_invalido: proyeccion_id, perfil_id, con_historico, anio o periodo con formato incorrecto' using errcode = 'FT003';
  end;
  if v_id is null or v_motivo is null or v_motivo not in ('mensual', 'manual', 'aprobacion') then
    raise exception 'payload_invalido: proyeccion_id y motivo (mensual, manual o aprobacion)' using errcode = 'FT003';
  end if;
  if (v_nota is not null and char_length(v_nota) > 300) or char_length(v_usuario) > 200 then
    raise exception 'payload_invalido: nota (<= 300) o usuario_nombre (<= 200) demasiado largos' using errcode = 'FT003';
  end if;

  select * into v_viva from public.proyecciones where id = v_id for no key update;
  if not found or not v_viva.es_viva then
    raise exception 'no_es_viva' using errcode = 'FT002';
  end if;
  if v_viva.calculo_incompleto
     or (v_viva.calculando_desde is not null and v_viva.calculando_desde > now() - interval '15 minutes') then
    raise exception 'calculo_en_curso' using errcode = 'FT001';
  end if;

  if v_motivo = 'mensual' then
    v_anio := coalesce(v_anio, v_viva.anio_en_curso);
    v_periodo := coalesce(v_periodo, public.flujo_k_prima(null));
    if v_anio <> v_viva.anio_en_curso then
      raise exception 'payload_invalido: la referencia es del anio de la viva' using errcode = 'FT003';
    end if;
    if v_periodo is null or extract(day from v_periodo) <> 1 then
      raise exception 'payload_invalido: periodo (primer dia de mes) o ningun mes publicado' using errcode = 'FT003';
    end if;
    select r.foto_id into v_foto
      from public.proyeccion_fotos_referencia r
     where r.anio_en_curso = v_anio
       and r.periodo = v_periodo
       and r.activo;
    if found then
      return jsonb_build_object('foto_id', v_foto, 'repetida', true, 'reutilizada', false,
        'huella', (select f.foto_huella from public.proyecciones f where f.id = v_foto),
        'anio', v_anio, 'periodo', to_char(v_periodo, 'YYYY-MM-DD'));
    end if;
  else
    v_anio := null;
    v_periodo := null;
  end if;

  if v_motivo = 'manual' then
    v_nombre := btrim(coalesce(p ->> 'nombre', ''));
    if char_length(v_nombre) not between 1 and 60 then
      raise exception 'payload_invalido: nombre de 1 a 60 caracteres' using errcode = 'FT003';
    end if;
    if exists (
      select 1 from public.proyecciones x
       where x.anio_en_curso = v_viva.anio_en_curso
         and upper(x.nombre) = upper(v_nombre)
    ) then
      raise exception 'nombre_repetido' using errcode = 'FT004';
    end if;
  end if;

  v_huella := public.huella_proyeccion(v_id);

  if v_motivo = 'mensual' then
    select f.* into v_previa
      from public.proyecciones f
     where f.foto_de_id = v_id
     order by f.foto_tomada_at desc, f.created_at desc, f.id desc
     limit 1;
    if found and v_previa.foto_huella = v_huella then
      v_foto := v_previa.id;
      v_reut := true;
    end if;
  elsif v_motivo = 'aprobacion' then
    select f.id into v_foto
      from public.proyecciones f
     where f.foto_de_id = v_id
       and f.foto_motivo = 'aprobacion'
       and f.foto_huella = v_huella
     order by f.foto_tomada_at desc, f.created_at desc, f.id desc
     limit 1;
    v_reut := found;
  end if;

  if not v_reut then
    v_foto := gen_random_uuid();
    if v_motivo = 'mensual' then
      v_nombre := 'Foto ' || v_meses[extract(month from v_periodo)::integer] || '-' || to_char(v_periodo, 'YY') || ' · ' || v_ahora;
    elsif v_motivo = 'aprobacion' then
      v_nombre := 'Aprobación de dirección · ' || v_ahora;
    end if;
    if v_motivo <> 'manual' and exists (
      select 1 from public.proyecciones x
       where x.anio_en_curso = v_viva.anio_en_curso
         and upper(x.nombre) = upper(v_nombre)
    ) then
      v_nombre := v_nombre || ' · ' || left(v_foto::text, 4);
    end if;

    perform set_config('vector2.tomando_foto', '1', true);

    with nueva as (
      insert into public.proyecciones (
        id, anio_en_curso, nombre, estado, hasta_periodo, parametros, resumen, calculando_desde, calculado_at, cerrada_at,
        cerrada_por_id, cerrada_por_nombre, nota, perfil_id, usuario_nombre, activo, huella_flujo, copiada_de_id, es_viva,
        foto_motivo, foto_de_id, foto_huella, foto_tomada_at, foto_por_id, foto_por_nombre, calculo_incompleto
      )
      select v_foto, v.anio_en_curso, v_nombre, 'archivada', v.hasta_periodo, v.parametros, v.resumen, null, v.calculado_at, null,
             null, null, v_nota, v_perfil, v_usuario, true, v.huella_flujo, null, false,
             v_motivo, v.id, v_huella, clock_timestamp(), v_perfil, v_usuario, false
        from public.proyecciones v
       where v.id = v_id
      returning id
    ),
    filas as (
      insert into public.proyeccion_filas (
        proyeccion_id, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, clave, nivel_proyectado, agrupacion_estacionalidad_id,
        temporada, curva, curva_origen, factores_mes, historico, participaciones, composicion, avisos, activo
      )
      select n.id, f.tienda_id, f.gml_id, f.equivalencia_id, f.agrupacion_marca_id, f.clave, f.nivel_proyectado,
             f.agrupacion_estacionalidad_id, f.temporada, f.curva, f.curva_origen, f.factores_mes,
             case when v_hist then f.historico else '{}'::jsonb end, f.participaciones, f.composicion, f.avisos, f.activo
        from public.proyeccion_filas f
        cross join nueva n
       where f.proyeccion_id = v_id
      returning id, clave
    ),
    anios as (
      insert into public.proyeccion_fila_anios (
        fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, referencia_alternativa, referencia_tres_meses, explicacion,
        crecimiento_pct, decidido, origen, propuesta_al_decidir, nota, decidido_at, decidido_por_id, decidido_por_nombre, meses,
        origen_meses, curva_origen_usada, meses_propuestos, curva_origen_propuesta, avisos, activo, base_siguiente, base_normalizada,
        decision_ia_fila_id, decision_lote_id, evento_id
      )
      select nf.id, a.anio, a.bloque, a.subbloque, a.vendido, a.propuesto, a.metodo, a.referencia_alternativa, a.referencia_tres_meses,
             a.explicacion, a.crecimiento_pct, a.decidido, a.origen, a.propuesta_al_decidir, a.nota, a.decidido_at, a.decidido_por_id,
             a.decidido_por_nombre, a.meses, a.origen_meses, a.curva_origen_usada, a.meses_propuestos, a.curva_origen_propuesta,
             a.avisos, a.activo, a.base_siguiente, a.base_normalizada, a.decision_ia_fila_id, a.decision_lote_id, a.evento_id
        from public.proyeccion_fila_anios a
        join public.proyeccion_filas f on f.id = a.fila_id and f.proyeccion_id = v_id
        join filas nf on nf.clave = f.clave
      returning 1
    ),
    tiendas as (
      insert into public.proyeccion_tiendas (
        proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, venta_esperada_usada, referente_id_usado, origen_composicion,
        rampa, unidades_maduras, vendido, propuesto, metodo, decidido, origen, propuesta_al_decidir, nota, decidido_at,
        decidido_por_id, decidido_por_nombre, explicacion, referencia_alternativa, referencia_tres_meses, avisos, activo, evento_id
      )
      select n.id, t.tienda_id, t.anio, t.bloque, t.subbloque, t.fecha_usada, t.venta_esperada_usada, t.referente_id_usado,
             t.origen_composicion, t.rampa, t.unidades_maduras, t.vendido, t.propuesto, t.metodo, t.decidido, t.origen,
             t.propuesta_al_decidir, t.nota, t.decidido_at, t.decidido_por_id, t.decidido_por_nombre, t.explicacion,
             t.referencia_alternativa, t.referencia_tres_meses, t.avisos, t.activo, t.evento_id
        from public.proyeccion_tiendas t
        cross join nueva n
       where t.proyeccion_id = v_id
      returning 1
    ),
    crec as (
      insert into public.proyeccion_crecimientos (
        proyeccion_id, genero_id, mundo_id, pct, nota, perfil_id, usuario_nombre, activo, crecimiento_id, version, sobre_base
      )
      select n.id, c.genero_id, c.mundo_id, c.pct, c.nota, c.perfil_id, c.usuario_nombre, c.activo, c.crecimiento_id, c.version,
             c.sobre_base
        from public.proyeccion_crecimientos c
        cross join nueva n
       where c.proyeccion_id = v_id
      returning 1
    )
    select jsonb_build_object(
             'filas', (select count(*) from filas),
             'registros', (select count(*) from anios),
             'tiendas', (select count(*) from tiendas),
             'crecimientos', (select count(*) from crec),
             'con_historico', v_hist)
      into v_n;

    v_huella_foto := public.huella_proyeccion(v_foto);
    if v_huella_foto is distinct from v_huella then
      update public.proyecciones set foto_huella = v_huella_foto where id = v_foto;
      v_huella := v_huella_foto;
    end if;

    perform set_config('vector2.tomando_foto', '0', true);
  end if;

  if v_motivo = 'mensual' then
    insert into public.proyeccion_fotos_referencia (anio_en_curso, periodo, foto_id)
    values (v_anio, v_periodo, v_foto)
    on conflict (anio_en_curso, periodo) where activo do nothing;
  end if;

  insert into public.proyeccion_eventos (proyeccion_id, tipo, foto_id, resumen, nota, perfil_id, usuario_nombre, rol)
  values (
    v_id, 'foto', v_foto,
    jsonb_build_object('motivo', v_motivo, 'reutilizada', v_reut, 'huella', v_huella,
      'anio', v_anio, 'periodo', to_char(v_periodo, 'YYYY-MM-DD'), 'copiados', v_n),
    v_nota, v_perfil, v_usuario, v_rol
  );

  return jsonb_build_object('foto_id', v_foto, 'repetida', false, 'reutilizada', v_reut, 'huella', v_huella,
    'anio', v_anio, 'periodo', to_char(v_periodo, 'YYYY-MM-DD'));
end;
$$;

revoke execute on function public.tomar_foto_proyeccion(jsonb) from public, anon, authenticated;
grant execute on function public.tomar_foto_proyeccion(jsonb) to service_role;
comment on function public.tomar_foto_proyeccion(jsonb) is
  'M7 07k (0055): toma una foto de la viva (mensual, manual o aprobacion) o la reutiliza si la huella no cambio. Bloquea la viva (for no key update); FT001 calculo_en_curso, FT002 no_es_viva, FT003 payload_invalido, FT004 nombre_repetido. Mensual: una referencia por (anio, periodo), repetida si ya existe. Copia en una sola sentencia (CTE) las cuatro tablas hijas, sin historico salvo con_historico, con vector2.tomando_foto en 1 y de vuelta a 0. Inserta el evento foto. Devuelve { foto_id, repetida, reutilizada, huella, anio, periodo }. Solo service_role.';

-- 9.2 `aprobar_direccion_con_foto(p jsonb) returns jsonb` (§2.7, §3.6; M14 sobre la viva). Solo `service_role` (`POST /api/direccion/
-- aprobaciones` con `requireAdmin`). ENTRADA: la de `registrar_aprobacion_direccion` ({ proyeccion_id?, huella_vista, resultado, motivo,
-- comentario, resumen, perfil_id, usuario_nombre, rol }); `proyeccion_id`, si viene, debe ser la viva.
-- UNA transacción, sin fotos huérfanas: bloquea la viva; comprueba activa, cálculo, `resumen` y huella (`huella_distinta` SIN foto);
-- obtiene la foto `aprobacion` (reutiliza una de esa huella o copia) y comprueba que su huella sea la que vio el admin; deja el `foto_id` en
-- la bandera y llama a `registrar_aprobacion_direccion` (sin cambios: sus validaciones son las de siempre e inserta `estado_proyeccion =
-- 'en_trabajo'`, que el `check` de la 0041 ya admite). Si algo devuelve error, el subbloque se revierte: ni foto ni aprobación.
-- Errores en el jsonb, sin raise (como `registrar_aprobacion_direccion`): `sin_viva`, `no_es_viva`, `no_encontrada`, `calculo_en_curso`,
-- `sin_calcular`, `huella_distinta` (con `huella_actual`) y los que devuelva `registrar_aprobacion_direccion`. Éxito: la fila insertada
-- (con `foto_id`) más `foto_reutilizada`.
create or replace function public.aprobar_direccion_con_foto(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_viva public.proyecciones%rowtype;
  v_pedida text := nullif(p ->> 'proyeccion_id', '');
  v_huella text;
  v_foto jsonb;
  v_ap jsonb;
  v_err jsonb;
begin
  select * into v_viva from public.proyecciones where es_viva for no key update;
  if not found then
    return jsonb_build_object('error', 'sin_viva');
  end if;
  if v_pedida is not null and v_pedida is distinct from v_viva.id::text then
    return jsonb_build_object('error', 'no_es_viva');
  end if;
  if not v_viva.activo then
    return jsonb_build_object('error', 'no_encontrada');
  end if;
  if v_viva.calculo_incompleto
     or (v_viva.calculando_desde is not null and v_viva.calculando_desde > now() - interval '15 minutes') then
    return jsonb_build_object('error', 'calculo_en_curso');
  end if;
  if v_viva.resumen is null then
    return jsonb_build_object('error', 'sin_calcular');
  end if;

  v_huella := public.huella_proyeccion(v_viva.id);
  if v_huella is distinct from (p ->> 'huella_vista') or v_huella is distinct from (p -> 'resumen' ->> 'huella') then
    return jsonb_build_object('error', 'huella_distinta', 'huella_actual', v_huella);
  end if;

  begin
    v_foto := public.tomar_foto_proyeccion(jsonb_build_object(
      'proyeccion_id', v_viva.id, 'motivo', 'aprobacion', 'perfil_id', p ->> 'perfil_id',
      'usuario_nombre', p ->> 'usuario_nombre', 'rol', p ->> 'rol'));
    if (v_foto ->> 'huella') is distinct from v_huella then
      v_err := jsonb_build_object('error', 'huella_distinta', 'huella_actual', v_foto ->> 'huella');
      raise exception 'huella_distinta' using errcode = 'AD001';
    end if;
    perform set_config('vector2.aprobacion_foto_id', v_foto ->> 'foto_id', true);
    v_ap := public.registrar_aprobacion_direccion(p || jsonb_build_object('proyeccion_id', v_viva.id));
    perform set_config('vector2.aprobacion_foto_id', '', true);
    if v_ap ? 'error' then
      v_err := v_ap;
      raise exception '%', v_ap ->> 'error' using errcode = 'AD001';
    end if;
    if (v_ap ->> 'foto_id') is distinct from (v_foto ->> 'foto_id') then
      raise exception 'aprobacion_sin_foto: la aprobacion no quedo atada a su foto' using errcode = 'AD002';
    end if;
  exception
    when sqlstate 'AD001' then
      return v_err;
    when sqlstate 'FT001' then
      return jsonb_build_object('error', 'calculo_en_curso');
  end;

  return v_ap || jsonb_build_object('foto_reutilizada', coalesce((v_foto ->> 'reutilizada')::boolean, false));
end;
$$;

revoke execute on function public.aprobar_direccion_con_foto(jsonb) from public, anon, authenticated;
grant execute on function public.aprobar_direccion_con_foto(jsonb) to service_role;
comment on function public.aprobar_direccion_con_foto(jsonb) is
  'M7 07k (0055, M14): aprobacion de direccion sobre la VIVA con su foto, en una transaccion. Bloquea la viva, comprueba la huella (huella_distinta sin foto), toma o reutiliza la foto aprobacion y llama a registrar_aprobacion_direccion (sin cambios) con foto_id por el default de la columna. Si algo falla no queda ni foto ni aprobacion. Errores en el jsonb: sin_viva, no_es_viva, no_encontrada, calculo_en_curso, sin_calcular, huella_distinta y los de registrar. Solo service_role.';

-- 9.3 Las tres funciones de escritura de la proyección (`create or replace`, MISMA firma; §2.7). Cuerpo copiado VERBATIM de su última versión
-- (0031, 0043 y 0053) con tres añadidos y nada más (humo-0055 lo comprueba con el md5 del cuerpo anterior):
--   a. `v_evento uuid;` en `declare`;
--   b. tras la comprobación de `calculado_at` (LP003, DC003, MD003): `v_evento := p.evento_id` y, si viene, debe ser un evento de ESTA
--      proyección, de SU tipo (`lote_aprobacion`, `lote_cola_larga` o `lote_mesa`, o `deshacer`) y sin `lote_id` o con el del lote; si no,
--      el código de payload de cada una (LP007, DC007, MD011);
--   c. `evento_id = v_evento` al final de la lista fija del `update` de `proyeccion_fila_anios` (y del de `proyeccion_tiendas` en la mesa).
-- Siguen aceptando SOLO `en_trabajo` (así rechazan las fotos sin tocar su lógica). Sin `evento_id` en el cuerpo (código vigente) escriben
-- `evento_id = null`: «escrito por un camino sin evento».

create or replace function public.aplicar_lote_proyeccion(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
  v_evento uuid;
  v_lote_id uuid;
  v_proy_id uuid;
  v_tipo text;
  v_revierte uuid;
  v_huella text;
  v_calc timestamptz;
  v_proy public.proyecciones%rowtype;
  v_ex public.proyeccion_lotes%rowtype;
  v_rev public.proyeccion_lotes%rowtype;
  v_g jsonb;
  v_f jsonb;
  v_r jsonb;
  v_gtipo text;
  v_gprop uuid;
  v_vig uuid;
  v_ids uuid[];
  v_gi integer;
  v_est jsonb := '{}'::jsonb;
  v_vistos uuid[] := '{}'::uuid[];
  v_lect_mal integer;
  v_gcod text;
  v_cod text[];
  v_falla boolean;
  v_i integer;
  v_n integer;
  v_obj integer;
  v_cf text;
  v_a public.proyeccion_fila_anios%rowtype;
  v_x public.proyeccion_fila_anios%rowtype;
  v_set jsonb;
  v_fila_id uuid;
  v_fila_anio integer;
  v_fid uuid;
  v_pfid uuid;
  v_resumen jsonb;
  v_permitidas text[] := array[
    'bloque', 'subbloque', 'vendido', 'propuesto', 'metodo', 'referencia_alternativa', 'referencia_tres_meses', 'explicacion',
    'base_siguiente', 'base_normalizada', 'meses', 'origen_meses', 'curva_origen_usada', 'meses_propuestos',
    'curva_origen_propuesta', 'avisos', 'crecimiento_pct', 'decidido', 'origen', 'propuesta_al_decidir', 'nota', 'decidido_at',
    'decidido_por_id', 'decidido_por_nombre', 'decision_ia_fila_id', 'decision_lote_id'
  ];
begin
  if v_lote is null or jsonb_typeof(v_lote) <> 'object' or jsonb_typeof(p -> 'grupos') is distinct from 'array' then
    raise exception 'payload_invalido: faltan lote o grupos' using errcode = 'LP007';
  end if;
  v_lote_id := (v_lote ->> 'id')::uuid;
  v_proy_id := (v_lote ->> 'proyeccion_id')::uuid;
  v_tipo := v_lote ->> 'tipo';
  v_revierte := nullif(v_lote ->> 'revierte_lote_id', '')::uuid;
  v_huella := v_lote ->> 'huella_cuerpo';
  v_calc := (v_lote ->> 'calculado_at_esperado')::timestamptz;
  if v_lote_id is null or v_proy_id is null or v_huella is null then
    raise exception 'payload_invalido: lote sin id, proyeccion_id o huella_cuerpo' using errcode = 'LP007';
  end if;
  if v_tipo is null or v_tipo not in ('aprobar', 'reaprobar', 'revertir') then
    raise exception 'payload_invalido: tipo de lote desconocido' using errcode = 'LP007';
  end if;
  if (v_tipo = 'revertir') <> (v_revierte is not null) then
    raise exception 'payload_invalido: revierte_lote_id va con el tipo revertir y solo con el' using errcode = 'LP007';
  end if;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found then
    raise exception 'proyeccion_no_encontrada' using errcode = 'LP006';
  end if;

  select * into v_ex
    from public.proyeccion_lotes
   where id = v_lote_id;
  if found then
    if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
      return public.respuesta_lote_proyeccion(v_lote_id, true);
    end if;
    raise exception 'lote_ajeno' using errcode = 'LP004';
  end if;

  if v_proy.estado <> 'en_trabajo' then
    raise exception 'proyeccion_%', v_proy.estado using errcode = 'LP001';
  end if;
  if v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes' then
    raise exception 'calculo_en_curso' using errcode = 'LP002';
  end if;
  if v_proy.calculado_at is null or v_calc is distinct from v_proy.calculado_at then
    raise exception 'datos_cambiaron' using errcode = 'LP003';
  end if;
  v_evento := nullif(p ->> 'evento_id', '')::uuid;
  if v_evento is not null and not exists (
    select 1 from public.proyeccion_eventos ev
     where ev.id = v_evento
       and ev.proyeccion_id = v_proy_id
       and ev.tipo in ('lote_aprobacion', 'deshacer')
       and (ev.lote_id is null or ev.lote_id = v_lote_id)
  ) then
    raise exception 'payload_invalido: evento_id no es un evento de esta proyeccion, de este tipo y de este lote' using errcode = 'LP007';
  end if;
  if v_tipo = 'revertir' then
    select * into v_rev
      from public.proyeccion_lotes
     where id = v_revierte;
    if not found or v_rev.proyeccion_id is distinct from v_proy_id or v_rev.tipo not in ('aprobar', 'reaprobar') then
      raise exception 'no_revertible' using errcode = 'LP005';
    end if;
  end if;

  begin
    select coalesce(array_agg(distinct q.id), '{}'::uuid[]) into v_ids
      from (
        select (l ->> 'id')::uuid as id
          from jsonb_array_elements(p -> 'grupos') as g
          cross join lateral jsonb_array_elements(coalesce(g -> 'registros_lectura', '[]'::jsonb)) as l
        union all
        select (r ->> 'id')::uuid
          from jsonb_array_elements(p -> 'grupos') as g
          cross join lateral jsonb_array_elements(coalesce(g -> 'filas', '[]'::jsonb)) as f
          cross join lateral jsonb_array_elements(coalesce(f -> 'registros', '[]'::jsonb)) as r
      ) q;

    perform 1
       from public.proyeccion_fila_anios a
       join public.proyeccion_filas pf on pf.id = a.fila_id
      where a.id = any (v_ids)
        and pf.proyeccion_id = v_proy_id
      order by a.fila_id, a.anio
        for update of a;

    for v_g, v_gi in
      select e.value, e.ord::integer
        from jsonb_array_elements(p -> 'grupos') with ordinality as e(value, ord)
       order by e.ord
    loop
      v_gtipo := v_g ->> 'tipo';
      if v_gtipo is null or v_gtipo not in ('ia', 'metodo', 'revertir') or (v_gtipo = 'revertir') <> (v_tipo = 'revertir') then
        raise exception 'payload_invalido: tipo de grupo incoherente con el tipo de lote' using errcode = 'LP007';
      end if;
      v_gprop := nullif(v_g ->> 'propuesta_gm_id', '')::uuid;

      select count(*) into v_lect_mal
        from jsonb_to_recordset(coalesce(v_g -> 'registros_lectura', '[]'::jsonb)) as l(id uuid, updated_at_esperado timestamptz)
        left join lateral (
          select a.updated_at
            from public.proyeccion_fila_anios a
            join public.proyeccion_filas pf on pf.id = a.fila_id
           where a.id = l.id
             and pf.proyeccion_id = v_proy_id
        ) as ra on true
       where ra.updated_at is null
          or l.updated_at_esperado is null
          or ra.updated_at <> l.updated_at_esperado;

      v_gcod := null;
      if v_lect_mal > 0 then
        v_gcod := 'cambio_concurrente';
      elsif v_gtipo = 'ia' then
        select pg.id into v_vig
          from public.ia_propuestas_gm pg
         where pg.proyeccion_id = v_proy_id
           and pg.gm_clave = (v_g ->> 'gm_clave')
         order by pg.created_at desc, pg.id asc
         limit 1;
        if v_vig is distinct from v_gprop then
          v_gcod := 'ia_no_vigente';
        end if;
      end if;

      v_cod := array[]::text[];
      v_falla := false;
      v_i := 0;
      for v_f in
        select e.value
          from jsonb_array_elements(coalesce(v_g -> 'filas', '[]'::jsonb)) with ordinality as e(value, ord)
         order by e.ord
      loop
        v_i := v_i + 1;
        v_cf := nullif(v_f ->> 'rechazo', '');
        if v_cf is null then
          v_fila_id := (v_f ->> 'fila_id')::uuid;
          v_fila_anio := (v_f ->> 'anio')::integer;
          v_obj := 0;
          for v_r in
            select e.value
              from jsonb_array_elements(coalesce(v_f -> 'registros', '[]'::jsonb)) with ordinality as e(value, ord)
             order by e.ord
          loop
            if (v_r ->> 'id')::uuid = any (v_vistos) then
              raise exception 'payload_invalido: un registro aparece en mas de una fila del lote' using errcode = 'LP007';
            end if;
            v_vistos := v_vistos || (v_r ->> 'id')::uuid;
            v_set := coalesce(v_r -> 'set', '{}'::jsonb);
            if jsonb_typeof(v_set) <> 'object' then
              raise exception 'payload_invalido: set no es un objeto' using errcode = 'LP007';
            end if;
            if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_permitidas)) then
              raise exception 'payload_invalido: columna fuera de la lista fija de set' using errcode = 'LP007';
            end if;
            if (v_set ->> 'decision_lote_id') is not null
               and (v_tipo = 'revertir' or (v_set ->> 'decision_lote_id')::uuid <> v_lote_id) then
              raise exception 'payload_invalido: decision_lote_id solo puede ser null o el id del lote' using errcode = 'LP007';
            end if;
            select a.* into v_a
              from public.proyeccion_fila_anios a
              join public.proyeccion_filas pf on pf.id = a.fila_id
             where a.id = (v_r ->> 'id')::uuid
               and pf.proyeccion_id = v_proy_id;
            if not found then
              if v_cf is null then
                v_cf := 'cambio_concurrente';
              end if;
              if coalesce((v_r ->> 'objetivo')::boolean, false) then
                v_obj := v_obj + 1;
              end if;
              continue;
            end if;
            if v_a.fila_id is distinct from v_fila_id then
              raise exception 'payload_invalido: un registro no es de la fila indicada' using errcode = 'LP007';
            end if;
            if coalesce((v_r ->> 'objetivo')::boolean, false) then
              v_obj := v_obj + 1;
              if v_a.anio is distinct from v_fila_anio then
                raise exception 'payload_invalido: el registro objetivo no es del anio de la fila' using errcode = 'LP007';
              end if;
            end if;
            if v_cf is null and v_a.updated_at is distinct from (v_r ->> 'updated_at_esperado')::timestamptz then
              v_cf := 'cambio_concurrente';
            end if;
            if v_cf is null and not v_a.activo then
              v_cf := 'fila_inactiva';
            end if;
            if v_cf is null and coalesce((v_r ->> 'objetivo')::boolean, false) then
              if v_tipo = 'aprobar' then
                if v_a.decidido is not null then
                  v_cf := 'ya_decidida';
                end if;
              elsif v_tipo = 'reaprobar' then
                if v_a.decision_lote_id is null
                   or v_a.decidido is distinct from nullif(v_f ->> 'decidido_esperado', '')::integer then
                  v_cf := 'cambiada_despues';
                end if;
              else
                if v_a.decision_lote_id is distinct from v_revierte then
                  v_cf := 'cambiada_despues';
                end if;
              end if;
            end if;
          end loop;
          if v_obj <> 1 then
            raise exception 'payload_invalido: cada fila lleva exactamente un registro objetivo' using errcode = 'LP007';
          end if;
          if v_cf is null and v_gtipo = 'ia' then
            v_pfid := nullif(v_f ->> 'propuesta_fila_id', '')::uuid;
            if v_pfid is null
               or v_gprop is null
               or not exists (
                 select 1
                   from public.ia_propuestas_filas ipf
                  where ipf.id = v_pfid
                    and ipf.propuesta_gm_id = v_gprop
               ) then
              v_cf := 'ia_fila_ajena';
            end if;
          end if;
        end if;
        v_cod[v_i] := v_cf;
        if v_cf is not null then
          v_falla := true;
        end if;
      end loop;

      v_est := v_est || jsonb_build_object(
        v_gi::text,
        jsonb_build_object('gcod', v_gcod, 'falla', v_falla, 'cod', to_jsonb(v_cod))
      );
    end loop;

    for v_g, v_gi in
      select e.value, e.ord::integer
        from jsonb_array_elements(p -> 'grupos') with ordinality as e(value, ord)
       order by e.ord
    loop
      v_gtipo := v_g ->> 'tipo';
      v_gcod := v_est -> (v_gi::text) ->> 'gcod';
      v_falla := (v_est -> (v_gi::text) ->> 'falla')::boolean;
      v_i := 0;
      for v_f in
        select e.value
          from jsonb_array_elements(coalesce(v_g -> 'filas', '[]'::jsonb)) with ordinality as e(value, ord)
         order by e.ord
      loop
        v_i := v_i + 1;
        v_cf := v_est -> (v_gi::text) -> 'cod' ->> (v_i - 1);
        if v_cf is null then
          if v_gcod is not null then
            v_cf := v_gcod;
          elsif v_gtipo = 'ia' and v_falla then
            v_cf := 'grupo_rechazado';
          end if;
        end if;

        if v_cf is null then
          for v_r in
            select e.value
              from jsonb_array_elements(coalesce(v_f -> 'registros', '[]'::jsonb)) with ordinality as e(value, ord)
             order by e.ord
          loop
            v_set := coalesce(v_r -> 'set', '{}'::jsonb);
            v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
            update public.proyeccion_fila_anios a
               set bloque = case when v_set ? 'bloque' then v_x.bloque else a.bloque end,
                   subbloque = case when v_set ? 'subbloque' then v_x.subbloque else a.subbloque end,
                   vendido = case when v_set ? 'vendido' then v_x.vendido else a.vendido end,
                   propuesto = case when v_set ? 'propuesto' then v_x.propuesto else a.propuesto end,
                   metodo = case when v_set ? 'metodo' then v_x.metodo else a.metodo end,
                   referencia_alternativa = case when v_set ? 'referencia_alternativa' then v_x.referencia_alternativa else a.referencia_alternativa end,
                   referencia_tres_meses = case when v_set ? 'referencia_tres_meses' then v_x.referencia_tres_meses else a.referencia_tres_meses end,
                   explicacion = case when v_set ? 'explicacion' then v_x.explicacion else a.explicacion end,
                   base_siguiente = case when v_set ? 'base_siguiente' then v_x.base_siguiente else a.base_siguiente end,
                   base_normalizada = case when v_set ? 'base_normalizada' then v_x.base_normalizada else a.base_normalizada end,
                   meses = case when v_set ? 'meses' then v_x.meses else a.meses end,
                   origen_meses = case when v_set ? 'origen_meses' then v_x.origen_meses else a.origen_meses end,
                   curva_origen_usada = case when v_set ? 'curva_origen_usada' then v_x.curva_origen_usada else a.curva_origen_usada end,
                   meses_propuestos = case when v_set ? 'meses_propuestos' then v_x.meses_propuestos else a.meses_propuestos end,
                   curva_origen_propuesta = case when v_set ? 'curva_origen_propuesta' then v_x.curva_origen_propuesta else a.curva_origen_propuesta end,
                   avisos = case when v_set ? 'avisos' then v_x.avisos else a.avisos end,
                   crecimiento_pct = case when v_set ? 'crecimiento_pct' then v_x.crecimiento_pct else a.crecimiento_pct end,
                   decidido = case when v_set ? 'decidido' then v_x.decidido else a.decidido end,
                   origen = case when v_set ? 'origen' then v_x.origen else a.origen end,
                   propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_x.propuesta_al_decidir else a.propuesta_al_decidir end,
                   nota = case when v_set ? 'nota' then v_x.nota else a.nota end,
                   decidido_at = case when v_set ? 'decidido_at' then v_x.decidido_at else a.decidido_at end,
                   decidido_por_id = case when v_set ? 'decidido_por_id' then v_x.decidido_por_id else a.decidido_por_id end,
                   decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_x.decidido_por_nombre else a.decidido_por_nombre end,
                   decision_ia_fila_id = case when v_set ? 'decision_ia_fila_id' then v_x.decision_ia_fila_id else a.decision_ia_fila_id end,
                   decision_lote_id = case when v_set ? 'decision_lote_id' then v_x.decision_lote_id else a.decision_lote_id end,
                   evento_id = v_evento
             where a.id = (v_r ->> 'id')::uuid
               and a.activo = true;
            get diagnostics v_n = row_count;
            if v_n <> 1 then
              raise exception 'registro_no_escrito' using errcode = 'LP008';
            end if;
          end loop;
        end if;

        v_fid := nullif(v_f ->> 'fila_id', '')::uuid;
        if v_fid is not null and not exists (
          select 1 from public.proyeccion_filas where id = v_fid and proyeccion_id = v_proy_id
        ) then
          v_fid := null;
        end if;
        v_pfid := nullif(v_f ->> 'propuesta_fila_id', '')::uuid;
        if v_pfid is not null and not exists (select 1 from public.ia_propuestas_filas where id = v_pfid) then
          v_pfid := null;
        end if;
        insert into public.proyeccion_lote_filas (
          lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, valor_actual,
          decidido_anterior, propuesta_fila_id
        )
        values (
          v_lote_id, v_fid, v_f ->> 'fila_clave', v_g ->> 'gm_clave', (v_f ->> 'anio')::integer,
          coalesce(nullif(v_f ->> 'fuente', ''), v_gtipo), coalesce(v_cf, 'aplicada'),
          nullif(v_f ->> 'valor', '')::integer, nullif(v_f ->> 'valor_esperado', '')::integer,
          nullif(v_f ->> 'valor_actual', '')::integer, nullif(v_f ->> 'decidido_anterior', '')::integer, v_pfid
        );
      end loop;
    end loop;

    select jsonb_build_object(
        'pedidas', count(*),
        'aplicadas', count(*) filter (where f.resultado = 'aplicada'),
        'rechazadas', coalesce((
          select jsonb_object_agg(r.resultado, r.n)
            from (
              select f2.resultado, count(*) as n
                from public.proyeccion_lote_filas f2
               where f2.lote_id = v_lote_id
                 and f2.resultado <> 'aplicada'
               group by f2.resultado
            ) r
        ), '{}'::jsonb),
        'por_fuente', '{"ia": {"filas": 0, "unidades": 0}, "metodo": {"filas": 0, "unidades": 0}}'::jsonb || coalesce((
          select jsonb_object_agg(s.fuente, jsonb_build_object('filas', s.n, 'unidades', s.u))
            from (
              select f3.fuente, count(*) as n, coalesce(sum(f3.valor), 0) as u
                from public.proyeccion_lote_filas f3
               where f3.lote_id = v_lote_id
                 and f3.resultado = 'aplicada'
               group by f3.fuente
            ) s
        ), '{}'::jsonb)
      )
      into v_resumen
      from public.proyeccion_lote_filas f
     where f.lote_id = v_lote_id;

    insert into public.proyeccion_lotes (
      id, confirmacion_id, proyeccion_id, tipo, revierte_lote_id, anio, huella_cuerpo, calculado_at_proyeccion, filtro, resumen,
      efecto_gm_previsto, revision_confirmada, propuestas_gm, nota, perfil_id, usuario_nombre
    )
    select
      x.id, x.confirmacion_id, v_proy_id, v_tipo, v_revierte, x.anio, v_huella, v_proy.calculado_at,
      case when jsonb_typeof(x.filtro) = 'object' then x.filtro else '{}'::jsonb end,
      v_resumen,
      case when jsonb_typeof(x.efecto_gm_previsto) = 'array' then x.efecto_gm_previsto else '[]'::jsonb end,
      coalesce(x.revision_confirmada, false), coalesce(x.propuestas_gm, '{}'::uuid[]), x.nota, x.perfil_id, x.usuario_nombre
    from jsonb_to_record(v_lote) as x(
      id uuid, confirmacion_id uuid, anio integer, filtro jsonb, efecto_gm_previsto jsonb, revision_confirmada boolean,
      propuestas_gm uuid[], nota text, perfil_id uuid, usuario_nombre text
    );
  exception
    when unique_violation then
      select * into v_ex
        from public.proyeccion_lotes
       where id = v_lote_id;
      if not found then
        raise;
      end if;
      if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
        return public.respuesta_lote_proyeccion(v_lote_id, true);
      end if;
      raise exception 'lote_ajeno' using errcode = 'LP004';
  end;

  return public.respuesta_lote_proyeccion(v_lote_id, false);
end;
$$;

revoke execute on function public.aplicar_lote_proyeccion(jsonb) from public, anon, authenticated;
grant execute on function public.aplicar_lote_proyeccion(jsonb) to service_role;
comment on function public.aplicar_lote_proyeccion(jsonb) is
  'M7 07g 0.15.0: escribe un lote de aprobacion en bloque (aprobar, reaprobar o revertir) en una transaccion. Candado de la proyeccion (for no key update) antes de la idempotencia por lote.id (repetido, o LP004 lote_ajeno; tambien traduce la unique_violation). Comprueba estado (LP001), calculo vivo (LP002), calculado_at (LP003) y, en revertir, el lote revertido (LP005). Pasada 1: bloquea una vez los registros de todos los grupos en orden (fila_id, anio) y comprueba cada grupo contra el estado del inicio del lote (updated_at timestamptz exacto, registros_lectura, activo, el objetivo segun el tipo y, en ia, la propuesta vigente); un registro en dos filas del lote es LP007. Pasada 2: escribe segun esos veredictos, asi el orden de los grupos no cambia el resultado. Grupo ia atomico entero; metodo y revertir atomicos por fila. fila_id ajeno a la proyeccion se guarda NULL. Update con lista fija de columnas (sin activo, id, fila_id, anio; con decision_lote_id). Inserta lote_filas, calcula el resumen en SQL e inserta la cabecera al final (FK diferibles). Solo service_role. 07k (0055): escribe evento_id = p.evento_id (o NULL si no viene) en cada registro que escribe; si viene, debe ser un evento lote_aprobacion o deshacer de esta proyeccion, sin lote_id o con el del lote (LP007).';

create or replace function public.devolver_cola_larga(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
  v_evento uuid;
  v_lote_id uuid;
  v_proy_id uuid;
  v_tipo text;
  v_deshace uuid;
  v_huella text;
  v_calc timestamptz;
  v_anio integer;
  v_proy public.proyecciones%rowtype;
  v_ex public.proyeccion_lotes%rowtype;
  v_des public.proyeccion_lotes%rowtype;
  v_f jsonb;
  v_r jsonb;
  v_i integer;
  v_n integer;
  v_obj integer;
  v_cf text;
  v_a public.proyeccion_fila_anios%rowtype;
  v_x public.proyeccion_fila_anios%rowtype;
  v_ant public.proyeccion_fila_anios%rowtype;
  v_tienda uuid;
  v_set jsonb;
  v_ids uuid[];
  v_vistos uuid[] := '{}'::uuid[];
  v_claves text[] := '{}'::text[];
  v_est jsonb := '{}'::jsonb;
  v_fila_id uuid;
  v_fila_anio integer;
  v_fila_clave text;
  v_foto jsonb;
  v_anterior jsonb;
  v_por_esp uuid;
  v_leido integer;
  v_leyo boolean;
  v_fid uuid;
  v_fuente text;
  v_resumen jsonb;
  v_permitidas text[] := array[
    'bloque', 'subbloque', 'vendido', 'propuesto', 'metodo', 'referencia_alternativa', 'referencia_tres_meses', 'explicacion',
    'base_siguiente', 'base_normalizada', 'meses', 'origen_meses', 'curva_origen_usada', 'meses_propuestos',
    'curva_origen_propuesta', 'avisos', 'crecimiento_pct', 'decidido', 'origen', 'propuesta_al_decidir', 'nota', 'decidido_at',
    'decidido_por_id', 'decidido_por_nombre', 'decision_ia_fila_id', 'decision_lote_id'
  ];
  v_decision text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_por_id', 'decidido_por_nombre', 'decidido_at',
    'decision_lote_id', 'decision_ia_fila_id'
  ];
begin
  if v_lote is null or jsonb_typeof(v_lote) <> 'object' or jsonb_typeof(p -> 'filas') is distinct from 'array' then
    raise exception 'payload_invalido: faltan lote o filas' using errcode = 'DC007';
  end if;
  v_lote_id := (v_lote ->> 'id')::uuid;
  v_proy_id := (v_lote ->> 'proyeccion_id')::uuid;
  v_tipo := v_lote ->> 'tipo';
  v_deshace := nullif(v_lote ->> 'deshace_lote_id', '')::uuid;
  v_huella := v_lote ->> 'huella_cuerpo';
  v_calc := (v_lote ->> 'calculado_at_esperado')::timestamptz;
  v_anio := (v_lote ->> 'anio')::integer;
  if v_lote_id is null or v_proy_id is null or v_huella is null or v_anio is null then
    raise exception 'payload_invalido: lote sin id, proyeccion_id, huella_cuerpo o anio' using errcode = 'DC007';
  end if;
  if v_tipo is null or v_tipo not in ('devolver_cola_larga', 'revertir_cola_larga') then
    raise exception 'payload_invalido: tipo de lote desconocido' using errcode = 'DC007';
  end if;
  if (v_tipo = 'revertir_cola_larga') <> (v_deshace is not null) then
    raise exception 'payload_invalido: deshace_lote_id va con el tipo revertir_cola_larga y solo con el' using errcode = 'DC007';
  end if;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found then
    raise exception 'proyeccion_no_encontrada' using errcode = 'DC006';
  end if;

  select * into v_ex
    from public.proyeccion_lotes
   where id = v_lote_id;
  if found then
    if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
      return public.respuesta_lote_proyeccion(v_lote_id, true);
    end if;
    raise exception 'lote_ajeno' using errcode = 'DC004';
  end if;

  if v_proy.estado <> 'en_trabajo' then
    raise exception 'proyeccion_%', v_proy.estado using errcode = 'DC001';
  end if;
  if v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes' then
    raise exception 'calculo_en_curso' using errcode = 'DC002';
  end if;
  if v_proy.calculado_at is null or v_calc is distinct from v_proy.calculado_at then
    raise exception 'datos_cambiaron' using errcode = 'DC003';
  end if;
  v_evento := nullif(p ->> 'evento_id', '')::uuid;
  if v_evento is not null and not exists (
    select 1 from public.proyeccion_eventos ev
     where ev.id = v_evento
       and ev.proyeccion_id = v_proy_id
       and ev.tipo in ('lote_cola_larga', 'deshacer')
       and (ev.lote_id is null or ev.lote_id = v_lote_id)
  ) then
    raise exception 'payload_invalido: evento_id no es un evento de esta proyeccion, de este tipo y de este lote' using errcode = 'DC007';
  end if;
  if v_tipo = 'revertir_cola_larga' then
    select * into v_des
      from public.proyeccion_lotes
     where id = v_deshace;
    if not found or v_des.proyeccion_id is distinct from v_proy_id or v_des.tipo <> 'devolver_cola_larga' then
      raise exception 'no_revertible' using errcode = 'DC005';
    end if;
    if v_des.anio <> v_anio then
      raise exception 'payload_invalido: el lote que deshace no es del anio del lote devuelto' using errcode = 'DC007';
    end if;
  end if;

  begin
    select coalesce(array_agg(distinct (r ->> 'id')::uuid), '{}'::uuid[]) into v_ids
      from jsonb_array_elements(p -> 'filas') as f
      cross join lateral jsonb_array_elements(coalesce(f -> 'registros', '[]'::jsonb)) as r;

    perform 1
       from public.proyeccion_fila_anios a
       join public.proyeccion_filas pf on pf.id = a.fila_id
      where a.id = any (v_ids)
        and pf.proyeccion_id = v_proy_id
      order by a.fila_id, a.anio
        for update of a;

    v_i := 0;
    for v_f in
      select e.value
        from jsonb_array_elements(p -> 'filas') with ordinality as e(value, ord)
       order by e.ord
    loop
      v_i := v_i + 1;
      v_cf := nullif(v_f ->> 'rechazo', '');
      v_foto := null;
      v_leido := null;
      v_leyo := false;
      v_fila_clave := v_f ->> 'fila_clave';
      v_fila_anio := (v_f ->> 'anio')::integer;
      if v_fila_clave is null or v_fila_anio is null then
        raise exception 'payload_invalido: fila sin fila_clave o anio' using errcode = 'DC007';
      end if;
      if v_fila_anio <> v_anio then
        raise exception 'payload_invalido: una fila no es del anio del lote' using errcode = 'DC007';
      end if;
      if (v_fila_clave || '#' || v_fila_anio::text) = any (v_claves) then
        raise exception 'payload_invalido: una fila aparece dos veces en el lote' using errcode = 'DC007';
      end if;
      v_claves := v_claves || (v_fila_clave || '#' || v_fila_anio::text);
      v_fid := nullif(v_f ->> 'fila_id', '')::uuid;
      if v_fid is not null and exists (
        select 1 from public.proyeccion_filas pf
         where pf.id = v_fid and pf.proyeccion_id = v_proy_id and pf.clave is distinct from v_fila_clave
      ) then
        raise exception 'payload_invalido: fila_clave no es la clave de fila_id' using errcode = 'DC007';
      end if;

      if v_cf is null then
        v_fila_id := (v_f ->> 'fila_id')::uuid;
        if v_fila_id is null then
          raise exception 'payload_invalido: fila sin fila_id' using errcode = 'DC007';
        end if;
        if v_tipo = 'devolver_cola_larga' and nullif(v_f ->> 'decidido_esperado', '') is null then
          raise exception 'payload_invalido: devolver exige decidido_esperado' using errcode = 'DC007';
        end if;
        v_anterior := null;
        if v_tipo = 'revertir_cola_larga' then
          select lf.anterior into v_anterior
            from public.proyeccion_lote_filas lf
           where lf.lote_id = v_deshace
             and lf.fila_clave = v_fila_clave
             and lf.anio = v_fila_anio
             and lf.resultado = 'aplicada';
          if v_anterior is null then
            raise exception 'fila_no_devuelta' using errcode = 'DC009';
          end if;
          v_ant := jsonb_populate_record(null::public.proyeccion_fila_anios, v_anterior);
          v_por_esp := null;
          if v_ant.decidido_por_id is not null then
            select pe.id into v_por_esp
              from public.perfiles pe
             where pe.id = v_ant.decidido_por_id
               for key share;
          end if;
        end if;
        v_obj := 0;
        for v_r in
          select e.value
            from jsonb_array_elements(coalesce(v_f -> 'registros', '[]'::jsonb)) with ordinality as e(value, ord)
           order by e.ord
        loop
          if (v_r ->> 'id') is null then
            raise exception 'payload_invalido: registro sin id' using errcode = 'DC007';
          end if;
          if (v_r ->> 'id')::uuid = any (v_vistos) then
            raise exception 'payload_invalido: un registro aparece en mas de una fila del lote' using errcode = 'DC007';
          end if;
          v_vistos := v_vistos || (v_r ->> 'id')::uuid;
          v_set := coalesce(v_r -> 'set', '{}'::jsonb);
          if jsonb_typeof(v_set) <> 'object' then
            raise exception 'payload_invalido: set no es un objeto' using errcode = 'DC007';
          end if;
          if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_permitidas)) then
            raise exception 'payload_invalido: columna fuera de la lista fija de set' using errcode = 'DC007';
          end if;
          if coalesce((v_r ->> 'objetivo')::boolean, false) then
            v_obj := v_obj + 1;
            if exists (select 1 from unnest(v_decision) as k where not (v_set ? k)) then
              raise exception 'payload_invalido: el set del objetivo lleva las nueve columnas de decision' using errcode = 'DC007';
            end if;
            if v_tipo = 'devolver_cola_larga' then
              if exists (select 1 from unnest(v_decision) as k where (v_set -> k) <> 'null'::jsonb) then
                raise exception 'payload_invalido: devolver deja las columnas de decision en null' using errcode = 'DC007';
              end if;
            else
              v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
              if v_x.decidido is distinct from v_ant.decidido
                 or v_x.origen is distinct from v_ant.origen
                 or v_x.nota is distinct from v_ant.nota
                 or v_x.propuesta_al_decidir is distinct from v_ant.propuesta_al_decidir
                 or v_x.decidido_por_id is distinct from v_por_esp
                 or v_x.decidido_por_nombre is distinct from v_ant.decidido_por_nombre
                 or v_x.decidido_at is distinct from v_ant.decidido_at
                 or v_x.decision_lote_id is distinct from v_ant.decision_lote_id
                 or v_x.decision_ia_fila_id is distinct from v_ant.decision_ia_fila_id then
                raise exception 'payload_invalido: deshacer restaura exactamente la decision de anterior' using errcode = 'DC007';
              end if;
            end if;
          else
            if exists (select 1 from unnest(v_decision || 'crecimiento_pct'::text) as k where v_set ? k) then
              raise exception 'payload_invalido: un registro no objetivo no lleva columnas de decision' using errcode = 'DC007';
            end if;
          end if;

          select a.* into v_a
            from public.proyeccion_fila_anios a
            join public.proyeccion_filas pf on pf.id = a.fila_id
           where a.id = (v_r ->> 'id')::uuid
             and pf.proyeccion_id = v_proy_id;
          if not found then
            if v_cf is null then
              v_cf := 'cambio_concurrente';
            end if;
            continue;
          end if;
          if v_a.fila_id is distinct from v_fila_id then
            raise exception 'payload_invalido: un registro no es de la fila indicada' using errcode = 'DC007';
          end if;
          if coalesce((v_r ->> 'objetivo')::boolean, false) then
            if v_a.anio is distinct from v_fila_anio then
              raise exception 'payload_invalido: el registro objetivo no es del anio de la fila' using errcode = 'DC007';
            end if;
            select pf.tienda_id into v_tienda from public.proyeccion_filas pf where pf.id = v_a.fila_id;
            if v_tienda is not null then
              raise exception 'payload_invalido: el registro objetivo no es de una fila base' using errcode = 'DC007';
            end if;
            v_leyo := true;
            v_leido := v_a.decidido;
            v_foto := jsonb_build_object(
              'decidido', v_a.decidido,
              'origen', v_a.origen,
              'nota', v_a.nota,
              'propuesta_al_decidir', v_a.propuesta_al_decidir,
              'decidido_por_id', v_a.decidido_por_id,
              'decidido_por_nombre', v_a.decidido_por_nombre,
              'decidido_at', v_a.decidido_at,
              'decision_lote_id', v_a.decision_lote_id,
              'decision_ia_fila_id', v_a.decision_ia_fila_id
            );
          end if;
          if v_cf is null and v_a.updated_at is distinct from (v_r ->> 'updated_at_esperado')::timestamptz then
            v_cf := 'cambio_concurrente';
          end if;
          if v_cf is null and not v_a.activo then
            v_cf := 'fila_inactiva';
          end if;
          if v_cf is null and coalesce((v_r ->> 'objetivo')::boolean, false) then
            if v_tipo = 'devolver_cola_larga' then
              if v_a.decidido is null
                 or v_a.decidido is distinct from nullif(v_f ->> 'decidido_esperado', '')::integer
                 or v_a.origen is distinct from 'propuesta'
                 or v_a.decidido is distinct from v_a.propuesta_al_decidir
                 or v_a.decision_ia_fila_id is not null then
                v_cf := 'cambiada_despues';
              end if;
            else
              if exists (
                select 1
                  from public.proyeccion_lote_filas lf
                  join public.proyeccion_lotes l on l.id = lf.lote_id
                 where l.deshace_lote_id = v_deshace
                   and l.tipo = 'revertir_cola_larga'
                   and lf.fila_clave = v_fila_clave
                   and lf.anio = v_fila_anio
                   and lf.resultado = 'aplicada'
              ) then
                v_cf := 'ya_revertida';
              elsif v_a.decidido is not null then
                v_cf := 'cambiada_despues';
              end if;
            end if;
          end if;
        end loop;
        if v_obj <> 1 then
          raise exception 'payload_invalido: cada fila lleva exactamente un registro objetivo' using errcode = 'DC007';
        end if;
      end if;

      v_est := v_est || jsonb_build_object(
        v_i::text,
        jsonb_build_object('cod', v_cf, 'foto', v_foto, 'leido', v_leido, 'leyo', v_leyo)
      );
    end loop;

    v_fuente := case when v_tipo = 'devolver_cola_larga' then 'devolver' else 'revertir' end;
    v_i := 0;
    for v_f in
      select e.value
        from jsonb_array_elements(p -> 'filas') with ordinality as e(value, ord)
       order by e.ord
    loop
      v_i := v_i + 1;
      v_cf := v_est -> (v_i::text) ->> 'cod';
      v_x := null;

      if v_cf is null then
        for v_r in
          select e.value
            from jsonb_array_elements(coalesce(v_f -> 'registros', '[]'::jsonb)) with ordinality as e(value, ord)
           order by e.ord
        loop
          v_set := coalesce(v_r -> 'set', '{}'::jsonb);
          v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
          update public.proyeccion_fila_anios a
             set bloque = case when v_set ? 'bloque' then v_x.bloque else a.bloque end,
                 subbloque = case when v_set ? 'subbloque' then v_x.subbloque else a.subbloque end,
                 vendido = case when v_set ? 'vendido' then v_x.vendido else a.vendido end,
                 propuesto = case when v_set ? 'propuesto' then v_x.propuesto else a.propuesto end,
                 metodo = case when v_set ? 'metodo' then v_x.metodo else a.metodo end,
                 referencia_alternativa = case when v_set ? 'referencia_alternativa' then v_x.referencia_alternativa else a.referencia_alternativa end,
                 referencia_tres_meses = case when v_set ? 'referencia_tres_meses' then v_x.referencia_tres_meses else a.referencia_tres_meses end,
                 explicacion = case when v_set ? 'explicacion' then v_x.explicacion else a.explicacion end,
                 base_siguiente = case when v_set ? 'base_siguiente' then v_x.base_siguiente else a.base_siguiente end,
                 base_normalizada = case when v_set ? 'base_normalizada' then v_x.base_normalizada else a.base_normalizada end,
                 meses = case when v_set ? 'meses' then v_x.meses else a.meses end,
                 origen_meses = case when v_set ? 'origen_meses' then v_x.origen_meses else a.origen_meses end,
                 curva_origen_usada = case when v_set ? 'curva_origen_usada' then v_x.curva_origen_usada else a.curva_origen_usada end,
                 meses_propuestos = case when v_set ? 'meses_propuestos' then v_x.meses_propuestos else a.meses_propuestos end,
                 curva_origen_propuesta = case when v_set ? 'curva_origen_propuesta' then v_x.curva_origen_propuesta else a.curva_origen_propuesta end,
                 avisos = case when v_set ? 'avisos' then v_x.avisos else a.avisos end,
                 crecimiento_pct = case when v_set ? 'crecimiento_pct' then v_x.crecimiento_pct else a.crecimiento_pct end,
                 decidido = case when v_set ? 'decidido' then v_x.decidido else a.decidido end,
                 origen = case when v_set ? 'origen' then v_x.origen else a.origen end,
                 propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_x.propuesta_al_decidir else a.propuesta_al_decidir end,
                 nota = case when v_set ? 'nota' then v_x.nota else a.nota end,
                 decidido_at = case when v_set ? 'decidido_at' then v_x.decidido_at else a.decidido_at end,
                 decidido_por_id = case when v_set ? 'decidido_por_id' then v_x.decidido_por_id else a.decidido_por_id end,
                 decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_x.decidido_por_nombre else a.decidido_por_nombre end,
                 decision_ia_fila_id = case when v_set ? 'decision_ia_fila_id' then v_x.decision_ia_fila_id else a.decision_ia_fila_id end,
                 decision_lote_id = case when v_set ? 'decision_lote_id' then v_x.decision_lote_id else a.decision_lote_id end,
                 evento_id = v_evento
           where a.id = (v_r ->> 'id')::uuid
             and a.activo = true;
          get diagnostics v_n = row_count;
          if v_n <> 1 then
            raise exception 'registro_no_escrito' using errcode = 'DC008';
          end if;
          if coalesce((v_r ->> 'objetivo')::boolean, false) then
            v_leido := nullif(v_set ->> 'decidido', '')::integer;
          end if;
        end loop;
      end if;

      v_fid := nullif(v_f ->> 'fila_id', '')::uuid;
      if v_fid is not null and not exists (
        select 1 from public.proyeccion_filas where id = v_fid and proyeccion_id = v_proy_id
      ) then
        v_fid := null;
      end if;
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, valor_actual,
        decidido_anterior, anterior
      )
      values (
        v_lote_id, v_fid, v_f ->> 'fila_clave', coalesce(v_f ->> 'gm_clave', ''), (v_f ->> 'anio')::integer, v_fuente,
        coalesce(v_cf, 'aplicada'),
        case when v_cf is null then v_leido else null end,
        coalesce(nullif(v_f ->> 'valor_esperado', ''), nullif(v_f ->> 'decidido_esperado', ''))::integer,
        case
          when v_cf is null then null
          when (v_est -> (v_i::text) ->> 'leyo')::boolean then (v_est -> (v_i::text) ->> 'leido')::integer
          else nullif(v_f ->> 'valor_actual', '')::integer
        end,
        case
          when (v_est -> (v_i::text) ->> 'leyo')::boolean then (v_est -> (v_i::text) ->> 'leido')::integer
          else nullif(v_f ->> 'decidido_anterior', '')::integer
        end,
        case when v_cf is null then v_est -> (v_i::text) -> 'foto' else null end
      );
    end loop;

    select jsonb_build_object(
        'pedidas', count(*),
        'aplicadas', count(*) filter (where f.resultado = 'aplicada'),
        'rechazadas', coalesce((
          select jsonb_object_agg(r.resultado, r.n)
            from (
              select f2.resultado, count(*) as n
                from public.proyeccion_lote_filas f2
               where f2.lote_id = v_lote_id
                 and f2.resultado <> 'aplicada'
               group by f2.resultado
            ) r
        ), '{}'::jsonb),
        'por_fuente', '{"ia": {"filas": 0, "unidades": 0}, "metodo": {"filas": 0, "unidades": 0}}'::jsonb || coalesce((
          select jsonb_object_agg(s.fuente, jsonb_build_object('filas', s.n, 'unidades', s.u))
            from (
              select f3.fuente, count(*) as n, coalesce(sum(f3.valor), 0) as u
                from public.proyeccion_lote_filas f3
               where f3.lote_id = v_lote_id
                 and f3.resultado = 'aplicada'
               group by f3.fuente
            ) s
        ), '{}'::jsonb)
      )
      into v_resumen
      from public.proyeccion_lote_filas f
     where f.lote_id = v_lote_id;

    insert into public.proyeccion_lotes (
      id, confirmacion_id, proyeccion_id, tipo, revierte_lote_id, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion,
      filtro, resumen, efecto_gm_previsto, revision_confirmada, propuestas_gm, nota, perfil_id, usuario_nombre
    )
    select
      x.id, x.confirmacion_id, v_proy_id, v_tipo, null, v_deshace, v_anio, v_huella, v_proy.calculado_at,
      case when jsonb_typeof(x.filtro) = 'object' then x.filtro else '{}'::jsonb end,
      v_resumen,
      case when jsonb_typeof(x.efecto_gm_previsto) = 'array' then x.efecto_gm_previsto else '[]'::jsonb end,
      coalesce(x.revision_confirmada, false), coalesce(x.propuestas_gm, '{}'::uuid[]), x.nota, x.perfil_id, x.usuario_nombre
    from jsonb_to_record(v_lote) as x(
      id uuid, confirmacion_id uuid, filtro jsonb, efecto_gm_previsto jsonb, revision_confirmada boolean,
      propuestas_gm uuid[], nota text, perfil_id uuid, usuario_nombre text
    );
  exception
    when unique_violation then
      select * into v_ex
        from public.proyeccion_lotes
       where id = v_lote_id;
      if not found then
        raise;
      end if;
      if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
        return public.respuesta_lote_proyeccion(v_lote_id, true);
      end if;
      raise exception 'lote_ajeno' using errcode = 'DC004';
  end;

  return public.respuesta_lote_proyeccion(v_lote_id, false);
end;
$$;

revoke execute on function public.devolver_cola_larga(jsonb) from public, anon, authenticated;
grant execute on function public.devolver_cola_larga(jsonb) to service_role;
comment on function public.devolver_cola_larga(jsonb) is
  'M7 07h 0.20.0 (8.1 b), con S1 y S2 de 07g 0.21.0 (13.1): escribe un lote devolver_cola_larga (limpia la decision de registros de filas base aceptados tal cual: origen propuesta, decidido = propuesta_al_decidir = decidido_esperado, sin IA; con o sin lote; nunca manual) o revertir_cola_larga (deshace_lote_id: restaura exactamente la foto anterior en los que siguen sin decidir; si el perfil del autor ya no existe, decidido_por_id null conservando el nombre). fila_clave debe ser la clave de fila_id (DC007). Candado for no key update de la proyeccion antes de la idempotencia por lote.id (repetido o DC004). Estado DC001, calculo vivo DC002, calculado_at DC003, lote deshecho DC005. Pasada 1 for update en orden (fila_id, anio) y veredictos; pasada 2 update con la lista fija de 07g. Lineas con anterior y cabecera al final; resumen con la forma de 07g. Solo service_role. 07k (0055): escribe evento_id = p.evento_id (o NULL si no viene) en cada registro que escribe; si viene, debe ser un evento lote_cola_larga o deshacer de esta proyeccion, sin lote_id o con el del lote (DC007).';

create or replace function public.aplicar_decision_mesa(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
  v_evento uuid;
  v_lams jsonb := coalesce(p -> 'laminas', '[]'::jsonb);
  v_regs jsonb := coalesce(p -> 'registros', '[]'::jsonb);
  v_tis jsonb := coalesce(p -> 'tiendas', '[]'::jsonb);
  v_lote_id uuid;
  v_proy_id uuid;
  v_tipo text;
  v_deshace uuid;
  v_huella text;
  v_calc timestamptz;
  v_anio integer;
  v_perfil uuid;
  v_es_admin boolean;
  v_proy public.proyecciones%rowtype;
  v_ex public.proyeccion_lotes%rowtype;
  v_des public.proyeccion_lotes%rowtype;
  v_d public.decisiones_lamina%rowtype;
  v_a public.proyeccion_fila_anios%rowtype;
  v_x public.proyeccion_fila_anios%rowtype;
  v_w public.proyeccion_fila_anios%rowtype;
  v_ti public.proyeccion_tiendas%rowtype;
  v_tx public.proyeccion_tiendas%rowtype;
  v_tw public.proyeccion_tiendas%rowtype;
  v_l jsonb;
  v_g jsonb;
  v_q jsonb;
  v_r jsonb;
  v_t jsonb;
  v_e jsonb;
  v_set jsonb;
  v_lid text;
  v_res text;
  v_rech text;
  v_dec uuid;
  v_dlam uuid;
  v_clave text;
  v_fila_activa boolean;
  v_ranio integer;
  v_obj boolean;
  v_n integer;
  v_suma bigint;
  v_lam_ids text[] := '{}'::text[];
  v_escritas text[] := '{}'::text[];
  v_ajeno_ok text[] := '{}'::text[];
  v_lam_dec jsonb := '{}'::jsonb;
  v_reg_ids uuid[] := '{}'::uuid[];
  v_lect uuid[] := '{}'::uuid[];
  v_ti_ids uuid[] := '{}'::uuid[];
  v_claves text[] := '{}'::text[];
  v_propias integer := 0;
  v_ajenas integer := 0;
  v_copiadas integer := 0;
  v_fuente text;
  v_resumen jsonb;
  v_permitidas text[] := array[
    'bloque', 'subbloque', 'vendido', 'propuesto', 'metodo', 'referencia_alternativa', 'referencia_tres_meses', 'explicacion',
    'base_siguiente', 'base_normalizada', 'meses', 'origen_meses', 'curva_origen_usada', 'meses_propuestos',
    'curva_origen_propuesta', 'avisos', 'crecimiento_pct', 'decidido', 'origen', 'propuesta_al_decidir', 'nota', 'decidido_at',
    'decidido_por_id', 'decidido_por_nombre', 'decision_ia_fila_id', 'decision_lote_id'
  ];
  v_decision text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_por_id', 'decidido_por_nombre', 'decidido_at',
    'decision_lote_id', 'decision_ia_fila_id'
  ];
  v_cols_tienda text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_at', 'decidido_por_id', 'decidido_por_nombre'
  ];
begin
  if v_lote is null or jsonb_typeof(v_lote) <> 'object' or jsonb_typeof(v_lams) <> 'array'
     or jsonb_typeof(v_regs) <> 'array' or jsonb_typeof(v_tis) <> 'array' then
    raise exception 'payload_invalido: lote, laminas, registros o tiendas con forma incorrecta' using errcode = 'MD011';
  end if;
  v_lote_id := (v_lote ->> 'id')::uuid;
  v_proy_id := (v_lote ->> 'proyeccion_id')::uuid;
  v_tipo := v_lote ->> 'tipo';
  v_deshace := nullif(v_lote ->> 'deshace_lote_id', '')::uuid;
  v_huella := v_lote ->> 'huella_cuerpo';
  v_calc := (v_lote ->> 'calculado_at_esperado')::timestamptz;
  v_anio := (v_lote ->> 'anio')::integer;
  v_perfil := nullif(v_lote ->> 'perfil_id', '')::uuid;
  if v_lote_id is null or v_proy_id is null or v_huella is null or v_anio is null or v_perfil is null then
    raise exception 'payload_invalido: lote sin id, proyeccion_id, huella_cuerpo, anio o perfil_id' using errcode = 'MD011';
  end if;
  if v_tipo is null or v_tipo not in ('mesa', 'revertir_mesa') then
    raise exception 'payload_invalido: tipo de lote desconocido' using errcode = 'MD011';
  end if;
  if (v_tipo = 'revertir_mesa') <> (v_deshace is not null) then
    raise exception 'payload_invalido: deshace_lote_id va con el tipo revertir_mesa y solo con el' using errcode = 'MD011';
  end if;
  if v_tipo = 'mesa' and jsonb_array_length(v_lams) = 0 then
    raise exception 'payload_invalido: un lote mesa trae al menos una lamina' using errcode = 'MD011';
  end if;
  if v_tipo = 'revertir_mesa' and jsonb_array_length(v_lams) > 0 then
    raise exception 'payload_invalido: revertir_mesa no trae laminas, las copia del lote deshecho' using errcode = 'MD011';
  end if;

  select (pf.rol = 'admin') into v_es_admin
    from public.perfiles pf
   where pf.id = v_perfil
     and pf.activo
     and pf.rol in ('admin', 'planner', 'gerente_compras');
  if not found then
    raise exception 'payload_invalido: perfil_no_valido' using errcode = 'MD011';
  end if;

  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if jsonb_typeof(v_l) <> 'object' then
      raise exception 'payload_invalido: lamina que no es un objeto' using errcode = 'MD011';
    end if;
    v_lid := nullif(v_l ->> 'lamina_id', '');
    v_res := nullif(v_l ->> 'resultado', '');
    v_dec := nullif(v_l ->> 'decision_lamina_id', '')::uuid;
    if v_lid is null or v_res is null or char_length(v_res) > 60 or v_res = 'deshecha' then
      raise exception 'payload_invalido: lamina sin lamina_id o con resultado invalido' using errcode = 'MD011';
    end if;
    if v_lid = any (v_lam_ids) then
      raise exception 'payload_invalido: una lamina aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_lam_ids := v_lam_ids || v_lid;
    if v_res in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') and v_dec is null then
      raise exception 'payload_invalido: % exige decision_lamina_id', v_res using errcode = 'MD011';
    end if;
    if v_dec is not null and not exists (
      select 1 from public.decisiones_lamina d where d.id = v_dec and d.lamina_id = v_lid and d.anio = v_anio
    ) then
      raise exception 'payload_invalido: la decision no es de la lamina o del anio del lote' using errcode = 'MD011';
    end if;
    if (v_l ? 'gml' and jsonb_typeof(v_l -> 'gml') <> 'array') or (v_l ? 'lectura' and jsonb_typeof(v_l -> 'lectura') <> 'array') then
      raise exception 'payload_invalido: gml y lectura son arreglos' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as g
       where nullif(g ->> 'gml_id', '') is null or nullif(g ->> 'filas', '') is null or (g ->> 'filas')::integer < 0
    ) then
      raise exception 'payload_invalido: gml sin gml_id o sin filas' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
       where nullif(q ->> 'id', '') is null or nullif(q ->> 'updated_at_esperado', '') is null
    ) then
      raise exception 'payload_invalido: lectura sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    v_lect := v_lect || coalesce((
      select array_agg((q ->> 'id')::uuid) from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
    ), '{}'::uuid[]);
    v_lam_dec := v_lam_dec || jsonb_build_object(v_lid, v_dec);
    if v_res in ('escrita', 'escrita_parcial') then
      v_escritas := v_escritas || v_lid;
      if coalesce((v_l ->> 'sobrescribir_ajeno')::boolean, false) then
        v_ajeno_ok := v_ajeno_ok || v_lid;
      end if;
    end if;
  end loop;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    if jsonb_typeof(v_r) <> 'object' or nullif(v_r ->> 'id', '') is null or nullif(v_r ->> 'fila_clave', '') is null
       or nullif(v_r ->> 'anio', '') is null then
      raise exception 'payload_invalido: registro sin id, fila_clave o anio' using errcode = 'MD011';
    end if;
    v_rech := nullif(v_r ->> 'rechazo', '');
    if v_rech is null then
      if (v_r ->> 'id')::uuid = any (v_reg_ids) then
        raise exception 'payload_invalido: un registro aparece dos veces en el lote' using errcode = 'MD011';
      end if;
      v_reg_ids := v_reg_ids || (v_r ->> 'id')::uuid;
    end if;
    v_ranio := (v_r ->> 'anio')::integer;
    if v_ranio not in (v_anio, v_anio + 1) then
      raise exception 'payload_invalido: un registro no es de Y ni de Y+1' using errcode = 'MD011';
    end if;
    if left(v_r ->> 'fila_clave', 7) in ('lamina:', 'tienda:') then
      raise exception 'payload_invalido: fila_clave reservada' using errcode = 'MD011';
    end if;
    if ((v_r ->> 'fila_clave') || '#' || v_ranio::text) = any (v_claves) then
      raise exception 'payload_invalido: una fila y anio aparecen dos veces en el lote' using errcode = 'MD011';
    end if;
    v_claves := v_claves || ((v_r ->> 'fila_clave') || '#' || v_ranio::text);
    if v_rech is not null then
      if v_tipo = 'mesa' then
        raise exception 'payload_invalido: un lote mesa es todo o nada, sus registros no traen rechazo' using errcode = 'MD011';
      end if;
      if char_length(v_rech) > 60 or v_rech = 'aplicada' then
        raise exception 'payload_invalido: rechazo invalido' using errcode = 'MD011';
      end if;
      if not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el registro rechazado no lo escribio el lote deshecho' using errcode = 'MD011';
      end if;
      continue;
    end if;
    if nullif(v_r ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: registro sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and not (coalesce(v_r ->> 'lamina_id', '') = any (v_escritas)) then
      raise exception 'payload_invalido: el registro no es de una lamina escrita del lote' using errcode = 'MD011';
    end if;
    if v_tipo = 'revertir_mesa' and not exists (
      select 1 from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'fila_anio'
         and lf.fila_clave = v_r ->> 'fila_clave'
         and lf.anio = v_ranio
         and lf.resultado = 'aplicada'
    ) then
      raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
    end if;
    v_set := coalesce(v_r -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' then
      raise exception 'payload_invalido: set no es un objeto' using errcode = 'MD011';
    end if;
    if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_permitidas)) then
      raise exception 'payload_invalido: columna fuera de la lista fija de set' using errcode = 'MD011';
    end if;
    if coalesce((v_r ->> 'objetivo')::boolean, false) then
      if exists (select 1 from unnest(v_decision) as k where not (v_set ? k)) then
        raise exception 'payload_invalido: el set del objetivo lleva las nueve columnas de decision' using errcode = 'MD011';
      end if;
      v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      if v_tipo = 'mesa' then
        if v_x.decidido is null or v_x.origen is distinct from 'manual' or v_x.decision_lote_id is distinct from v_lote_id
           or v_x.decision_ia_fila_id is not null then
          raise exception 'payload_invalido: el objetivo de la mesa es manual, decidido y con decision_lote_id = el lote' using errcode = 'MD011';
        end if;
      else
        v_e := null;
        select lf.anterior into v_e
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada';
        if v_e is null then
          raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
        end if;
        v_w := jsonb_populate_record(null::public.proyeccion_fila_anios, v_e);
        if v_x.decidido is distinct from v_w.decidido
           or v_x.origen is distinct from v_w.origen
           or v_x.nota is distinct from v_w.nota
           or v_x.propuesta_al_decidir is distinct from v_w.propuesta_al_decidir
           or v_x.decidido_por_id is distinct from v_w.decidido_por_id
           or v_x.decidido_por_nombre is distinct from v_w.decidido_por_nombre
           or v_x.decidido_at is distinct from v_w.decidido_at
           or v_x.decision_lote_id is distinct from v_w.decision_lote_id
           or v_x.decision_ia_fila_id is distinct from v_w.decision_ia_fila_id then
          raise exception 'payload_invalido: deshacer restaura exactamente la decision de anterior' using errcode = 'MD011';
        end if;
      end if;
    else
      if exists (select 1 from unnest(v_decision || 'crecimiento_pct'::text) as k where v_set ? k) then
        raise exception 'payload_invalido: un registro no objetivo no lleva columnas de decision' using errcode = 'MD011';
      end if;
    end if;
  end loop;

  for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
    if jsonb_typeof(v_t) <> 'object' or nullif(v_t ->> 'id', '') is null or nullif(v_t ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: total de tienda sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if (v_t ->> 'id')::uuid = any (v_ti_ids) then
      raise exception 'payload_invalido: un total de tienda aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_ti_ids := v_ti_ids || (v_t ->> 'id')::uuid;
    v_set := coalesce(v_t -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' or not (v_set ? 'decidido')
       or exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_cols_tienda)) then
      raise exception 'payload_invalido: set del total de tienda fuera de su lista fija' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and (nullif(v_set ->> 'decidido', '') is null or v_set ->> 'origen' is distinct from 'manual') then
      raise exception 'payload_invalido: la mesa fija el total de tienda a mano con cifra' using errcode = 'MD011';
    end if;
    if v_t ? 'delta_por_gml' and jsonb_typeof(v_t -> 'delta_por_gml') not in ('object', 'null') then
      raise exception 'payload_invalido: delta_por_gml no es un objeto' using errcode = 'MD011';
    end if;
  end loop;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;

  select * into v_ex
    from public.proyeccion_lotes
   where id = v_lote_id;
  if found then
    if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
      return public.respuesta_decision_mesa(v_lote_id, true);
    end if;
    raise exception 'lote_ajeno' using errcode = 'MD004';
  end if;

  if not v_proy.activo then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;
  if v_proy.estado <> 'en_trabajo' then
    raise exception 'proyeccion_%', v_proy.estado using errcode = 'MD001';
  end if;
  if v_proy.anio_en_curso <> v_anio then
    raise exception 'payload_invalido: el anio del lote no es el de la proyeccion' using errcode = 'MD011';
  end if;
  if v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes' then
    raise exception 'calculo_en_curso' using errcode = 'MD002';
  end if;
  if v_proy.calculado_at is null or v_calc is distinct from v_proy.calculado_at then
    raise exception 'datos_cambiaron' using errcode = 'MD003';
  end if;
  v_evento := nullif(p ->> 'evento_id', '')::uuid;
  if v_evento is not null and not exists (
    select 1 from public.proyeccion_eventos ev
     where ev.id = v_evento
       and ev.proyeccion_id = v_proy_id
       and ev.tipo in ('lote_mesa', 'deshacer')
       and (ev.lote_id is null or ev.lote_id = v_lote_id)
  ) then
    raise exception 'payload_invalido: evento_id no es un evento de esta proyeccion, de este tipo y de este lote' using errcode = 'MD011';
  end if;
  if v_tipo = 'revertir_mesa' then
    select * into v_des
      from public.proyeccion_lotes
     where id = v_deshace;
    if not found or v_des.proyeccion_id is distinct from v_proy_id or v_des.tipo <> 'mesa' or v_des.anio <> v_anio then
      raise exception 'no_revertible' using errcode = 'MD005';
    end if;
    if exists (select 1 from public.proyeccion_lotes l where l.deshace_lote_id = v_deshace) then
      raise exception 'ya_deshecho' using errcode = 'MD005';
    end if;
    if exists (
      select 1 from public.proyeccion_lotes l
       where l.proyeccion_id = v_proy_id
         and l.tipo = 'mesa'
         and l.confirmacion_id = v_des.confirmacion_id
         and (l.created_at, l.id) > (v_des.created_at, v_des.id)
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: tanda_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
    if exists (
      select 1
        from public.proyeccion_lote_filas lf0
        join public.decisiones_lamina d0 on d0.id = lf0.decision_lamina_id
        join public.proyeccion_lotes l on l.proyeccion_id = v_proy_id
                                      and l.tipo = 'mesa'
                                      and l.confirmacion_id <> v_des.confirmacion_id
                                      and (l.created_at, l.id) > (v_des.created_at, v_des.id)
        join public.proyeccion_lote_filas lf1 on lf1.lote_id = l.id
                                            and lf1.objetivo = 'lamina'
                                            and lf1.resultado in ('escrita', 'escrita_parcial', 'adoptada')
        join public.decisiones_lamina d1 on d1.id = lf1.decision_lamina_id
       where lf0.lote_id = v_deshace
         and lf0.objetivo = 'lamina'
         and lf0.resultado in ('escrita', 'escrita_parcial', 'adoptada')
         and d1.lamina_id = d0.lamina_id
         and d1.anio = d0.anio
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: escritura_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
  end if;

  for v_lid in select x from unnest(v_lam_ids) as x order by x collate "C" loop
    perform pg_advisory_xact_lock(hashtext('mesa_decision:' || v_lid), v_anio);
  end loop;
  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if v_l ->> 'resultado' in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') then
      select * into v_d from public.decisiones_lamina where id = (v_l ->> 'decision_lamina_id')::uuid;
      if v_d.tipo <> 'aprobacion'
         or exists (
           select 1 from public.decisiones_lamina d2
            where d2.lamina_id = v_d.lamina_id
              and d2.anio = v_d.anio
              and d2.version > v_d.version
              and d2.tipo in ('aprobacion', 'retiro')
         )
         or not exists (select 1 from public.laminas lm where lm.id = v_d.lamina_id and lm.activo)
         or exists (
           select 1 from unnest(v_d.gml_ids) as g(gml_id)
            where not exists (
              select 1 from public.lamina_gml lg
               where lg.lamina_id = v_d.lamina_id and lg.gml_id = g.gml_id and lg.activo
            )
         )
         or exists (
           select 1 from public.lamina_gml lg
            where lg.lamina_id = v_d.lamina_id and lg.activo and not (lg.gml_id = any (v_d.gml_ids))
         ) then
        raise exception 'decision_no_vigente: %', v_d.lamina_id using errcode = 'MD008';
      end if;
      if v_l ->> 'resultado' = 'adoptada' and exists (
        select 1
          from public.proyeccion_lote_filas lf
          join public.proyeccion_lotes l on l.id = lf.lote_id
         where l.proyeccion_id = v_proy_id
           and l.tipo = 'mesa'
           and lf.objetivo = 'lamina'
           and lf.decision_lamina_id = v_d.id
           and lf.resultado in ('escrita', 'adoptada')
           and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
      ) then
        raise exception 'cambio_concurrente: ya_adoptada %', v_d.lamina_id using errcode = 'MD007';
      end if;
    end if;
  end loop;

  begin
    perform 1
       from public.proyeccion_fila_anios a
       join public.proyeccion_filas pf on pf.id = a.fila_id
      where a.id = any (v_reg_ids || v_lect)
        and pf.proyeccion_id = v_proy_id
      order by a.fila_id, a.anio
        for update of a;
    perform 1
       from public.proyeccion_tiendas t
      where t.id = any (v_ti_ids)
        and t.proyeccion_id = v_proy_id
      order by t.tienda_id, t.anio
        for update;

    for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
      for v_g in select e.value from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as e loop
        select count(*) into v_n
          from public.proyeccion_filas pf
         where pf.proyeccion_id = v_proy_id
           and pf.gml_id = (v_g ->> 'gml_id')::uuid
           and pf.activo;
        if v_n <> (v_g ->> 'filas')::integer then
          raise exception 'filas_cambiaron: %', v_g ->> 'gml_id' using errcode = 'MD006';
        end if;
      end loop;
      for v_q in select e.value from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as e loop
        select a.* into v_a
          from public.proyeccion_fila_anios a
          join public.proyeccion_filas pf on pf.id = a.fila_id
         where a.id = (v_q ->> 'id')::uuid
           and pf.proyeccion_id = v_proy_id;
        if not found or v_a.updated_at is distinct from (v_q ->> 'updated_at_esperado')::timestamptz then
          raise exception 'cambio_concurrente: %', v_q ->> 'id' using errcode = 'MD007';
        end if;
      end loop;
    end loop;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      if nullif(v_r ->> 'rechazo', '') is not null then
        continue;
      end if;
      select a.* into v_a
        from public.proyeccion_fila_anios a
        join public.proyeccion_filas pf on pf.id = a.fila_id
       where a.id = (v_r ->> 'id')::uuid
         and pf.proyeccion_id = v_proy_id;
      if not found then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      select pf.clave, pf.activo into v_clave, v_fila_activa
        from public.proyeccion_filas pf
       where pf.id = v_a.fila_id;
      if v_clave is distinct from v_r ->> 'fila_clave' or v_a.anio <> (v_r ->> 'anio')::integer then
        raise exception 'payload_invalido: fila_clave o anio no son los del registro' using errcode = 'MD011';
      end if;
      if v_tipo = 'mesa' and not exists (
        select 1
          from public.proyeccion_filas pf
          join public.lamina_gml lg on lg.gml_id = pf.gml_id and lg.activo
         where pf.id = v_a.fila_id
           and lg.lamina_id = v_r ->> 'lamina_id'
      ) then
        raise exception 'payload_invalido: el registro no es de un GML de la lamina' using errcode = 'MD011';
      end if;
      if v_a.updated_at is distinct from (v_r ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      if not v_a.activo or not v_fila_activa then
        raise exception 'filas_cambiaron: %', v_r ->> 'id' using errcode = 'MD006';
      end if;
      if coalesce((v_r ->> 'objetivo')::boolean, false) then
        if v_tipo = 'mesa' then
          v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, coalesce(v_r -> 'set', '{}'::jsonb));
          if v_a.decidido is not null and v_a.origen = 'manual' and v_a.decision_lote_id is null
             and v_a.decision_ia_fila_id is null and v_a.decidido is distinct from v_x.decidido then
            if v_a.decidido_por_id is not distinct from v_perfil then
              v_propias := v_propias + 1;
            elsif v_proy.copiada_de_id is not null and v_a.decidido_at is not null and v_a.decidido_at < v_proy.created_at
              and left(coalesce(v_a.nota, ''), 16) = 'Mesa de decisión' and v_a.decidido_por_id is not null and (
              exists (
                select 1 from public.decisiones_lamina d
                 where d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and d.tipo = 'aprobacion'
                   and d.perfil_id = v_a.decidido_por_id
              )
              or exists (
                select 1
                  from public.proyeccion_lotes l
                  join public.proyeccion_lote_filas lf on lf.lote_id = l.id
                  join public.decisiones_lamina d on d.id = lf.decision_lamina_id
                 where l.proyeccion_id = v_proy.copiada_de_id
                   and l.tipo = 'mesa'
                   and l.perfil_id = v_a.decidido_por_id
                   and l.created_at < v_proy.created_at
                   and lf.objetivo = 'lamina'
                   and lf.resultado in ('escrita', 'escrita_parcial')
                   and d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and not exists (
                     select 1 from public.proyeccion_lotes r
                      where r.deshace_lote_id = l.id
                        and r.created_at < v_proy.created_at
                   )
              )
            ) then
              v_copiadas := v_copiadas + 1;
            else
              v_ajenas := v_ajenas + 1;
              if not (v_es_admin and (v_r ->> 'lamina_id') = any (v_ajeno_ok)) then
                raise exception 'manual_ajeno_sin_confirmar: %', v_r ->> 'lamina_id' using errcode = 'MD009';
              end if;
            end if;
          end if;
        elsif v_a.decision_lote_id is distinct from v_deshace then
          raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
        end if;
      end if;
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti
        from public.proyeccion_tiendas
       where id = (v_t ->> 'id')::uuid
         and proyeccion_id = v_proy_id;
      if not found or v_ti.updated_at is distinct from (v_t ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_t ->> 'id' using errcode = 'MD007';
      end if;
      if not v_ti.activo then
        raise exception 'filas_cambiaron: %', v_t ->> 'id' using errcode = 'MD006';
      end if;
      if v_tipo = 'revertir_mesa' and not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'tienda'
           and lf.tienda_id = v_ti.tienda_id
           and lf.anio = v_ti.anio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el lote deshecho no movio ese total de tienda' using errcode = 'MD011';
      end if;
    end loop;

    v_fuente := case when v_tipo = 'mesa' then 'mesa' else 'revertir' end;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      v_rech := nullif(v_r ->> 'rechazo', '');
      v_ranio := (v_r ->> 'anio')::integer;
      v_dlam := null;
      if v_tipo = 'mesa' then
        v_dlam := nullif(v_lam_dec ->> (v_r ->> 'lamina_id'), '')::uuid;
      else
        select lf.decision_lamina_id into v_dlam
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio;
      end if;
      if v_rech is not null then
        insert into public.proyeccion_lote_filas (
          lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, valor_actual, decidido_anterior,
          anterior, objetivo, decision_lamina_id
        )
        values (
          v_lote_id,
          (select pf.id from public.proyeccion_filas pf where pf.proyeccion_id = v_proy_id and pf.clave = v_r ->> 'fila_clave'),
          v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, v_rech, null,
          nullif(v_r ->> 'valor_esperado', '')::integer, nullif(v_r ->> 'valor_actual', '')::integer,
          nullif(v_r ->> 'decidido_anterior', '')::integer, null, 'fila_anio', v_dlam
        );
        continue;
      end if;

      select a.* into v_a from public.proyeccion_fila_anios a where a.id = (v_r ->> 'id')::uuid;
      v_set := coalesce(v_r -> 'set', '{}'::jsonb);
      v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      update public.proyeccion_fila_anios a
         set bloque = case when v_set ? 'bloque' then v_x.bloque else a.bloque end,
             subbloque = case when v_set ? 'subbloque' then v_x.subbloque else a.subbloque end,
             vendido = case when v_set ? 'vendido' then v_x.vendido else a.vendido end,
             propuesto = case when v_set ? 'propuesto' then v_x.propuesto else a.propuesto end,
             metodo = case when v_set ? 'metodo' then v_x.metodo else a.metodo end,
             referencia_alternativa = case when v_set ? 'referencia_alternativa' then v_x.referencia_alternativa else a.referencia_alternativa end,
             referencia_tres_meses = case when v_set ? 'referencia_tres_meses' then v_x.referencia_tres_meses else a.referencia_tres_meses end,
             explicacion = case when v_set ? 'explicacion' then v_x.explicacion else a.explicacion end,
             base_siguiente = case when v_set ? 'base_siguiente' then v_x.base_siguiente else a.base_siguiente end,
             base_normalizada = case when v_set ? 'base_normalizada' then v_x.base_normalizada else a.base_normalizada end,
             meses = case when v_set ? 'meses' then v_x.meses else a.meses end,
             origen_meses = case when v_set ? 'origen_meses' then v_x.origen_meses else a.origen_meses end,
             curva_origen_usada = case when v_set ? 'curva_origen_usada' then v_x.curva_origen_usada else a.curva_origen_usada end,
             meses_propuestos = case when v_set ? 'meses_propuestos' then v_x.meses_propuestos else a.meses_propuestos end,
             curva_origen_propuesta = case when v_set ? 'curva_origen_propuesta' then v_x.curva_origen_propuesta else a.curva_origen_propuesta end,
             avisos = case when v_set ? 'avisos' then v_x.avisos else a.avisos end,
             crecimiento_pct = case when v_set ? 'crecimiento_pct' then v_x.crecimiento_pct else a.crecimiento_pct end,
             decidido = case when v_set ? 'decidido' then v_x.decidido else a.decidido end,
             origen = case when v_set ? 'origen' then v_x.origen else a.origen end,
             propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_x.propuesta_al_decidir else a.propuesta_al_decidir end,
             nota = case when v_set ? 'nota' then v_x.nota else a.nota end,
             decidido_at = case when v_set ? 'decidido_at' then v_x.decidido_at else a.decidido_at end,
             decidido_por_id = case when v_set ? 'decidido_por_id' then v_x.decidido_por_id else a.decidido_por_id end,
             decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_x.decidido_por_nombre else a.decidido_por_nombre end,
             decision_ia_fila_id = case when v_set ? 'decision_ia_fila_id' then v_x.decision_ia_fila_id else a.decision_ia_fila_id end,
             decision_lote_id = case when v_set ? 'decision_lote_id' then v_x.decision_lote_id else a.decision_lote_id end,
             evento_id = v_evento
       where a.id = (v_r ->> 'id')::uuid
         and a.activo = true
      returning a.* into v_w;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      select sum(x) into v_suma from unnest(v_w.meses) as x;
      if (v_w.meses is null and v_w.decidido is not null and coalesce((v_r ->> 'objetivo')::boolean, false))
         or (v_w.meses is not null and coalesce(v_suma, 0) <> coalesce(v_w.decidido, v_w.propuesto, 0)) then
        raise exception 'meses_no_cuadran: %#%', v_r ->> 'fila_clave', v_ranio using errcode = 'MD010';
      end if;

      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, decidido_anterior, anterior, objetivo,
        decision_lamina_id
      )
      values (
        v_lote_id, v_a.fila_id, v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, 'aplicada',
        coalesce(v_w.decidido, v_w.propuesto, 0), nullif(v_r ->> 'valor_esperado', '')::integer, v_a.decidido,
        jsonb_build_object(
          'decidido', v_a.decidido,
          'origen', v_a.origen,
          'nota', v_a.nota,
          'propuesta_al_decidir', v_a.propuesta_al_decidir,
          'decidido_por_id', v_a.decidido_por_id,
          'decidido_por_nombre', v_a.decidido_por_nombre,
          'decidido_at', v_a.decidido_at,
          'decision_lote_id', v_a.decision_lote_id,
          'decision_ia_fila_id', v_a.decision_ia_fila_id,
          'vigente', coalesce(v_a.decidido, v_a.propuesto, 0)
        ),
        'fila_anio', v_dlam
      );
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti from public.proyeccion_tiendas where id = (v_t ->> 'id')::uuid;
      v_set := coalesce(v_t -> 'set', '{}'::jsonb);
      v_tx := jsonb_populate_record(null::public.proyeccion_tiendas, v_set);
      update public.proyeccion_tiendas t
         set decidido = case when v_set ? 'decidido' then v_tx.decidido else t.decidido end,
             origen = case when v_set ? 'origen' then v_tx.origen else t.origen end,
             nota = case when v_set ? 'nota' then v_tx.nota else t.nota end,
             propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_tx.propuesta_al_decidir else t.propuesta_al_decidir end,
             decidido_at = case when v_set ? 'decidido_at' then v_tx.decidido_at else t.decidido_at end,
             decidido_por_id = case when v_set ? 'decidido_por_id' then v_tx.decidido_por_id else t.decidido_por_id end,
             decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_tx.decidido_por_nombre else t.decidido_por_nombre end,
             evento_id = v_evento
       where t.id = (v_t ->> 'id')::uuid
         and t.activo = true
      returning t.* into v_tw;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, decidido_anterior, anterior, objetivo, tienda_id
      )
      values (
        v_lote_id, null, 'tienda:' || v_ti.tienda_id::text, 'tienda', v_ti.anio, v_fuente, 'aplicada', v_tw.decidido, v_ti.decidido,
        jsonb_build_object(
          'decidido', v_ti.decidido,
          'origen', v_ti.origen,
          'nota', v_ti.nota,
          'propuesta_al_decidir', v_ti.propuesta_al_decidir,
          'decidido_at', v_ti.decidido_at,
          'decidido_por_id', v_ti.decidido_por_id,
          'decidido_por_nombre', v_ti.decidido_por_nombre,
          'delta_por_gml', case when jsonb_typeof(v_t -> 'delta_por_gml') = 'object' then v_t -> 'delta_por_gml' else null end
        ),
        'tienda', v_ti.tienda_id
      );
    end loop;

    if v_tipo = 'mesa' then
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, 'lamina:' || (e.value ->> 'lamina_id'), 'lamina', v_anio, v_fuente, e.value ->> 'resultado',
             nullif(e.value ->> 'valor', '')::integer, 'lamina', nullif(e.value ->> 'decision_lamina_id', '')::uuid
        from jsonb_array_elements(v_lams) as e;
    else
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, lf.fila_clave, 'lamina', v_anio, v_fuente, 'deshecha', lf.valor, 'lamina', lf.decision_lamina_id
        from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'lamina'
         and lf.resultado in ('escrita', 'escrita_parcial', 'adoptada');
    end if;

    select jsonb_build_object(
        'pedidas', count(*) filter (where f.objetivo = 'fila_anio'),
        'aplicadas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
        'rechazadas', coalesce((
          select jsonb_object_agg(q.resultado, q.n)
            from (
              select f2.resultado, count(*) as n
                from public.proyeccion_lote_filas f2
               where f2.lote_id = v_lote_id
                 and f2.objetivo = 'fila_anio'
                 and f2.resultado <> 'aplicada'
               group by f2.resultado
            ) q
        ), '{}'::jsonb),
        'por_fuente', '{"ia": {"filas": 0, "unidades": 0}, "metodo": {"filas": 0, "unidades": 0}}'::jsonb || jsonb_build_object(
          v_fuente, jsonb_build_object(
            'filas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
            'unidades', coalesce(sum(f.valor) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'), 0)
          )
        ),
        'mesa', jsonb_build_object(
          'laminas', coalesce((
            select jsonb_object_agg(q.resultado, q.n)
              from (
                select f3.resultado, count(*) as n
                  from public.proyeccion_lote_filas f3
                 where f3.lote_id = v_lote_id
                   and f3.objetivo = 'lamina'
                 group by f3.resultado
              ) q
          ), '{}'::jsonb),
          'gml', (
            select count(distinct pf.gml_id)
              from public.proyeccion_lote_filas f4
              join public.proyeccion_filas pf on pf.id = f4.fila_id
             where f4.lote_id = v_lote_id
               and f4.objetivo = 'fila_anio'
               and f4.resultado = 'aplicada'
          ),
          'registros', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
          'unidades_por_anio', coalesce((
            select jsonb_object_agg(q.anio::text, jsonb_build_object('antes', q.antes, 'despues', q.despues))
              from (
                select f5.anio, sum((f5.anterior ->> 'vigente')::integer) as antes, sum(f5.valor) as despues
                  from public.proyeccion_lote_filas f5
                 where f5.lote_id = v_lote_id
                   and f5.objetivo = 'fila_anio'
                   and f5.resultado = 'aplicada'
                 group by f5.anio
              ) q
          ), '{}'::jsonb),
          'manual_sobrescritas', jsonb_build_object('propias', v_propias, 'ajenas', v_ajenas, 'mesa_copiada', v_copiadas),
          'totales_tienda', count(*) filter (where f.objetivo = 'tienda')
        )
      )
      into v_resumen
      from public.proyeccion_lote_filas f
     where f.lote_id = v_lote_id;

    insert into public.proyeccion_lotes (
      id, confirmacion_id, proyeccion_id, tipo, revierte_lote_id, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion,
      filtro, resumen, efecto_gm_previsto, revision_confirmada, propuestas_gm, nota, perfil_id, usuario_nombre, created_at
    )
    select
      x.id, x.confirmacion_id, v_proy_id, v_tipo, null, v_deshace, v_anio, v_huella, v_proy.calculado_at,
      case when jsonb_typeof(x.filtro) = 'object' then x.filtro else '{}'::jsonb end,
      v_resumen,
      case when jsonb_typeof(x.efecto_gm_previsto) = 'array' then x.efecto_gm_previsto else '[]'::jsonb end,
      coalesce(x.revision_confirmada, false), '{}'::uuid[], x.nota, v_perfil, x.usuario_nombre, clock_timestamp()
    from jsonb_to_record(v_lote) as x(
      id uuid, confirmacion_id uuid, filtro jsonb, efecto_gm_previsto jsonb, revision_confirmada boolean, nota text, usuario_nombre text
    );
  exception
    when unique_violation then
      select * into v_ex
        from public.proyeccion_lotes
       where id = v_lote_id;
      if not found then
        raise;
      end if;
      if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
        return public.respuesta_decision_mesa(v_lote_id, true);
      end if;
      raise exception 'lote_ajeno' using errcode = 'MD004';
  end;

  return public.respuesta_decision_mesa(v_lote_id, false);
end;
$$;

revoke execute on function public.aplicar_decision_mesa(jsonb) from public, anon, authenticated;
grant execute on function public.aplicar_decision_mesa(jsonb) to service_role;
comment on function public.aplicar_decision_mesa(jsonb) is
  'M7 07j E2 (0046): escribe un lote mesa (una tanda de la escritura de laminas aprobadas, o una adopcion) o revertir_mesa (deshace_lote_id: deshacer un lote mesa entero) en una transaccion, TODO O NADA. Valida el payload (MD011), bloquea la proyeccion (for no key update) antes de la idempotencia por lote.id (repetido o MD004), estado MD001, calculo vivo MD002, calculado_at MD003, lote deshecho MD005; candado de aviso por lamina (misma clave que registrar_decision_lamina) y aprobacion vigente y con la composicion de hoy MD008; pasada 1 for update en orden (fila_id, anio) y (tienda_id, anio): filas activas por GML MD006, updated_at MD007, manual ajeno sin admin ni casilla MD009 (con la excepcion de lo copiado por copiar_de); pasada 2 update de lista fija de 07g, Sigma meses = vigente MD010, row_count MD012. Lineas lamina, fila_anio (con anterior) y tienda (con delta_por_gml); resumen 07g + mesa; cabecera al final. Devuelve respuesta_decision_mesa. Autor (lote.perfil_id): perfil activo admin, planner o gerente_compras (MD011 perfil_no_valido; gerente desde la 0053, M0 00b); sobrescribir manual ajeno sigue exigiendo admin. Solo service_role. 07k (0055): escribe evento_id = p.evento_id (o NULL si no viene) en cada registro y total de tienda que escribe; si viene, debe ser un evento lote_mesa o deshacer de esta proyeccion, sin lote_id o con el del lote (MD011).';

-- 9.4 `flujo_huella_base()` (`create or replace`, misma firma; §2.7, §5.8 R22). Cuerpo de la 0025 VERBATIM con un solo añadido: la clave
-- `proyeccion_compras` después de `cerradas`, que se CONSERVA (la lee la 0.26.1):
--   { viva: { id, anio_en_curso, revision, updated_at, calculando, calculo_incompleto } | null, foto_referencia: { id } | null }
-- `revision` sube con cada transacción que escribe en las tablas hijas de la viva; `updated_at` cubre lo que cambia en su propia fila y no mueve
-- la revisión (un PATCH de nombre o de parámetros como `umbral_cola_larga`, que deciden el origen y «Sin decidir» del Flujo; como `cerradas`, que
-- también lleva su `updated_at`); `calculando` (menos de 15 minutos) y `calculo_incompleto` marcan el inicio
-- y el fin de un cálculo; `foto_referencia` es la de (año de la viva, `flujo_k_prima()`). Una foto manual, una aprobación o una referencia
-- reutilizada no la cambian (la reutilizada apunta al mismo id). Para el código viejo solo cambia la huella (una recarga de caché).
create or replace function public.flujo_huella_base()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'cargas', coalesce(
      (select jsonb_agg(
                jsonb_build_object('periodo', to_char(c.periodo, 'YYYY-MM'), 'carga_id', c.id, 'publicada_at', c.publicada_at)
                order by c.periodo)
         from public.cargas_venta_stock c
         where c.estado = 'publicada'),
      '[]'::jsonb),
    'cerradas', coalesce(
      (select jsonb_agg(
                jsonb_build_object('id', p.id, 'anio_en_curso', p.anio_en_curso, 'updated_at', p.updated_at)
                order by p.anio_en_curso, p.id)
         from public.proyecciones p
         where p.estado = 'cerrada'),
      '[]'::jsonb),
    'proyeccion_compras', jsonb_build_object(
      'viva', (select jsonb_build_object(
                        'id', v.id,
                        'anio_en_curso', v.anio_en_curso,
                        'revision', coalesce(r.revision, 0),
                        'updated_at', v.updated_at,
                        'calculando', coalesce(v.calculando_desde > now() - interval '15 minutes', false),
                        'calculo_incompleto', v.calculo_incompleto)
                 from public.proyecciones v
                 left join public.proyeccion_revision r on r.proyeccion_id = v.id
                where v.es_viva),
      'foto_referencia', (select jsonb_build_object('id', fr.foto_id)
                            from public.proyeccion_fotos_referencia fr
                            join public.proyecciones v on v.es_viva and v.anio_en_curso = fr.anio_en_curso
                           where fr.activo
                             and fr.periodo = public.flujo_k_prima(null))
    ),
    'compras', jsonb_build_object(
      'eventos', (select count(*) from public.compra_eventos),
      'ultimo', (select max(e.created_at) from public.compra_eventos e),
      'revision', (select coalesce(sum(c.revision), 0) from public.compras c),
      'actualizada', (select max(c.updated_at) from public.compras c)
    ),
    'parametros', (select max(fp.updated_at) from public.flujo_parametros fp),
    'repartos', jsonb_build_object(
      'vigentes', (select count(*) from public.repartos_marca_barrido r where r.vigente),
      'ultima', (select max(r.aprobada_at) from public.repartos_marca_barrido r where r.vigente)
    ),
    'reglas', jsonb_build_object(
      'n', (select count(*) from public.intercompany_reglas ir where ir.activo),
      'ultima', (select max(ir.updated_at) from public.intercompany_reglas ir where ir.activo)
    ),
    'config', jsonb_build_object(
      'marcas', (select jsonb_build_array(count(*), max(x.updated_at)) from public.marcas x),
      'marca_gml_especial', (select jsonb_build_array(count(*), max(x.updated_at)) from public.marca_gml_especial x),
      'agrupaciones_marca', (select jsonb_build_array(count(*), max(x.updated_at)) from public.agrupaciones_marca x),
      'genero_mundo_linea', (select jsonb_build_array(count(*), max(x.updated_at)) from public.genero_mundo_linea x),
      'equivalencias', (select jsonb_build_array(count(*), max(x.updated_at)) from public.equivalencias x),
      'tiendas', (select jsonb_build_array(count(*), max(x.updated_at)) from public.tiendas x),
      'responsables_genero_mundo', (select jsonb_build_array(count(*), max(x.updated_at)) from public.responsables_genero_mundo x)
    )
  );
$$;

revoke execute on function public.flujo_huella_base() from public, anon, authenticated;
grant execute on function public.flujo_huella_base() to service_role;
comment on function public.flujo_huella_base() is
  'M8 0.13.0: marcadores baratos de todo lo que usa el flujo (cargas publicadas, proyecciones cerradas, compras, parametros, repartos vigentes, reglas intercompany, configuracion). M8 los combina con el mes de hoy y la version del metodo para formar la huella del calculo. Solo lectura. Solo service_role. 07k (0055): conserva cerradas y agrega proyeccion_compras { viva: { id, anio_en_curso, revision, updated_at, calculando, calculo_incompleto } | null, foto_referencia: { id } | null }.';

-- 9.5 `pasar_a_proyeccion_viva(p jsonb) returns jsonb` (§2.9): EL PASO DE LOS DATOS. SE CREA AQUÍ Y NO SE INVOCA AQUÍ. Lo invoca el
-- coordinador (no hay ruta: `execute` solo para el dueño, ni siquiera `service_role`), con el código nuevo publicado y el «sí» de Javier.
-- ENTRADA (los valores salen del reporte T0, `scripts/t0-0055.sql`, que Javier ve antes):
--   { en_trabajo_id, cerrada_id, huella_en_trabajo, huella_cerrada, totales_en_trabajo: { "2026": n, "2027": n }, perfil_id?,
--     usuario_nombre, rol? (por defecto 'sistema'), nota? }
--   `totales_en_trabajo` = Σ coalesce(decidido, propuesto, 0) por año de los registros activos de filas activas (la misma cuenta de T0).
-- PRECONDICIONES (si falla una, `raise` y nada cambia):
--   PA001 payload incompleto o mal formado;
--   PA002 las dos no son la `en_trabajo` y la `cerrada` (activas, del mismo año) del cuerpo, o hay otra `en_trabajo` en el sistema, u otra
--         `cerrada` de ese año;
--   PA003 ya hay una viva, una foto `cerrada_anterior` o `cierre_anio`, o una referencia activa para (año, `flujo_k_prima()`). Las fotos
--         mensuales, manuales o de aprobación que quedaron de un paso revertido NO lo impiden (la vuelta las deja como archivadas
--         inofensivas; la ficha pedía «ninguna foto», que haría imposible volver a pasar después de una vuelta);
--   PA004 hay un cálculo en curso en alguna de las dos, o no hay ningún mes publicado;
--   PA005 `cambio_desde_el_reporte`: la huella de alguna de las dos o los totales por año de la en trabajo no son los del cuerpo (Javier
--         siguió decidiendo después de T0: se rehace el reporte).
-- EFECTO, en una transacción:
--   1. la cerrada → `archivada` + `foto_motivo = 'cerrada_anterior'`, `foto_huella`, `foto_tomada_at = cerrada_at`, `foto_por_* =
--      cerrada_por_*` y el nombre «Cerrada del 7-nov (hasta sep-26)». Conserva su id, sus filas, su histórico, sus lotes, `cerrada_at` y
--      `cerrada_por_*`;
--   2. referencia (año, `flujo_k_prima()`) → la ex-cerrada: lo que Compras leía cuando se publicó ese mes;
--   3. la en trabajo → `es_viva = true` y nombre «Proyección 2026–2027». Conserva su id y sus decisiones; NO se recalcula;
--   4. índice único `proyecciones_en_trabajo_anio_uniq` (a lo sumo una en trabajo por año; no lo crea la migración porque fallaría si
--      hubiera dos);
--   5. evento `paso_a_viva` en la viva, con los nombres anteriores, huellas, totales, conteos y el mes de la referencia (la vuelta los lee).
-- POSCONDICIONES (PA006, `raise` y vuelta atrás de todo): una sola viva y ninguna cerrada del año; los conteos de filas, registros, tiendas
-- y crecimientos de las dos y sus huellas no cambiaron.
-- NO TOCA las tablas de venta ni las cargas (R12: el cuerpo no las nombra; una prueba estática lo comprueba sobre `prosrc`).
create or replace function public.pasar_a_proyeccion_viva(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_et_id uuid;
  v_ce_id uuid;
  v_et public.proyecciones%rowtype;
  v_ce public.proyecciones%rowtype;
  v_h_et text;
  v_h_ce text;
  v_tot jsonb;
  v_k date;
  v_antes jsonb;
  v_despues jsonb;
  v_nombre_ce text;
  v_nombre_viva text;
  v_cerrada_at timestamptz;
  v_meses text[] := array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  v_usuario text := nullif(btrim(coalesce(p ->> 'usuario_nombre', '')), '');
  v_perfil uuid;
  v_ev uuid;
begin
  begin
    v_et_id := nullif(p ->> 'en_trabajo_id', '')::uuid;
    v_ce_id := nullif(p ->> 'cerrada_id', '')::uuid;
    v_perfil := nullif(p ->> 'perfil_id', '')::uuid;
  exception when others then
    raise exception 'payload_invalido: en_trabajo_id, cerrada_id o perfil_id no son uuid' using errcode = 'PA001';
  end;
  if v_et_id is null or v_ce_id is null or v_et_id = v_ce_id
     or nullif(p ->> 'huella_en_trabajo', '') is null or nullif(p ->> 'huella_cerrada', '') is null
     or jsonb_typeof(p -> 'totales_en_trabajo') is distinct from 'object'
     or v_usuario is null or char_length(v_usuario) > 200 then
    raise exception 'payload_invalido: faltan en_trabajo_id, cerrada_id, huellas, totales_en_trabajo o usuario_nombre' using errcode = 'PA001';
  end if;

  perform 1 from public.proyecciones where id in (v_et_id, v_ce_id) order by id for update;
  select * into v_et from public.proyecciones where id = v_et_id;
  select * into v_ce from public.proyecciones where id = v_ce_id;
  if v_et.id is null or v_ce.id is null
     or v_et.estado <> 'en_trabajo' or v_ce.estado <> 'cerrada'
     or not v_et.activo or not v_ce.activo
     or v_et.anio_en_curso <> v_ce.anio_en_curso then
    raise exception 'no_son_la_en_trabajo_y_la_cerrada: las proyecciones del cuerpo no son una en trabajo y una cerrada activas del mismo anio'
      using errcode = 'PA002';
  end if;
  if (select count(*) from public.proyecciones x where x.estado = 'en_trabajo') <> 1 then
    raise exception 'hay_otra_en_trabajo: debe haber exactamente una proyeccion en trabajo' using errcode = 'PA002';
  end if;
  if (select count(*) from public.proyecciones x where x.estado = 'cerrada' and x.anio_en_curso = v_et.anio_en_curso) <> 1 then
    raise exception 'hay_otra_cerrada: debe haber exactamente una cerrada del anio' using errcode = 'PA002';
  end if;
  if exists (select 1 from public.proyecciones x where x.es_viva or x.foto_motivo in ('cerrada_anterior', 'cierre_anio')) then
    raise exception 'ya_hay_viva_o_fotos' using errcode = 'PA003';
  end if;
  if (v_et.calculando_desde is not null and v_et.calculando_desde > now() - interval '15 minutes')
     or (v_ce.calculando_desde is not null and v_ce.calculando_desde > now() - interval '15 minutes')
     or v_et.calculo_incompleto then
    raise exception 'calculo_en_curso' using errcode = 'PA004';
  end if;
  v_k := public.flujo_k_prima(null);
  if v_k is null then
    raise exception 'sin_mes_publicado' using errcode = 'PA004';
  end if;
  if exists (
    select 1 from public.proyeccion_fotos_referencia r
     where r.anio_en_curso = v_et.anio_en_curso and r.periodo = v_k and r.activo
  ) then
    raise exception 'ya_hay_referencia: (%, %)', v_et.anio_en_curso, v_k using errcode = 'PA003';
  end if;

  v_h_et := public.huella_proyeccion(v_et_id);
  v_h_ce := public.huella_proyeccion(v_ce_id);
  select coalesce(jsonb_object_agg(t.anio::text, t.total), '{}'::jsonb)
    into v_tot
    from (
      select a.anio, sum(coalesce(a.decidido, a.propuesto, 0)) as total
        from public.proyeccion_fila_anios a
        join public.proyeccion_filas f on f.id = a.fila_id
       where f.proyeccion_id = v_et_id
         and f.activo
         and a.activo
       group by a.anio
    ) t;
  if v_h_et is distinct from (p ->> 'huella_en_trabajo')
     or v_h_ce is distinct from (p ->> 'huella_cerrada')
     or v_tot <> (p -> 'totales_en_trabajo') then
    raise exception 'cambio_desde_el_reporte: huella en trabajo %, huella cerrada %, totales % (el reporte T0 decia %, %, %)',
      v_h_et, v_h_ce, v_tot, p ->> 'huella_en_trabajo', p ->> 'huella_cerrada', p -> 'totales_en_trabajo'
      using errcode = 'PA005';
  end if;

  select jsonb_object_agg(x.id::text, jsonb_build_object(
           'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = x.id),
           'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                          where f.proyeccion_id = x.id),
           'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = x.id),
           'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = x.id)))
    into v_antes
    from unnest(array[v_et_id, v_ce_id]) as x(id);

  v_cerrada_at := coalesce(v_ce.cerrada_at, v_ce.updated_at);
  v_nombre_ce := 'Cerrada del ' || extract(day from (v_cerrada_at at time zone 'America/Lima'))::integer::text || '-'
    || v_meses[extract(month from (v_cerrada_at at time zone 'America/Lima'))::integer]
    || ' (hasta ' || v_meses[extract(month from v_ce.hasta_periodo)::integer] || '-' || to_char(v_ce.hasta_periodo, 'YY') || ')';
  v_nombre_viva := 'Proyección ' || v_et.anio_en_curso::text || '–' || (v_et.anio_en_curso + 1)::text;

  update public.proyecciones
     set estado = 'archivada',
         foto_motivo = 'cerrada_anterior',
         foto_huella = v_h_ce,
         foto_tomada_at = v_cerrada_at,
         foto_por_id = v_ce.cerrada_por_id,
         foto_por_nombre = coalesce(nullif(btrim(coalesce(v_ce.cerrada_por_nombre, '')), ''), 'Automática'),
         nombre = v_nombre_ce
   where id = v_ce_id;

  insert into public.proyeccion_fotos_referencia (anio_en_curso, periodo, foto_id)
  values (v_et.anio_en_curso, v_k, v_ce_id);

  update public.proyecciones
     set es_viva = true,
         nombre = v_nombre_viva
   where id = v_et_id;

  create unique index if not exists proyecciones_en_trabajo_anio_uniq
    on public.proyecciones (anio_en_curso)
    where estado = 'en_trabajo';

  insert into public.proyeccion_eventos (proyeccion_id, tipo, foto_id, resumen, nota, perfil_id, usuario_nombre, rol)
  values (
    v_et_id, 'paso_a_viva', v_ce_id,
    jsonb_build_object(
      'accion', 'pasar',
      'en_trabajo_id', v_et_id, 'cerrada_id', v_ce_id,
      'nombre_en_trabajo_antes', v_et.nombre, 'nombre_cerrada_antes', v_ce.nombre,
      'nombre_viva', v_nombre_viva, 'nombre_foto', v_nombre_ce,
      'huella_en_trabajo', v_h_et, 'huella_cerrada', v_h_ce, 'totales_en_trabajo', v_tot,
      'periodo_referencia', to_char(v_k, 'YYYY-MM-DD'), 'conteos', v_antes),
    left(nullif(btrim(coalesce(p ->> 'nota', '')), ''), 300), v_perfil, v_usuario, coalesce(nullif(p ->> 'rol', ''), 'sistema')
  )
  returning id into v_ev;

  select jsonb_object_agg(x.id::text, jsonb_build_object(
           'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = x.id),
           'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                          where f.proyeccion_id = x.id),
           'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = x.id),
           'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = x.id)))
    into v_despues
    from unnest(array[v_et_id, v_ce_id]) as x(id);

  if (select count(*) from public.proyecciones x where x.es_viva) <> 1
     or not exists (select 1 from public.proyecciones x where x.id = v_et_id and x.es_viva and x.estado = 'en_trabajo')
     or exists (select 1 from public.proyecciones x where x.estado = 'cerrada' and x.anio_en_curso = v_et.anio_en_curso)
     or v_despues is distinct from v_antes
     or public.huella_proyeccion(v_et_id) is distinct from v_h_et
     or public.huella_proyeccion(v_ce_id) is distinct from v_h_ce then
    raise exception 'poscondicion: el paso no dejo una viva, cero cerradas del anio y los conteos y huellas intactos (antes %, despues %)',
      v_antes, v_despues using errcode = 'PA006';
  end if;

  return jsonb_build_object(
    'viva_id', v_et_id, 'foto_id', v_ce_id, 'evento_id', v_ev, 'nombre_viva', v_nombre_viva, 'nombre_foto', v_nombre_ce,
    'periodo_referencia', to_char(v_k, 'YYYY-MM-DD'), 'huella_viva', v_h_et, 'huella_foto', v_h_ce, 'totales_viva', v_tot,
    'conteos', v_despues);
end;
$$;

-- Sin ruta: ni `service_role` la ejecuta (los privilegios por defecto de Supabase le dan `execute`; se le quita). La corre el dueño.
revoke execute on function public.pasar_a_proyeccion_viva(jsonb) from public, anon, authenticated, service_role;
comment on function public.pasar_a_proyeccion_viva(jsonb) is
  'M7 07k (0055): EL PASO DE LOS DATOS (se invoca a mano, con el codigo publicado y el si de Javier; sin ruta, solo el dueno). La en trabajo pasa a viva sin recalcular y la cerrada a foto cerrada_anterior y referencia de flujo_k_prima. Precondicion: huellas y totales del reporte T0 (PA005 cambio_desde_el_reporte). PA001 a PA006; poscondiciones dentro (una viva, cero cerradas del anio, conteos y huellas intactos). No toca tablas de venta ni cargas. Vuelta: revertir_paso_a_viva.';

-- 9.6 `revertir_paso_a_viva(p jsonb) returns jsonb` (§2.9): LA VUELTA. Misma regla de invocación que el paso (sin ruta, solo el dueño).
-- ENTRADA: { viva_id, cerrada_id (la ex-cerrada, hoy foto `cerrada_anterior`), perfil_id?, usuario_nombre, rol?, nota? }
-- PRECONDICIONES: RV002 si no son la viva y su `cerrada_anterior` del mismo año o no hay evento `paso_a_viva` (accion `pasar`, aún no
--   revertido) que las una;
--   RV001 `no_se_revierte` si ya hubo un cambio de año (una foto `cierre_anio` o un evento `cambio_de_anio`) o si alguna aprobación o
--   revisión apunta a una foto creada después del paso.
-- EFECTO (con la bandera `vector2.revirtiendo_paso`): la viva → `es_viva = false` (sigue `en_trabajo` con TODAS sus decisiones, también las
-- tomadas después) y su nombre anterior; la ex-cerrada → `cerrada`, sin metadatos de foto y con su nombre anterior; su referencia →
-- `activo = false` (no se borra: el único de referencias es parcial `where activo`). Las fotos tomadas después del paso quedan como
-- archivadas inofensivas. Evento `paso_a_viva` con `accion = 'revertir'`. El índice `proyecciones_en_trabajo_anio_uniq` QUEDA (no hay
-- `drop` en este archivo): si el código viejo necesitara dos en trabajo del mismo año, Javier lo quita en el dashboard.
-- POSCONDICIONES (RV003): ninguna viva, la ex-cerrada es la cerrada del año y conteos y huellas intactos.
create or replace function public.revertir_paso_a_viva(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_viva_id uuid;
  v_ce_id uuid;
  v_viva public.proyecciones%rowtype;
  v_ce public.proyecciones%rowtype;
  v_paso public.proyeccion_eventos%rowtype;
  v_h_viva text;
  v_h_ce text;
  v_antes jsonb;
  v_despues jsonb;
  v_n integer;
  v_usuario text := nullif(btrim(coalesce(p ->> 'usuario_nombre', '')), '');
  v_perfil uuid;
  v_ev uuid;
begin
  begin
    v_viva_id := nullif(p ->> 'viva_id', '')::uuid;
    v_ce_id := nullif(p ->> 'cerrada_id', '')::uuid;
    v_perfil := nullif(p ->> 'perfil_id', '')::uuid;
  exception when others then
    raise exception 'payload_invalido: viva_id, cerrada_id o perfil_id no son uuid' using errcode = 'RV002';
  end;
  if v_viva_id is null or v_ce_id is null or v_usuario is null or char_length(v_usuario) > 200 then
    raise exception 'payload_invalido: faltan viva_id, cerrada_id o usuario_nombre' using errcode = 'RV002';
  end if;

  perform 1 from public.proyecciones where id in (v_viva_id, v_ce_id) order by id for update;
  select * into v_viva from public.proyecciones where id = v_viva_id;
  select * into v_ce from public.proyecciones where id = v_ce_id;
  if v_viva.id is null or v_ce.id is null or not v_viva.es_viva or v_ce.foto_motivo is distinct from 'cerrada_anterior'
     or v_viva.anio_en_curso <> v_ce.anio_en_curso then
    raise exception 'no_es_el_paso: viva_id no es la viva o cerrada_id no es su cerrada_anterior' using errcode = 'RV002';
  end if;
  select e.* into v_paso
    from public.proyeccion_eventos e
   where e.proyeccion_id = v_viva_id
     and e.tipo = 'paso_a_viva'
     and e.resumen ->> 'accion' = 'pasar'
     and e.resumen ->> 'cerrada_id' = v_ce_id::text
     and not exists (
       select 1 from public.proyeccion_eventos r
        where r.tipo = 'paso_a_viva'
          and r.resumen ->> 'accion' = 'revertir'
          and r.resumen ->> 'revierte_evento_id' = e.id::text
     )
   order by e.created_at desc, e.id desc
   limit 1;
  if not found then
    raise exception 'no_es_el_paso: no hay evento paso_a_viva que una estas dos proyecciones' using errcode = 'RV002';
  end if;

  if exists (select 1 from public.proyecciones x where x.foto_motivo = 'cierre_anio')
     or exists (select 1 from public.proyeccion_eventos e where e.tipo = 'cambio_de_anio') then
    raise exception 'no_se_revierte: ya hubo un cambio de anio' using errcode = 'RV001';
  end if;
  if exists (
    select 1
      from public.aprobaciones_direccion ad
      join public.proyecciones f on f.id in (ad.foto_id, ad.proyeccion_id)
     where f.foto_motivo is not null
       and f.id <> v_ce_id
  ) or exists (
    select 1
      from public.revisiones_seguimiento rs
      join public.proyecciones f on f.id = rs.proyeccion_id
     where f.foto_motivo is not null
       and f.id <> v_ce_id
  ) then
    raise exception 'no_se_revierte: una aprobacion o una revision apunta a una foto tomada despues del paso' using errcode = 'RV001';
  end if;

  v_h_viva := public.huella_proyeccion(v_viva_id);
  v_h_ce := public.huella_proyeccion(v_ce_id);
  select jsonb_object_agg(x.id::text, jsonb_build_object(
           'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = x.id),
           'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                          where f.proyeccion_id = x.id),
           'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = x.id),
           'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = x.id)))
    into v_antes
    from unnest(array[v_viva_id, v_ce_id]) as x(id);

  perform set_config('vector2.revirtiendo_paso', '1', true);

  update public.proyecciones
     set es_viva = false,
         nombre = coalesce(v_paso.resumen ->> 'nombre_en_trabajo_antes', nombre)
   where id = v_viva_id;

  update public.proyecciones
     set estado = 'cerrada',
         foto_motivo = null,
         foto_de_id = null,
         foto_huella = null,
         foto_tomada_at = null,
         foto_por_id = null,
         foto_por_nombre = null,
         nombre = coalesce(v_paso.resumen ->> 'nombre_cerrada_antes', nombre)
   where id = v_ce_id;

  update public.proyeccion_fotos_referencia
     set activo = false
   where foto_id = v_ce_id
     and anio_en_curso = v_ce.anio_en_curso
     and periodo = (v_paso.resumen ->> 'periodo_referencia')::date
     and activo;
  get diagnostics v_n = row_count;

  perform set_config('vector2.revirtiendo_paso', '0', true);

  insert into public.proyeccion_eventos (proyeccion_id, tipo, foto_id, resumen, nota, perfil_id, usuario_nombre, rol)
  values (
    v_viva_id, 'paso_a_viva', v_ce_id,
    jsonb_build_object('accion', 'revertir', 'revierte_evento_id', v_paso.id, 'en_trabajo_id', v_viva_id, 'cerrada_id', v_ce_id,
      'referencias_retiradas', v_n, 'conteos', v_antes),
    left(nullif(btrim(coalesce(p ->> 'nota', '')), ''), 300), v_perfil, v_usuario, coalesce(nullif(p ->> 'rol', ''), 'sistema')
  )
  returning id into v_ev;

  select jsonb_object_agg(x.id::text, jsonb_build_object(
           'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = x.id),
           'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                          where f.proyeccion_id = x.id),
           'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = x.id),
           'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = x.id)))
    into v_despues
    from unnest(array[v_viva_id, v_ce_id]) as x(id);

  if exists (select 1 from public.proyecciones x where x.es_viva)
     or not exists (select 1 from public.proyecciones x where x.id = v_ce_id and x.estado = 'cerrada' and x.foto_motivo is null)
     or not exists (select 1 from public.proyecciones x where x.id = v_viva_id and x.estado = 'en_trabajo' and not x.es_viva)
     or v_despues is distinct from v_antes
     or public.huella_proyeccion(v_viva_id) is distinct from v_h_viva
     or public.huella_proyeccion(v_ce_id) is distinct from v_h_ce then
    raise exception 'poscondicion: la vuelta no dejo cero vivas, la cerrada restaurada y los conteos y huellas intactos'
      using errcode = 'RV003';
  end if;

  return jsonb_build_object('en_trabajo_id', v_viva_id, 'cerrada_id', v_ce_id, 'evento_id', v_ev, 'referencias_retiradas', v_n,
    'conteos', v_despues);
end;
$$;

revoke execute on function public.revertir_paso_a_viva(jsonb) from public, anon, authenticated, service_role;
comment on function public.revertir_paso_a_viva(jsonb) is
  'M7 07k (0055): vuelta del paso (a mano, sin ruta, solo el dueno). La viva queda en_trabajo sin es_viva y con todas sus decisiones; la ex-cerrada vuelve a cerrada sin metadatos de foto; su referencia queda activo = false. RV001 si hubo cambio de anio o una aprobacion o revision apunta a una foto posterior al paso; RV002 si no son la viva y su cerrada_anterior; RV003 poscondicion. El indice proyecciones_en_trabajo_anio_uniq queda.';

-- ===========================================================================================================================================
-- 10. Triggers (después de las funciones)
-- ===========================================================================================================================================
create or replace trigger foto_inmutable
  before insert or update or delete on public.proyecciones
  for each row execute function public.tg_proyeccion_foto_inmutable();

create or replace trigger guardia_proyeccion
  before insert or update or delete on public.proyeccion_filas
  for each row execute function public.tg_proyeccion_hija_guardia();
create or replace trigger guardia_proyeccion
  before insert or update or delete on public.proyeccion_fila_anios
  for each row execute function public.tg_proyeccion_hija_guardia();
create or replace trigger guardia_proyeccion
  before insert or update or delete on public.proyeccion_tiendas
  for each row execute function public.tg_proyeccion_hija_guardia();
create or replace trigger guardia_proyeccion
  before insert or update or delete on public.proyeccion_crecimientos
  for each row execute function public.tg_proyeccion_hija_guardia();

-- El `when` evita leer la proyección en las escrituras que no tocan la decisión (el recálculo mueve propuestas y meses, no decisiones).
create or replace trigger historial_cambios
  after update on public.proyeccion_fila_anios
  for each row
  when (old.decidido is distinct from new.decidido or old.origen is distinct from new.origen
        or old.nota is distinct from new.nota or old.crecimiento_pct is distinct from new.crecimiento_pct)
  execute function public.tg_proyeccion_cambios();
create or replace trigger historial_cambios
  after update on public.proyeccion_tiendas
  for each row
  when (old.decidido is distinct from new.decidido or old.origen is distinct from new.origen or old.nota is distinct from new.nota)
  execute function public.tg_proyeccion_cambios();

create or replace trigger historial_inmutable
  before update or delete on public.proyeccion_eventos
  for each row execute function public.tg_proyeccion_historial_inmutable();
create or replace trigger historial_sin_vaciado
  before truncate on public.proyeccion_eventos
  for each statement execute function public.tg_proyeccion_historial_inmutable();
create or replace trigger historial_inmutable
  before update or delete on public.proyeccion_cambios
  for each row execute function public.tg_proyeccion_historial_inmutable();
create or replace trigger historial_sin_vaciado
  before truncate on public.proyeccion_cambios
  for each statement execute function public.tg_proyeccion_historial_inmutable();
create or replace trigger historial_inmutable
  before update or delete on public.proyeccion_fotos_referencia
  for each row execute function public.tg_proyeccion_historial_inmutable();
create or replace trigger historial_sin_vaciado
  before truncate on public.proyeccion_fotos_referencia
  for each statement execute function public.tg_proyeccion_historial_inmutable();

create or replace trigger fotos_sin_vaciado
  before truncate on public.proyecciones
  for each statement execute function public.tg_proyeccion_fotos_sin_vaciado();
create or replace trigger fotos_sin_vaciado
  before truncate on public.proyeccion_filas
  for each statement execute function public.tg_proyeccion_fotos_sin_vaciado();
create or replace trigger fotos_sin_vaciado
  before truncate on public.proyeccion_fila_anios
  for each statement execute function public.tg_proyeccion_fotos_sin_vaciado();
create or replace trigger fotos_sin_vaciado
  before truncate on public.proyeccion_tiendas
  for each statement execute function public.tg_proyeccion_fotos_sin_vaciado();
create or replace trigger fotos_sin_vaciado
  before truncate on public.proyeccion_crecimientos
  for each statement execute function public.tg_proyeccion_fotos_sin_vaciado();

-- ===========================================================================================================================================
-- 11. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
alter table public.proyeccion_eventos enable row level security;
alter table public.proyeccion_cambios enable row level security;
alter table public.proyeccion_fotos_referencia enable row level security;
alter table public.proyeccion_revision enable row level security;

-- Solo inserción (regla de la 0035, H-6 de la 0040): `service_role` lee e inserta; sin update, delete, truncate, references ni trigger. El
-- trigger de inmutabilidad es la segunda barrera (la que vale para el dueño). Las FK `set null` corren con los privilegios del dueño.
-- `revoke all` primero porque los privilegios por defecto de Supabase dan `all` a todos los roles en una tabla nueva.
revoke all on public.proyeccion_eventos from public, anon, authenticated, service_role;
grant select, insert on public.proyeccion_eventos to service_role;
revoke all on public.proyeccion_cambios from public, anon, authenticated, service_role;
grant select, insert on public.proyeccion_cambios to service_role;
revoke all on public.proyeccion_fotos_referencia from public, anon, authenticated, service_role;
grant select, insert on public.proyeccion_fotos_referencia to service_role;
-- La revisión la sube la guardia con el rol de quien escribe (service_role): insert y update (el upsert). Sin delete: la quita la cascada.
revoke all on public.proyeccion_revision from public, anon, authenticated, service_role;
grant select, insert, update on public.proyeccion_revision to service_role;

-- ===========================================================================================================================================
-- 12. Poscondición (falla en voz alta: aplicada como UNA consulta, como `execute_sql`, el `raise` revierte el archivo entero)
-- ===========================================================================================================================================
-- Solo lee. Comprueba que el esquema quedó como se espera, que ningún `check` existente cambió (estados de `proyecciones` y de
-- `aprobaciones_direccion`), que las tres funciones de escritura escriben `evento_id` y que la migración es inocua: mientras no se haya
-- ejecutado el paso (no hay evento `paso_a_viva`), ninguna proyección tiene `es_viva` ni `foto_motivo`.
do $$
declare
  v_falta text;
  v_def text;
begin
  select string_agg(x.c, ', ') into v_falta
    from unnest(array['proyecciones.es_viva', 'proyecciones.foto_motivo', 'proyecciones.foto_de_id', 'proyecciones.foto_huella',
                      'proyecciones.foto_tomada_at', 'proyecciones.foto_por_id', 'proyecciones.foto_por_nombre',
                      'proyecciones.calculo_incompleto', 'proyeccion_fila_anios.evento_id', 'proyeccion_tiendas.evento_id',
                      'aprobaciones_direccion.foto_id']) as x(c)
   where not exists (
     select 1 from information_schema.columns ic
      where ic.table_schema = 'public'
        and ic.table_name = split_part(x.c, '.', 1)
        and ic.column_name = split_part(x.c, '.', 2)
   );
  if v_falta is not null then
    raise exception '0055 poscondicion: faltan columnas: %', v_falta;
  end if;

  select string_agg(x.t, ', ') into v_falta
    from unnest(array['proyeccion_eventos', 'proyeccion_cambios', 'proyeccion_fotos_referencia', 'proyeccion_revision']) as x(t)
   where not exists (
     select 1 from pg_catalog.pg_class c
      where c.oid = pg_catalog.to_regclass('public.' || x.t)
        and c.relrowsecurity
   );
  if v_falta is not null then
    raise exception '0055 poscondicion: tablas que faltan o sin RLS: %', v_falta;
  end if;

  if not exists (
    select 1 from pg_catalog.pg_index i
     where i.indexrelid = pg_catalog.to_regclass('public.proyecciones_viva_uniq')
       and i.indisunique
       and i.indpred is not null
  ) then
    raise exception '0055 poscondicion: falta el indice unico parcial proyecciones_viva_uniq';
  end if;

  select string_agg(x.t, ', ') into v_falta
    from unnest(array['proyecciones:foto_inmutable', 'proyeccion_filas:guardia_proyeccion', 'proyeccion_fila_anios:guardia_proyeccion',
                      'proyeccion_tiendas:guardia_proyeccion', 'proyeccion_crecimientos:guardia_proyeccion',
                      'proyeccion_fila_anios:historial_cambios', 'proyeccion_tiendas:historial_cambios',
                      'proyeccion_eventos:historial_inmutable', 'proyeccion_cambios:historial_inmutable',
                      'proyeccion_fotos_referencia:historial_inmutable']) as x(t)
   where not exists (
     select 1 from pg_catalog.pg_trigger tg
      where tg.tgrelid = pg_catalog.to_regclass('public.' || split_part(x.t, ':', 1))
        and tg.tgname = split_part(x.t, ':', 2)
        and not tg.tgisinternal
   );
  if v_falta is not null then
    raise exception '0055 poscondicion: faltan triggers: %', v_falta;
  end if;

  select pg_catalog.pg_get_constraintdef(c.oid) into v_def
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.proyecciones'::regclass and c.conname = 'proyecciones_estado_check';
  if v_def is distinct from 'CHECK ((estado = ANY (ARRAY[''en_trabajo''::text, ''cerrada''::text, ''archivada''::text])))' then
    raise exception '0055 poscondicion: proyecciones_estado_check cambio: %', v_def;
  end if;
  select pg_catalog.pg_get_constraintdef(c.oid) into v_def
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.aprobaciones_direccion'::regclass and c.conname = 'aprobaciones_direccion_estado_proyeccion_check';
  if v_def is distinct from 'CHECK ((estado_proyeccion = ANY (ARRAY[''en_trabajo''::text, ''cerrada''::text])))' then
    raise exception '0055 poscondicion: aprobaciones_direccion_estado_proyeccion_check cambio: %', v_def;
  end if;

  select string_agg(p.proname, ', ') into v_falta
    from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('aplicar_lote_proyeccion', 'devolver_cola_larga', 'aplicar_decision_mesa')
     and pg_catalog.strpos(p.prosrc, 'evento_id = v_evento') = 0;
  if v_falta is not null then
    raise exception '0055 poscondicion: no escriben evento_id: %', v_falta;
  end if;
  if (select count(*) from pg_catalog.pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and p.proname in ('tomar_foto_proyeccion', 'aprobar_direccion_con_foto', 'pasar_a_proyeccion_viva', 'revertir_paso_a_viva')) <> 4 then
    raise exception '0055 poscondicion: faltan funciones nuevas';
  end if;

  -- Privilegios de las funciones que crea o reescribe esta migración (seguridad, BAJO-2): ninguna la ejecutan anon ni authenticated (ni por
  -- PUBLIC), y el paso y su vuelta no los ejecuta ni service_role (solo el dueño, sin ruta). Se miran solo si los roles existen.
  select string_agg(r.rolname || ':' || p.proname, ', ' order by r.rolname, p.proname) into v_falta
    from pg_catalog.pg_proc p
    cross join pg_catalog.pg_roles r
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('tg_proyeccion_foto_inmutable', 'tg_proyeccion_hija_guardia', 'tg_proyeccion_cambios',
                       'tg_proyeccion_historial_inmutable', 'tg_proyeccion_fotos_sin_vaciado', 'tomar_foto_proyeccion',
                       'aprobar_direccion_con_foto', 'aplicar_lote_proyeccion', 'devolver_cola_larga', 'aplicar_decision_mesa',
                       'flujo_huella_base', 'pasar_a_proyeccion_viva', 'revertir_paso_a_viva')
     and r.rolname in ('anon', 'authenticated')
     and pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE');
  if v_falta is not null then
    raise exception '0055 poscondicion: anon o authenticated pueden ejecutar funciones de la 0055: %', v_falta;
  end if;
  select string_agg(p.proname, ', ' order by p.proname) into v_falta
    from pg_catalog.pg_proc p
    join pg_catalog.pg_roles r on r.rolname = 'service_role'
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('pasar_a_proyeccion_viva', 'revertir_paso_a_viva')
     and pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE');
  if v_falta is not null then
    raise exception '0055 poscondicion: service_role puede ejecutar el paso o su vuelta (solo el dueño): %', v_falta;
  end if;

  if not exists (select 1 from public.proyeccion_eventos e where e.tipo = 'paso_a_viva')
     and exists (select 1 from public.proyecciones x where x.es_viva or x.foto_motivo is not null) then
    raise exception '0055 poscondicion: sin paso ejecutado no puede haber viva ni fotos (la migracion no es inocua)';
  end if;
end
$$;

-- ===========================================================================================================================================
-- 13. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0055_proyeccion_viva', 'M7 07k E1 (07K1): una sola proyeccion viva (es_viva) y fotos inmutables (archivada + foto_motivo), referencias por (anio, mes), revision por transaccion, eventos y cambios; tomar_foto_proyeccion, aprobar_direccion_con_foto, pasar_a_proyeccion_viva y revertir_paso_a_viva (sin invocar); evento_id en aplicar_lote_proyeccion, devolver_cola_larga y aplicar_decision_mesa; flujo_huella_base con proyeccion_compras')
on conflict (nombre) do nothing;
