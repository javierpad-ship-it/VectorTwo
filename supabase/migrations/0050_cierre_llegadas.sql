-- 0050 · Cerrar o reprogramar llegadas vencidas sin mover stock (M8 · 08e; versión propuesta 0.24.0 · M8 e).
--
-- Ficha: docs/modulos/08e-cierre-de-llegadas.md (§2 conceptos, §3 modelo de datos, §3.4 qué se escribe al cerrar, §3.5 funciones, §6
-- invariantes I-E1 a I-E9 y reglas R-1 a R-25, §7 casos borde). Decisiones 246 a 256. Depende de 0000 (`tg_set_updated_at`,
-- `perfiles`), 0007 (`cargas_venta_stock`), 0025 (compras, líneas, entregas, repartos, recepciones, eventos, `compra_recalcular_estado`),
-- 0032 (embarques, paquetes, asignaciones, `compra_agrupador_eventos`, `agrupador_es_activa`, `compra_foto_entregas`,
-- `agrupador_foto_embarque`), 0035 (`migraciones_aplicadas`), 0036 (candados `for no key update` de embarques), 0038 (ingreso al stock
-- del embarque y del paquete, `periodo_ingreso`, `compras.numero_oc`) y 0049 (`guardar_linea`).
--
-- SE APLICA ANTES DEL CÓDIGO DE 08e y es INOCUA para el código desplegado (ficha §3.7): la tabla nueva nace vacía; las columnas nuevas son
-- nulas y nadie las escribe todavía; las funciones reemplazadas solo cambian de comportamiento si llegan las claves nuevas
-- (`registrar_recepciones`) o si existen recepciones de cierre o dirigidas (`quitar_recepcion`, `agrupador_mover_entregas`,
-- `guardar_linea`), que hasta el código de 08e no existen; `compra_foto` solo suma claves a las fotos de los eventos.
--
-- Qué hace (en este orden):
--   1. Tabla `compra_cierres_llegada` (un registro = un grupo cerrado: embarque, paquete o compra sin embarque) con su trigger de casi
--      inmutabilidad (solo admite la reversión, una vez, y el `set null` por borrado de perfil; rechaza delete y truncate, también para
--      service_role).
--   2. Columnas `compra_linea_recepciones.cierre_id` y `.entrega_id` (recepción DIRIGIDA) con el `check` «toda recepción de cierre es
--      dirigida», y `compra_eventos.causa`.
--   3. Ayudantes nuevos: `flujo_k_prima(p_hoy)` (gemela SQL de `kPrimaDe`) y `compra_mes_corto(date)` (rótulo «nov-2026» de los textos).
--   4. `create or replace` con la MISMA firma de `compra_foto`, `registrar_recepciones`, `quitar_recepcion` (0025),
--      `agrupador_mover_entregas` (0032) y `guardar_linea` (0049).
--   5. Funciones nuevas `cerrar_llegadas`, `deshacer_cierre_llegada` y `reprogramar_compra_suelta`.
--   6. RLS activo sin políticas en la tabla nueva, privilegios exactos y registro en `migraciones_aplicadas`.
--
-- QUÉ ES CERRAR (decisión 249): registrar como ya ingresado TODO el vencido de un grupo (unidades por ingresar con mes de ingreso <= k',
-- el último mes cerrado y publicado) SIN mover stock: una recepción `origen = 'cierre'` por cada parte vencida con pendiente, dirigida a su
-- asignación (embarque o paquete) o a la parte suelta de su entrega (compra sin embarque), en el MES DE LA ENTREGA (que es <= k': el flujo
-- la consume sin sumarla). No escribe ninguna tabla de stock ni fechas ni hitos del embarque (I-E2); la única fecha que puede escribir es
-- el ingreso propio de un paquete que no lo tenía, en el MISMO mes (§3.4 d). Se deshace entero, con motivo, y deja auditoría.
-- QUÉ ES REPROGRAMAR una compra sin embarque: mover sus partes sueltas vencidas a un mes posterior a k' (los embarques y paquetes se
-- reprograman con `aplicar_movimiento_agrupador`, sin cambios aquí).
--
-- Idempotente: `create table if not exists`, `add column if not exists` (con su `check` dentro: si la columna existe se omite la
-- cláusula entera), `create index if not exists`, `create or replace function`, `create or replace trigger`, `revoke`/`grant`/`comment`
-- repetibles y el registro final con `on conflict do nothing`. Sin `do $$ ... $$`. Sin `drop`, `delete`, `update` ni `truncate` A NIVEL DE
-- MIGRACIÓN (dentro de las funciones sí: es su trabajo). Sin relleno: las recepciones existentes quedan sin dirigir (heredadas, FIFO).
--
-- Seguridad: RLS activo y SIN políticas (solo el backend con `service_role`); `revoke all` a public, anon, authenticated y service_role y
-- luego el `grant` exacto (`select, insert, update`: el trigger limita qué `update` pasa). Funciones `security invoker`, `search_path`
-- vacío, todo calificado, sin SQL dinámico, `execute` solo para `service_role`. Las funciones NO comprueban el rol de la persona: lo hacen
-- los guards de las rutas (`requirePlanner` para cerrar y deshacer, `requireUser` para reprogramar; ficha §4.2).
--
-- Convenciones de las funciones (0032, 0038): `returns jsonb`, `{ ok: true, ... }` o `{ ok: false, motivo }`; `p_actor = { perfil_id,
-- nombre }`. Orden global de candados (08b §2.9): embarques (`for no key update`, por id) -> compras (`for update`, por id). Las que
-- rechazan DESPUÉS de escribir (`cerrar_llegadas`, `reprogramar_compra_suelta`) lanzan SQLSTATE `AG001` (mensaje = motivo), lo atrapa su
-- bloque `exception`, que deshace todo lo escrito por la llamada y devuelve `{ ok: false, motivo }`. Un plan mal armado (TypeScript y la
-- base discrepan) se lanza con `AG002` y NO se atrapa: llega a la API como un fallo y se ve.
--
-- Los cuerpos de las funciones van sin comentarios `--` (se aplican con `execute_sql` y el SQL Editor de Supabase los parsea mal dentro
-- de `$$`): lo que hay que saber de cada una está aquí, encima. Todos los identificadores miden <= 63 caracteres.
--
-- Desvíos respecto de la ficha (menores; los explica cada sección): (1) `flujo_k_prima` lleva un parámetro opcional `p_hoy date default
-- null` (nulo = hoy en Lima) para poder probar R-17 sin mover el reloj; `flujo_k_prima()` sin argumentos sigue valiendo; (2) ayudante
-- nuevo `compra_mes_corto(date)` para no repetir en tres funciones el rótulo «nov-2026»; (3) el índice de `created_at` de la tabla nueva
-- es completo y descendente, no parcial: «Cerradas en los últimos 60 días» lista también las deshechas; (4) en `p_plan.grupos` la
-- revisión del embarque va siempre en `revision_embarque` (embarque y paquete) y `grupo` de cada recepción es el ÍNDICE (desde 0) del
-- grupo en `p_plan.grupos`; `recibida_periodo` y `fecha_recepcion` de cada recepción son opcionales (la base los calcula: mes de la
-- entrega y su último día; si vienen y no coinciden, `AG002`); `fijar_paquete` del plan se ignora (lo decide la base: se fija si el
-- paquete no tiene ingreso propio); (5) `reprogramar_compra_suelta` suma los motivos `no_encontrada`, `no_vencida` (un movimiento desde
-- una entrega > k'), `periodo_cambio` (si el plan trae `k_prima` y ya no es el vigente, o no hay mes publicado) y `sin_vencido`
-- (sin movimientos); (6) `cerrar_llegadas` suma `no_encontrado` (embarque o paquete inexistente), `no_editable` (paquete no abierto) y
-- `conflicto_reintentar` (choque de unicidad, p. ej. un `lote_id` repetido en un cierre individual).

-- ===========================================================================================================================================
-- 1. `compra_cierres_llegada` (ficha §3.1)
-- ===========================================================================================================================================
-- Un registro = un grupo cerrado. `tipo` (zod `TIPOS_CIERRE`): embarque | paquete | compra, sin `check` de catálogo (como el resto de M8);
-- la estructura sí: exactamente uno de embarque o compra, y paquete solo con su embarque.
--   * `lote_id`: el mismo para todos los cierres de un «Cerrar seleccionados»; en un cierre individual es igual a su `id`. Sin FK.
--   * `k_prima`: el k' con que se cerró (historial; un cierre sigue valiendo si k' avanza).
--   * `unidades`: lo cerrado; 0 solo al marcar recibido un embarque vencido sin nada por ingresar (§3.4 c).
--   * `compras`: [{ compra_id, numero, revision_nueva, unidades }] de las compras que recibieron recepciones de este cierre.
--   * `estado_embarque_antes` / `_despues`: solo en embarque y paquete; deshacer devuelve el estado.
--   * `paquete_ingreso_fijado`: la fecha que el cierre fijó como ingreso propio de un paquete que no lo tenía (informativo; deshacer no la
--     suelta, decisión 255).
--   * `perfil_id`, `revertido_por_id`: `set null` si se borra el perfil (decisión 60); el nombre queda en `usuario_nombre` /
--     `revertido_por_nombre`.
--   * Reversión: `revertido_at`, `revertido_por_*` y `motivo_reversion` se llenan UNA vez y juntos (los `check` y el trigger lo exigen).
-- Por qué tabla y no solo eventos (§3.1): deshacer actúa sobre «este cierre» entero (varias compras y recepciones), necesita el estado
-- anterior del embarque y negarse si ya se deshizo; «Cerradas recientemente» se lee de aquí en una consulta.
create table if not exists public.compra_cierres_llegada (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null,
  tipo text not null,
  embarque_id uuid
    constraint compra_cierres_llegada_embarque_id_fkey
      references public.compra_embarques(id) on delete restrict,
  paquete_id uuid
    constraint compra_cierres_llegada_paquete_id_fkey
      references public.compra_paquetes(id) on delete restrict,
  compra_id uuid
    constraint compra_cierres_llegada_compra_id_fkey
      references public.compras(id) on delete restrict,
  k_prima date not null
    constraint compra_cierres_llegada_k_prima_dia1_check
      check (extract(day from k_prima) = 1),
  unidades integer not null
    constraint compra_cierres_llegada_unidades_check
      check (unidades >= 0),
  compras jsonb not null default '[]'::jsonb
    constraint compra_cierres_llegada_compras_check
      check (jsonb_typeof(compras) = 'array'),
  estado_embarque_antes text,
  estado_embarque_despues text,
  paquete_ingreso_fijado date,
  nota text
    constraint compra_cierres_llegada_nota_len_check
      check (nota is null or char_length(nota) <= 200),
  perfil_id uuid
    constraint compra_cierres_llegada_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null,
  revertido_at timestamptz,
  revertido_por_id uuid
    constraint compra_cierres_llegada_revertido_por_id_fkey
      references public.perfiles(id) on delete set null,
  revertido_por_nombre text,
  motivo_reversion text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compra_cierres_llegada_objeto_check
    check (num_nonnulls(embarque_id, compra_id) = 1),
  constraint compra_cierres_llegada_paquete_check
    check (paquete_id is null or embarque_id is not null),
  -- `coalesce`: un `check` que da NULL pasa; sin él, revertir sin motivo (o sin nombre del autor) se colaría.
  constraint compra_cierres_llegada_motivo_reversion_check
    check (revertido_at is null
           or (char_length(btrim(coalesce(motivo_reversion, ''))) between 1 and 300 and revertido_por_nombre is not null)),
  constraint compra_cierres_llegada_revertido_check
    check (revertido_at is not null or (revertido_por_id is null and revertido_por_nombre is null and motivo_reversion is null))
);

-- `lote_id`: deshacer y el historial agrupan por lote. Las FK llevan índice (advisor `unindexed_foreign_keys`; el `set null` de perfiles
-- y el `restrict` de embarques, paquetes y compras buscan por ellas). `created_at desc`: «Cerradas en los últimos 60 días» (se lee toda
-- la ventana; la pantalla muestra hasta 1000 y avisa si hay más), que incluye las deshechas: por eso es completo y no parcial (desvío 3).
create index if not exists compra_cierres_llegada_lote_id_idx on public.compra_cierres_llegada (lote_id);
create index if not exists compra_cierres_llegada_embarque_id_idx on public.compra_cierres_llegada (embarque_id);
create index if not exists compra_cierres_llegada_paquete_id_idx on public.compra_cierres_llegada (paquete_id);
create index if not exists compra_cierres_llegada_compra_id_idx on public.compra_cierres_llegada (compra_id);
create index if not exists compra_cierres_llegada_perfil_id_idx on public.compra_cierres_llegada (perfil_id);
create index if not exists compra_cierres_llegada_revertido_por_id_idx on public.compra_cierres_llegada (revertido_por_id);
create index if not exists compra_cierres_llegada_created_at_idx on public.compra_cierres_llegada (created_at desc);

create or replace trigger set_updated_at before update on public.compra_cierres_llegada
  for each row execute function public.tg_set_updated_at();

comment on table public.compra_cierres_llegada is
  'M8 08e: un registro por grupo cerrado sin mover stock (embarque, paquete o compra sin embarque). lote_id agrupa un Cerrar seleccionados (en uno individual = id). Sus recepciones (origen cierre) apuntan aqui con cierre_id. Casi inmutable: tg_compra_cierre_llegada_inmutable solo admite la reversion unica (revertido_at, revertido_por_*, motivo_reversion) y el set null de perfil_id / revertido_por_id por borrado de perfil; rechaza delete y truncate, tambien para service_role. La escriben solo cerrar_llegadas y deshacer_cierre_llegada.';
comment on column public.compra_cierres_llegada.tipo is
  'Catalogo en zod (TIPOS_CIERRE): embarque | paquete | compra.';
comment on column public.compra_cierres_llegada.lote_id is
  'Mismo valor para todos los cierres de un Cerrar seleccionados; en un cierre individual, igual a su id. Sin FK: identifica la operacion.';
