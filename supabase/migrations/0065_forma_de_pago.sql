-- 0065 · Forma de pago de las compras (M8 · 08p, entrega E1; marcador `08P1`; versión prevista `0.40.0 · Pagos`; decisiones 570 a 576
-- y 581).
--
-- Ficha: docs/modulos/08p-forma-de-pago.md §2.2 (tabla), §2.3 (columnas de `compras`), §2.4 (funciones), §2.5 (compras sin forma de
-- pago), §5.1 (permisos que la base repite) y §9.1 T1 (inventario de `datos`).
-- Depende de 0000 (`perfiles`, `tg_set_updated_at`), 0025 (`compras`, `compra_eventos`), 0035 (`migraciones_aplicadas`), 0053 (rol
-- `gerente_compras`) y 0054 (`compras.etapa`, `crear_compra`).
--
-- POR QUÉ: Javier pide que cada compra diga, desde el borrador, cómo y cuándo se le paga al proveedor (una o varias partes, cada una con
-- su tipo, su fecha probable y su monto, escritos a mano) para armar la hoja «Pagos comprometidos». La modalidad (adelanto, contado,
-- crédito, adelanto + contado, adelanto + crédito) NO se guarda: se deriva del conjunto de tipos, así no puede contradecir a las partes.
--
-- Qué hace (en este orden):
--   1. Dos columnas en `compras`, con su restricción en línea:
--        `pagos_revision` integer not null default 0, check >= 0   concurrencia propia de la forma de pago (decisión 574);
--        `pagos_con_igv`  boolean not null default false           la casilla «Pagos con IGV» (decisión 572).
--      Agregar una columna `not null` con default CONSTANTE es un cambio de catálogo desde PG 11: no reescribe filas, no dispara
--      `set_updated_at` ni mueve `compras.updated_at`. Las 76 compras de hoy quedan con 0 y falso, sin partes: «Sin forma de pago».
--   2. Tabla nueva `compra_pagos` (una fila por parte), con sus dos índices, el trigger `set_updated_at`, RLS sin políticas y privilegios
--      solo para `service_role`.
--   3. Seis funciones (todas plpgsql o sql, `security invoker`, `search_path = ''`, ejecutables solo por `service_role`):
--        compra_pagos_foto, compra_escribir_pagos, guardar_pagos_compra, marcar_pago_compra, desmarcar_pago_compra y
--        crear_compra_con_pagos.
--   4. Poscondición (solo lee; falla en voz alta, sin `do $$`) y registro en `migraciones_aplicadas`.
--
-- POR QUÉ `pagos_revision` Y NO `compras.revision`: editar o marcar pagos no cambia unidades, meses ni costos. Si subiera `revision`,
-- desactualizaría la validación de embarques (su huella lleva la `revision` de las compras firmes, 08f/08o) y haría chocar con
-- `compra_cambio` a quien edita líneas en paralelo. Sí se actualizan `updated_at` (trigger) y `updated_by_*`, como en toda escritura de
-- la compra; eso solo obliga a recalcular la caché del Flujo (su huella lee `updated_at` y los eventos), sin cambiar ninguna cifra.
--
-- POR QUÉ `compra_pagos` NO LLEVA `activo` (excepción a PLAN §3, decisión 570): quitar una parte BORRA la fila; el historial completo
-- queda en `compra_eventos` (foto de antes y de después). Aquí no hay nada que «desactivar»: una parte existe o no, y una columna sin uso
-- invita a que una consulta la filtre y otra no. Una parte PAGADA nunca se borra ni se cambia (`compra_escribir_pagos` lo impide).
--
-- CATÁLOGOS = ZOD (criterio I9): `compra_pagos.tipo` (adelanto, contado, credito) y las acciones nuevas de `compra_eventos`
-- (`definir_pagos`, `editar_pagos`, `marcar_pago`, `desmarcar_pago`) NO llevan `check`: ampliarlos no pide migración.
--
-- CANDADOS. Las funciones nuevas toman la compra con `for no key update` (ficha §2.4), no con el `for update` de las funciones viejas de
-- compras (0025, 0036). Es la misma exclusión entre escritores (`no key update` choca con `update` y con `no key update`, así que
-- serializan con `editar_compra`, `confirmar_compra`, `cancelar_compra`…) pero deja pasar el `key share` que toma una FK al insertar
-- una fila hija (`compra_pagos`, `compra_eventos`): ninguna de estas funciones cambia el `id` de la compra ni la borra. Ninguna espera
-- otra fila con la compra tomada (no tocan embarques ni viajes), así que no cierran ciclos con el orden embarques -> compras (08b §2.9).
--
-- ERRORES. Las funciones de entrada (`guardar_pagos_compra`, `marcar_pago_compra`, `desmarcar_pago_compra`, `crear_compra_con_pagos`)
-- devuelven `{ ok: false, motivo }` para las reglas de negocio, como las demás funciones de compras. `compra_escribir_pagos` (interna)
-- LANZA, para que la transacción entera se deshaga (en `crear_compra_con_pagos`, también la compra recién creada):
--   CP001 `pago_pagado`          se cambió el tipo, la fecha o el monto de una parte pagada, o falta en la lista (detail = id de la parte);
--   CP002 `pagado_no_admitido`   una parte de entrada trae `pagado_el` y la llamada no lo admite (detail = posición en la lista, desde 0);
--   CP003 `pagos_invalidos`      la forma no es válida: no es un arreglo de 1 a 24, tipo vacío, fecha inválida, monto no numérico, <= 0,
--                                > 100 000 000 000 o con más de dos decimales, nota de más de 120, id repetido o de otra compra
--                                (detail = la razón, legible).
-- El backend los traduce: CP001 -> 409 `pago_pagado` (con `pago_id`), CP002 -> 400/409 `pagado_no_admitido`, CP003 -> 400
-- `datos_invalidos` (zod ya debió atraparlo antes).
--
-- LO QUE LA BASE NO GARANTIZA Y SÍ TS (ficha §2.4): la modalidad admitida, el cuadre contra el valor para pagar y la regla de proponer y
-- emitir la OC (`sin_forma_de_pago`). La base garantiza la forma, los permisos de escritura y la auditoría.
--
-- INOCUA para el código desplegado (`0.39.2`): columnas con default que nadie lee, tabla y funciones nuevas; `crear_compra` e
-- `importar_compra` NO se tocan (los envoltorios las llaman por nombre). El código viejo sigue creando compras sin partes, que quedan
-- «Sin forma de pago». Se aplica en Vector2 ANTES del código de la 08p.
--
-- Idempotente: se corre dos veces sin error (`add column if not exists`, `create table if not exists`, `create index if not exists`,
-- `create or replace trigger`/`function`, `revoke`/`grant`/`comment` repetibles, registro con `on conflict do nothing`). Sin bloques
-- `do $$`, sin SQL dinámico, sin sentencias destructivas ni de borrado de objetos y sin modificar filas existentes.

