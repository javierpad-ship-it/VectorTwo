-- Humo SQL de la migración 0055 (M7 · 07k E1, una sola proyección viva):
--   * la migración se aplica DOS veces al empezar (idempotencia) y una TERCERA con la viva y las fotos ya creadas; queda registrada una vez;
--   * estructura: columnas, índices, tablas con RLS y privilegios, funciones (security invoker, search_path vacío, sin `--`, sin SQL
--     dinámico ni `drop`), ningún `check` existente cambió (md5 de sus definiciones), las tres funciones de escritura y `flujo_huella_base`
--     son su versión anterior más SOLO los añadidos de la 0055 (md5 del cuerpo de producción recuperado quitándolos);
--   * inocuidad antes del paso (sin viva: revisión sí, historial no, foto no, la huella del Flujo conserva `cerradas`);
--   * el paso de los datos sobre datos sintéticos que imitan producción (una cerrada con 2 lotes y una en trabajo, 307 filas): cada
--     precondición falla sin cambiar nada (PA001, PA002, PA003, PA004, PA005), el paso y sus poscondiciones, la vuelta (deja las dos filas de
--     `proyecciones` exactamente como estaban), un segundo paso, RV001 y RV002;
--   * triggers e historial: un cambio por registro decidido, escaladas ignoradas, total de tienda, override de %, evento caduco anulado,
--     recálculo sin cambios, revisión una vez por transacción (también en 300 UPDATE en bucle, como `aplicar_decision_mesa`) sin mover
--     `proyecciones.updated_at` y PATCH condicional intacto;
--   * funciones de escritura con `evento_id` (aplicar_lote_proyeccion de punta a punta; devolver_cola_larga y aplicar_decision_mesa rechazan
--     un evento ajeno); LP001 sobre una foto;
--   * guardia (R5: con un mes publicado nuevo, la primera escritura deja antes la foto con el valor anterior; nunca hace fallar la escritura),
--     fotos (R3 idéntica a la viva salvo `historico`, reutilizada, repetida, manual, `tomando_foto` vuelve a '0'), inmutabilidad de fotos en
--     cada tabla y operación, de eventos, cambios y referencias; R1 (una viva, una en trabajo por año);
--   * M14 sobre la viva: foto y aprobación en una transacción, nada si la huella cambió o si `registrar` falla, foto reutilizada.
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. bash scripts/validar-migraciones-local.sh
--   2. bash scripts/correr-humos.sh scripts/humo-0055.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Fixture propio (todo inventado: nada de datos reales de Lukers). TODO va dentro de UNA transacción que termina en `rollback`. Como las
-- banderas de la guardia son «por transacción», `pg_temp.otra_tx()` las borra para simular una transacción nueva.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0055_proyeccion_viva.sql
\i supabase/migrations/0055_proyeccion_viva.sql
\o

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);
create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.estado(q text, como text default null) returns text language plpgsql as $f$
begin
  if como is not null then
    execute format('set local role %I', como);
  end if;
  execute q;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end
$f$;

-- Como `estado`, pero devuelve el sqlstate y el mensaje (para distinguir dos errores con el mismo código).
create or replace function pg_temp.error(q text) returns text language plpgsql as $f$
begin
  execute q;
  return 'ok';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end
$f$;

create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;

create or replace function pg_temp.iso(t timestamptz) returns text language sql as $f$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') $f$;

create or replace function pg_temp.otra_tx() returns void language sql as $f$
  select set_config('vector2.vista_' || replace(p.id::text, '-', ''), '', true) from public.proyecciones p;
  select null::void $f$;

create or replace function pg_temp.rev(p_id uuid) returns bigint language sql as $f$
  select coalesce((select revision from public.proyeccion_revision where proyeccion_id = p_id), 0) $f$;

create or replace function pg_temp.meses_s(total integer) returns integer[] language sql as $f$
  select array_agg(case when i < 12 then total / 12 else total - 11 * (total / 12) end order by i) from generate_series(1, 12) i $f$;

-- Registro (fila_anio) de una proyección por clave y año.
create or replace function pg_temp.a(p_proy uuid, p_clave text, p_anio integer) returns public.proyeccion_fila_anios language sql as $f$
  select a.* from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.proyeccion_id = p_proy and f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.totales(p_proy uuid) returns jsonb language sql as $f$
  select coalesce(jsonb_object_agg(t.anio::text, t.total), '{}'::jsonb)
    from (select a.anio, sum(coalesce(a.decidido, a.propuesto, 0)) as total
            from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
           where f.proyeccion_id = p_proy and f.activo and a.activo group by a.anio) t $f$;

create or replace function pg_temp.conteos(p_proy uuid) returns jsonb language sql as $f$
  select jsonb_build_object(
    'filas', (select count(*) from public.proyeccion_filas where proyeccion_id = p_proy),
    'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = p_proy),
    'tiendas', (select count(*) from public.proyeccion_tiendas where proyeccion_id = p_proy),
    'crecimientos', (select count(*) from public.proyeccion_crecimientos where proyeccion_id = p_proy)) $f$;

-- Evento como lo insertaría el servidor (service_role).
create or replace function pg_temp.evento(p_proy uuid, p_tipo text, p_lote uuid default null) returns uuid language plpgsql as $f$
declare v uuid;
begin
  set local role service_role;
  insert into public.proyeccion_eventos (proyeccion_id, tipo, lote_id, resumen, perfil_id, usuario_nombre, rol)
  values (p_proy, p_tipo, p_lote, '{"humo": 55}'::jsonb, pg_temp.id(55902), 'Planner H55', 'planner')
  returning id into v;
  reset role;
  return v;
end
$f$;

-- Decisión de un registro como la escribe TypeScript (payloadAnioDecision): con su evento, como service_role.
create or replace function pg_temp.decidir(p_proy uuid, p_clave text, p_anio integer, p_valor integer, p_evento uuid,
                                           p_origen text default 'manual') returns void language plpgsql as $f$
begin
  set local role service_role;
  update public.proyeccion_fila_anios a
     set decidido = p_valor, origen = p_origen, propuesta_al_decidir = a.propuesto, decidido_at = now(),
         decidido_por_id = pg_temp.id(55902), decidido_por_nombre = 'Planner H55', meses = pg_temp.meses_s(p_valor), evento_id = p_evento
   where a.id = (pg_temp.a(p_proy, p_clave, p_anio)).id;
  reset role;
