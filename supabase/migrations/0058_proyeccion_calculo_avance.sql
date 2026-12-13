-- 0058 · Avance del cálculo de una proyección (M7, barra de progreso de «Recalcular»).
--
-- Depende de 0000 (`tg_set_updated_at`), 0018 (`proyecciones`, su trigger `set_updated_at` y sus privilegios), 0035 (`migraciones_aplicadas`) y
-- 0055 (`calculo_incompleto` y el trigger `foto_inmutable`).
--
-- QUÉ CAMBIA:
--   1. Columna `proyecciones.calculo_avance jsonb` (nula). La escribe SOLO el servidor mientras dura el candado de cálculo (`calculando_desde`), con
--      un `update` condicional a `id` y al valor del candado que tomó, y la vuelve a `null` al soltarlo (`soltarCalculo`) o en el guardado final
--      (`guardarResultadoCalculo`). Forma: `{ etapa: 'preparando' | 'venta' | 'calculo' | 'guardado', hecho: int, total: int, desde: ISO }`. La API
--      la lee con desconfianza (forma inválida = `null`) y solo la entrega mientras `calculando` (src/lib/proyeccion/avance.ts, `avanceDe`).
--   2. El trigger `set_updated_at` de `proyecciones` se recrea con un `when`: NO mueve `updated_at` cuando el `update` solo cambió `calculo_avance`.
--      `proyecciones.updated_at` es el bloqueo optimista del `PATCH` (`cambiarEstadoProyeccion` con `updatedAt`) y de «Avanzar el corte»
--      (`tomarCalculo` con `updatedAtLeido`), elige la en trabajo más reciente (`enTrabajoPorDefecto`) y entra en las claves de caché de la salud
--      de la viva y de Comparar: una escritura de avance (cada ~1 s durante 30–60 s) no es un cambio de la proyección. Cualquier otro `update`
--      (también uno que no cambie nada, o el que suelta el candado y borra el avance a la vez) sigue moviendo `updated_at` exactamente como antes.
--
-- QUÉ NO CAMBIA: RLS sigue activo y sin políticas; `grant all on public.proyecciones to service_role` (0018) es de tabla y cubre la columna nueva;
-- ninguna vista lee `proyecciones`. `huella_proyeccion` (0041) lee columnas fijas (`anio_en_curso`, `hasta_periodo`, `parametros`, `resumen`),
-- `proyeccion_revision` (0055) solo la suben las tablas hijas y `tomar_foto_proyeccion` (0055) copia una lista explícita de columnas (la foto
-- nace con `calculo_avance` nulo): ninguna ve el avance. `foto_inmutable` no se activa (una foto nunca tiene candado, así que nunca recibe avance).
--
-- Idempotente: `add column if not exists`, `create or replace trigger`, `comment`, registro `on conflict do nothing`.

-- ===========================================================================================================================================
-- 1. Columna
-- ===========================================================================================================================================
alter table public.proyecciones
  add column if not exists calculo_avance jsonb;

comment on column public.proyecciones.calculo_avance is
  'M7 (0058): avance del calculo en curso {etapa: preparando|venta|calculo|guardado, hecho, total, desde}. Dato de la API (nunca de la migracion): lo escribe el servidor solo mientras tiene el candado (update condicional a calculando_desde) y lo borra al soltarlo. No mueve updated_at (trigger set_updated_at con when).';

-- ===========================================================================================================================================
-- 2. `set_updated_at` de `proyecciones`: no se mueve si el `update` solo cambió `calculo_avance`
-- ===========================================================================================================================================
-- Se dispara (como siempre) salvo que `calculo_avance` haya cambiado y el resto de la fila (sin `updated_at`) sea idéntico. Un `update` que no
-- cambia nada sigue moviendo `updated_at` (el comportamiento de la 0018).
create or replace trigger set_updated_at before update on public.proyecciones
  for each row
  when (
    old.calculo_avance is not distinct from new.calculo_avance
    or (to_jsonb(old) - 'updated_at' - 'calculo_avance') is distinct from (to_jsonb(new) - 'updated_at' - 'calculo_avance')
  )
  execute function public.tg_set_updated_at();

-- ===========================================================================================================================================
-- 3. Poscondición
-- ===========================================================================================================================================
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'proyecciones' and column_name = 'calculo_avance' and data_type = 'jsonb' and is_nullable = 'YES'
  ) then
    raise exception '0058 poscondicion: falta proyecciones.calculo_avance (jsonb, nula)';
  end if;
  if (select count(*) from pg_catalog.pg_trigger tg
       where tg.tgname = 'set_updated_at' and not tg.tgisinternal and tg.tgrelid = 'public.proyecciones'::regclass
         and tg.tgqual is not null) <> 1 then
    raise exception '0058 poscondicion: el trigger set_updated_at de proyecciones no tiene el when de calculo_avance';
  end if;
  if not (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.proyecciones'::regclass) then
    raise exception '0058 poscondicion: proyecciones sin RLS';
  end if;
end
$$;

-- ===========================================================================================================================================
-- 4. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0058_proyeccion_calculo_avance', 'M7: proyecciones.calculo_avance (jsonb, avance del calculo en curso para la barra de Recalcular) y set_updated_at de proyecciones con when: no mueve updated_at si el update solo cambio calculo_avance')
on conflict (nombre) do nothing;
