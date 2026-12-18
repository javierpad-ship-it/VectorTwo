-- 0064 · Autoría de las marcas (M8 · 08n, importador de compras que corrige en pantalla; marcador `08N1`; versión prevista
-- `0.39.0 · Importador`; decisión 545).
--
-- Ficha: docs/modulos/08n-importador-corrige-en-pantalla.md §2.2 (columnas), §8 (inventario de `datos`) y §10 (545).
-- Depende de 0000 (`perfiles`), 0002 (`marcas`) y 0035 (`migraciones_aplicadas`).
--
-- POR QUÉ: Javier abre el alta de marcas a los cuatro roles (desde el importador de compras, `POST /api/marcas/alta-rapida`). Hoy no se
-- sabe quién creó una marca ni desde dónde, así que el planner no podría revisar las que creen los compradores (chip «Creadas al
-- importar» en Maestros › Marcas, ficha §4.6).
--
-- Qué hace (en este orden):
--   1. Tres columnas NULLABLE en `marcas`, cada una con su restricción con nombre propio, en línea:
--        `origen`         text  check in ('maestros', 'carga_venta', 'importador_compras')   desde qué camino de alta se creó;
--        `perfil_id`      uuid  -> perfiles(id) on delete set null                            quién la creó (índice `marcas_perfil_id_idx`);
--        `usuario_nombre` text  check (null o largo 1..120)                                   su nombre AL CREARLA (sobrevive al borrado).
--      Nulas en todas las marcas que ya existen: NO se rellenan hacia atrás porque no se sabe quién ni desde dónde las creó. La autoría
--      solo se escribe al crear (`POST /api/marcas`, `POST /api/marcas/importar`, `POST /api/ventas/marcas-nuevas` y la ruta nueva de alta
--      rápida); `PATCH /api/marcas/[id]` no las toca. La coherencia entre las tres (p. ej. `origen` sin `perfil_id`) NO se exige con un
--      `check` cruzado: `perfil_id` pasa a nulo al borrar el usuario y las filas viejas quedan con las tres nulas.
--   2. Poscondición (solo lee; falla en voz alta) y registro en `migraciones_aplicadas`.
--
-- NOMBRES. `perfil_id` y `usuario_nombre` siguen la convención de autoría del repo (`cargas_venta_stock`, `compra_viajes`,
-- `necesidades_parametros`). Los nombres de las restricciones siguen los de la 0002 (`marcas_nombre_len_check`) y los de Postgres para la
-- FK (`marcas_perfil_id_fkey`), así un error 23503/23514 se reconoce por nombre en `src/lib/api/errores-db.ts`.
--
-- BORRADO DE USUARIOS. `on delete set null`, como todas las FK de autoría a `perfiles`: borrar una cuenta (Auth borra `perfiles` en cascada)
-- no se frena por las marcas que creó; la marca queda con `perfil_id` nulo y `usuario_nombre` legible. `marcas` no tiene trigger de
-- inmutabilidad, así que el `set null` no necesita excepción. El índice evita el barrido secuencial de `marcas` al borrar un perfil.
-- (No hay una lista global de FK a `perfiles` en `scripts/` ni en las pruebas de la 0059: cada humo comprueba las de su tabla; el de esta
-- migración comprueba que borrar el perfil deja la marca con `perfil_id` nulo.)
--
-- DESVÍO DE LA FICHA (§2.2 pedía el `check` y la FK dentro de un `do $$ … if not exists (select 1 from pg_constraint …) $$`): van EN LÍNEA
-- dentro de `add column if not exists … constraint …`, como la 0050 y la 0063. Es igual de idempotente (si la columna ya existe, Postgres
-- omite el subcomando ENTERO, restricción incluida) y respeta la regla de la casa de no usar bloques `do $$` salvo necesidad real (el SQL
-- Editor de Supabase los parsea mal y Javier aplica a veces a mano). El caso que el `do $$` cubriría y este no (columna creada a mano SIN
-- su restricción) lo detecta la poscondición, que aborta en vez de dejarlo pasar en silencio.
--
-- INOCUA para el código desplegado (`0.38.1`): columnas nulas sin default que nadie lee todavía; los `insert` actuales no las nombran y
-- quedan en nulo. Agregar una columna nula sin default es un cambio de catálogo: no reescribe filas, no dispara `set_updated_at` ni mueve
-- `marcas.updated_at`. Se aplica en Vector2 ANTES del código de la 08n.
--
-- PRIVILEGIOS: columnas de una tabla que ya existe, sin objetos nuevos; heredan los privilegios de `marcas` (0013). RLS sin cambios.
--
-- Idempotente: se corre dos veces sin error (`add column if not exists`, `create index if not exists`, `comment` repetible, registro con
-- `on conflict do nothing`). Sin bloques `do $$`, sin SQL dinámico, sin sentencias destructivas ni de borrado de objetos y sin modificar
-- filas.