-- ===========================================================================================================================================
-- 1. Columnas nuevas de `compras`
-- ===========================================================================================================================================
-- Restricción en línea dentro de `add column if not exists` (como la 0050, 0063 y 0064): si la columna ya existe, Postgres omite el
-- subcomando ENTERO, restricción incluida. El caso de una columna creada a mano sin su restricción lo detecta la poscondición (§4).
alter table public.compras
  add column if not exists pagos_revision integer not null default 0
    constraint compras_pagos_revision_check check (pagos_revision >= 0);
alter table public.compras
  add column if not exists pagos_con_igv boolean not null default false;

comment on column public.compras.pagos_revision is
  'M8 08p (0065): revision propia de la forma de pago (compra_pagos y pagos_con_igv). La suben guardar_pagos_compra, marcar_pago_compra, desmarcar_pago_compra y crear_compra_con_pagos (queda en 1). No sube compras.revision: editar o marcar pagos no desactualiza la validacion de embarques ni choca con quien edita lineas (decision 574).';
comment on column public.compras.pagos_con_igv is
  'M8 08p (0065): casilla «Pagos con IGV». Verdadera = los montos de compra_pagos incluyen el IGV (compras locales); el valor para pagar se compara contra el costo vigente por (1 + igv_pct/100). La escriben solo crear_compra_con_pagos y guardar_pagos_compra, junto con las partes. El default false solo vale para compras sin partes (decision 572).';

-- ===========================================================================================================================================
-- 2. Tabla `compra_pagos`
-- ===========================================================================================================================================
-- Una fila = una parte `(tipo, fecha probable, monto)`. Sin moneda propia: la de la compra (`compras.moneda`). Sin columna de orden: se
-- ordena al leer por (fecha, tipo en el orden adelanto · contado · credito, created_at, id); «Crédito 2 de 3» es la posición dentro de
-- su tipo. `compra_escribir_pagos` inserta con `created_at = clock_timestamp()` para que dos partes nuevas con la misma fecha y el mismo
-- tipo conserven el orden en que se escribieron (con `now()` tendrían el mismo instante y decidiría el `id`, que es aleatorio).
--   `monto`   numeric(14,2) > 0: lo que se GIRA al proveedor, con IGV si la compra marca «Pagos con IGV». numeric(14,2) redondearía en
--             silencio un 10.005: por eso `compra_escribir_pagos` rechaza más de dos decimales antes de escribir (CP003).
--   `pagado_*` la marca «pagado» (decisión 576): fecha real del pago, quién la marcó (FK `set null` + foto del nombre leída de
--             `perfiles`, no del cuerpo) y cuándo. `pagado_el` y `pagado_registrado_at` van juntas (check); `pagado_por_id` puede quedar
--             nulo al borrarse el usuario.
--   FK `compra_id` restrict: las compras nunca se borran.
create table if not exists public.compra_pagos (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null
    constraint compra_pagos_compra_id_fkey
      references public.compras(id) on delete restrict,
  tipo text not null,
  fecha date not null,
  monto numeric(14,2) not null
    constraint compra_pagos_monto_check check (monto > 0),
  nota text
    constraint compra_pagos_nota_len_check check (nota is null or char_length(nota) <= 120),
  pagado_el date,
  pagado_por_id uuid
    constraint compra_pagos_pagado_por_id_fkey
      references public.perfiles(id) on delete set null,
  pagado_por_nombre text,
  pagado_registrado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compra_pagos_pagado_check check ((pagado_el is null) = (pagado_registrado_at is null))
);

-- `(compra_id)`: detalle, escritura y la FK. `(pagado_por_id)`: solo porque el advisor marca toda FK sin índice (y sirve al `set null`).
-- Sin índice por `fecha` (M10): la hoja lee todo lo sin pagar de las compras no canceladas (unas 230 partes en la T0), sin rango.
create index if not exists compra_pagos_compra_id_idx on public.compra_pagos (compra_id);
create index if not exists compra_pagos_pagado_por_id_idx on public.compra_pagos (pagado_por_id);

create or replace trigger set_updated_at before update on public.compra_pagos
  for each row execute function public.tg_set_updated_at();

comment on table public.compra_pagos is
  'M8 08p (0065): forma de pago de una compra, una fila por parte (tipo adelanto, contado o credito; fecha probable; monto en la moneda de la compra, lo que se gira al proveedor). La modalidad se deriva del conjunto de tipos. Sin activo: quitar una parte borra la fila y el historial queda en compra_eventos (decision 570). Una parte pagada no se cambia ni se borra. Solo la escriben las funciones de la 0065.';
comment on column public.compra_pagos.tipo is
  'M8 08p (0065): adelanto (antes de la llegada), contado (al recibir o facturar) o credito (despues). Catalogo en zod, sin check (criterio I9).';
comment on column public.compra_pagos.fecha is
  'M8 08p (0065): fecha PROBABLE de pago, escrita a mano. Nada la mueve sola (decision 573).';
comment on column public.compra_pagos.monto is
  'M8 08p (0065): monto en la moneda de la compra (compras.moneda), con dos decimales y mayor que 0. Con IGV si compras.pagos_con_igv.';
