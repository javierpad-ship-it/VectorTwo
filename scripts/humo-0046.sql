-- Humo SQL de la migración 0046 (M7 07j E2, versión 0.22.2 · M7 m: escritura de la mesa de decisión en la proyección):
--   * la migración se aplica DOS veces seguidas dentro del humo (idempotencia) y queda registrada una sola vez;
--   * estructura: `proyeccion_lote_filas.objetivo`, `tienda_id` y `decision_lamina_id` (nulas, sin default, FK restrict, índices, sin
--     catálogo en la base), funciones (security invoker, search_path vacío, sin `--` en el cuerpo, misma lista fija de 26 columnas que
--     07g), `aplicar_lote_proyeccion` y `devolver_cola_larga` intactas, `tablero_proyeccion` = el cuerpo de la 0041 + SOLO la clase `mesa`
--     (md5 del cuerpo de la 0041 recuperado quitando los tres añadidos), RLS y privilegios;
--   * cada código MD001 a MD011 provocado con datos inventados (MD012 no se puede provocar con el registro bloqueado: se comprueba que el
--     cuerpo lo lanza tras `row_count`), y en cada rechazo NADA escrito (todo o nada por lote, R28);
--   * caso F de la ficha (§6.1) con cifras inventadas: L1 = G1 aprobada (2 577; 2 497 + 300), filas base 2027 235 / 499 / 1 763, filas de
--     T5 66 / 234, filas base 2026 216 / 458 / 1 422 (meses de enero a noviembre intactos), fila de T4 481 y total de T4 3 000 -> 3 081;
--     manual ajeno de «Planner B» (MD009 como planner y como admin sin casilla; escrito como admin con casilla y guardado en `anterior`);
--     R22 exacto; Σ meses = vigente; líneas de lámina, registro y tienda; resumen; idempotencia; M14 cuenta la clase `mesa`;
--   * adopción (§5.9: solo línea de lámina, ningún `updated_at` cambia), proyección copiada (I9: `mesa_copiada` no es ajeno), GML mal
--     clasificado (B5: el GML `mal_clasificado` de la lámina se escribe en 0) y R26 (un registro de otro GML se rechaza);
--   * deshacer (`revertir_mesa`): restaura `anterior` exacto (incluido el manual de Planner B), lo cambiado después queda
--     `cambiada_despues`, los totales de tienda vuelven, la lámina queda `deshecha`, dos veces -> MD005; una fila desactivada queda
--     `fila_inactiva` (rechazos identificados por `fila_clave` y año, con el `fila_id` buscado por clave);
--     seguridad (menor 2): un registro no objetivo o un total de tienda que el lote deshecho no tocó -> MD011;
--   * MD008 por composición (la aprobación vigente ya no es la composición activa de la lámina: falta o sobra un GML) y `escrita_parcial`;
--   * tras la QA final: `proyecciones.copiada_de_id`; `mesa_copiada` solo en una copia y con `decidido_at` anterior a su creación (una fila con la
--     nota de la mesa fijada a mano después, o en una proyección que no es copia, es ajena: MD009 para un planner); las tandas de una escritura
--     (mismo `confirmacion_id`) se deshacen en orden inverso (MD005 `tanda_posterior_sin_deshacer`);
--   * recheck de QA: `mesa_copiada` también si quien firmó lo copiado escribió la lámina con un lote `mesa` en la proyección de ORIGEN antes de la
--     copia (y no si ese lote se deshizo antes; sin lote ni aprobación, ajena); una escritura vieja no se deshace con otra POSTERIOR (otro
--     `confirmacion_id`) viva sobre la misma lámina (MD005 `escritura_posterior_sin_deshacer`);
--   * inmutabilidad de las columnas nuevas y privilegios (anon y authenticated sin execute; service_role sí).
--
-- CÓMO CORRERLO (solo en la base LOCAL de pruebas, nunca contra un proyecto Supabase), DESDE LA RAÍZ DEL REPO:
--   1. bash scripts/validar-migraciones-local.sh
--   2. bash scripts/correr-humos.sh scripts/humo-0046.sql
-- Al final imprime la lista de comprobaciones (`ok = t`) y el resumen `comprobaciones | fallos | sin_resultado` (esperado: fallos = 0).
-- Carga su propio fixture (todo inventado: nada de datos reales de Lukers). TODO va dentro de UNA transacción que termina en `rollback`.
\set ON_ERROR_STOP off
\pset pager off
begin;

\o /dev/null
\i supabase/migrations/0046_mesa_escritura.sql
\i supabase/migrations/0046_mesa_escritura.sql
\o

alter role service_role bypassrls;

create temp table r (n serial, caso text, ok boolean);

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

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Estructura  [solo lectura]
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('0046 registrada una sola vez en migraciones_aplicadas (y es la ultima sentencia del archivo)',
    (select count(*) from public.migraciones_aplicadas where nombre = '0046_mesa_escritura') = 1),
  ('proyeccion_lote_filas: objetivo text, tienda_id uuid y decision_lamina_id uuid, nulas y sin default',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'proyeccion_lote_filas'
       and is_nullable = 'YES' and column_default is null
       and ((column_name = 'objetivo' and data_type = 'text') or (column_name in ('tienda_id', 'decision_lamina_id') and data_type = 'uuid'))) = 3),
  ('FK tienda_id -> tiendas y decision_lamina_id -> decisiones_lamina, on delete restrict, no diferibles',
    exists (select 1 from pg_constraint where conname = 'proyeccion_lote_filas_tienda_id_fkey' and contype = 'f'
              and confrelid = 'public.tiendas'::regclass and confdeltype = 'r' and not condeferrable)
    and exists (select 1 from pg_constraint where conname = 'proyeccion_lote_filas_decision_lamina_id_fkey' and contype = 'f'
              and confrelid = 'public.decisiones_lamina'::regclass and confdeltype = 'r' and not condeferrable)),
  ('indices de las dos FK nuevas',
    exists (select 1 from pg_indexes where indexname = 'proyeccion_lote_filas_decision_lamina_id_idx' and indexdef like '%(decision_lamina_id)%')
    and exists (select 1 from pg_indexes where indexname = 'proyeccion_lote_filas_tienda_id_idx' and indexdef like '%(tienda_id)%')),
  ('objetivo sin catalogo en la base (solo largo 1..20; el catalogo es de zod)',
    (select pg_get_constraintdef(oid) from pg_constraint where conname = 'proyeccion_lote_filas_objetivo_len_check') like '%char_length(objetivo)%'
    and not exists (select 1 from pg_constraint where conrelid = 'public.proyeccion_lote_filas'::regclass and contype = 'c'
                     and pg_get_constraintdef(oid) like '%fila_anio%')),
  ('aplicar_decision_mesa(jsonb) y respuesta_decision_mesa(uuid, boolean): security invoker, search_path vacio, sin -- en el cuerpo',
    (select count(*) from pg_proc p where p.oid in ('public.aplicar_decision_mesa(jsonb)'::regprocedure, 'public.respuesta_decision_mesa(uuid, boolean)'::regprocedure)
       and not p.prosecdef and p.prorettype = 'jsonb'::regtype and p.prosrc not like '%--%'
       and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path='))) = 2),
  ('execute solo para service_role en las dos funciones nuevas y en tablero_proyeccion',
    (select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                     and not has_function_privilege('authenticated', f, 'execute'))
       from unnest(array['public.aplicar_decision_mesa(jsonb)', 'public.respuesta_decision_mesa(uuid, boolean)', 'public.tablero_proyeccion(uuid, jsonb)']) f)
    and not exists (select 1 from pg_proc p cross join lateral aclexplode(p.proacl) x
                     where p.proname in ('aplicar_decision_mesa', 'respuesta_decision_mesa', 'tablero_proyeccion') and x.grantee = 0)),
  ('la lista fija de columnas de aplicar_decision_mesa es la de aplicar_lote_proyeccion (26 columnas de registro, mismas asignaciones) mas 7 de total de tienda (desde la 0055 la tabla tiene evento_id, que no va en la lista fija: este humo reaplica la 0046, cuyo cuerpo no lo escribe)',
    (select (length(p.prosrc) - length(replace(p.prosrc, ' then v_x.', ''))) / length(' then v_x.')
       from pg_proc p where p.proname = 'aplicar_decision_mesa') = 26
    and (select (length(p.prosrc) - length(replace(p.prosrc, ' then v_tx.', ''))) / length(' then v_tx.')
       from pg_proc p where p.proname = 'aplicar_decision_mesa') = 7
    and not exists (select 1 from information_schema.columns c, pg_proc p
                     where c.table_schema = 'public' and c.table_name = 'proyeccion_fila_anios'
                       and c.column_name not in ('id', 'fila_id', 'anio', 'activo', 'created_at', 'updated_at', 'evento_id')
                       and p.proname = 'aplicar_decision_mesa'
                       and p.prosrc not like '%' || c.column_name || ' = case when v_set ? ''' || c.column_name || '''%')),
  ('aplicar_decision_mesa lanza los doce codigos MD001..MD012 (MD012 tras row_count, imposible de provocar con el registro bloqueado)',
    (select bool_and(p.prosrc like '%errcode = ''MD0' || lpad(i::text, 2, '0') || '''%') from pg_proc p, generate_series(1, 12) i
      where p.proname = 'aplicar_decision_mesa')),
  ('aplicar_lote_proyeccion y devolver_cola_larga no cambiaron (sus tipos de lote siguen cerrados)',
    (select prosrc like '%v_tipo not in (''aprobar'', ''reaprobar'', ''revertir'')%' from pg_proc where proname = 'aplicar_lote_proyeccion')
    and (select prosrc like '%v_tipo not in (''devolver_cola_larga'', ''revertir_cola_larga'')%' from pg_proc where proname = 'devolver_cola_larga')),
  ('tablero_proyeccion: quitando SOLO los tres anadidos de la clase mesa queda el cuerpo exacto de la 0041 (md5)',
    (select md5(replace(replace(replace(p.prosrc,
        ',' || chr(10) || '      array(' || chr(10) || '        select l.id' || chr(10) || '        from public.proyeccion_lotes l' || chr(10)
          || '        where l.proyeccion_id = pp.id' || chr(10) || '          and l.tipo = ''mesa''' || chr(10) || '      ) as lotes_mesa', ''),
        chr(10) || '        when r.decision_lote_id = any (coalesce((select pr.lotes_mesa from pr), ''{}''::uuid[])) then ''mesa''', ''),
        chr(10) || '                   ''mesa'', (select jsonb_build_object(''n'', coalesce(sum(d.n), 0), ''u'', round(coalesce(sum(d.u), 0)))'
          || chr(10) || '                            from dec d where d.anio = z.anio and d.clase = ''mesa''),', ''))
       from pg_proc p where p.proname = 'tablero_proyeccion') = 'b733b298d883eb10aea175c1d9fea258'),
  ('tablero_proyeccion: la clase mesa va antes que lote',
    (select position('then ''mesa''' in prosrc) between 1 and position('when r.decision_lote_id is not null then ''lote''' in prosrc)
       from pg_proc where proname = 'tablero_proyeccion')),
  ('huella_proyeccion no se redefinio (la huella de M14 no cambia)',
    obj_description('public.huella_proyeccion(uuid)'::regprocedure, 'pg_proc') like 'M14 0.19.0%'
    and obj_description('public.huella_proyeccion(uuid)'::regprocedure, 'pg_proc') not like '%0046%'),
  ('RLS activo y sin politicas en lotes y lineas; service_role sin update en las columnas nuevas; anon y authenticated sin acceso',
    (select count(*) from pg_class where oid in ('public.proyeccion_lotes'::regclass, 'public.proyeccion_lote_filas'::regclass) and relrowsecurity) = 2
    and (select count(*) from pg_policies where schemaname = 'public' and tablename in ('proyeccion_lotes', 'proyeccion_lote_filas')) = 0
    and not has_column_privilege('service_role', 'public.proyeccion_lote_filas', 'objetivo', 'update')
    and not has_column_privilege('service_role', 'public.proyeccion_lote_filas', 'decision_lamina_id', 'update')
    and has_column_privilege('service_role', 'public.proyeccion_lote_filas', 'tienda_id', 'insert')
    and not has_column_privilege('anon', 'public.proyeccion_lote_filas', 'objetivo', 'select')
    and not has_column_privilege('authenticated', 'public.proyeccion_lote_filas', 'decision_lamina_id', 'select'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Fixture (caso F de la ficha, §6.1, con cifras inventadas). Y = 2026, k = noviembre.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.id(n integer) returns uuid language sql as $f$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $f$;

insert into generos (codigo, nombre) values ('H46G', 'GENERO H46');
insert into mundos (codigo, nombre) values ('H46M', 'MUNDO H46'), ('H46N', 'MUNDO OTRO H46');
insert into lineas (codigo, nombre, temporada) values
  ('H46L1', 'LINEA G1 H46', 'Todo el año'), ('H46L2', 'LINEA G2 H46', 'Todo el año'),
  ('H46LR', 'LINEA GR H46', 'Todo el año'), ('H46LU', 'LINEA GU H46', 'Todo el año');
insert into genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion)
select pg_temp.id(v.n), g.id, mu.id, l.id, 'GML'
  from (values (46301, 'H46L1', 'H46M'), (46302, 'H46L2', 'H46M'), (46303, 'H46LR', 'H46M'), (46304, 'H46LU', 'H46N')) as v(n, lin, mun)
  join lineas l on l.codigo = v.lin join mundos mu on mu.codigo = v.mun cross join generos g where g.codigo = 'H46G';
insert into agrupaciones_marca (id, codigo, nombre) values
  (pg_temp.id(46311), 'H46REC', 'RECONOCIDO H46'), (pg_temp.id(46312), 'H46VAL', 'VALOR H46'), (pg_temp.id(46313), 'H46MID', 'MID VALUE H46');
insert into tiendas (id, codigo, nombre, tipo, fecha_apertura) values
  (pg_temp.id(46324), 'H46T4', 'TIENDA 4 H46', 'Tienda', date '2025-11-20'),
  (pg_temp.id(46325), 'H46T5', 'TIENDA 5 H46', 'Tienda', date '2027-06-15');

insert into auth.users (id, email) values
  (pg_temp.id(46901), 'admin-h46@ejemplo.test'), (pg_temp.id(46902), 'planner-h46@ejemplo.test'),
  (pg_temp.id(46903), 'plannerb-h46@ejemplo.test'), (pg_temp.id(46904), 'comprador-h46@ejemplo.test');
insert into perfiles (id, email, nombre, rol) values
  (pg_temp.id(46901), 'admin-h46@ejemplo.test', 'Admin H46', 'admin'),
  (pg_temp.id(46902), 'planner-h46@ejemplo.test', 'Planner H46', 'planner'),
  (pg_temp.id(46903), 'plannerb-h46@ejemplo.test', 'Planner B', 'planner'),
  (pg_temp.id(46904), 'comprador-h46@ejemplo.test', 'Comprador H46', 'comprador');

insert into proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, calculado_at) values
  (pg_temp.id(46401), 2026, 'HUMO 46 A', date '2026-11-01', '{}'::jsonb, timestamptz '2026-12-01 09:00:00.464646+00'),
  (pg_temp.id(46402), 2026, 'HUMO 46 C', date '2026-11-01', '{}'::jsonb, timestamptz '2026-12-01 09:00:00.111111+00'),
  (pg_temp.id(46403), 2027, 'HUMO 46 OTRO ANIO', date '2027-01-01', '{}'::jsonb, timestamptz '2027-02-01 09:00:00.111111+00');

-- Filas (clave, gml, agrupación, tienda): G1 base R/V/M, T5 V/M, T4 M; G2 base V y T4 M (otra lámina); GR y GU base V (lámina L5).
insert into proyeccion_filas (id, proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico)
select pg_temp.id(v.n), coalesce(pg_temp.id(v.proy), pg_temp.id(46401)), pg_temp.id(v.g), pg_temp.id(v.am), pg_temp.id(v.t), v.clave, 'GML', '{}'::jsonb
  from (values
    (46501, 'H46-B-R', 46301, 46311, null, null), (46502, 'H46-B-V', 46301, 46312, null, null), (46503, 'H46-B-M', 46301, 46313, null, null),
    (46504, 'H46-T5-V', 46301, 46312, 46325, null), (46505, 'H46-T5-M', 46301, 46313, 46325, null),
    (46506, 'H46-T4-M', 46301, 46313, 46324, null),
    (46507, 'H46-G2-V', 46302, 46312, null, null), (46508, 'H46-G2-T4-M', 46302, 46313, 46324, null),
    (46509, 'H46-GR-V', 46303, 46312, null, null), (46510, 'H46-GU-V', 46304, 46312, null, null),
    (46511, 'H46-C-V', 46301, 46312, null, 46402)) as v(n, clave, g, am, t, proy);

-- Meses: enero..noviembre = lo vendido repartido (lo «real»), diciembre = el resto hasta el vigente. En Y+1, 11 meses iguales y el
-- resto en diciembre. Así Σ meses = vigente en todos.
create or replace function pg_temp.meses_y(vendido integer, total integer) returns integer[] language sql as $f$
  select array_agg(case when i < 11 then vendido / 11 when i = 11 then vendido - 10 * (vendido / 11) else total - vendido end order by i)
    from generate_series(1, 12) i $f$;
create or replace function pg_temp.meses_s(total integer) returns integer[] language sql as $f$
  select array_agg(case when i < 12 then total / 12 else total - 11 * (total / 12) end order by i) from generate_series(1, 12) i $f$;

insert into proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, meses, updated_at,
    decidido, origen, propuesta_al_decidir, nota, decidido_at, decidido_por_id, decidido_por_nombre)