end
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0055 registrada una sola vez en migraciones_aplicadas',
    (select count(*) from public.migraciones_aplicadas where nombre = '0055_proyeccion_viva') = 1),
  ('proyecciones: es_viva y calculo_incompleto boolean not null default false; foto_motivo, foto_de_id, foto_huella, foto_tomada_at, foto_por_id y foto_por_nombre nulas sin default',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'proyecciones'
       and column_name in ('es_viva', 'calculo_incompleto') and data_type = 'boolean' and is_nullable = 'NO' and column_default = 'false') = 2
    and (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'proyecciones'
       and column_name in ('foto_motivo', 'foto_de_id', 'foto_huella', 'foto_tomada_at', 'foto_por_id', 'foto_por_nombre')
       and is_nullable = 'YES' and column_default is null) = 6),
  ('indice unico parcial proyecciones_viva_uniq (where es_viva) e indices de foto',
    exists (select 1 from pg_indexes where indexname = 'proyecciones_viva_uniq' and indexdef like 'CREATE UNIQUE INDEX%WHERE es_viva')
    and exists (select 1 from pg_indexes where indexname = 'proyecciones_foto_de_huella_idx' and indexdef like '%(foto_de_id, foto_huella)%')
    and exists (select 1 from pg_indexes where indexname = 'proyecciones_foto_por_id_idx')),
  ('evento_id en proyeccion_fila_anios y proyeccion_tiendas (FK no action a proyeccion_eventos, con indice) y foto_id en aprobaciones_direccion (FK restrict, default de la bandera)',
    (select count(*) from pg_constraint where conname in ('proyeccion_fila_anios_evento_id_fkey', 'proyeccion_tiendas_evento_id_fkey')
       and confrelid = 'public.proyeccion_eventos'::regclass and confdeltype = 'a') = 2
    and exists (select 1 from pg_indexes where indexname = 'proyeccion_fila_anios_evento_id_idx')
    and exists (select 1 from pg_indexes where indexname = 'proyeccion_tiendas_evento_id_idx')
    and exists (select 1 from pg_constraint where conname = 'aprobaciones_direccion_foto_id_fkey' and confdeltype = 'r')
    and (select column_default from information_schema.columns where table_name = 'aprobaciones_direccion' and column_name = 'foto_id')
        like '%current_setting(''vector2.aprobacion_foto_id''%'),
  ('tablas nuevas con RLS activo y sin politicas',
    (select count(*) from pg_class where oid in ('public.proyeccion_eventos'::regclass, 'public.proyeccion_cambios'::regclass,
       'public.proyeccion_fotos_referencia'::regclass, 'public.proyeccion_revision'::regclass) and relrowsecurity) = 4
    and (select count(*) from pg_policies where schemaname = 'public'
           and tablename in ('proyeccion_eventos', 'proyeccion_cambios', 'proyeccion_fotos_referencia', 'proyeccion_revision')) = 0),
  ('privilegios: eventos, cambios y referencias solo select+insert para service_role; revision select+insert+update; anon y authenticated nada',
    (select bool_and(has_table_privilege('service_role', t, 'select') and has_table_privilege('service_role', t, 'insert')
                     and not has_table_privilege('service_role', t, 'update') and not has_table_privilege('service_role', t, 'delete')
                     and not has_table_privilege('service_role', t, 'truncate')
                     and not has_table_privilege('anon', t, 'select') and not has_table_privilege('authenticated', t, 'select'))
       from unnest(array['public.proyeccion_eventos', 'public.proyeccion_cambios', 'public.proyeccion_fotos_referencia']) t)
    and has_table_privilege('service_role', 'public.proyeccion_revision', 'update')
    and not has_table_privilege('service_role', 'public.proyeccion_revision', 'delete')
    and not has_table_privilege('anon', 'public.proyeccion_revision', 'select')),
  ('funciones nuevas y reemplazadas: security invoker, search_path vacio, sin -- ni execute dinamico ni drop en el cuerpo',
    (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname in ('tomar_foto_proyeccion', 'aprobar_direccion_con_foto', 'pasar_a_proyeccion_viva', 'revertir_paso_a_viva',
                         'tg_proyeccion_foto_inmutable', 'tg_proyeccion_hija_guardia', 'tg_proyeccion_cambios',
                         'tg_proyeccion_historial_inmutable', 'tg_proyeccion_fotos_sin_vaciado', 'flujo_huella_base')
       and not p.prosecdef and p.prosrc not like '%--%' and p.prosrc !~* '\mexecute\M' and p.prosrc !~* '\mdrop\M'
       and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))) = 10),
  ('execute: tomar_foto_proyeccion y aprobar_direccion_con_foto solo service_role; pasar_a_proyeccion_viva y revertir_paso_a_viva NI service_role',
    (select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                     and not has_function_privilege('authenticated', f, 'execute'))
       from unnest(array['public.tomar_foto_proyeccion(jsonb)', 'public.aprobar_direccion_con_foto(jsonb)']) f)
    and (select bool_and(not has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                         and not has_function_privilege('authenticated', f, 'execute'))
       from unnest(array['public.pasar_a_proyeccion_viva(jsonb)', 'public.revertir_paso_a_viva(jsonb)']) f)),
  ('ningun check ni FK existente cambio (md5 de las definiciones previas en las seis tablas tocadas = el de la base sin 0055)',
    (select md5(string_agg(c.conrelid::regclass::text || '.' || c.conname || ':' || pg_get_constraintdef(c.oid), ';'
                           order by c.conrelid::regclass::text, c.conname))
       from pg_constraint c
      where c.conrelid in ('public.proyecciones'::regclass, 'public.proyeccion_filas'::regclass, 'public.proyeccion_fila_anios'::regclass,
                           'public.proyeccion_tiendas'::regclass, 'public.proyeccion_crecimientos'::regclass,
                           'public.aprobaciones_direccion'::regclass)
        and c.conname not in ('proyecciones_es_viva_check', 'proyecciones_foto_motivo_check', 'proyecciones_foto_estado_check',
                              'proyecciones_foto_de_id_fkey', 'proyecciones_foto_huella_check', 'proyecciones_foto_por_id_fkey',
                              'proyecciones_foto_por_nombre_len_check', 'proyecciones_foto_campos_check',
                              'proyeccion_fila_anios_evento_id_fkey', 'proyeccion_tiendas_evento_id_fkey',
                              'aprobaciones_direccion_foto_id_fkey')) = '7a39a76bb443f405d5d138717c8004b8'),
  ('las tres funciones de escritura: quitando SOLO los anadidos de 0055 queda el cuerpo de produccion (md5 de 0031, 0043 y 0053)',
    (select bool_and(md5(regexp_replace(regexp_replace(replace(p.prosrc, E'\n  v_evento uuid;', ''),
               E'\n  v_evento := nullif.*?errcode = ''(LP|DC|MD)0[0-9][0-9]'';\n  end if;', ''), E',\n +evento_id = v_evento', '', 'g'))
             = case p.proname when 'aplicar_lote_proyeccion' then '218ec393889cba8215588c103b5f0ebe'
                              when 'devolver_cola_larga' then 'b86766b81506996ae3d4fc342ee531bf'
                              else 'b41165540100e47582dafabef3fc3214' end)
       from pg_proc p where p.pronamespace = 'public'::regnamespace
        and p.proname in ('aplicar_lote_proyeccion', 'devolver_cola_larga', 'aplicar_decision_mesa'))
    and (select count(*) from pg_proc p where p.proname in ('aplicar_lote_proyeccion', 'devolver_cola_larga')
           and (length(p.prosrc) - length(replace(p.prosrc, 'evento_id = v_evento', ''))) / length('evento_id = v_evento') = 1) = 2
    and (select (length(p.prosrc) - length(replace(p.prosrc, 'evento_id = v_evento', ''))) / length('evento_id = v_evento')
           from pg_proc p where p.proname = 'aplicar_decision_mesa') = 2),
  ('flujo_huella_base: quitando SOLO el bloque proyeccion_compras queda el cuerpo de la 0025 (md5) y conserva cerradas',
    (select md5(regexp_replace(prosrc, E'    ''proyeccion_compras'', jsonb_build_object\\(.*?flujo_k_prima\\(null\\)\\)\n    \\),\n', ''))
       from pg_proc where proname = 'flujo_huella_base') = '6b2eb0712dff2d040c728e52f71ca4e1'
    and public.flujo_huella_base() ? 'cerradas'),
  ('registrar_aprobacion_direccion, huella_proyeccion y flujo_k_prima no cambiaron (md5)',
    (select md5(prosrc) from pg_proc where proname = 'registrar_aprobacion_direccion') = '5a4c441e64ef611bb82740fbe39b0290'
    and (select md5(prosrc) from pg_proc where proname = 'huella_proyeccion') = 'dd13900f7086596ecabdcf5e412f9d26'
    and (select md5(prosrc) from pg_proc where proname = 'flujo_k_prima') = '7d584bd9ef6d71e02ef2aeec50514c87'),
  ('R12: el paso y su vuelta no nombran tablas de venta ni cargas (prueba estatica sobre el cuerpo)',
    (select bool_and(p.prosrc !~* '(venta_stock|cargas_venta|venta_mensual)') from pg_proc p
      where p.proname in ('pasar_a_proyeccion_viva', 'revertir_paso_a_viva'))),
  ('triggers: foto_inmutable, guardia_proyeccion en las cuatro hijas (antes que set_updated_at), historial_cambios con when, inmutables y sin vaciado',
    (select count(*) from pg_trigger where not tgisinternal and tgname = 'guardia_proyeccion'
       and tgrelid in ('public.proyeccion_filas'::regclass, 'public.proyeccion_fila_anios'::regclass, 'public.proyeccion_tiendas'::regclass,
                       'public.proyeccion_crecimientos'::regclass)) = 4
    and 'guardia_proyeccion' < 'set_updated_at' and 'foto_inmutable' < 'set_updated_at'
    and (select count(*) from pg_trigger where not tgisinternal and tgname = 'historial_cambios' and tgqual is not null) = 2
    and (select count(*) from pg_trigger where not tgisinternal and tgname = 'fotos_sin_vaciado') = 5
    and (select count(*) from pg_trigger where not tgisinternal and tgname in ('historial_inmutable', 'historial_sin_vaciado')) = 6);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Fixture: imita producción en pequeño. Y = 2026. Una cerrada «Proyección 2026–2027» (cerrada el 7-nov, con 2 lotes) y una en
--    trabajo «(seguimiento sep)» sin lotes; 6 filas base y de tienda + 300 filas de relleno (para la tanda masiva); escaladas en la
--    tienda nueva. Cargas publicadas sep y oct de 2026: k' = 2026-10 (más adelante se publica nov).
-- ---------------------------------------------------------------------------------------------------------------------
insert into generos (codigo, nombre) values ('H55G', 'GENERO H55');
insert into mundos (codigo, nombre) values ('H55M', 'MUNDO H55');
insert into lineas (codigo, nombre, temporada) values ('H55L1', 'LINEA 1 H55', 'Todo el año'), ('H55L2', 'LINEA 2 H55', 'Todo el año');
insert into genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion)
select pg_temp.id(v.n), g.id, mu.id, l.id, 'GML'
  from (values (55301, 'H55L1'), (55302, 'H55L2')) as v(n, lin)
  join lineas l on l.codigo = v.lin cross join generos g cross join mundos mu where g.codigo = 'H55G' and mu.codigo = 'H55M';
insert into agrupaciones_marca (id, codigo, nombre) values (pg_temp.id(55311), 'H55REC', 'RECONOCIDO H55'), (pg_temp.id(55312), 'H55VAL', 'VALOR H55');
insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values (pg_temp.id(55321), 'H55T1', 'TIENDA NUEVA H55', 'Tienda', date '2027-03-15');
insert into auth.users (id, email) values (pg_temp.id(55901), 'admin-h55@ejemplo.test'), (pg_temp.id(55902), 'planner-h55@ejemplo.test');
insert into perfiles (id, email, nombre, rol) values
  (pg_temp.id(55901), 'admin-h55@ejemplo.test', 'Admin H55', 'admin'),
  (pg_temp.id(55902), 'planner-h55@ejemplo.test', 'Planner H55', 'planner');
insert into cargas_venta_stock (periodo, estado, publicada_at) values
  (date '2026-09-01', 'publicada', timestamptz '2026-10-10 12:00+00'), (date '2026-10-01', 'publicada', timestamptz '2026-12-05 12:00+00');

insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values
  (pg_temp.id(55401), 2026, 'Proyección 2026–2027', date '2026-09-01', '{"bloques": {}}'::jsonb, '{"version_metodo": 5}'::jsonb,
   timestamptz '2026-11-07 20:00:00.111111+00'),
  (pg_temp.id(55402), 2026, 'Proyección 2026–2027 (seguimiento sep)', date '2026-09-01', '{"bloques": {}}'::jsonb,
   '{"version_metodo": 5}'::jsonb, timestamptz '2026-12-01 09:00:00.555555+00');

-- Lotes de la cerrada (los 7 de producción, aquí 2).
insert into proyeccion_lotes (id, confirmacion_id, proyeccion_id, tipo, anio, huella_cuerpo, calculado_at_proyeccion, resumen, usuario_nombre)
values (pg_temp.id(55501), gen_random_uuid(), pg_temp.id(55401), 'aprobar', 2026, md5('l1') || md5('h55'), now(), '{}'::jsonb, 'Planner H55'),
       (pg_temp.id(55502), gen_random_uuid(), pg_temp.id(55401), 'aprobar', 2026, md5('l2') || md5('h55'), now(), '{}'::jsonb, 'Planner H55');

insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico)
select pr.id, pg_temp.id(v.g), pg_temp.id(v.am), case when v.t then pg_temp.id(55321) end, v.clave, 'GML',
       jsonb_build_object('serie', jsonb_build_array(10, 20, 30, 40), 'clave', v.clave)
  from (values ('H55-B1', 55301, 55311, false), ('H55-B2', 55301, 55312, false), ('H55-B3', 55302, 55311, false),
               ('H55-B4', 55302, 55312, false), ('H55-B5', 55301, 55312, false), ('H55-T-1', 55301, 55311, true), ('H55-T-2', 55302, 55312, true)) as v(clave, g, am, t)
  cross join (values (pg_temp.id(55401)), (pg_temp.id(55402))) as pr(id);
insert into proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico)
select pr.id, pg_temp.id(55301 + (i % 2)), pg_temp.id(55311 + (i % 2)), 'H55-M-' || lpad(i::text, 3, '0'), 'GML', '{"serie": [1, 2, 3]}'::jsonb
  from generate_series(1, 300) i cross join (values (pg_temp.id(55401)), (pg_temp.id(55402))) as pr(id);

