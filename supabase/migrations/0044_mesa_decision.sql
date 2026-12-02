-- M7 07j · Mesa de decisión del objetivo anual por lámina, entrega E1 (versión 0.22.0 · M7 k). SIN NADA DE ESCRITURA EN LA PROYECCIÓN.
--
-- Ficha: docs/modulos/07j-mesa-de-decision.md (§2.1 las tablas, §2.3 las funciones marcadas E1, §5.3 decisiones y versiones, §5.11 el
-- importador, §5.13 las invariantes de base R10, R12, R13, R21, R31, R33, R35 y R39, §6.4 seguridad). Decisiones propuestas 181 a 197.
-- NUMERACIÓN: la 0044 es la siguiente libre tras la 0043 de 07i (aplicada en vector-two según el coordinador). La escritura en la
-- proyección (`aplicar_decision_mesa`, columnas nuevas de `proyeccion_lote_filas` y la clase `mesa` de `tablero_proyeccion`) es de la
-- 0045 de E2 [D10]: esta migración NO toca ninguna tabla ni función existente.
-- Depende de 0000 (`tg_set_updated_at`), 0001 (`generos`, `mundos`, `genero_mundo_linea`, `equivalencias`), 0002 (`agrupaciones_marca`),
-- 0003 y 0011 (`agrupaciones_estacionalidad.temporada`, `equivalencias.agrupacion_estacionalidad_id`), 0004 (`tiendas`), 0006
-- (`perfiles`), 0007 (`cargas_venta_stock`, `venta_stock_vigente`), 0018 (`proyecciones`, `proyeccion_filas`, `proyeccion_fila_anios`),
-- 0021 (avisos de cola larga en `proyeccion_fila_anios.avisos`) y 0035 (`migraciones_aplicadas` y la regla de privilegios de las tablas
-- de solo inserción). La venta por agrupación de la mesa la lee el servidor con `venta_seguimiento` de la 0043 (R10 de la ficha): aquí
-- no se nombra.
--
-- SE APLICA ANTES DEL CÓDIGO DE 0.22.0 y es inocua para el código desplegado (0.21.0): solo crea tablas y funciones NUEVAS.
--   1. Nueve tablas: `laminas`, `lamina_gml`, `lamina_grupos_gmle`, `lamina_grupo_equivalencias`, `plan_luis` y `mesa_corridas`
--      (editables; `mesa_corridas` solo en `activo`) y `mesa_valores_tienda`, `mesa_valores_prototipo` y `decisiones_lamina` (de SOLO
--      INSERCIÓN, con trigger de inmutabilidad por fila y por sentencia, como 07g, M14 y 07i).
--   2. Siete funciones: lecturas `mesa_venta_motor`, `mesa_vector2`, `mesa_leer_corrida` y `mesa_estado_laminas` (`sql stable`) y
--      escrituras `guardar_corrida_mesa`, `registrar_decision_lamina` e `importar_mesa_prototipo` (`plpgsql`), más los cuatro triggers
--      de inmutabilidad.
-- Sin seed ni backfill.
--
-- Idempotente: `create table if not exists`, `create index if not exists`, `create or replace function`, `create or replace trigger`,
-- `revoke`/`grant`/`comment` repetibles y registro final con `on conflict do nothing`. Sin `do $$ ... $$`. Sin `drop`, `delete`,
-- `truncate` ni `update` A NIVEL DE MIGRACIÓN (dentro de `importar_mesa_prototipo` hay UN `update`: desactivar el plan de Luis que se
-- reemplaza, §5.11). Los cuerpos van sin comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$`): lo que hay que
-- saber de cada uno está encima. Todos los identificadores miden <= 63 caracteres.
--
-- Seguridad (ficha §6.4): RLS activo y SIN políticas en las nueve tablas (solo entra el backend con `service_role`); `anon` y
-- `authenticated` sin privilegios; `service_role` con `select, insert, update` en las editables (en `mesa_corridas`, `update` solo de `activo`) y solo `select, insert` en las de solo
-- inserción (regla de la 0035 y H-6 de la 0040). Ninguna con `delete` ni `truncate`: retirar es desactivar. Funciones `security
-- invoker`, `search_path` vacío, todo calificado con esquema, sin SQL dinámico, `execute` solo para `service_role`. `mesa_venta_motor`
-- lee de `venta_stock_vigente` unidades, soles de venta, costo vendido y stock en unidades; NUNCA `stock_valorizado`.
--
-- CONVENCIÓN DE RESPUESTA de las tres funciones que escriben: los errores de REGLA vuelven en el jsonb como `{ "codigo": ... }`, sin
-- `raise` (patrón de `registrar_aprobacion_direccion` de M14; la ficha §2.3 lo pide con `codigo` para `lamina_cambio`), para que el
-- handler los traduzca a 400/404/409 sin interpretar mensajes. Un dato que viole un `check` de la tabla sí lanza la excepción del check:
-- zod ya lo validó y la base es la segunda barrera.

-- ===========================================================================================================================================
-- 1. `laminas` (editable; catálogo de láminas, ficha §2.1 a)
-- ===========================================================================================================================================
-- Por qué cada columna es como es:
--   * `id` texto y no uuid: es el SLUG estable que la spec y el prototipo ya usan como clave de sus decisiones (`m-urbano-polos`); así el
--     importador es idempotente sin tabla de equivalencias. Nunca se renombra (dividir o unir crea ids nuevos, E3).
--   * `genero_id`: el género del maestro; en Infantil, el SUBGÉNERO (NINAS, NINOS...). El grupo de pantalla (Hombre / Mujer / Infantil)
--     se deriva del código del género en TypeScript (`grupoPantallaDe`, S2): no es columna.
--   * `mundo_id`: un mundo por lámina; nulo solo en «Otras líneas menores» (`laminas_mundo_check`).
--   * `titulo` único entre activas por género, mundo (nulo = cero) y mayúsculas; «Otras» única por género entre activas.
--   * `luis_grupo`: la clave con que Luis planifica la lámina en `plan_luis` (varias láminas pueden compartirla).
--   * `origen` + `dividida_de`: cómo nació. `division` exige `dividida_de` y al revés (E3); nunca apunta a sí misma.
--   * `version_composicion`: sube con cada cambio de GML (E3); la aprobación queda `desactualizada` si su composición no coincide.
--   * `activo` con uso: retirar una lámina no la borra (las decisiones la citan con `restrict`).
create table if not exists public.laminas (
  id text primary key
    constraint laminas_id_check
      check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 80),
  genero_id uuid not null
    constraint laminas_genero_id_fkey
      references public.generos(id) on delete restrict,
  mundo_id uuid
    constraint laminas_mundo_id_fkey
      references public.mundos(id) on delete restrict,
  titulo text not null
    constraint laminas_titulo_len_check
      check (char_length(titulo) between 1 and 80),
  es_otras boolean not null default false,
  nota text
    constraint laminas_nota_len_check
      check (nota is null or char_length(nota) <= 300),
  luis_grupo text
    constraint laminas_luis_grupo_len_check
      check (luis_grupo is null or char_length(luis_grupo) between 1 and 80),
  orden integer,
  origen text not null
    constraint laminas_origen_check
      check (origen in ('prototipo', 'mesa', 'division')),
  dividida_de text
    constraint laminas_dividida_de_fkey
      references public.laminas(id) on delete restrict,
  version_composicion integer not null default 1
    constraint laminas_version_composicion_check
      check (version_composicion >= 1),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint laminas_mundo_check
    check (es_otras or mundo_id is not null),
  constraint laminas_division_check
    check ((origen = 'division') = (dividida_de is not null) and (dividida_de is null or dividida_de <> id))
);

create unique index if not exists laminas_titulo_activa_uniq
  on public.laminas (genero_id, coalesce(mundo_id, '00000000-0000-0000-0000-000000000000'::uuid), upper(titulo))
  where activo;
create unique index if not exists laminas_otras_activa_uniq
  on public.laminas (genero_id)
  where activo and es_otras;
create index if not exists laminas_genero_activa_idx
  on public.laminas (genero_id)
  where activo;
-- Las FK `restrict` buscan por la columna entera (los índices parciales de arriba no sirven al borrar un género o un mundo).
create index if not exists laminas_genero_id_idx
  on public.laminas (genero_id);
create index if not exists laminas_mundo_id_idx
  on public.laminas (mundo_id);
create index if not exists laminas_dividida_de_idx
  on public.laminas (dividida_de);

create or replace trigger set_updated_at
  before update on public.laminas
  for each row execute function public.tg_set_updated_at();

comment on table public.laminas is
  'M7 07j 0.22.0 (2.1 a): catalogo de laminas de la mesa de decision. id = slug estable (nunca se renombra). Un genero (o subgenero infantil) y un mundo por lamina; mundo nulo solo en Otras lineas menores (unica por genero entre activas). Titulo unico entre activas por genero, mundo y mayusculas. Retirar = activo false (las decisiones la citan con restrict).';
comment on column public.laminas.genero_id is
  'M7 07j (S2): genero del maestro; en Infantil, el subgenero (JOVENCITOS, JOVENCITAS, NINOS, NINAS, BEBE). El grupo de pantalla se deriva del codigo en TypeScript (grupoPantallaDe).';
comment on column public.laminas.version_composicion is
  'M7 07j: sube con cada cambio de GML (E3). Si no coincide con la composicion de la aprobacion vigente, la lamina queda desactualizada.';

-- ===========================================================================================================================================
-- 2. `lamina_gml` (editable; vínculo lámina x GML, ficha §2.1 b)
-- ===========================================================================================================================================
-- Tabla y no `laminas.gml_ids uuid[]` (S1): un arreglo no admite FK ni el ÚNICO «un GML en a lo sumo una lámina activa», que aquí es un
-- índice único parcial y vale también para `service_role` (R10). `rol = 'mal_clasificado'` (spec §3.4): un GML que el maestro tiene en
-- otro mundo y que en realidad pertenece a esta lámina; lo suyo va a `destino_gml_id` (otro GML de la misma lámina, lo comprueban el
-- importador y la API) al escribir en E2. Quitar un GML lo desactiva (E3); la historia queda.
create table if not exists public.lamina_gml (
  id uuid primary key default gen_random_uuid(),
  lamina_id text not null
    constraint lamina_gml_lamina_id_fkey
      references public.laminas(id) on delete restrict,
  gml_id uuid not null
    constraint lamina_gml_gml_id_fkey
      references public.genero_mundo_linea(id) on delete restrict,
  rol text not null default 'propio'
    constraint lamina_gml_rol_check
      check (rol in ('propio', 'mal_clasificado')),
  destino_gml_id uuid
    constraint lamina_gml_destino_gml_id_fkey
      references public.genero_mundo_linea(id) on delete restrict,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lamina_gml_destino_check
    check ((rol = 'mal_clasificado') = (destino_gml_id is not null) and (destino_gml_id is null or destino_gml_id <> gml_id))
);

create unique index if not exists lamina_gml_gml_activo_uniq
  on public.lamina_gml (gml_id)
  where activo;
create index if not exists lamina_gml_lamina_id_idx
  on public.lamina_gml (lamina_id);
create index if not exists lamina_gml_gml_id_idx
  on public.lamina_gml (gml_id);
create index if not exists lamina_gml_destino_gml_id_idx
  on public.lamina_gml (destino_gml_id);

create or replace trigger set_updated_at
  before update on public.lamina_gml
  for each row execute function public.tg_set_updated_at();

comment on table public.lamina_gml is
  'M7 07j 0.22.0 (2.1 b, S1): GML de cada lamina. Un GML en a lo sumo una lamina ACTIVA (indice unico parcial lamina_gml_gml_activo_uniq, tambien para service_role). rol mal_clasificado exige destino_gml_id (otro GML de la misma lamina, lo comprueban importador y API): la escritura de E2 le da 0 en Y+1 y su parte va al destino.';

-- ===========================================================================================================================================
-- 3. `lamina_grupos_gmle` (editable; grupos de equivalencias de una lámina, ficha §2.1 c)
-- ===========================================================================================================================================
-- `id` es la clave de `eqmix` en las decisiones. «Por definir» es derivado (un grupo que no es resto y no tiene vínculos activos en
-- `lamina_grupo_equivalencias`): es el estado de todos los grupos que trae el importador (I2). `descripcion` guarda el texto libre
-- `eq.det` del prototipo, que NO es una lista de equivalencias. El mix por grupo no se escribe en la proyección (sirve para comprar).
create table if not exists public.lamina_grupos_gmle (
  id uuid primary key default gen_random_uuid(),
  lamina_id text not null
    constraint lamina_grupos_gmle_lamina_id_fkey
      references public.laminas(id) on delete restrict,
  grupo text not null
    constraint lamina_grupos_gmle_grupo_len_check
      check (char_length(grupo) between 1 and 60),
  es_resto boolean not null default false,
  descripcion text
    constraint lamina_grupos_gmle_descripcion_len_check
      check (descripcion is null or char_length(descripcion) <= 300),
  orden integer,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists lamina_grupos_gmle_grupo_activo_uniq
  on public.lamina_grupos_gmle (lamina_id, upper(grupo))
  where activo;
create unique index if not exists lamina_grupos_gmle_resto_activo_uniq
  on public.lamina_grupos_gmle (lamina_id)
  where activo and es_resto;
create index if not exists lamina_grupos_gmle_lamina_id_idx
  on public.lamina_grupos_gmle (lamina_id);

create or replace trigger set_updated_at
  before update on public.lamina_grupos_gmle
  for each row execute function public.tg_set_updated_at();

comment on table public.lamina_grupos_gmle is
  'M7 07j 0.22.0 (2.1 c, I2): grupos de GMLE de una lamina (id = clave de eqmix en decisiones_lamina). Nombre unico entre activos por lamina (mayusculas); un solo resto activo por lamina. Por definir (derivado) = no es resto y no tiene vinculos activos en lamina_grupo_equivalencias: asi quedan los importados. descripcion = texto libre eq.det del prototipo.';

-- ===========================================================================================================================================
-- 4. `lamina_grupo_equivalencias` (editable; vínculo grupo x equivalencia, ficha §2.1 c2)
-- ===========================================================================================================================================
-- Mismo argumento que S1 (FK y único). En E1 queda VACÍA: el importador no crea vínculos; la escribe el editor de E3 sin migración nueva.
-- Una equivalencia en un solo grupo activo (índice único parcial); la API comprueba que sea de un GML de la lámina del grupo.
create table if not exists public.lamina_grupo_equivalencias (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null
    constraint lamina_grupo_equivalencias_grupo_id_fkey
      references public.lamina_grupos_gmle(id) on delete restrict,
  equivalencia_id uuid not null
    constraint lamina_grupo_equivalencias_equivalencia_id_fkey
      references public.equivalencias(id) on delete restrict,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists lamina_grupo_equivalencias_eq_activa_uniq
  on public.lamina_grupo_equivalencias (equivalencia_id)
  where activo;
create index if not exists lamina_grupo_equivalencias_grupo_id_idx
  on public.lamina_grupo_equivalencias (grupo_id);
create index if not exists lamina_grupo_equivalencias_equivalencia_id_idx
  on public.lamina_grupo_equivalencias (equivalencia_id);

create or replace trigger set_updated_at
  before update on public.lamina_grupo_equivalencias
  for each row execute function public.tg_set_updated_at();

comment on table public.lamina_grupo_equivalencias is
  'M7 07j 0.22.0 (2.1 c2, I2): equivalencias de cada grupo de GMLE. Una equivalencia en un solo grupo activo (indice unico parcial). Vacia en E1 (los grupos importados quedan por definir); la escribe el editor de E3.';

-- ===========================================================================================================================================
-- 5. `plan_luis` (editable; plan del planner por grupo, ficha §2.1 d)
-- ===========================================================================================================================================
-- Una lámina usa la fila activa cuyo `luis_grupo` y `anio` coinciden con los suyos. Único entre activos por (luis_grupo, anio):
-- reimportar con otras cifras desactiva la anterior e inserta otra (queda la historia). `anio` = año en curso Y del plan (cierre Y,
-- objetivo Y+1). `incluye_aperturas` por defecto «desconocido» (no consta si su Y+1 trae la apertura: se compara y se avisa). En E1
-- solo se carga desde el prototipo; `csv` queda admitido para el importador posterior (§7).
create table if not exists public.plan_luis (
  id uuid primary key default gen_random_uuid(),
  luis_grupo text not null
    constraint plan_luis_luis_grupo_len_check
      check (char_length(luis_grupo) between 1 and 80),
  anio integer not null
    constraint plan_luis_anio_check
      check (anio between 2024 and 2100),
  real_anterior integer
    constraint plan_luis_real_anterior_check
      check (real_anterior is null or real_anterior >= 0),
  real_ytd integer
    constraint plan_luis_real_ytd_check
      check (real_ytd is null or real_ytd >= 0),
  ytd_hasta date
    constraint plan_luis_ytd_hasta_check
      check (ytd_hasta is null or extract(day from ytd_hasta) = 1),
  cierre integer
    constraint plan_luis_cierre_check
      check (cierre is null or cierre >= 0),
  siguiente integer
    constraint plan_luis_siguiente_check
      check (siguiente is null or siguiente >= 0),
  incluye_aperturas text not null default 'desconocido'
    constraint plan_luis_incluye_aperturas_check
      check (incluye_aperturas in ('si', 'no', 'desconocido')),
  archivo text not null
    constraint plan_luis_archivo_len_check
      check (char_length(archivo) between 1 and 200),
  fecha_archivo date,
  origen text not null
    constraint plan_luis_origen_check
      check (origen in ('prototipo', 'csv')),
  perfil_id uuid
    constraint plan_luis_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text
    constraint plan_luis_usuario_nombre_len_check
      check (usuario_nombre is null or char_length(usuario_nombre) between 1 and 200),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists plan_luis_grupo_anio_activo_uniq
  on public.plan_luis (luis_grupo, anio)
  where activo;
create index if not exists plan_luis_perfil_id_idx
  on public.plan_luis (perfil_id);

create or replace trigger set_updated_at
  before update on public.plan_luis
  for each row execute function public.tg_set_updated_at();

comment on table public.plan_luis is
  'M7 07j 0.22.0 (2.1 d): plan del planner (Luis) por grupo y anio en curso: real del anio anterior, real a la fecha, cierre y anio siguiente. Unico entre activos por (luis_grupo, anio); otras cifras = fila nueva y la anterior inactiva. Elegible en la mesa solo si una sola lamina activa tiene ese luis_grupo (regla del servidor).';

-- ===========================================================================================================================================
-- 6. `mesa_corridas` (editable SOLO en `activo`; una corrida del motor «Claudio», ficha §2.1 e)
-- ===========================================================================================================================================
-- Una corrida = un corte (`k_prima`, el último mes publicado en M5; corte = último día de ese mes [D3]) con sus parámetros, su huella y
-- sus valores (`mesa_valores_tienda`), que no cambian después. Por qué cada columna es como es:
--   * `k_prima` primer día de mes y del mismo año que `anio` (Y es por definición el año de k').
--   * `parametros`: TODAS las perillas de `ParametrosMotorMesa` (zod con rangos en TypeScript); cambiar una fórmula dentro de las
--     variantes previstas no exige migración (§5.1.4).
--   * `version_motor` 0 = importada del prototipo; las del motor llevan `VERSION_MOTOR` (>= 1) (`mesa_corridas_version_origen_check`).
--   * `origen = 'prototipo'`: los valores del `datos.json` (en `mesa_valores_prototipo`), solo para sostener la foto de las decisiones
--     importadas y compararlas; NUNCA es la vigente. Lleva `archivo_prototipo` { nombre, huella, corte, proyeccion_referencia } y solo
--     ella (`mesa_corridas_archivo_check`); una por (anio, huella del archivo) (`mesa_corridas_prototipo_huella_uniq`, idempotencia del
--     importador). En ella `huella_cargas = huella_maestros = 'prototipo'`.
--   * `huella`: md5 de version_motor, parametros, huella_cargas y huella_maestros (o la del archivo en `prototipo`). Misma huella =>
--     mismos valores. Índice NO único: volver a unos parámetros anteriores crea OTRA corrida con los mismos valores, que pasa a ser la
--     vigente (§5.1.5).
--   * `resumen`: totales por grupo de pantalla, conteo de avisos, `duracion_ms`; hasta 64 KB.
--   * TOPES DE TAMAÑO (auditoría 0044, I-2): la tabla no admite delete, así que un jsonb desmedido quedaría para siempre. Topes holgados
--     pero finitos, medidos con `pg_column_size` (el valor en memoria antes de TOAST, el mismo criterio que `foto`): `parametros` y
--     `archivo_prototipo` <= 64 KB (hoy < 2 KB: una docena de números y cuatro textos), `bloques` <= 256 KB (la clasificación de M7 por
--     año y bloque; hoy decenas de KB con todas las tiendas), `resumen` <= 64 KB.
-- CORRIDA VIGENTE (derivada, no columna): la más reciente activa con `origen = 'motor'`, `anio = Y` y `k_prima = k'` de hoy. Por eso
-- `guardar_corrida_mesa` sella `created_at` con `clock_timestamp()` (dos corridas de una misma transacción, como en el humo, quedan
-- ordenadas). Índice (anio, k_prima, created_at desc) parcial por activo para encontrarla.
create table if not exists public.mesa_corridas (
  id uuid primary key default gen_random_uuid(),
  anio integer not null
    constraint mesa_corridas_anio_check
      check (anio between 2024 and 2100),
  k_prima date not null,
  parametros jsonb not null
    constraint mesa_corridas_parametros_check
      check (jsonb_typeof(parametros) = 'object')
    constraint mesa_corridas_parametros_tamano_check
      check (pg_column_size(parametros) <= 65536),
  version_motor integer not null
    constraint mesa_corridas_version_motor_check
      check (version_motor >= 0),
  origen text not null
    constraint mesa_corridas_origen_check
      check (origen in ('motor', 'prototipo')),
  archivo_prototipo jsonb
    constraint mesa_corridas_archivo_tamano_check
      check (archivo_prototipo is null or pg_column_size(archivo_prototipo) <= 65536),
  bloques jsonb not null
    constraint mesa_corridas_bloques_check
      check (jsonb_typeof(bloques) = 'object')
    constraint mesa_corridas_bloques_tamano_check
      check (pg_column_size(bloques) <= 262144),
  huella_cargas text not null
    constraint mesa_corridas_huella_cargas_len_check
      check (char_length(huella_cargas) between 1 and 128),
  huella_maestros text not null
    constraint mesa_corridas_huella_maestros_len_check
      check (char_length(huella_maestros) between 1 and 128),
  huella text not null
    constraint mesa_corridas_huella_len_check
      check (char_length(huella) between 1 and 128),
  resumen jsonb not null
    constraint mesa_corridas_resumen_objeto_check
      check (jsonb_typeof(resumen) = 'object')
    constraint mesa_corridas_resumen_tamano_check
      check (pg_column_size(resumen) <= 65536),
  perfil_id uuid
    constraint mesa_corridas_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text
    constraint mesa_corridas_usuario_nombre_len_check
      check (usuario_nombre is null or char_length(usuario_nombre) between 1 and 200),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mesa_corridas_k_prima_check
    check (extract(day from k_prima) = 1 and extract(year from k_prima) = anio),
  constraint mesa_corridas_archivo_check
    check ((origen = 'prototipo') = (archivo_prototipo is not null)
           and (archivo_prototipo is null or jsonb_typeof(archivo_prototipo) = 'object')),
  constraint mesa_corridas_version_origen_check
    check ((origen = 'motor') = (version_motor >= 1))
);