select f.id, v.anio, v.bloque, v.sub, v.vend, v.prop, 'avance',
       case when v.anio = 2026 then pg_temp.meses_y(v.vend, coalesce(v.dec, v.prop)) else pg_temp.meses_s(coalesce(v.dec, v.prop)) end,
       timestamptz '2026-12-01 08:00:00.100000+00' + (row_number() over (order by f.clave, v.anio)) * interval '1 millisecond' + interval '46 microseconds',
       v.dec, v.ori, case when v.dec is not null then v.prop end, v.nota,
       case when v.dec is not null then timestamptz '2026-11-25 10:00:00.464646+00' end, v.por, v.nom
  from proyeccion_filas f
  join (values
    ('H46-B-R', 2026, 'mismas', null, 190, 230, null::int, null, null, null::uuid, null),
    ('H46-B-V', 2026, 'mismas', null, 400, 490, null, null, null, null, null),
    ('H46-B-M', 2026, 'mismas', null, 1300, 1490, null, null, null, null, null),
    ('H46-B-R', 2027, 'mismas', null, 0, 250, null, null, null, null, null),
    ('H46-B-V', 2027, 'mismas', null, 0, 500, 520, 'manual', 'fijada por planner b', pg_temp.id(46903), 'Planner B'),
    ('H46-B-M', 2027, 'mismas', null, 0, 1800, null, null, null, null, null),
    ('H46-T5-V', 2027, 'nuevas', 'aperturas', 0, 70, null, null, null, null, null),
    ('H46-T5-M', 2027, 'nuevas', 'aperturas', 0, 250, null, null, null, null, null),
    ('H46-T4-M', 2026, 'nuevas', 'nuevas_anterior', 380, 390, 400, 'escalada', null, null, 'Escalado'),
    ('H46-G2-V', 2027, 'mismas', null, 0, 600, 601, 'manual', 'escrita a mano', pg_temp.id(46902), 'Planner H46'),
    ('H46-G2-T4-M', 2026, 'nuevas', 'nuevas_anterior', 250, 300, null, null, null, null, null),
    ('H46-GR-V', 2027, 'mismas', null, 0, 800, 900, 'manual', 'Mesa de decisión 2027 · h46-l5 · copiada', pg_temp.id(46902), 'Planner H46'),
    ('H46-GU-V', 2027, 'mismas', null, 0, 200, 150, 'manual', 'propia del admin', pg_temp.id(46901), 'Admin H46'),
    ('H46-C-V', 2027, 'mismas', null, 0, 100, null, null, null, null, null)
  ) as v(clave, anio, bloque, sub, vend, prop, dec, ori, nota, por, nom) on v.clave = f.clave;

insert into proyeccion_tiendas (id, proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, propuesto, decidido, origen,
    propuesta_al_decidir, nota, decidido_at, decidido_por_id, decidido_por_nombre, updated_at) values
  (pg_temp.id(46601), pg_temp.id(46401), pg_temp.id(46324), 2026, 'nuevas', 'nuevas_anterior', date '2025-11-20', 2900, 3000, 'manual', 2900,
   'total de T4', timestamptz '2026-11-20 10:00:00.464646+00', pg_temp.id(46903), 'Planner B', timestamptz '2026-12-01 08:30:00.464646+00'),
  (pg_temp.id(46602), pg_temp.id(46401), pg_temp.id(46325), 2027, 'nuevas', 'aperturas', date '2027-06-15', 320, null, null, null,
   null, null, null, null, timestamptz '2026-12-01 08:30:01.464646+00');

update proyecciones set estado = 'cerrada', cerrada_at = now() where id = pg_temp.id(46402);
-- I9 (tras la QA final): A es una copia de C (`copiar_de`), creada ahora (`created_at = now()`), así lo decidido el 2026-11-25 en la fila GR con la
-- nota «Mesa de decisión…» de quien aprobó L5 es lo que la mesa escribió en el origen (mesa_copiada).
update proyecciones set copiada_de_id = pg_temp.id(46402) where id = pg_temp.id(46401);

-- Láminas, corrida y decisiones (la mesa de E1). Cada aprobación guarda la composición de su lámina (`gml_ids`): MD008 la compara.
insert into laminas (id, genero_id, mundo_id, titulo, origen)
select v.id, g.id, mu.id, v.titulo, 'mesa'
  from (values ('h46-l1', 'L1 H46', 'H46M'), ('h46-l2', 'L2 H46', 'H46M'), ('h46-l3', 'L3 H46', 'H46M'), ('h46-l4', 'L4 H46', 'H46M'),
               ('h46-l5', 'L5 H46', 'H46M')) as v(id, titulo, mun)
  join mundos mu on mu.codigo = v.mun cross join generos g where g.codigo = 'H46G';