-- Registros. En la en trabajo (E): B1/2027 manual 520, B2/2027 propuesta 600, B3 y B4 sin decidir, T-1 y T-2 escaladas, relleno sin
-- decidir. En la cerrada (C): B1/2027 y B2/2027 decididos por los lotes L1 y L2, el resto igual sin decidir.
insert into proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, meses, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, decision_lote_id)
select f.id, v.anio, v.bloque, v.sub, v.vend, v.prop, 'avance', pg_temp.meses_s(coalesce(v.dec, v.prop)), v.dec, v.ori,
       case when v.dec is not null then v.prop end, case when v.dec is not null then timestamptz '2026-11-05 10:00+00' end,
       case when v.dec is not null then pg_temp.id(55902) end, case when v.dec is not null then 'Planner H55' end, v.lote
  from proyeccion_filas f
  join (values
    (55402, 'H55-B1', 2026, 'mismas', null, 100, 400, null::int, null, null::uuid),
    (55402, 'H55-B1', 2027, 'mismas', null, 0, 500, 520, 'manual', null),
    (55402, 'H55-B2', 2027, 'mismas', null, 0, 600, 600, 'propuesta', null),
    (55402, 'H55-B3', 2027, 'mismas', null, 0, 700, null, null, null),
    (55402, 'H55-B4', 2026, 'mismas', null, 50, 300, null, null, null),
    (55402, 'H55-B5', 2026, 'mismas', null, 20, 200, null, null, null),
    (55402, 'H55-T-1', 2027, 'nuevas', 'aperturas', 0, 60, 70, 'escalada', null),
    (55402, 'H55-T-2', 2027, 'nuevas', 'aperturas', 0, 240, 250, 'escalada', null),
    (55401, 'H55-B1', 2026, 'mismas', null, 100, 400, null, null, null),
    (55401, 'H55-B1', 2027, 'mismas', null, 0, 500, 500, 'propuesta', pg_temp.id(55501)),
    (55401, 'H55-B2', 2027, 'mismas', null, 0, 600, 600, 'propuesta', pg_temp.id(55502)),
    (55401, 'H55-B3', 2027, 'mismas', null, 0, 700, null, null, null),
    (55401, 'H55-B4', 2026, 'mismas', null, 50, 300, null, null, null),
    (55401, 'H55-B5', 2026, 'mismas', null, 20, 200, null, null, null),
    (55401, 'H55-T-1', 2027, 'nuevas', 'aperturas', 0, 60, 60, 'escalada', null),
    (55401, 'H55-T-2', 2027, 'nuevas', 'aperturas', 0, 240, 240, 'escalada', null)
  ) as v(proy, clave, anio, bloque, sub, vend, prop, dec, ori, lote) on f.proyeccion_id = pg_temp.id(v.proy) and f.clave = v.clave;
insert into proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses)
select f.id, 2027, 'mismas', 0, 100 + substr(f.clave, 7)::integer, 'avance', pg_temp.meses_s(100 + substr(f.clave, 7)::integer)
  from proyeccion_filas f where f.clave like 'H55-M-%';

insert into proyeccion_tiendas (id, proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, propuesto, decidido, origen,
    propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre)
values (pg_temp.id(55601), pg_temp.id(55402), pg_temp.id(55321), 2027, 'nuevas', 'aperturas', date '2027-03-15', 300, 320, 'manual', 300,
        timestamptz '2026-11-05 10:00+00', pg_temp.id(55902), 'Planner H55'),
       (pg_temp.id(55602), pg_temp.id(55401), pg_temp.id(55321), 2027, 'nuevas', 'aperturas', date '2027-03-15', 300, null, null, null,
        null, null, null);
insert into proyeccion_crecimientos (proyeccion_id, genero_id, mundo_id, pct, perfil_id, usuario_nombre)
select pr.id, g.id, mu.id, 5, pg_temp.id(55902), 'Planner H55'
  from generos g cross join mundos mu cross join (values (pg_temp.id(55401)), (pg_temp.id(55402))) as pr(id)
 where g.codigo = 'H55G' and mu.codigo = 'H55M';

update proyecciones set estado = 'cerrada', cerrada_at = timestamptz '2026-11-07 22:15:45.749+00', cerrada_por_id = pg_temp.id(55901),
       cerrada_por_nombre = 'Admin H55' where id = pg_temp.id(55401);

insert into r (caso, ok) values
  ('fixture: 307 filas y 308 registros por proyeccion, 2 lotes en la cerrada, la en trabajo sin lotes; k prima = 2026-10',
    pg_temp.conteos(pg_temp.id(55401)) = '{"filas": 307, "registros": 308, "tiendas": 1, "crecimientos": 1}'::jsonb
    and pg_temp.conteos(pg_temp.id(55402)) = '{"filas": 307, "registros": 308, "tiendas": 1, "crecimientos": 1}'::jsonb
    and (select count(*) from proyeccion_lotes where proyeccion_id = pg_temp.id(55401)) = 2
    and public.flujo_k_prima(null) = date '2026-10-01');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Inocuidad antes del paso (ninguna viva): la revisión sube, el historial y la guardia no actúan, la huella del Flujo conserva cerradas