comment on column public.compra_cierres_llegada.k_prima is
  'k prima (ultimo mes cerrado y publicado, flujo_k_prima) con que se cerro. Historial: el cierre sigue valiendo si k prima avanza.';
comment on column public.compra_cierres_llegada.compras is
  '[{ compra_id, numero, revision_nueva, unidades }] de las compras que recibieron recepciones de este cierre.';
comment on column public.compra_cierres_llegada.estado_embarque_antes is
  'Estado del embarque antes del cierre (solo embarque y paquete). Deshacer lo devuelve si el cierre lo paso a recibido.';
comment on column public.compra_cierres_llegada.paquete_ingreso_fijado is
  'Solo paquete (decision 255): ingreso propio que el cierre fijo a un paquete que no lo tenia (la fecha efectiva que ya tenia, mismo mes). Informativo; deshacer no la suelta.';

-- -------------------------------------------------------------------------------------------------------------------------------------------
-- Trigger de casi inmutabilidad (I-E7). Patrón de `tg_compra_embarque_validacion_inmutable` (0048). Rechaza DELETE, TRUNCATE (por sentencia:
-- uno por fila no lo cubre) y todo UPDATE salvo:
--   (a) LA REVERSIÓN, una sola vez: la fila no estaba revertida (`revertido_at`, `revertido_por_*` y `motivo_reversion` nulos), queda con
--       `revertido_at` lleno y no cambia ninguna otra columna (salvo esas, y `updated_at`). Una segunda reversión falla.
--   (b) EL BORRADO DE UN PERFIL: la FK `on delete set null` pone `perfil_id` o `revertido_por_id` en nulo; no cambia nada más (salvo
--       `updated_at`) y al menos una pasa de un valor a nulo.
-- `updated_at` se excluye porque lo mueve `set_updated_at`, que corre DESPUÉS (`compra_cierres_llegada_inmutable` < `set_updated_at` en
-- orden alfabético). Vale para `service_role` y para el dueño. SQLSTATE `restrict_violation`.
create or replace function public.tg_compra_cierre_llegada_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.revertido_at is null and old.revertido_por_id is null and old.revertido_por_nombre is null and old.motivo_reversion is null
       and new.revertido_at is not null
       and (to_jsonb(new) - array['revertido_at', 'revertido_por_id', 'revertido_por_nombre', 'motivo_reversion', 'updated_at'])
         = (to_jsonb(old) - array['revertido_at', 'revertido_por_id', 'revertido_por_nombre', 'motivo_reversion', 'updated_at']) then
      return new;
    end if;
    if (to_jsonb(new) - array['perfil_id', 'revertido_por_id', 'updated_at'])
         = (to_jsonb(old) - array['perfil_id', 'revertido_por_id', 'updated_at'])
       and (new.perfil_id is null or new.perfil_id = old.perfil_id)
       and (new.revertido_por_id is null or new.revertido_por_id = old.revertido_por_id)
       and (new.perfil_id is distinct from old.perfil_id or new.revertido_por_id is distinct from old.revertido_por_id) then
      return new;
    end if;
  end if;
  raise exception '% es un registro casi inmutable: solo admite deshacer un cierre (una vez) y el set null por borrado de perfil', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_compra_cierre_llegada_inmutable() from public, anon, authenticated;
grant execute on function public.tg_compra_cierre_llegada_inmutable() to service_role;

comment on function public.tg_compra_cierre_llegada_inmutable() is
  'M8 08e: trigger de compra_cierres_llegada. Rechaza delete, truncate y todo update salvo (a) la reversion unica (revertido_at, revertido_por_id, revertido_por_nombre, motivo_reversion) y (b) poner perfil_id o revertido_por_id en NULL (FK set null al borrar un perfil). Vale tambien para service_role.';

create or replace trigger compra_cierres_llegada_inmutable
  before update or delete on public.compra_cierres_llegada
  for each row execute function public.tg_compra_cierre_llegada_inmutable();
create or replace trigger compra_cierres_llegada_sin_vaciado
  before truncate on public.compra_cierres_llegada
  for each statement execute function public.tg_compra_cierre_llegada_inmutable();

-- ===========================================================================================================================================
-- 2. Columnas nuevas (aditivas, nulas, sin relleno; ficha §3.2)
-- ===========================================================================================================================================
-- RECEPCIÓN DIRIGIDA: dice a qué parte de una entrega pertenece. `entrega_id` sola = la parte SUELTA (sin embarque) de esa entrega;
-- `entrega_id` + `asignacion_id` (0032) = esa asignación, que debe ser de esa entrega (I-E4, lo comprueba `registrar_recepciones`). Las
-- heredadas (`manual`, `sugerencia`, `importada`) no son dirigidas y siguen el FIFO de hoy. `on delete restrict` en las dos FK: una
-- entrega con recepciones dirigidas no se borra (las guardas de `guardar_linea` y `agrupador_mover_entregas` lo evitan antes; si algo lo
-- intentara, la transacción falla entera en vez de dejar una recepción huérfana). El `check` va en la misma sentencia que `cierre_id`:
-- `add column if not exists` omite la cláusula entera si la columna ya existe, así que repetir no falla.
alter table public.compra_linea_recepciones
  add column if not exists entrega_id uuid
    constraint compra_linea_recepciones_entrega_id_fkey
      references public.compra_linea_entregas(id) on delete restrict,
  add column if not exists cierre_id uuid
    constraint compra_linea_recepciones_cierre_id_fkey
      references public.compra_cierres_llegada(id) on delete restrict
    constraint compra_linea_recepciones_cierre_dirigida_check
      check (cierre_id is null or entrega_id is not null);

create index if not exists compra_linea_recepciones_entrega_id_idx on public.compra_linea_recepciones (entrega_id);
create index if not exists compra_linea_recepciones_cierre_id_idx on public.compra_linea_recepciones (cierre_id);

comment on column public.compra_linea_recepciones.entrega_id is
  'M8 08e: entrega a la que se dirige la recepcion (recepcion dirigida). Sola = la parte suelta (sin embarque) de esa entrega; con asignacion_id, esa asignacion (que debe ser de esta entrega). Nula en las heredadas (FIFO al leer). Restrict: una entrega con recepciones dirigidas no se borra.';
comment on column public.compra_linea_recepciones.cierre_id is
  'M8 08e: cierre sin mover stock (compra_cierres_llegada) que escribio esta recepcion (origen cierre). Toda recepcion de cierre es dirigida (check). No se quita suelta: se deshace el cierre entero (quitar_recepcion responde recepcion_de_cierre).';
comment on column public.compra_linea_recepciones.asignacion_id is
  'M8 08b-2 / 08e: asignacion (entrega x embarque x paquete) a la que se dirige esta recepcion; desde 08e la llenan los cierres de embarque y de paquete (con entrega_id = asignacion.entrega_id).';

-- `compra_eventos.causa` (zod `CAUSAS_FECHA`, sin `check` de catálogo): la escribe `reprogramar_compra_suelta` (los embarques ya la guardan
-- en `compra_agrupador_eventos.causa`, 0038). Una columna nueva no dispara el trigger de inmutabilidad (compara la fila entera).
alter table public.compra_eventos
  add column if not exists causa text
    constraint compra_eventos_causa_len_check
      check (causa is null or char_length(causa) <= 40);

comment on column public.compra_eventos.causa is
  'M8 08e: causa de una reprogramacion de entregas sueltas (reprogramar_suelta): catalogo CAUSAS_FECHA en zod. Nula en los demas eventos.';

-- ===========================================================================================================================================
-- 3. Ayudantes de solo lectura
-- ===========================================================================================================================================
-- 3.1 `flujo_k_prima(p_hoy)` (ficha §3.5, I-E8, R-17): k' = el mayor `periodo` de `cargas_venta_stock` con `estado = 'publicada'` y
-- anterior al primer día del mes de HOY en `America/Lima`; nulo si no hay. Es la regla de `hastaPorDefecto(meses publicados, hoyLima())`
-- (src/lib/curvas/anios.ts): «el último mes publicado que además está cerrado». `p_hoy` (desvío 1) sustituye a hoy para las pruebas; nulo
-- = hoy en Lima. `stable` (lee `now()`).
create or replace function public.flujo_k_prima(p_hoy date default null)
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select max(c.periodo)
  from public.cargas_venta_stock c
  where c.estado = 'publicada'
    and c.periodo < date_trunc('month', coalesce(p_hoy, (now() at time zone 'America/Lima')::date))::date;
$$;

revoke execute on function public.flujo_k_prima(date) from public, anon, authenticated;
grant execute on function public.flujo_k_prima(date) to service_role;

comment on function public.flujo_k_prima(date) is
  'M8 08e (I-E8): k prima = mayor periodo publicado en cargas_venta_stock anterior al mes de hoy en America/Lima (p_hoy nulo) o de p_hoy; nulo si no hay. Misma regla que hastaPorDefecto / kPrimaDe en TypeScript. Solo lectura. Solo service_role.';

-- 3.2 `compra_mes_corto(d)` (desvío 2): «nov-2026», con los meses cortos de es-PE de `MESES_CORTOS` («set» para septiembre), el mismo
-- rótulo que arma `embarque_validar` (0048) en línea. Lo usan los textos de los eventos y las notas de las recepciones de cierre.
create or replace function public.compra_mes_corto(p_mes date)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select (array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'])[extract(month from p_mes)::integer]
         || '-' || extract(year from p_mes)::integer::text;
$$;

revoke execute on function public.compra_mes_corto(date) from public, anon, authenticated;
grant execute on function public.compra_mes_corto(date) to service_role;

comment on function public.compra_mes_corto(date) is
  'M8 08e: rotulo corto de un mes (nov-2026; set para septiembre, como MESES_CORTOS de es-PE) para los textos de eventos y notas. Solo service_role.';

-- ===========================================================================================================================================
-- 4. Funciones de 0025, 0032 y 0049 que se reemplazan (misma firma)
-- ===========================================================================================================================================
-- 4.1 `compra_foto` (0025): suma `entrega_id`, `asignacion_id` y `cierre_id` a cada recepción de la foto. Las claves que ya existían
-- conservan nombre y forma (el `despues` de un evento sigue coincidiendo con el `antes` del siguiente).
create or replace function public.compra_foto(p_compra uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'estado', c.estado,
    'revision', c.revision,
    'saldo_cerrado', (c.estado = 'recibida' and c.cancelada_at is not null),
    'lineas', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'id', l.id,
                  'unidades', l.unidades,
                  'unidades_recibidas', l.unidades_recibidas,
                  'unidades_canceladas', l.unidades_canceladas)
                order by l.created_at, l.id)
         from public.compra_lineas l
         where l.compra_id = c.id),
      '[]'::jsonb),
    'recepciones', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'id', r.id,
                  'linea_id', r.linea_id,
                  'recibida_periodo', r.recibida_periodo,
                  'unidades', r.unidades,
                  'fecha_recepcion', r.fecha_recepcion,
                  'origen', r.origen,
                  'entrega_id', r.entrega_id,
                  'asignacion_id', r.asignacion_id,
                  'cierre_id', r.cierre_id)
                order by r.recibida_periodo, r.created_at, r.id)
         from public.compra_linea_recepciones r
         join public.compra_lineas l on l.id = r.linea_id
         where l.compra_id = c.id),
      '[]'::jsonb)
  )
  from public.compras c
  where c.id = p_compra;
$$;

revoke execute on function public.compra_foto(uuid) from public, anon, authenticated;
grant execute on function public.compra_foto(uuid) to service_role;

comment on function public.compra_foto(uuid) is
  'M8 0.13.0 + 08e (0050): instantanea de una compra (estado, revision, saldo cerrado, lineas con recibidas y canceladas, recepciones con entrega_id, asignacion_id y cierre_id) para los campos antes y despues de compra_eventos. Solo lectura. Solo service_role.';