create index if not exists mesa_corridas_huella_idx
  on public.mesa_corridas (huella);
create index if not exists mesa_corridas_vigente_idx
  on public.mesa_corridas (anio, k_prima, created_at desc)
  where activo;
create unique index if not exists mesa_corridas_prototipo_huella_uniq
  on public.mesa_corridas (anio, huella)
  where origen = 'prototipo';
create index if not exists mesa_corridas_perfil_id_idx
  on public.mesa_corridas (perfil_id);

comment on table public.mesa_corridas is
  'M7 07j 0.22.0 (2.1 e): una corrida del motor Claudio por corte (k_prima = ultimo mes publicado; corte = fin de ese mes) con sus parametros, bloques y huellas. Inmutable salvo activo (y perfil_id a NULL por la FK): tg_mesa_corridas_inmutable, tambien para service_role. Vigente (derivada) = la mas reciente activa con origen motor, anio Y y k_prima = k de hoy. origen prototipo = valores del datos.json (mesa_valores_prototipo), nunca vigente, una por (anio, huella). La escribe guardar_corrida_mesa (motor) o importar_mesa_prototipo (prototipo).';
comment on column public.mesa_corridas.huella is
  'M7 07j: md5 de version_motor, parametros, huella_cargas y huella_maestros (en prototipo, la huella del archivo). Misma huella => mismos valores; indice no unico (volver a parametros anteriores crea otra corrida que pasa a ser la vigente).';

-- 6.1 Trigger de inmutabilidad de `mesa_corridas`: rechaza, también para `service_role` y el dueño, DELETE, TRUNCATE (trigger por
-- sentencia) y todo UPDATE que cambie algo distinto de `activo`, `updated_at` o `perfil_id` (este último solo hacia NULL: lo emite la FK
-- `on delete set null`). `restrict_violation` (23001). ORDEN DE TRIGGERS: `mesa_corridas_inmutable` corre antes que `set_updated_at`
-- (orden alfabético); de todos modos `updated_at` queda fuera de la comparación.
create or replace function public.tg_mesa_corridas_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - array['activo', 'perfil_id', 'updated_at']) = (to_jsonb(old) - array['activo', 'perfil_id', 'updated_at'])
       and (new.perfil_id is not distinct from old.perfil_id or new.perfil_id is null) then
      return new;
    end if;
  end if;
  raise exception 'mesa_corridas solo admite cambiar activo'
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_mesa_corridas_inmutable() from public, anon, authenticated;
grant execute on function public.tg_mesa_corridas_inmutable() to service_role;

comment on function public.tg_mesa_corridas_inmutable() is
  'M7 07j: trigger de mesa_corridas. Rechaza delete, truncate y todo update que cambie algo distinto de activo, updated_at o perfil_id hacia NULL (FK set null). Vale tambien para service_role.';

create or replace trigger mesa_corridas_inmutable
  before update or delete on public.mesa_corridas
  for each row execute function public.tg_mesa_corridas_inmutable();
create or replace trigger mesa_corridas_sin_vaciado
  before truncate on public.mesa_corridas
  for each statement execute function public.tg_mesa_corridas_inmutable();
create or replace trigger set_updated_at
  before update on public.mesa_corridas
  for each row execute function public.tg_set_updated_at();

-- ===========================================================================================================================================
-- 7. `mesa_valores_tienda` (SOLO INSERCIÓN; una fila por corrida x GML x tienda, ficha §2.1 f)
-- ===========================================================================================================================================
-- Solo corridas `origen = 'motor'` (las inserta `guardar_corrida_mesa` junto con su corrida motor; el humo lo prueba) y solo tiendas tipo
-- Tienda (la función rechaza otras). Las aperturas NO se guardan aquí: salen de Vector2 en vivo (§5.2). `historia` = Y-3, Y-2, Y-1 e Y
-- al corte; un elemento nulo = «—» (tienda cerrada todo ese año). `real_corte` y `mismo_periodo_ant` son venta neta (pueden ser
-- negativos); `cierre` y `siguiente` (lo propuesto) no. `temporada` del GML para el motor (nula = sin temporada, que el motor trata como
-- todo el año con aviso). Sin `activo` ni `updated_at` (excepción documentada de las tablas de solo inserción). PK (corrida_id, gml_id,
-- tienda_id): su prefijo (corrida_id, gml_id) es el índice que pide la ficha. `avisos`: códigos cortos del motor; tope de 32 y 4 KB (I-2:
-- solo inserción, lo desmedido no se podría borrar; hoy el motor emite a lo sumo 6 por tienda). Se lee con `mesa_leer_corrida` (nunca con un select plano:
-- pasa las 1 000 filas de PostgREST, I14).
create table if not exists public.mesa_valores_tienda (
  corrida_id uuid not null
    constraint mesa_valores_tienda_corrida_id_fkey
      references public.mesa_corridas(id) on delete restrict,
  gml_id uuid not null
    constraint mesa_valores_tienda_gml_id_fkey
      references public.genero_mundo_linea(id) on delete restrict,
  tienda_id uuid not null
    constraint mesa_valores_tienda_tienda_id_fkey
      references public.tiendas(id) on delete restrict,
  tratamiento text not null
    constraint mesa_valores_tienda_tratamiento_check
      check (tratamiento in ('antigua', 'nueva')),
  temporada text
    constraint mesa_valores_tienda_temporada_check
      check (temporada is null or temporada in ('invierno', 'verano', 'todo_el_ano')),
  historia integer[] not null
    constraint mesa_valores_tienda_historia_check
      check (cardinality(historia) = 4),
  real_corte integer,
  mismo_periodo_ant integer,
  ritmo numeric(8, 4),
  ritmo_siguiente numeric(8, 4),
  cierre integer
    constraint mesa_valores_tienda_cierre_check
      check (cierre is null or cierre >= 0),
  siguiente integer
    constraint mesa_valores_tienda_siguiente_check
      check (siguiente is null or siguiente >= 0),
  venta_soles numeric(14, 2),
  costo numeric(14, 2),
  avisos text[] not null default '{}'
    constraint mesa_valores_tienda_avisos_check
      check (cardinality(avisos) <= 32 and pg_column_size(avisos) <= 4096),
  created_at timestamptz not null default now(),
  constraint mesa_valores_tienda_pkey primary key (corrida_id, gml_id, tienda_id)
);

create index if not exists mesa_valores_tienda_gml_id_idx
  on public.mesa_valores_tienda (gml_id);
create index if not exists mesa_valores_tienda_tienda_id_idx
  on public.mesa_valores_tienda (tienda_id);

comment on table public.mesa_valores_tienda is
  'M7 07j 0.22.0 (2.1 f): valores del motor Claudio por corrida motor x GML x tienda tipo Tienda (sin aperturas ni CD): historia de 4 anios (nulo = cerrada todo el anio), real al corte, mismo periodo anterior, ritmos, cierre y anio siguiente propuestos, soles y costo, avisos. INMUTABLE (insert-only): tg_mesa_valores_tienda_inmutable rechaza update, delete y truncate, tambien para service_role. La escribe guardar_corrida_mesa; se lee con mesa_leer_corrida.';

create or replace function public.tg_mesa_valores_tienda_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'mesa_valores_tienda es un registro inmutable'
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_mesa_valores_tienda_inmutable() from public, anon, authenticated;
grant execute on function public.tg_mesa_valores_tienda_inmutable() to service_role;

comment on function public.tg_mesa_valores_tienda_inmutable() is
  'M7 07j: trigger de mesa_valores_tienda. Rechaza update, delete y truncate (sin excepciones: la tabla no tiene FK set null). Vale tambien para service_role.';

create or replace trigger mesa_valores_tienda_inmutable
  before update or delete on public.mesa_valores_tienda
  for each row execute function public.tg_mesa_valores_tienda_inmutable();
create or replace trigger mesa_valores_tienda_sin_vaciado
  before truncate on public.mesa_valores_tienda
  for each statement execute function public.tg_mesa_valores_tienda_inmutable();

-- ===========================================================================================================================================
-- 8. `mesa_valores_prototipo` (SOLO INSERCIÓN; una fila por corrida prototipo x lámina x tienda, ficha §2.1 f2, B2)
-- ===========================================================================================================================================
-- El prototipo trae sus valores por LÁMINA x tienda (`st`), no por GML: inventar un reparto por GML para guardarlos en
-- `mesa_valores_tienda` falsearía la foto. Solo corridas `origen = 'prototipo'` (las inserta `importar_mesa_prototipo` en la corrida
-- prototipo; el humo lo prueba) y solo tiendas tipo Tienda (las aperturas salen de la decisión, `d27.benavides`). El prototipo trae el
-- margen y no el costo. Sin checks de signo en las cifras: se guardan como vinieron (la vista previa avisa los descuadres).
create table if not exists public.mesa_valores_prototipo (
  corrida_id uuid not null
    constraint mesa_valores_prototipo_corrida_id_fkey
      references public.mesa_corridas(id) on delete restrict,
  lamina_id text not null
    constraint mesa_valores_prototipo_lamina_id_fkey
      references public.laminas(id) on delete restrict,
  tienda_id uuid not null
    constraint mesa_valores_prototipo_tienda_id_fkey
      references public.tiendas(id) on delete restrict,
  historia integer[] not null
    constraint mesa_valores_prototipo_historia_check
      check (cardinality(historia) = 4),
  real_corte integer,
  mismo_periodo_ant integer,
  cierre integer,
  siguiente integer,
  venta_soles numeric(14, 2),
  margen numeric(6, 4),
  created_at timestamptz not null default now(),
  constraint mesa_valores_prototipo_pkey primary key (corrida_id, lamina_id, tienda_id)
);

create index if not exists mesa_valores_prototipo_lamina_id_idx
  on public.mesa_valores_prototipo (lamina_id);
create index if not exists mesa_valores_prototipo_tienda_id_idx
  on public.mesa_valores_prototipo (tienda_id);

comment on table public.mesa_valores_prototipo is
  'M7 07j 0.22.0 (2.1 f2, B2): valores del prototipo por corrida prototipo x lamina x tienda tipo Tienda (historia, real al corte, mismo periodo, cierre, anio siguiente, soles y margen). INMUTABLE (insert-only): tg_mesa_valores_prototipo_inmutable rechaza update, delete y truncate, tambien para service_role. La escribe importar_mesa_prototipo; se lee con mesa_leer_corrida.';

create or replace function public.tg_mesa_valores_prototipo_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'mesa_valores_prototipo es un registro inmutable'
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_mesa_valores_prototipo_inmutable() from public, anon, authenticated;
grant execute on function public.tg_mesa_valores_prototipo_inmutable() to service_role;