comment on column public.compra_pagos.pagado_el is
  'M8 08p (0065): fecha real del pago; nula = sin pagar. La escribe marcar_pago_compra (no futura) y la vacia desmarcar_pago_compra.';
comment on column public.compra_pagos.pagado_por_nombre is
  'M8 08p (0065): foto del nombre de quien marco el pago, leida de perfiles (no del cuerpo de la peticion). Sobrevive al borrado del usuario.';

-- RLS sin políticas: solo el backend con service_role. `revoke all` primero: los privilegios por defecto de Supabase (y de la 0013) dan
-- `all` a anon, authenticated y service_role. service_role: select, insert, update y delete (quitar una parte borra la fila).
alter table public.compra_pagos enable row level security;
revoke all on public.compra_pagos from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.compra_pagos to service_role;

-- ===========================================================================================================================================
-- 3. Funciones
-- ===========================================================================================================================================
-- 3.1 `compra_pagos_foto`: instantánea `{ con_igv, partes: [{ id, tipo, fecha, monto, nota, pagado_el }] }` con las partes en el orden de
-- lectura. Es lo que va en `antes` y `despues` de los eventos `definir_pagos` y `editar_pagos`. Distinta de `compra_foto` a propósito:
-- la forma de pago no es parte del contenido que se aprueba ni del que cuenta en el Flujo.
create or replace function public.compra_pagos_foto(p_compra uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'con_igv', c.pagos_con_igv,
    'partes', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'id', p.id,
                  'tipo', p.tipo,
                  'fecha', p.fecha,
                  'monto', p.monto,
                  'nota', p.nota,
                  'pagado_el', p.pagado_el)
                order by p.fecha,
                         case p.tipo when 'adelanto' then 1 when 'contado' then 2 when 'credito' then 3 else 4 end,
                         p.created_at,
                         p.id)
         from public.compra_pagos p
         where p.compra_id = c.id),
      '[]'::jsonb)
  )
  from public.compras c
  where c.id = p_compra;
$$;

revoke execute on function public.compra_pagos_foto(uuid) from public, anon, authenticated;
grant execute on function public.compra_pagos_foto(uuid) to service_role;

comment on function public.compra_pagos_foto(uuid) is
  'M8 08p (0065): instantanea de la forma de pago de una compra { con_igv, partes: [{ id, tipo, fecha, monto, nota, pagado_el }] }, partes ordenadas por (fecha, tipo adelanto/contado/credito, created_at, id). Para antes y despues de los eventos definir_pagos y editar_pagos. Solo lectura. Solo service_role.';