-- 4.2 `registrar_recepciones` (0025): igual que hoy, más claves OPCIONALES en cada recepción de `p_recepciones`:
--   `entrega_id`, `asignacion_id`, `cierre_id`. Reglas nuevas (todas antes de escribir, motivo `no_pertenece`):
--     * `entrega_id` es una entrega de la línea de la recepción;
--     * `asignacion_id` exige `entrega_id` y que `asignacion.entrega_id = entrega_id` (I-E4);
--     * `cierre_id` exige `entrega_id` y un cierre existente sin revertir; con `cierre_id` el `origen` se FUERZA a `cierre`, y
--       `origen = 'cierre'` sin `cierre_id` se rechaza.
--   Y `excede_pendiente`, además del de hoy (recibidas + nuevas > unidades de la línea), si con las nuevas: Σ recepciones de una asignación
--   > sus unidades (I-E4); Σ dirigidas a una entrega > sus unidades; o Σ dirigidas a la parte suelta de una entrega > unidades de la entrega
--   - Σ de sus asignaciones (I-E5). Se comprueba ANTES de insertar (con lo ya guardado más lo nuevo): sin subtransacción.
--   Defensa en profundidad (decisión 253, hallazgo de seguridad de 08e): una recepción SIN `cierre_id` con `recibida_periodo <= k'`
--   (`flujo_k_prima()`, el mes ya está en el stock publicado) se rechaza con `mes_cerrado_usar_cierre`, el mismo código que devuelve la
--   ruta «Confirmar ingreso» (409) antes de llamar: si `k'` avanza entre esa comprobación en TS y esta llamada (se publica un mes), o si
--   alguien llamara la función por otro camino, no entra un ingreso por línea en un mes cerrado (contaría dos veces lo que ya está en el
--   stock). Lo vencido se cierra por embarque o por compra (`cerrar_llegadas`, cuyas recepciones traen `cierre_id` y sí pasan). Sin mes
--   publicado (`k'` nulo) la comparación es nula y no rechaza nada. Va después de las validaciones de hoy (mismo orden que el servicio:
--   primero `validarRecepciones`, después el mes cerrado) y antes de escribir. `importar_compra` no pasa por aquí (inserta sus heredadas
--   directamente), así que el importador no cambia.
--   Evento: si TODAS las recepciones traen `cierre_id`, `cerrar_llegada` con el resumen «300 u cerradas en nov-2026»; si no, `recibir`
--   como hoy. La ruta «Confirmar ingreso» nunca manda las claves nuevas (su zod es estricto): su comportamiento no cambia.
create or replace function public.registrar_recepciones(
  p_compra uuid,
  p_revision integer,
  p_recepciones jsonb,
  p_actor jsonb,
  p_motivo text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compra public.compras%rowtype;
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_antes jsonb;
  v_estado text;
  v_revision integer;
  v_ids uuid[];
  v_lineas uuid[];
  v_total bigint;
  v_cierre boolean;
  v_meses text;
begin
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_compra.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_compra.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_compra.estado = 'borrador' then
    return jsonb_build_object('ok', false, 'motivo', 'no_confirmada');
  end if;
  if p_recepciones is null
     or jsonb_typeof(p_recepciones) <> 'array'
     or jsonb_array_length(p_recepciones) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sin_recepciones');
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_recepciones) as r(linea_id uuid)
    where not exists (
      select 1 from public.compra_lineas l where l.id = r.linea_id and l.compra_id = p_compra
    )
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_recepciones) as r(linea_id uuid, entrega_id uuid, asignacion_id uuid, cierre_id uuid, origen text)
    where (r.entrega_id is not null
           and not exists (select 1 from public.compra_linea_entregas e where e.id = r.entrega_id and e.linea_id = r.linea_id))
       or (r.asignacion_id is not null
           and (r.entrega_id is null
                or not exists (select 1 from public.compra_entrega_asignaciones a where a.id = r.asignacion_id and a.entrega_id = r.entrega_id)))
       or (r.cierre_id is not null
           and (r.entrega_id is null
                or not exists (select 1 from public.compra_cierres_llegada k where k.id = r.cierre_id and k.revertido_at is null)))
       or (r.cierre_id is null and r.origen = 'cierre')
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_recepciones) as r(recibida_periodo date)
    where r.recibida_periodo < date_trunc('month', v_compra.fecha_compra)::date
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'recepcion_antes_de_compra');
  end if;

  if exists (
    select 1
    from public.compra_lineas l
    join (
      select r.linea_id, sum(r.unidades) as nuevas
      from jsonb_to_recordset(p_recepciones) as r(linea_id uuid, unidades integer)
      group by r.linea_id
    ) n on n.linea_id = l.id
    where l.unidades_recibidas + n.nuevas > l.unidades
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'excede_pendiente');
  end if;

  if exists (
    select 1
    from (
      select r.asignacion_id, sum(r.unidades) as nuevas
      from jsonb_to_recordset(p_recepciones) as r(asignacion_id uuid, unidades integer)
      where r.asignacion_id is not null
      group by r.asignacion_id
    ) x
    join public.compra_entrega_asignaciones a on a.id = x.asignacion_id
    where coalesce((select sum(cr.unidades) from public.compra_linea_recepciones cr where cr.asignacion_id = a.id), 0) + x.nuevas > a.unidades
  ) or exists (
    select 1
    from (
      select r.entrega_id,
             sum(r.unidades) as nuevas,
             coalesce(sum(r.unidades) filter (where r.asignacion_id is null), 0) as sueltas
      from jsonb_to_recordset(p_recepciones) as r(entrega_id uuid, asignacion_id uuid, unidades integer)
      where r.entrega_id is not null
      group by r.entrega_id
    ) x
    join public.compra_linea_entregas e on e.id = x.entrega_id
    where coalesce((select sum(cr.unidades) from public.compra_linea_recepciones cr where cr.entrega_id = e.id), 0) + x.nuevas > e.unidades
       or (x.sueltas > 0
           and coalesce((select sum(cr.unidades) from public.compra_linea_recepciones cr
                          where cr.entrega_id = e.id and cr.asignacion_id is null), 0) + x.sueltas
               > e.unidades - coalesce((select sum(a.unidades) from public.compra_entrega_asignaciones a where a.entrega_id = e.id), 0))
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'excede_pendiente');
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_recepciones) as r(recibida_periodo date, cierre_id uuid)
    where r.cierre_id is null
      and r.recibida_periodo <= public.flujo_k_prima()
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'mes_cerrado_usar_cierre');
  end if;

  v_cierre := not exists (
    select 1 from jsonb_to_recordset(p_recepciones) as r(cierre_id uuid) where r.cierre_id is null
  );

  v_antes := public.compra_foto(p_compra);

  with ins as (
    insert into public.compra_linea_recepciones
      (linea_id, recibida_periodo, unidades, fecha_recepcion, origen, perfil_id, usuario_nombre, nota, entrega_id, asignacion_id, cierre_id)
    select r.linea_id, r.recibida_periodo, r.unidades, r.fecha_recepcion,
           case when r.cierre_id is not null then 'cierre' else coalesce(r.origen, 'manual') end,
           v_perfil, v_nombre, r.nota, r.entrega_id, r.asignacion_id, r.cierre_id
    from jsonb_to_recordset(p_recepciones) as r(
      linea_id uuid, recibida_periodo date, unidades integer, fecha_recepcion date, nota text, origen text,
      entrega_id uuid, asignacion_id uuid, cierre_id uuid
    )
    returning id, linea_id, unidades
  )
  select array_agg(ins.id), array_agg(distinct ins.linea_id), sum(ins.unidades)
  into v_ids, v_lineas, v_total
  from ins;

  if v_cierre then
    select string_agg(public.compra_mes_corto(m.mes), ', ' order by m.mes)
      into v_meses
      from (select distinct r.recibida_periodo as mes from jsonb_to_recordset(p_recepciones) as r(recibida_periodo date)) m;
    if position(', ' in v_meses) > 0 then
      v_meses := regexp_replace(v_meses, ', ([^,]*)$', ' y \1');
    end if;
  end if;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    case when array_length(v_lineas, 1) = 1 then v_lineas[1] else null end,
    case when v_cierre then 'cerrar_llegada' else 'recibir' end,
    v_antes,
    public.compra_foto(p_compra),
    left(nullif(btrim(p_motivo), ''), 300),
    left(case when v_cierre
              then format('%s u cerradas en %s', v_total, v_meses)
              else format('Ingreso confirmado: %s u en %s recepcion(es)', v_total, array_length(v_ids, 1)) end, 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'revision', v_revision,
    'estado', v_estado,
    'recepcion_ids', to_jsonb(v_ids)
  );
end;
$$;