insert into lamina_gml (lamina_id, gml_id, rol, destino_gml_id) values
  ('h46-l1', pg_temp.id(46301), 'propio', null), ('h46-l2', pg_temp.id(46302), 'propio', null),
  ('h46-l5', pg_temp.id(46303), 'propio', null), ('h46-l5', pg_temp.id(46304), 'mal_clasificado', pg_temp.id(46303));
insert into mesa_corridas (id, anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen)
values (pg_temp.id(46701), 2026, date '2026-11-01', '{}'::jsonb, 1, 'motor', '{}'::jsonb, 'c46', 'm46', 'h46', '{}'::jsonb);

insert into decisiones_lamina (id, lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, d_cierre, d_siguiente, foto, nota,
    perfil_id, usuario_nombre, rol)
select pg_temp.id(v.n), v.lam, 2026, v.ver, v.tipo, 'mesa', pg_temp.id(46701),
       case v.lam when 'h46-l2' then array[pg_temp.id(46302)] when 'h46-l5' then array[pg_temp.id(46303), pg_temp.id(46304)] else array[pg_temp.id(46301)] end,
       case when v.tipo = 'aprobacion' then '{"fuente": "claudio", "valor": 2577}'::jsonb end,
       case when v.tipo = 'aprobacion' then '{"fuente": "claudio", "tiendas": 2497, "aperturas": 300, "valor": 2797}'::jsonb end,
       case when v.tipo = 'aprobacion' then '{"vector": {}}'::jsonb end,
       case when v.tipo = 'retiro' then 'retirada para el humo 46' end,
       pg_temp.id(46902), 'Planner H46', 'planner'
  from (values (46801, 'h46-l1', 1, 'aprobacion'), (46802, 'h46-l2', 1, 'aprobacion'), (46803, 'h46-l3', 1, 'aprobacion'),
               (46804, 'h46-l3', 2, 'retiro'), (46805, 'h46-l4', 1, 'aprobacion'), (46806, 'h46-l4', 2, 'aprobacion'),
               (46807, 'h46-l5', 1, 'aprobacion'), (46808, 'h46-l1', 2, 'ajustes')) as v(n, lam, ver, tipo);

-- Foto de los registros y totales antes de escribir.
create temp table antes as
select f.clave, a.anio, a.id, a.decidido, a.origen, a.propuesta_al_decidir, a.nota, a.decidido_at, a.decidido_por_id,
       a.decidido_por_nombre, a.decision_lote_id, a.decision_ia_fila_id, a.updated_at, a.meses, a.propuesto, a.vendido
  from proyeccion_fila_anios a join proyeccion_filas f on f.id = a.fila_id where f.clave like 'H46-%';
create temp table antes_t as select * from proyeccion_tiendas where proyeccion_id = pg_temp.id(46401);

-- ---------------------------------------------------------------------------------------------------------------------
-- Ayudantes del payload (imitan a escritura.ts: updated_at en texto ISO con microsegundos)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function pg_temp.iso(t timestamptz) returns text language sql as $f$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') $f$;

create or replace function pg_temp.a(p_clave text, p_anio integer) returns public.proyeccion_fila_anios language sql as $f$
  select a.* from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.clave = p_clave and a.anio = p_anio $f$;

-- Set del objetivo de la mesa: nueve columnas de decisión (autor = quien aprobó, Planner H46) + meses.
create or replace function pg_temp.set_mesa(p_lote uuid, p_clave text, p_anio integer, p_dec integer, p_lam text default 'h46-l1')
  returns jsonb language sql as $f$
  select jsonb_build_object('decidido', p_dec, 'origen', 'manual',
           'nota', 'Mesa de decisión 2027 · ' || p_lam || ' · aprobada por Planner H46 · escrita por el humo',
           'propuesta_al_decidir', a.propuesto, 'decidido_por_id', '00000000-0000-4000-8000-000000046902',
           'decidido_por_nombre', 'Planner H46', 'decidido_at', '2026-12-02T10:00:00.464646+00:00',
           'decision_lote_id', p_lote, 'decision_ia_fila_id', null,
           'meses', to_jsonb(case when p_anio = 2026 then pg_temp.meses_y(a.vendido, p_dec) else pg_temp.meses_s(p_dec) end))
    from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.reg(p_clave text, p_anio integer, p_set jsonb, p_obj boolean default true, p_lam text default 'h46-l1',
                                       p_desfase interval default interval '0') returns jsonb language sql as $f$
  select jsonb_build_object('id', a.id, 'lamina_id', p_lam, 'fila_clave', f.clave, 'gm_clave', f.gml_id, 'anio', p_anio,
           'updated_at_esperado', pg_temp.iso(a.updated_at + p_desfase), 'objetivo', p_obj, 'set', p_set,
           'valor_esperado', p_set -> 'decidido')
    from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
   where f.clave = p_clave and a.anio = p_anio $f$;

create or replace function pg_temp.ti(p_id uuid, p_dec integer, p_set jsonb default null, p_delta jsonb default null) returns jsonb language sql as $f$
  select jsonb_build_object('id', t.id, 'updated_at_esperado', pg_temp.iso(t.updated_at),
           'set', coalesce(p_set, jsonb_build_object('decidido', p_dec, 'origen', 'manual', 'nota', 'Mesa de decisión 2027 · total de tienda',
                                    'decidido_at', '2026-12-02T10:00:00.464646+00:00', 'decidido_por_id', '00000000-0000-4000-8000-000000046902',
                                    'decidido_por_nombre', 'Planner H46')),
           'delta_por_gml', coalesce(p_delta, jsonb_build_object('00000000-0000-4000-8000-000000046301', p_dec - coalesce(t.decidido, t.propuesto, 0))))
    from public.proyeccion_tiendas t where t.id = p_id $f$;

create or replace function pg_temp.lote(p_id uuid, p_tipo text default 'mesa', p_perfil integer default 46901, p_extra jsonb default '{}'::jsonb,
                                        p_proy uuid default null) returns jsonb language sql as $f$
  select jsonb_build_object('id', p_id, 'confirmacion_id', p_id, 'proyeccion_id', pr.id, 'tipo', p_tipo,
           'anio', 2026, 'huella_cuerpo', md5(p_id::text) || md5('humo46'), 'calculado_at_esperado', pg_temp.iso(pr.calculado_at),
           'filtro', '{}'::jsonb, 'nota', 'humo 46', 'perfil_id', pg_temp.id(p_perfil), 'usuario_nombre', 'Humo 46',
           'revision_confirmada', true) || p_extra
    from public.proyecciones pr where pr.id = coalesce(p_proy, '00000000-0000-4000-8000-000000046401'::uuid) $f$;

-- Los nueve registros de L1 (caso F) y los dos totales de tienda.
create or replace function pg_temp.regs_l1(p_lote uuid) returns jsonb language sql as $f$
  select jsonb_build_array(
    pg_temp.reg('H46-B-R', 2026, pg_temp.set_mesa(p_lote, 'H46-B-R', 2026, 216)),
    pg_temp.reg('H46-B-V', 2026, pg_temp.set_mesa(p_lote, 'H46-B-V', 2026, 458)),
    pg_temp.reg('H46-B-M', 2026, pg_temp.set_mesa(p_lote, 'H46-B-M', 2026, 1422)),
    pg_temp.reg('H46-B-R', 2027, pg_temp.set_mesa(p_lote, 'H46-B-R', 2027, 235)),
    pg_temp.reg('H46-B-V', 2027, pg_temp.set_mesa(p_lote, 'H46-B-V', 2027, 499)),
    pg_temp.reg('H46-B-M', 2027, pg_temp.set_mesa(p_lote, 'H46-B-M', 2027, 1763)),
    pg_temp.reg('H46-T5-V', 2027, pg_temp.set_mesa(p_lote, 'H46-T5-V', 2027, 66)),
    pg_temp.reg('H46-T5-M', 2027, pg_temp.set_mesa(p_lote, 'H46-T5-M', 2027, 234)),
    pg_temp.reg('H46-T4-M', 2026, pg_temp.set_mesa(p_lote, 'H46-T4-M', 2026, 481))) $f$;

