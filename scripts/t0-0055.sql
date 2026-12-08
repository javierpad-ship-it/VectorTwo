-- Reporte T0 de 07k (migración 0055, «una sola proyección viva»). SOLO LECTURA.
--
-- Qué es: las consultas que el coordinador corre en producción, con la 0055 YA aplicada y ANTES de invocar `pasar_a_proyeccion_viva`
-- (ficha 07k §2.9, §6 «T0»). Javier ve este reporte y da el «sí»; la huella y los totales de la sección 2 son la PRECONDICIÓN del paso
-- (PA005 `cambio_desde_el_reporte` si cambian entre el reporte y el paso: entonces se rehace el reporte).
--
-- Reglas:
--   * NO escribe nada: solo `select`. La transacción es `read only` y termina en `rollback`; si alguien pega aquí un `update`, Postgres lo
--     rechaza (25006).
--   * No lo corre este agente en producción: lo corre el coordinador (SQL Editor o MCP en solo lectura) cuando toque.
--   * Las proyecciones se eligen por estado (la única `en_trabajo` y la única `cerrada` del año en curso), no por id escrito a mano: así
--     sirve tal cual el día del paso. Si hay más de una de cada, la sección 1 lo muestra y el paso se niega (PA002).
--   * El inventario de comparaciones de estado (R13) NO es SQL: ver la nota al final.
begin transaction read only;

-- Las dos proyecciones del paso, la en trabajo y la cerrada del mismo año, se eligen en cada consulta con la misma subconsulta `par`
-- (una transacción `read only` no admite vistas temporales; el SQL Editor no tiene variables de psql).
-- ---------------------------------------------------------------------------------------------------------------------
-- 0. Precondiciones de la migración: la 0055 aplicada, ninguna viva, ninguna foto, ninguna referencia, ningún evento.
-- ---------------------------------------------------------------------------------------------------------------------
select '0. precondiciones' as seccion,
       exists (select 1 from public.migraciones_aplicadas where nombre = '0055_proyeccion_viva') as migracion_0055_aplicada,
       (select count(*) from public.proyecciones where es_viva) as vivas,
       (select count(*) from public.proyecciones where foto_motivo is not null) as fotos,
       (select count(*) from public.proyeccion_fotos_referencia) as referencias,
       (select count(*) from public.proyeccion_eventos) as eventos,
       (select count(*) from public.proyeccion_cambios) as cambios,
       public.flujo_k_prima(null) as k_prima;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estados y conteos de todas las proyecciones (activas o no).
-- ---------------------------------------------------------------------------------------------------------------------
select '1. proyecciones' as seccion, p.id, p.anio_en_curso, p.nombre, p.estado, p.activo, p.hasta_periodo, p.calculado_at,
       p.calculando_desde, p.cerrada_at, p.cerrada_por_nombre, p.copiada_de_id,
       (select count(*) from public.proyeccion_filas f where f.proyeccion_id = p.id) as filas,
       (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = p.id) as registros,
       (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
         where f.proyeccion_id = p.id and a.origen = 'escalada') as escaladas,
       (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = p.id) as tiendas,
       (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = p.id) as crecimientos,
       (select count(*) from public.proyeccion_lotes l where l.proyeccion_id = p.id) as lotes,
       (select count(*) from public.proyeccion_lotes l where l.proyeccion_id = p.id and l.tipo in ('mesa', 'revertir_mesa')) as lotes_mesa
  from public.proyecciones p
 order by p.anio_en_curso, p.created_at;

select '1b. el par del paso' as seccion, t.en_trabajo_id, t.cerrada_id,
       (select count(*) from public.proyecciones where estado = 'en_trabajo' and activo) as en_trabajo_activas,
       (select count(*) from public.proyecciones c, public.proyecciones e
         where e.id = t.en_trabajo_id and c.estado = 'cerrada' and c.activo and c.anio_en_curso = e.anio_en_curso) as cerradas_del_anio
  from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. LA PRECONDICIÓN DEL PASO: huellas de las dos y totales por año de la en trabajo