revoke execute on function public.registrar_recepciones(uuid, integer, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.registrar_recepciones(uuid, integer, jsonb, jsonb, text) to service_role;

comment on function public.registrar_recepciones(uuid, integer, jsonb, jsonb, text) is
  'M8 0.13.0 + 08e (0050): confirmar ingreso (recepciones) de una o varias lineas de una compra, en una transaccion. Bloquea la compra, compara revision, comprueba pertenencia, mes de la compra y excedente, inserta, recalcula estado y deja el evento recibir. Desde 08e acepta por recepcion entrega_id, asignacion_id y cierre_id (recepcion dirigida; no_pertenece si no cuadran; origen cierre forzado con cierre_id), comprueba I-E4 e I-E5 (excede_pendiente), rechaza con mes_cerrado_usar_cierre una recepcion sin cierre_id en un mes <= flujo_k_prima() (lo vencido se cierra con cerrar_llegadas) y, si todas traen cierre_id, deja el evento cerrar_llegada. Devuelve ok o un motivo. Solo service_role.';

-- 4.3 `quitar_recepcion` (0025): igual que hoy, más `recepcion_de_cierre` si la recepción tiene `cierre_id` (una recepción de cierre no se
-- quita suelta: se deshace el cierre entero, decisión 250). Va después de `no_pertenece`, antes de escribir.
create or replace function public.quitar_recepcion(
  p_compra uuid,
  p_recepcion uuid,
  p_revision integer,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compra public.compras%rowtype;
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_rec public.compra_linea_recepciones%rowtype;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_compra.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_compra.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;

  select r.* into v_rec
  from public.compra_linea_recepciones r
  join public.compra_lineas l on l.id = r.linea_id
  where r.id = p_recepcion and l.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
  end if;
  if v_rec.cierre_id is not null then
    return jsonb_build_object('ok', false, 'motivo', 'recepcion_de_cierre');
  end if;

  v_antes := public.compra_foto(p_compra);

  delete from public.compra_linea_recepciones where id = p_recepcion;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    v_rec.linea_id,
    'quitar_recepcion',
    v_antes,
    public.compra_foto(p_compra),
    null,
    format('Ingreso quitado: %s u de %s', v_rec.unidades, to_char(v_rec.recibida_periodo, 'YYYY-MM')),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'revision', v_revision,
    'estado', v_estado
  );
end;
$$;

revoke execute on function public.quitar_recepcion(uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.quitar_recepcion(uuid, uuid, integer, jsonb) to service_role;

comment on function public.quitar_recepcion(uuid, uuid, integer, jsonb) is
  'M8 0.13.0 + 08e (0050): quita una recepcion en una transaccion (bloquea la compra, compara revision, comprueba pertenencia, recalcula estado, deja el evento quitar_recepcion con la foto completa). Con saldo cerrado devuelve las unidades a lo cancelado; sin recepciones la compra pasa a cancelada. Una recepcion de cierre (cierre_id) no se quita: recepcion_de_cierre (se deshace el cierre entero). Solo service_role.';

-- 4.4 `agrupador_mover_entregas` (0032): igual que hoy, más: al sacar unidades SIN asignación de una entrega, lo libre resta también las
-- recepciones dirigidas a su parte suelta (`excede_entrega`; I-E5). Así no se asigna a un embarque ni se reprograma una parte suelta ya
-- cerrada. La guarda de lo vinculado a una asignación (`asignacion_con_recepciones`) ya existía y no cambia. Una entrega que se vacía no
-- puede tener recepciones dirigidas (su parte suelta cerrada no sale y sus asignaciones con recepciones no se mueven), así que el `delete`
-- de la entrega nunca choca con la FK `restrict` de `entrega_id`.
create or replace function public.agrupador_mover_entregas(
  p_movimientos jsonb,
  p_repartos jsonb default '[]'::jsonb,
  p_actor jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(p_actor ->> 'nombre', '');
  v_m jsonb;
  v_asig uuid;
  v_entrega_id uuid;
  v_unidades integer;
  v_periodo date;
  v_emb uuid;
  v_paq uuid;
  v_e public.compra_linea_entregas%rowtype;
  v_d public.compra_linea_entregas%rowtype;
  v_r public.compra_entrega_asignaciones%rowtype;
  v_o public.compra_entrega_asignaciones%rowtype;
  v_hay_o boolean;
  v_cambia boolean;
  v_libres integer;
  v_vinc integer;
  v_pq_emb uuid;
  v_pq_estado text;
  v_destino uuid[] := '{}'::uuid[];
  v_nuevo uuid;
  v_rep jsonb;
  v_ent_id uuid;
begin
  for v_m in select x.value from jsonb_array_elements(coalesce(p_movimientos, '[]'::jsonb)) as x(value) loop
    v_asig := nullif(v_m ->> 'asignacion_id', '')::uuid;
    v_entrega_id := (v_m ->> 'entrega_id')::uuid;
    v_unidades := (v_m ->> 'unidades')::integer;
    v_periodo := (left(v_m -> 'destino' ->> 'periodo', 7) || '-01')::date;
    v_emb := nullif(v_m -> 'destino' ->> 'embarque_id', '')::uuid;
    v_paq := nullif(v_m -> 'destino' ->> 'paquete_id', '')::uuid;

    if v_unidades is null or v_unidades <= 0 then
      raise exception 'plan invalido: unidades del movimiento' using errcode = 'AG002';
    end if;
    if v_paq is not null and v_emb is null then
      raise exception 'plan invalido: paquete sin embarque' using errcode = 'AG002';
    end if;

    select * into v_e from public.compra_linea_entregas where id = v_entrega_id;
    if not found or v_e.linea_id is distinct from (v_m ->> 'linea_id')::uuid then
      raise exception 'no_pertenece' using errcode = 'AG001';
    end if;
    if v_e.unidades < v_unidades then
      raise exception 'excede_entrega' using errcode = 'AG001';
    end if;

    if v_paq is not null then
      select p.embarque_id, p.estado into v_pq_emb, v_pq_estado from public.compra_paquetes p where p.id = v_paq;
      if not found then
        raise exception 'no_pertenece' using errcode = 'AG001';
      end if;
      if v_pq_emb <> v_emb then
        raise exception 'paquete_de_otro_embarque' using errcode = 'AG001';
      end if;
      if v_pq_estado <> 'abierto' then
        raise exception 'no_editable' using errcode = 'AG001';
      end if;
    end if;

    if v_asig is not null then
      select * into v_r from public.compra_entrega_asignaciones where id = v_asig;
      if not found or v_r.entrega_id <> v_e.id then
        raise exception 'no_pertenece' using errcode = 'AG001';
      end if;
      if v_r.unidades < v_unidades then
        raise exception 'excede_entrega' using errcode = 'AG001';
      end if;
    else
      select v_e.unidades - coalesce(sum(a.unidades), 0)
             - (select coalesce(sum(cr.unidades), 0)
                  from public.compra_linea_recepciones cr
                 where cr.entrega_id = v_e.id and cr.asignacion_id is null)
        into v_libres
        from public.compra_entrega_asignaciones a
       where a.entrega_id = v_e.id;
      if v_libres < v_unidades then
        raise exception 'excede_entrega' using errcode = 'AG001';
      end if;
    end if;

    v_cambia := v_periodo <> v_e.periodo;
    if v_cambia then
      select * into v_d from public.compra_linea_entregas where linea_id = v_e.linea_id and periodo = v_periodo;
      if found then
        update public.compra_linea_entregas set unidades = unidades + v_unidades where id = v_d.id returning * into v_d;
      else
        insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
        values (v_e.linea_id, v_periodo, v_unidades, 'embarque')
        returning * into v_d;
      end if;
    else
      v_d := v_e;
    end if;

    v_hay_o := false;
    if v_emb is not null then
      select * into v_o
        from public.compra_entrega_asignaciones a
       where a.entrega_id = v_d.id
         and a.embarque_id = v_emb
         and a.paquete_id is not distinct from v_paq;
      v_hay_o := found;
    end if;

    if v_asig is not null then
      if v_hay_o and v_o.id = v_r.id then
        continue;
      end if;
      select coalesce(sum(r.unidades), 0) into v_vinc from public.compra_linea_recepciones r where r.asignacion_id = v_r.id;
      if v_r.unidades = v_unidades and v_emb is not null and not v_hay_o then
        if v_vinc > 0 and (v_d.id <> v_e.id or v_emb <> v_r.embarque_id) then
          raise exception 'asignacion_con_recepciones' using errcode = 'AG001';
        end if;
        update public.compra_entrega_asignaciones
           set entrega_id = v_d.id, embarque_id = v_emb, paquete_id = v_paq,
               updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
         where id = v_r.id;
        v_destino := v_destino || v_r.id;
      else
        if v_r.unidades - v_unidades < v_vinc then
          raise exception 'asignacion_con_recepciones' using errcode = 'AG001';
        end if;
        if v_r.unidades = v_unidades then
          delete from public.compra_entrega_asignaciones where id = v_r.id;
        else
          update public.compra_entrega_asignaciones
             set unidades = unidades - v_unidades, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
           where id = v_r.id;
        end if;
        if v_emb is not null then
          if v_hay_o then
            update public.compra_entrega_asignaciones
               set unidades = unidades + v_unidades, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
             where id = v_o.id;
            v_destino := v_destino || v_o.id;
          else
            insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, paquete_id, unidades, perfil_id, usuario_nombre, updated_by_id, updated_by_nombre)
            values (v_d.id, v_emb, v_paq, v_unidades, v_perfil, v_nombre_actor, v_perfil, v_nombre_actor)
            returning id into v_nuevo;
            v_destino := v_destino || v_nuevo;
          end if;
        end if;
      end if;
    elsif v_emb is not null then
      if v_hay_o then
        update public.compra_entrega_asignaciones
           set unidades = unidades + v_unidades, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
         where id = v_o.id;
        v_destino := v_destino || v_o.id;
      else
        insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, paquete_id, unidades, perfil_id, usuario_nombre, updated_by_id, updated_by_nombre)
        values (v_d.id, v_emb, v_paq, v_unidades, v_perfil, v_nombre_actor, v_perfil, v_nombre_actor)
        returning id into v_nuevo;
        v_destino := v_destino || v_nuevo;
      end if;
    end if;

    if v_cambia then
      if v_e.unidades = v_unidades then
        if exists (select 1 from public.compra_entrega_asignaciones a where a.entrega_id = v_e.id) then
          raise exception 'invariante I1: una entrega que se vacia conserva asignaciones' using errcode = 'AG002';
        end if;
        delete from public.compra_linea_entregas where id = v_e.id;
      else
        update public.compra_linea_entregas set unidades = unidades - v_unidades where id = v_e.id;
      end if;
    end if;
  end loop;

  for v_rep in select x.value from jsonb_array_elements(coalesce(p_repartos, '[]'::jsonb)) as x(value) loop
    select e.id into v_ent_id
      from public.compra_linea_entregas e
     where e.linea_id = (v_rep ->> 'linea_id')::uuid
       and e.periodo = (left(v_rep ->> 'periodo', 7) || '-01')::date;
    if not found then
      raise exception 'plan invalido: reparto de una entrega que no existe' using errcode = 'AG002';
    end if;
    delete from public.compra_linea_repartos where entrega_id = v_ent_id;
    insert into public.compra_linea_repartos (
      linea_id, entrega_id, marca_id, genero_mundo_linea_id, equivalencia_id, unidades,
      reparto_id, reparto_version, temporada, error_reparto_pp
    )
    select
      (v_rep ->> 'linea_id')::uuid,
      v_ent_id,
      (f ->> 'marca_id')::uuid,
      (f ->> 'genero_mundo_linea_id')::uuid,
      nullif(f ->> 'equivalencia_id', '')::uuid,
      (f ->> 'unidades')::integer,
      nullif(f ->> 'reparto_id', '')::uuid,
      nullif(f ->> 'reparto_version', '')::integer,
      nullif(f ->> 'temporada', ''),
      nullif(f ->> 'error_reparto_pp', '')::numeric
    from jsonb_array_elements(coalesce(v_rep -> 'filas', '[]'::jsonb)) as f;
  end loop;

  return jsonb_build_object('asignaciones_destino', to_jsonb(v_destino));
end;
$$;

revoke execute on function public.agrupador_mover_entregas(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.agrupador_mover_entregas(jsonb, jsonb, jsonb) to service_role;

comment on function public.agrupador_mover_entregas(jsonb, jsonb, jsonb) is
  'M8 08b-1 + 08e (0050) (interno, sin candados ni eventos): ejecuta en orden los movimientos elementales del plan sobre las filas reales (entregas, asignaciones con fusion y movimiento en el lugar) y reemplaza los repartos de las entregas indicadas. Contraparte SQL de aplicarMovimientos. Desde 08e lo libre de una entrega descuenta tambien las recepciones dirigidas a su parte suelta (excede_entrega). Rechazos con AG001 (mensaje = motivo). Lo llaman aplicar_movimiento_agrupador y reprogramar_compra_suelta. Solo service_role.';

-- 4.5 `guardar_linea` (0049): igual que hoy, más: al editar, una entrega actual con recepciones DIRIGIDAS (de cierre) debe seguir en la
-- lista nueva, en el mismo mes, con `unidades >= Σ asignaciones + Σ dirigidas a su parte suelta`; si no → `entrega_con_cierre` con
-- `detalle = { periodo, cerradas }` (cerradas = Σ recepciones dirigidas a esa entrega). Va justo después de `entrega_asignada`. Sin esta
-- guarda, el `delete` de la entrega chocaría con la FK `restrict` de `compra_linea_recepciones.entrega_id` (error en vez de motivo) o
-- dejaría la parte suelta con menos unidades que lo cerrado (I-E5).
create or replace function public.guardar_linea(
  p_compra uuid,
  p_revision integer,
  p_linea jsonb,
  p_motivo text,
  p_actor jsonb,
  p_resumen text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_l jsonb := case when jsonb_typeof(p_linea) = 'object' then p_linea else '{}'::jsonb end;
  v_linea_id uuid;
  v_editar boolean;
  v_tipo text;
  v_unidades integer;
  v_entregas jsonb;
  v_repartos jsonb;
  v_c public.compras%rowtype;
  v_old public.compra_lineas%rowtype;
  v_rep date;
  v_det jsonb;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  v_linea_id := nullif(v_l ->> 'id', '')::uuid;
  v_editar := v_linea_id is not null;
  v_tipo := coalesce(nullif(v_l ->> 'tipo', ''), 'especifica');
  v_unidades := nullif(v_l ->> 'unidades', '')::integer;
  v_entregas := case when jsonb_typeof(v_l -> 'entregas') = 'array' then v_l -> 'entregas' else '[]'::jsonb end;
  v_repartos := case when jsonb_typeof(v_l -> 'repartos') = 'array' then v_l -> 'repartos' else null end;

  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_c.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_restringido
     and (v_c.estado <> 'borrador' or v_perfil is null or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;

  if v_editar then
    select * into v_old from public.compra_lineas l where l.id = v_linea_id and l.compra_id = p_compra;
    if not found then
      return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
    end if;
    if not v_old.activo then
      return jsonb_build_object('ok', false, 'motivo', 'linea_inactiva');
    end if;
  end if;

  if v_tipo not in ('especifica', 'barrer_marca') then
    return jsonb_build_object('ok', false, 'motivo', 'tipo_no_disponible');
  end if;
  if v_unidades is null or v_unidades <= 0
     or (v_tipo = 'especifica'
         and (nullif(v_l ->> 'genero_mundo_linea_id', '') is null
              or (nullif(v_l ->> 'marca_id', '') is null) = (nullif(v_l ->> 'agrupacion_marca_id', '') is null)))
     or (v_tipo = 'barrer_marca'
         and (nullif(v_l ->> 'genero_mundo_linea_id', '') is not null
              or nullif(v_l ->> 'agrupacion_marca_id', '') is not null
              or nullif(v_l ->> 'equivalencia_id', '') is not null
              or nullif(v_l ->> 'marca_id', '') is null)) then
    return jsonb_build_object('ok', false, 'motivo', 'linea_invalida');
  end if;

  if v_editar and v_unidades < v_old.unidades_recibidas then
    return jsonb_build_object('ok', false, 'motivo', 'unidades_menores_que_recibidas',
      'detalle', jsonb_build_object('recibidas', v_old.unidades_recibidas));
  end if;

  if v_c.cancelada_at is not null then
    if not v_editar then
      return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
    end if;
    if v_unidades <> v_old.unidades
       or exists (
         select e.periodo, e.unidades from public.compra_linea_entregas e where e.linea_id = v_linea_id
         except
         select (n ->> 'periodo')::date, (n ->> 'unidades')::integer from jsonb_array_elements(v_entregas) n
       )
       or exists (
         select (n ->> 'periodo')::date, (n ->> 'unidades')::integer from jsonb_array_elements(v_entregas) n
         except
         select e.periodo, e.unidades from public.compra_linea_entregas e where e.linea_id = v_linea_id
       ) then
      return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
    end if;
  end if;

  if jsonb_array_length(v_entregas) > 24 then
    return jsonb_build_object('ok', false, 'motivo', 'max_entregas');
  end if;
  select x.periodo into v_rep
  from (select (e ->> 'periodo')::date as periodo from jsonb_array_elements(v_entregas) e) x
  group by x.periodo
  having count(*) > 1
  order by x.periodo
  limit 1;
  if v_rep is not null then
    return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran',
      'detalle', jsonb_build_object('periodo_repetido', v_rep));
  end if;
  if jsonb_array_length(v_entregas) = 0
     or coalesce((select sum((e ->> 'unidades')::integer) from jsonb_array_elements(v_entregas) e), 0) <> v_unidades then
    return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_entregas) e
    where (e ->> 'periodo')::date < date_trunc('month', v_c.fecha_compra)::date
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'entrega_antes_de_compra');
  end if;

  if v_editar then
    select jsonb_build_object('periodo', x.periodo, 'asignadas', x.asignadas, 'embarque', x.embarque)
    into v_det
    from (
      select e.periodo,
             sum(a.unidades)::integer as asignadas,
             min(b.codigo) as embarque,
             coalesce((select sum((n ->> 'unidades')::integer)
                       from jsonb_array_elements(v_entregas) n
                       where (n ->> 'periodo')::date = e.periodo), 0) as nuevas
      from public.compra_linea_entregas e
      join public.compra_entrega_asignaciones a on a.entrega_id = e.id
      join public.compra_embarques b on b.id = a.embarque_id
      where e.linea_id = v_linea_id
      group by e.id, e.periodo
    ) x
    where x.nuevas < x.asignadas
    order by x.periodo
    limit 1;
    if v_det is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_asignada', 'detalle', v_det);
    end if;

    select jsonb_build_object('periodo', x.periodo, 'cerradas', x.cerradas)
    into v_det
    from (
      select e.periodo,
             (select coalesce(sum(cr.unidades), 0) from public.compra_linea_recepciones cr where cr.entrega_id = e.id)::integer as cerradas,
             (select coalesce(sum(cr.unidades), 0) from public.compra_linea_recepciones cr
               where cr.entrega_id = e.id and cr.asignacion_id is null)::integer as sueltas,
             (select coalesce(sum(a.unidades), 0) from public.compra_entrega_asignaciones a where a.entrega_id = e.id)::integer as asignadas,
             (select sum((n ->> 'unidades')::integer)
                from jsonb_array_elements(v_entregas) n
               where (n ->> 'periodo')::date = e.periodo) as nuevas
      from public.compra_linea_entregas e
      where e.linea_id = v_linea_id
        and exists (select 1 from public.compra_linea_recepciones cr where cr.entrega_id = e.id)
    ) x
    where x.nuevas is null or x.nuevas < x.asignadas + x.sueltas
    order by x.periodo
    limit 1;
    if v_det is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_con_cierre', 'detalle', v_det);
    end if;
  end if;

  if v_tipo = 'barrer_marca' then
    if v_repartos is not null and exists (
      select 1 from jsonb_array_elements(v_repartos) r
      where not exists (
        select 1 from jsonb_array_elements(v_entregas) e
        where (e ->> 'periodo')::date = (r ->> 'entrega_periodo')::date
      )
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_reparto');
    end if;
    if v_c.estado <> 'borrador' and exists (
      select 1
      from jsonb_array_elements(v_entregas) e
      where (e ->> 'unidades')::integer <> case
              when v_repartos is not null then
                coalesce((select sum((r ->> 'unidades')::integer)
                          from jsonb_array_elements(v_repartos) r
                          where (r ->> 'entrega_periodo')::date = (e ->> 'periodo')::date), 0)
              when v_editar then
                coalesce((select sum(rp.unidades)
                          from public.compra_linea_repartos rp
                          join public.compra_linea_entregas ce on ce.id = rp.entrega_id
                          where ce.linea_id = v_linea_id and ce.periodo = (e ->> 'periodo')::date), 0)
              else 0
            end
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_reparto');
    end if;
  end if;

  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  if v_editar then
    update public.compra_lineas
    set tipo = v_tipo,
        genero_mundo_linea_id = nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
        equivalencia_id = nullif(v_l ->> 'equivalencia_id', '')::uuid,
        marca_id = nullif(v_l ->> 'marca_id', '')::uuid,
        agrupacion_marca_id = nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
        tallas = coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
        unidades = v_unidades,
        costo_unitario = nullif(v_l ->> 'costo_unitario', '')::numeric,
        llegada_periodo = (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_entregas) e),
        destino = coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
        tienda_id = nullif(v_l ->> 'tienda_id', '')::uuid,
        alcance = case when v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'alcance') = 'object'
                       then v_l -> 'alcance' else '{}'::jsonb end,
        nota = nullif(btrim(v_l ->> 'nota'), ''),
        avisos = case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else avisos end
    where id = v_linea_id;

    if v_tipo <> 'barrer_marca' or v_repartos is not null then
      delete from public.compra_linea_repartos where linea_id = v_linea_id;
    end if;

    delete from public.compra_linea_entregas e
    where e.linea_id = v_linea_id
      and not exists (
        select 1 from jsonb_array_elements(v_entregas) n where (n ->> 'periodo')::date = e.periodo
      );

    update public.compra_linea_entregas e
    set unidades = (n ->> 'unidades')::integer
    from jsonb_array_elements(v_entregas) n
    where e.linea_id = v_linea_id
      and e.periodo = (n ->> 'periodo')::date
      and e.unidades <> (n ->> 'unidades')::integer;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (n ->> 'periodo')::date, (n ->> 'unidades')::integer, 'manual'
    from jsonb_array_elements(v_entregas) n
    where not exists (
      select 1 from public.compra_linea_entregas e
      where e.linea_id = v_linea_id and e.periodo = (n ->> 'periodo')::date
    );
  else
    insert into public.compra_lineas (
      compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas,
      unidades, costo_unitario, llegada_periodo, destino, tienda_id, alcance, nota, avisos, descripcion, modelo
    )
    values (
      p_compra,
      v_tipo,
      nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
      nullif(v_l ->> 'equivalencia_id', '')::uuid,
      nullif(v_l ->> 'marca_id', '')::uuid,
      nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
      coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
      v_unidades,
      nullif(v_l ->> 'costo_unitario', '')::numeric,
      (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_entregas) e),
      coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
      nullif(v_l ->> 'tienda_id', '')::uuid,
      case when v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'alcance') = 'object' then v_l -> 'alcance' else '{}'::jsonb end,
      nullif(btrim(v_l ->> 'nota'), ''),
      case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else '[]'::jsonb end,
      nullif(btrim(v_l ->> 'descripcion'), ''),
      nullif(btrim(v_l ->> 'modelo'), '')
    )
    returning id into v_linea_id;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (n ->> 'periodo')::date, (n ->> 'unidades')::integer, 'manual'
    from jsonb_array_elements(v_entregas) n;
  end if;

  if v_tipo = 'barrer_marca' and v_repartos is not null then
    insert into public.compra_linea_repartos (
      linea_id, entrega_id, marca_id, genero_mundo_linea_id, equivalencia_id, unidades,
      reparto_id, reparto_version, temporada, error_reparto_pp
    )
    select
      v_linea_id,
      en.id,
      (r ->> 'marca_id')::uuid,
      (r ->> 'genero_mundo_linea_id')::uuid,
      nullif(r ->> 'equivalencia_id', '')::uuid,
      (r ->> 'unidades')::integer,
      nullif(r ->> 'reparto_id', '')::uuid,
      nullif(r ->> 'reparto_version', '')::integer,
      nullif(r ->> 'temporada', ''),
      nullif(r ->> 'error_reparto_pp', '')::numeric
    from jsonb_array_elements(v_repartos) r
    join public.compra_linea_entregas en
      on en.linea_id = v_linea_id and en.periodo = (r ->> 'entrega_periodo')::date;
  end if;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    v_linea_id,
    case when v_editar then 'editar_linea' else 'agregar_linea' end,
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    left(v_motivo, 300),
    left(coalesce(
      nullif(btrim(p_resumen), ''),
      case when v_editar
           then format('Linea editada: %s u en %s entrega(s)', v_unidades, jsonb_array_length(v_entregas))
           else format('Linea agregada: %s u en %s entrega(s)', v_unidades, jsonb_array_length(v_entregas)) end
    ), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado,
    'linea_id', v_linea_id
  );
