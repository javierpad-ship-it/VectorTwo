-- M7 07i · Seguimiento mensual del año en curso con alerta de desvío (versión 0.21.0 · M7 j).
--
-- Ficha: docs/modulos/07i-seguimiento-mensual.md (§2.2 la tabla, §2.3 la función de lectura, §2.4 esta migración, §5.9 SG12, SG14 y
-- SG17). Decisiones 174 a 180 (la 180 dice que la 0043 es del seguimiento).
-- NUMERACIÓN: la 0043 es la siguiente libre al construir (aplicadas 0000-0025, 0027, 0029-0042; 0026 y 0028 reservadas). La
-- «0043_reaceptar_propuesta.sql» de 07g §13 quedó ABANDONADA sin aplicarse (vivió solo en `git stash@{0}`); de ella se toma únicamente el
-- `create or replace` de `devolver_cola_larga` con S1 y S2 (sección 3). La mesa de decisión (07j, `0.22.0 · M7 k`) toma la siguiente
-- libre (hoy 0044_mesa_decision.sql).
-- Depende de 0000 (`tg_set_updated_at`), 0001 (`generos`, `mundos`, `genero_mundo_linea`, `equivalencias`), 0002 y 0010 (`marcas`,
-- `marcas_unidad`), 0004 (`tiendas`), 0006 (`perfiles`), 0007 (`cargas_venta_stock`, `venta_stock_vigente`), 0018 (`proyecciones`,
-- `proyeccion_filas`, `proyeccion_fila_anios`), 0031 (`proyeccion_lotes`, `proyeccion_lote_filas`, `respuesta_lote_proyeccion`), 0035
-- (`migraciones_aplicadas` y la regla de privilegios de las tablas de solo inserción) y 0042 (`devolver_cola_larga`, `anterior`,
-- `deshace_lote_id`).
--
-- SE APLICA ANTES DEL CÓDIGO DE 0.21.0, con el código de 0.20.0 desplegado: es inocua para él. Solo hay:
--   1. `revisiones_seguimiento`: tabla NUEVA de solo inserción (una fila por acto de revisión de una alerta de desvío), con su trigger de
--      inmutabilidad, RLS sin políticas y `select, insert` para `service_role`.
--   2. `venta_seguimiento(p jsonb)`: función NUEVA de solo lectura (venta publicada por fila x tienda de la ventana y del mismo periodo del
--      año anterior).
--   3. `create or replace` de `devolver_cola_larga(p jsonb)` con los dos arreglos de seguridad diferidos de la 0.20.0 (S1 y S2, 07g
--      §13.1). Su contrato no cambia en nada más (mismo payload, mismos códigos DC001-DC009, mismos resultados por fila): el código de
--      0.20.0 que la llama sigue funcionando igual.
-- NO toca ningún registro de proyecciones ([P7]: la reparación de la cerrada guardada antes del arreglo de la decisión 149 sigue
-- pendiente de Javier; el seguimiento la sobrelleva con Σ `meses` y el aviso `meses_descuadrados`). No toca `venta_stock_vigente` ni
-- ninguna otra función o tabla existente. Sin seed ni backfill.
--
-- Idempotente: `create table if not exists`, `create index if not exists`, `create or replace function`, `create or replace trigger`,
-- `revoke`/`grant`/`comment` repetibles y registro final con `on conflict do nothing`. Sin `do $$ ... $$`. Sin `drop`, `delete`,
-- `truncate` ni `update` A NIVEL DE MIGRACIÓN; dentro de `devolver_cola_larga` sí hay `insert` y `update` (es su trabajo, sin cambios
-- respecto de la 0042). Los cuerpos van sin comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`): lo que hay que
-- saber de cada uno está aquí, encima. Todos los identificadores miden <= 63 caracteres.
--
-- Seguridad: RLS activo y SIN políticas en la tabla nueva (solo entra el backend con `service_role`); `anon` y `authenticated` sin
-- privilegios; `service_role` solo `select, insert` (regla de la 0035 y H-6 de la 0040). Funciones `security invoker`, `search_path`
-- vacío, todo calificado con esquema, sin SQL dinámico, `execute` solo para `service_role`. `venta_seguimiento` lee de
-- `venta_stock_vigente` ÚNICAMENTE `unidades` (ni soles, ni costo, ni stock: por eso esas columnas no se nombran en este archivo).

-- ---------------------------------------------------------------------------
-- 1. `revisiones_seguimiento` (solo inserción; ficha §2.2)
-- ---------------------------------------------------------------------------
-- Una fila por acto de revisión («Confirmar el plan» con nota o «Ajustar») de una alerta de desvío de un nodo (total, género,
-- género x mundo o GML) del seguimiento contra una proyección cerrada. Plantilla: `aprobaciones_direccion` (0041). La escribe el servidor
-- con un `insert` directo desde `src/lib/seguimiento/consultas.ts` (sin función: no hay invariante entre filas y dos revisiones
-- simultáneas del mismo nodo no hacen daño; manda la más reciente). Quién revisa y la `foto` salen del servidor, nunca del cliente.
--
-- Por qué cada columna es como es:
--   * `proyeccion_id` con `restrict`: la referencia revisada. Solo se revisan cerradas, que nunca se eliminan (`eliminarProyeccion` solo
--     borra proyecciones en trabajo sin decisiones), así que el `restrict` no le quita nada a M7 y protege el historial.
--   * `hasta_ventana` = ÚLTIMO MES DE LA VENTANA (max(W)) que vio quien revisó (I1), primer día de un mes del mismo `anio`. Con la
--     referencia fija, la ventana va de k+1 a `hasta_ventana`, así que esta columna y `huella_cargas` identifican exactamente qué venta
--     se revisó. NO es el último mes publicado (k'): al publicarse enero del año siguiente k' cambia pero la ventana no (no pasa de
--     diciembre), y se habrían reabierto revisiones sin dato nuevo. k' queda en la `foto`.
--   * `huella_cargas`: `huellaCargas` (md5 de 32 hex) de las cargas de los meses de la ventana. Si se vuelve a publicar un mes de la
--     ventana, la huella cambia y la alerta se reabre.
--   * Tres FK (`genero_id`, `mundo_id`, `gml_id`) con `restrict` y no una `clave text`: impiden revisiones de nodos inexistentes y dan
--     nombre al leer el historial. El GML ya lleva su género y mundo, así que no se repiten (lo exige `revisiones_seguimiento_ambito_check`).
--   * `diagnostico`: solo los cuatro que alertan (§5.4), incluido `plan_corto` (I4). La cobertura de los hijos por el padre (I7) compara
--     contra esta columna. `semaforo`: solo `ambar` o `rojo` (verde y gris no alertan).
--   * `nota`: <= 500; con `confirmar` es obligatoria y de 10 caracteres o más sin contar espacios de los bordes
--     (`revisiones_seguimiento_nota_check`); la misma regla vive en zod.
--   * `foto`: cifras del nodo al revisar (`FotoRevisionApi`, ficha §3.2), con los umbrales y la versión de las fórmulas, para leer la
--     revisión igual aunque cambien. Hasta 16 KB (un nodo son unas 30 cifras).
--   * `perfil_id` con `set null` para no impedir eliminar un usuario: quedan el nombre y el rol. `rol`: admin o planner (la página es de
--     `requirePlanner`; el comprador no ve Planificación).
--   * `activo` y `updated_at` van por convención y no se usan: una revisión no se «desactiva», se registra otra.
-- A propósito NO hay único por (proyeccion_id, hasta_ventana, ambito, nodo): se puede revisar dos veces la misma ventana (confirmar y
-- después ajustar); la vigente es la más reciente (§5.5).
--
-- DOS checks repartidos entre columna y tabla con nombres distintos: `..._ambito_catalogo_check` (valor del catálogo) y
-- `..._ambito_check` (qué ids lleva cada ámbito, el nombre que cita la ficha); `..._nota_len_check` (largo) y `..._nota_check`
-- (confirmar exige nota). `hasta_ventana` lleva dos checks de tabla: primer día de mes y mismo año que `anio`.
create table if not exists public.revisiones_seguimiento (
  id uuid primary key default gen_random_uuid(),
  proyeccion_id uuid not null
    constraint revisiones_seguimiento_proyeccion_id_fkey
      references public.proyecciones(id) on delete restrict,
  anio integer not null
    constraint revisiones_seguimiento_anio_check
      check (anio between 2024 and 2100),
  hasta_ventana date not null,
  huella_cargas text not null
    constraint revisiones_seguimiento_huella_cargas_check
      check (huella_cargas ~ '^[0-9a-f]{32}$'),
  ambito text not null
    constraint revisiones_seguimiento_ambito_catalogo_check
      check (ambito in ('total', 'genero', 'genero_mundo', 'gml')),
  genero_id uuid
    constraint revisiones_seguimiento_genero_id_fkey
      references public.generos(id) on delete restrict,
  mundo_id uuid
    constraint revisiones_seguimiento_mundo_id_fkey
      references public.mundos(id) on delete restrict,
  gml_id uuid
    constraint revisiones_seguimiento_gml_id_fkey
      references public.genero_mundo_linea(id) on delete restrict,
  accion text not null
    constraint revisiones_seguimiento_accion_check
      check (accion in ('confirmar', 'ajustar')),
  nota text
    constraint revisiones_seguimiento_nota_len_check
      check (nota is null or char_length(nota) <= 500),
  diagnostico text not null
    constraint revisiones_seguimiento_diagnostico_check
      check (diagnostico in ('plan_inalcanzable', 'venta_floja', 'venta_fuerte', 'plan_corto')),
  semaforo text not null
    constraint revisiones_seguimiento_semaforo_check
      check (semaforo in ('ambar', 'rojo')),
  foto jsonb not null
    constraint revisiones_seguimiento_foto_objeto_check
      check (jsonb_typeof(foto) = 'object')
    constraint revisiones_seguimiento_foto_tamano_check
      check (pg_column_size(foto) <= 16384),
  perfil_id uuid
    constraint revisiones_seguimiento_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null
    constraint revisiones_seguimiento_usuario_nombre_len_check
      check (char_length(usuario_nombre) between 1 and 200),
  rol text not null
    constraint revisiones_seguimiento_rol_check
      check (rol in ('admin', 'planner')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint revisiones_seguimiento_hasta_ventana_dia_check
    check (extract(day from hasta_ventana) = 1),
  constraint revisiones_seguimiento_hasta_ventana_anio_check
    check (extract(year from hasta_ventana) = anio),
  constraint revisiones_seguimiento_ambito_check
    check (
      (ambito = 'total' and genero_id is null and mundo_id is null and gml_id is null)
      or (ambito = 'genero' and genero_id is not null and mundo_id is null and gml_id is null)
      or (ambito = 'genero_mundo' and genero_id is not null and mundo_id is not null and gml_id is null)
      or (ambito = 'gml' and genero_id is null and mundo_id is null and gml_id is not null)
    ),
  constraint revisiones_seguimiento_nota_check
    check (accion = 'ajustar' or (nota is not null and char_length(btrim(nota)) >= 10))
);

-- Las revisiones de la referencia en la ventana actual (la lectura de cada pantalla: referencia, hasta_ventana, ámbito y las más
-- recientes primero); su prefijo (proyeccion_id) cubre la FK. Los otros cuatro cubren las FK `restrict` y `set null` (borrar un género,
-- un mundo, un nodo o un perfil busca sus revisiones por esa columna).
create index if not exists revisiones_seguimiento_vigentes_idx
  on public.revisiones_seguimiento (proyeccion_id, hasta_ventana, ambito, created_at desc);
create index if not exists revisiones_seguimiento_genero_id_idx
  on public.revisiones_seguimiento (genero_id);
create index if not exists revisiones_seguimiento_mundo_id_idx
  on public.revisiones_seguimiento (mundo_id);
create index if not exists revisiones_seguimiento_gml_id_idx
  on public.revisiones_seguimiento (gml_id);
create index if not exists revisiones_seguimiento_perfil_id_idx
  on public.revisiones_seguimiento (perfil_id);

comment on table public.revisiones_seguimiento is
  'M7 07i 0.21.0: una fila por acto de revision (confirmar con nota o ajustar) de una alerta de desvio del seguimiento mensual sobre un nodo (total, genero, genero_mundo o gml) de una proyeccion cerrada (la que usa Compras). INMUTABLE (insert-only): tg_revisiones_seguimiento_inmutable rechaza update, delete y truncate, tambien para service_role; excepcion: perfil_id a NULL. Vigente = la mas reciente con la misma referencia, nodo, hasta_ventana y huella_cargas; la de un genero_mundo o un genero cubre a sus hijos con el mismo diagnostico. La escribe el servidor con insert directo (src/lib/seguimiento/consultas.ts). No bloquea nada (decision 179).';
comment on column public.revisiones_seguimiento.hasta_ventana is
  'M7 07i (I1): ultimo mes de la ventana (max(W), primer dia de mes del mismo anio) que vio quien reviso. Con la referencia fija, la ventana va de k+1 a hasta_ventana. No es el ultimo mes publicado (k_prima, que va en la foto): publicar enero del anio siguiente no reabre nada.';
comment on column public.revisiones_seguimiento.huella_cargas is
  'M7 07i: huellaCargas (md5 de 32 hex) de las cargas publicadas de los meses de la ventana al revisar. Si se vuelve a publicar un mes de la ventana, la huella cambia y la alerta se reabre.';
comment on column public.revisiones_seguimiento.diagnostico is
  'M7 07i (5.4): diagnostico del nodo al revisar; solo los que alertan: plan_inalcanzable, venta_floja, venta_fuerte, plan_corto. La cobertura de los hijos (I7) exige el mismo diagnostico.';
comment on column public.revisiones_seguimiento.foto is
  'M7 07i: cifras del nodo al revisar (FotoRevisionApi de la ficha 07i 3.2: plan, real, ritmo, desvios, anio anterior comparable, plan anual, anual vigente, descuadre_u, cierre estimado, meses, k_prima, hasta_periodo, umbrales y version_seguimiento). La calcula el servidor; el cliente nunca la manda. Hasta 16 KB.';

-- ---------------------------------------------------------------------------
-- 1.1 Trigger de inmutabilidad (por fila y por sentencia)
-- ---------------------------------------------------------------------------
-- Mismo patrón que `tg_aprobaciones_direccion_inmutable` (0041): rechaza DELETE, TRUNCATE (trigger por sentencia: uno por fila no lo
-- cubre) y todo UPDATE salvo el que SOLO pone `perfil_id` en NULL (lo emite la FK `on delete set null` al borrar un perfil), con todo lo
-- demás igual. Vale para TODOS los roles, `service_role` y el dueño incluidos. SQLSTATE `restrict_violation` (23001). Las ramas de
-- DELETE y TRUNCATE no tocan `old` ni `new` (en TRUNCATE no existen).
-- ORDEN DE TRIGGERS: los `before update` de una tabla se disparan por orden alfabético de nombre. `revisiones_seguimiento_inmutable`
-- corre ANTES que `set_updated_at`, así que cuando compara `new` con `old` el `updated_at` aún no cambió. No renombrar ninguno de los
-- dos de forma que se invierta ese orden (el humo borra un perfil y comprueba que `perfil_id` queda en NULL).
create or replace function public.tg_revisiones_seguimiento_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.perfil_id is not null
       and new.perfil_id is null
       and (to_jsonb(new) - 'perfil_id') = (to_jsonb(old) - 'perfil_id') then
      return new;
    end if;
  end if;
  raise exception 'revisiones_seguimiento es un registro inmutable'
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_revisiones_seguimiento_inmutable() from public, anon, authenticated;
grant execute on function public.tg_revisiones_seguimiento_inmutable() to service_role;

comment on function public.tg_revisiones_seguimiento_inmutable() is
  'M7 07i: trigger de revisiones_seguimiento. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL (FK set null). Vale tambien para service_role.';

create or replace trigger revisiones_seguimiento_inmutable
  before update or delete on public.revisiones_seguimiento
  for each row execute function public.tg_revisiones_seguimiento_inmutable();
create or replace trigger revisiones_seguimiento_sin_vaciado
  before truncate on public.revisiones_seguimiento
  for each statement execute function public.tg_revisiones_seguimiento_inmutable();

-- Por convención (no se dispara en la práctica: el único update admitido es el de la FK `set null`).
create or replace trigger set_updated_at
  before update on public.revisiones_seguimiento
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. `venta_seguimiento(p jsonb) returns jsonb` (ficha §2.3)
-- ---------------------------------------------------------------------------
-- Por qué una función nueva: `tablero_venta` (0041) agrupa por (tienda, periodo), (equivalencia, agrupación) y (unidad de marca) por
-- separado, nunca por fila x tienda; `venta_tienda_nodos` (0033) da tienda x mes sin agrupación de marca; `venta_proyeccion` da venta por
-- fila con W12, stock y CD y es la lectura más cara de M7; leer `venta_stock_vigente` directo pasa el corte de 1 000 filas de PostgREST.
-- La única que la nombra es `src/lib/seguimiento/consultas.ts`.
--
-- Entrada (`p`, ya validada por el servidor):
--   { proyeccion_id: uuid,              la referencia: decide el NIVEL de cada GML (ver «identidad»)
--     desde, hasta: date,               la ventana del año Y (primer día de mes, inclusive)
--     desde_ant, hasta_ant: date,       el mismo periodo de Y-1 (inclusive)
--     gml_ids: uuid[] | null,           null o ausente = todos los GML (lista); uno o pocos = detalle; [] = ninguno
--     tiendas_mismas: uuid[] | null,    si viene, esas tiendas se suman en UN grupo "m" (lista); si es null, cada tienda va sola (detalle)
--     por_mes: boolean }                false (o ausente) = suma del rango; true = un valor por mes
-- Salida (UN jsonb, una sola sentencia = un solo estado de los datos):
--   { cargas: { "aaaa-mm": carga_id },                       las publicadas de LOS DOS rangos (para la huella de cargas)
--     claves: [ [gml_id, eq_nodo | null, agrupacion_marca_id], ... ],   diccionario
--     grupos: [ "m" | tienda_id, ... ],                       diccionario ("m" primero, luego las tiendas por id en orden "C")
--     u:      [ [i_clave, i_grupo, mes | 0, u_actual, u_anterior], ... ] }   enteros netos
--
-- Reglas:
--   * IDENTIDAD de la fila, como `tablero_venta`: GML por `equivalencias.genero_mundo_linea_id`; agrupación de marca por la UNIDAD de
--     marca (`marcas_unidad` -> `marcas.agrupacion_marca_id` de la cabecera del conjunto); `eq_nodo` = la equivalencia SOLO si la
--     referencia tiene alguna fila ACTIVA de ese GML proyectada a nivel GMLE (`equivalencia_id` no nulo; el check de la 0018 ata
--     `nivel_proyectado = 'GMLE'` a eso), y null en otro caso. Es el nivel CON QUE SE CERRÓ el plan, no el `nivel_planificacion` de hoy
--     del nodo (R1). Sin `proyeccion_id` (o con uno que no existe) todo va a nivel GML.
--   * Solo tiendas `tipo = 'Tienda'`: el CD nunca entra (SG14). No filtra por `activo` de tiendas ni de equivalencias (como 0033): la
--     venta de una tienda cerrada o desactivada cuenta; el servidor decide su segmento con los `bloques` de la referencia.
--   * Solo `unidades`, netas (las devoluciones restan, sin filtrar signos). Ni soles, ni costo, ni stock.
--   * `mes` = número de mes (1 a 12) del periodo con `por_mes`; así el mes de la ventana y el del año anterior caen en la misma tupla
--     (la ventana nunca cruza de año: va de k+1 a lo sumo a diciembre). Sin `por_mes`, `mes = 0` y se suma todo el rango.
--   * Una tupla por (clave, grupo, mes) con u_actual o u_anterior distinto de 0: no se inventan ceros (una clave cuya venta neta da 0
--     en los dos rangos no sale). `u_actual` cuenta lo que cae en [desde, hasta] y `u_anterior` lo que cae en [desde_ant, hasta_ant].
--   * Rangos con un extremo nulo o con desde > hasta no aportan nada (una comparación con null no es verdadera): un rango vacío da 0 en
--     su columna y no aparece en `cargas`.
--   * `cargas` sale del mismo CTE que filtra la venta (mismo estado de datos); hay a lo sumo una carga publicada por periodo.
--   * Orden determinista: claves por (gml_id, eq_nodo con null primero, agrupacion_marca_id); grupos "m" primero y luego por texto
--     `collate "C"`; `u` por (i_clave, i_grupo, mes). Mismos datos, mismo documento (SG16).
--   * PREAGREGA por (equivalencia, marca, tienda, periodo) sobre las cargas de los dos rangos (entra por la PK de `venta_stock_mensual`,
--     que empieza por `carga_id`) y solo después sube a la clave, como 0033. `work_mem` 16 MB como las lecturas pesadas de la 0037 (un
--     `create or replace` futuro debe repetir el `set`, ver la advertencia de la 0037).
--   * Tamaño: en lista, claves x (1 + tiendas con plan propio + tiendas fuera + mismas no comparables); la consulta C5 de la ficha lo
--     mide. Objetivo de la ficha: lista < 3 s y < 2 MB; detalle < 1 s (medición después de aplicar, ficha §12).
-- `stable`, `security invoker`, `search_path` vacío, todo calificado; `execute` solo para `service_role`.
create or replace function public.venta_seguimiento(p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
set work_mem = '16MB'
as $$
  with a as materialized (
    select
      nullif(p ->> 'proyeccion_id', '')::uuid as proy,
      nullif(p ->> 'desde', '')::date as desde,
      nullif(p ->> 'hasta', '')::date as hasta,
      nullif(p ->> 'desde_ant', '')::date as desde_ant,
      nullif(p ->> 'hasta_ant', '')::date as hasta_ant,
      case when jsonb_typeof(p -> 'gml_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'gml_ids'))::uuid[] end as gml_ids,
      case when jsonb_typeof(p -> 'tiendas_mismas') = 'array'
           then array(select jsonb_array_elements_text(p -> 'tiendas_mismas'))::uuid[] end as mismas,
      coalesce((p ->> 'por_mes')::boolean, false) as por_mes
  ),
  per as materialized (
    select c.id, c.periodo
    from public.cargas_venta_stock c
    where c.estado = 'publicada'
      and (
        (c.periodo >= (select a.desde from a) and c.periodo <= (select a.hasta from a))
        or (c.periodo >= (select a.desde_ant from a) and c.periodo <= (select a.hasta_ant from a))
      )
  ),
  eqs as materialized (
    select e.id, e.genero_mundo_linea_id as gml_id
    from public.equivalencias e
    where (select a.gml_ids from a) is null
       or e.genero_mundo_linea_id = any ((select a.gml_ids from a)::uuid[])
  ),
  ge as materialized (
    select distinct f.gml_id
    from public.proyeccion_filas f
    where f.proyeccion_id = (select a.proy from a)
      and f.activo
      and f.equivalencia_id is not null
  ),
  pre as materialized (
    select
      v.equivalencia_id,
      v.marca_id,
      v.tienda_id,
      v.periodo,
      sum(v.unidades)::bigint as u
    from public.venta_stock_vigente v
    join per on per.id = v.carga_id
    join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
    join eqs q on q.id = v.equivalencia_id
    group by v.equivalencia_id, v.marca_id, v.tienda_id, v.periodo
  ),
  k as materialized (
    select
      q.gml_id,
      case when q.gml_id in (select ge.gml_id from ge) then x.equivalencia_id
           else '00000000-0000-0000-0000-000000000000'::uuid end as eq_nodo,
      cab.agrupacion_marca_id as am_id,
      case when x.tienda_id = any (coalesce((select a.mismas from a), '{}'::uuid[])) then 'm'
           else x.tienda_id::text end as g,
      case when (select a.por_mes from a) then extract(month from x.periodo)::integer else 0 end as mes,
      coalesce(sum(x.u) filter (
        where x.periodo >= (select a.desde from a) and x.periodo <= (select a.hasta from a)
      ), 0)::bigint as u_act,
      coalesce(sum(x.u) filter (
        where x.periodo >= (select a.desde_ant from a) and x.periodo <= (select a.hasta_ant from a)
      ), 0)::bigint as u_ant
    from pre x
    join eqs q on q.id = x.equivalencia_id
    join public.marcas_unidad mu on mu.marca_id = x.marca_id
    join public.marcas cab on cab.id = mu.unidad_marca_id
    group by 1, 2, 3, 4, 5
  ),
  kz as materialized (
    select y.*
    from k y
    where y.u_act <> 0
       or y.u_ant <> 0
  ),
  cl as materialized (
    select
      z.gml_id,
      z.eq_nodo,
      z.am_id,
      (row_number() over (order by z.gml_id, z.eq_nodo, z.am_id) - 1)::integer as i
    from (select distinct y.gml_id, y.eq_nodo, y.am_id from kz y) z
  ),
  gr as materialized (
    select
      z.g,
      (row_number() over (order by (z.g <> 'm'), z.g collate "C") - 1)::integer as i
    from (select distinct y.g from kz y) z
  )
  select jsonb_build_object(
    'cargas', coalesce(
      (select jsonb_object_agg(to_char(per.periodo, 'YYYY-MM'), per.id order by per.periodo) from per),
      '{}'::jsonb),
    'claves', coalesce(
      (select jsonb_agg(
                jsonb_build_array(c.gml_id, nullif(c.eq_nodo, '00000000-0000-0000-0000-000000000000'::uuid), c.am_id)
                order by c.i)
         from cl c),
      '[]'::jsonb),
    'grupos', coalesce(
      (select jsonb_agg(g.g order by g.i) from gr g),
      '[]'::jsonb),
    'u', coalesce(
      (select jsonb_agg(jsonb_build_array(c.i, g.i, y.mes, y.u_act, y.u_ant) order by c.i, g.i, y.mes)
         from kz y
         join cl c on c.gml_id = y.gml_id and c.eq_nodo = y.eq_nodo and c.am_id = y.am_id
         join gr g on g.g = y.g),
      '[]'::jsonb)
  );
$$;

revoke execute on function public.venta_seguimiento(jsonb) from public, anon, authenticated;
grant execute on function public.venta_seguimiento(jsonb) to service_role;

comment on function public.venta_seguimiento(jsonb) is
  'M7 07i 0.21.0 (2.3): venta publicada para el seguimiento mensual, en un jsonb { cargas (aaaa-mm -> carga publicada de los dos rangos), claves [[gml_id, eq_nodo o null, agrupacion_marca_id]], grupos ["m" o tienda_id], u [[i_clave, i_grupo, mes o 0, u_actual, u_anterior]] }. p: proyeccion_id (decide el nivel: eq_nodo solo si la referencia tiene una fila activa GMLE de ese GML), desde/hasta (ventana de Y), desde_ant/hasta_ant (mismo periodo de Y-1), gml_ids (null = todos), tiendas_mismas (se suman en el grupo m; null = cada tienda sola), por_mes (mes 1-12 o 0). Agrupacion de marca por la unidad de marca. Solo tiendas tipo Tienda (sin CD) y solo unidades netas; sin tuplas en cero. Orden determinista. work_mem 16MB. Solo lectura. Solo service_role.';

-- ---------------------------------------------------------------------------
-- 3. `devolver_cola_larga(p jsonb)`: S1 y S2 (07g §13.1), sin otros cambios
-- ---------------------------------------------------------------------------
-- Bloque tomado TAL CUAL de la sección «2.» de la 0043_reaceptar_propuesta.sql abandonada (`git show
-- 'stash@{0}^3:supabase/migrations/0043_reaceptar_propuesta.sql'`, líneas 629 a 1111: este encabezado, el cuerpo, `revoke`, `grant` y
-- `comment`), validado allí en local con su humo. Solo cambian el título de la sección y este párrafo, que se añade. Frente a la 0042,
-- el cuerpo difiere ÚNICAMENTE en S1 (la comprobación de `fila_clave` en la pasada de lectura del payload) y S2 (`v_por_esp`, el
-- `for key share` del perfil y la comparación de `decidido_por_id` con él); un `diff` de los dos cuerpos lo muestra (R10).
-- Cuerpo idéntico al de la 0042 salvo dos arreglos de seguridad que la revisión de la 0.20.0 dejó diferidos (07h §8.1 «Construido»).
-- Su contrato (payload, pasos, códigos DC001-DC009 y resultados por fila) es el del comentario de la 0042, que sigue valiendo.
--   S1. Para TODA fila del payload (también las que traen `rechazo`): si trae `fila_id` y esa fila es de esta proyección, su
--       `fila_clave` debe ser `proyeccion_filas.clave` de esa fila; si no, DC007 `payload_invalido` y nada se escribe. Antes una línea
--       podía quedar guardada con la clave de OTRA fila, y el deshacer busca la línea por `(fila_clave, anio)`: ahora busca sobre una
--       clave verificada. Un `fila_id` que no es de la proyección sigue como antes (las filas sin `rechazo` dan `cambio_concurrente`
--       o DC007 al leer sus registros; la línea se guarda con `fila_id` null).
--   S2. En `revertir_cola_larga`, si el `decidido_por_id` de la foto `anterior` ya no existe en `perfiles` (FK `on delete set null`),
--       se restaura `decidido_por_id = null` conservando `decidido_por_nombre`, en lugar de un 500 por la FK (23503) al escribir. La
--       comparación del `set` con la foto acepta EXACTAMENTE ese valor: el id de la foto si su perfil existe, o null si no existe (un
--       null con el perfil vivo, o el id con el perfil borrado, siguen siendo DC007). El perfil se bloquea `for key share` en la
--       pasada 1 para que no pueda borrarse entre la comprobación y la escritura. TypeScript manda lo mismo y lo marca
--       (`autor_borrado`). Las demás columnas de la foto se comparan igual que antes.
-- `revoke`/`grant` se repiten (un `create or replace` conserva los privilegios, pero así el archivo es autosuficiente).
create or replace function public.devolver_cola_larga(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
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
                 decision_lote_id = case when v_set ? 'decision_lote_id' then v_x.decision_lote_id else a.decision_lote_id end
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
  'M7 07h 0.20.0 (8.1 b), con S1 y S2 de 07g 0.21.0 (13.1): escribe un lote devolver_cola_larga (limpia la decision de registros de filas base aceptados tal cual: origen propuesta, decidido = propuesta_al_decidir = decidido_esperado, sin IA; con o sin lote; nunca manual) o revertir_cola_larga (deshace_lote_id: restaura exactamente la foto anterior en los que siguen sin decidir; si el perfil del autor ya no existe, decidido_por_id null conservando el nombre). fila_clave debe ser la clave de fila_id (DC007). Candado for no key update de la proyeccion antes de la idempotencia por lote.id (repetido o DC004). Estado DC001, calculo vivo DC002, calculado_at DC003, lote deshecho DC005. Pasada 1 for update en orden (fila_id, anio) y veredictos; pasada 2 update con la lista fija de 07g. Lineas con anterior y cabecera al final; resumen con la forma de 07g. Solo service_role.';

-- ---------------------------------------------------------------------------
-- 4. RLS (sin políticas: solo el backend con service_role) y privilegios de la tabla nueva
-- ---------------------------------------------------------------------------
alter table public.revisiones_seguimiento enable row level security;

-- Tabla de solo inserción (regla de la 0035, H-6 de la 0040): `service_role` solo lee e inserta. Sin update, delete, truncate,
-- references ni trigger; el trigger de inmutabilidad queda como segunda barrera (la que vale para el dueño). La FK `set null` de
-- `perfil_id` corre con los privilegios del dueño de la tabla, no con los de quien borra el perfil: no exige update a `service_role`.
-- `revoke all` primero porque los privilegios por defecto de la 0013 dan `all` a `service_role` (y a anon y authenticated en una base
-- nueva).
revoke all on public.revisiones_seguimiento from public, anon, authenticated, service_role;
grant select, insert on public.revisiones_seguimiento to service_role;

-- ---------------------------------------------------------------------------
-- 5. Registro de esta migración (convención de la 0035: la última sentencia)
-- ---------------------------------------------------------------------------
insert into public.migraciones_aplicadas (nombre, nota)
values ('0043_seguimiento_mensual', 'M7 07i 0.21.0: revisiones_seguimiento (solo insercion), venta_seguimiento (lectura) y devolver_cola_larga con S1 y S2')
on conflict (nombre) do nothing;