create or replace function pg_temp.lam_l1(p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object('lamina_id', 'h46-l1', 'resultado', 'escrita', 'decision_lamina_id', '00000000-0000-4000-8000-000000046801',
           'valor', 2797, 'gml', jsonb_build_array(jsonb_build_object('gml_id', '00000000-0000-4000-8000-000000046301', 'filas', 6))) || p_extra $f$;

create or replace function pg_temp.p_l1(p_lote uuid, p_perfil integer default 46901, p_casilla boolean default true,
                                        p_lote_extra jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select jsonb_build_object(
    'lote', pg_temp.lote(p_lote, 'mesa', p_perfil, p_lote_extra),
    'laminas', jsonb_build_array(pg_temp.lam_l1(jsonb_build_object('sobrescribir_ajeno', p_casilla))),
    'registros', pg_temp.regs_l1(p_lote),
    'tiendas', jsonb_build_array(pg_temp.ti('00000000-0000-4000-8000-000000046601', 3081), pg_temp.ti('00000000-0000-4000-8000-000000046602', 300))) $f$;

create or replace function pg_temp.md(p jsonb) returns jsonb language plpgsql as $f$
begin
  return public.aplicar_decision_mesa(p);
exception when others then
  return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
end
$f$;

-- Ejecuta y DESHACE (subtransacción): devuelve la respuesta (o el error) sin dejar nada escrito.
create or replace function pg_temp.md_y_vuelve(p jsonb) returns jsonb language plpgsql as $f$
declare
  v jsonb;
begin
  begin
    v := public.aplicar_decision_mesa(p);
    raise exception 'md_y_vuelve' using errcode = 'P0V01';
  exception
    when sqlstate 'P0V01' then
      return v;
    when others then
      return jsonb_build_object('error', sqlstate, 'msg', sqlerrm);
  end;
end
$f$;

create temp table res (k text primary key, v jsonb);

create or replace function pg_temp.nada_escrito() returns boolean language sql as $f$
  select not exists (select 1 from antes b join public.proyeccion_fila_anios a on a.id = b.id where a.updated_at <> b.updated_at)
     and not exists (select 1 from antes_t b join public.proyeccion_tiendas t on t.id = b.id where t.updated_at <> b.updated_at)
     and not exists (select 1 from public.proyeccion_lotes l where l.proyeccion_id = '00000000-0000-4000-8000-000000046401'::uuid) $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Rechazos (MD001..MD011): en cada uno, nada escrito
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values
  ('cerrada', pg_temp.md(pg_temp.p_l1(pg_temp.id(46101)) || jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46101), 'mesa', 46901, '{}', pg_temp.id(46402))))),
  ('no_encontrada', pg_temp.md(pg_temp.p_l1(pg_temp.id(46102), 46901, true, jsonb_build_object('proyeccion_id', pg_temp.id(46777))))),
  ('calc', pg_temp.md(pg_temp.p_l1(pg_temp.id(46103), 46901, true, jsonb_build_object('calculado_at_esperado', '2026-12-01T09:00:00.464647+00:00')))),
  ('otro_anio', pg_temp.md(pg_temp.p_l1(pg_temp.id(46104)) || jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46104), 'mesa', 46901, '{}', pg_temp.id(46403))))),
  ('tipo', pg_temp.md(pg_temp.p_l1(pg_temp.id(46105), 46901, true, '{"tipo": "aprobar"}'))),
  ('rev_sin_deshace', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46106), 'revertir_mesa')))),
  ('mesa_con_deshace', pg_temp.md(pg_temp.p_l1(pg_temp.id(46107), 46901, true, jsonb_build_object('deshace_lote_id', pg_temp.id(46801))))),
  ('sin_laminas', pg_temp.md(pg_temp.p_l1(pg_temp.id(46108)) || '{"laminas": []}')),
  ('comprador', pg_temp.md(pg_temp.p_l1(pg_temp.id(46109), 46904))),
  ('sin_perfil', pg_temp.md(pg_temp.p_l1(pg_temp.id(46110)) || jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46110)) - 'perfil_id'))),
  ('rechazo_en_mesa', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46111)), '{registros,0,rechazo}', '"cambiada_despues"'))),
  ('obj_sin_nueve', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46112)), '{registros,0,set}', pg_temp.set_mesa(pg_temp.id(46112), 'H46-B-R', 2026, 216) - 'decidido_por_nombre'))),
  ('obj_propuesta', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46113)), '{registros,0,set,origen}', '"propuesta"'))),
  ('obj_otro_lote', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46114)), '{registros,0,set,decision_lote_id}', to_jsonb(pg_temp.id(46999))))),
  ('fuera_lista', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46115)), '{registros,0,set,activo}', 'false'))),
  ('no_obj_decision', pg_temp.md(jsonb_set(jsonb_set(pg_temp.p_l1(pg_temp.id(46116)), '{registros,0,objetivo}', 'false'), '{registros,0,set}', '{"decidido": 3}'))),
  ('gml_ajeno', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46117)), '{registros,9}', pg_temp.reg('H46-G2-T4-M', 2026, '{"propuesto": 300}'::jsonb, false)))),
  ('lamina_no_escrita', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46118)), '{registros,0,lamina_id}', '"h46-l2"'))),
  ('decision_ajena', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46119)), '{laminas,0,decision_lamina_id}', to_jsonb(pg_temp.id(46802))))),
  ('clave_ajena', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46120)), '{registros,0,fila_clave}', '"H46-B-V"'))),
  ('reg_repetido', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46121)), '{registros,9}', pg_temp.reg('H46-B-R', 2026, pg_temp.set_mesa(pg_temp.id(46121), 'H46-B-R', 2026, 216))))),
  ('tienda_propuesta', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46122)), '{tiendas,0,set,origen}', '"propuesta"'))),
  ('escrita_sin_decision', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46123)), '{laminas,0}', pg_temp.lam_l1() - 'decision_lamina_id'))),
  ('l3_retirada', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46124)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l3', 'resultado', 'sin_cambios', 'decision_lamina_id', pg_temp.id(46803)))))),
  ('l4_superada', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46125)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l4', 'resultado', 'adoptada', 'decision_lamina_id', pg_temp.id(46805)))))),
  ('filas_gml', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46126)), '{laminas,0,gml,0,filas}', '7'))),
  ('desfase', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46127)), '{registros,8}', pg_temp.reg('H46-T4-M', 2026, pg_temp.set_mesa(pg_temp.id(46127), 'H46-T4-M', 2026, 481), true, 'h46-l1', interval '1 microsecond')))),
  ('desfase_tienda', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46128)), '{tiendas,0,updated_at_esperado}', '"2026-12-01T08:30:00.464647+00:00"'))),
  ('ajeno_planner', pg_temp.md(pg_temp.p_l1(pg_temp.id(46129), 46902, true))),
  ('ajeno_admin_sin_casilla', pg_temp.md(pg_temp.p_l1(pg_temp.id(46130), 46901, false))),
  ('meses', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46131)), '{registros,3,set,meses}', to_jsonb(pg_temp.meses_s(234)))));

update proyecciones set calculando_desde = now() where id = pg_temp.id(46401);
insert into res values ('vivo', pg_temp.md(pg_temp.p_l1(pg_temp.id(46132))));
update proyecciones set calculando_desde = null where id = pg_temp.id(46401);

-- MD008 por composición (E3, E1c): la aprobación de L1 se hizo con {G1}. (a) Se saca G1 de la lámina (vínculo inactivo) y (b) se le añade
-- un GML nuevo: en los dos casos la aprobación está desactualizada y no se escribe, aunque siga siendo la última aprobación. Luego se deja como estaba.
insert into lineas (codigo, nombre, temporada) values ('H46L5', 'LINEA G5 H46', 'Todo el año');
insert into genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion)
select pg_temp.id(46305), g.id, mu.id, l.id, 'GML'
  from lineas l, mundos mu, generos g where l.codigo = 'H46L5' and mu.codigo = 'H46M' and g.codigo = 'H46G';
update lamina_gml set activo = false where lamina_id = 'h46-l1' and gml_id = pg_temp.id(46301);
insert into res values ('comp_falta', pg_temp.md(pg_temp.p_l1(pg_temp.id(46134))));
update lamina_gml set activo = true where lamina_id = 'h46-l1' and gml_id = pg_temp.id(46301);
insert into lamina_gml (lamina_id, gml_id, rol) values ('h46-l1', pg_temp.id(46305), 'propio');
insert into res values ('comp_sobra', pg_temp.md(pg_temp.p_l1(pg_temp.id(46135))));
insert into res values ('comp_sobra_adopta', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46136)), 'laminas', jsonb_build_array(
  jsonb_build_object('lamina_id', 'h46-l1', 'resultado', 'adoptada', 'decision_lamina_id', pg_temp.id(46801), 'valor', 2797)))));
update lamina_gml set activo = false where lamina_id = 'h46-l1' and gml_id = pg_temp.id(46305);