-- ---------------------------------------------------------------------------------------------------------------------
select pg_temp.otra_tx();
insert into res values ('rev_fixture', to_jsonb(pg_temp.rev(pg_temp.id(55402))));
insert into res values ('upd_E_antes', to_jsonb((select updated_at from proyecciones where id = pg_temp.id(55402))));
select pg_temp.decidir(pg_temp.id(55402), 'H55-B3', 2027, 710, null);
select pg_temp.decidir(pg_temp.id(55402), 'H55-B3', 2027, 700, null, 'propuesta');
insert into r (caso, ok) values
  ('sin viva: dos decisiones en la en trabajo suben su revision UNA vez y no dejan cambios, fotos, referencias ni eventos',
    pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev_fixture') + 1
    and (select count(*) from proyeccion_cambios) = 0
    and (select count(*) from proyecciones where foto_motivo is not null or es_viva) = 0
    and (select count(*) from proyeccion_fotos_referencia) = 0 and (select count(*) from proyeccion_eventos) = 0),
  ('sin viva: la decision no movio proyecciones.updated_at (R10)',
    (select to_jsonb(updated_at) from proyecciones where id = pg_temp.id(55402)) = (select v from res where k = 'upd_E_antes')),
  ('sin viva: flujo_huella_base conserva cerradas (la cerrada) y proyeccion_compras es { viva: null, foto_referencia: null }',
    public.flujo_huella_base() -> 'cerradas' -> 0 ->> 'id' = pg_temp.id(55401)::text
    and public.flujo_huella_base() -> 'proyeccion_compras' = '{"viva": null, "foto_referencia": null}'::jsonb),
  ('sin viva: tomar_foto_proyeccion responde FT002 no_es_viva',
    pg_temp.estado($q$select public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual', 'nombre', 'x'))$q$) = 'FT002');

-- Lo que vería Javier en T0 (las precondiciones del paso).
insert into res values
  ('t0', jsonb_build_object('h_et', public.huella_proyeccion(pg_temp.id(55402)), 'h_ce', public.huella_proyeccion(pg_temp.id(55401)),
                            'tot', pg_temp.totales(pg_temp.id(55402)))),
  ('filas_antes', (select jsonb_agg(to_jsonb(p) - 'updated_at' order by p.id) from proyecciones p));
-- (antes del paso solo existen las dos proyecciones del fixture)

create or replace function pg_temp.p_paso(p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('en_trabajo_id', pg_temp.id(55402), 'cerrada_id', pg_temp.id(55401),
           'huella_en_trabajo', (select v ->> 'h_et' from res where k = 't0'), 'huella_cerrada', (select v ->> 'h_ce' from res where k = 't0'),
           'totales_en_trabajo', (select v -> 'tot' from res where k = 't0'), 'perfil_id', pg_temp.id(55901), 'usuario_nombre', 'Coordinador H55',
           'rol', 'admin') || p_extra $f$;

create or replace function pg_temp.sin_cambios_del_paso() returns boolean language sql as $f$
  select (select jsonb_agg(to_jsonb(p) - 'updated_at' order by p.id) from proyecciones p) = (select v from res where k = 'filas_antes')
     and (select count(*) from proyeccion_fotos_referencia) = 0
     and (select count(*) from proyeccion_eventos where tipo = 'paso_a_viva') = 0 $f$;

insert into r (caso, ok) values
  ('T0: totales de la en trabajo por anio (vigente = coalesce(decidido, propuesto)) = 900 en 2026 y 2 140 + relleno en 2027',
    (select v -> 'tot' from res where k = 't0') = jsonb_build_object('2026', 900, '2027', 520 + 600 + 700 + 70 + 250 + (select sum(100 + i) from generate_series(1, 300) i)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. El paso de los datos: cada precondición falla SIN cambiar nada; luego el paso y sus poscondiciones
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('PA001: sin usuario_nombre, sin huellas o con un id que no es uuid',
    pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso() - 'usuario_nombre')$q$) = 'PA001'
    and pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso() - 'huella_cerrada')$q$) = 'PA001'
    and pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso('{"cerrada_id": "no-uuid"}'))$q$) = 'PA001'
    and pg_temp.sin_cambios_del_paso()),
  ('PA002: ids cruzados (la cerrada como en trabajo); PA001 si es la misma dos veces',
    pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso(jsonb_build_object('en_trabajo_id', pg_temp.id(55401), 'cerrada_id', pg_temp.id(55402))))$q$) = 'PA002'
    and pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso(jsonb_build_object('cerrada_id', pg_temp.id(55402))))$q$) = 'PA001'
    and pg_temp.sin_cambios_del_paso()),
  ('PA002: con otra proyeccion en trabajo (aunque sea de otro anio) no pasa',
    pg_temp.estado($q$
      do $d$ begin
        insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros) values (2027, 'OTRA H55', date '2027-01-01', '{}'::jsonb);
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA002'
    and pg_temp.sin_cambios_del_paso()),
  ('PA005 cambio_desde_el_reporte: huella de la en trabajo, huella de la cerrada o totales distintos de T0',
    pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso('{"huella_en_trabajo": "00000000000000000000000000000000"}'))$q$) = 'PA005'
    and pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso('{"huella_cerrada": "00000000000000000000000000000000"}'))$q$) = 'PA005'
    and pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso(jsonb_build_object('totales_en_trabajo', jsonb_build_object('2026', 1, '2027', 2))))$q$) = 'PA005'
    and pg_temp.sin_cambios_del_paso()),
  ('PA005: Javier decidio una fila despues de T0 -> el paso se niega (y nada cambia)',
    pg_temp.estado($q$
      do $d$ begin
        perform pg_temp.decidir(pg_temp.id(55402), 'H55-B3', 2027, 777, null);
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA005'
    and pg_temp.sin_cambios_del_paso()),
  ('PA004: con un calculo en curso o incompleto en la en trabajo',
    pg_temp.estado($q$
      do $d$ begin
        update public.proyecciones set calculando_desde = now() where id = pg_temp.id(55402);
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA004'
    and pg_temp.estado($q$
      do $d$ begin
        update public.proyecciones set calculo_incompleto = true where id = pg_temp.id(55402);
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA004'
    and pg_temp.sin_cambios_del_paso()),
  ('PA003: con una foto cierre_anio (hubo un cambio de anio) no pasa',
    pg_temp.estado($q$
      do $d$ begin
        perform set_config('vector2.tomando_foto', '1', true);
        insert into public.proyecciones (anio_en_curso, nombre, estado, hasta_periodo, parametros, foto_motivo, foto_huella, foto_tomada_at, foto_por_nombre)
        values (2025, 'Cierre H55', 'archivada', date '2025-12-01', '{}'::jsonb, 'cierre_anio', md5('c'), now(), 'Automática');
        perform set_config('vector2.tomando_foto', '0', true);
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA003'
    and pg_temp.sin_cambios_del_paso()),
  ('PA004: sin ningun mes publicado (flujo_k_prima nulo)',
    pg_temp.estado($q$
      do $d$ begin
        update public.cargas_venta_stock set estado = 'reemplazada' where periodo >= date '2026-09-01';
        perform public.pasar_a_proyeccion_viva(pg_temp.p_paso());
      end $d$ $q$) = 'PA004'
    and pg_temp.sin_cambios_del_paso() and public.flujo_k_prima(null) = date '2026-10-01');

-- El paso.
insert into res values ('paso1', public.pasar_a_proyeccion_viva(pg_temp.p_paso('{"nota": "humo 55"}')));
insert into r (caso, ok) values
  ('paso: la en trabajo es la viva, conserva su id y sus decisiones y se llama «Proyección 2026–2027»',
    (select es_viva and estado = 'en_trabajo' and nombre = 'Proyección 2026–2027' from proyecciones where id = pg_temp.id(55402))
    and (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2027)).decidido = 520
    and (select v ->> 'viva_id' from res where k = 'paso1') = pg_temp.id(55402)::text),
  ('paso: la cerrada es foto cerrada_anterior «Cerrada del 7-nov (hasta sep-26)» con su huella, cerrada_at, cerrada_por y sus 2 lotes',
    (select estado = 'archivada' and foto_motivo = 'cerrada_anterior' and nombre = 'Cerrada del 7-nov (hasta sep-26)'
            and foto_huella = (select v ->> 'h_ce' from res where k = 't0') and foto_tomada_at = cerrada_at
            and foto_por_id = pg_temp.id(55901) and foto_por_nombre = 'Admin H55' and foto_de_id is null and not es_viva
            and cerrada_at = timestamptz '2026-11-07 22:15:45.749+00'
       from proyecciones where id = pg_temp.id(55401))
    and (select count(*) from proyeccion_lotes where proyeccion_id = pg_temp.id(55401)) = 2),
  ('paso: referencia (2026, 2026-10 = k prima) -> la ex-cerrada; indice proyecciones_en_trabajo_anio_uniq creado; evento paso_a_viva',
    (select foto_id from proyeccion_fotos_referencia where anio_en_curso = 2026 and periodo = date '2026-10-01' and activo) = pg_temp.id(55401)
    and exists (select 1 from pg_indexes where indexname = 'proyecciones_en_trabajo_anio_uniq' and indexdef like 'CREATE UNIQUE INDEX%WHERE (estado = ''en_trabajo''::text)')
    and (select count(*) from proyeccion_eventos where tipo = 'paso_a_viva' and proyeccion_id = pg_temp.id(55402)
           and foto_id = pg_temp.id(55401) and resumen ->> 'accion' = 'pasar' and rol = 'admin' and nota = 'humo 55') = 1),
  ('paso: poscondiciones (una viva, cero cerradas, conteos, huellas y totales sin cambio)',
    (select count(*) from proyecciones where es_viva) = 1 and (select count(*) from proyecciones where estado = 'cerrada') = 0
    and pg_temp.conteos(pg_temp.id(55401)) = '{"filas": 307, "registros": 308, "tiendas": 1, "crecimientos": 1}'::jsonb
    and pg_temp.conteos(pg_temp.id(55402)) = '{"filas": 307, "registros": 308, "tiendas": 1, "crecimientos": 1}'::jsonb
    and public.huella_proyeccion(pg_temp.id(55402)) = (select v ->> 'h_et' from res where k = 't0')
    and public.huella_proyeccion(pg_temp.id(55401)) = (select v ->> 'h_ce' from res where k = 't0')
    and pg_temp.totales(pg_temp.id(55402)) = (select v -> 'tot' from res where k = 't0')),
  ('paso: el paso no toco filas, registros ni tiendas (ni el historial ni la revision: no hay cambios y la revision no se movio)',
    (select count(*) from proyeccion_cambios) = 0 and pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev_fixture') + 1),
  ('paso repetido: PA002 (la cerrada ya no es cerrada); PA003 si hay una viva o una foto cerrada_anterior o cierre_anio',
    pg_temp.estado($q$select public.pasar_a_proyeccion_viva(pg_temp.p_paso())$q$) = 'PA002'),
  ('flujo_huella_base tras el paso: viva = la en trabajo (su revision, sin calculo), foto_referencia = la ex-cerrada, cerradas vacia',
    public.flujo_huella_base() -> 'proyeccion_compras' = jsonb_build_object(
      'viva', jsonb_build_object('id', pg_temp.id(55402), 'anio_en_curso', 2026, 'revision', pg_temp.rev(pg_temp.id(55402)),
                                 'updated_at', (select x.updated_at from public.proyecciones x where x.id = pg_temp.id(55402)), 'calculando', false, 'calculo_incompleto', false),
      'foto_referencia', jsonb_build_object('id', pg_temp.id(55401)))
    and public.flujo_huella_base() -> 'cerradas' = '[]'::jsonb),
  ('la ex-cerrada es inmutable (foto) y la viva no se elimina',
    pg_temp.estado(format('update public.proyecciones set nota = %L where id = %L', 'x', pg_temp.id(55401))) = '23001'
    and pg_temp.estado(format('delete from public.proyecciones where id = %L', pg_temp.id(55402))) = '23001'
    and pg_temp.estado(format('delete from public.proyecciones where id = %L', pg_temp.id(55401))) = '23001');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. La vuelta deja las dos proyecciones EXACTAMENTE como estaban (una foto manual tomada entre medio queda como archivada inofensiva y
--    no impide volver a pasar); luego un segundo paso
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('f_entre', public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual',
  'nombre', 'Entre el paso y la vuelta', 'usuario_nombre', 'Planner H55', 'rol', 'planner')));
create or replace function pg_temp.p_vuelta() returns jsonb language sql as $f$
  select jsonb_build_object('viva_id', pg_temp.id(55402), 'cerrada_id', pg_temp.id(55401), 'perfil_id', pg_temp.id(55901),
           'usuario_nombre', 'Coordinador H55', 'rol', 'admin') $f$;

insert into r (caso, ok) values
  ('RV002: la vuelta con ids cruzados o sin usuario',
    pg_temp.estado($q$select public.revertir_paso_a_viva(jsonb_build_object('viva_id', pg_temp.id(55401), 'cerrada_id', pg_temp.id(55402), 'usuario_nombre', 'x'))$q$) = 'RV002'
    and pg_temp.estado($q$select public.revertir_paso_a_viva(pg_temp.p_vuelta() - 'usuario_nombre')$q$) = 'RV002');
insert into res values ('vuelta1', public.revertir_paso_a_viva(pg_temp.p_vuelta()));
insert into r (caso, ok) values
  ('vuelta: las dos filas de proyecciones quedan como antes del paso (estado, nombre, metadatos de foto en null, es_viva false)',
    (select jsonb_agg(to_jsonb(p) - 'updated_at' order by p.id) from proyecciones p where p.id in (pg_temp.id(55401), pg_temp.id(55402)))
      = (select v from res where k = 'filas_antes')),
  ('vuelta: la foto manual tomada despues del paso queda como archivada con foto_motivo (inmutable), sin referencia',
    (select estado = 'archivada' and foto_motivo = 'manual' from proyecciones where id = ((select v ->> 'foto_id' from res where k = 'f_entre'))::uuid)),
  ('vuelta: la referencia queda activo = false (no se borra), ninguna viva, el indice en_trabajo_anio_uniq queda, huellas y conteos intactos',
    (select count(*) from proyeccion_fotos_referencia where activo) = 0 and (select count(*) from proyeccion_fotos_referencia) = 1
    and (select count(*) from proyecciones where es_viva) = 0
    and exists (select 1 from pg_indexes where indexname = 'proyecciones_en_trabajo_anio_uniq')
    and public.huella_proyeccion(pg_temp.id(55402)) = (select v ->> 'h_et' from res where k = 't0')
    and public.huella_proyeccion(pg_temp.id(55401)) = (select v ->> 'h_ce' from res where k = 't0')
    and (select v -> 'conteos' from res where k = 'vuelta1') ->> pg_temp.id(55402)::text = pg_temp.conteos(pg_temp.id(55402))::text),
  ('vuelta: evento paso_a_viva con accion revertir que cita al paso; repetirla da RV002 (ya no hay viva)',
    (select count(*) from proyeccion_eventos where tipo = 'paso_a_viva' and resumen ->> 'accion' = 'revertir'
       and resumen ->> 'revierte_evento_id' = (select id::text from proyeccion_eventos where resumen ->> 'accion' = 'pasar')) = 1
    and pg_temp.estado($q$select public.revertir_paso_a_viva(pg_temp.p_vuelta())$q$) = 'RV002'),
  ('vuelta: la cerrada restaurada vuelve a ser inmutable solo por la regla de siempre (no es foto: se puede tocar)',
    pg_temp.estado(format('update public.proyecciones set nota = %L where id = %L', 'nota h55', pg_temp.id(55401))) = 'ok');
update proyecciones set nota = null where id = pg_temp.id(55401);

-- Segundo paso (la referencia vieja inactiva no estorba: el único es parcial).
insert into res values ('paso2', public.pasar_a_proyeccion_viva(pg_temp.p_paso()));
insert into r (caso, ok) values
  ('segundo paso: viva de nuevo y una sola referencia activa (2026, 2026-10)',
    (select es_viva from proyecciones where id = pg_temp.id(55402))
    and (select count(*) from proyeccion_fotos_referencia where activo) = 1
    and (select count(*) from proyeccion_fotos_referencia) = 2);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Triggers e historial sobre la viva
-- ---------------------------------------------------------------------------------------------------------------------
select pg_temp.otra_tx();
insert into res values ('ev1', to_jsonb(pg_temp.evento(pg_temp.id(55402), 'decision')));
insert into res values ('rev0', to_jsonb(pg_temp.rev(pg_temp.id(55402))));
insert into res values ('upd_viva', (select to_jsonb(updated_at) from proyecciones where id = pg_temp.id(55402)));
select pg_temp.decidir(pg_temp.id(55402), 'H55-B3', 2027, 750, (select (v #>> '{}')::uuid from res where k = 'ev1'));
insert into r (caso, ok) values
  ('decision en la viva: un cambio con antes (700 propuesta, de la seccion 3) y despues (750 manual), evento, clave y anio',
    (select count(*) from proyeccion_cambios) = 1
    and (select objetivo = 'registro' and clave = 'H55-B3' and anio = 2027 and evento_id = (select (v #>> '{}')::uuid from res where k = 'ev1')
              and antes ->> 'decidido' = '700' and antes ->> 'origen' = 'propuesta' and antes ->> 'vigente' = '700' and despues ->> 'decidido' = '750'
              and despues ->> 'origen' = 'manual' and despues ->> 'decidido_por_nombre' = 'Planner H55'
              and fila_anio_id = (pg_temp.a(pg_temp.id(55402), 'H55-B3', 2027)).id
         from proyeccion_cambios)),
  ('decision en la viva: la revision subio en 1, proyecciones.updated_at no cambio y el registro guarda evento_id',
    pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev0') + 1
    and (select to_jsonb(updated_at) from proyecciones where id = pg_temp.id(55402)) = (select v from res where k = 'upd_viva')
    and (pg_temp.a(pg_temp.id(55402), 'H55-B3', 2027)).evento_id = (select (v #>> '{}')::uuid from res where k = 'ev1')),
  ('R10: el PATCH condicional por updated_at sigue funcionando despues de una decision (1 fila)',
    pg_temp.estado(format('do $d$ declare n int; begin update public.proyecciones set nota = %L where id = %L and updated_at = %L; get diagnostics n = row_count; if n <> 1 then raise exception %L; end if; end $d$',
      'patch h55', pg_temp.id(55402), (select (v #>> '{}')::timestamptz from res where k = 'upd_viva'), 'no casa')) = 'ok');

-- Misma "transacción": otra decisión no vuelve a subir la revisión.
select pg_temp.decidir(pg_temp.id(55402), 'H55-B4', 2026, 310, (select (v #>> '{}')::uuid from res where k = 'ev1'));
insert into r (caso, ok) values
  ('misma transaccion: una segunda decision deja su cambio pero NO sube otra vez la revision (bandera por transaccion)',
    pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev0') + 1
    and (select count(*) from proyeccion_cambios) = 2);

-- Escaladas, total de tienda, override de %, evento caduco y recálculo.
select pg_temp.otra_tx();
insert into res values ('ev_t', to_jsonb(pg_temp.evento(pg_temp.id(55402), 'decision_tienda')));
do $$
declare
  v_ev uuid := (select (v #>> '{}')::uuid from res where k = 'ev_t');
begin
  set local role service_role;
  update public.proyeccion_tiendas set decidido = 340, propuesta_al_decidir = 300, decidido_at = now(), evento_id = v_ev
   where id = pg_temp.id(55601);
  update public.proyeccion_fila_anios a set decidido = a.decidido + 5, meses = pg_temp.meses_s(a.decidido + 5)
   where a.id in ((pg_temp.a(pg_temp.id(55402), 'H55-T-1', 2027)).id, (pg_temp.a(pg_temp.id(55402), 'H55-T-2', 2027)).id);
  reset role;
end
$$;
insert into r (caso, ok) values
  ('total de tienda: un cambio total_tienda (320 -> 340) con su evento; las escaladas reescaladas NO dejan cambios',
    (select count(*) from proyeccion_cambios where objetivo = 'total_tienda' and proyeccion_tienda_id = pg_temp.id(55601)
       and antes ->> 'decidido' = '320' and despues ->> 'decidido' = '340' and tienda_id = pg_temp.id(55321) and clave is null
       and evento_id = (select (v #>> '{}')::uuid from res where k = 'ev_t')) = 1
    and (select count(*) from proyeccion_cambios where clave like 'H55-T-%') = 0
    and (pg_temp.a(pg_temp.id(55402), 'H55-T-1', 2027)).decidido = 75);

select pg_temp.otra_tx();
do $$
begin
  set local role service_role;
  update public.proyeccion_fila_anios set crecimiento_pct = 12.5 where id = (pg_temp.a(pg_temp.id(55402), 'H55-M-001', 2027)).id;
  update public.proyeccion_fila_anios set nota = 'sin evento' where id = (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2027)).id;
  update public.proyeccion_fila_anios a set propuesto = a.propuesto + 1, explicacion = 'recalculo h55', avisos = '["humo"]'::jsonb
   from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = pg_temp.id(55402) and a.origen is distinct from 'escalada';
  reset role;
end
$$;
insert into r (caso, ok) values
  ('override de % en una fila sin decidir deja un cambio (no es escalada); el recalculo masivo de propuestas no deja ninguno (R9)',
    (select count(*) from proyeccion_cambios where clave = 'H55-M-001' and despues ->> 'crecimiento_pct' = '12.50') = 1
    and (select count(*) from proyeccion_cambios) = 5),
  ('evento caduco: cambiar la nota de B1 sin evento nuevo anula evento_id del registro y el cambio queda con evento NULL',
    (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2027)).evento_id is null
    and (select evento_id is null and despues ->> 'nota' = 'sin evento' from proyeccion_cambios where clave = 'H55-B1')),
  ('una escritura sin decision (recalculo) no toca evento_id: B3 conserva el evento de su decision',
    (pg_temp.a(pg_temp.id(55402), 'H55-B3', 2027)).evento_id = (select (v #>> '{}')::uuid from res where k = 'ev1'));

-- Escritura masiva en bucle (como aplicar_decision_mesa: un UPDATE por registro en una transacción): 300 decisiones + 2 escaladas.
select pg_temp.otra_tx();
insert into res values ('ev_mesa', to_jsonb(pg_temp.evento(pg_temp.id(55402), 'lote_mesa')));
insert into res values ('rev_m', to_jsonb(pg_temp.rev(pg_temp.id(55402))));
insert into res values ('cambios_m', to_jsonb((select count(*) from proyeccion_cambios)));
do $$
declare
  v_ev uuid := (select (v #>> '{}')::uuid from res where k = 'ev_mesa');
  v_id uuid;
begin
  set local role service_role;
  for v_id in
    select a.id from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
     where f.proyeccion_id = pg_temp.id(55402) and f.clave like 'H55-M-%' order by f.clave
  loop
    update public.proyeccion_fila_anios a
       set decidido = a.propuesto + 7, origen = 'manual', propuesta_al_decidir = a.propuesto, meses = pg_temp.meses_s(a.propuesto + 7),
           decidido_at = now(), decidido_por_nombre = 'Mesa H55', evento_id = v_ev
     where a.id = v_id;
  end loop;
  update public.proyeccion_fila_anios a set decidido = a.decidido + 1
   where a.id in ((pg_temp.a(pg_temp.id(55402), 'H55-T-1', 2027)).id, (pg_temp.a(pg_temp.id(55402), 'H55-T-2', 2027)).id);
  reset role;
end
$$;
insert into r (caso, ok) values
  ('tanda masiva: 300 UPDATE en bucle suben la revision en 1 (no en 300) y dejan exactamente 300 cambios con su evento (las escaladas, 0)',
    pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev_m') + 1
    and (select count(*) from proyeccion_cambios) = (select (v #>> '{}')::bigint from res where k = 'cambios_m') + 300
    and (select count(*) from proyeccion_cambios where evento_id = (select (v #>> '{}')::uuid from res where k = 'ev_mesa')) = 300);

insert into r (caso, ok) values
  ('historial inmutable: update y delete de cambios y eventos fallan (23001), tambien para el duenio; service_role no tiene update ni delete (42501)',
    pg_temp.estado('update public.proyeccion_cambios set clave = clave') = '23001'
    and pg_temp.estado('delete from public.proyeccion_cambios') = '23001'
    and pg_temp.estado('update public.proyeccion_eventos set nota = ''x''') = '23001'
    and pg_temp.estado('delete from public.proyeccion_eventos') = '23001'
    and pg_temp.estado('truncate public.proyeccion_cambios') = '23001'
    and pg_temp.estado('update public.proyeccion_cambios set clave = clave', 'service_role') = '42501'
    and pg_temp.estado('delete from public.proyeccion_eventos', 'service_role') = '42501'),
  ('eventos: poner perfil_id en NULL si se admite (lo emite la FK set null al borrar un perfil)',
    pg_temp.estado(format('update public.proyeccion_eventos set perfil_id = null where id = %L', (select v #>> '{}' from res where k = 'ev1'))) = 'ok'),
  ('eventos: un deshacer se deshace una sola vez (unico parcial) y deshace_evento_id solo con tipo deshacer',
    pg_temp.estado(format('insert into public.proyeccion_eventos (proyeccion_id, tipo, deshace_evento_id, usuario_nombre, rol) values (%L, %L, %L, %L, %L), (%L, %L, %L, %L, %L)',
      pg_temp.id(55402), 'deshacer', (select v #>> '{}' from res where k = 'ev1'), 'x', 'planner',
      pg_temp.id(55402), 'deshacer', (select v #>> '{}' from res where k = 'ev1'), 'x', 'planner')) = '23505'
    and pg_temp.estado(format('insert into public.proyeccion_eventos (proyeccion_id, tipo, deshace_evento_id, usuario_nombre, rol) values (%L, %L, %L, %L, %L)',
      pg_temp.id(55402), 'decision', (select v #>> '{}' from res where k = 'ev1'), 'x', 'planner')) = '23514');

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Funciones de escritura con evento_id
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.lote_payload(p_proy uuid, p_lote uuid, p_clave text, p_anio integer, p_valor integer, p_evento uuid)
  returns jsonb language sql as $f$
  select jsonb_build_object(
    'lote', jsonb_build_object('id', p_lote, 'confirmacion_id', gen_random_uuid(), 'proyeccion_id', p_proy, 'tipo', 'aprobar', 'anio', 2026,
              'huella_cuerpo', md5(p_lote::text) || md5('h55'), 'calculado_at_esperado', pg_temp.iso(pr.calculado_at),
              'filtro', '{}'::jsonb, 'efecto_gm_previsto', '[]'::jsonb, 'revision_confirmada', true, 'propuestas_gm', '[]'::jsonb,
              'nota', 'humo 55', 'perfil_id', pg_temp.id(55902), 'usuario_nombre', 'Planner H55'),
    'grupos', jsonb_build_array(jsonb_build_object('tipo', 'metodo', 'gm_clave', 'GM-H55', 'registros_lectura', '[]'::jsonb,
      'filas', jsonb_build_array(jsonb_build_object('fila_id', a.fila_id, 'fila_clave', p_clave, 'anio', p_anio, 'fuente', 'metodo',
        'valor', p_valor, 'valor_esperado', p_valor,
        'registros', jsonb_build_array(jsonb_build_object('id', a.id, 'updated_at_esperado', pg_temp.iso(a.updated_at), 'objetivo', true,
          'set', jsonb_build_object('decidido', p_valor, 'origen', 'propuesta', 'propuesta_al_decidir', p_valor, 'nota', null,
                   'decidido_at', now(), 'decidido_por_id', pg_temp.id(55902), 'decidido_por_nombre', 'Planner H55',
                   'decision_ia_fila_id', null, 'decision_lote_id', p_lote))))))))
    || case when p_evento is null then '{}'::jsonb else jsonb_build_object('evento_id', p_evento) end
  from public.proyecciones pr, pg_temp.a(p_proy, p_clave, p_anio) a where pr.id = p_proy $f$;

select pg_temp.otra_tx();
insert into res values ('ev_lote', to_jsonb(pg_temp.evento(pg_temp.id(55402), 'lote_aprobacion', pg_temp.id(55511))));
insert into res values ('ev_otro_lote', to_jsonb(pg_temp.evento(pg_temp.id(55402), 'lote_aprobacion', pg_temp.id(55599))));
insert into r (caso, ok) values
  ('aplicar_lote_proyeccion: evento de otro tipo, de otro lote o de otra proyeccion -> LP007 (y nada escrito)',
    pg_temp.error(format('select public.aplicar_lote_proyeccion(%L::jsonb)',
      pg_temp.lote_payload(pg_temp.id(55402), pg_temp.id(55511), 'H55-B1', 2026, 400, (select (v #>> '{}')::uuid from res where k = 'ev1')))) like 'LP007 %evento_id%'
    and pg_temp.error(format('select public.aplicar_lote_proyeccion(%L::jsonb)',
      pg_temp.lote_payload(pg_temp.id(55402), pg_temp.id(55511), 'H55-B1', 2026, 400, (select (v #>> '{}')::uuid from res where k = 'ev_otro_lote')))) like 'LP007 %evento_id%'
    and pg_temp.error(format('select public.aplicar_lote_proyeccion(%L::jsonb)',
      pg_temp.lote_payload(pg_temp.id(55402), pg_temp.id(55511), 'H55-B1', 2026, 400, gen_random_uuid()))) like 'LP007 %evento_id%'
    and (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2026)).decidido is null);
insert into res values ('lote_ok', (select public.aplicar_lote_proyeccion(
  pg_temp.lote_payload(pg_temp.id(55402), pg_temp.id(55511), 'H55-B1', 2026, 400, (select (v #>> '{}')::uuid from res where k = 'ev_lote')))));
insert into r (caso, ok) values
  ('aplicar_lote_proyeccion con evento_id: escribe el registro con evento_id y decision_lote_id, y el cambio queda con ese evento',
    (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2026)).decidido = 400
    and (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2026)).evento_id = (select (v #>> '{}')::uuid from res where k = 'ev_lote')
    and (pg_temp.a(pg_temp.id(55402), 'H55-B1', 2026)).decision_lote_id = pg_temp.id(55511)
    and (select count(*) from proyeccion_cambios where clave = 'H55-B1' and anio = 2026
           and evento_id = (select (v #>> '{}')::uuid from res where k = 'ev_lote') and despues ->> 'decision_lote_id' = pg_temp.id(55511)::text) = 1);
insert into res values ('lote_sin_ev', (select public.aplicar_lote_proyeccion(
  pg_temp.lote_payload(pg_temp.id(55402), pg_temp.id(55512), 'H55-B5', 2026, 200, null))));
insert into r (caso, ok) values
  ('aplicar_lote_proyeccion SIN evento_id (codigo vigente): sigue funcionando y deja evento_id NULL en lo que escribe',
    (pg_temp.a(pg_temp.id(55402), 'H55-B5', 2026)).decidido = 200
    and (pg_temp.a(pg_temp.id(55402), 'H55-B5', 2026)).decision_lote_id = pg_temp.id(55512)
    and (pg_temp.a(pg_temp.id(55402), 'H55-B5', 2026)).evento_id is null
    and (select evento_id is null from proyeccion_cambios where clave = 'H55-B5'));

insert into r (caso, ok) values
  ('devolver_cola_larga: un evento ajeno -> DC007 (despues del candado y de DC001 a DC003)',
    pg_temp.error(format('select public.devolver_cola_larga(%L::jsonb)', jsonb_build_object(
      'lote', jsonb_build_object('id', gen_random_uuid(), 'proyeccion_id', pg_temp.id(55402), 'tipo', 'devolver_cola_larga', 'anio', 2026,
                'huella_cuerpo', md5('dc') || md5('h55'), 'calculado_at_esperado', pg_temp.iso((select calculado_at from proyecciones where id = pg_temp.id(55402)))),
      'filas', '[]'::jsonb, 'evento_id', (select v #>> '{}' from res where k = 'ev1')))) like 'DC007 %evento_id%'),
  ('aplicar_decision_mesa: un evento ajeno -> MD011 (despues del candado y de MD001 a MD003)',
    pg_temp.error(format('select public.aplicar_decision_mesa(%L::jsonb)', jsonb_build_object(
      'lote', jsonb_build_object('id', gen_random_uuid(), 'proyeccion_id', pg_temp.id(55402), 'tipo', 'mesa', 'anio', 2026, 'perfil_id', pg_temp.id(55901),
                'huella_cuerpo', md5('md') || md5('h55'), 'calculado_at_esperado', pg_temp.iso((select calculado_at from proyecciones where id = pg_temp.id(55402)))),
      'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h55-x', 'resultado', 'no_aplica')), 'registros', '[]'::jsonb, 'tiendas', '[]'::jsonb,
      'evento_id', (select v #>> '{}' from res where k = 'ev1')))) like 'MD011 %evento_id%'),
  ('las tres funciones sobre una FOTO responden su codigo de estado de siempre (LP001; la ex-cerrada es archivada)',
    pg_temp.error(format('select public.aplicar_lote_proyeccion(%L::jsonb)',
      pg_temp.lote_payload(pg_temp.id(55401), gen_random_uuid(), 'H55-B3', 2027, 1, null))) like 'LP001 %archivada%');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Guardia y fotos
-- ---------------------------------------------------------------------------------------------------------------------
-- 8.1 Con la referencia de k' ya tomada (la ex-cerrada), escribir no toma foto.
insert into r (caso, ok) values
  ('con la referencia de k prima presente, las escrituras no toman fotos (solo existe la manual de la seccion 5)',
    (select count(*) from proyecciones where foto_motivo in ('mensual', 'manual', 'aprobacion')) = 1);

-- 8.2 Se publica noviembre con un cálculo incompleto: la guardia no puede tomar la foto y deja pasar la escritura.
insert into cargas_venta_stock (periodo, estado, publicada_at) values (date '2026-11-01', 'publicada', now());
update proyecciones set calculo_incompleto = true where id = pg_temp.id(55402);
select pg_temp.otra_tx();
insert into res values ('rev_g', to_jsonb(pg_temp.rev(pg_temp.id(55402))));
select pg_temp.decidir(pg_temp.id(55402), 'H55-B2', 2027, 610, (select (v #>> '{}')::uuid from res where k = 'ev1'));
insert into r (caso, ok) values
  ('guardia con calculo incompleto: no hay foto ni referencia de 2026-11, pero la escritura paso y la revision subio',
    public.flujo_k_prima(null) = date '2026-11-01'
    and (select count(*) from proyeccion_fotos_referencia where periodo = date '2026-11-01') = 0
    and (pg_temp.a(pg_temp.id(55402), 'H55-B2', 2027)).decidido = 610
    and pg_temp.rev(pg_temp.id(55402)) = (select (v #>> '{}')::bigint from res where k = 'rev_g') + 1);
update proyecciones set calculo_incompleto = false where id = pg_temp.id(55402);

-- 8.3 R5: nueva transacción, primera escritura: la guardia deja ANTES la foto mensual con el valor anterior (610).
select pg_temp.otra_tx();
insert into res values ('huella_pre', to_jsonb(public.huella_proyeccion(pg_temp.id(55402))));
select pg_temp.decidir(pg_temp.id(55402), 'H55-B2', 2027, 620, (select (v #>> '{}')::uuid from res where k = 'ev1'));
insert into res values ('foto_nov', to_jsonb((select foto_id from proyeccion_fotos_referencia where anio_en_curso = 2026 and periodo = date '2026-11-01' and activo)));
create or replace function pg_temp.foto_nov() returns uuid language sql as $f$ select (v #>> '{}')::uuid from res where k = 'foto_nov' $f$;
insert into r (caso, ok) values
  ('R5: la guardia tomo la foto mensual de (2026, 2026-11) antes de la primera escritura: tiene 610 (el valor anterior) y la viva 620',
    pg_temp.foto_nov() is not null
    and (select foto_motivo = 'mensual' and foto_de_id = pg_temp.id(55402) and estado = 'archivada' and not es_viva
              and foto_por_id is null and foto_por_nombre = 'Automática' and nombre like 'Foto nov-26 · %'
         from proyecciones where id = pg_temp.foto_nov())
    and (pg_temp.a(pg_temp.foto_nov(), 'H55-B2', 2027)).decidido = 610
    and (pg_temp.a(pg_temp.id(55402), 'H55-B2', 2027)).decidido = 620),
  ('R3: la foto de la guardia tiene la huella que tenia la viva antes de la escritura (= foto_huella)',
    public.huella_proyeccion(pg_temp.foto_nov()) = (select v #>> '{}' from res where k = 'huella_pre')
    and (select foto_huella from proyecciones where id = pg_temp.foto_nov()) = (select v #>> '{}' from res where k = 'huella_pre')),
  ('la guardia devolvio tomando_foto a 0 y dejo el evento foto (rol sistema, Automatica) en la viva',
    current_setting('vector2.tomando_foto', true) = '0'
    and (select count(*) from proyeccion_eventos where tipo = 'foto' and foto_id = pg_temp.foto_nov() and proyeccion_id = pg_temp.id(55402)
           and rol = 'sistema' and usuario_nombre = 'Automática' and resumen ->> 'motivo' = 'mensual') = 1);
select pg_temp.decidir(pg_temp.id(55402), 'H55-B2', 2027, 630, (select (v #>> '{}')::uuid from res where k = 'ev1'));
insert into r (caso, ok) values
  ('misma transaccion: la segunda escritura no toma otra foto',
    (select count(*) from proyecciones where foto_motivo = 'mensual') = 1);

-- 8.4 Mensual explícita para dic (cambió algo: copia) y para ene-27 (nada cambió: reutiliza), y repetida.
insert into res values ('f_dic', public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'mensual',
  'periodo', '2026-12-01', 'usuario_nombre', 'Planner H55', 'perfil_id', pg_temp.id(55902), 'rol', 'planner')));
-- R3 completa, en el instante de la copia: toda columna de cada tabla hija es igual salvo ids, fechas de fila e historico.
insert into r (caso, ok) values
  ('R3: la foto copiada es identica a la viva (proyecciones, filas sin historico, registros, tiendas y crecimientos; claves y conteos)',
    (select bool_and((to_jsonb(fa) - array['id', 'fila_id', 'created_at', 'updated_at']) = (to_jsonb(va) - array['id', 'fila_id', 'created_at', 'updated_at']))
            and count(*) = 308
       from proyeccion_fila_anios fa join proyeccion_filas ff on ff.id = fa.fila_id and ff.proyeccion_id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid
       join proyeccion_filas vf on vf.proyeccion_id = pg_temp.id(55402) and vf.clave = ff.clave
       join proyeccion_fila_anios va on va.fila_id = vf.id and va.anio = fa.anio)
    and (select bool_and((to_jsonb(ff) - array['id', 'proyeccion_id', 'created_at', 'updated_at', 'historico'])
                         = (to_jsonb(vf) - array['id', 'proyeccion_id', 'created_at', 'updated_at', 'historico'])
                         and ff.historico = '{}'::jsonb and vf.historico <> '{}'::jsonb) and count(*) = 307
       from proyeccion_filas ff join proyeccion_filas vf on vf.proyeccion_id = pg_temp.id(55402) and vf.clave = ff.clave
      where ff.proyeccion_id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid)
    and (select bool_and((to_jsonb(ft) - array['id', 'proyeccion_id', 'created_at', 'updated_at']) = (to_jsonb(vt) - array['id', 'proyeccion_id', 'created_at', 'updated_at']))
       from proyeccion_tiendas ft join proyeccion_tiendas vt on vt.proyeccion_id = pg_temp.id(55402) and vt.tienda_id = ft.tienda_id and vt.anio = ft.anio
      where ft.proyeccion_id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid)
    and (select bool_and((to_jsonb(fc) - array['id', 'proyeccion_id', 'created_at', 'updated_at']) = (to_jsonb(vc) - array['id', 'proyeccion_id', 'created_at', 'updated_at']))
       from proyeccion_crecimientos fc join proyeccion_crecimientos vc on vc.proyeccion_id = pg_temp.id(55402) and vc.genero_id = fc.genero_id and vc.mundo_id = fc.mundo_id
      where fc.proyeccion_id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid)
    and pg_temp.conteos(((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid) = pg_temp.conteos(pg_temp.id(55402))
    and (select f.parametros = v.parametros and f.resumen = v.resumen and f.hasta_periodo = v.hasta_periodo and f.calculado_at = v.calculado_at
           from proyecciones f, proyecciones v where f.id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid and v.id = pg_temp.id(55402))
    and public.huella_proyeccion(((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid) = public.huella_proyeccion(pg_temp.id(55402))
    and (select v ->> 'huella' from res where k = 'f_dic') = public.huella_proyeccion(pg_temp.id(55402))
    and not ((select v from res where k = 'f_dic') ->> 'reutilizada')::boolean);
insert into res values ('f_ene', public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'mensual', 'periodo', '2027-01-01')));
insert into res values ('f_ene2', public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'mensual', 'periodo', '2027-01-01')));
insert into r (caso, ok) values
  ('dos meses sin cambios entre medio comparten foto (reutilizada: solo la referencia, ninguna copia nueva)',
    (select v ->> 'foto_id' from res where k = 'f_ene') = (select v ->> 'foto_id' from res where k = 'f_dic')
    and ((select v from res where k = 'f_ene') ->> 'reutilizada')::boolean
    and (select count(*) from proyecciones where foto_motivo = 'mensual') = 2
    and (select count(*) from proyeccion_fotos_referencia where activo and foto_id = ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid) = 2),
  ('pedirla otra vez para el mismo mes devuelve la misma (repetida, sin evento nuevo)',
    ((select v from res where k = 'f_ene2') ->> 'repetida')::boolean
    and (select v ->> 'foto_id' from res where k = 'f_ene2') = (select v ->> 'foto_id' from res where k = 'f_dic')
    and (select count(*) from proyeccion_eventos where tipo = 'foto') = 4),
  ('referencias: una activa por (anio, mes) (23505) e inmutables (23001)',
    pg_temp.estado(format('insert into public.proyeccion_fotos_referencia (anio_en_curso, periodo, foto_id) values (2026, %L, %L)', '2027-01-01', pg_temp.foto_nov())) = '23505'
    and pg_temp.estado('update public.proyeccion_fotos_referencia set activo = false') = '23001'
    and pg_temp.estado('delete from public.proyeccion_fotos_referencia') = '23001');

-- 8.5 Manual: copia siempre, con nombre; con histórico si se pide.
insert into res values ('f_man', public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual',
  'nombre', '  Antes de la mesa  ', 'nota', 'guardada a mano', 'perfil_id', pg_temp.id(55902), 'usuario_nombre', 'Planner H55',
  'rol', 'planner', 'con_historico', true)));
create or replace function pg_temp.f_man() returns uuid language sql as $f$ select (v ->> 'foto_id')::uuid from res where k = 'f_man' $f$;
insert into r (caso, ok) values
  ('manual: copia aunque nada cambio, con su nombre (trim), nota y autor; con_historico conserva el historico',
    not ((select v from res where k = 'f_man') ->> 'reutilizada')::boolean
    and pg_temp.f_man() <> ((select v ->> 'foto_id' from res where k = 'f_dic'))::uuid
    and (select nombre = 'Antes de la mesa' and nota = 'guardada a mano' and foto_por_id = pg_temp.id(55902) and foto_motivo = 'manual'
           from proyecciones where id = pg_temp.f_man())
    and (select bool_and(ff.historico = vf.historico) from proyeccion_filas ff join proyeccion_filas vf on vf.proyeccion_id = pg_temp.id(55402) and vf.clave = ff.clave
          where ff.proyeccion_id = pg_temp.f_man())),
  ('manual: nombre repetido FT004 (sin distinguir mayusculas), nombre vacio FT003, motivo invalido FT003, sobre algo que no es la viva FT002',
    pg_temp.estado($q$select public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual', 'nombre', 'ANTES DE LA MESA'))$q$) = 'FT004'
    and pg_temp.estado($q$select public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual', 'nombre', '   '))$q$) = 'FT003'
    and pg_temp.estado($q$select public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'cierre_anio'))$q$) = 'FT003'
    and pg_temp.estado($q$select public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.f_man(), 'motivo', 'manual', 'nombre', 'otra'))$q$) = 'FT002'),
  ('FT001: con calculo en curso no hay foto',
    pg_temp.estado($q$
      do $d$ begin
        update public.proyecciones set calculando_desde = now() where id = pg_temp.id(55402);
        perform public.tomar_foto_proyeccion(jsonb_build_object('proyeccion_id', pg_temp.id(55402), 'motivo', 'manual', 'nombre', 'durante calculo'));
      end $d$ $q$) = 'FT001'),
  ('tomando_foto vuelve a 0: en la misma transaccion, insertar una fila en una foto se rechaza (con 1 pasaria)',
    current_setting('vector2.tomando_foto', true) = '0'
    and pg_temp.estado(format('insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values (%L, %L, %L, %L, %L, %L)',
      pg_temp.f_man(), pg_temp.id(55301), pg_temp.id(55311), 'H55-NUEVA', 'GML', '{}')) = '23001'),
  ('una foto solo nace de tomar_foto_proyeccion: insertar una proyeccion con foto_motivo falla (23001)',
    pg_temp.estado(format('insert into public.proyecciones (anio_en_curso, nombre, estado, hasta_periodo, parametros, foto_motivo, foto_de_id, foto_huella, foto_tomada_at, foto_por_nombre) values (2026, %L, %L, %L, %L, %L, %L, %L, now(), %L)',
      'FALSA H55', 'archivada', '2026-09-01', '{}', 'manual', pg_temp.id(55402), md5('x'), 'x')) = '23001');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Fotos inmutables en cada tabla y operación (R2)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('foto: update, delete e insert en proyeccion_fila_anios fallan (23001)',
    pg_temp.estado(format('update public.proyeccion_fila_anios set decidido = 1 where id = %L', (pg_temp.a(pg_temp.f_man(), 'H55-B3', 2027)).id)) = '23001'
    and pg_temp.estado(format('delete from public.proyeccion_fila_anios where id = %L', (pg_temp.a(pg_temp.f_man(), 'H55-B3', 2027)).id)) = '23001'
    and pg_temp.estado(format('insert into public.proyeccion_fila_anios (fila_id, anio, bloque) values (%L, 2026, %L)', (pg_temp.a(pg_temp.f_man(), 'H55-B3', 2027)).fila_id, 'mismas')) = '23001'),
  ('foto: update, delete e insert en proyeccion_filas fallan (23001)',
    pg_temp.estado(format('update public.proyeccion_filas set activo = false where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('delete from public.proyeccion_filas where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values (%L, %L, %L, %L, %L, %L)',
      pg_temp.f_man(), pg_temp.id(55301), pg_temp.id(55311), 'H55-OTRA', 'GML', '{}')) = '23001'),
  ('foto: update, delete e insert en proyeccion_tiendas fallan (23001)',
    pg_temp.estado(format('update public.proyeccion_tiendas set decidido = 1 where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('delete from public.proyeccion_tiendas where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('insert into public.proyeccion_tiendas (proyeccion_id, tienda_id, anio, bloque, fecha_usada) values (%L, %L, 2026, %L, %L)', pg_temp.f_man(), pg_temp.id(55321), 'nuevas', '2027-03-15')) = '23001'),
  ('foto: update, delete e insert en proyeccion_crecimientos fallan (23001)',
    pg_temp.estado(format('update public.proyeccion_crecimientos set pct = 1 where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('delete from public.proyeccion_crecimientos where proyeccion_id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('insert into public.proyeccion_crecimientos (proyeccion_id, genero_id, mundo_id, pct) select %L, g.id, m.id, 1 from public.generos g, public.mundos m where g.codigo = %L and m.codigo = %L', pg_temp.f_man(), 'H55G', 'H55M')) = '23001'),
  ('foto: tambien para service_role (la API) y tambien la cerrada_anterior (la ex-cerrada)',
    pg_temp.estado(format('update public.proyeccion_fila_anios set nota = %L where id = %L', 'x', (pg_temp.a(pg_temp.f_man(), 'H55-B3', 2027)).id), 'service_role') = '23001'
    and pg_temp.estado(format('update public.proyeccion_fila_anios set nota = %L where id = %L', 'x', (pg_temp.a(pg_temp.id(55401), 'H55-B3', 2027)).id)) = '23001'),
  ('foto: la fila de proyecciones no cambia (nombre, estado) ni se borra (23001); cerrar la viva choca con el check (23514)',
    pg_temp.estado(format('update public.proyecciones set nombre = %L where id = %L', 'renombrada', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('update public.proyecciones set estado = %L, foto_motivo = null where id = %L', 'en_trabajo', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('delete from public.proyecciones where id = %L', pg_temp.f_man())) = '23001'
    and pg_temp.estado(format('update public.proyecciones set estado = %L where id = %L', 'cerrada', pg_temp.id(55402))) = '23514'),
  ('foto: si se admite poner en NULL las FK a perfiles (perfil_id y foto_por_id de la foto; decidido_por_id de un registro), y nada mas',
    pg_temp.estado(format('update public.proyecciones set perfil_id = null, foto_por_id = null where id = %L', pg_temp.f_man())) = 'ok'
    and pg_temp.estado(format('update public.proyeccion_fila_anios set decidido_por_id = null where id = %L', (pg_temp.a(pg_temp.f_man(), 'H55-B3', 2027)).id)) = 'ok'
    and pg_temp.estado(format('update public.proyeccion_fila_anios set decidido_por_id = null, decidido_por_nombre = %L where id = %L', 'x', (pg_temp.a(pg_temp.f_man(), 'H55-B2', 2027)).id)) = '23001'),
  ('R1: no puede haber una segunda viva (23505) ni una segunda en trabajo del mismo anio (23505)',
    pg_temp.estado($q$insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, es_viva) values (2027, 'OTRA VIVA H55', date '2027-01-01', '{}'::jsonb, true)$q$) = '23505'
    and pg_temp.estado($q$insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros) values (2026, 'OTRA EN TRABAJO H55', date '2026-01-01', '{}'::jsonb)$q$) = '23505');

-- TRUNCATE en su propia sentencia (una tabla leída por la misma sentencia está «en uso») y sin eventos de FK diferida pendientes.
set constraints all immediate;
insert into r (caso, ok) values ('foto: truncate de proyeccion_fila_anios se rechaza mientras haya fotos (23001)',
  pg_temp.estado('truncate public.proyeccion_fila_anios cascade') = '23001');
insert into r (caso, ok) values ('foto: truncate de proyecciones se rechaza mientras haya fotos (23001)',
  pg_temp.estado('truncate public.proyecciones cascade') = '23001');
insert into r (caso, ok) values ('referencias: truncate se rechaza (23001)',
  pg_temp.estado('truncate public.proyeccion_fotos_referencia') = '23001');
set constraints all deferred;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. M14 sobre la viva: aprobar_direccion_con_foto
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.p_ap(p_huella text, p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('huella_vista', p_huella, 'resultado', 'aprobada', 'resumen', jsonb_build_object('huella', p_huella),
           'perfil_id', pg_temp.id(55901), 'usuario_nombre', 'Admin H55', 'rol', 'admin') || p_extra $f$;

insert into res values ('ap_mal', public.aprobar_direccion_con_foto(pg_temp.p_ap(md5('otra'))));
insert into r (caso, ok) values
  ('M14: con la huella cambiada -> huella_distinta (con la actual) y NO queda ni foto ni aprobacion',
    (select v ->> 'error' = 'huella_distinta' and v ->> 'huella_actual' = public.huella_proyeccion(pg_temp.id(55402)) from res where k = 'ap_mal')
    and (select count(*) from proyecciones where foto_motivo = 'aprobacion') = 0 and (select count(*) from aprobaciones_direccion) = 0),
  ('M14: si registrar_aprobacion_direccion falla (rol no admin: check) tampoco queda foto',
    pg_temp.estado(format('select public.aprobar_direccion_con_foto(%L::jsonb)', pg_temp.p_ap(public.huella_proyeccion(pg_temp.id(55402)), '{"rol": "planner"}'))) = '23514'
    and (select count(*) from proyecciones where foto_motivo = 'aprobacion') = 0 and (select count(*) from aprobaciones_direccion) = 0),
  ('M14: proyeccion_id que no es la viva -> no_es_viva',
    public.aprobar_direccion_con_foto(pg_temp.p_ap(public.huella_proyeccion(pg_temp.id(55402)), jsonb_build_object('proyeccion_id', pg_temp.id(55401)))) ->> 'error' = 'no_es_viva');
insert into res values ('ap1', public.aprobar_direccion_con_foto(pg_temp.p_ap(public.huella_proyeccion(pg_temp.id(55402)))));
insert into res values ('ap2', public.aprobar_direccion_con_foto(pg_temp.p_ap(public.huella_proyeccion(pg_temp.id(55402)), '{"resultado": "con_observaciones", "motivo": "otro", "comentario": "revisar el crecimiento de invierno"}')));
insert into r (caso, ok) values
  ('M14: aprobar crea la foto aprobacion y la aprobacion sobre la VIVA (estado en_trabajo) con foto_id, misma huella',
    (select v ->> 'error' is null and (v ->> 'foto_id') is not null and v ->> 'proyeccion_id' = pg_temp.id(55402)::text
            and v ->> 'estado_proyeccion' = 'en_trabajo' and not (v ->> 'foto_reutilizada')::boolean from res where k = 'ap1')
    and (select foto_motivo = 'aprobacion' and foto_huella = (select v ->> 'huella' from res where k = 'ap1') and nombre like 'Aprobación de dirección · %'
           from proyecciones where id = ((select v ->> 'foto_id' from res where k = 'ap1'))::uuid)),
  ('M14: aprobar otra vez sin cambios reutiliza la foto (una sola foto aprobacion, dos aprobaciones)',
    (select v ->> 'foto_id' from res where k = 'ap2') = (select v ->> 'foto_id' from res where k = 'ap1')
    and ((select v from res where k = 'ap2') ->> 'foto_reutilizada')::boolean
    and (select count(*) from proyecciones where foto_motivo = 'aprobacion') = 1
    and (select count(*) from aprobaciones_direccion where foto_id = ((select v ->> 'foto_id' from res where k = 'ap1'))::uuid) = 2),
  ('M14: la bandera del default queda vacia (una aprobacion por la ruta vieja no hereda foto_id)',
    coalesce(current_setting('vector2.aprobacion_foto_id', true), '') = ''),
  ('M14: con calculo en curso -> calculo_en_curso, sin foto nueva',
    pg_temp.estado($q$
      do $d$ begin
        update public.proyecciones set calculando_desde = now() where id = pg_temp.id(55402);
        if public.aprobar_direccion_con_foto(pg_temp.p_ap(public.huella_proyeccion(pg_temp.id(55402)))) ->> 'error' = 'calculo_en_curso' then
          raise exception 'esperado' using errcode = 'XX055';
        end if;
      end $d$ $q$) = 'XX055');

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. La vuelta se niega con una aprobación atada a una foto posterior al paso (RV001)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('RV001: con una aprobacion que apunta a una foto tomada despues del paso, la vuelta se niega y nada cambia',
    pg_temp.estado($q$select public.revertir_paso_a_viva(pg_temp.p_vuelta())$q$) = 'RV001'
    and (select es_viva from proyecciones where id = pg_temp.id(55402))
    and (select foto_motivo from proyecciones where id = pg_temp.id(55401)) = 'cerrada_anterior'),
  ('RV001: tambien con una foto cierre_anio (hubo cambio de anio), que se comprueba antes que las aprobaciones',
    pg_temp.error($q$
      do $d$ begin
        perform set_config('vector2.tomando_foto', '1', true);
        insert into public.proyecciones (anio_en_curso, nombre, estado, hasta_periodo, parametros, foto_motivo, foto_huella, foto_tomada_at, foto_por_nombre)
        values (2025, 'Cierre H55', 'archivada', date '2025-12-01', '{}'::jsonb, 'cierre_anio', md5('c'), now(), 'Automática');
        perform set_config('vector2.tomando_foto', '0', true);
        perform public.revertir_paso_a_viva(pg_temp.p_vuelta());
      end $d$ $q$) like 'RV001 %cambio de anio%');

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. Idempotencia con datos: tercera pasada de la migración con la viva, fotos, eventos y cambios ya creados
-- ---------------------------------------------------------------------------------------------------------------------
-- Las FK diferidas (decision_lote_id) dejan eventos pendientes en la transacción; se resuelven antes de que un `alter table` los mire.
set constraints all immediate;
\o /dev/null
\i supabase/migrations/0055_proyeccion_viva.sql
\o
insert into r (caso, ok) values
  ('tercera pasada de la 0055 con viva y fotos: sin error, registrada una vez, nada de los datos cambio',
    (select count(*) from public.migraciones_aplicadas where nombre = '0055_proyeccion_viva') = 1
    and (select es_viva from proyecciones where id = pg_temp.id(55402))
    and (select count(*) from proyecciones where foto_motivo is not null) = 6
    and (select count(*) from proyeccion_cambios) > 300);

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