end;
$$;

revoke execute on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) to service_role;

comment on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) is
  'M8 08g (0049) + 08e (0050): agrega (sin p_linea.id; evento agregar_linea) o reemplaza (con id; evento editar_linea) una linea con sus entregas y repartos. Al editar empareja las entregas por mes, actualiza en el lugar las que tienen asignaciones de embarque (nunca escribe asignaciones), conserva descripcion, modelo y claves de importacion, y repartos nulos se conservan. Desde 08e una entrega con recepciones dirigidas debe seguir en el mismo mes con unidades >= asignaciones + dirigidas sueltas (entrega_con_cierre con detalle { periodo, cerradas }). Bloquea la compra, compara revision, regla restringido, motivo si no es borrador, recalcula estado, sube revision. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, no_pertenece, linea_inactiva, tipo_no_disponible, linea_invalida, unidades_menores_que_recibidas, saldo_cerrado, max_entregas, entregas_no_cuadran, entrega_antes_de_compra, entrega_asignada, entrega_con_cierre, sin_reparto, motivo_requerido. Solo service_role.';

-- ===========================================================================================================================================
-- 5. Funciones nuevas
-- ===========================================================================================================================================
-- 5.1 `cerrar_llegadas(p_plan, p_actor)` (ficha §3.4 y §3.5): un cierre o un bloque de hasta 50 grupos, TODO O NADA.
--   p_plan = {
--     k_prima: 'aaaa-mm',                      el k' que vio la vista previa (periodo_cambio si ya no es el vigente o no hay)
--     lote_id?: uuid,                          nulo = uno nuevo; con UN solo grupo el cierre toma este id (lote_id = id)
--     nota?: text,                             <= 200; va al cierre y como motivo de los eventos
--     grupos: [{ tipo: 'embarque' | 'paquete' | 'compra', embarque_id?, paquete_id?, compra_id?, revision_embarque?,
--                unidades, estado_embarque_despues?, fijar_paquete? }],
--     compras: [{ id, revision, recepciones: [{ linea_id, entrega_id, asignacion_id?, unidades, grupo, recibida_periodo?,
--                                               fecha_recepcion? }] }]
--   }
--   * `grupo` de una recepción = índice (desde 0) de su grupo en `grupos`. `revision_embarque` = `compra_embarques.revision` (embarque y
--     paquete). Un paquete va SOLO en su plan. `estado_embarque_despues` (embarque y paquete): nulo o el estado actual = no cambia;
--     `recibido` = pasa a recibido (solo desde planificado o en_transito). Lo calcula TS con los pendientes v4, que SQL no puede repetir
--     (el reparto de las heredadas es FIFO al leer); por eso `compras` trae TODAS las compras con asignaciones activas en los embarques del
--     plan (también las que no reciben recepciones: van con `recepciones: []`, solo se bloquean y se comparan).
--   Orden: (0) forma del plan (`AG002`), `demasiados_grupos`; (1) bloquea embarques (`for no key update`, por id) y compras (`for update`,
--   por id): `no_encontrado`, `agrupador_cambio`, `compra_cambio` (revisión distinta, compra que falta o compra activa en un embarque del
--   plan que no viene); (2) `flujo_k_prima()` = `k_prima` (`periodo_cambio`); (3) embarque cancelado (`embarque_no_editable`), paquete no
--   abierto (`no_editable`); (4) cada recepción: línea activa de su compra, entrega de su línea, y su asignación del embarque o del paquete
--   del grupo, o sin asignación en un grupo `compra` de esa compra (`no_pertenece`); compra borrador (`no_confirmada`) o cancelada
--   (`no_editable`); entrega con `periodo <= k'` (`no_vencida`, I-E1) y no anterior al mes de la compra (`recepcion_antes_de_compra`);
--   (5) un grupo sin recepciones solo vale como «marcar recibido» un embarque vencido (`periodo_llegada <= k'`, si no `no_vencida`) en
--   planificado o en tránsito con `estado_embarque_despues = 'recibido'`; si no, `sin_vencido`; (6) paquete sin ingreso propio: se le fija
--   la fecha efectiva que ya tenía (`greatest(coalesce(real, ingreso, Ingreso CD), coalesce(real, Ingreso CD))` del embarque: nunca bajo el
--   piso I9) y, si cae en otro mes que el del embarque, `fechas_incoherentes`.
--   Escritura: inserta los cierres; por cada compra con recepciones llama a `registrar_recepciones` (con su `revision` y las recepciones
--   con `cierre_id`, `recibida_periodo` = mes de la entrega, `fecha_recepcion` = su último día y la nota «Cerrada sin mover stock · …»);
--   su `ok = false` se relanza como `AG001` (compra_cambio, no_confirmada, no_editable, recepcion_antes_de_compra, excede_pendiente,
--   no_pertenece). Embarques: fija el ingreso del paquete, aplica `estado_embarque_despues` (red de seguridad, `AG002`: no pasa a recibido
--   un embarque con una asignación de compra confirmada cuya línea no tiene ninguna recepción, ni dirigida ni heredada), `revision + 1` y
--   un evento `cerrar_llegada` por grupo en `compra_agrupador_eventos` (con `paquete_id` en un paquete). No toca fechas ni hitos del
--   embarque ni ninguna tabla de stock (I-E2).
--   Devuelve { ok, lote_id, cierres: [{ id, tipo, objeto_id, unidades }], compras: [{ id, revision }], embarques: [{ id, revision, estado }] }.
--   Motivos: demasiados_grupos, no_encontrado, agrupador_cambio, compra_cambio, periodo_cambio, embarque_no_editable, no_editable,
--   no_pertenece, no_confirmada, no_vencida, recepcion_antes_de_compra, sin_vencido, fechas_incoherentes, excede_pendiente,
--   conflicto_reintentar.
create or replace function public.cerrar_llegadas(p_plan jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_nota text := nullif(btrim(p_plan ->> 'nota'), '');
  v_grupos jsonb := case when jsonb_typeof(p_plan -> 'grupos') = 'array' then p_plan -> 'grupos' else '[]'::jsonb end;
  v_compras jsonb := case when jsonb_typeof(p_plan -> 'compras') = 'array' then p_plan -> 'compras' else '[]'::jsonb end;
  v_kp date;
  v_k date;
  v_lote uuid;
  v_n integer;
  v_ng integer;
  v_gr jsonb;
  v_recs jsonb;
  v_emb_ids uuid[];
  v_compra_ids uuid[];
  v_g jsonb;
  v_idx integer;
  v_e public.compra_embarques%rowtype;
  v_pq public.compra_paquetes%rowtype;
  v_c public.compras%rowtype;
  v_fija date;
  v_rot text;
  v_rots jsonb := '{}'::jsonb;
  v_ids jsonb := '{}'::jsonb;
  v_fijas jsonb := '{}'::jsonb;
  v_antes_e jsonb := '{}'::jsonb;
  v_id uuid;
  v_hacia text;
  v_cj jsonb;
  v_rr jsonb;
  v_res jsonb;
  v_motivo text;
  v_rev integer;
  v_res_cierres jsonb := '[]'::jsonb;
  v_res_c jsonb := '[]'::jsonb;
  v_res_e jsonb := '[]'::jsonb;
begin
  begin
    v_ng := jsonb_array_length(v_grupos);
    if v_ng = 0 then
      raise exception 'plan invalido: sin grupos' using errcode = 'AG002';
    end if;
    if v_ng > 50 then
      raise exception 'demasiados_grupos' using errcode = 'AG001';
    end if;
    if coalesce(p_plan ->> 'k_prima', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
      raise exception 'plan invalido: k_prima' using errcode = 'AG002';
    end if;
    v_kp := ((p_plan ->> 'k_prima') || '-01')::date;
    if v_nota is not null and char_length(v_nota) > 200 then
      raise exception 'plan invalido: nota de mas de 200' using errcode = 'AG002';
    end if;

    select coalesce(jsonb_agg(
             g.value
             || jsonb_build_object('idx', g.n - 1)
             || jsonb_build_object('embarque_id', coalesce(nullif(g.value ->> 'embarque_id', ''),
                                                           (select p.embarque_id::text from public.compra_paquetes p
                                                             where p.id = nullif(g.value ->> 'paquete_id', '')::uuid)))
             order by g.n), '[]'::jsonb)
      into v_gr
      from jsonb_array_elements(v_grupos) with ordinality as g(value, n);

    if exists (
      select 1
      from jsonb_to_recordset(v_grupos) as x(tipo text, embarque_id uuid, paquete_id uuid, compra_id uuid, unidades integer)
      where x.tipo is null
         or x.tipo not in ('embarque', 'paquete', 'compra')
         or x.unidades is null or x.unidades < 0
         or (x.tipo = 'embarque' and (x.embarque_id is null or x.paquete_id is not null or x.compra_id is not null))
         or (x.tipo = 'paquete' and (x.paquete_id is null or x.compra_id is not null))
         or (x.tipo = 'compra' and (x.compra_id is null or x.embarque_id is not null or x.paquete_id is not null))
    ) then
      raise exception 'plan invalido: grupo mal formado' using errcode = 'AG002';
    end if;
    if v_ng > 1 and exists (select 1 from jsonb_array_elements(v_grupos) g where g ->> 'tipo' = 'paquete') then
      raise exception 'plan invalido: un paquete se cierra solo' using errcode = 'AG002';
    end if;
    if (select count(distinct coalesce(g ->> 'paquete_id', g ->> 'embarque_id', g ->> 'compra_id')) from jsonb_array_elements(v_grupos) g) <> v_ng then
      raise exception 'plan invalido: grupos repetidos' using errcode = 'AG002';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_gr) g
      where g ->> 'tipo' = 'paquete' and nullif(g ->> 'embarque_id', '') is null
    ) then
      raise exception 'no_encontrado' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_grupos) g
      where g ->> 'tipo' = 'compra' and nullif(g ->> 'estado_embarque_despues', '') is not null
    ) or exists (
      select 1 from jsonb_array_elements(v_grupos) g
      where nullif(g ->> 'estado_embarque_despues', '') is not null
        and g ->> 'estado_embarque_despues' not in ('planificado', 'en_transito', 'recibido')
    ) then
      raise exception 'plan invalido: estado_embarque_despues' using errcode = 'AG002';
    end if;

    select coalesce(jsonb_agg(r.value || jsonb_build_object('compra_id', c.value ->> 'id')), '[]'::jsonb)
      into v_recs
      from jsonb_array_elements(v_compras) c
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(c.value -> 'recepciones') = 'array' then c.value -> 'recepciones' else '[]'::jsonb end) r;

    if exists (
      select 1 from jsonb_to_recordset(v_recs) as x(grupo integer, unidades integer, linea_id uuid, entrega_id uuid)
      where x.grupo is null or x.grupo < 0 or x.grupo >= v_ng or x.unidades is null or x.unidades <= 0
         or x.linea_id is null or x.entrega_id is null
    ) then
      raise exception 'plan invalido: recepcion mal formada' using errcode = 'AG002';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(v_gr) as g(idx integer, unidades integer)
      where g.unidades <> coalesce((select sum(x.unidades) from jsonb_to_recordset(v_recs) as x(grupo integer, unidades integer)
                                    where x.grupo = g.idx), 0)
    ) then
      raise exception 'plan invalido: unidades del grupo distintas de sus recepciones' using errcode = 'AG002';
    end if;

    select coalesce(array_agg(distinct (g ->> 'embarque_id')::uuid order by (g ->> 'embarque_id')::uuid), '{}'::uuid[])
      into v_emb_ids
      from jsonb_array_elements(v_gr) g
     where nullif(g ->> 'embarque_id', '') is not null;
    select coalesce(array_agg((c ->> 'id')::uuid order by (c ->> 'id')::uuid), '{}'::uuid[])
      into v_compra_ids
      from jsonb_array_elements(v_compras) c;
    if cardinality(v_compra_ids) <> (select count(distinct x) from unnest(v_compra_ids) x) then
      raise exception 'plan invalido: compras repetidas' using errcode = 'AG002';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_grupos) g
      where g ->> 'tipo' = 'compra' and (g ->> 'compra_id')::uuid <> all (v_compra_ids)
    ) then
      raise exception 'plan invalido: la compra de un grupo no viene en compras' using errcode = 'AG002';
    end if;

    if cardinality(v_emb_ids) > 0 then
      perform 1 from public.compra_embarques e where e.id = any (v_emb_ids) order by e.id for no key update;
      get diagnostics v_n = row_count;
      if v_n <> cardinality(v_emb_ids) then
        raise exception 'no_encontrado' using errcode = 'AG001';
      end if;
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(tipo text, embarque_id uuid, paquete_id uuid)
      join public.compra_paquetes p on p.id = g.paquete_id
      where g.tipo = 'paquete' and p.embarque_id <> g.embarque_id
    ) then
      raise exception 'agrupador_cambio' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(tipo text, embarque_id uuid, revision_embarque integer)
      join public.compra_embarques e on e.id = g.embarque_id
      where g.tipo in ('embarque', 'paquete') and e.revision is distinct from g.revision_embarque
    ) then
      raise exception 'agrupador_cambio' using errcode = 'AG001';
    end if;

    if cardinality(v_compra_ids) > 0 then
      perform 1 from public.compras c where c.id = any (v_compra_ids) order by c.id for update;
      get diagnostics v_n = row_count;
      if v_n <> cardinality(v_compra_ids) then
        raise exception 'compra_cambio' using errcode = 'AG001';
      end if;
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_compras) as x(id uuid, revision integer)
      join public.compras c on c.id = x.id
      where c.revision is distinct from x.revision
    ) then
      raise exception 'compra_cambio' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from public.compra_entrega_asignaciones a
      join public.compra_linea_entregas e on e.id = a.entrega_id
      join public.compra_lineas l on l.id = e.linea_id
      join public.compras c on c.id = l.compra_id
      where a.embarque_id = any (v_emb_ids)
        and public.agrupador_es_activa(c.estado, l.activo, l.unidades, l.unidades_recibidas, l.unidades_canceladas)
        and c.id <> all (v_compra_ids)
    ) then
      raise exception 'compra_cambio' using errcode = 'AG001';
    end if;

    v_k := public.flujo_k_prima();
    if v_k is null or v_k <> v_kp then
      raise exception 'periodo_cambio' using errcode = 'AG001';
    end if;

    if exists (select 1 from public.compra_embarques e where e.id = any (v_emb_ids) and e.estado = 'cancelado') then
      raise exception 'embarque_no_editable' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(tipo text, paquete_id uuid)
      join public.compra_paquetes p on p.id = g.paquete_id
      where g.tipo = 'paquete' and p.estado <> 'abierto'
    ) then
      raise exception 'no_editable' using errcode = 'AG001';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(v_recs) as x(compra_id uuid, linea_id uuid, entrega_id uuid, asignacion_id uuid, grupo integer)
      join jsonb_to_recordset(v_gr) as g(idx integer, tipo text, embarque_id uuid, paquete_id uuid, compra_id uuid) on g.idx = x.grupo
      left join public.compra_lineas l on l.id = x.linea_id
      left join public.compra_linea_entregas e on e.id = x.entrega_id
      left join public.compra_entrega_asignaciones a on a.id = x.asignacion_id
      where l.id is null or l.compra_id <> x.compra_id or not l.activo
         or e.id is null or e.linea_id <> l.id
         or (x.asignacion_id is not null and (a.id is null or a.entrega_id <> e.id))
         or (g.tipo = 'embarque' and (x.asignacion_id is null or a.embarque_id <> g.embarque_id))
         or (g.tipo = 'paquete' and (x.asignacion_id is null or a.embarque_id <> g.embarque_id or a.paquete_id is distinct from g.paquete_id))
         or (g.tipo = 'compra' and (x.asignacion_id is not null or x.compra_id <> g.compra_id))
    ) then
      raise exception 'no_pertenece' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from public.compras c
      where c.id in (select x.compra_id from jsonb_to_recordset(v_recs) as x(compra_id uuid)) and c.estado = 'borrador'
    ) then
      raise exception 'no_confirmada' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from public.compras c
      where c.id in (select x.compra_id from jsonb_to_recordset(v_recs) as x(compra_id uuid)) and c.estado = 'cancelada'
    ) then
      raise exception 'no_editable' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_recs) as x(entrega_id uuid)
      join public.compra_linea_entregas e on e.id = x.entrega_id
      where e.periodo > v_k
    ) then
      raise exception 'no_vencida' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_recs) as x(entrega_id uuid, recibida_periodo date, fecha_recepcion date)
      join public.compra_linea_entregas e on e.id = x.entrega_id
      where (x.recibida_periodo is not null and x.recibida_periodo <> e.periodo)
         or (x.fecha_recepcion is not null and x.fecha_recepcion <> (e.periodo + interval '1 month' - interval '1 day')::date)
    ) then
      raise exception 'plan invalido: recibida_periodo o fecha_recepcion distintos del mes de la entrega' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_recs) as x(compra_id uuid, entrega_id uuid)
      join public.compra_linea_entregas e on e.id = x.entrega_id
      join public.compras c on c.id = x.compra_id
      where e.periodo < date_trunc('month', c.fecha_compra)::date
    ) then
      raise exception 'recepcion_antes_de_compra' using errcode = 'AG001';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(idx integer, tipo text, embarque_id uuid)
      join public.compra_embarques e on e.id = g.embarque_id
      where g.tipo = 'embarque'
        and not exists (select 1 from jsonb_to_recordset(v_recs) as x(grupo integer) where x.grupo = g.idx)
        and e.periodo_llegada > v_k
    ) then
      raise exception 'no_vencida' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(idx integer, tipo text, embarque_id uuid, estado_embarque_despues text)
      left join public.compra_embarques e on e.id = g.embarque_id
      where not exists (select 1 from jsonb_to_recordset(v_recs) as x(grupo integer) where x.grupo = g.idx)
        and (g.tipo <> 'embarque'
             or coalesce(g.estado_embarque_despues, '') <> 'recibido'
             or e.estado not in ('planificado', 'en_transito'))
    ) then
      raise exception 'sin_vencido' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_gr) as g(tipo text, embarque_id uuid, estado_embarque_despues text)
      join public.compra_embarques e on e.id = g.embarque_id
      where g.estado_embarque_despues is not null
        and g.estado_embarque_despues <> e.estado
        and not (g.estado_embarque_despues = 'recibido' and e.estado in ('planificado', 'en_transito'))
    ) then
      raise exception 'plan invalido: estado_embarque_despues no alcanzable' using errcode = 'AG002';
    end if;

    for v_g in select x.value from jsonb_array_elements(v_gr) as x(value) loop
      v_idx := (v_g ->> 'idx')::integer;
      if v_g ->> 'tipo' = 'compra' then
        select * into v_c from public.compras where id = (v_g ->> 'compra_id')::uuid;
        v_rot := 'Compra ' || v_c.numero || coalesce(' · OC ' || v_c.numero_oc, '');
      else
        select * into v_e from public.compra_embarques where id = (v_g ->> 'embarque_id')::uuid;
        if v_g ->> 'tipo' = 'paquete' then
          select * into v_pq from public.compra_paquetes where id = (v_g ->> 'paquete_id')::uuid;
          v_rot := 'Paquete ' || v_pq.codigo || ' de ' || v_e.codigo;
          if v_pq.fecha_ingreso_estimada is null then
            v_fija := greatest(coalesce(v_e.fecha_llegada_real, v_e.fecha_ingreso_estimada, v_e.fecha_llegada_estimada),
                               coalesce(v_e.fecha_llegada_real, v_e.fecha_llegada_estimada));
            if date_trunc('month', v_fija)::date <> v_e.periodo_llegada then
              raise exception 'fechas_incoherentes' using errcode = 'AG001';
            end if;
            v_fijas := v_fijas || jsonb_build_object(v_idx::text, v_fija);
          end if;
        else
          v_rot := 'Embarque ' || v_e.codigo;
        end if;
        if not (v_antes_e ? v_e.id::text) then
          v_antes_e := v_antes_e || jsonb_build_object(v_e.id::text, public.agrupador_foto_embarque(v_e.id));
        end if;
      end if;
      v_rots := v_rots || jsonb_build_object(v_idx::text, v_rot);
      v_ids := v_ids || jsonb_build_object(v_idx::text, case when v_ng = 1 then coalesce(nullif(p_plan ->> 'lote_id', '')::uuid, gen_random_uuid()) else gen_random_uuid() end);
    end loop;
    v_lote := case when v_ng = 1 then (v_ids ->> '0')::uuid else coalesce(nullif(p_plan ->> 'lote_id', '')::uuid, gen_random_uuid()) end;

    for v_g in select x.value from jsonb_array_elements(v_gr) as x(value) loop
      v_idx := (v_g ->> 'idx')::integer;
      v_id := (v_ids ->> v_idx::text)::uuid;
      select e.estado into v_hacia from public.compra_embarques e where e.id = nullif(v_g ->> 'embarque_id', '')::uuid;
      insert into public.compra_cierres_llegada (
        id, lote_id, tipo, embarque_id, paquete_id, compra_id, k_prima, unidades, compras,
        estado_embarque_antes, estado_embarque_despues, paquete_ingreso_fijado, nota, perfil_id, usuario_nombre
      )
      values (
        v_id,
        v_lote,
        v_g ->> 'tipo',
        nullif(v_g ->> 'embarque_id', '')::uuid,
        nullif(v_g ->> 'paquete_id', '')::uuid,
        nullif(v_g ->> 'compra_id', '')::uuid,
        v_k,
        (v_g ->> 'unidades')::integer,
        coalesce((
          select jsonb_agg(jsonb_build_object('compra_id', c.id, 'numero', c.numero, 'revision_nueva', c.revision + 1, 'unidades', s.unidades)
                           order by c.numero)
          from (
            select x.compra_id, sum(x.unidades)::integer as unidades
            from jsonb_to_recordset(v_recs) as x(compra_id uuid, grupo integer, unidades integer)
            where x.grupo = v_idx
            group by x.compra_id
          ) s
          join public.compras c on c.id = s.compra_id), '[]'::jsonb),
        v_hacia,
        case when v_hacia is null then null else coalesce(nullif(v_g ->> 'estado_embarque_despues', ''), v_hacia) end,
        (v_fijas ->> v_idx::text)::date,
        v_nota,
        v_perfil,
        coalesce(v_nombre_actor, 'Sin nombre')
      );
      v_res_cierres := v_res_cierres || jsonb_build_array(jsonb_build_object(
        'id', v_id, 'tipo', v_g ->> 'tipo',
        'objeto_id', coalesce(nullif(v_g ->> 'paquete_id', ''), nullif(v_g ->> 'compra_id', ''), v_g ->> 'embarque_id'),
        'unidades', (v_g ->> 'unidades')::integer));
    end loop;

    for v_cj in
      select c.value from jsonb_array_elements(v_compras) as c(value) order by (c.value ->> 'id')::uuid
    loop
      select coalesce(jsonb_agg(jsonb_build_object(
               'linea_id', x.linea_id,
               'entrega_id', x.entrega_id,
               'asignacion_id', x.asignacion_id,
               'cierre_id', v_ids ->> x.grupo::text,
               'unidades', x.unidades,
               'recibida_periodo', e.periodo,
               'fecha_recepcion', (e.periodo + interval '1 month' - interval '1 day')::date,
               'origen', 'cierre',
               'nota', left('Cerrada sin mover stock · ' || (v_rots ->> x.grupo::text) || ' (stock de ' || public.compra_mes_corto(e.periodo) || ')', 200))
               order by x.grupo, e.periodo, x.linea_id), '[]'::jsonb),
             left(coalesce(v_nota,
                  'Cierre sin mover stock de ' || string_agg(distinct v_rots ->> x.grupo::text, ', ')
                  || ' (stock de ' || public.compra_mes_corto(v_k) || ')'), 300)
        into v_rr, v_motivo
        from jsonb_to_recordset(case when jsonb_typeof(v_cj -> 'recepciones') = 'array' then v_cj -> 'recepciones' else '[]'::jsonb end)
             as x(linea_id uuid, entrega_id uuid, asignacion_id uuid, unidades integer, grupo integer)
        join public.compra_linea_entregas e on e.id = x.entrega_id;
      if jsonb_array_length(v_rr) = 0 then
        continue;
      end if;
      v_res := public.registrar_recepciones((v_cj ->> 'id')::uuid, (v_cj ->> 'revision')::integer, v_rr, p_actor, v_motivo);
      if not coalesce((v_res ->> 'ok')::boolean, false) then
        raise exception using errcode = 'AG001', message = coalesce(v_res ->> 'motivo', 'compra_cambio');
      end if;
      if (v_res ->> 'revision')::integer <> (v_cj ->> 'revision')::integer + 1 then
        raise exception 'invariante: registrar_recepciones no subio la revision en 1' using errcode = 'AG002';
      end if;
      v_res_c := v_res_c || jsonb_build_array(jsonb_build_object('id', (v_cj ->> 'id')::uuid, 'revision', (v_res ->> 'revision')::integer));
    end loop;

    for v_g in select x.value from jsonb_array_elements(v_gr) as x(value) where x.value ->> 'tipo' in ('embarque', 'paquete') loop
      v_idx := (v_g ->> 'idx')::integer;
      v_id := (v_g ->> 'embarque_id')::uuid;
      if v_fijas ? v_idx::text then
        update public.compra_paquetes
           set fecha_ingreso_estimada = (v_fijas ->> v_idx::text)::date, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
         where id = (v_g ->> 'paquete_id')::uuid;
      end if;
      select * into v_e from public.compra_embarques where id = v_id;
      v_hacia := v_e.estado;
      if v_g ->> 'estado_embarque_despues' = 'recibido' and v_e.estado <> 'recibido' then
        if exists (
          select 1
          from public.compra_entrega_asignaciones a
          join public.compra_linea_entregas en on en.id = a.entrega_id
          join public.compra_lineas l on l.id = en.linea_id
          join public.compras c on c.id = l.compra_id
          where a.embarque_id = v_id
            and c.estado = 'confirmada'
            and l.activo
            and not exists (select 1 from public.compra_linea_recepciones r where r.linea_id = l.id)
        ) then
          raise exception 'invariante: el plan pasa a recibido un embarque con una compra confirmada sin ninguna recepcion' using errcode = 'AG002';
        end if;
        v_hacia := 'recibido';
      end if;
      update public.compra_embarques
         set estado = v_hacia, revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
       where id = v_id
       returning revision into v_rev;
      v_res_e := v_res_e || jsonb_build_array(jsonb_build_object('id', v_id, 'revision', v_rev, 'estado', v_hacia));
      insert into public.compra_agrupador_eventos (embarque_id, viaje_id, paquete_id, accion, antes, despues, motivo, resumen, compras, perfil_id, usuario_nombre)
      values (
        v_id, v_e.viaje_id, nullif(v_g ->> 'paquete_id', '')::uuid, 'cerrar_llegada',
        v_antes_e -> (v_id::text), public.agrupador_foto_embarque(v_id),
        left(v_nota, 300),
        left(format('%s cerrado sin mover stock: %s u (stock hasta %s)%s%s',
                    v_rots ->> v_idx::text, (v_g ->> 'unidades')::integer, public.compra_mes_corto(v_k),
                    case when v_hacia <> v_e.estado then '; pasa a recibido' else '' end,
                    case when v_fijas ? v_idx::text
                         then '; ingreso propio fijado el ' || to_char((v_fijas ->> v_idx::text)::date, 'DD-MM-YYYY') else '' end), 300),
        coalesce((
          select jsonb_agg(jsonb_build_object('compra_id', c.id, 'revision_nueva', c.revision))
          from public.compras c
          where c.id in (select x.compra_id from jsonb_to_recordset(v_recs) as x(compra_id uuid, grupo integer) where x.grupo = v_idx)), '[]'::jsonb),
        v_perfil, v_nombre_actor
      );
    end loop;

    return jsonb_build_object('ok', true, 'lote_id', v_lote, 'cierres', v_res_cierres, 'compras', v_res_c, 'embarques', v_res_e);
  exception
    when sqlstate 'AG001' then
      return jsonb_build_object('ok', false, 'motivo', sqlerrm);
    when unique_violation then
      return jsonb_build_object('ok', false, 'motivo', 'conflicto_reintentar');
  end;