insert into r (caso, ok) values
  ('proyeccion cerrada: MD001 proyeccion_cerrada', (select v ->> 'error' = 'MD001' and v ->> 'msg' = 'proyeccion_cerrada' from res where k = 'cerrada')),
  ('proyeccion inexistente: MD001 proyeccion_no_encontrada', (select v ->> 'error' = 'MD001' and v ->> 'msg' = 'proyeccion_no_encontrada' from res where k = 'no_encontrada')),
  ('calculo vivo: MD002', (select v ->> 'error' = 'MD002' from res where k = 'vivo')),
  ('calculado_at distinto por 1 microsegundo: MD003 datos_cambiaron', (select v ->> 'error' = 'MD003' from res where k = 'calc')),
  ('proyeccion de otro anio que el lote: MD011', (select v ->> 'error' = 'MD011' from res where k = 'otro_anio')),
  ('tipo de 07g en la funcion de la mesa: MD011', (select v ->> 'error' = 'MD011' from res where k = 'tipo')),
  ('revertir_mesa sin deshace_lote_id y mesa con deshace_lote_id: MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('rev_sin_deshace', 'mesa_con_deshace'))),
  ('lote mesa sin laminas: MD011', (select v ->> 'error' = 'MD011' from res where k = 'sin_laminas')),
  ('perfil comprador o sin perfil_id: MD011 (el rol sale de perfiles, no del cuerpo)',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('comprador', 'sin_perfil'))
    and (select v ->> 'msg' like '%perfil_no_valido%' from res where k = 'comprador')),
  ('registro con rechazo en un lote mesa (todo o nada): MD011', (select v ->> 'error' = 'MD011' from res where k = 'rechazo_en_mesa')),
  ('objetivo sin las nueve columnas, con origen propuesta o con decision_lote_id de otro lote: MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('obj_sin_nueve', 'obj_propuesta', 'obj_otro_lote'))),
  ('columna fuera de la lista fija (activo) y no objetivo con columna de decision: MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('fuera_lista', 'no_obj_decision'))),
  ('R26: un registro de un GML que no es de la lamina (G2 en L1): MD011',
    (select v ->> 'error' = 'MD011' and v ->> 'msg' like '%GML de la lamina%' from res where k = 'gml_ajeno')),
  ('registro de una lamina que no esta escrita en el lote, decision de otra lamina, fila_clave ajena, registro repetido: MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('lamina_no_escrita', 'decision_ajena', 'clave_ajena', 'reg_repetido'))),
  ('total de tienda sin origen manual y lamina escrita sin decision: MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('tienda_propuesta', 'escrita_sin_decision'))),
  ('MD008: aprobacion retirada (L3) y aprobacion superada por otra (L4) -> decision_no_vigente',
    (select bool_and(v ->> 'error' = 'MD008') from res where k in ('l3_retirada', 'l4_superada'))
    and (select v ->> 'msg' = 'decision_no_vigente: h46-l3' from res where k = 'l3_retirada')),
  ('MD008 por composicion: la aprobacion vigente de L1 se hizo con {G1}; sin G1 (vinculo inactivo) o con un GML de mas, ni se escribe ni se adopta',
    (select bool_and(v ->> 'error' = 'MD008' and v ->> 'msg' = 'decision_no_vigente: h46-l1') from res where k in ('comp_falta', 'comp_sobra', 'comp_sobra_adopta'))),
  ('MD006: el GML tiene otro numero de filas activas que el simulado -> filas_cambiaron',
    (select v ->> 'error' = 'MD006' and v ->> 'msg' like 'filas_cambiaron: 00000000-0000-4000-8000-000000046301' from res where k = 'filas_gml')),
  ('MD007: un registro (1 us) o un total de tienda con updated_at distinto -> cambio_concurrente',
    (select bool_and(v ->> 'error' = 'MD007') from res where k in ('desfase', 'desfase_tienda'))),
  ('MD009 [D4]: el planner no sobrescribe la fila de Planner B aunque mande la casilla; el admin sin casilla tampoco',
    (select bool_and(v ->> 'error' = 'MD009' and v ->> 'msg' = 'manual_ajeno_sin_confirmar: h46-l1') from res where k in ('ajeno_planner', 'ajeno_admin_sin_casilla'))),
  ('MD010: meses que no suman el decidido -> meses_no_cuadran (y lo ya escrito de la tanda se deshace)',
    (select v ->> 'error' = 'MD010' and v ->> 'msg' = 'meses_no_cuadran: H46-B-R#2027' from res where k = 'meses')),
  ('R28: ninguno de los rechazos dejo lotes, lineas, registros ni totales cambiados', pg_temp.nada_escrito());

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Caso F: escribir L1 como admin con la casilla del manual ajeno
-- ---------------------------------------------------------------------------------------------------------------------
insert into res values ('f', pg_temp.md(pg_temp.p_l1(pg_temp.id(46001))));

insert into r (caso, ok) values
  ('F: escribe sin error, repetido false, tipo mesa', (select v ->> 'error' is null and (v ->> 'repetido')::boolean = false and v ->> 'tipo' = 'mesa' from res where k = 'f')),
  ('F: base 2027 Reconocido / Valor / Mid Value = 235 / 499 / 1763 (Σ 2497 = d_siguiente.tiendas)',
    (pg_temp.a('H46-B-R', 2027)).decidido = 235 and (pg_temp.a('H46-B-V', 2027)).decidido = 499 and (pg_temp.a('H46-B-M', 2027)).decidido = 1763),
  ('F: filas de T5 2027 Valor / Mid Value = 66 / 234 (Σ 300 = d_siguiente.aperturas)',
    (pg_temp.a('H46-T5-V', 2027)).decidido = 66 and (pg_temp.a('H46-T5-M', 2027)).decidido = 234),
  ('F: base 2026 = 216 / 458 / 1422 y fila de T4 = 481; R22: Σ base + R511 de 2026 = 2577 = d_cierre',
    (pg_temp.a('H46-B-R', 2026)).decidido = 216 and (pg_temp.a('H46-B-V', 2026)).decidido = 458 and (pg_temp.a('H46-B-M', 2026)).decidido = 1422
    and (pg_temp.a('H46-T4-M', 2026)).decidido = 481
    and (select sum(coalesce(a.decidido, a.propuesto)) from proyeccion_fila_anios a join proyeccion_filas f on f.id = a.fila_id
          where f.gml_id = pg_temp.id(46301) and f.proyeccion_id = pg_temp.id(46401) and a.anio = 2026) = 2577),
  ('F: R23: ningun registro de 2026 bajo su vendido y los meses de enero a noviembre intactos',
    (select bool_and(a.decidido >= a.vendido and a.meses[1:11] = b.meses[1:11]) from antes b join proyeccion_fila_anios a on a.id = b.id
      where b.anio = 2026 and b.clave in ('H46-B-R', 'H46-B-V', 'H46-B-M', 'H46-T4-M'))),
  ('F: Σ meses = vigente en los nueve registros escritos; origen manual, decision_lote_id = el lote, autor = quien aprobo (Planner H46)',
    (select count(*) = 9 and bool_and((select sum(x) from unnest(a.meses) x) = a.decidido and a.origen = 'manual'
                                      and a.decision_lote_id = pg_temp.id(46001) and a.decidido_por_nombre = 'Planner H46' and a.decision_ia_fila_id is null)
       from proyeccion_fila_anios a where a.decision_lote_id = pg_temp.id(46001))),
  ('F: total de T4 2026 3000 -> 3081 y total de T5 2027 null -> 300, origen manual',
    (select decidido = 3081 and origen = 'manual' from proyeccion_tiendas where id = pg_temp.id(46601))
    and (select decidido = 300 and origen = 'manual' from proyeccion_tiendas where id = pg_temp.id(46602))),
  ('F: R26: las filas de otra lamina (G2, incluida su fila de T4) no cambian ni de updated_at',
    not exists (select 1 from antes b join proyeccion_fila_anios a on a.id = b.id
                 where b.clave in ('H46-G2-V', 'H46-G2-T4-M', 'H46-GR-V', 'H46-GU-V', 'H46-C-V') and a.updated_at <> b.updated_at)),
  ('F: una linea de lamina (escrita, valor 2797, con su decision), nueve de registro (aplicada, fuente mesa, con anterior y decision) y dos de tienda',
    (select count(*) = 1 from proyeccion_lote_filas where lote_id = pg_temp.id(46001) and objetivo = 'lamina' and fila_clave = 'lamina:h46-l1'
       and gm_clave = 'lamina' and anio = 2026 and resultado = 'escrita' and valor = 2797 and decision_lamina_id = pg_temp.id(46801) and fila_id is null)
    and (select count(*) = 9 and bool_and(resultado = 'aplicada' and fuente = 'mesa' and anterior is not null and decision_lamina_id = pg_temp.id(46801)
                                          and fila_id is not null and tienda_id is null)
           from proyeccion_lote_filas where lote_id = pg_temp.id(46001) and objetivo = 'fila_anio')
    and (select count(*) = 2 and bool_and(gm_clave = 'tienda' and fila_clave = 'tienda:' || tienda_id::text and decision_lamina_id is null)
           from proyeccion_lote_filas where lote_id = pg_temp.id(46001) and objetivo = 'tienda')),
  ('F: anterior de Valor 2027 = el manual de Planner B (520) y la linea guarda decidido_anterior 520 y valor 499',
    (select (anterior ->> 'decidido')::int = 520 and anterior ->> 'origen' = 'manual' and anterior ->> 'decidido_por_nombre' = 'Planner B'
            and (anterior ->> 'vigente')::int = 520 and decidido_anterior = 520 and valor = 499
       from proyeccion_lote_filas where lote_id = pg_temp.id(46001) and fila_clave = 'H46-B-V' and anio = 2027)),
  ('F: linea de T4 con anterior 3000 (Planner B) y delta_por_gml; valor 3081',
    (select (anterior ->> 'decidido')::int = 3000 and anterior ->> 'decidido_por_nombre' = 'Planner B' and (anterior #>> '{delta_por_gml,00000000-0000-4000-8000-000000046301}')::int = 81
            and valor = 3081 and decidido_anterior = 3000 and anio = 2026 and tienda_id = pg_temp.id(46324)
       from proyeccion_lote_filas where lote_id = pg_temp.id(46001) and objetivo = 'tienda' and anio = 2026)),
  ('F: resumen: forma de 07g (pedidas 9, aplicadas 9, por_fuente mesa) y mesa (laminas, gml 1, registros 9, unidades por anio, 1 ajena, 2 totales)',
    (select l.resumen #>> '{pedidas}' = '9' and l.resumen #>> '{aplicadas}' = '9' and l.resumen -> 'rechazadas' = '{}'::jsonb
            and l.resumen #> '{por_fuente,ia}' = '{"filas": 0, "unidades": 0}'::jsonb and l.resumen #>> '{por_fuente,mesa,filas}' = '9'
            and l.resumen #>> '{por_fuente,mesa,unidades}' = '5374'
            and l.resumen #> '{mesa,laminas}' = '{"escrita": 1}'::jsonb and l.resumen #>> '{mesa,gml}' = '1' and l.resumen #>> '{mesa,registros}' = '9'
            and l.resumen #> '{mesa,unidades_por_anio,2026}' = '{"antes": 2610, "despues": 2577}'::jsonb
            and l.resumen #> '{mesa,unidades_por_anio,2027}' = '{"antes": 2890, "despues": 2797}'::jsonb
            and l.resumen #> '{mesa,manual_sobrescritas}' = '{"propias": 0, "ajenas": 1, "mesa_copiada": 0}'::jsonb
            and l.resumen #>> '{mesa,totales_tienda}' = '2'
       from proyeccion_lotes l where l.id = pg_temp.id(46001))),
  ('F: cabecera tipo mesa, anio 2026, perfil = quien escribe, revierte y deshace nulos, calculado_at de la proyeccion',
    exists (select 1 from proyeccion_lotes l where l.id = pg_temp.id(46001) and l.tipo = 'mesa' and l.anio = 2026 and l.perfil_id = pg_temp.id(46901)
              and l.revierte_lote_id is null and l.deshace_lote_id is null and l.calculado_at_proyeccion = timestamptz '2026-12-01 09:00:00.464646+00')),
  ('F: la respuesta trae resumen, 1 lamina, 9 registros y 2 tiendas',
    (select v -> 'resumen' = (select resumen from proyeccion_lotes where id = pg_temp.id(46001)) and jsonb_array_length(v -> 'laminas') = 1
            and v #>> '{laminas,0,lamina_id}' = 'h46-l1' and jsonb_array_length(v -> 'registros') = 9 and jsonb_array_length(v -> 'tiendas') = 2 from res where k = 'f'));

-- Idempotencia (R28): mismo lote -> repetido y nada nuevo; mismo id con otra huella -> MD004; otro lote con lo ya leído -> MD007.
insert into res values
  ('f_rep', pg_temp.md(pg_temp.p_l1(pg_temp.id(46001)))),
  ('f_ajeno', pg_temp.md(pg_temp.p_l1(pg_temp.id(46001), 46901, true, jsonb_build_object('huella_cuerpo', repeat('a', 64))))),
  ('f_viejo', pg_temp.md(jsonb_set(pg_temp.p_l1(pg_temp.id(46133)), '{registros,0,updated_at_esperado}',
     to_jsonb(pg_temp.iso((select updated_at from antes where clave = 'H46-B-R' and anio = 2026))))));
insert into r (caso, ok) values
  ('idempotencia: mismo lote -> repetido true, misma respuesta y ninguna linea nueva',
    (select (v ->> 'repetido')::boolean and v -> 'resumen' = (select v -> 'resumen' from res where k = 'f') from res where k = 'f_rep')
    and (select count(*) from proyeccion_lote_filas where lote_id = pg_temp.id(46001)) = 12),
  ('idempotencia: mismo id con otra huella -> MD004 lote_ajeno', (select v ->> 'error' = 'MD004' from res where k = 'f_ajeno')),
  ('otro lote con los updated_at de antes de escribir -> MD007 y ningun lote nuevo',
    (select v ->> 'error' = 'MD007' from res where k = 'f_viejo') and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46133)));

-- M14 (R30): la clase mesa.
insert into res values ('tab', public.tablero_proyeccion(pg_temp.id(46401), '{}'::jsonb));
insert into r (caso, ok) values
  ('M14: decisiones.mesa 2027 = 5 registros y 2797 u; 2026 = 4 y 2577; lote en 0; la fila de Planner B ya no cuenta como manual',
    (select v #> '{anios,1,decisiones,mesa}' = '{"n": 5, "u": 2797}'::jsonb and v #> '{anios,0,decisiones,mesa}' = '{"n": 4, "u": 2577}'::jsonb
            and v #> '{anios,1,decisiones,lote}' = '{"n": 0, "u": 0}'::jsonb and v #>> '{anios,1,anio}' = '2027'
            and v #> '{anios,1,decisiones,manual}' = '{"n": 3, "u": 1651}'::jsonb from res where k = 'tab')),
  ('M14: la huella del tablero es la de huella_proyeccion (no cambia por la clase nueva)',
    (select v ->> 'huella' = public.huella_proyeccion(pg_temp.id(46401)) from res where k = 'tab'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Adopción (§5.9), proyección copiada (I9) y mal clasificado (B5)
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('copiada_de_id: uuid nulo sin default, FK a proyecciones con on delete set null e indice',
    (select count(*) = 1 from information_schema.columns where table_schema = 'public' and table_name = 'proyecciones'
       and column_name = 'copiada_de_id' and data_type = 'uuid' and is_nullable = 'YES' and column_default is null)
    and (select confdeltype = 'n' and confrelid = 'public.proyecciones'::regclass from pg_constraint where conname = 'proyecciones_copiada_de_id_fkey')
    and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'proyecciones_copiada_de_id_idx'));

-- QA final (I9 / [D4]): la fila GR de L5 lleva la nota «Mesa de decisión…» de quien aprobó L5, pero alguien la volvió a fijar a mano DESPUÉS de
-- crear la copia (Por línea conservaba la nota). Planner B (planner) escribe solo esa fila: es AJENA -> MD009, nada escrito. Lo mismo con la fecha
-- de antes en una proyección que NO es copia. Después se deja todo como estaba.
update proyeccion_fila_anios a set decidido_at = now() + interval '1 minute' from proyeccion_filas f
 where f.id = a.fila_id and f.clave = 'H46-GR-V' and a.anio = 2027;
create or replace function pg_temp.p_l5_planner_b(p_lote uuid) returns jsonb language sql as $f$
  select jsonb_build_object('lote', pg_temp.lote(p_lote, 'mesa', 46903), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita_parcial', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1000)),
     'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(p_lote, 'H46-GR-V', 2027, 1000, 'h46-l5'), true, 'h46-l5'))) $f$;
insert into res values ('l5_editada_despues', pg_temp.md(pg_temp.p_l5_planner_b(pg_temp.id(46205))));
update proyeccion_fila_anios a set decidido_at = timestamptz '2026-11-25 10:00:00.464646+00' from proyeccion_filas f
 where f.id = a.fila_id and f.clave = 'H46-GR-V' and a.anio = 2027;
update proyecciones set copiada_de_id = null where id = pg_temp.id(46401);
insert into res values ('l5_sin_copia', pg_temp.md(pg_temp.p_l5_planner_b(pg_temp.id(46206))));
update proyecciones set copiada_de_id = pg_temp.id(46402) where id = pg_temp.id(46401);
insert into r (caso, ok) values
  ('QA final: fila con nota «Mesa de decisión…» de quien aprobo, fijada a mano DESPUES de crear la copia: ajena para un planner -> MD009 y nada escrito',
    (select v ->> 'error' = 'MD009' from res where k = 'l5_editada_despues') and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46205))
    and (pg_temp.a('H46-GR-V', 2027)).decidido = 900),
  ('QA final: la misma fila (decidida antes) en una proyeccion que NO es copia: ajena para un planner -> MD009',
    (select v ->> 'error' = 'MD009' from res where k = 'l5_sin_copia') and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46206)));

-- Recheck de QA (H1): la fila GR la firmó Planner B, que NO aprobó L5. Sin un lote suyo de L5 en el origen es ajena para otro planner (MD009);
-- con un lote `mesa` suyo en la proyección de ORIGEN (C), anterior a la copia, que escribió L5, es mesa_copiada; si ese lote se deshizo antes de
-- la copia, vuelve a ser ajena. Cada intento se deshace (md_y_vuelve); al final GR vuelve a la firma de quien aprobó.
update proyeccion_fila_anios a set decidido_por_id = pg_temp.id(46903), decidido_por_nombre = 'Planner B' from proyeccion_filas f
 where f.id = a.fila_id and f.clave = 'H46-GR-V' and a.anio = 2027;
create or replace function pg_temp.p_l5_planner(p_lote uuid) returns jsonb language sql as $f$
  select jsonb_build_object('lote', pg_temp.lote(p_lote, 'mesa', 46902), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita_parcial', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1000)),
     'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(p_lote, 'H46-GR-V', 2027, 1000, 'h46-l5'), true, 'h46-l5'))) $f$;
insert into res values ('l5_firma_sin_lote', pg_temp.md_y_vuelve(pg_temp.p_l5_planner(pg_temp.id(46221))));
insert into proyeccion_lotes (id, confirmacion_id, proyeccion_id, tipo, anio, huella_cuerpo, calculado_at_proyeccion, resumen, perfil_id,
    usuario_nombre, created_at)
values (pg_temp.id(46231), pg_temp.id(46231), pg_temp.id(46402), 'mesa', 2026, md5('o46231') || md5('humo46'), timestamptz '2026-11-25 09:00:00+00',
        '{}'::jsonb, pg_temp.id(46903), 'Planner B', timestamptz '2026-11-25 09:59:00+00');
insert into proyeccion_lote_filas (lote_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id)
values (pg_temp.id(46231), 'lamina:h46-l5', '', 2026, 'mesa', 'escrita', 1000, 'lamina', pg_temp.id(46807));
insert into res values ('l5_firma_con_lote', pg_temp.md_y_vuelve(pg_temp.p_l5_planner(pg_temp.id(46222))));
insert into proyeccion_lotes (id, confirmacion_id, proyeccion_id, tipo, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion, resumen,
    perfil_id, usuario_nombre, created_at)
values (pg_temp.id(46232), pg_temp.id(46232), pg_temp.id(46402), 'revertir_mesa', pg_temp.id(46231), 2026, md5('o46232') || md5('humo46'),
        timestamptz '2026-11-25 09:00:00+00', '{}'::jsonb, pg_temp.id(46903), 'Planner B', timestamptz '2026-11-25 10:30:00+00');
insert into res values ('l5_firma_lote_deshecho', pg_temp.md_y_vuelve(pg_temp.p_l5_planner(pg_temp.id(46223))));
update proyeccion_fila_anios a set decidido_por_id = pg_temp.id(46902), decidido_por_nombre = 'Planner H46' from proyeccion_filas f
 where f.id = a.fila_id and f.clave = 'H46-GR-V' and a.anio = 2027;
insert into r (caso, ok) values
  ('H1: fila copiada firmada por quien NO aprobo y sin lote suyo de la lamina en el origen: ajena para otro planner -> MD009',
    (select v ->> 'error' = 'MD009' from res where k = 'l5_firma_sin_lote')),
  ('H1: con un lote mesa suyo de la lamina en la proyeccion de origen (antes de la copia): mesa_copiada, sin MD009',
    (select v ->> 'error' is null and v #> '{resumen,mesa,manual_sobrescritas}' = '{"propias": 0, "ajenas": 0, "mesa_copiada": 1}'::jsonb
       from res where k = 'l5_firma_con_lote')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46222)) and (pg_temp.a('H46-GR-V', 2027)).decidido = 900),
  ('H1: si ese lote del origen se deshizo antes de la copia, vuelve a ser ajena -> MD009',
    (select v ->> 'error' = 'MD009' from res where k = 'l5_firma_lote_deshecho'));

insert into res values
  ('adopta_vieja', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46201)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l2', 'resultado', 'adoptada', 'decision_lamina_id', pg_temp.id(46802), 'valor', 601,
       'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.id(46302), 'filas', 2)),
       'lectura', jsonb_build_array(jsonb_build_object('id', (pg_temp.a('H46-G2-V', 2027)).id, 'updated_at_esperado', '2026-12-01T08:00:00.000000+00:00'))))))),
  ('adopta', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46202)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l2', 'resultado', 'adoptada', 'decision_lamina_id', pg_temp.id(46802), 'valor', 601,
       'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.id(46302), 'filas', 2)),
       'lectura', jsonb_build_array(jsonb_build_object('id', (pg_temp.a('H46-G2-V', 2027)).id, 'updated_at_esperado', pg_temp.iso((pg_temp.a('H46-G2-V', 2027)).updated_at)))))))),
  ('l5', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46203)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita_parcial', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1000)),
     'registros', jsonb_build_array(
       pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(pg_temp.id(46203), 'H46-GR-V', 2027, 1000, 'h46-l5'), true, 'h46-l5'),
       pg_temp.reg('H46-GU-V', 2027, pg_temp.set_mesa(pg_temp.id(46203), 'H46-GU-V', 2027, 0, 'h46-l5'), true, 'h46-l5')))));