--    (total = Σ coalesce(decidido, propuesto, 0) de los registros activos de filas activas; la misma cuenta que hace la función).
-- ---------------------------------------------------------------------------------------------------------------------
select '2. huellas y totales' as seccion,
       public.huella_proyeccion(t.en_trabajo_id) as huella_en_trabajo,
       public.huella_proyeccion(t.cerrada_id) as huella_cerrada,
       (select jsonb_object_agg(x.anio::text, x.total) from (
          select a.anio, sum(coalesce(a.decidido, a.propuesto, 0)) as total
            from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
           where f.proyeccion_id = t.en_trabajo_id and f.activo and a.activo group by a.anio) x) as totales_en_trabajo,
       (select jsonb_object_agg(x.anio::text, x.total) from (
          select a.anio, sum(coalesce(a.decidido, a.propuesto, 0)) as total
            from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
           where f.proyeccion_id = t.cerrada_id and f.activo and a.activo group by a.anio) x) as totales_cerrada
  from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t;

-- 2b. El cuerpo `p` de `pasar_a_proyeccion_viva`, listo para copiar (falta solo perfil_id y usuario_nombre de quien lo invoca).
--     Se invoca como DUEÑO (execute revocado a service_role): `select public.pasar_a_proyeccion_viva('<este jsonb>'::jsonb);`
select '2b. cuerpo del paso' as seccion,
       jsonb_build_object(
         'en_trabajo_id', t.en_trabajo_id,
         'cerrada_id', t.cerrada_id,
         'huella_en_trabajo', public.huella_proyeccion(t.en_trabajo_id),
         'huella_cerrada', public.huella_proyeccion(t.cerrada_id),
         'totales_en_trabajo', (select jsonb_object_agg(x.anio::text, x.total) from (
             select a.anio, sum(coalesce(a.decidido, a.propuesto, 0)) as total
               from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
              where f.proyeccion_id = t.en_trabajo_id and f.activo and a.activo group by a.anio) x),
         'perfil_id', null,
         'usuario_nombre', '<nombre de quien invoca>',
         'rol', 'admin',
         'nota', 'Paso a la proyeccion viva (07k), autorizado por Javier sobre el reporte T0') as p
  from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Comparativo cerrada frente a en trabajo por género × mundo × año (lo que cambia en el Flujo el día del paso).
-- ---------------------------------------------------------------------------------------------------------------------
with v as (
  select case when f.proyeccion_id = t.cerrada_id then 'cerrada' else 'en_trabajo' end as cual, g.codigo as genero, m.codigo as mundo,
         a.anio, coalesce(a.decidido, a.propuesto, 0) as u
    from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t
    join public.proyeccion_filas f on f.proyeccion_id in (t.cerrada_id, t.en_trabajo_id) and f.activo
    join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
    join public.genero_mundo_linea gml on gml.id = f.gml_id
    join public.generos g on g.id = gml.genero_id
    join public.mundos m on m.id = gml.mundo_id)
select '3. comparativo' as seccion, genero, mundo, anio,
       sum(u) filter (where cual = 'cerrada') as cerrada,
       sum(u) filter (where cual = 'en_trabajo') as en_trabajo,
       coalesce(sum(u) filter (where cual = 'en_trabajo'), 0) - coalesce(sum(u) filter (where cual = 'cerrada'), 0) as delta,
       round(100.0 * (coalesce(sum(u) filter (where cual = 'en_trabajo'), 0) - coalesce(sum(u) filter (where cual = 'cerrada'), 0))
             / nullif(sum(u) filter (where cual = 'cerrada'), 0), 1) as delta_pct
  from v
 group by rollup (anio, genero, mundo)
 order by anio nulls last, genero nulls first, mundo nulls first;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Peso de una proyección con y sin `historico` (pregunta P3: si conservarlo agrega menos del 30 % por foto, se conserva).