end;
$$;

revoke execute on function public.cerrar_llegadas(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.cerrar_llegadas(jsonb, jsonb) to service_role;

comment on function public.cerrar_llegadas(jsonb, jsonb) is
  'M8 08e: cierra sin mover stock uno o hasta 50 grupos vencidos (embarque, paquete solo, o compra sin embarque), todo o nada. Bloquea embarques (for no key update) y compras (for update) en orden, compara revisiones (agrupador_cambio, compra_cambio; exige todas las compras activas de los embarques del plan) y k prima (periodo_cambio), valida pertenencia y vencimiento (no_pertenece, no_vencida, recepcion_antes_de_compra, sin_vencido), inserta un compra_cierres_llegada por grupo y escribe las recepciones origen cierre dirigidas, en el mes de su entrega, con registrar_recepciones (evento cerrar_llegada). Embarques: fija el ingreso propio de un paquete que no lo tenia (mismo mes; fechas_incoherentes), pasa a recibido si el plan lo dice, revision + 1 y evento cerrar_llegada. No toca stock, fechas ni hitos del embarque. Devuelve { ok, lote_id, cierres, compras, embarques } o { ok: false, motivo }. Solo service_role.';

-- 5.2 `deshacer_cierre_llegada(p_cierre, p_motivo, p_actor)` (ficha §3.5, §5.4, I-E6, R-12, R-13): deshace UN cierre entero (un bloque se
-- deshace grupo por grupo). Bloquea el embarque del cierre (si tiene; `for no key update`), después sus compras (`for update`, por id) y
-- por último la fila del cierre (`for update`: dos deshacer del mismo cierre se serializan). Exige, en este orden: cierre existente
-- (`no_encontrado`), no revertido (`ya_revertido`), motivo de 1 a 300 (`motivo_requerido`), sus recepciones siguen todas
-- (`cierre_modificado`: Σ por compra = `compras[].unidades` y Σ total = `unidades`), ninguna compra con saldo cerrado (`saldo_cerrado`:
-- deshacer convertiría lo cerrado en cancelado por la regla 0.11 d de la 08) ni cancelada (`no_editable`). Escribe: por compra, borra
-- las recepciones del cierre, `compra_recalcular_estado` (el mismo de `quitar_recepcion`), `revision + 1` y evento `deshacer_cierre` con el
-- motivo; marca la reversión en el cierre; si el cierre pasó el embarque a recibido, el embarque sigue en recibido y no le quedan
-- recepciones de otros cierres vigentes, vuelve a `estado_embarque_antes` (a en_transito si era planificado y hoy tiene un hito
-- confirmado: I7). Con embarque: `revision + 1` y evento `deshacer_cierre` (con `paquete_id` en un paquete). NO suelta el ingreso fijado del
-- paquete (decisión 255). Sin plazo: si k' avanzó, lo reabierto vuelve a estar vencido.
-- Devuelve { ok, cierre_id, compras: [{ id, revision, estado }], embarque: { id, revision, estado } | null }.
create or replace function public.deshacer_cierre_llegada(p_cierre uuid, p_motivo text, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_motivo text := nullif(btrim(p_motivo), '');
  v_k public.compra_cierres_llegada%rowtype;
  v_e public.compra_embarques%rowtype;
  v_compra_ids uuid[];
  v_id uuid;
  v_antes jsonb;
  v_antes_e jsonb;
  v_estado text;
  v_rev integer;
  v_u integer;
  v_rot text;
  v_hacia text;
  v_res_c jsonb := '[]'::jsonb;
  v_res_e jsonb;
begin
  select * into v_k from public.compra_cierres_llegada where id = p_cierre;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;

  if v_k.embarque_id is not null then
    perform 1 from public.compra_embarques e where e.id = v_k.embarque_id for no key update;
  end if;

  select coalesce(array_agg(distinct x.id order by x.id), '{}'::uuid[])
    into v_compra_ids
    from (
      select l.compra_id as id
      from public.compra_linea_recepciones r
      join public.compra_lineas l on l.id = r.linea_id
      where r.cierre_id = p_cierre
      union
      select (c ->> 'compra_id')::uuid
      from jsonb_array_elements(v_k.compras) c
    ) x;
  if cardinality(v_compra_ids) > 0 then
    perform 1 from public.compras c where c.id = any (v_compra_ids) order by c.id for update;
  end if;

  select * into v_k from public.compra_cierres_llegada where id = p_cierre for update;
  if v_k.revertido_at is not null then
    return jsonb_build_object('ok', false, 'motivo', 'ya_revertido');
  end if;
  if v_motivo is null or char_length(v_motivo) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;
  if coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.cierre_id = p_cierre), 0) <> v_k.unidades
     or exists (
       select 1
       from jsonb_to_recordset(v_k.compras) as c(compra_id uuid, unidades integer)
       where coalesce((select sum(r.unidades)
                         from public.compra_linea_recepciones r
                         join public.compra_lineas l on l.id = r.linea_id
                        where r.cierre_id = p_cierre and l.compra_id = c.compra_id), 0) <> c.unidades
     )
     or exists (
       select 1
       from public.compra_linea_recepciones r
       join public.compra_lineas l on l.id = r.linea_id
       where r.cierre_id = p_cierre
         and l.compra_id not in (select c.compra_id from jsonb_to_recordset(v_k.compras) as c(compra_id uuid))
     ) then
    return jsonb_build_object('ok', false, 'motivo', 'cierre_modificado');
  end if;
  if exists (select 1 from public.compras c where c.id = any (v_compra_ids) and c.cancelada_at is not null and c.estado <> 'cancelada') then
    return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
  end if;
  if exists (select 1 from public.compras c where c.id = any (v_compra_ids) and c.estado = 'cancelada') then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;

  if v_k.tipo = 'compra' then
    select 'Compra ' || c.numero || coalesce(' · OC ' || c.numero_oc, '') into v_rot from public.compras c where c.id = v_k.compra_id;
  elsif v_k.tipo = 'paquete' then
    select 'Paquete ' || p.codigo || ' de ' || e.codigo into v_rot
      from public.compra_paquetes p join public.compra_embarques e on e.id = v_k.embarque_id
     where p.id = v_k.paquete_id;
  else
    select 'Embarque ' || e.codigo into v_rot from public.compra_embarques e where e.id = v_k.embarque_id;
  end if;

  if v_k.embarque_id is not null then
    v_antes_e := public.agrupador_foto_embarque(v_k.embarque_id);
  end if;

  foreach v_id in array v_compra_ids loop
    select coalesce(sum(r.unidades), 0)::integer into v_u
      from public.compra_linea_recepciones r
      join public.compra_lineas l on l.id = r.linea_id
     where r.cierre_id = p_cierre and l.compra_id = v_id;
    v_antes := public.compra_foto(v_id);
    delete from public.compra_linea_recepciones r
     using public.compra_lineas l
     where l.id = r.linea_id and r.cierre_id = p_cierre and l.compra_id = v_id;
    v_estado := public.compra_recalcular_estado(v_id);
    update public.compras
       set revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_id
     returning revision into v_rev;
    insert into public.compra_eventos (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
    values (
      v_id, null, 'deshacer_cierre', v_antes, public.compra_foto(v_id), left(v_motivo, 300),
      left(format('Cierre deshecho: %s u de %s (stock de %s)', v_u, v_rot, public.compra_mes_corto(v_k.k_prima)), 300),
      v_perfil, v_nombre_actor
    );
    v_res_c := v_res_c || jsonb_build_array(jsonb_build_object('id', v_id, 'revision', v_rev, 'estado', v_estado));
  end loop;

  update public.compra_cierres_llegada
     set revertido_at = now(),
         revertido_por_id = v_perfil,
         revertido_por_nombre = coalesce(v_nombre_actor, 'Sin nombre'),
         motivo_reversion = v_motivo
   where id = p_cierre;

  if v_k.embarque_id is not null then
    select * into v_e from public.compra_embarques where id = v_k.embarque_id;
    v_hacia := v_e.estado;
    if v_k.estado_embarque_despues = 'recibido'
       and coalesce(v_k.estado_embarque_antes, '') <> 'recibido'
       and v_e.estado = 'recibido'
       and not exists (
         select 1
         from public.compra_linea_recepciones r
         join public.compra_cierres_llegada k2 on k2.id = r.cierre_id
         where k2.embarque_id = v_e.id and k2.revertido_at is null and k2.id <> p_cierre
       ) then
      v_hacia := case when v_k.estado_embarque_antes = 'planificado' and v_e.hito_confirmado is not null then 'en_transito'
                      else coalesce(v_k.estado_embarque_antes, v_e.estado) end;
    end if;
    update public.compra_embarques
       set estado = v_hacia, revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_e.id
     returning revision into v_rev;
    insert into public.compra_agrupador_eventos (embarque_id, viaje_id, paquete_id, accion, antes, despues, motivo, resumen, compras, perfil_id, usuario_nombre)
    values (
      v_e.id, v_e.viaje_id, v_k.paquete_id, 'deshacer_cierre', v_antes_e, public.agrupador_foto_embarque(v_e.id), left(v_motivo, 300),
      left(format('Cierre deshecho: %s u de %s%s', v_k.unidades, v_rot,
                  case when v_hacia <> v_e.estado then '; vuelve a ' || v_hacia else '' end), 300),
      (select coalesce(jsonb_agg(jsonb_build_object('compra_id', x ->> 'id', 'revision_nueva', (x ->> 'revision')::integer)), '[]'::jsonb)
         from jsonb_array_elements(v_res_c) x),
      v_perfil, v_nombre_actor
    );
    v_res_e := jsonb_build_object('id', v_e.id, 'revision', v_rev, 'estado', v_hacia);
  end if;

  return jsonb_build_object('ok', true, 'cierre_id', p_cierre, 'compras', v_res_c, 'embarque', v_res_e);
end;
$$;

revoke execute on function public.deshacer_cierre_llegada(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.deshacer_cierre_llegada(uuid, text, jsonb) to service_role;

comment on function public.deshacer_cierre_llegada(uuid, text, jsonb) is
  'M8 08e: deshace un cierre entero con motivo. Bloquea el embarque (for no key update), sus compras (for update) y la fila del cierre. Motivos: no_encontrado, ya_revertido, motivo_requerido, cierre_modificado, saldo_cerrado, no_editable. Borra las recepciones del cierre, recalcula cada compra, sube revisiones, marca revertido_* y, si el cierre paso el embarque a recibido y no le quedan otros cierres vigentes con recepciones, devuelve estado_embarque_antes. Eventos deshacer_cierre en compra_eventos y compra_agrupador_eventos. No suelta el ingreso fijado de un paquete. Devuelve { ok, cierre_id, compras, embarque }. Solo service_role.';

-- 5.3 `reprogramar_compra_suelta(p_plan, p_actor)` (ficha §3.5, R-15): reprograma el grupo «compra sin embarque» entero: mueve las partes
-- SUELTAS vencidas de sus entregas a un mes posterior a k'.
--   p_plan = { compra_id, revision, periodo: 'aaaa-mm', motivo, causa, k_prima?: 'aaaa-mm', resumen?,
--              movimientos: [{ linea_id, entrega_id, unidades }],
--              repartos: [{ linea_id, periodo: 'aaaa-mm', filas: [...] }],       (los lotes tocados, origen y destino, completos)
--              entregas?: [{ linea_id, periodo: 'aaaa-mm', unidades }] }          (si viene: estado final que debe quedar, si no AG002)
--   Lo arma `planReprogramarSuelta` (TS). Orden: forma (`AG002`; `causa` fuera de `CAUSAS_FECHA` también); bloquea la compra (`for
--   update`): `no_encontrada`, `compra_cambio`; compra `confirmada` (`no_editable`); k' vigente (`periodo_cambio` si no hay mes publicado
--   o si el plan trae `k_prima` y ya no lo es); `periodo > k'` (`sigue_vencida`) y `>= mes(fecha_compra)` (`llegada_antes_de_compra`);
--   motivo 1-300 (`motivo_requerido`) y causa (`causa_requerida`); sin movimientos (`sin_vencido`); cada movimiento: línea activa de la
--   compra y entrega de la línea (`no_pertenece`) con `periodo <= k'` (`no_vencida`); Σ por línea <= su pendiente (`excede_entrega`).
--   Escribe con `agrupador_mover_entregas` (destino `{ periodo, embarque_id: null }`: funde con la entrega de ese mes o la crea y escribe
--   los repartos; lo libre descuenta asignaciones y dirigidas sueltas: `excede_entrega`); comprueba las entregas del plan (`AG002`), los
--   repartos de los lotes tocados (`reparto_sin_vector`), Σ entregas = unidades (`AG002`) y 1 a 24 entregas por línea (`max_entregas`);
--   recalcula, `revision + 1` y evento `reprogramar_suelta` con `motivo`, `causa` y `resumen` («oct-2026 y nov-2026 → feb-2027 (300 u)»).
--   Devuelve { ok, compra_id, numero, revision, estado, desde: ['aaaa-mm'], hacia: 'aaaa-mm', unidades }.
create or replace function public.reprogramar_compra_suelta(p_plan jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_motivo text := nullif(btrim(p_plan ->> 'motivo'), '');
  v_causa text := nullif(btrim(p_plan ->> 'causa'), '');
  v_movs jsonb := case when jsonb_typeof(p_plan -> 'movimientos') = 'array' then p_plan -> 'movimientos' else '[]'::jsonb end;
  v_compra uuid;
  v_c public.compras%rowtype;
  v_per date;
  v_k date;
  v_lineas uuid[];
  v_origen uuid[];
  v_desde text[];
  v_desde_txt text;
  v_total integer;
  v_mm jsonb;
  v_antes jsonb;
  v_estado text;
  v_rev integer;
begin
  begin
    if coalesce(p_plan ->> 'periodo', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
      raise exception 'plan invalido: periodo' using errcode = 'AG002';
    end if;
    if p_plan ? 'k_prima' and nullif(p_plan ->> 'k_prima', '') is not null
       and p_plan ->> 'k_prima' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
      raise exception 'plan invalido: k_prima' using errcode = 'AG002';
    end if;
    if v_causa is not null
       and v_causa not in ('pago', 'produccion', 'naviera', 'aduana', 'transporte', 'cola_conteo', 'programacion', 'correccion', 'otro') then
      raise exception 'plan invalido: causa fuera del catalogo' using errcode = 'AG002';
    end if;
    v_per := ((p_plan ->> 'periodo') || '-01')::date;
    v_compra := nullif(p_plan ->> 'compra_id', '')::uuid;

    select * into v_c from public.compras where id = v_compra for update;
    if not found then
      raise exception 'no_encontrada' using errcode = 'AG001';
    end if;
    if v_c.revision is distinct from nullif(p_plan ->> 'revision', '')::integer then
      raise exception 'compra_cambio' using errcode = 'AG001';
    end if;
    if v_c.estado <> 'confirmada' then
      raise exception 'no_editable' using errcode = 'AG001';
    end if;

    v_k := public.flujo_k_prima();
    if v_k is null
       or (nullif(p_plan ->> 'k_prima', '') is not null and ((p_plan ->> 'k_prima') || '-01')::date <> v_k) then
      raise exception 'periodo_cambio' using errcode = 'AG001';
    end if;
    if v_per <= v_k then
      raise exception 'sigue_vencida' using errcode = 'AG001';
    end if;
    if v_per < date_trunc('month', v_c.fecha_compra)::date then
      raise exception 'llegada_antes_de_compra' using errcode = 'AG001';
    end if;
    if v_motivo is null or char_length(v_motivo) > 300 then
      raise exception 'motivo_requerido' using errcode = 'AG001';
    end if;
    if v_causa is null then
      raise exception 'causa_requerida' using errcode = 'AG001';
    end if;
    if jsonb_array_length(v_movs) = 0 then
      raise exception 'sin_vencido' using errcode = 'AG001';
    end if;

    if exists (
      select 1 from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer)
      where m.linea_id is null or m.entrega_id is null or m.unidades is null or m.unidades <= 0
    ) then
      raise exception 'plan invalido: movimiento mal formado' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid)
      left join public.compra_lineas l on l.id = m.linea_id
      left join public.compra_linea_entregas e on e.id = m.entrega_id
      where l.id is null or l.compra_id <> v_compra or not l.activo or e.id is null or e.linea_id <> l.id
    ) then
      raise exception 'no_pertenece' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_movs) as m(entrega_id uuid)
      join public.compra_linea_entregas e on e.id = m.entrega_id
      where e.periodo > v_k
    ) then
      raise exception 'no_vencida' using errcode = 'AG001';
    end if;
    if exists (
      select 1
      from (
        select m.linea_id, sum(m.unidades) as u
        from jsonb_to_recordset(v_movs) as m(linea_id uuid, unidades integer)
        group by m.linea_id
      ) s
      join public.compra_lineas l on l.id = s.linea_id
      where s.u > l.unidades - l.unidades_recibidas - l.unidades_canceladas
    ) then
      raise exception 'excede_entrega' using errcode = 'AG001';
    end if;

    select array_agg(distinct m.linea_id), array_agg(distinct m.entrega_id), sum(m.unidades)::integer
      into v_lineas, v_origen, v_total
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer);
    select array_agg(distinct to_char(e.periodo, 'YYYY-MM') order by to_char(e.periodo, 'YYYY-MM'))
      into v_desde
      from public.compra_linea_entregas e
     where e.id = any (v_origen);

    select coalesce(jsonb_agg(jsonb_build_object(
             'asignacion_id', null,
             'entrega_id', m.entrega_id,
             'linea_id', m.linea_id,
             'compra_id', v_compra,
             'unidades', m.unidades,
             'destino', jsonb_build_object('periodo', p_plan ->> 'periodo', 'embarque_id', null, 'paquete_id', null))), '[]'::jsonb)
      into v_mm
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer);

    v_antes := public.compra_foto(v_compra) || public.compra_foto_entregas(v_compra);

    perform public.agrupador_mover_entregas(v_mm, coalesce(p_plan -> 'repartos', '[]'::jsonb), p_actor);

    if exists (
      select 1
      from jsonb_to_recordset(coalesce(p_plan -> 'entregas', '[]'::jsonb)) as x(linea_id uuid, periodo text, unidades integer)
      where coalesce(
              (select e.unidades from public.compra_linea_entregas e
                where e.linea_id = x.linea_id and e.periodo = (left(x.periodo, 7) || '-01')::date),
              0
            ) <> x.unidades
    ) then
      raise exception 'plan inconsistente: las entregas que dejo la base no coinciden con el plan' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from public.compra_linea_entregas e
      join public.compra_lineas l on l.id = e.linea_id
      where l.id = any (v_lineas)
        and l.tipo <> 'especifica'
        and (e.periodo = v_per or e.id = any (v_origen))
        and coalesce((select sum(r.unidades) from public.compra_linea_repartos r where r.entrega_id = e.id), 0) <> e.unidades
    ) then
      raise exception 'reparto_sin_vector' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from public.compra_lineas l
      where l.id = any (v_lineas)
        and coalesce((select sum(e.unidades) from public.compra_linea_entregas e where e.linea_id = l.id), 0) <> l.unidades
    ) then
      raise exception 'invariante I3: la suma de las entregas ya no es la de la linea' using errcode = 'AG002';
    end if;
    if exists (
      select 1 from public.compra_lineas l
      where l.id = any (v_lineas)
        and (select count(*) from public.compra_linea_entregas e where e.linea_id = l.id) > 24
    ) then
      raise exception 'max_entregas' using errcode = 'AG001';
    end if;

    v_estado := public.compra_recalcular_estado(v_compra);
    update public.compras
       set revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_compra
     returning revision into v_rev;

    select string_agg(public.compra_mes_corto((d || '-01')::date), ', ' order by d) into v_desde_txt from unnest(v_desde) d;
    if position(', ' in v_desde_txt) > 0 then
      v_desde_txt := regexp_replace(v_desde_txt, ', ([^,]*)$', ' y \1');
    end if;

    insert into public.compra_eventos (compra_id, linea_id, accion, antes, despues, motivo, causa, resumen, perfil_id, usuario_nombre)
    values (
      v_compra,
      case when cardinality(v_lineas) = 1 then v_lineas[1] else null end,
      'reprogramar_suelta',
      v_antes,
      public.compra_foto(v_compra) || public.compra_foto_entregas(v_compra),
      left(v_motivo, 300),
      v_causa,
      left(coalesce(nullif(btrim(p_plan ->> 'resumen'), ''),
                    format('%s → %s (%s u)', v_desde_txt, public.compra_mes_corto(v_per), v_total)), 300),
      v_perfil,
      v_nombre_actor
    );

    return jsonb_build_object(
      'ok', true, 'compra_id', v_compra, 'numero', v_c.numero, 'revision', v_rev, 'estado', v_estado,
      'desde', to_jsonb(v_desde), 'hacia', p_plan ->> 'periodo', 'unidades', v_total
    );
  exception
    when sqlstate 'AG001' then
      return jsonb_build_object('ok', false, 'motivo', sqlerrm);
  end;