insert into r (caso, ok) values
  ('adopcion con un registro cambiado desde la simulacion -> MD007', (select v ->> 'error' = 'MD007' from res where k = 'adopta_vieja')),
  ('adopcion: lote mesa con SOLO la linea de lamina adoptada (valor 601) y ningun registro ni updated_at cambiado (R25)',
    (select v ->> 'error' is null from res where k = 'adopta')
    and (select count(*) = 1 and bool_and(objetivo = 'lamina' and resultado = 'adoptada' and valor = 601 and decision_lamina_id = pg_temp.id(46802))
           from proyeccion_lote_filas where lote_id = pg_temp.id(46202))
    and (select (pg_temp.a('H46-G2-V', 2027)).updated_at = updated_at and (pg_temp.a('H46-G2-V', 2027)).origen = 'manual'
              and (pg_temp.a('H46-G2-V', 2027)).decision_lote_id is null from antes where clave = 'H46-G2-V')),
  ('I9 y B5: L5 se escribe como admin SIN casilla: la fila copiada («Mesa de decisión…» de quien aprobo L5) es mesa_copiada y la del admin, propia',
    (select v ->> 'error' is null and v #> '{resumen,mesa,manual_sobrescritas}' = '{"propias": 1, "ajenas": 0, "mesa_copiada": 1}'::jsonb from res where k = 'l5')),
  ('escrita_parcial (la tanda escribe solo parte de los GML de la lamina) escribe sus registros como escrita y guarda la linea con ese resultado',
    (select count(*) = 1 from proyeccion_lote_filas where lote_id = pg_temp.id(46203) and objetivo = 'lamina' and resultado = 'escrita_parcial'
       and decision_lamina_id = pg_temp.id(46807))
    and (select count(*) = 2 from proyeccion_lote_filas where lote_id = pg_temp.id(46203) and objetivo = 'fila_anio' and resultado = 'aplicada')),
  ('B5: el GML destino recibe 1000 y el mal clasificado 0 en Y+1 (R26 acepta el GML mal_clasificado de la lamina)',
    (pg_temp.a('H46-GR-V', 2027)).decidido = 1000 and (pg_temp.a('H46-GU-V', 2027)).decidido = 0
    and (pg_temp.a('H46-GU-V', 2027)).meses = array[0,0,0,0,0,0,0,0,0,0,0,0]);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Deshacer (revertir_mesa) el lote de L1. Antes, alguien cambia Mid Value 2027 en Por línea (queda cambiada_despues).
-- Tras QA: una segunda adopción (otro lote_id, p. ej. dos sesiones que simularon a la vez) de la misma decisión no duplica el lote.
insert into res values
  ('adopta_otra_vez', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46204)), 'laminas', jsonb_build_array(
     jsonb_build_object('lamina_id', 'h46-l2', 'resultado', 'adoptada', 'decision_lamina_id', pg_temp.id(46802), 'valor', 601,
       'gml', jsonb_build_array(jsonb_build_object('gml_id', pg_temp.id(46302), 'filas', 2)),
       'lectura', jsonb_build_array(jsonb_build_object('id', (pg_temp.a('H46-G2-V', 2027)).id, 'updated_at_esperado', pg_temp.iso((pg_temp.a('H46-G2-V', 2027)).updated_at))))))));
insert into r (caso, ok) values
  ('adoptar otra vez la misma decision ya adoptada (otro lote) -> MD007 ya_adoptada y ningun lote nuevo',
    (select v ->> 'error' = 'MD007' and v ->> 'msg' like 'cambio_concurrente: ya_adoptada%' from res where k = 'adopta_otra_vez')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46204)));

-- ---------------------------------------------------------------------------------------------------------------------
update proyeccion_fila_anios a set decidido = 1700, decision_lote_id = null, nota = 'cambiada en por linea', meses = pg_temp.meses_s(1700)
  from proyeccion_filas f where f.id = a.fila_id and f.clave = 'H46-B-M' and a.anio = 2027;

create or replace function pg_temp.rev(p_clave text, p_anio integer, p_ajuste jsonb default '{}'::jsonb) returns jsonb language sql as $f$
  select pg_temp.reg(p_clave, p_anio,
           (select lf.anterior - 'vigente' from public.proyeccion_lote_filas lf
             where lf.lote_id = '00000000-0000-4000-8000-000000046001'::uuid and lf.fila_clave = p_clave and lf.anio = p_anio)
           || jsonb_build_object('meses', to_jsonb((select b.meses from antes b where b.clave = p_clave and b.anio = p_anio))) || p_ajuste,
           true, null) - 'lamina_id' $f$;