-- ===========================================================================================================================================
-- 1. Columnas nuevas
-- ===========================================================================================================================================
alter table public.marcas
  add column if not exists origen text
    constraint marcas_origen_check
      check (origen in ('maestros', 'carga_venta', 'importador_compras'));
alter table public.marcas
  add column if not exists perfil_id uuid
    constraint marcas_perfil_id_fkey
      references public.perfiles(id) on delete set null;
alter table public.marcas
  add column if not exists usuario_nombre text
    constraint marcas_usuario_nombre_len_check
      check (usuario_nombre is null or length(usuario_nombre) between 1 and 120);

-- Toda FK con índice (convención del repo): sirve al `on delete set null` y al chip/filtro por autor de Maestros › Marcas.
create index if not exists marcas_perfil_id_idx on public.marcas (perfil_id);

comment on column public.marcas.origen is
  'M8 08n (0064): camino por el que se creo la marca: maestros (POST /api/marcas y su importador), carga_venta (marcas nuevas de una carga de venta) o importador_compras (alta rapida desde el importador de compras). Nulo = creada antes de la 0064 (sin dato; no se rellena hacia atras). Solo se escribe al crear.';
comment on column public.marcas.perfil_id is
  'M8 08n (0064): perfil que creo la marca. On delete set null: borrar el usuario no borra ni frena la marca (queda usuario_nombre). Nulo en las anteriores a la 0064. Solo se escribe al crear; editar la marca no cambia la autoria.';
comment on column public.marcas.usuario_nombre is
  'M8 08n (0064): nombre de quien creo la marca, copiado al crearla (1 a 120 caracteres) para que sobreviva al borrado del usuario. Nulo en las anteriores a la 0064. Solo se escribe al crear.';

-- ===========================================================================================================================================
-- 2. Poscondición (solo lee; falla en voz alta). Sin `do $$`, como la 0062 y la 0063.
-- ===========================================================================================================================================
-- (a) Las tres columnas nullable, con su tipo y sin default, y cada una con su restricción con nombre. Si falta algo (p. ej. la columna
-- existía de antes sin su restricción y `add column if not exists` la omitió), el `select` devuelve una fila y el cast del mensaje a
-- `integer` aborta con «invalid input syntax for type integer: "0064 poscondicion: …"».
select ('0064 poscondicion: la columna ' || e.col || ' de marcas no es nullable, no tiene el tipo, tiene default o le falta ' || e.restr)::integer
  from (values ('origen', 'text', 'marcas_origen_check', 'c'),
               ('perfil_id', 'uuid', 'marcas_perfil_id_fkey', 'f'),
               ('usuario_nombre', 'text', 'marcas_usuario_nombre_len_check', 'c')) as e(col, tipo, restr, tipo_restr)
 where not exists (
         select 1
           from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = 'marcas' and c.column_name = e.col
            and c.udt_name = e.tipo and c.is_nullable = 'YES' and c.column_default is null)
    or not exists (
         select 1 from pg_catalog.pg_constraint k
          where k.conrelid = 'public.marcas'::regclass and k.conname = e.restr and k.contype = e.tipo_restr);

-- (b) La FK apunta a `perfiles` con `on delete set null` (confdeltype 'n') y el índice existe sobre `perfil_id`. Va con un `values` de DOS
-- filas a propósito: con un literal suelto, o con un `values` de una sola fila (que el planificador aplana), el mensaje es una constante,
-- se pliega al planificar y el cast aborta aunque el `where` sea falso.
select ('0064 poscondicion: ' || e.que)::integer
  from (values ('fk', 'marcas_perfil_id_fkey debe referenciar perfiles(id) con on delete set null'),
               ('idx', 'marcas_perfil_id_idx debe existir e indexar perfil_id')) as e(k, que)
 where (e.k = 'fk' and not exists (
          select 1 from pg_catalog.pg_constraint k
           where k.conname = 'marcas_perfil_id_fkey' and k.conrelid = 'public.marcas'::regclass and k.contype = 'f'
             and k.confrelid = 'public.perfiles'::regclass and k.confdeltype = 'n'))
    or (e.k = 'idx' and not exists (
          select 1 from pg_catalog.pg_indexes i
           where i.schemaname = 'public' and i.tablename = 'marcas' and i.indexname = 'marcas_perfil_id_idx'
             and i.indexdef like '%(perfil_id)'));

-- ===========================================================================================================================================
-- 3. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0064_autoria_marcas', 'M8 08n (08N1): marcas suma origen (maestros, carga_venta, importador_compras), perfil_id (FK a perfiles, on delete set null, indice marcas_perfil_id_idx) y usuario_nombre (1..120), las tres nulas y sin relleno hacia atras')
on conflict (nombre) do nothing;