end;
$$;

revoke execute on function public.reprogramar_compra_suelta(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.reprogramar_compra_suelta(jsonb, jsonb) to service_role;

comment on function public.reprogramar_compra_suelta(jsonb, jsonb) is
  'M8 08e: reprograma una compra sin embarque entera: mueve sus partes sueltas vencidas (entregas <= k prima) a un mes posterior a k prima con agrupador_mover_entregas (destino sin embarque: funde con la entrega de ese mes o la crea, y escribe los repartos). Bloquea la compra y compara revision. Motivos: no_encontrada, compra_cambio, no_editable, periodo_cambio, sigue_vencida, llegada_antes_de_compra, motivo_requerido, causa_requerida, sin_vencido, no_pertenece, no_vencida, excede_entrega, reparto_sin_vector, max_entregas. Recalcula, sube revision y deja el evento reprogramar_suelta con motivo y causa. Todo rechazo deshace lo escrito. Solo service_role.';

-- ===========================================================================================================================================
-- 6. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
-- `revoke all ... from service_role` y luego el grant exacto: repetible. `update` hace falta para la reversión (y para el `set null` de las
-- FK a perfiles, que corre con los privilegios del dueño); el trigger limita qué puede cambiar. Sin `delete`, `truncate`, `trigger` ni
-- `references`. Las columnas nuevas de `compra_linea_recepciones` y `compra_eventos` heredan los privilegios de su tabla (0025 y 0035).
alter table public.compra_cierres_llegada enable row level security;

revoke all on public.compra_cierres_llegada from public, anon, authenticated, service_role;
grant select, insert, update on public.compra_cierres_llegada to service_role;

-- ===========================================================================================================================================
-- 7. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0050_cierre_llegadas', 'M8 08e 0.24.0: compra_cierres_llegada (casi inmutable), recepciones dirigidas (entrega_id, cierre_id), compra_eventos.causa; flujo_k_prima, compra_mes_corto, cerrar_llegadas, deshacer_cierre_llegada, reprogramar_compra_suelta; registrar_recepciones, quitar_recepcion, compra_foto, agrupador_mover_entregas y guardar_linea con la misma firma')
on conflict (nombre) do nothing;