create or replace function pg_temp.p_rev(p_lote uuid, p_regs jsonb, p_deshace uuid default '00000000-0000-4000-8000-000000046001'::uuid)
  returns jsonb language sql as $f$
  select jsonb_build_object('lote', pg_temp.lote(p_lote, 'revertir_mesa', 46902, jsonb_build_object('deshace_lote_id', p_deshace)),
    'registros', p_regs,
    'tiendas', jsonb_build_array(
      pg_temp.ti('00000000-0000-4000-8000-000000046601', 3000, (select jsonb_build_object('decidido', 3000, 'origen', b.origen, 'nota', b.nota,
           'propuesta_al_decidir', b.propuesta_al_decidir, 'decidido_at', b.decidido_at, 'decidido_por_id', b.decidido_por_id,
           'decidido_por_nombre', b.decidido_por_nombre) from antes_t b where b.id = '00000000-0000-4000-8000-000000046601'::uuid)),
      pg_temp.ti('00000000-0000-4000-8000-000000046602', null, '{"decidido": null, "origen": null, "nota": null, "propuesta_al_decidir": null, "decidido_at": null, "decidido_por_id": null, "decidido_por_nombre": null}'::jsonb))) $f$;

create or replace function pg_temp.regs_rev() returns jsonb language sql as $f$
  select jsonb_build_array(pg_temp.rev('H46-B-R', 2026), pg_temp.rev('H46-B-V', 2026), pg_temp.rev('H46-B-M', 2026),
           pg_temp.rev('H46-B-R', 2027), pg_temp.rev('H46-B-V', 2027),
           jsonb_build_object('id', (pg_temp.a('H46-B-M', 2027)).id, 'fila_clave', 'H46-B-M', 'anio', 2027, 'rechazo', 'cambiada_despues', 'valor_actual', 1700),
           pg_temp.rev('H46-T5-V', 2027), pg_temp.rev('H46-T5-M', 2027), pg_temp.rev('H46-T4-M', 2026)) $f$;

insert into res values
  ('rev_no_mesa', pg_temp.md(pg_temp.p_rev(pg_temp.id(46301), '[]'::jsonb, pg_temp.id(46777)))),
  ('rev_set_distinto', pg_temp.md(pg_temp.p_rev(pg_temp.id(46302), jsonb_set(pg_temp.regs_rev(), '{0,set,decidido}', '999')))),
  ('rev_sin_rechazo', pg_temp.md(pg_temp.p_rev(pg_temp.id(46303), jsonb_set(pg_temp.regs_rev(), '{5}',
     pg_temp.rev('H46-B-M', 2027))))),
  ('rev_con_laminas', pg_temp.md(pg_temp.p_rev(pg_temp.id(46304), pg_temp.regs_rev()) || jsonb_build_object('laminas', jsonb_build_array(pg_temp.lam_l1()))));
insert into res values
  ('rev_rechazo_ajeno', pg_temp.md(pg_temp.p_rev(pg_temp.id(46307), pg_temp.regs_rev() || jsonb_build_array(
     jsonb_build_object('id', (pg_temp.a('H46-G2-V', 2027)).id, 'fila_clave', 'H46-G2-V', 'anio', 2027, 'rechazo', 'cambiada_despues')))));
insert into r (caso, ok) values
  ('deshacer con un rechazo de un registro que el lote deshecho no escribio -> MD011',
    (select v ->> 'error' = 'MD011' from res where k = 'rev_rechazo_ajeno'));
-- Seguridad (menor 2): en revertir_mesa, (a) un registro NO objetivo que el lote deshecho no escribió (G2 Valor 2027, de otra lámina) con
-- un `propuesto` armado, y (b) un total de tienda que el lote deshecho no movió (deshacer L5, que no tocó totales, mandando el de T4, que
-- sí movió el lote de L1) -> MD011, y nada escrito.
insert into res values
  ('rev_no_obj_ajeno', pg_temp.md(pg_temp.p_rev(pg_temp.id(46351), pg_temp.regs_rev() || jsonb_build_array(
     pg_temp.reg('H46-G2-V', 2027, '{"propuesto": 1}'::jsonb, false, null) - 'lamina_id' - 'valor_esperado')))),
  ('rev_tienda_ajena', pg_temp.md(jsonb_build_object(
     'lote', pg_temp.lote(pg_temp.id(46352), 'revertir_mesa', 46902, jsonb_build_object('deshace_lote_id', pg_temp.id(46203))),
     'registros', '[]'::jsonb,
     'tiendas', jsonb_build_array(pg_temp.ti('00000000-0000-4000-8000-000000046601', 3000)))));
insert into r (caso, ok) values
  ('deshacer con un registro no objetivo que el lote deshecho no escribio -> MD011 y nada escrito',
    (select v ->> 'error' = 'MD011' and v ->> 'msg' like '%no lo escribio el lote deshecho%' from res where k = 'rev_no_obj_ajeno')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46351))
    and (pg_temp.a('H46-G2-V', 2027)).propuesto = 600),
  ('deshacer con un total de tienda que el lote deshecho no movio -> MD011 y nada escrito',
    (select v ->> 'error' = 'MD011' and v ->> 'msg' like '%no movio ese total de tienda%' from res where k = 'rev_tienda_ajena')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46352))
    and (select decidido = 3081 from proyeccion_tiendas where id = pg_temp.id(46601)));
-- Dos rechazos fila_inactiva con el MISMO id (la fila desactivada no tiene registro activo que nombrar): ya no es MD011 «un registro aparece dos
-- veces»; la validación pasa y este payload cae después en MD007 (Mid Value 2027 cambiado sin marcar), así que nada se escribe.
insert into res values
  ('rev_inactiva_mismo_id', pg_temp.md(pg_temp.p_rev(pg_temp.id(46308), jsonb_set(jsonb_set(jsonb_set(pg_temp.regs_rev(),
     '{6}', jsonb_build_object('id', pg_temp.id(46504), 'fila_clave', 'H46-T5-V', 'anio', 2027, 'rechazo', 'fila_inactiva')),
     '{7}', jsonb_build_object('id', pg_temp.id(46504), 'fila_clave', 'H46-T5-M', 'anio', 2027, 'rechazo', 'fila_inactiva')),
     '{5}', pg_temp.rev('H46-B-M', 2027)))));
insert into r (caso, ok) values
  ('deshacer: dos rechazos fila_inactiva con el mismo id no son MD011 (se identifican por fila_clave y anio)',
    (select v ->> 'error' = 'MD007' from res where k = 'rev_inactiva_mismo_id') and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46308)));
insert into res values ('rev', pg_temp.md(pg_temp.p_rev(pg_temp.id(46305), pg_temp.regs_rev())));
insert into res values ('rev2', pg_temp.md(pg_temp.p_rev(pg_temp.id(46306), pg_temp.regs_rev())));

insert into r (caso, ok) values
  ('deshacer un lote que no existe o no es mesa -> MD005', (select v ->> 'error' = 'MD005' from res where k = 'rev_no_mesa')),
  ('deshacer con un set distinto de anterior -> MD011; con laminas en el cuerpo -> MD011',
    (select bool_and(v ->> 'error' = 'MD011') from res where k in ('rev_set_distinto', 'rev_con_laminas'))),
  ('deshacer un registro que ya no es del lote sin marcarlo cambiada_despues -> MD007', (select v ->> 'error' = 'MD007' from res where k = 'rev_sin_rechazo')),
  ('deshacer: sin error, tipo revertir_mesa con deshace_lote_id', (select v ->> 'error' is null and v ->> 'tipo' = 'revertir_mesa'
     and v ->> 'deshace_lote_id' = '00000000-0000-4000-8000-000000046001' from res where k = 'rev')),
  ('deshacer: Reconocido y Valor 2027 vuelven a 250 (sin decidir) y al manual de Planner B (520) con su autor, fecha y nota exactos',
    (select bool_and(a.decidido is not distinct from b.decidido and a.origen is not distinct from b.origen and a.nota is not distinct from b.nota
                     and a.decidido_at is not distinct from b.decidido_at and a.decidido_por_id is not distinct from b.decidido_por_id
                     and a.propuesta_al_decidir is not distinct from b.propuesta_al_decidir and a.decision_lote_id is not distinct from b.decision_lote_id
                     and a.meses = b.meses)
       from antes b join proyeccion_fila_anios a on a.id = b.id
      where (b.clave, b.anio) in (('H46-B-R', 2027), ('H46-B-V', 2027), ('H46-B-R', 2026), ('H46-B-V', 2026), ('H46-B-M', 2026),
                                  ('H46-T5-V', 2027), ('H46-T5-M', 2027), ('H46-T4-M', 2026)))
    and coalesce((pg_temp.a('H46-B-R', 2027)).decidido, (pg_temp.a('H46-B-R', 2027)).propuesto) = 250
    and (pg_temp.a('H46-B-V', 2027)).decidido = 520 and (pg_temp.a('H46-T4-M', 2026)).origen = 'escalada'),
  ('deshacer: lo cambiado despues (Mid Value 2027 en 1700) no se toca y su linea queda cambiada_despues',
    (pg_temp.a('H46-B-M', 2027)).decidido = 1700
    and (select resultado = 'cambiada_despues' and valor is null and valor_actual = 1700 from proyeccion_lote_filas
          where lote_id = pg_temp.id(46305) and fila_clave = 'H46-B-M' and anio = 2027)),
  ('deshacer: T4 vuelve a D = 3000 y T5 a sin decidir', (select decidido = 3000 from proyeccion_tiendas where id = pg_temp.id(46601))
    and (select decidido is null and origen is null from proyeccion_tiendas where id = pg_temp.id(46602))),
  ('deshacer: la linea de lamina queda deshecha (copiada del lote deshecho) y las de registro con fuente revertir',
    (select count(*) = 1 and bool_and(resultado = 'deshecha' and valor = 2797 and decision_lamina_id = pg_temp.id(46801))
       from proyeccion_lote_filas where lote_id = pg_temp.id(46305) and objetivo = 'lamina')
    and (select count(*) = 9 and bool_and(fuente = 'revertir' and decision_lamina_id = pg_temp.id(46801)) from proyeccion_lote_filas
          where lote_id = pg_temp.id(46305) and objetivo = 'fila_anio')
    and (select resumen #> '{rechazadas}' = '{"cambiada_despues": 1}'::jsonb and resumen #>> '{aplicadas}' = '8' from proyeccion_lotes where id = pg_temp.id(46305))),
  ('deshacer dos veces -> MD005 ya_deshecho', (select v ->> 'error' = 'MD005' and v ->> 'msg' = 'ya_deshecho' from res where k = 'rev2')),
  ('M14 tras deshacer: decisiones.mesa 2027 = solo L5 (2 registros, 1000 u)',
    (select public.tablero_proyeccion(pg_temp.id(46401), '{}'::jsonb) #> '{anios,1,decisiones,mesa}' = '{"n": 2, "u": 1000}'::jsonb));

-- Deshacer L5 (lote escrita_parcial) con la fila del GML mal clasificado DESACTIVADA después de escribir: su registro va como rechazo
-- fila_inactiva con el id de la FILA (no hay registro activo) y la línea guarda el fila_id buscado por fila_clave; la otra fila vuelve a
-- su manual copiado (900) y la línea de lámina escrita_parcial se copia como deshecha.
update proyeccion_filas set activo = false where clave = 'H46-GU-V' and proyeccion_id = pg_temp.id(46401);
insert into res values ('rev_l5', pg_temp.md(jsonb_build_object(
  'lote', pg_temp.lote(pg_temp.id(46309), 'revertir_mesa', 46902, jsonb_build_object('deshace_lote_id', pg_temp.id(46203))),
  'registros', jsonb_build_array(
    pg_temp.reg('H46-GR-V', 2027,
      (select lf.anterior - 'vigente' from proyeccion_lote_filas lf where lf.lote_id = pg_temp.id(46203) and lf.fila_clave = 'H46-GR-V' and lf.anio = 2027)
      || jsonb_build_object('meses', to_jsonb((select b.meses from antes b where b.clave = 'H46-GR-V' and b.anio = 2027))), true, null) - 'lamina_id',
    jsonb_build_object('id', pg_temp.id(46510), 'fila_clave', 'H46-GU-V', 'anio', 2027, 'rechazo', 'fila_inactiva')),
  'tiendas', '[]'::jsonb)));
insert into r (caso, ok) values
  ('deshacer con una fila desactivada: sin error; GR vuelve a 900 (copiada) y la fila desactivada queda fila_inactiva con su fila_id',
    (select v ->> 'error' is null from res where k = 'rev_l5')
    and (pg_temp.a('H46-GR-V', 2027)).decidido = 900 and (pg_temp.a('H46-GR-V', 2027)).decision_lote_id is null
    and (select resultado = 'fila_inactiva' and fila_id = pg_temp.id(46510) from proyeccion_lote_filas
          where lote_id = pg_temp.id(46309) and fila_clave = 'H46-GU-V' and anio = 2027)),
  ('deshacer un lote escrita_parcial copia su linea de lamina como deshecha',
    (select count(*) = 1 and bool_and(resultado = 'deshecha' and decision_lamina_id = pg_temp.id(46807))
       from proyeccion_lote_filas where lote_id = pg_temp.id(46309) and objetivo = 'lamina'));

-- Tras la QA final: las tandas de UNA escritura (mismo confirmacion_id) se deshacen en orden inverso. Tanda 1 = L5 (GR -> 1000), tanda 2 = L2
-- (G2 -> 650, ajena de Planner H46 con la casilla del admin). Deshacer la 1 con la 2 viva -> MD005 tanda_posterior_sin_deshacer y nada escrito;
-- la 2 y luego la 1, sin error, y todo vuelve.
insert into res values
  ('t1', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46211), 'mesa', 46901, jsonb_build_object('confirmacion_id', pg_temp.id(46990))),
     'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita_parcial', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1000)),
     'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(pg_temp.id(46211), 'H46-GR-V', 2027, 1000, 'h46-l5'), true, 'h46-l5')))));
insert into res values
  ('t2', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46212), 'mesa', 46901, jsonb_build_object('confirmacion_id', pg_temp.id(46990))),
     'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h46-l2', 'resultado', 'escrita', 'decision_lamina_id', pg_temp.id(46802), 'valor', 650,
       'sobrescribir_ajeno', true)),
     'registros', jsonb_build_array(pg_temp.reg('H46-G2-V', 2027, pg_temp.set_mesa(pg_temp.id(46212), 'H46-G2-V', 2027, 650, 'h46-l2'), true, 'h46-l2')))));
