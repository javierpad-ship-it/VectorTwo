-- 0060 · Borrar la tabla residual `public.prueba_conexion` (SEG 1, marcador `SEG1b`; versión `0.36.0 · SEG 1`; decisión 509; hallazgo D-16).
--
-- Ficha: docs/modulos/seg1-correcciones-diagnostico.md §2.2, §12 (respuesta 4: «se borra `prueba_conexion` en la 0060») y §13 (M10).
--
-- QUÉ ES: una tabla de pruebas de conexión creada A MANO en `vector-two` antes de la 0000 (una columna `id integer`). Ninguna migración la
-- define (la 0013 y la 0037 solo la nombran como historia y NO se tocan), ningún código la lee y Javier verificó 0 filas y 0 dependencias.
--
-- EXCEPCIÓN A LA REGLA «Migraciones sin DROP» (2026-10-05) y a la decisión 278: autorizada por Javier («Sí, borrarla»). Se registra como
-- segunda excepción en la decisión 509, acotada a borrar una tabla residual sin dependencias que Javier verificó. Va SOLA, separada de la
-- 0059, para que la 0059 se aplique de una pasada: la herramienta puede pedir confirmación ante un DROP, y si la pide la confirma Javier,
-- sin esquivarla (o Javier pega la sentencia en el editor SQL del panel, como en la 0039). Nunca en SQL dinámico.
--
-- SIN `cascade`, A PROPÓSITO: si apareciera una dependencia no prevista (vista, FK entrante, función con `%rowtype`…), el drop falla y no
-- arrastra nada más. Antes de aplicarla en `vector-two` se comprueba con SELECT: 0 filas, 0 dependencias en `pg_depend` y 0 FK entrantes.
-- `if exists`: la tabla solo existe en `vector-two`; en la base local y en la CI la sentencia no hace nada, así que es idempotente.

drop table if exists public.prueba_conexion;

-- Poscondición (solo lee; falla en voz alta).
do $$
begin
  if pg_catalog.to_regclass('public.prueba_conexion') is not null then
    raise exception '0060 poscondicion: public.prueba_conexion sigue existiendo';
  end if;
end
$$;

-- Registro de esta migración (convención de la 0035: la última sentencia).
insert into public.migraciones_aplicadas (nombre, nota)
values ('0060_borrar_prueba_conexion', 'SEG 1 (SEG1b): drop table if exists public.prueba_conexion, sin cascade (tabla residual creada a mano, 0 filas y sin dependencias; autorizado por Javier, excepcion en la decision 509)')
on conflict (nombre) do nothing;