-- ---------------------------------------------------------------------------------------------------------------------
select '4. peso' as seccion, p.nombre, p.estado,
       pg_size_pretty(sum(pg_column_size(f.*))::bigint) as filas_con_historico,
       pg_size_pretty((sum(pg_column_size(f.*)) - coalesce(sum(pg_column_size(f.historico)), 0) + count(*) * 5)::bigint) as filas_sin_historico,
       pg_size_pretty((select sum(pg_column_size(a.*)) from public.proyeccion_fila_anios a join public.proyeccion_filas f2 on f2.id = a.fila_id
                        where f2.proyeccion_id = p.id)::bigint) as registros,
       round(100.0 * coalesce(sum(pg_column_size(f.historico)), 0)
             / nullif((sum(pg_column_size(f.*)) - coalesce(sum(pg_column_size(f.historico)), 0))
                      + (select sum(pg_column_size(a.*)) from public.proyeccion_fila_anios a join public.proyeccion_filas f2 on f2.id = a.fila_id
                          where f2.proyeccion_id = p.id), 0), 1) as historico_agrega_pct
  from public.proyecciones p join public.proyeccion_filas f on f.proyeccion_id = p.id
 where p.id in (select x from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t, lateral (values (t.en_trabajo_id), (t.cerrada_id)) v(x))
 group by p.id, p.nombre, p.estado;

select '4b. tamaño de la base y de las tablas de proyección' as seccion,
       pg_size_pretty(pg_database_size(current_database())) as base,
       pg_size_pretty(pg_total_relation_size('public.proyeccion_filas')) as filas,
       pg_size_pretty(pg_total_relation_size('public.proyeccion_fila_anios')) as registros,
       pg_size_pretty(pg_total_relation_size('public.proyeccion_tiendas')) as tiendas;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Quién cita a cada proyección (aprobaciones de M14, revisiones del seguimiento, decisiones de lámina, IA). Siguen valiendo tras el
--    paso: la cerrada conserva su id (pasa a foto `cerrada_anterior`) y la en trabajo también (pasa a viva).
-- ---------------------------------------------------------------------------------------------------------------------
select '5. citas' as seccion, p.nombre, p.estado,
       (select count(*) from public.aprobaciones_direccion x where x.proyeccion_id = p.id) as aprobaciones,
       (select count(*) from public.aprobaciones_direccion x where x.proyeccion_id = p.id and x.activo) as aprobaciones_activas,
       (select count(*) from public.revisiones_seguimiento x where x.proyeccion_id = p.id) as revisiones,
       (select count(*) from public.decisiones_lamina x where x.proyeccion_id = p.id) as decisiones_lamina,
       (select count(*) from public.ia_corridas x where x.proyeccion_id = p.id) as ia_corridas,
       (select count(*) from public.ia_propuestas_gm x where x.proyeccion_id = p.id) as ia_propuestas
  from public.proyecciones p
 order by p.anio_en_curso, p.created_at;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Salud de la en trabajo (la que pasa a viva sin recalcular).