comment on function public.tg_mesa_valores_prototipo_inmutable() is
  'M7 07j: trigger de mesa_valores_prototipo. Rechaza update, delete y truncate (sin excepciones: la tabla no tiene FK set null). Vale tambien para service_role.';

create or replace trigger mesa_valores_prototipo_inmutable
  before update or delete on public.mesa_valores_prototipo
  for each row execute function public.tg_mesa_valores_prototipo_inmutable();
create or replace trigger mesa_valores_prototipo_sin_vaciado
  before truncate on public.mesa_valores_prototipo
  for each statement execute function public.tg_mesa_valores_prototipo_inmutable();

-- ===========================================================================================================================================
-- 9. `decisiones_lamina` (SOLO INSERCIÓN; una fila por acto, versionada, ficha §2.1 g)
-- ===========================================================================================================================================
-- Cada acto (guardar ajustes, aprobar, retirar) es una versión NUEVA de la lámina x año; nunca se sobrescribe ni se borra (S5: en una
-- tabla inmutable no se puede apagar un `vigente`). LA VIGENTE ES LA DE MAYOR `version` (único (lamina_id, anio, version), asignado por
-- `registrar_decision_lamina` como max + 1 tras comprobar la versión vista). APROBACIÓN VIGENTE (I3) = la última `aprobacion` sin un
-- `retiro` de versión mayor (lo calcula `mesa_estado_laminas`). Por qué cada columna es como es:
--   * `corrida_id` `restrict`: la corrida de Claudio que se vio (la `prototipo` en las importadas).
--   * `proyeccion_id` `restrict` y nulo: la proyección de la columna Vector2 que se vio; NO ata la decisión (se escribe en cualquier
--     proyección en trabajo del año, E2). Nula en las importadas y si no había proyección en trabajo.
--   * `gml_ids`: la composición al decidir (detecta `desactualizada`); de 1 a 200 GML (§5.4).
--   * `tiendas` / `mix` / `eqmix`: solo lo AJUSTADO o FIJADO (objetos; vacío = sin ajustes). En `retiro`, copia de la versión anterior
--     (I3: retirar no pierde los ajustes); lo hace la función.
--   * `d_cierre`, `d_siguiente` y `foto`: SOLO y SIEMPRE en `aprobacion` (`decisiones_lamina_aprobacion_check`; también nulos en
--     `ajustes`: un guardado no fija fuentes). `d_siguiente.valor = tiendas + aperturas` lo comprueba la función (un check sobre jsonb
--     anidado es frágil). `foto` hasta 256 KB (subido de 128 a 256 KB al construir la 0044: una «Otras» de 200 GML con `mix_por_gml` de 8 agrupaciones
--     ocupa ≈ 135 KB; lo mide el humo).
--   * TOPES DE TAMAÑO (auditoría 0044, I-2; tabla inmutable, lo desmedido no se podría borrar): `tiendas` <= 256 KB (dos objetos
--     tienda -> cifra; con 20 tiendas pesa < 2 KB), `mix`, `eqmix`, `d_cierre` y `d_siguiente` <= 64 KB (hoy < 1 KB cada uno).
--   * `nota`: <= 1 000; obligatoria (>= 10 sin contar los bordes) en `retiro` (check) y con fuente `manual` (lo comprueba
--     `registrar_decision_lamina`; las importadas llevan siempre «importada del prototipo» en la nota).
--   * `perfil_id` `set null` (no impide borrar un usuario: quedan nombre y rol); `rol` admin o planner (decisión 171), también para
--     `service_role`.
--   * `fecha_origen`: cuándo se aprobó o ajustó en el prototipo (o el origen de una división, E3); `created_at` es el registro.
--   * `huella_origen`: sha-256 del documento del prototipo normalizado; solo y siempre en `origen = 'prototipo'`; único parcial por
--     (lamina_id, anio, huella_origen): reimportar no duplica (R21).
create table if not exists public.decisiones_lamina (
  id uuid primary key default gen_random_uuid(),
  lamina_id text not null
    constraint decisiones_lamina_lamina_id_fkey
      references public.laminas(id) on delete restrict,
  anio integer not null
    constraint decisiones_lamina_anio_check
      check (anio between 2024 and 2100),
  version integer not null
    constraint decisiones_lamina_version_check
      check (version >= 1),
  tipo text not null
    constraint decisiones_lamina_tipo_check
      check (tipo in ('ajustes', 'aprobacion', 'retiro')),
  origen text not null
    constraint decisiones_lamina_origen_check
      check (origen in ('mesa', 'prototipo', 'division')),
  corrida_id uuid not null
    constraint decisiones_lamina_corrida_id_fkey
      references public.mesa_corridas(id) on delete restrict,
  proyeccion_id uuid
    constraint decisiones_lamina_proyeccion_id_fkey
      references public.proyecciones(id) on delete restrict,
  gml_ids uuid[] not null
    constraint decisiones_lamina_gml_ids_check
      check (cardinality(gml_ids) between 1 and 200),
  tiendas jsonb not null default '{}'::jsonb
    constraint decisiones_lamina_tiendas_check
      check (jsonb_typeof(tiendas) = 'object')
    constraint decisiones_lamina_tiendas_tamano_check
      check (pg_column_size(tiendas) <= 262144),
  mix jsonb not null default '{}'::jsonb
    constraint decisiones_lamina_mix_check
      check (jsonb_typeof(mix) = 'object')
    constraint decisiones_lamina_mix_tamano_check
      check (pg_column_size(mix) <= 65536),
  eqmix jsonb not null default '{}'::jsonb
    constraint decisiones_lamina_eqmix_check
      check (jsonb_typeof(eqmix) = 'object')
    constraint decisiones_lamina_eqmix_tamano_check
      check (pg_column_size(eqmix) <= 65536),
  d_cierre jsonb
    constraint decisiones_lamina_d_cierre_check
      check (d_cierre is null or jsonb_typeof(d_cierre) = 'object')
    constraint decisiones_lamina_d_cierre_tamano_check
      check (d_cierre is null or pg_column_size(d_cierre) <= 65536),
  d_siguiente jsonb
    constraint decisiones_lamina_d_siguiente_check
      check (d_siguiente is null or jsonb_typeof(d_siguiente) = 'object')
    constraint decisiones_lamina_d_siguiente_tamano_check
      check (d_siguiente is null or pg_column_size(d_siguiente) <= 65536),
  foto jsonb
    constraint decisiones_lamina_foto_objeto_check
      check (foto is null or jsonb_typeof(foto) = 'object')
    constraint decisiones_lamina_foto_tamano_check
      check (foto is null or pg_column_size(foto) <= 262144),
  nota text
    constraint decisiones_lamina_nota_len_check
      check (nota is null or char_length(nota) <= 1000),
  perfil_id uuid
    constraint decisiones_lamina_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null
    constraint decisiones_lamina_usuario_nombre_len_check
      check (char_length(usuario_nombre) between 1 and 200),
  rol text not null
    constraint decisiones_lamina_rol_check
      check (rol in ('admin', 'planner')),
  fecha_origen timestamptz,
  huella_origen text
    constraint decisiones_lamina_huella_origen_check
      check (huella_origen is null or huella_origen ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  constraint decisiones_lamina_aprobacion_check
    check ((tipo = 'aprobacion') = (d_cierre is not null)
           and (tipo = 'aprobacion') = (d_siguiente is not null)
           and (tipo = 'aprobacion') = (foto is not null)),
  constraint decisiones_lamina_nota_check
    check (tipo <> 'retiro' or (nota is not null and char_length(btrim(nota)) >= 10)),
  constraint decisiones_lamina_huella_origen_origen_check
    check ((origen = 'prototipo') = (huella_origen is not null))
);

-- El único de versión es también el índice (lamina_id, anio, version desc) que pide la ficha (la última versión de cada lámina).
create unique index if not exists decisiones_lamina_version_uniq
  on public.decisiones_lamina (lamina_id, anio, version desc);
create unique index if not exists decisiones_lamina_huella_origen_uniq
  on public.decisiones_lamina (lamina_id, anio, huella_origen)
  where huella_origen is not null;
create index if not exists decisiones_lamina_corrida_id_idx
  on public.decisiones_lamina (corrida_id);
create index if not exists decisiones_lamina_proyeccion_id_idx
  on public.decisiones_lamina (proyeccion_id);
create index if not exists decisiones_lamina_perfil_id_idx
  on public.decisiones_lamina (perfil_id);

comment on table public.decisiones_lamina is
  'M7 07j 0.22.0 (2.1 g): una fila por acto sobre una lamina x anio (ajustes, aprobacion, retiro), versionada. INMUTABLE (insert-only): tg_decisiones_lamina_inmutable rechaza update, delete y truncate, tambien para service_role; excepcion: perfil_id a NULL. Vigente = mayor version (unico por lamina, anio, version). Aprobacion vigente = ultima aprobacion sin retiro de version mayor. d_cierre, d_siguiente y foto solo y siempre en aprobacion; el retiro copia tiendas, mix y eqmix y exige nota. Escrituras: registrar_decision_lamina e importar_mesa_prototipo (huella_origen, idempotente).';
comment on column public.decisiones_lamina.foto is
  'M7 07j [D2]: lo que se escribira y por que, fijo aunque cambie la corrida: vector por tienda (cierre y siguiente, aperturas incluidas), pesos_gml por bloque (nulo con un GML), pesos_origen, mix_efectivo, mix_origen (mesa o prototipo), mix_normalizado, mix_por_gml (nulo con fijadas o un GML), eqmix_efectivo, fuentes_vistas, k_prima y huella_corrida. Hasta 256 KB. La calcula el servidor; el cliente nunca la manda. mesa_estado_laminas no la devuelve.';
comment on column public.decisiones_lamina.huella_origen is
  'M7 07j: sha-256 (64 hex) del documento del prototipo normalizado; solo y siempre en origen prototipo; unico parcial por (lamina_id, anio, huella_origen): reimportar no duplica.';

-- 9.1 Trigger de inmutabilidad (mismo patrón que `tg_revisiones_seguimiento_inmutable` de la 0043): rechaza DELETE, TRUNCATE y todo
-- UPDATE salvo el que SOLO pone `perfil_id` en NULL (FK `on delete set null`). La tabla no tiene `set_updated_at` (sin `updated_at`).
create or replace function public.tg_decisiones_lamina_inmutable()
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
  raise exception 'decisiones_lamina es un registro inmutable'
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_decisiones_lamina_inmutable() from public, anon, authenticated;
grant execute on function public.tg_decisiones_lamina_inmutable() to service_role;

comment on function public.tg_decisiones_lamina_inmutable() is
  'M7 07j: trigger de decisiones_lamina. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL (FK set null). Vale tambien para service_role.';

create or replace trigger decisiones_lamina_inmutable
  before update or delete on public.decisiones_lamina
  for each row execute function public.tg_decisiones_lamina_inmutable();
create or replace trigger decisiones_lamina_sin_vaciado
  before truncate on public.decisiones_lamina
  for each statement execute function public.tg_decisiones_lamina_inmutable();

-- ===========================================================================================================================================
-- 10. `mesa_venta_motor(p jsonb) returns jsonb` (lectura; ficha §2.3, §5.1.1, hereda el contrato de `plan_tienda_venta_motor` de 07h)
-- ===========================================================================================================================================
-- Agregados de venta publicada para el motor «Claudio» (TypeScript puro): evita traer cientos de miles de tuplas al servidor.
-- Entrada (`p`, validada por zod):
--   { anio: Y, k_prima: 'aaaa-mm-01', cubetas: [ { c: nombre, desde: 'aaaa-mm-01', hasta: 'aaaa-mm-01' }, ... ] }   (<= 16; hoy 12)
-- Salida (UN jsonb, una sola sentencia = un solo estado de los datos):
--   { anio, k_prima,
--     cubetas: [ c, ... ],                                  nombres en el orden recibido
--     cargas:  { "aaaa-mm": carga_id },                      publicadas del rango leído (para huella_cargas y mes_faltante)
--     gml:     [ gml_id, ... ],  tiendas: [ tienda_id, ... ],   diccionarios (orden por id)
--     v:       [ [i_gml, i_tienda, [u por cubeta, en el orden de cubetas], soles_Y, costo_Y, stock_k], ... ],
--     temporadas: [ [i_gml, temporada | null, pct_minoritaria], ... ] }
-- Reglas:
--   * Solo tiendas `tipo = 'Tienda'` (el CD nunca entra, R8). No filtra por `activo` de tiendas ni de equivalencias (la venta de una
--     tienda cerrada cuenta; el servidor la clasifica con los bloques de M7).
--   * Unidades NETAS (las devoluciones restan). `soles_Y` y `costo_Y` = venta y costo de Y de enero a k'; `stock_k` = stock en unidades
--     de las tiendas en k'. NUNCA `stock_valorizado`.
--   * Rango leído = [mín(desde de las cubetas, enero de Y-2), máx(hasta de las cubetas, k')]: cubre la historia de Y-3 (y23), la
--     temporada (Y-2 e Y-1) y el corte. `cargas` sale del mismo CTE que filtra la venta.
--   * Una tupla por (GML, tienda) con alguna cubeta, soles, costo o stock distinto de 0: no se inventan ceros.
--   * TEMPORADA del GML (07h §5.1.2): la de la agrupación de estacionalidad de la equivalencia del nodo con MÁS unidades en Y-2 e Y-1
--     (empate: código de la equivalencia); si el GML no vendió en esos años, con la venta de Y (enero a k'). Equivalencia sin
--     agrupación => temporada nula («sin temporada»). `pct_minoritaria` = % de esas mismas unidades en equivalencias de OTRA temporada
--     (dos decimales; el servidor avisa `temporadas_mezcladas` sobre el 20 %).
--   * Preagrega por (equivalencia, tienda, periodo) entrando por la carga (PK de `venta_stock_mensual`), como `venta_seguimiento`.
--     `work_mem` 16 MB como las lecturas pesadas de la 0037 (un `create or replace` futuro debe repetir el `set`).
--   * Más de 16 cubetas -> { codigo: 'demasiadas_cubetas', maximo: 16 } sin leer la venta (auditoría 0044, M-7: el `cross join` de
--     `ca` crece con tuplas x cubetas; el zod del servidor ya lo limita, esto es defensa en profundidad). Con el tope superado `cu` y
--     `per` quedan vacíos (no se lee nada) y la salida es solo el código.
-- Presupuesto de la ficha: <= 3 s en frío y <= 800 KB (medición después de aplicar, pie de este archivo).
create or replace function public.mesa_venta_motor(p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
set work_mem = '16MB'
as $$
  with a as materialized (
    select
      nullif(p ->> 'anio', '')::integer as y,
      nullif(p ->> 'k_prima', '')::date as kp,
      (case when jsonb_typeof(p -> 'cubetas') = 'array' then jsonb_array_length(p -> 'cubetas') else 0 end) <= 16 as ok
  ),
  cu as materialized (
    select
      (x.o - 1)::integer as o,
      x.e ->> 'c' as c,
      nullif(x.e ->> 'desde', '')::date as desde,
      nullif(x.e ->> 'hasta', '')::date as hasta
    from jsonb_array_elements(case when jsonb_typeof(p -> 'cubetas') = 'array' then p -> 'cubetas' else '[]'::jsonb end)
         with ordinality as x(e, o)
    where (select a.ok from a)
  ),
  li as materialized (
    select
      least(coalesce((select min(cu.desde) from cu), a.kp), make_date(a.y - 2, 1, 1)) as desde,
      greatest(coalesce((select max(cu.hasta) from cu), a.kp), a.kp) as hasta
    from a
  ),
  per as materialized (
    select c.id, c.periodo
    from public.cargas_venta_stock c
    where c.estado = 'publicada'
      and (select a.ok from a)
      and c.periodo >= (select li.desde from li)
      and c.periodo <= (select li.hasta from li)
  ),
  pre as materialized (
    select
      v.equivalencia_id,
      v.tienda_id,
      v.periodo,
      sum(v.unidades)::bigint as u,
      sum(v.venta_soles) as soles,
      sum(v.costo_vendido) as costo,
      sum(v.stock_unidades)::bigint as st
    from public.venta_stock_vigente v
    join per on per.id = v.carga_id
    join public.tiendas t on t.id = v.tienda_id and t.tipo = 'Tienda'
    group by v.equivalencia_id, v.tienda_id, v.periodo
  ),
  eqs as materialized (
    select e.id, e.genero_mundo_linea_id as gml_id, e.codigo, ae.temporada
    from public.equivalencias e
    left join public.agrupaciones_estacionalidad ae on ae.id = e.agrupacion_estacionalidad_id
    where e.id in (select distinct x.equivalencia_id from pre x)
  ),
  gt as materialized (
    select q.gml_id, x.tienda_id, x.periodo, sum(x.u)::bigint as u, sum(x.soles) as soles, sum(x.costo) as costo, sum(x.st)::bigint as st
    from pre x
    join eqs q on q.id = x.equivalencia_id
    group by q.gml_id, x.tienda_id, x.periodo
  ),
  cv as materialized (
    select g.gml_id, g.tienda_id, cu.o, sum(g.u)::bigint as u
    from gt g
    join cu on g.periodo >= cu.desde and g.periodo <= cu.hasta
    group by g.gml_id, g.tienda_id, cu.o
  ),
  ex as materialized (
    select
      g.gml_id,
      g.tienda_id,
      coalesce(sum(g.soles) filter (where g.periodo >= make_date(a.y, 1, 1) and g.periodo <= a.kp), 0) as soles,
      coalesce(sum(g.costo) filter (where g.periodo >= make_date(a.y, 1, 1) and g.periodo <= a.kp), 0) as costo,
      coalesce(sum(g.st) filter (where g.periodo = a.kp), 0)::bigint as st
    from gt g
    cross join a
    group by g.gml_id, g.tienda_id
  ),
  cvk as materialized (
    select cv.gml_id, cv.tienda_id
    from cv
    group by cv.gml_id, cv.tienda_id
    having bool_or(cv.u <> 0)
  ),
  ky as materialized (
    select e.gml_id, e.tienda_id, e.soles, e.costo, e.st
    from ex e
    left join cvk k on k.gml_id = e.gml_id and k.tienda_id = e.tienda_id
    where k.gml_id is not null or e.soles <> 0 or e.costo <> 0 or e.st <> 0
  ),
  ca as materialized (
    select k.gml_id, k.tienda_id, jsonb_agg(coalesce(c2.u, 0) order by cu.o) as us
    from ky k
    cross join cu
    left join cv c2 on c2.gml_id = k.gml_id and c2.tienda_id = k.tienda_id and c2.o = cu.o
    group by k.gml_id, k.tienda_id
  ),
  dg as materialized (
    select z.gml_id, (row_number() over (order by z.gml_id) - 1)::integer as i
    from (select distinct ky.gml_id from ky) z
  ),
  dt as materialized (
    select z.tienda_id, (row_number() over (order by z.tienda_id) - 1)::integer as i
    from (select distinct ky.tienda_id from ky) z
  ),
  te as materialized (
    select
      q.gml_id,
      q.codigo,
      q.temporada,
      coalesce(sum(x.u) filter (where x.periodo >= make_date(a.y - 2, 1, 1) and x.periodo <= make_date(a.y - 1, 12, 1)), 0)::bigint as u_ant,
      coalesce(sum(x.u) filter (where x.periodo >= make_date(a.y, 1, 1) and x.periodo <= a.kp), 0)::bigint as u_y
    from pre x
    join eqs q on q.id = x.equivalencia_id
    cross join a
    where q.gml_id in (select dg.gml_id from dg)
    group by q.gml_id, q.id, q.codigo, q.temporada
  ),
  tw as materialized (
    select
      t.gml_id,
      t.codigo,
      t.temporada,
      case when sum(t.u_ant) over (partition by t.gml_id) > 0 then t.u_ant else t.u_y end as w
    from te t
  ),
  tg as materialized (
    select distinct on (t.gml_id) t.gml_id, t.temporada
    from tw t
    order by t.gml_id, t.w desc, t.codigo collate "C"
  ),
  tp as materialized (
    select
      g.gml_id,
      g.temporada,
      case when sum(w.w) > 0
           then round(100.0 * coalesce(sum(w.w) filter (where w.temporada is distinct from g.temporada), 0) / sum(w.w), 2)
           else 0 end as pct
    from tg g
    join tw w on w.gml_id = g.gml_id
    group by g.gml_id, g.temporada
  )
  select case when not (select a.ok from a) then jsonb_build_object('codigo', 'demasiadas_cubetas', 'maximo', 16) else jsonb_build_object(
    'anio', (select a.y from a),
    'k_prima', (select a.kp from a),
    'cubetas', coalesce((select jsonb_agg(cu.c order by cu.o) from cu), '[]'::jsonb),
    'cargas', coalesce(
      (select jsonb_object_agg(to_char(per.periodo, 'YYYY-MM'), per.id order by per.periodo) from per),
      '{}'::jsonb),
    'gml', coalesce((select jsonb_agg(dg.gml_id order by dg.i) from dg), '[]'::jsonb),
    'tiendas', coalesce((select jsonb_agg(dt.tienda_id order by dt.i) from dt), '[]'::jsonb),
    'v', coalesce(
      (select jsonb_agg(
                jsonb_build_array(g.i, t.i, coalesce(c.us, '[]'::jsonb), round(k.soles, 2), round(k.costo, 2), k.st)
                order by g.i, t.i)
         from ky k
         join dg g on g.gml_id = k.gml_id
         join dt t on t.tienda_id = k.tienda_id
         left join ca c on c.gml_id = k.gml_id and c.tienda_id = k.tienda_id),
      '[]'::jsonb),
    'temporadas', coalesce(
      (select jsonb_agg(jsonb_build_array(g.i, x.temporada, x.pct) order by g.i)
         from tp x
         join dg g on g.gml_id = x.gml_id),
      '[]'::jsonb)
  ) end;
$$;

revoke execute on function public.mesa_venta_motor(jsonb) from public, anon, authenticated;
grant execute on function public.mesa_venta_motor(jsonb) to service_role;

comment on function public.mesa_venta_motor(jsonb) is
  'M7 07j 0.22.0 (2.3): agregados de venta publicada para el motor Claudio, en un jsonb { anio, k_prima, cubetas, cargas (aaaa-mm -> carga publicada del rango leido), gml y tiendas (diccionarios), v [[i_gml, i_tienda, [u por cubeta], soles de Y ene-k, costo de Y ene-k, stock en k]], temporadas [[i_gml, temporada o null, pct_minoritaria]] }. p: anio, k_prima, cubetas [{c, desde, hasta}] (mas de 16 -> { codigo: demasiadas_cubetas, maximo: 16 }). Solo tiendas tipo Tienda (sin CD), unidades netas, sin tuplas en cero; nunca stock_valorizado. Temporada = la de la equivalencia con mas unidades en Y-2 e Y-1 (empate por codigo; sin venta, la de Y). work_mem 16MB. Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- 11. `mesa_vector2(p jsonb) returns jsonb` (lectura; ficha §2.3, §5.2, §5.6; hereda `plan_tienda_vector2` de 07h)
-- ===========================================================================================================================================
-- La columna Vector2 de la mesa (lo VIGENTE real de una proyección) y la venta proyectada de los meses puente para el stock.
-- Entrada: { proyeccion_id, gml_ids: uuid[] | null (null o ausente = todos), puente: { desde, hasta } | null }
-- Salida (UN jsonb):
--   { proyeccion: { id, anio, estado, calculado_at, bloques } | null,   bloques = parametros.bloques
--     gml: [ gml_id, ... ], tiendas: [ tienda_id, ... ],                   diccionarios (orden por id)
--     filas: [ [i_gml, anio, i_tienda | null, bloque, subbloque | null, Σ vigente], ... ],   Y e Y+1; i_tienda nulo = filas base
--     q_sin_stock: [ [i_gml, Σ vigente de Y], ... ],                        filas con aviso de cola larga (§11 P10)
--     puente: [ [i_gml, equivalencia_id | null, agrupacion_marca_id, Σ meses], ... ] }
-- Reglas:
--   * Filas y registros ACTIVOS de la proyección; vigente = coalesce(decidido, propuesto, 0) (`vigenteDe` de M7). No filtra por estado
--     de la proyección: lo decide el servidor (la mesa mira la proyección en trabajo; el importador, la más reciente en trabajo).
--   * `filas` agrupa por (GML, año, tienda, bloque, subbloque): el servidor arma d26 (base + `nuevas_anterior` de Y), d27 y d512
--     (aperturas de Y+1) sin sumar nunca una apertura en tiendas actuales (R8).
--   * `q_sin_stock`: Σ vigente de Y de los registros con aviso `revision_cola_larga` o `disponibilidad_bajo_minimo` (supuesto de la
--     ficha §11 P10; cambiarlo es un `create or replace` posterior o TypeScript).
--   * `puente`: Σ de `meses` de Y entre el mes de `puente.desde` y el de `puente.hasta` (los meses terminados sin publicar, §5.6), por
--     (GML, equivalencia de la fila, agrupación de marca), de todas las filas (base y de tienda). Solo si los dos extremos son de Y y
--     desde <= hasta; si no, vacío. Sin tuplas en cero.
--   * Orden determinista (diccionarios por id, tuplas por índice). Una proyección inexistente da `proyeccion: null` y listas vacías.
-- Presupuesto de la ficha: <= 300 ms y <= 150 KB (medición después de aplicar).
create or replace function public.mesa_vector2(p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with a as materialized (
    select
      nullif(p ->> 'proyeccion_id', '')::uuid as proy,
      case when jsonb_typeof(p -> 'gml_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'gml_ids'))::uuid[] end as gml_ids,
      case when jsonb_typeof(p -> 'puente') = 'object' then nullif(p #>> '{puente,desde}', '')::date end as pd,
      case when jsonb_typeof(p -> 'puente') = 'object' then nullif(p #>> '{puente,hasta}', '')::date end as ph
  ),
  pr as materialized (
    select pp.id, pp.anio_en_curso as y, pp.estado, pp.calculado_at, pp.parametros
    from public.proyecciones pp
    where pp.id = (select a.proy from a)
  ),
  fa as materialized (
    select
      f.gml_id,
      f.tienda_id,
      f.equivalencia_id,
      f.agrupacion_marca_id,
      x.anio,
      x.bloque,
      x.subbloque,
      coalesce(x.decidido, x.propuesto, 0)::bigint as vig,
      x.meses,
      x.avisos
    from public.proyeccion_filas f
    join pr on pr.id = f.proyeccion_id
    join public.proyeccion_fila_anios x on x.fila_id = f.id and x.activo
    where f.activo
      and x.anio in (pr.y, pr.y + 1)
      and ((select a.gml_ids from a) is null or f.gml_id = any ((select a.gml_ids from a)::uuid[]))
  ),
  dg as materialized (
    select z.gml_id, (row_number() over (order by z.gml_id) - 1)::integer as i
    from (select distinct fa.gml_id from fa) z
  ),
  dt as materialized (
    select z.tienda_id, (row_number() over (order by z.tienda_id) - 1)::integer as i
    from (select distinct fa.tienda_id from fa where fa.tienda_id is not null) z
  ),
  fs as materialized (
    select fa.gml_id, fa.anio, fa.tienda_id, fa.bloque, fa.subbloque, sum(fa.vig)::bigint as u
    from fa
    group by fa.gml_id, fa.anio, fa.tienda_id, fa.bloque, fa.subbloque
  ),
  qs as materialized (
    select fa.gml_id, sum(fa.vig)::bigint as u
    from fa
    cross join pr
    where fa.anio = pr.y
      and fa.avisos ?| array['revision_cola_larga', 'disponibilidad_bajo_minimo']
    group by fa.gml_id
  ),
  pu as materialized (
    select fa.gml_id, fa.equivalencia_id, fa.agrupacion_marca_id, sum(m.v)::bigint as u
    from fa
    cross join pr
    cross join a
    cross join lateral unnest(fa.meses) with ordinality as m(v, i)
    where fa.anio = pr.y
      and a.pd is not null
      and a.ph is not null
      and a.pd <= a.ph
      and extract(year from a.pd) = pr.y
      and extract(year from a.ph) = pr.y
      and m.i >= extract(month from a.pd)
      and m.i <= extract(month from a.ph)
    group by fa.gml_id, fa.equivalencia_id, fa.agrupacion_marca_id
    having sum(m.v) <> 0
  )
  select jsonb_build_object(
    'proyeccion', (
      select jsonb_build_object(
        'id', pr.id, 'anio', pr.y, 'estado', pr.estado, 'calculado_at', pr.calculado_at,
        'bloques', case when jsonb_typeof(pr.parametros -> 'bloques') = 'object' then pr.parametros -> 'bloques' else '{}'::jsonb end)
      from pr),
    'gml', coalesce((select jsonb_agg(dg.gml_id order by dg.i) from dg), '[]'::jsonb),
    'tiendas', coalesce((select jsonb_agg(dt.tienda_id order by dt.i) from dt), '[]'::jsonb),
    'filas', coalesce(
      (select jsonb_agg(jsonb_build_array(g.i, s.anio, t.i, s.bloque, s.subbloque, s.u)
                        order by g.i, s.anio, t.i nulls first, s.bloque, s.subbloque nulls first)
         from fs s
         join dg g on g.gml_id = s.gml_id
         left join dt t on t.tienda_id = s.tienda_id),
      '[]'::jsonb),
    'q_sin_stock', coalesce(
      (select jsonb_agg(jsonb_build_array(g.i, q.u) order by g.i)
         from qs q
         join dg g on g.gml_id = q.gml_id),
      '[]'::jsonb),
    'puente', coalesce(
      (select jsonb_agg(jsonb_build_array(g.i, u.equivalencia_id, u.agrupacion_marca_id, u.u)
                        order by g.i, u.equivalencia_id nulls first, u.agrupacion_marca_id)
         from pu u
         join dg g on g.gml_id = u.gml_id),
      '[]'::jsonb)
  );
$$;

revoke execute on function public.mesa_vector2(jsonb) from public, anon, authenticated;
grant execute on function public.mesa_vector2(jsonb) to service_role;

comment on function public.mesa_vector2(jsonb) is
  'M7 07j 0.22.0 (2.3): lo vigente de una proyeccion para la mesa, en un jsonb { proyeccion {id, anio, estado, calculado_at, bloques} o null, gml y tiendas (diccionarios), filas [[i_gml, anio, i_tienda o null (base), bloque, subbloque, suma vigente]] de Y e Y+1, q_sin_stock [[i_gml, suma vigente de Y con aviso de cola larga]], puente [[i_gml, equivalencia o null, agrupacion de marca, suma de meses de Y entre puente.desde y puente.hasta]] }. p: proyeccion_id, gml_ids (null = todos), puente {desde, hasta} o null. Vigente = coalesce(decidido, propuesto, 0). Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- 12. `guardar_corrida_mesa(p jsonb) returns jsonb` (escritura; ficha §2.3, §5.1.5, I10, R31)
-- ===========================================================================================================================================
-- La ÚNICA escritura de corridas `motor` y de `mesa_valores_tienda`. La llama `src/lib/mesa/consultas.ts` con `service_role` desde
-- `POST /api/mesa/corridas` (`requirePlanner`; `requireAdmin` si los parámetros difieren de los vigentes, [D8]). Entrada (zod; el
-- servidor pone perfil y nombre de la sesión y calcula huellas y valores con el motor):
--   { anio, k_prima, parametros, version_motor, bloques, huella_cargas, huella_maestros, huella, resumen, perfil_id, usuario_nombre,
--     valores: [ { gml_id, tienda_id, tratamiento, temporada, historia, real_corte, mismo_periodo_ant, ritmo, ritmo_siguiente, cierre,
--                  siguiente, venta_soles, costo, avisos }, ... ] }     (1 a 12 000)
-- En una transacción (la de la llamada RPC):
--   1. Candado de aviso de transacción por ('mesa_corrida', anio): dos «Recalcular» simultáneos del mismo año se serializan y el segundo
--      ve la corrida del primero (R31: una sola corrida).
--   2. Si la corrida VIGENTE (la más reciente activa con origen motor, mismo anio y mismo k_prima) tiene la misma huella, la devuelve con
--      `repetida: true` sin insertar nada (sin ventana de tiempo, I10). Una corrida anterior con la misma huella que no es la vigente NO
--      cuenta: se crea otra que pasa a ser la vigente (§5.1.5).
--   3. Si algún valor es de una tienda que no existe o no es tipo Tienda -> { codigo: 'tienda_no_valida' } sin insertar.
--   4. Inserta la corrida (`origen = 'motor'`, `created_at = clock_timestamp()` para que el orden de «la más reciente» sea estricto
--      también dentro de una transacción) y sus valores con `jsonb_to_recordset` (la PK rechaza un par GML x tienda repetido).
-- AUTOR (auditoría 0044, I-3): `perfil_id` debe ser un perfil ACTIVO admin o planner; si no -> { codigo: 'perfil_no_valido' } sin
-- insertar. `usuario_nombre` se LEE de `perfiles` (nombre o, vacío, email): el del cuerpo se acepta y se ignora (el servidor lo sigue
-- mandando; así un fallo del servidor o un uso directo de service_role no firma una corrida a nombre de otro).
-- Errores en el jsonb: `payload_invalido` (falta anio, k_prima o huella), `perfil_no_valido`, `sin_valores`, `demasiados_valores`
-- (> 12 000), `tienda_no_valida`. Éxito: { repetida, corrida (la fila), valores (filas insertadas; 0 si repetida) }.
create or replace function public.guardar_corrida_mesa(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_anio integer := nullif(p ->> 'anio', '')::integer;
  v_kp date := nullif(p ->> 'k_prima', '')::date;
  v_huella text := nullif(p ->> 'huella', '');
  v_vig public.mesa_corridas%rowtype;
  v_fila public.mesa_corridas%rowtype;
  v_n integer;
  v_pf_id uuid;
  v_pf_nombre text;
begin
  if v_anio is null or v_kp is null or v_huella is null then
    return jsonb_build_object('codigo', 'payload_invalido');
  end if;
  select pf.id, left(coalesce(nullif(btrim(pf.nombre), ''), pf.email), 200)
    into v_pf_id, v_pf_nombre
    from public.perfiles pf
   where pf.id = nullif(p ->> 'perfil_id', '')::uuid
     and pf.activo
     and pf.rol in ('admin', 'planner');
  if v_pf_id is null then
    return jsonb_build_object('codigo', 'perfil_no_valido');
  end if;
  if jsonb_typeof(p -> 'valores') is distinct from 'array' or jsonb_array_length(p -> 'valores') = 0 then
    return jsonb_build_object('codigo', 'sin_valores');
  end if;
  if jsonb_array_length(p -> 'valores') > 12000 then
    return jsonb_build_object('codigo', 'demasiados_valores');
  end if;

  perform pg_advisory_xact_lock(hashtext('mesa_corrida'), v_anio);

  select * into v_vig
    from public.mesa_corridas c
   where c.activo
     and c.origen = 'motor'
     and c.anio = v_anio
     and c.k_prima = v_kp
   order by c.created_at desc, c.id desc
   limit 1;
  if found and v_vig.huella = v_huella then
    return jsonb_build_object('repetida', true, 'corrida', to_jsonb(v_vig), 'valores', 0);
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p -> 'valores') as x(tienda_id uuid)
      left join public.tiendas t on t.id = x.tienda_id
     where t.id is null or t.tipo <> 'Tienda'
  ) then
    return jsonb_build_object('codigo', 'tienda_no_valida');
  end if;

  insert into public.mesa_corridas (
    anio, k_prima, parametros, version_motor, origen, archivo_prototipo, bloques, huella_cargas, huella_maestros, huella, resumen,
    perfil_id, usuario_nombre, created_at, updated_at
  )
  values (
    v_anio,
    v_kp,
    p -> 'parametros',
    nullif(p ->> 'version_motor', '')::integer,
    'motor',
    null,
    p -> 'bloques',
    p ->> 'huella_cargas',
    p ->> 'huella_maestros',
    v_huella,
    p -> 'resumen',
    v_pf_id,
    v_pf_nombre,
    clock_timestamp(),
    clock_timestamp()
  )
  returning * into v_fila;

  insert into public.mesa_valores_tienda (
    corrida_id, gml_id, tienda_id, tratamiento, temporada, historia, real_corte, mismo_periodo_ant, ritmo, ritmo_siguiente, cierre,
    siguiente, venta_soles, costo, avisos
  )
  select
    v_fila.id, x.gml_id, x.tienda_id, x.tratamiento, x.temporada, x.historia, x.real_corte, x.mismo_periodo_ant, x.ritmo,
    x.ritmo_siguiente, x.cierre, x.siguiente, x.venta_soles, x.costo, coalesce(x.avisos, '{}'::text[])
  from jsonb_to_recordset(p -> 'valores') as x(
    gml_id uuid, tienda_id uuid, tratamiento text, temporada text, historia integer[], real_corte integer, mismo_periodo_ant integer,
    ritmo numeric, ritmo_siguiente numeric, cierre integer, siguiente integer, venta_soles numeric, costo numeric, avisos text[]
  );
  get diagnostics v_n = row_count;

  return jsonb_build_object('repetida', false, 'corrida', to_jsonb(v_fila), 'valores', v_n);
end;
$$;

revoke execute on function public.guardar_corrida_mesa(jsonb) from public, anon, authenticated;
grant execute on function public.guardar_corrida_mesa(jsonb) to service_role;

comment on function public.guardar_corrida_mesa(jsonb) is
  'M7 07j 0.22.0 (2.3, I10): unica escritura de corridas motor y de mesa_valores_tienda. Candado de aviso por (mesa_corrida, anio); si la corrida vigente (mas reciente activa motor del mismo anio y k_prima) tiene la misma huella la devuelve con repetida true sin insertar; si no, inserta la corrida (created_at = clock_timestamp) y sus valores (1 a 12000, solo tiendas tipo Tienda). Autor: perfil_id debe ser un perfil activo admin o planner (perfil_no_valido); usuario_nombre se lee de perfiles (el del cuerpo se ignora). Errores en el jsonb (codigo): payload_invalido, perfil_no_valido, sin_valores, demasiados_valores, tienda_no_valida. Solo service_role.';

-- ===========================================================================================================================================
-- 13. `mesa_leer_corrida(p jsonb) returns jsonb` (lectura; ficha §2.3, I14, R39)
-- ===========================================================================================================================================
-- Los valores de una corrida en forma compacta, en un solo jsonb (evita el corte de 1 000 filas de PostgREST). El servidor la guarda en
-- caché por `corrida_id` (la corrida es inmutable).
-- Entrada: { corrida_id, gml_ids: uuid[] | null (filtra corridas motor), lamina_ids: text[] | null (filtra corridas prototipo) }
-- Salida:
--   { corrida: { id, anio, k_prima, origen, version_motor, parametros, bloques, huella_cargas, huella_maestros, huella,
--                archivo_prototipo, resumen, perfil_id, usuario_nombre, activo, created_at } | null,
--     gml: [ gml_id, ... ] (motor), laminas: [ lamina_id, ... ] (prototipo), tiendas: [ tienda_id, ... ],
--     v: motor     -> [ [i_gml, i_tienda, tratamiento, temporada, historia, real_corte, mismo_periodo_ant, ritmo, ritmo_siguiente,
--                        cierre, siguiente, venta_soles, costo, avisos], ... ]
--        prototipo -> [ [i_lamina, i_tienda, historia, real_corte, mismo_periodo_ant, cierre, siguiente, venta_soles, margen], ... ] }
-- Orden determinista (diccionarios por id, tuplas por índice). Presupuesto de la ficha: <= 400 ms y <= 700 KB por corrida entera.
create or replace function public.mesa_leer_corrida(p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with a as materialized (
    select
      nullif(p ->> 'corrida_id', '')::uuid as id,
      case when jsonb_typeof(p -> 'gml_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'gml_ids'))::uuid[] end as gml_ids,
      case when jsonb_typeof(p -> 'lamina_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'lamina_ids')) end as lamina_ids
  ),
  c as materialized (
    select x.*
    from public.mesa_corridas x
    where x.id = (select a.id from a)
  ),
  vt as materialized (
    select v.*
    from public.mesa_valores_tienda v
    where v.corrida_id = (select a.id from a)
      and ((select a.gml_ids from a) is null or v.gml_id = any ((select a.gml_ids from a)::uuid[]))
  ),
  vp as materialized (
    select v.*
    from public.mesa_valores_prototipo v
    where v.corrida_id = (select a.id from a)
      and ((select a.lamina_ids from a) is null or v.lamina_id = any ((select a.lamina_ids from a)::text[]))
  ),
  dg as materialized (
    select z.gml_id, (row_number() over (order by z.gml_id) - 1)::integer as i
    from (select distinct vt.gml_id from vt) z
  ),
  dl as materialized (
    select z.lamina_id, (row_number() over (order by z.lamina_id collate "C") - 1)::integer as i
    from (select distinct vp.lamina_id from vp) z
  ),
  dt as materialized (
    select z.tienda_id, (row_number() over (order by z.tienda_id) - 1)::integer as i
    from (select vt.tienda_id from vt union select vp.tienda_id from vp) z
  )
  select jsonb_build_object(
    'corrida', (
      select jsonb_build_object(
        'id', c.id, 'anio', c.anio, 'k_prima', c.k_prima, 'origen', c.origen, 'version_motor', c.version_motor,
        'parametros', c.parametros, 'bloques', c.bloques, 'huella_cargas', c.huella_cargas, 'huella_maestros', c.huella_maestros,
        'huella', c.huella, 'archivo_prototipo', c.archivo_prototipo, 'resumen', c.resumen, 'perfil_id', c.perfil_id,
        'usuario_nombre', c.usuario_nombre, 'activo', c.activo, 'created_at', c.created_at)
      from c),
    'gml', coalesce((select jsonb_agg(dg.gml_id order by dg.i) from dg), '[]'::jsonb),
    'laminas', coalesce((select jsonb_agg(dl.lamina_id order by dl.i) from dl), '[]'::jsonb),
    'tiendas', coalesce((select jsonb_agg(dt.tienda_id order by dt.i) from dt), '[]'::jsonb),
    'v', coalesce(
      case when (select c.origen from c) = 'prototipo' then
        (select jsonb_agg(jsonb_build_array(l.i, t.i, to_jsonb(v.historia), v.real_corte, v.mismo_periodo_ant, v.cierre, v.siguiente,
                                            v.venta_soles, v.margen)
                          order by l.i, t.i)
           from vp v
           join dl l on l.lamina_id = v.lamina_id
           join dt t on t.tienda_id = v.tienda_id)
      else
        (select jsonb_agg(jsonb_build_array(g.i, t.i, v.tratamiento, v.temporada, to_jsonb(v.historia), v.real_corte,
                                            v.mismo_periodo_ant, v.ritmo, v.ritmo_siguiente, v.cierre, v.siguiente, v.venta_soles,
                                            v.costo, to_jsonb(v.avisos))
                          order by g.i, t.i)
           from vt v
           join dg g on g.gml_id = v.gml_id
           join dt t on t.tienda_id = v.tienda_id)
      end,
      '[]'::jsonb)
  );
$$;

revoke execute on function public.mesa_leer_corrida(jsonb) from public, anon, authenticated;
grant execute on function public.mesa_leer_corrida(jsonb) to service_role;

comment on function public.mesa_leer_corrida(jsonb) is
  'M7 07j 0.22.0 (2.3, I14): valores de una corrida en un jsonb compacto { corrida (cabecera o null), gml, laminas y tiendas (diccionarios), v (motor: [[i_gml, i_tienda, tratamiento, temporada, historia, real_corte, mismo_periodo_ant, ritmo, ritmo_siguiente, cierre, siguiente, venta_soles, costo, avisos]]; prototipo: [[i_lamina, i_tienda, historia, real_corte, mismo_periodo_ant, cierre, siguiente, venta_soles, margen]]) }. p: corrida_id, gml_ids (filtra motor), lamina_ids (filtra prototipo). Evita el corte de 1000 filas de PostgREST. Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- 14. `mesa_estado_laminas(p jsonb) returns jsonb` (lectura; ficha §2.3, §5.3, I3, I14, R33, R39)
-- ===========================================================================================================================================
-- El estado de decisión de las láminas de un año, para la lista, los KPI y `GET /api/mesa/estado`. NUNCA devuelve `foto` (la lee la
-- lámina abierta y la escritura).
-- Entrada: { anio, lamina_ids: text[] | null (null o ausente = todas las que tienen decisiones en ese año) }
-- Salida: { anio, laminas: [ {
--     lamina_id,
--     ultima: { id, version, tipo, origen, corrida_id, proyeccion_id, gml_ids, tiendas, mix, eqmix, perfil_id, usuario_nombre, rol,
--               created_at, fecha_origen },                         la VIGENTE = la de mayor versión (S5)
--     aprobacion: { id, version, origen, corrida_id, proyeccion_id, gml_ids, d_cierre, d_siguiente, nota, perfil_id, usuario_nombre,
--                   rol, created_at, fecha_origen } | null,         la última `aprobacion` sin `retiro` de versión mayor (I3)
--     ultimo_ajuste: { version, perfil_id, usuario_nombre, rol, created_at, fecha_origen } | null,   «ajustado_por/at» (spec §7.1)
--     ajustes_posteriores: boolean } ] }                            hay un `ajustes` de versión mayor que la aprobación vigente (I4)
-- Con `distinct on` y `not exists`, sobre el índice único (lamina_id, anio, version desc). El estado (`pendiente`, `con_ajustes`,
-- `aprobada`, `aprobada_con_cambios`, `desactualizada`) lo deriva TypeScript (`estadoLamina`) con esto y la composición activa.
-- Presupuesto de la ficha: <= 200 ms.
create or replace function public.mesa_estado_laminas(p jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with a as materialized (
    select
      nullif(p ->> 'anio', '')::integer as y,
      case when jsonb_typeof(p -> 'lamina_ids') = 'array'
           then array(select jsonb_array_elements_text(p -> 'lamina_ids')) end as ids
  ),
  d as materialized (
    select
      x.id, x.lamina_id, x.version, x.tipo, x.origen, x.corrida_id, x.proyeccion_id, x.gml_ids, x.tiendas, x.mix, x.eqmix,
      x.d_cierre, x.d_siguiente, x.nota, x.perfil_id, x.usuario_nombre, x.rol, x.fecha_origen, x.created_at
    from public.decisiones_lamina x
    where x.anio = (select a.y from a)
      and ((select a.ids from a) is null or x.lamina_id = any ((select a.ids from a)::text[]))
  ),
  ul as materialized (
    select distinct on (d.lamina_id) d.*
    from d
    order by d.lamina_id, d.version desc
  ),
  ap as materialized (
    select distinct on (d.lamina_id) d.*
    from d
    where d.tipo = 'aprobacion'
      and not exists (
        select 1 from d r
        where r.lamina_id = d.lamina_id
          and r.tipo = 'retiro'
          and r.version > d.version
      )
    order by d.lamina_id, d.version desc
  ),
  aj as materialized (
    select distinct on (d.lamina_id) d.*
    from d
    where d.tipo = 'ajustes'
    order by d.lamina_id, d.version desc
  )
  select jsonb_build_object(
    'anio', (select a.y from a),
    'laminas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'lamina_id', u.lamina_id,
        'ultima', jsonb_build_object(
          'id', u.id, 'version', u.version, 'tipo', u.tipo, 'origen', u.origen, 'corrida_id', u.corrida_id,
          'proyeccion_id', u.proyeccion_id, 'gml_ids', to_jsonb(u.gml_ids), 'tiendas', u.tiendas, 'mix', u.mix, 'eqmix', u.eqmix,
          'perfil_id', u.perfil_id, 'usuario_nombre', u.usuario_nombre, 'rol', u.rol, 'created_at', u.created_at,
          'fecha_origen', u.fecha_origen),
        'aprobacion', case when ap.id is null then null else jsonb_build_object(
          'id', ap.id, 'version', ap.version, 'origen', ap.origen, 'corrida_id', ap.corrida_id, 'proyeccion_id', ap.proyeccion_id,
          'gml_ids', to_jsonb(ap.gml_ids), 'd_cierre', ap.d_cierre, 'd_siguiente', ap.d_siguiente, 'nota', ap.nota,
          'perfil_id', ap.perfil_id, 'usuario_nombre', ap.usuario_nombre, 'rol', ap.rol, 'created_at', ap.created_at,
          'fecha_origen', ap.fecha_origen) end,
        'ultimo_ajuste', case when aj.id is null then null else jsonb_build_object(
          'version', aj.version, 'perfil_id', aj.perfil_id, 'usuario_nombre', aj.usuario_nombre, 'rol', aj.rol,
          'created_at', aj.created_at, 'fecha_origen', aj.fecha_origen) end,
        'ajustes_posteriores', coalesce(aj.version > ap.version, false)
      ) order by u.lamina_id collate "C")
      from ul u
      left join ap on ap.lamina_id = u.lamina_id
      left join aj on aj.lamina_id = u.lamina_id
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.mesa_estado_laminas(jsonb) from public, anon, authenticated;
grant execute on function public.mesa_estado_laminas(jsonb) to service_role;

comment on function public.mesa_estado_laminas(jsonb) is
  'M7 07j 0.22.0 (2.3, I3, I14): estado de decision de las laminas de un anio en un jsonb { anio, laminas [{ lamina_id, ultima (mayor version: version, tipo, tiendas, mix, eqmix, autor...), aprobacion (ultima aprobacion sin retiro de version mayor, con d_cierre y d_siguiente) o null, ultimo_ajuste o null, ajustes_posteriores }] }. p: anio, lamina_ids (null = todas las que tienen decisiones). Nunca devuelve foto. Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- 15. `registrar_decision_lamina(p jsonb) returns jsonb` (escritura; ficha §2.3, §3.4, §5.3, I3, R12, R13, R33)
-- ===========================================================================================================================================
-- La ÚNICA escritura de `decisiones_lamina` fuera del importador (prueba estática en TypeScript). La llama `src/lib/mesa/consultas.ts`
-- con `service_role` desde ajustes, aprobar y retirar (`requirePlanner`) y, en E3, desde dividir (`origen = 'division'`). Entrada (zod;
-- perfil de la sesión; tiendas, d_*, mix efectivo y foto recalculados por el servidor; el cliente nunca manda la foto):
--   { lamina_id, anio, version_vista, tipo: 'ajustes'|'aprobacion'|'retiro', origen?: 'mesa'|'division' (defecto mesa), corrida_id,
--     proyeccion_id, gml_ids, tiendas, mix, eqmix, d_cierre, d_siguiente, foto, nota, perfil_id, usuario_nombre, rol, fecha_origen? }
-- `usuario_nombre` y `rol` se ACEPTAN y se IGNORAN (auditoría 0044, I-3): se leen de `perfiles`. En `retiro` se ignoran también
-- `corrida_id`, `gml_ids`, `tiendas`, `mix`, `eqmix`, `d_*` y `foto`: todo se copia de la versión máxima (M-1).
-- En una transacción:
--   1. Autor: `perfil_id` debe ser un perfil ACTIVO admin o planner -> si no, { codigo: 'perfil_no_valido' }; nombre (o email) y rol
--      salen de esa fila (el registro inmutable no puede quedar atribuido a otra persona ni a un rol que no tiene).
--   2. Candado de aviso por ('mesa_decision:' || lamina_id, anio) (el importador toma el mismo): dos actos simultáneos sobre la misma
--      lámina se serializan.
--   3. Lámina inexistente o inactiva -> { codigo: 'lamina_no_encontrada' }.
--   4. `version_vista` distinta de la versión máxima -> { codigo: 'lamina_cambio', version, usuario_nombre, created_at } (los datos de
--      la última versión para el mensaje «{nombre} guardó esta lámina a las {hora}»), sin insertar (R12: uno 201, el otro 409).
--   5. `retiro`: sin ninguna versión previa o sin aprobación vigente -> { codigo: 'sin_aprobacion' } (M-2: antes que la corrida, que el
--      retiro no trae); nota >= 10 ('nota_requerida'); COPIA `corrida_id`, `gml_ids`, `tiendas`, `mix` y `eqmix` de la versión máxima
--      (I3, M-1).
--   6. `ajustes` y `aprobacion`: la corrida debe ser `origen = 'motor'`, ACTIVA y del mismo año (M-3: la corrida de Claudio que se vio;
--      una prototipo solo entra por el importador) -> si no, { codigo: 'sin_corrida' }. `gml_ids` sin repetidos y de 1 a 200
--      ('decision_invalida', detalle 'gml_ids') e IGUAL, como conjunto, a la composición activa de la lámina en `lamina_gml` (propios y
--      mal clasificados) -> si no, { codigo: 'gml_fuera_de_lamina', sobran: [gml del cuerpo que no son de la lámina], faltan: [gml
--      activos de la lámina que no vienen] } (I-4: una aprobación no puede citar la composición de otra lámina ni GML inventados).
--   7. `aprobacion` exige `d_cierre`, `d_siguiente` y `foto` objeto ('aprobacion_incompleta'), fuentes del catálogo (claudio, vector2,
--      luis, manual; 'fuente'), `d_cierre.valor`, `d_siguiente.valor`, `.tiendas` y `.aperturas` ENTEROS de 0 a 100 000 000 ('valores';
--      M-4: E2 los escribirá en la proyección; el tope es `MAX_TOTAL_MESA` del servidor) y `d_siguiente.valor = tiendas + aperturas`
--      ('d_siguiente_valor'), todos con { codigo: 'decision_invalida', detalle }; nota >= 10 si alguna fuente es `manual`
--      ('nota_requerida'). `ajustes` ignora d_* y foto (quedan nulos).
--   8. Inserta la versión max + 1 y devuelve { decision: la fila sin `foto` }. Un `unique_violation` de versión (no debería pasar con el
--      candado) se traduce a `lamina_cambio`.
create or replace function public.registrar_decision_lamina(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lid text := nullif(p ->> 'lamina_id', '');
  v_anio integer := nullif(p ->> 'anio', '')::integer;
  v_vista integer := nullif(p ->> 'version_vista', '')::integer;
  v_tipo text := p ->> 'tipo';
  v_origen text := coalesce(nullif(p ->> 'origen', ''), 'mesa');
  v_nota text := nullif(btrim(coalesce(p ->> 'nota', '')), '');
  v_corrida uuid;
  v_lam public.laminas%rowtype;
  v_ult public.decisiones_lamina%rowtype;
  v_max integer;
  v_gml uuid[];
  v_comp uuid[];
  v_tiendas jsonb;
  v_mix jsonb;
  v_eqmix jsonb;
  v_dc jsonb;
  v_ds jsonb;
  v_foto jsonb;
  v_pf_id uuid;
  v_pf_nombre text;
  v_pf_rol text;
  v_fila public.decisiones_lamina%rowtype;
begin
  if v_lid is null or v_anio is null or v_vista is null or v_tipo is null
     or v_tipo not in ('ajustes', 'aprobacion', 'retiro') then
    return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'payload');
  end if;
  if v_origen not in ('mesa', 'division') then
    return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'origen');
  end if;

  select pf.id, left(coalesce(nullif(btrim(pf.nombre), ''), pf.email), 200), pf.rol
    into v_pf_id, v_pf_nombre, v_pf_rol
    from public.perfiles pf
   where pf.id = nullif(p ->> 'perfil_id', '')::uuid
     and pf.activo
     and pf.rol in ('admin', 'planner');
  if v_pf_id is null then
    return jsonb_build_object('codigo', 'perfil_no_valido');
  end if;

  perform pg_advisory_xact_lock(hashtext('mesa_decision:' || v_lid), v_anio);

  select * into v_lam
    from public.laminas
   where id = v_lid;
  if not found or not v_lam.activo then
    return jsonb_build_object('codigo', 'lamina_no_encontrada');
  end if;

  select * into v_ult
    from public.decisiones_lamina d
   where d.lamina_id = v_lid
     and d.anio = v_anio
   order by d.version desc
   limit 1;
  v_max := coalesce(v_ult.version, 0);
  if v_vista <> v_max then
    return jsonb_build_object('codigo', 'lamina_cambio', 'version', v_max, 'usuario_nombre', v_ult.usuario_nombre,
                              'created_at', v_ult.created_at);
  end if;

  if v_tipo = 'retiro' then
    if v_max = 0 or not exists (
      select 1
        from public.decisiones_lamina a
       where a.lamina_id = v_lid
         and a.anio = v_anio
         and a.tipo = 'aprobacion'
         and not exists (
           select 1 from public.decisiones_lamina r
            where r.lamina_id = a.lamina_id
              and r.anio = a.anio
              and r.tipo = 'retiro'
              and r.version > a.version
         )
    ) then
      return jsonb_build_object('codigo', 'sin_aprobacion');
    end if;
    if v_nota is null or char_length(v_nota) < 10 then
      return jsonb_build_object('codigo', 'nota_requerida');
    end if;
    v_corrida := v_ult.corrida_id;
    v_gml := v_ult.gml_ids;
    v_tiendas := v_ult.tiendas;
    v_mix := v_ult.mix;
    v_eqmix := v_ult.eqmix;
  else
    v_corrida := nullif(p ->> 'corrida_id', '')::uuid;
    if v_corrida is null or not exists (
      select 1 from public.mesa_corridas c
       where c.id = v_corrida and c.anio = v_anio and c.origen = 'motor' and c.activo
    ) then
      return jsonb_build_object('codigo', 'sin_corrida');
    end if;

    if jsonb_typeof(p -> 'gml_ids') = 'array' then
      v_gml := array(select jsonb_array_elements_text(p -> 'gml_ids'))::uuid[];
    end if;
    if v_gml is null or cardinality(v_gml) not between 1 and 200
       or cardinality(v_gml) <> (select count(distinct x.g) from unnest(v_gml) as x(g)) then
      return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'gml_ids');
    end if;
    v_comp := array(
      select lg.gml_id from public.lamina_gml lg where lg.lamina_id = v_lid and lg.activo order by lg.gml_id
    );
    if array(select x.g from unnest(v_gml) as x(g) order by x.g) is distinct from v_comp then
      return jsonb_build_object(
        'codigo', 'gml_fuera_de_lamina',
        'sobran', coalesce((select jsonb_agg(x.g order by x.g) from unnest(v_gml) as x(g) where x.g <> all (v_comp)), '[]'::jsonb),
        'faltan', coalesce((select jsonb_agg(c.g order by c.g) from unnest(v_comp) as c(g) where c.g <> all (v_gml)), '[]'::jsonb)
      );
    end if;

    v_tiendas := case when jsonb_typeof(p -> 'tiendas') = 'object' then p -> 'tiendas' else '{}'::jsonb end;
    v_mix := case when jsonb_typeof(p -> 'mix') = 'object' then p -> 'mix' else '{}'::jsonb end;
    v_eqmix := case when jsonb_typeof(p -> 'eqmix') = 'object' then p -> 'eqmix' else '{}'::jsonb end;
    if v_tipo = 'aprobacion' then
      v_dc := p -> 'd_cierre';
      v_ds := p -> 'd_siguiente';
      v_foto := p -> 'foto';
      if jsonb_typeof(v_dc) is distinct from 'object' or jsonb_typeof(v_ds) is distinct from 'object'
         or jsonb_typeof(v_foto) is distinct from 'object' then
        return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'aprobacion_incompleta');
      end if;
      if coalesce(v_dc ->> 'fuente', '') not in ('claudio', 'vector2', 'luis', 'manual')
         or coalesce(v_ds ->> 'fuente', '') not in ('claudio', 'vector2', 'luis', 'manual') then
        return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'fuente');
      end if;
      if exists (
        select 1
          from (values (v_dc -> 'valor'), (v_ds -> 'valor'), (v_ds -> 'tiendas'), (v_ds -> 'aperturas')) as x(n)
         where case when jsonb_typeof(x.n) = 'number'
                    then (x.n #>> '{}')::numeric not between 0 and 100000000
                         or (x.n #>> '{}')::numeric <> trunc((x.n #>> '{}')::numeric)
                    else true end
      ) then
        return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'valores');
      end if;
      if (v_ds ->> 'valor')::numeric <> (v_ds ->> 'tiendas')::numeric + (v_ds ->> 'aperturas')::numeric then
        return jsonb_build_object('codigo', 'decision_invalida', 'detalle', 'd_siguiente_valor');
      end if;
      if (v_dc ->> 'fuente' = 'manual' or v_ds ->> 'fuente' = 'manual')
         and (v_nota is null or char_length(v_nota) < 10) then
        return jsonb_build_object('codigo', 'nota_requerida');
      end if;
    end if;
  end if;

  begin
    insert into public.decisiones_lamina (
      lamina_id, anio, version, tipo, origen, corrida_id, proyeccion_id, gml_ids, tiendas, mix, eqmix, d_cierre, d_siguiente, foto,
      nota, perfil_id, usuario_nombre, rol, fecha_origen, huella_origen
    )
    values (
      v_lid, v_anio, v_max + 1, v_tipo, v_origen, v_corrida, nullif(p ->> 'proyeccion_id', '')::uuid, v_gml, v_tiendas, v_mix,
      v_eqmix, v_dc, v_ds, v_foto, v_nota, v_pf_id, v_pf_nombre, v_pf_rol,
      nullif(p ->> 'fecha_origen', '')::timestamptz, null
    )
    returning * into v_fila;
  exception
    when unique_violation then
      return jsonb_build_object('codigo', 'lamina_cambio', 'version', v_max + 1);
  end;

  return jsonb_build_object('decision', to_jsonb(v_fila) - 'foto');
end;
$$;

revoke execute on function public.registrar_decision_lamina(jsonb) from public, anon, authenticated;
grant execute on function public.registrar_decision_lamina(jsonb) to service_role;

comment on function public.registrar_decision_lamina(jsonb) is
  'M7 07j 0.22.0 (2.3, I3): unica escritura de decisiones_lamina fuera del importador. Candado de aviso por (lamina, anio); lamina inexistente o inactiva -> lamina_no_encontrada; version_vista distinta de la maxima -> lamina_cambio (con version, usuario_nombre y created_at de la ultima); autor: perfil activo admin o planner (perfil_no_valido), nombre y rol leidos de perfiles (los del cuerpo se ignoran); retiro sin versiones o sin aprobacion vigente (sin_aprobacion), nota >= 10, copia corrida, gml_ids, tiendas, mix y eqmix de la version maxima; ajustes y aprobacion: corrida motor activa del anio (sin_corrida), gml_ids sin repetidos de 1 a 200 e iguales a la composicion activa de la lamina (gml_fuera_de_lamina con sobran y faltan); aprobacion exige d_cierre, d_siguiente y foto, fuentes del catalogo, cifras enteras de 0 a 100000000 y d_siguiente.valor = tiendas + aperturas (decision_invalida con detalle), nota con fuente manual (nota_requerida). Inserta version max + 1 y devuelve la fila sin foto. Errores en el jsonb (codigo), sin raise. Solo service_role.';

-- ===========================================================================================================================================
-- 16. `importar_mesa_prototipo(p jsonb) returns jsonb` (escritura; ficha §2.3, §4.6, §5.11, B1-B5, I1, I2, R21, R35)
-- ===========================================================================================================================================
-- Todo el importador del prototipo en UNA transacción. El navegador normaliza los archivos, el servidor RESUELVE todo (géneros, GML con
-- el árbol, mundo vacío elegido, mal clasificados confirmados, tiendas, agrupaciones, perfiles asignados, foto de cada decisión con el
-- mix del prototipo) y llama a esta función con `service_role` desde `POST /api/mesa/importar` (`requireAdmin`; la vista previa y la
-- `huella_previa` son del servidor). Entrada:
--   { anio, perfil_id, usuario_nombre,                                     quien importa (plan_luis y corrida)
--     laminas: [ { id, genero_id, mundo_id | null, titulo, es_otras, nota, luis_grupo, orden,
--                  gml: [ { gml_id, rol: 'propio'|'mal_clasificado', destino_gml_id | null } ],    los RESUELTOS
--                  grupos: [ { grupo, es_resto, descripcion, orden } ] } ],                         sin equivalencias (I2)
--     plan_luis: [ { luis_grupo, real_anterior, real_ytd, ytd_hasta, cierre, siguiente, incluye_aperturas, archivo, fecha_archivo } ],
--     corrida: { k_prima, parametros, bloques, huella, archivo_prototipo, resumen,
--                valores: [ { lamina_id, tienda_id, historia, real_corte, mismo_periodo_ant, cierre, siguiente, venta_soles, margen } ] },
--     decisiones: [ { lamina_id, tipo: 'aprobacion'|'ajustes', gml_ids, tiendas, mix, eqmix (CLAVES = NOMBRE del grupo), d_cierre,
--                     d_siguiente, foto (foto.eqmix_efectivo con CLAVES = NOMBRE del grupo), nota, perfil_id, fecha_origen,
--                     huella_origen } ] }
-- Por qué `eqmix` llega por NOMBRE de grupo: los ids de los grupos nuevos nacen aquí; la función los traduce al id del grupo activo de
-- esa lámina con el mismo nombre (mayúsculas), en `eqmix` y en `foto.eqmix_efectivo`.
-- Pasos:
--   0. TOPES (auditoría 0044, I-1; antes del candado y sin escribir nada) -> { codigo: 'demasiado_grande', detalle, maximo }: cuerpo
--      (`pg_column_size(p)`) <= 16 MB (el cuerpo HTTP admite 6 MB de texto, `MAX_BYTES_CUERPO`, pero el servidor le AGREGA la foto de
--      cada decisión y el jsonb binario pesa más que el texto); `laminas` <= 400, `decisiones` <= 400 y `plan_luis` <= 400 (ficha y
--      zod del servidor); `corrida.valores` <= 20 000 (láminas x tiendas; alineado con el backend); `gml` <= 200 y `grupos` <= 60 por
--      lámina; en total `gml_total` (vínculos) <= 2 000 y `grupos_total` <= 2 000. Sin topes, miles de decisiones con foto de 256 KB
--      quedarían para siempre (tablas sin delete) y cada una toma su propio candado de aviso (memoria de candados compartida).
--   1. Candado de aviso por ('mesa_importar', anio): dos importaciones del mismo año se serializan.
--   2. Validaciones que NO escriben nada si fallan: anio y corrida presentes ('payload_invalido'); cada `perfil_id` de las decisiones es
--      un perfil ACTIVO admin o planner ({ codigo: 'usuarios_sin_perfil', perfiles }); cada mal clasificado tiene destino en otro GML
--      PROPIO de la misma lámina y ningún propio trae destino ({ codigo: 'destino_invalido', lamina_id, gml_id }); un GML repetido en
--      la misma lámina ({ codigo: 'destino_invalido', detalle: 'gml_repetido', lamina_id, gml_id }: auditoría M-9, el `distinct on`
--      habría elegido un rol cualquiera; el primero en orden de lámina y GML).
--   3. Láminas por id: existente (activa o no) -> nada, se cuenta (los cambios de composición son E3); nueva sin GML -> omitida
--      `sin_gml`; nueva con algún GML ya en otra lámina activa (o en una anterior de este mismo archivo) -> omitida
--      `gml_en_otra_lamina`; nueva cuyo título (por género, mundo y mayúsculas) o cuya «Otras» del género ya tiene otra lámina
--      activa con otro id -> omitida `lamina_duplicada` (sin esto el único parcial abortaría TODA la importación con 23505); si no,
--      se crea (`origen = 'prototipo'`) con sus vínculos (rol y destino) y sus grupos «por definir».
--   4. Plan de Luis por (luis_grupo, anio) activo: mismas cifras (real_anterior, real_ytd, ytd_hasta, cierre, siguiente,
--      incluye_aperturas) -> nada; otras -> la anterior pasa a inactiva (el ÚNICO `update` de la función) y se inserta la nueva; sin
--      anterior -> se inserta. `origen = 'prototipo'`.
--   5. Corrida `prototipo` por (anio, huella del archivo): si no existe se crea (`version_motor = 0`, huellas de cargas y maestros =
--      'prototipo'). Sus valores se insertan con `on conflict do nothing` SOLO para láminas que existen y tiendas tipo Tienda (así una
--      segunda pasada con otras elecciones completa las láminas que antes no se crearon, y la misma pasada inserta 0); los descartados se
--      cuentan por motivo.
--   6. Decisiones, en el orden recibido, con el candado de la lámina de `registrar_decision_lamina`: lámina inexistente -> omitida
--      `lamina_inexistente` (huérfana); lámina que no viene en `laminas` de ESTE archivo -> omitida `lamina_fuera_del_archivo` (I-4: el
--      importador no toca láminas ajenas a la importación); misma `huella_origen` -> ya importada (se cuenta; antes que «inactiva» para
--      que reimportar siga contando lo ya hecho); lámina inactiva -> omitida `lamina_inactiva` (I-4, como `registrar`); la lámina tiene
--      versiones de origen distinto de prototipo en ese año -> omitida `con_versiones_posteriores` (no se tocan); un nombre de grupo
--      que no existe -> omitida `grupo_desconocido`; `decision_invalida` con `detalle` (una sola decisión mala no aborta toda la
--      importación): 'campos' = lo que violaría un check de `decisiones_lamina` (tipo fuera del catálogo, huella que no es de 64 hex,
--      gml_ids fuera de 1..200, retiro sin nota de 10, aprobación sin d_cierre, d_siguiente o foto, foto > 256 KB, tiendas > 256 KB,
--      mix, eqmix o d_* > 64 KB, nota > 1000); 'valores' = cifras de d_cierre o d_siguiente que no son enteros de 0 a 100 000 000
--      (M-4); 'd_siguiente_valor' = `valor` distinto de tiendas + aperturas; 'gml_fuera_de_lamina' = `gml_ids` repetidos o distintos,
--      como conjunto, de la composición activa de la lámina (I-4). En `ajustes` y `retiro` los d_* y la foto del cuerpo se ignoran (van
--      nulos, como exige el check). Si no,
--      versión max + 1 con `origen = 'prototipo'`, la corrida prototipo, `proyeccion_id` nulo y autor (nombre y rol) LEÍDO de
--      `perfiles` (no del cuerpo).
--   7. Devuelve { repetida (no se insertó nada), corrida_id, conteos { laminas_creadas, laminas_existentes, vinculos, grupos,
--      plan_luis_nuevos, plan_luis_iguales, plan_luis_reemplazados, corrida_creada, valores, decisiones, decisiones_ya_importadas },
--      omitidos [ { tipo, id, motivo, detalle? } | { tipo: 'valores', motivo, n } ] }.
-- Idempotente (R21): la segunda pasada con los mismos archivos y las mismas elecciones inserta 0 filas en todas las tablas.
create or replace function public.importar_mesa_prototipo(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_anio integer := nullif(p ->> 'anio', '')::integer;
  v_corr jsonb := p -> 'corrida';
  v_perfil_imp uuid := nullif(p ->> 'perfil_id', '')::uuid;
  v_nombre_imp text := nullif(p ->> 'usuario_nombre', '');
  v_lam jsonb;
  v_luis jsonb;
  v_dec jsonb;
  v_lid text;
  v_corrida_id uuid;
  v_corrida_creada boolean := false;
  v_omitidos jsonb := '[]'::jsonb;
  v_faltan jsonb;
  v_lam_creadas integer := 0;
  v_lam_existentes integer := 0;
  v_vinculos integer := 0;
  v_grupos integer := 0;
  v_luis_nuevos integer := 0;
  v_luis_iguales integer := 0;
  v_luis_reemplazados integer := 0;
  v_valores integer := 0;
  v_dec_nuevas integer := 0;
  v_dec_ya integer := 0;
  v_n integer;
  v_sin_lamina integer;
  v_sin_tienda integer;
  v_bad_lamina text;
  v_bad_gml text;
  v_ex public.plan_luis%rowtype;
  v_version integer;
  v_eqmix jsonb;
  v_eqef jsonb;
  v_foto jsonb;
  v_falta boolean;
  v_pf_id uuid;
  v_pf_nombre text;
  v_pf_rol text;
begin
  if v_anio is null or v_anio < 2024 or v_anio > 2100 then
    return jsonb_build_object('codigo', 'payload_invalido', 'detalle', 'anio');
  end if;
  if jsonb_typeof(v_corr) is distinct from 'object' or nullif(v_corr ->> 'huella', '') is null then
    return jsonb_build_object('codigo', 'payload_invalido', 'detalle', 'corrida');
  end if;
  if pg_column_size(p) > 16777216 then
    return jsonb_build_object('codigo', 'demasiado_grande', 'detalle', 'cuerpo', 'maximo', 16777216);
  end if;
  select x.detalle, x.maximo
    into v_bad_lamina, v_n
    from (values
      ('laminas', 400, case when jsonb_typeof(p -> 'laminas') = 'array' then jsonb_array_length(p -> 'laminas') else 0 end),
      ('decisiones', 400, case when jsonb_typeof(p -> 'decisiones') = 'array' then jsonb_array_length(p -> 'decisiones') else 0 end),
      ('plan_luis', 400, case when jsonb_typeof(p -> 'plan_luis') = 'array' then jsonb_array_length(p -> 'plan_luis') else 0 end),
      ('valores', 20000, case when jsonb_typeof(v_corr -> 'valores') = 'array' then jsonb_array_length(v_corr -> 'valores') else 0 end),
      ('gml', 200, (select coalesce(max(jsonb_array_length(l -> 'gml')), 0)
                      from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
                     where jsonb_typeof(l -> 'gml') = 'array')),
      ('grupos', 60, (select coalesce(max(jsonb_array_length(l -> 'grupos')), 0)
                        from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
                       where jsonb_typeof(l -> 'grupos') = 'array')),
      ('gml_total', 2000, (select coalesce(sum(jsonb_array_length(l -> 'gml')), 0)
                             from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
                            where jsonb_typeof(l -> 'gml') = 'array')),
      ('grupos_total', 2000, (select coalesce(sum(jsonb_array_length(l -> 'grupos')), 0)
                                from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
                               where jsonb_typeof(l -> 'grupos') = 'array'))
    ) as x(detalle, maximo, n)
   where x.n > x.maximo
   limit 1;
  if v_bad_lamina is not null then
    return jsonb_build_object('codigo', 'demasiado_grande', 'detalle', v_bad_lamina, 'maximo', v_n);
  end if;

  perform pg_advisory_xact_lock(hashtext('mesa_importar'), v_anio);

  select coalesce(jsonb_agg(distinct d ->> 'perfil_id'), '[]'::jsonb)
    into v_faltan
    from jsonb_array_elements(case when jsonb_typeof(p -> 'decisiones') = 'array' then p -> 'decisiones' else '[]'::jsonb end) d
   where not exists (
     select 1 from public.perfiles pf
      where pf.id::text = d ->> 'perfil_id'
        and pf.activo
        and pf.rol in ('admin', 'planner')
   );
  if jsonb_array_length(v_faltan) > 0 then
    return jsonb_build_object('codigo', 'usuarios_sin_perfil', 'perfiles', v_faltan);
  end if;

  select l ->> 'id', g ->> 'gml_id'
    into v_bad_lamina, v_bad_gml
    from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
    cross join lateral jsonb_array_elements(case when jsonb_typeof(l -> 'gml') = 'array' then l -> 'gml' else '[]'::jsonb end) g
   where (coalesce(g ->> 'rol', 'propio') = 'propio' and nullif(g ->> 'destino_gml_id', '') is not null)
      or (coalesce(g ->> 'rol', 'propio') = 'mal_clasificado' and (
            nullif(g ->> 'destino_gml_id', '') is null
            or (g ->> 'destino_gml_id')::uuid = (g ->> 'gml_id')::uuid
            or not exists (
              select 1 from jsonb_array_elements(l -> 'gml') h
               where (h ->> 'gml_id')::uuid = (g ->> 'destino_gml_id')::uuid
                 and coalesce(h ->> 'rol', 'propio') = 'propio'
            )))
   limit 1;
  if v_bad_lamina is not null or v_bad_gml is not null then
    return jsonb_build_object('codigo', 'destino_invalido', 'lamina_id', v_bad_lamina, 'gml_id', v_bad_gml);
  end if;

  select l ->> 'id', g ->> 'gml_id'
    into v_bad_lamina, v_bad_gml
    from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
    cross join lateral jsonb_array_elements(case when jsonb_typeof(l -> 'gml') = 'array' then l -> 'gml' else '[]'::jsonb end) g
   group by l ->> 'id', g ->> 'gml_id'
  having count(*) > 1
   order by 1, 2
   limit 1;
  if v_bad_lamina is not null or v_bad_gml is not null then
    return jsonb_build_object('codigo', 'destino_invalido', 'detalle', 'gml_repetido', 'lamina_id', v_bad_lamina, 'gml_id', v_bad_gml);
  end if;

  for v_lam in
    select x.value from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) x
  loop
    v_lid := v_lam ->> 'id';
    if exists (select 1 from public.laminas where id = v_lid) then
      v_lam_existentes := v_lam_existentes + 1;
      continue;
    end if;
    if jsonb_typeof(v_lam -> 'gml') is distinct from 'array' or jsonb_array_length(v_lam -> 'gml') = 0 then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'lamina', 'id', v_lid, 'motivo', 'sin_gml'));
      continue;
    end if;
    if exists (
      select 1
        from jsonb_array_elements(v_lam -> 'gml') g
        join public.lamina_gml lg on lg.gml_id = (g ->> 'gml_id')::uuid and lg.activo
    ) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'lamina', 'id', v_lid, 'motivo', 'gml_en_otra_lamina'));
      continue;
    end if;
    if exists (
      select 1
        from public.laminas l
       where l.activo
         and l.genero_id = (v_lam ->> 'genero_id')::uuid
         and (
           (coalesce((v_lam ->> 'es_otras')::boolean, false) and l.es_otras)
           or (
             coalesce(l.mundo_id, '00000000-0000-0000-0000-000000000000'::uuid)
               = coalesce(nullif(v_lam ->> 'mundo_id', '')::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
             and upper(l.titulo) = upper(v_lam ->> 'titulo')
           )
         )
    ) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'lamina', 'id', v_lid, 'motivo', 'lamina_duplicada'));
      continue;
    end if;

    insert into public.laminas (id, genero_id, mundo_id, titulo, es_otras, nota, luis_grupo, orden, origen)
    values (
      v_lid,
      (v_lam ->> 'genero_id')::uuid,
      nullif(v_lam ->> 'mundo_id', '')::uuid,
      v_lam ->> 'titulo',
      coalesce((v_lam ->> 'es_otras')::boolean, false),
      nullif(v_lam ->> 'nota', ''),
      nullif(v_lam ->> 'luis_grupo', ''),
      nullif(v_lam ->> 'orden', '')::integer,
      'prototipo'
    );
    v_lam_creadas := v_lam_creadas + 1;

    insert into public.lamina_gml (lamina_id, gml_id, rol, destino_gml_id)
    select distinct on ((g ->> 'gml_id')::uuid)
      v_lid,
      (g ->> 'gml_id')::uuid,
      coalesce(g ->> 'rol', 'propio'),
      nullif(g ->> 'destino_gml_id', '')::uuid
    from jsonb_array_elements(v_lam -> 'gml') g
    order by (g ->> 'gml_id')::uuid;
    get diagnostics v_n = row_count;
    v_vinculos := v_vinculos + v_n;

    insert into public.lamina_grupos_gmle (lamina_id, grupo, es_resto, descripcion, orden)
    select
      v_lid,
      g ->> 'grupo',
      coalesce((g ->> 'es_resto')::boolean, false),
      nullif(g ->> 'descripcion', ''),
      nullif(g ->> 'orden', '')::integer
    from jsonb_array_elements(case when jsonb_typeof(v_lam -> 'grupos') = 'array' then v_lam -> 'grupos' else '[]'::jsonb end) g
    on conflict do nothing;
    get diagnostics v_n = row_count;
    v_grupos := v_grupos + v_n;
  end loop;

  for v_luis in
    select x.value from jsonb_array_elements(case when jsonb_typeof(p -> 'plan_luis') = 'array' then p -> 'plan_luis' else '[]'::jsonb end) x
  loop
    select * into v_ex
      from public.plan_luis pl
     where pl.luis_grupo = v_luis ->> 'luis_grupo'
       and pl.anio = v_anio
       and pl.activo;
    if found
       and v_ex.real_anterior is not distinct from nullif(v_luis ->> 'real_anterior', '')::integer
       and v_ex.real_ytd is not distinct from nullif(v_luis ->> 'real_ytd', '')::integer
       and v_ex.ytd_hasta is not distinct from nullif(v_luis ->> 'ytd_hasta', '')::date
       and v_ex.cierre is not distinct from nullif(v_luis ->> 'cierre', '')::integer
       and v_ex.siguiente is not distinct from nullif(v_luis ->> 'siguiente', '')::integer
       and v_ex.incluye_aperturas = coalesce(nullif(v_luis ->> 'incluye_aperturas', ''), 'desconocido') then
      v_luis_iguales := v_luis_iguales + 1;
      continue;
    end if;
    if found then
      update public.plan_luis set activo = false where id = v_ex.id;
      v_luis_reemplazados := v_luis_reemplazados + 1;
    else
      v_luis_nuevos := v_luis_nuevos + 1;
    end if;
    insert into public.plan_luis (
      luis_grupo, anio, real_anterior, real_ytd, ytd_hasta, cierre, siguiente, incluye_aperturas, archivo, fecha_archivo, origen,
      perfil_id, usuario_nombre
    )
    values (
      v_luis ->> 'luis_grupo',
      v_anio,
      nullif(v_luis ->> 'real_anterior', '')::integer,
      nullif(v_luis ->> 'real_ytd', '')::integer,
      nullif(v_luis ->> 'ytd_hasta', '')::date,
      nullif(v_luis ->> 'cierre', '')::integer,
      nullif(v_luis ->> 'siguiente', '')::integer,
      coalesce(nullif(v_luis ->> 'incluye_aperturas', ''), 'desconocido'),
      v_luis ->> 'archivo',
      nullif(v_luis ->> 'fecha_archivo', '')::date,
      'prototipo',
      v_perfil_imp,
      v_nombre_imp
    );
  end loop;

  select c.id into v_corrida_id
    from public.mesa_corridas c
   where c.origen = 'prototipo'
     and c.anio = v_anio
     and c.huella = v_corr ->> 'huella';
  if not found then
    insert into public.mesa_corridas (
      anio, k_prima, parametros, version_motor, origen, archivo_prototipo, bloques, huella_cargas, huella_maestros, huella, resumen,
      perfil_id, usuario_nombre, created_at, updated_at
    )
    values (
      v_anio,
      (v_corr ->> 'k_prima')::date,
      case when jsonb_typeof(v_corr -> 'parametros') = 'object' then v_corr -> 'parametros' else '{}'::jsonb end,
      0,
      'prototipo',
      v_corr -> 'archivo_prototipo',
      case when jsonb_typeof(v_corr -> 'bloques') = 'object' then v_corr -> 'bloques' else '{}'::jsonb end,
      'prototipo',
      'prototipo',
      v_corr ->> 'huella',
      case when jsonb_typeof(v_corr -> 'resumen') = 'object' then v_corr -> 'resumen' else '{}'::jsonb end,
      v_perfil_imp,
      v_nombre_imp,
      clock_timestamp(),
      clock_timestamp()
    )
    returning id into v_corrida_id;
    v_corrida_creada := true;
  end if;

  select
    count(*) filter (where l.id is null),
    count(*) filter (where l.id is not null and (t.id is null or t.tipo <> 'Tienda'))
    into v_sin_lamina, v_sin_tienda
    from jsonb_to_recordset(case when jsonb_typeof(v_corr -> 'valores') = 'array' then v_corr -> 'valores' else '[]'::jsonb end)
         as x(lamina_id text, tienda_id uuid)
    left join public.laminas l on l.id = x.lamina_id
    left join public.tiendas t on t.id = x.tienda_id;
  if v_sin_lamina > 0 then
    v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'valores', 'motivo', 'lamina_inexistente', 'n', v_sin_lamina));
  end if;
  if v_sin_tienda > 0 then
    v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'valores', 'motivo', 'tienda_no_valida', 'n', v_sin_tienda));
  end if;

  insert into public.mesa_valores_prototipo (
    corrida_id, lamina_id, tienda_id, historia, real_corte, mismo_periodo_ant, cierre, siguiente, venta_soles, margen
  )
  select
    v_corrida_id, x.lamina_id, x.tienda_id, x.historia, x.real_corte, x.mismo_periodo_ant, x.cierre, x.siguiente, x.venta_soles,
    x.margen
  from jsonb_to_recordset(case when jsonb_typeof(v_corr -> 'valores') = 'array' then v_corr -> 'valores' else '[]'::jsonb end)
       as x(lamina_id text, tienda_id uuid, historia integer[], real_corte integer, mismo_periodo_ant integer, cierre integer,
            siguiente integer, venta_soles numeric, margen numeric)
  join public.laminas l on l.id = x.lamina_id
  join public.tiendas t on t.id = x.tienda_id and t.tipo = 'Tienda'
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_valores := v_n;

  for v_dec in
    select x.value from jsonb_array_elements(case when jsonb_typeof(p -> 'decisiones') = 'array' then p -> 'decisiones' else '[]'::jsonb end) x
  loop
    v_lid := v_dec ->> 'lamina_id';
    if not exists (select 1 from public.laminas where id = v_lid) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'lamina_inexistente'));
      continue;
    end if;
    if not exists (
      select 1
        from jsonb_array_elements(case when jsonb_typeof(p -> 'laminas') = 'array' then p -> 'laminas' else '[]'::jsonb end) l
       where l ->> 'id' = v_lid
    ) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'lamina_fuera_del_archivo'));
      continue;
    end if;

    perform pg_advisory_xact_lock(hashtext('mesa_decision:' || v_lid), v_anio);

    if exists (
      select 1 from public.decisiones_lamina d
       where d.lamina_id = v_lid and d.anio = v_anio and d.huella_origen = v_dec ->> 'huella_origen'
    ) then
      v_dec_ya := v_dec_ya + 1;
      continue;
    end if;
    if not exists (select 1 from public.laminas where id = v_lid and activo) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'lamina_inactiva'));
      continue;
    end if;
    if exists (
      select 1 from public.decisiones_lamina d
       where d.lamina_id = v_lid and d.anio = v_anio and d.origen <> 'prototipo'
    ) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'con_versiones_posteriores'));
      continue;
    end if;

    select
      coalesce(jsonb_object_agg(g.id::text, e.value) filter (where g.id is not null), '{}'::jsonb),
      coalesce(bool_or(g.id is null), false)
      into v_eqmix, v_falta
      from jsonb_each(case when jsonb_typeof(v_dec -> 'eqmix') = 'object' then v_dec -> 'eqmix' else '{}'::jsonb end) e
      left join public.lamina_grupos_gmle g on g.lamina_id = v_lid and g.activo and upper(g.grupo) = upper(e.key);
    if v_falta then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'grupo_desconocido'));
      continue;
    end if;

    v_foto := case when jsonb_typeof(v_dec -> 'foto') = 'object' then v_dec -> 'foto' end;
    if v_foto is not null and jsonb_typeof(v_foto -> 'eqmix_efectivo') = 'object' then
      select
        coalesce(jsonb_object_agg(g.id::text, e.value) filter (where g.id is not null), '{}'::jsonb),
        coalesce(bool_or(g.id is null), false)
        into v_eqef, v_falta
        from jsonb_each(v_foto -> 'eqmix_efectivo') e
        left join public.lamina_grupos_gmle g on g.lamina_id = v_lid and g.activo and upper(g.grupo) = upper(e.key);
      if v_falta then
        v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'grupo_desconocido'));
        continue;
      end if;
      v_foto := jsonb_set(v_foto, '{eqmix_efectivo}', v_eqef);
    end if;

    if coalesce(v_dec ->> 'tipo', '') not in ('ajustes', 'aprobacion', 'retiro')
       or coalesce(v_dec ->> 'huella_origen', '') !~ '^[0-9a-f]{64}$'
       or jsonb_typeof(v_dec -> 'gml_ids') is distinct from 'array'
       or (case when jsonb_typeof(v_dec -> 'gml_ids') = 'array' then jsonb_array_length(v_dec -> 'gml_ids') else 0 end) not between 1 and 200
       or (v_dec ->> 'tipo' = 'retiro' and length(btrim(coalesce(v_dec ->> 'nota', ''))) < 10)
       or (v_dec ->> 'tipo' = 'aprobacion' and (jsonb_typeof(v_dec -> 'd_cierre') is distinct from 'object'
                                                or jsonb_typeof(v_dec -> 'd_siguiente') is distinct from 'object' or v_foto is null))
       or (v_dec ->> 'tipo' = 'aprobacion' and pg_column_size(v_foto) > 262144)
       or (jsonb_typeof(v_dec -> 'tiendas') = 'object' and pg_column_size(v_dec -> 'tiendas') > 262144)
       or (jsonb_typeof(v_dec -> 'mix') = 'object' and pg_column_size(v_dec -> 'mix') > 65536)
       or pg_column_size(v_eqmix) > 65536
       or (v_dec ->> 'tipo' = 'aprobacion' and (pg_column_size(v_dec -> 'd_cierre') > 65536 or pg_column_size(v_dec -> 'd_siguiente') > 65536))
       or length(coalesce(v_dec ->> 'nota', '')) > 1000 then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'decision_invalida',
                                                                       'detalle', 'campos'));
      continue;
    end if;
    if v_dec ->> 'tipo' = 'aprobacion' and exists (
      select 1
        from (values (v_dec #> '{d_cierre,valor}'), (v_dec #> '{d_siguiente,valor}'), (v_dec #> '{d_siguiente,tiendas}'),
                     (v_dec #> '{d_siguiente,aperturas}')) as x(n)
       where case when jsonb_typeof(x.n) = 'number'
                  then (x.n #>> '{}')::numeric not between 0 and 100000000
                       or (x.n #>> '{}')::numeric <> trunc((x.n #>> '{}')::numeric)
                  else true end
    ) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'decision_invalida',
                                                                       'detalle', 'valores'));
      continue;
    end if;
    if v_dec ->> 'tipo' = 'aprobacion'
       and (v_dec #>> '{d_siguiente,valor}')::numeric
             <> (v_dec #>> '{d_siguiente,tiendas}')::numeric + (v_dec #>> '{d_siguiente,aperturas}')::numeric then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'decision_invalida',
                                                                       'detalle', 'd_siguiente_valor'));
      continue;
    end if;
    if (select count(*) from jsonb_array_elements_text(v_dec -> 'gml_ids')) <> (select count(distinct x) from jsonb_array_elements_text(v_dec -> 'gml_ids') x)
       or array(select (x)::uuid from jsonb_array_elements_text(v_dec -> 'gml_ids') x order by 1)
          is distinct from array(select lg.gml_id from public.lamina_gml lg where lg.lamina_id = v_lid and lg.activo order by lg.gml_id) then
      v_omitidos := v_omitidos || jsonb_build_array(jsonb_build_object('tipo', 'decision', 'id', v_lid, 'motivo', 'decision_invalida',
                                                                       'detalle', 'gml_fuera_de_lamina'));
      continue;
    end if;

    select pf.id, coalesce(nullif(pf.nombre, ''), pf.email), pf.rol
      into v_pf_id, v_pf_nombre, v_pf_rol
      from public.perfiles pf
     where pf.id = (v_dec ->> 'perfil_id')::uuid;

    select coalesce(max(d.version), 0) + 1 into v_version
      from public.decisiones_lamina d
     where d.lamina_id = v_lid and d.anio = v_anio;

    insert into public.decisiones_lamina (
      lamina_id, anio, version, tipo, origen, corrida_id, proyeccion_id, gml_ids, tiendas, mix, eqmix, d_cierre, d_siguiente, foto,
      nota, perfil_id, usuario_nombre, rol, fecha_origen, huella_origen
    )
    values (
      v_lid,
      v_anio,
      v_version,
      v_dec ->> 'tipo',
      'prototipo',
      v_corrida_id,
      null,
      array(select jsonb_array_elements_text(v_dec -> 'gml_ids'))::uuid[],
      case when jsonb_typeof(v_dec -> 'tiendas') = 'object' then v_dec -> 'tiendas' else '{}'::jsonb end,
      case when jsonb_typeof(v_dec -> 'mix') = 'object' then v_dec -> 'mix' else '{}'::jsonb end,
      v_eqmix,
      case when v_dec ->> 'tipo' = 'aprobacion' then v_dec -> 'd_cierre' end,
      case when v_dec ->> 'tipo' = 'aprobacion' then v_dec -> 'd_siguiente' end,
      case when v_dec ->> 'tipo' = 'aprobacion' then v_foto end,
      nullif(v_dec ->> 'nota', ''),
      v_pf_id,
      left(v_pf_nombre, 200),
      v_pf_rol,
      nullif(v_dec ->> 'fecha_origen', '')::timestamptz,
      v_dec ->> 'huella_origen'
    );
    v_dec_nuevas := v_dec_nuevas + 1;
  end loop;

  return jsonb_build_object(
    'repetida', (v_lam_creadas + v_vinculos + v_grupos + v_luis_nuevos + v_luis_reemplazados + v_valores + v_dec_nuevas) = 0
                and not v_corrida_creada,
    'corrida_id', v_corrida_id,
    'conteos', jsonb_build_object(
      'laminas_creadas', v_lam_creadas,
      'laminas_existentes', v_lam_existentes,
      'vinculos', v_vinculos,
      'grupos', v_grupos,
      'plan_luis_nuevos', v_luis_nuevos,
      'plan_luis_iguales', v_luis_iguales,
      'plan_luis_reemplazados', v_luis_reemplazados,
      'corrida_creada', v_corrida_creada,
      'valores', v_valores,
      'decisiones', v_dec_nuevas,
      'decisiones_ya_importadas', v_dec_ya
    ),
    'omitidos', v_omitidos
  );
end;
$$;

revoke execute on function public.importar_mesa_prototipo(jsonb) from public, anon, authenticated;
grant execute on function public.importar_mesa_prototipo(jsonb) to service_role;

comment on function public.importar_mesa_prototipo(jsonb) is
  'M7 07j 0.22.0 (2.3, 5.11): importador del prototipo en una transaccion, con lo ya resuelto por el servidor. Topes sin escribir (demasiado_grande con detalle y maximo: cuerpo 16 MB, 400 laminas, 400 decisiones, 400 plan_luis, 20000 valores, 200 gml y 60 grupos por lamina, 2000 gml y 2000 grupos en total). Candado por (mesa_importar, anio). Valida sin escribir: perfiles activos admin o planner (usuarios_sin_perfil), destinos de mal clasificados y GML repetidos en una lamina (destino_invalido). Crea laminas nuevas (existentes: nada; omite sin_gml, gml_en_otra_lamina y lamina_duplicada: titulo u Otras ya tomados por otra lamina activa del genero) con vinculos y grupos por definir; plan_luis por (grupo, anio) (otras cifras: la anterior inactiva); corrida prototipo por (anio, huella) y sus valores (on conflict do nothing, solo laminas existentes y tiendas tipo Tienda); decisiones por huella_origen (omite lamina_inexistente, lamina_fuera_del_archivo, lamina_inactiva, con_versiones_posteriores, grupo_desconocido, decision_invalida con detalle: campos, valores, d_siguiente_valor, gml_fuera_de_lamina) con eqmix traducido de nombre de grupo a id y autor leido de perfiles. Devuelve repetida, corrida_id, conteos y omitidos. Idempotente. Solo service_role.';

-- ===========================================================================================================================================
-- 17. RLS (sin políticas: solo el backend con service_role) y privilegios de las tablas nuevas
-- ===========================================================================================================================================
alter table public.laminas enable row level security;
alter table public.lamina_gml enable row level security;
alter table public.lamina_grupos_gmle enable row level security;
alter table public.lamina_grupo_equivalencias enable row level security;
alter table public.plan_luis enable row level security;
alter table public.mesa_corridas enable row level security;
alter table public.mesa_valores_tienda enable row level security;
alter table public.mesa_valores_prototipo enable row level security;
alter table public.decisiones_lamina enable row level security;

-- `revoke all` primero porque los privilegios por defecto dan `all` a `service_role` (y a anon y authenticated en una base nueva).
-- Editables (ficha §2): `service_role` lee, inserta y actualiza; sin delete ni truncate (retirar es desactivar; las FK `restrict` y las
-- decisiones citan estas filas). `mesa_corridas` es editable solo en `activo`: lo garantiza su trigger, también para el dueño, y además
-- `service_role` tiene `update` SOLO sobre la columna `activo` (auditoría 0044, M-5: con `update` de tabla podía poner `perfil_id` en
-- NULL, que el trigger deja pasar para la FK). La FK `on delete set null` no lo necesita: la acción referencial la ejecuta el sistema
-- con los permisos del dueño de la tabla (el humo borra un perfil y comprueba el NULL). `revoke all` quita también los privilegios
-- por columna, así que el par revoke/grant se puede correr dos veces.
revoke all on public.laminas from public, anon, authenticated, service_role;
revoke all on public.lamina_gml from public, anon, authenticated, service_role;
revoke all on public.lamina_grupos_gmle from public, anon, authenticated, service_role;
revoke all on public.lamina_grupo_equivalencias from public, anon, authenticated, service_role;
revoke all on public.plan_luis from public, anon, authenticated, service_role;
revoke all on public.mesa_corridas from public, anon, authenticated, service_role;
grant select, insert, update on public.laminas to service_role;
grant select, insert, update on public.lamina_gml to service_role;
grant select, insert, update on public.lamina_grupos_gmle to service_role;
grant select, insert, update on public.lamina_grupo_equivalencias to service_role;
grant select, insert, update on public.plan_luis to service_role;
grant select, insert on public.mesa_corridas to service_role;
grant update (activo) on public.mesa_corridas to service_role;

-- Solo inserción (regla de la 0035, H-6 de la 0040): `service_role` solo lee e inserta. El trigger de inmutabilidad queda como segunda
-- barrera (la que vale para el dueño). La FK `set null` de `decisiones_lamina.perfil_id` corre con los privilegios del dueño de la tabla:
-- no exige update a `service_role`.
revoke all on public.mesa_valores_tienda from public, anon, authenticated, service_role;
revoke all on public.mesa_valores_prototipo from public, anon, authenticated, service_role;
revoke all on public.decisiones_lamina from public, anon, authenticated, service_role;
grant select, insert on public.mesa_valores_tienda to service_role;
grant select, insert on public.mesa_valores_prototipo to service_role;
grant select, insert on public.decisiones_lamina to service_role;

-- ===========================================================================================================================================
-- MEDICIÓN 0044 (ficha §12, «Medición después de aplicar la 0044») · medida en vector-two el 2026-12-02, tras aplicar
-- ===========================================================================================================================================
-- Objetivos: `mesa_venta_motor` (todas las cubetas) <= 3 s y <= 800 KB; `mesa_vector2` (todos los GML, con y sin puente) <= 300 ms y
-- <= 150 KB; `mesa_leer_corrida` (una corrida entera) <= 400 ms y <= 700 KB; `mesa_estado_laminas` (todas las láminas del año) <= 200 ms.
-- Se anota aquí, como en la 0041, con `explain (analyze, buffers)` y `octet_length(f(...)::text)`.
--
-- Aplicación: 2026-12-02, con apply_migration en una sola transacción. Verificado después: el md5 de pg_get_functiondef de las 11
-- funciones coincide con el local; RLS activo sin políticas y privilegios solo de service_role en las nueve tablas; advisors sin novedades.
--
-- Resultados (Y = 2026, k' = 2026-11, 12 cubetas, 47 cargas publicadas):
-- * mesa_venta_motor: 16,2 s en frío y 8,0 s en caliente con esta migración sola: NO cumple y pasa el statement_timeout de 8 s de
--   PostgREST. Causa: plan genérico con bucles anidados por índice sobre venta_stock_mensual (la función lleva SET y no se inlinea).
--   Corregido con la 0045_mesa_venta_motor_plan (work_mem 64MB y enable_nestloop off en la función, sin tocar el cuerpo): 2,73 s y
--   318 KB. Cumple (3 s / 800 KB).
-- * mesa_vector2 (todos los GML, con puente): 82 ms y 195 KB. Cumple el tiempo (300 ms); el tamaño queda un 30 % sobre el objetivo de
--   150 KB. Diferencia menor, aceptada: se lee una vez por pantalla y no se acerca a ningún límite.
-- * mesa_estado_laminas: trivial (todavía no hay decisiones registradas); se vuelve a medir cuando las haya.
-- * mesa_leer_corrida: no se midió en esta tanda.

-- ===========================================================================================================================================
-- 18. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0044_mesa_decision', 'M7 07j 0.22.0: laminas, lamina_gml, lamina_grupos_gmle, lamina_grupo_equivalencias, plan_luis, mesa_corridas; mesa_valores_tienda, mesa_valores_prototipo y decisiones_lamina (solo insercion); mesa_venta_motor, mesa_vector2, guardar_corrida_mesa, mesa_leer_corrida, mesa_estado_laminas, registrar_decision_lamina e importar_mesa_prototipo; sin escritura en la proyeccion')
on conflict (nombre) do nothing;