create or replace function pg_temp.p_rev_una(p_lote uuid, p_deshace uuid, p_clave text) returns jsonb language sql as $f$
  select jsonb_build_object('lote', pg_temp.lote(p_lote, 'revertir_mesa', 46901, jsonb_build_object('deshace_lote_id', p_deshace)),
    'registros', jsonb_build_array(pg_temp.reg(p_clave, 2027,
      (select lf.anterior - 'vigente' from proyeccion_lote_filas lf where lf.lote_id = p_deshace and lf.fila_clave = p_clave and lf.anio = 2027)
      || jsonb_build_object('meses', to_jsonb((select b.meses from antes b where b.clave = p_clave and b.anio = 2027))), true, null) - 'lamina_id'),
    'tiendas', '[]'::jsonb) $f$;
insert into res values ('rev_t1_primero', pg_temp.md(pg_temp.p_rev_una(pg_temp.id(46213), pg_temp.id(46211), 'H46-GR-V')));
insert into r (caso, ok) values
  ('dos tandas de una misma escritura (mismo confirmacion_id) se escriben sin error',
    (select bool_and(v ->> 'error' is null) from res where k in ('t1', 't2'))),
  ('deshacer la tanda 1 con la tanda 2 de la misma escritura sin deshacer -> MD005 tanda_posterior_sin_deshacer y nada escrito',
    (select v ->> 'error' = 'MD005' and v ->> 'msg' like 'no_revertible: tanda_posterior_sin_deshacer%' from res where k = 'rev_t1_primero')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46213)) and (pg_temp.a('H46-GR-V', 2027)).decidido = 1000);
insert into res values ('rev_t2', pg_temp.md(pg_temp.p_rev_una(pg_temp.id(46214), pg_temp.id(46212), 'H46-G2-V')));
insert into res values ('rev_t1', pg_temp.md(pg_temp.p_rev_una(pg_temp.id(46215), pg_temp.id(46211), 'H46-GR-V')));
insert into r (caso, ok) values
  ('deshacer la tanda 2 y luego la 1 (orden inverso): sin error y GR vuelve a 900 y G2 a 601',
    (select bool_and(v ->> 'error' is null) from res where k in ('rev_t2', 'rev_t1'))
    and (pg_temp.a('H46-GR-V', 2027)).decidido = 900 and (pg_temp.a('H46-G2-V', 2027)).decidido = 601);

-- Recheck de QA (H2): escritura E1 (L5 escrita_parcial, GR -> 1000) y después OTRA escritura E2 (otro confirmacion_id) que completa L5 (GR ->
-- 1100, escrita). Deshacer E1 con E2 viva -> MD005 escritura_posterior_sin_deshacer y nada escrito; deshacer E2 y luego E1, sin error.
insert into res values
  ('e1', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46241), 'mesa', 46901, jsonb_build_object('confirmacion_id', pg_temp.id(46991))),
     'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita_parcial', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1000)),
     'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(pg_temp.id(46241), 'H46-GR-V', 2027, 1000, 'h46-l5'), true, 'h46-l5')))));
insert into res values
  ('e2', pg_temp.md(jsonb_build_object('lote', pg_temp.lote(pg_temp.id(46242), 'mesa', 46901, jsonb_build_object('confirmacion_id', pg_temp.id(46992))),
     'laminas', jsonb_build_array(jsonb_build_object('lamina_id', 'h46-l5', 'resultado', 'escrita', 'decision_lamina_id', pg_temp.id(46807), 'valor', 1100)),
     'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027, pg_temp.set_mesa(pg_temp.id(46242), 'H46-GR-V', 2027, 1100, 'h46-l5'), true, 'h46-l5')))));
insert into res values ('rev_e1_primero', pg_temp.md(pg_temp.p_rev_una(pg_temp.id(46243), pg_temp.id(46241), 'H46-GR-V')));
insert into r (caso, ok) values
  ('H2: dos escrituras distintas (otro confirmacion_id) de la misma lamina se escriben sin error',
    (select bool_and(v ->> 'error' is null) from res where k in ('e1', 'e2')) and (pg_temp.a('H46-GR-V', 2027)).decidido = 1100),
  ('H2: deshacer la escritura vieja con una posterior viva que completo su lamina -> MD005 escritura_posterior_sin_deshacer y nada escrito',
    (select v ->> 'error' = 'MD005' and v ->> 'msg' like 'no_revertible: escritura_posterior_sin_deshacer%' from res where k = 'rev_e1_primero')
    and not exists (select 1 from proyeccion_lotes where id = pg_temp.id(46243)) and (pg_temp.a('H46-GR-V', 2027)).decidido = 1100);
insert into res values ('rev_e2', pg_temp.md(jsonb_build_object(
  'lote', pg_temp.lote(pg_temp.id(46244), 'revertir_mesa', 46901, jsonb_build_object('deshace_lote_id', pg_temp.id(46242))),
  'registros', jsonb_build_array(pg_temp.reg('H46-GR-V', 2027,
    (select lf.anterior - 'vigente' from proyeccion_lote_filas lf where lf.lote_id = pg_temp.id(46242) and lf.fila_clave = 'H46-GR-V' and lf.anio = 2027)
    || jsonb_build_object('meses', to_jsonb(pg_temp.meses_s(1000))), true, null) - 'lamina_id'),
  'tiendas', '[]'::jsonb)));
insert into res values ('rev_e1', pg_temp.md(pg_temp.p_rev_una(pg_temp.id(46245), pg_temp.id(46241), 'H46-GR-V')));
insert into r (caso, ok) values
  ('H2: deshacer primero la posterior (GR vuelve a 1000 de E1) y luego la vieja (GR vuelve a 900): sin error',
    (select bool_and(v ->> 'error' is null) from res where k in ('rev_e2', 'rev_e1'))
    and (pg_temp.a('H46-GR-V', 2027)).decidido = 900 and (pg_temp.a('H46-GR-V', 2027)).decision_lote_id is null);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Inmutabilidad y privilegios
-- ---------------------------------------------------------------------------------------------------------------------
insert into r (caso, ok) values
  ('las lineas siguen inmutables: cambiar objetivo, tienda_id o decision_lamina_id falla tambien para service_role (23001)',
    pg_temp.estado(format('update public.proyeccion_lote_filas set objetivo = %L where lote_id = %L', 'otra', pg_temp.id(46001))) = '23001'
    and pg_temp.estado(format('update public.proyeccion_lote_filas set decision_lamina_id = null where lote_id = %L', pg_temp.id(46001)), 'service_role') in ('23001', '42501')
    and pg_temp.estado(format('update public.proyeccion_lote_filas set tienda_id = null where lote_id = %L and objetivo = %L', pg_temp.id(46001), 'tienda')) = '23001'),
  ('anon y authenticated no ejecutan aplicar_decision_mesa ni respuesta_decision_mesa (42501)',
    pg_temp.estado($q$select public.aplicar_decision_mesa('{}'::jsonb)$q$, 'anon') = '42501'
    and pg_temp.estado($q$select public.aplicar_decision_mesa('{}'::jsonb)$q$, 'authenticated') = '42501'
    and pg_temp.estado($q$select public.respuesta_decision_mesa(gen_random_uuid(), false)$q$, 'anon') = '42501'),
  ('service_role SI ejecuta aplicar_decision_mesa (llega a la validacion: MD011 con un payload vacio)',
    pg_temp.estado($q$select public.aplicar_decision_mesa('{}'::jsonb)$q$, 'service_role') = 'MD011');

-- ---------------------------------------------------------------------------------------------------------------------
-- Resultado
-- ---------------------------------------------------------------------------------------------------------------------
\echo '--- comprobaciones (esperado: todas las filas ok = t)'
select n, caso, ok from r order by n;
\echo '--- resumen (esperado: fallos = 0)'
select count(*) as comprobaciones, count(*) filter (where not ok) as fallos, count(*) filter (where ok is null) as sin_resultado from r;

rollback;