-- ---------------------------------------------------------------------------------------------------------------------
select '6. salud' as seccion, a.anio,
       count(*) as registros,
       count(*) filter (where a.decidido is null) as sin_decidir,
       count(*) filter (where a.origen = 'escalada') as escaladas,
       count(*) filter (where a.origen = 'manual') as manuales,
       count(*) filter (where a.origen = 'propuesta') as propuesta,
       count(*) filter (where a.meses is not null
                          and (select sum(m) from unnest(a.meses) m) is distinct from coalesce(a.decidido, a.propuesto, 0)) as meses_descuadrados,
       count(*) filter (where coalesce(a.decidido, a.propuesto, 0) < coalesce(a.vendido, 0)) as bajo_vendido,
       count(*) filter (where a.decision_lote_id is not null) as con_lote
  from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t
  join public.proyeccion_filas f on f.proyeccion_id = t.en_trabajo_id and f.activo
  join public.proyeccion_fila_anios a on a.fila_id = f.id and a.activo
 group by rollup (a.anio)
 order by a.anio nulls last;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Archivadas escritas después de archivarse (caminos viejos que escriben en archivadas; ficha §5.1: las archivadas SIN foto_motivo no
--    las protege el trigger). Un registro con updated_at posterior al último cambio de la cabecera es un indicio, no una prueba.
-- ---------------------------------------------------------------------------------------------------------------------
select '7. archivadas escritas' as seccion, p.id, p.nombre, p.updated_at as cabecera_updated_at,
       (select max(a.updated_at) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
         where f.proyeccion_id = p.id) as ultimo_registro,
       (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
         where f.proyeccion_id = p.id and a.updated_at > p.updated_at) as registros_posteriores,
       (select count(*) from public.proyeccion_tiendas x where x.proyeccion_id = p.id and x.updated_at > p.updated_at) as tiendas_posteriores
  from public.proyecciones p
 where p.estado = 'archivada'
 order by p.created_at;

-- La cerrada: lo escrito en ella después de cerrarla (lotes de aprobación posteriores al cierre, registros tocados).
select '7b. cerrada después del cierre' as seccion, c.nombre, c.cerrada_at,
       (select count(*) from public.proyeccion_lotes l where l.proyeccion_id = c.id and l.created_at > c.cerrada_at) as lotes_posteriores,
       (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
         where f.proyeccion_id = c.id and a.updated_at > c.cerrada_at) as registros_posteriores
  from (select (select p.id from public.proyecciones p where p.estado = 'en_trabajo' and p.activo order by p.created_at desc limit 1) as en_trabajo_id,
        (select c.id from public.proyecciones c join public.proyecciones e on e.estado = 'en_trabajo' and e.activo and e.anio_en_curso = c.anio_en_curso
          where c.estado = 'cerrada' and c.activo order by e.created_at desc, c.cerrada_at desc limit 1) as cerrada_id) t join public.proyecciones c on c.id = t.cerrada_id;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Mes de referencia: `flujo_k_prima()` y las cargas publicadas (la referencia que crea el paso es (año, k')).
-- ---------------------------------------------------------------------------------------------------------------------
select '8. cargas' as seccion, c.periodo, c.estado, c.publicada_at, (c.periodo = public.flujo_k_prima(null)) as es_k_prima
  from public.cargas_venta_stock c
 order by c.periodo desc
 limit 6;

select '8b. referencias' as seccion, r.anio_en_curso, r.periodo, r.activo, p.nombre as foto
  from public.proyeccion_fotos_referencia r left join public.proyecciones p on p.id = r.foto_id
 order by r.periodo;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Las funciones que reemplaza la 0055 (md5 del cuerpo; comparar con el reporte de `datos`).
-- ---------------------------------------------------------------------------------------------------------------------
select '9. funciones' as seccion, p.proname, md5(p.prosrc) as md5_cuerpo
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('aplicar_lote_proyeccion', 'devolver_cola_larga', 'aplicar_decision_mesa', 'flujo_huella_base', 'huella_proyeccion',
                     'registrar_aprobacion_direccion', 'flujo_k_prima', 'tomar_foto_proyeccion', 'aprobar_direccion_con_foto',
                     'pasar_a_proyeccion_viva', 'revertir_paso_a_viva')
 order by p.proname;

rollback;

-- ---------------------------------------------------------------------------------------------------------------------
-- NOTA · Inventario de comparaciones de estado (R13). No es SQL: se saca del código, en la raíz del repo:
--   grep -rnE "estado\s*(===|!==)|\.eq\(\"estado\"|\.in\(\"estado\"|estado\s*(=|<>)\s*'" src supabase/migrations --include=*.ts --include=*.tsx --include=*.sql
-- y se clasifica cada aparición en «editable» (sin cambio), «elige proyección» (pasa al resolutor único) o «solo lectura» (sin cambio).
-- ---------------------------------------------------------------------------------------------------------------------