-- 3.2 `compra_escribir_pagos` (interna, SIN candado propio: la llama una función que ya tomó la compra, o que la acaba de crear en la
-- misma transacción). Recibe la lista COMPLETA de partes:
--   * con `id` (de una parte de esta compra) se actualiza; sin `id` se inserta; una parte guardada que no viene se borra;
--   * una parte guardada PAGADA no se cambia ni se borra: si cambia tipo, fecha o monto, o si falta, CP001 (la nota sí se puede cambiar);
--   * `p_admite_pagado = false`: una parte de entrada con `pagado_el` da CP002. En la E1 nadie pasa `true`. El parámetro existe para que
--     la E2 (`importar_compra_con_pagos`, carga de partes ya pagadas por gestión en compras con OC) no cambie la firma: en plpgsql una
--     firma distinta es una SOBRECARGA nueva, no un reemplazo. Con `true`, una parte nueva (o guardada sin pagar) que trae `pagado_el`
--     queda pagada con esa fecha (no futura ni anterior a 2020), `pagado_registrado_at = now()` y `pagado_por_id`/`pagado_por_nombre`
--     tomados de las claves homónimas de la parte, que debe poner el ENVOLTORIO SQL leyendo `perfiles` (nunca el cuerpo de la petición);
--     una parte guardada ya pagada con otro `pagado_el` es CP001;
--   * valida la forma (CP003): arreglo de 1 a 24, `tipo` no vacío, `fecha` aaaa-mm-dd válida, `monto` número > 0, <= 1e11 y con dos
--     decimales a lo sumo, `nota` de hasta 120 (recortada; vacía = nula), `id` sin repetir y de esta compra. El catálogo de tipos y de
--     modalidades lo valida zod.
--   * Como exige al menos una parte, una compra con forma de pago NO puede volver a quedarse sin ella (riesgo 9 de la ficha: lo que TS
--     comprueba al proponer o emitir no puede pasar de verdadero a falso por una edición en paralelo).
-- No toca `compras` (ni `pagos_con_igv` ni `pagos_revision`) ni escribe eventos: eso es de quien la llama.
create or replace function public.compra_escribir_pagos(p_compra uuid, p_pagos jsonb, p_admite_pagado boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_n integer;
  v_i integer;
  v_p jsonb;
  v_id uuid;
  v_tipo text;
  v_fecha date;
  v_monto numeric;
  v_nota text;
  v_pagado date;
  v_hoy date := (now() at time zone 'America/Lima')::date;
  v_ids uuid[] := '{}';
  v_guardada public.compra_pagos%rowtype;
begin
  if p_pagos is null or jsonb_typeof(p_pagos) <> 'array' then
    raise exception 'pagos_invalidos' using errcode = 'CP003', detail = 'la forma de pago debe ser un arreglo';
  end if;
  v_n := jsonb_array_length(p_pagos);
  if v_n < 1 or v_n > 24 then
    raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la forma de pago lleva de 1 a 24 partes (vinieron %s)', v_n);
  end if;

  -- Pasada 1: validar la forma de cada parte (nada se escribe todavía).
  for v_i in 0 .. v_n - 1 loop
    v_p := p_pagos -> v_i;
    if jsonb_typeof(v_p) <> 'object' then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s no es un objeto', v_i);
    end if;
    if nullif(v_p ->> 'pagado_el', '') is not null and not coalesce(p_admite_pagado, false) then
      raise exception 'pagado_no_admitido' using errcode = 'CP002', detail = v_i::text;
    end if;
    if nullif(btrim(v_p ->> 'tipo'), '') is null then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s no tiene tipo', v_i);
    end if;
    if coalesce(v_p ->> 'fecha', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s no tiene una fecha aaaa-mm-dd', v_i);
    end if;
    -- El patrón no descarta un 2027-02-30: el cast sí, y su error se traduce a CP003 (bloque mínimo, solo alrededor del cast).
    begin
      v_fecha := (v_p ->> 'fecha')::date;
    exception when invalid_datetime_format or datetime_field_overflow then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene una fecha inexistente', v_i);
    end;
    if jsonb_typeof(v_p -> 'monto') is distinct from 'number' then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s no tiene un monto numerico', v_i);
    end if;
    v_monto := (v_p ->> 'monto')::numeric;
    if v_monto <= 0 or v_monto > 100000000000 or v_monto <> round(v_monto, 2) then
      raise exception 'pagos_invalidos' using errcode = 'CP003',
        detail = format('la parte %s tiene un monto fuera de rango o con mas de dos decimales', v_i);
    end if;
    if v_p -> 'nota' is not null and jsonb_typeof(v_p -> 'nota') not in ('string', 'null') then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene una nota que no es texto', v_i);
    end if;
    if char_length(coalesce(btrim(v_p ->> 'nota'), '')) > 120 then
      raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene una nota de mas de 120 caracteres', v_i);
    end if;
    if nullif(v_p ->> 'pagado_el', '') is not null then
      if coalesce(v_p ->> 'pagado_el', '') !~ '^\d{4}-\d{2}-\d{2}$' then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene un pagado_el que no es aaaa-mm-dd', v_i);
      end if;
      begin
        v_pagado := (v_p ->> 'pagado_el')::date;
      exception when invalid_datetime_format or datetime_field_overflow then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene un pagado_el inexistente', v_i);
      end;
      if v_pagado > v_hoy or v_pagado < date '2020-01-01' then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene un pagado_el futuro o anterior a 2020', v_i);
      end if;
    end if;
    if nullif(v_p ->> 'id', '') is not null then
      if (v_p ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('la parte %s tiene un id que no es uuid', v_i);
      end if;
      v_id := (v_p ->> 'id')::uuid;
      if v_id = any (v_ids) then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('el id %s viene repetido', v_id);
      end if;
      if not exists (select 1 from public.compra_pagos p where p.id = v_id and p.compra_id = p_compra) then
        raise exception 'pagos_invalidos' using errcode = 'CP003', detail = format('el id %s no es una parte de esta compra', v_id);
      end if;
      v_ids := v_ids || v_id;
    end if;
  end loop;

  -- Pasada 2: las partes guardadas PAGADAS no se cambian ni se quitan (CP001). Se comprueba antes de escribir nada.
  for v_guardada in
    select * from public.compra_pagos p where p.compra_id = p_compra and p.pagado_el is not null order by p.id
  loop
    select e into v_p
    from jsonb_array_elements(p_pagos) e
    where nullif(e ->> 'id', '')::uuid = v_guardada.id;
    if v_p is null
       or btrim(v_p ->> 'tipo') is distinct from v_guardada.tipo
       or (v_p ->> 'fecha')::date is distinct from v_guardada.fecha
       or (v_p ->> 'monto')::numeric is distinct from v_guardada.monto
       or (nullif(v_p ->> 'pagado_el', '') is not null and (v_p ->> 'pagado_el')::date is distinct from v_guardada.pagado_el) then
      raise exception 'pago_pagado' using errcode = 'CP001', detail = v_guardada.id::text;
    end if;
  end loop;

  -- Pasada 3: escribir. Primero se borran las partes que no vienen (todas sin pagar, por la pasada 2).
  delete from public.compra_pagos p
  where p.compra_id = p_compra
    and p.pagado_el is null
    and not (p.id = any (v_ids));

  for v_i in 0 .. v_n - 1 loop
    v_p := p_pagos -> v_i;
    v_tipo := btrim(v_p ->> 'tipo');
    v_fecha := (v_p ->> 'fecha')::date;
    v_monto := (v_p ->> 'monto')::numeric;
    v_nota := nullif(btrim(v_p ->> 'nota'), '');
    v_pagado := nullif(v_p ->> 'pagado_el', '')::date;

    if nullif(v_p ->> 'id', '') is not null then
      -- Solo si algo cambia, para no mover `updated_at` de una parte intacta.
      update public.compra_pagos p
      set tipo = v_tipo,
          fecha = v_fecha,
          monto = v_monto,
          nota = v_nota
      where p.id = (v_p ->> 'id')::uuid
        and (p.tipo, p.fecha, p.monto, p.nota) is distinct from (v_tipo, v_fecha, v_monto, v_nota);
      -- Solo con `p_admite_pagado` (si no, la pasada 1 ya rechazó `pagado_el`): marca una parte guardada que estaba sin pagar.
      if v_pagado is not null then
        update public.compra_pagos p
        set pagado_el = v_pagado,
            pagado_por_id = nullif(v_p ->> 'pagado_por_id', '')::uuid,
            pagado_por_nombre = nullif(btrim(v_p ->> 'pagado_por_nombre'), ''),
            pagado_registrado_at = now()
        where p.id = (v_p ->> 'id')::uuid
          and p.pagado_el is null;
      end if;
    else
      insert into public.compra_pagos (
        compra_id, tipo, fecha, monto, nota, pagado_el, pagado_por_id, pagado_por_nombre, pagado_registrado_at, created_at
      )
      values (
        p_compra, v_tipo, v_fecha, v_monto, v_nota,
        v_pagado,
        case when v_pagado is not null then nullif(v_p ->> 'pagado_por_id', '')::uuid end,
        case when v_pagado is not null then nullif(btrim(v_p ->> 'pagado_por_nombre'), '') end,
        case when v_pagado is not null then now() end,
        clock_timestamp()
      );
    end if;
  end loop;
end;
$$;

revoke execute on function public.compra_escribir_pagos(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.compra_escribir_pagos(uuid, jsonb, boolean) to service_role;

comment on function public.compra_escribir_pagos(uuid, jsonb, boolean) is
  'M8 08p (0065): INTERNA, sin candado propio (la llama una funcion que ya tomo la compra). Reemplaza la lista completa de partes: con id actualiza, sin id inserta (created_at = clock_timestamp), la guardada que no viene se borra. Una parte pagada no se cambia (tipo, fecha, monto) ni se quita: CP001 pago_pagado (detail = id). pagado_el de entrada sin p_admite_pagado: CP002 pagado_no_admitido (detail = posicion). Forma invalida (1 a 24 partes, tipo, fecha, monto > 0 con dos decimales, nota <= 120, id repetido o ajeno): CP003 pagos_invalidos. No toca compras ni escribe eventos. Solo service_role.';

-- 3.3 `guardar_pagos_compra`: guarda la forma de pago completa de una compra existente (PUT /api/compras/[id]/pagos).
-- Actor: el perfil de `p_actor.perfil_id` debe existir y estar activo (si no, `sin_permiso`). Es RESTRINGIDO si `p_actor.restringido` es
-- verdadero O su rol leído de `perfiles` es comprador (como `importar_compra`, 0034): un cuerpo que «olvida» `restringido` no amplía
-- permisos. El nombre del evento y de `updated_by_nombre` sale de `perfiles`, no del cuerpo.
-- Bajo candado de la compra, en este orden: no_encontrada, compra_cancelada (desestimada o cancelada con OC: estado `cancelada`),
-- solo_borrador_propio, pagos_cambio, en_aprobacion (propuesta o aprobación CON partes ya guardadas: completar una compra sin partes sí se
-- permite, ficha §2.5 y R-6), motivo_requerido (compra no borrador sin motivo). `p_con_igv` nulo: datos_invalidos.
-- Escribe con `compra_escribir_pagos` (sus CP001/CP002/CP003 se propagan y deshacen todo), pone `pagos_con_igv`, sube `pagos_revision`,
-- actualiza `updated_by_*`, NO toca `revision` y deja `definir_pagos` (antes no había partes) o `editar_pagos` con la foto de antes y la
-- de después. Cambiar solo la casilla es `editar_pagos`.
create or replace function public.guardar_pagos_compra(
  p_compra uuid,
  p_pagos_revision integer,
  p_con_igv boolean,
  p_pagos jsonb,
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
  v_pf public.perfiles%rowtype;
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_tenia boolean;
  v_antes jsonb;
  v_despues jsonb;
  v_accion text;
  v_revision integer;
  v_n integer;
  v_total numeric;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles pf where pf.id = v_perfil and pf.activo;
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
  v_restringido := v_restringido or v_pf.rol = 'comprador';
  if p_con_igv is null then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cancelada');
  end if;
  if v_restringido and (v_c.estado <> 'borrador' or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;
  if p_pagos_revision is null or v_c.pagos_revision <> p_pagos_revision then
    return jsonb_build_object('ok', false, 'motivo', 'pagos_cambio');
  end if;
  v_tenia := exists (select 1 from public.compra_pagos p where p.compra_id = p_compra);
  if v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') and v_tenia then
    return jsonb_build_object('ok', false, 'motivo', 'en_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
  end if;
  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_pagos_foto(p_compra);

  perform public.compra_escribir_pagos(p_compra, p_pagos, false);

  update public.compras
  set pagos_con_igv = p_con_igv,
      pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := public.compra_pagos_foto(p_compra);
  v_accion := case when v_tenia then 'editar_pagos' else 'definir_pagos' end;
  select count(*), coalesce(sum(p.monto), 0) into v_n, v_total from public.compra_pagos p where p.compra_id = p_compra;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    v_accion,
    v_antes,
    v_despues,
    left(v_motivo, 300),
    left(coalesce(nullif(btrim(p_resumen), ''),
                  format('Forma de pago %s: %s parte(s), total %s %s, %s',
                         case when v_tenia then 'editada' else 'definida' end,
                         v_n, v_c.moneda, to_char(v_total, 'FM999,999,999,990.00'),
                         case when p_con_igv then 'con IGV' else 'sin IGV' end)), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pagos_revision', v_revision,
    'accion', v_accion
  );
end;
$$;

revoke execute on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) to service_role;

comment on function public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text) is
  'M8 08p (0065): guarda la forma de pago completa (partes y pagos_con_igv) de una compra en una transaccion. Actor de perfiles (activo, si no sin_permiso); restringido si p_actor.restringido o rol comprador. Candado for no key update de la compra. Motivos: sin_permiso, datos_invalidos, no_encontrada, compra_cancelada, solo_borrador_propio, pagos_cambio, en_aprobacion (con partes ya guardadas; sin partes se permite completar), motivo_requerido (no borrador). Escribe con compra_escribir_pagos (CP001/CP002/CP003 se propagan), sube pagos_revision y updated_by_*, no toca revision, evento definir_pagos o editar_pagos con compra_pagos_foto antes y despues. Devuelve { ok, compra_id, pagos_revision, accion }. Solo service_role.';

-- 3.4 `marcar_pago_compra`: marca una parte como pagada (POST …/pagos/[pagoId]/pagado). Lo puede cualquiera de los cuatro roles con
-- perfil activo (decisión 576), leído de `perfiles` (si no existe o está inactivo, `sin_permiso`). No pide `pagos_revision` (I3): compara
-- `p_esperado` = { fecha, monto } de ESA parte tal como la vio la persona, así marcar una parte no choca con que otra persona haya marcado
-- otra parte de la misma compra. Bajo candado de la compra, en este orden: pago_no_encontrado (no existe o no es de `p_compra`),
-- sin_oc_emitida (etapa distinta de `oc_emitida`; una compra cancelada DESPUÉS de la OC sigue en `oc_emitida` y se puede marcar),
-- pago_cambio, ya_pagado, fecha_invalida (`p_fecha` nula, posterior a hoy en Lima o anterior a 2020-01-01).
create or replace function public.marcar_pago_compra(
  p_compra uuid,
  p_pago uuid,
  p_fecha date,
  p_esperado jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_c public.compras%rowtype;
  v_p public.compra_pagos%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_revision integer;
  v_parte integer;
  v_de integer;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles pf where pf.id = v_perfil and pf.activo;
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  select * into v_p from public.compra_pagos p where p.id = p_pago and p.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  if v_c.etapa is distinct from 'oc_emitida' then
    return jsonb_build_object('ok', false, 'motivo', 'sin_oc_emitida');
  end if;
  if jsonb_typeof(p_esperado) is distinct from 'object'
     or (p_esperado ->> 'fecha') is distinct from to_char(v_p.fecha, 'YYYY-MM-DD')
     -- `case` y no `or`: el orden de evaluación de un `or` no está garantizado y el cast fallaría con un monto que no es número. Entre
     -- paréntesis: sin ellos, el `then` del `case` cerraría la condición del `if` de plpgsql.
     or (case when jsonb_typeof(p_esperado -> 'monto') = 'number' then (p_esperado ->> 'monto')::numeric <> v_p.monto else true end) then
    return jsonb_build_object('ok', false, 'motivo', 'pago_cambio');
  end if;
  if v_p.pagado_el is not null then
    return jsonb_build_object('ok', false, 'motivo', 'ya_pagado');
  end if;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Lima')::date or p_fecha < date '2020-01-01' then
    return jsonb_build_object('ok', false, 'motivo', 'fecha_invalida');
  end if;

  v_antes := jsonb_build_object('id', v_p.id, 'tipo', v_p.tipo, 'fecha', v_p.fecha, 'monto', v_p.monto, 'nota', v_p.nota,
                                'pagado_el', v_p.pagado_el, 'pagado_por_nombre', v_p.pagado_por_nombre);

  update public.compra_pagos
  set pagado_el = p_fecha,
      pagado_por_id = v_perfil,
      pagado_por_nombre = v_pf.nombre,
      pagado_registrado_at = now()
  where id = p_pago;

  update public.compras
  set pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := v_antes || jsonb_build_object('pagado_el', p_fecha, 'pagado_por_nombre', v_pf.nombre);

  -- «Crédito 2 de 3»: posición de la parte dentro de su tipo, en el orden de lectura.
  select x.parte, x.de into v_parte, v_de
  from (
    select p.id,
           row_number() over (order by p.fecha, p.created_at, p.id)::integer as parte,
           count(*) over ()::integer as de
    from public.compra_pagos p
    where p.compra_id = p_compra and p.tipo = v_p.tipo
  ) x
  where x.id = p_pago;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'marcar_pago',
    v_antes,
    v_despues,
    null,
    left(format('Pagos: %s %s de %s (%s %s) · pagado el %s',
                case v_p.tipo when 'adelanto' then 'Adelanto' when 'contado' then 'Contado' when 'credito' then 'Crédito' else v_p.tipo end,
                v_parte, v_de, v_c.moneda, to_char(v_p.monto, 'FM999,999,999,990.00'), to_char(p_fecha, 'DD/MM/YYYY')), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pago_id', p_pago,
    'pagos_revision', v_revision
  );
end;
$$;

revoke execute on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) to service_role;

comment on function public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb) is
  'M8 08p (0065): marca una parte como pagada con su fecha real. Cualquier rol con perfil activo (leido de perfiles; si no, sin_permiso). Candado for no key update de la compra. Motivos: sin_permiso, pago_no_encontrado (no existe o no es de la compra), sin_oc_emitida (etapa distinta de oc_emitida; la cancelada despues de la OC si se marca), pago_cambio (p_esperado { fecha, monto } distinto de lo guardado), ya_pagado, fecha_invalida (futura en Lima o anterior a 2020). Escribe pagado_el, pagado_por_id, pagado_por_nombre (de perfiles) y pagado_registrado_at; sube pagos_revision y updated_by_*; evento marcar_pago con antes y despues de la parte. Devuelve { ok, compra_id, pago_id, pagos_revision }. Solo service_role.';

-- 3.5 `desmarcar_pago_compra`: quita la marca de pagado (POST …/pagos/[pagoId]/desmarcar). EXIGE EN LA BASE que el rol leído de
-- `perfiles` sea admin, planner o gerente_compras y que el perfil esté activo (si no, `sin_permiso`), aunque la ruta ya lo filtre con
-- `requirePlanner` (I7): un cuerpo que diga `rol: admin` no cuenta, el rol de `p_actor` no se lee. Bajo candado, en este orden:
-- pago_no_encontrado, pago_cambio, no_pagado, motivo_requerido (1 a 300 tras recortar). No exige etapa: una parte pagada solo existe en
-- compras con OC emitida (y una cancelada después de la OC sigue en `oc_emitida`).
create or replace function public.desmarcar_pago_compra(
  p_compra uuid,
  p_pago uuid,
  p_motivo text,
  p_esperado jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_p public.compra_pagos%rowtype;
  v_antes jsonb;
  v_despues jsonb;
  v_revision integer;
  v_parte integer;
  v_de integer;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles pf
    where pf.id = v_perfil and pf.activo and pf.rol in ('admin', 'planner', 'gerente_compras');
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  select * into v_c from public.compras where id = p_compra for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  select * into v_p from public.compra_pagos p where p.id = p_pago and p.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'pago_no_encontrado');
  end if;
  if jsonb_typeof(p_esperado) is distinct from 'object'
     or (p_esperado ->> 'fecha') is distinct from to_char(v_p.fecha, 'YYYY-MM-DD')
     -- `case` y no `or`: el orden de evaluación de un `or` no está garantizado y el cast fallaría con un monto que no es número. Entre
     -- paréntesis: sin ellos, el `then` del `case` cerraría la condición del `if` de plpgsql.
     or (case when jsonb_typeof(p_esperado -> 'monto') = 'number' then (p_esperado ->> 'monto')::numeric <> v_p.monto else true end) then
    return jsonb_build_object('ok', false, 'motivo', 'pago_cambio');
  end if;
  if v_p.pagado_el is null then
    return jsonb_build_object('ok', false, 'motivo', 'no_pagado');
  end if;
  if v_motivo is null or char_length(v_motivo) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := jsonb_build_object('id', v_p.id, 'tipo', v_p.tipo, 'fecha', v_p.fecha, 'monto', v_p.monto, 'nota', v_p.nota,
                                'pagado_el', v_p.pagado_el, 'pagado_por_nombre', v_p.pagado_por_nombre);

  update public.compra_pagos
  set pagado_el = null,
      pagado_por_id = null,
      pagado_por_nombre = null,
      pagado_registrado_at = null
  where id = p_pago;

  update public.compras
  set pagos_revision = pagos_revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_pf.nombre
  where id = p_compra
  returning pagos_revision into v_revision;

  v_despues := v_antes || jsonb_build_object('pagado_el', null, 'pagado_por_nombre', null);

  select x.parte, x.de into v_parte, v_de
  from (
    select p.id,
           row_number() over (order by p.fecha, p.created_at, p.id)::integer as parte,
           count(*) over ()::integer as de
    from public.compra_pagos p
    where p.compra_id = p_compra and p.tipo = v_p.tipo
  ) x
  where x.id = p_pago;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'desmarcar_pago',
    v_antes,
    v_despues,
    v_motivo,
    left(format('Pagos: %s %s de %s (%s %s) · se quito la marca de pagado del %s',
                case v_p.tipo when 'adelanto' then 'Adelanto' when 'contado' then 'Contado' when 'credito' then 'Crédito' else v_p.tipo end,
                v_parte, v_de, v_c.moneda, to_char(v_p.monto, 'FM999,999,999,990.00'), to_char(v_p.pagado_el, 'DD/MM/YYYY')), 300),
    v_perfil,
    v_pf.nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'pago_id', p_pago,
    'pagos_revision', v_revision
  );
end;
$$;

revoke execute on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) to service_role;

comment on function public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb) is
  'M8 08p (0065): quita la marca de pagado de una parte, con motivo. Exige en la base perfil activo con rol admin, planner o gerente_compras leido de perfiles (el rol de p_actor no se lee; si no, sin_permiso). Candado for no key update de la compra. Motivos: sin_permiso, pago_no_encontrado, pago_cambio (p_esperado { fecha, monto }), no_pagado, motivo_requerido (1 a 300). Vacia pagado_el, pagado_por_id, pagado_por_nombre y pagado_registrado_at; sube pagos_revision y updated_by_*; evento desmarcar_pago con el motivo. Devuelve { ok, compra_id, pago_id, pagos_revision }. Solo service_role.';

-- 3.6 `crear_compra_con_pagos`: ENVOLTORIO de `crear_compra` (0054) para crear la compra y su forma de pago en una transacción
-- (decisión 581). *Por qué envoltorio y no reescribir `crear_compra`*: es larga y ya se reemplazó en la 0049 y la 0054; copiarla otra vez
-- arriesga perder un ajuste. Un envoltorio plpgsql corre en la misma transacción que la función que llama, así que da la misma
-- atomicidad sin tocar su cuerpo. `crear_compra` sigue viva: el código anterior al despliegue la sigue llamando sin pagos.
--   * `p_compra.pagos_con_igv` debe ser booleano (si no, `{ ok: false, motivo: 'datos_invalidos' }` SIN crear nada);
--   * llama a `crear_compra(p_compra - 'pagos' - 'pagos_con_igv', p_actor)`; si responde `ok: false`, lo devuelve tal cual;
--   * si responde `ok`, escribe `p_compra.pagos` con `compra_escribir_pagos` (sin admitir `pagado_el`). Si los pagos fallan (CP002,
--     CP003), la EXCEPCIÓN se propaga y deshace también la compra recién creada: no queda una compra sin su forma de pago a medias;
--   * pone `pagos_con_igv`, deja `pagos_revision = 1` y el evento `definir_pagos` (antes: la foto vacía). El evento va con
--     `created_at = clock_timestamp()` para que en el historial quede DESPUÉS del evento `crear` de la misma transacción (con `now()` los
--     dos tendrían el mismo instante). `compra_eventos` es de solo inserción; su trigger solo mira `update`, `delete` y `truncate`.
--   * Devuelve la respuesta de `crear_compra` más `pagos_revision` y `pagos_con_igv`.
-- El actor es el de `crear_compra` (la ruta usa `requireUser`; cualquier rol activo crea compras en borrador a su nombre).
create or replace function public.crear_compra_con_pagos(p_compra jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_res jsonb;
  v_compra uuid;
  v_con_igv boolean;
  v_antes jsonb;
  v_n integer;
  v_total numeric;
  v_moneda text;
begin
  if jsonb_typeof(p_compra) is distinct from 'object' or jsonb_typeof(p_compra -> 'pagos_con_igv') is distinct from 'boolean' then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  v_con_igv := (p_compra ->> 'pagos_con_igv')::boolean;

  v_res := public.crear_compra(p_compra - 'pagos' - 'pagos_con_igv', p_actor);
  if coalesce((v_res ->> 'ok')::boolean, false) is not true then
    return v_res;
  end if;
  v_compra := (v_res ->> 'compra_id')::uuid;

  v_antes := public.compra_pagos_foto(v_compra);

  perform public.compra_escribir_pagos(v_compra, p_compra -> 'pagos', false);

  update public.compras
  set pagos_con_igv = v_con_igv,
      pagos_revision = 1
  where id = v_compra
  returning moneda into v_moneda;

  select count(*), coalesce(sum(p.monto), 0) into v_n, v_total from public.compra_pagos p where p.compra_id = v_compra;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre, created_at)
  values (
    v_compra,
    null,
    'definir_pagos',
    v_antes,
    public.compra_pagos_foto(v_compra),
    null,
    left(format('Forma de pago definida: %s parte(s), total %s %s, %s',
                v_n, v_moneda, to_char(v_total, 'FM999,999,999,990.00'),
                case when v_con_igv then 'con IGV' else 'sin IGV' end), 300),
    v_perfil,
    v_nombre,
    clock_timestamp()
  );

  return v_res || jsonb_build_object('pagos_revision', 1, 'pagos_con_igv', v_con_igv);
end;
$$;

revoke execute on function public.crear_compra_con_pagos(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_compra_con_pagos(jsonb, jsonb) to service_role;

comment on function public.crear_compra_con_pagos(jsonb, jsonb) is
  'M8 08p (0065): envoltorio de crear_compra en la misma transaccion. Exige p_compra.pagos_con_igv booleano (si no, datos_invalidos sin crear nada); llama a crear_compra(p_compra - pagos - pagos_con_igv, p_actor) y devuelve su ok:false tal cual; si ok, escribe p_compra.pagos con compra_escribir_pagos (CP002/CP003 se propagan y deshacen tambien la compra), pone pagos_con_igv, pagos_revision = 1 y el evento definir_pagos (despues del evento crear). Devuelve la respuesta de crear_compra mas pagos_revision y pagos_con_igv. Solo service_role.';

-- ===========================================================================================================================================
-- 4. Poscondición (solo lee; falla en voz alta). Sin `do $$`, como la 0062, la 0063 y la 0064.
-- ===========================================================================================================================================
-- Cada `select` devuelve una fila solo si algo falta, y el cast del mensaje a `integer` aborta con «invalid input syntax for type
-- integer: "0065 poscondicion: …"». Van con un `values` de DOS filas o más a propósito: con un literal suelto, o con un `values` de una sola
-- fila (que el planificador aplana), el mensaje es una constante, se pliega al planificar y el cast aborta aunque el `where` sea falso.
-- (a) Las columnas de `compras`: tipo, `not null`, default y restricción.
select ('0065 poscondicion: la columna compras.' || e.col || ' no tiene el tipo, no es not null, no tiene el default o le falta su check')::integer
  from (values ('pagos_revision', 'int4', '0', 'compras_pagos_revision_check'),
               ('pagos_con_igv', 'bool', 'false', null)) as e(col, tipo, def, restr)
 where not exists (
         select 1
           from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = 'compras' and c.column_name = e.col
            and c.udt_name = e.tipo and c.is_nullable = 'NO' and c.column_default = e.def)
    or (e.restr is not null and not exists (
         select 1 from pg_catalog.pg_constraint k
          where k.conrelid = 'public.compras'::regclass and k.conname = e.restr and k.contype = 'c'));

-- (b) Las restricciones de `compra_pagos` (por si la tabla existía de antes sin alguna), sus índices, el trigger y RLS.
select ('0065 poscondicion: a compra_pagos le falta ' || e.que)::integer
  from (values ('compra_pagos_compra_id_fkey', 'f'),
               ('compra_pagos_pagado_por_id_fkey', 'f'),
               ('compra_pagos_monto_check', 'c'),
               ('compra_pagos_nota_len_check', 'c'),
               ('compra_pagos_pagado_check', 'c'),
               ('compra_pagos_compra_id_idx', 'i'),
               ('compra_pagos_pagado_por_id_idx', 'i'),
               ('set_updated_at', 't'),
               ('rls', 'r')) as e(que, tipo)
 where (e.tipo in ('f', 'c') and not exists (
          select 1 from pg_catalog.pg_constraint k
           where k.conrelid = 'public.compra_pagos'::regclass and k.conname = e.que and k.contype = e.tipo))
    or (e.tipo = 'i' and not exists (
          select 1 from pg_catalog.pg_indexes i where i.schemaname = 'public' and i.tablename = 'compra_pagos' and i.indexname = e.que))
    or (e.tipo = 't' and not exists (
          select 1 from pg_catalog.pg_trigger t where t.tgrelid = 'public.compra_pagos'::regclass and t.tgname = e.que and not t.tgisinternal))
    or (e.tipo = 'r' and not (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.compra_pagos'::regclass));

-- (c) Las seis funciones: existen, `security invoker`, `search_path` vacío y ejecutables por service_role y por nadie más (anon cubre
-- también a PUBLIC). El `case` evita llamar a `has_function_privilege` con una firma que no existe.
select ('0065 poscondicion: la funcion ' || f.sig || ' falta, es security definer, no fija search_path vacio o tiene privilegios de mas o de menos')::integer
  from (values ('public.compra_pagos_foto(uuid)'),
               ('public.compra_escribir_pagos(uuid, jsonb, boolean)'),
               ('public.guardar_pagos_compra(uuid, integer, boolean, jsonb, text, jsonb, text)'),
               ('public.marcar_pago_compra(uuid, uuid, date, jsonb, jsonb)'),
               ('public.desmarcar_pago_compra(uuid, uuid, text, jsonb, jsonb)'),
               ('public.crear_compra_con_pagos(jsonb, jsonb)')) as f(sig)
 where case
         when to_regprocedure(f.sig) is null then true
         else (select p.prosecdef or p.proconfig is distinct from array['search_path=""']
                 from pg_catalog.pg_proc p where p.oid = to_regprocedure(f.sig))
              or has_function_privilege('anon', f.sig, 'execute')
              or has_function_privilege('authenticated', f.sig, 'execute')
              or not has_function_privilege('service_role', f.sig, 'execute')
       end;

-- ===========================================================================================================================================
-- 5. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0065_forma_de_pago', 'M8 08p E1 (08P1): tabla compra_pagos (sin activo), compras.pagos_revision y compras.pagos_con_igv, y las funciones compra_pagos_foto, compra_escribir_pagos (con p_admite_pagado), guardar_pagos_compra, marcar_pago_compra, desmarcar_pago_compra y crear_compra_con_pagos')
on conflict (nombre) do nothing;
