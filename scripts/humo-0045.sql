-- Humo SQL de la migración 0045 (M7 07j E1a, versión 0.22.0 · M7 k: plan de mesa_venta_motor):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * `mesa_venta_motor(jsonb)` lleva `work_mem = 64MB` y `enable_nestloop = off` en su configuración, sin perder el `search_path`
--     vacío de la 0044; sigue siendo security invoker y stable;
--   * el cuerpo no cambió (la 0045 solo toca la configuración): sigue leyendo `venta_stock_vigente` y no nombra `stock_valorizado`;
--   * privilegios: anon y authenticated sin execute; service_role sí.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. pg_ctlcluster 16 main start
--   2. bash scripts/validar-migraciones-local.sh
--   3. bash scripts/correr-humos.sh scripts/humo-0045.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- TODO va dentro de UNA transacción que termina en `rollback`: no deja nada escrito.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0045_mesa_venta_motor_plan.sql
\i supabase/migrations/0045_mesa_venta_motor_plan.sql
\o

create temp table r (n serial, caso text, ok boolean);

insert into r (caso, ok)
select 'mesa_venta_motor: work_mem 64MB, enable_nestloop off y search_path vacío en su configuración',
       p.proconfig @> array['work_mem=64MB', 'enable_nestloop=off']
       and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))
  from pg_proc p where p.oid = 'public.mesa_venta_motor(jsonb)'::regprocedure;

insert into r (caso, ok)
select 'mesa_venta_motor: security invoker y stable',
       not p.prosecdef and p.provolatile = 's'
  from pg_proc p where p.oid = 'public.mesa_venta_motor(jsonb)'::regprocedure;

insert into r (caso, ok)
select 'mesa_venta_motor: el cuerpo sigue leyendo venta_stock_vigente y no nombra stock_valorizado',
       p.prosrc like '%venta_stock_vigente%' and p.prosrc not like '%stock_valorizado%'
  from pg_proc p where p.oid = 'public.mesa_venta_motor(jsonb)'::regprocedure;

insert into r (caso, ok)
select 'mesa_venta_motor: el comentario menciona la 0045',
       obj_description('public.mesa_venta_motor(jsonb)'::regprocedure, 'pg_proc') like '%0045%';

insert into r (caso, ok)
select '0045 registrada una sola vez en migraciones_aplicadas',
       (select count(*) from public.migraciones_aplicadas where nombre = '0045_mesa_venta_motor_plan') = 1;

insert into r (caso, ok) values
  ('privilegios: anon y authenticated sin execute; service_role con execute',
    not has_function_privilege('anon', 'public.mesa_venta_motor(jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.mesa_venta_motor(jsonb)', 'execute')
    and has_function_privilege('service_role', 'public.mesa_venta_motor(jsonb)', 'execute'));

\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
