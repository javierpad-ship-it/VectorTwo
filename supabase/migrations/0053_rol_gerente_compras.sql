-- 0053 · Rol «Gerente de compras» (`gerente_compras`) en la base (M0 · 00b, T1; versión propuesta 0.26.0 · M0 b).
--
-- Ficha: docs/modulos/00b-rol-gerente-de-compras.md (§0.1 E inventario SQL, §2.2 checks, §2.3 funciones). Decisiones propuestas 275 a
-- 282; la 278 es la excepción que permite el `drop constraint` de abajo. Depende de 0000 (`perfiles`), 0032
-- (`agrupador_responsable_asignable`), 0035 (`migraciones_aplicadas`), 0041 (`aprobaciones_direccion`, que NO se toca), 0043
-- (`revisiones_seguimiento`), 0044 (`decisiones_lamina`, `guardar_corrida_mesa`, `registrar_decision_lamina`) y 0046
-- (`aplicar_decision_mesa`).
--
-- Qué hace (en este orden, en UN solo archivo que se aplica entero en una sola pasada):
--   1. Amplía los tres `check` de rol con `alter table … drop constraint if exists X, add constraint X check (…)`, una sentencia por
--      tabla, ESCRITA LITERALMENTE (decisión 278: nunca dentro de un `execute` dinámico ni de un `format(...)`; el `drop` tiene que verse
--      aquí y en la revisión). Una sola sentencia `alter table` es atómica (no hay un instante sin restricción: el `drop` y el `add` van
--      en la misma orden, con el candado de la tabla tomado una vez) e idempotente (`if exists` + mismo nombre y misma definición).
--      Postgres revalida las filas existentes al agregar el `check`; como solo se AMPLÍA lo permitido, ninguna fila de hoy puede fallar.
--        perfiles                · perfiles_rol_check                 admin, planner, comprador        -> + gerente_compras
--        revisiones_seguimiento  · revisiones_seguimiento_rol_check   admin, planner                   -> + gerente_compras
--        decisiones_lamina       · decisiones_lamina_rol_check        admin, planner                   -> + gerente_compras
--        aprobaciones_direccion  · aprobaciones_direccion_rol_check   admin                            -> SIN CAMBIOS (decisión 280)
--   2. `create or replace` de las cuatro funciones que comparan roles y deben admitir al gerente, MISMA firma, cuerpo copiado VERBATIM de
--      su última versión con un único cambio: la lista de roles admitidos suma `'gerente_compras'` (lo comprueba humo-0053 con el md5 del
--      cuerpo anterior). `revoke`/`grant` iguales a los de siempre; el comentario dice desde cuándo admite al gerente.
--        agrupador_responsable_asignable(uuid)   0032  rol in ('comprador', 'admin')  -> + 'gerente_compras' (responsable de viaje,
--                                                                                           embarque y paquete; decisión 279)
--        guardar_corrida_mesa(jsonb)             0044  pf.rol in ('admin', 'planner') -> + 'gerente_compras'
--        registrar_decision_lamina(jsonb)        0044  pf.rol in ('admin', 'planner') -> + 'gerente_compras' (la decisión guarda el
--                                                                                           rol REAL leído de perfiles: gerente_compras)
--        aplicar_decision_mesa(jsonb)            0046  pf.rol in ('admin', 'planner') -> + 'gerente_compras'; `v_es_admin` (pf.rol =
--                                                                                           'admin', sobrescribir manual ajeno) NO cambia
--   3. Poscondición en un bloque `do $$ … $$` (la ficha lo pide: §2.2 paso 3; es la forma de fallar EN VOZ ALTA dentro de la misma
--      pasada. Aplicado como UNA consulta, como lo hacen `apply_migration` y `execute_sql`, el archivo corre en una sola transacción y el
--      `raise` lo revierte entero, registro incluido; con `psql -f` sin `--single-transaction` lo anterior queda aplicado, pero es
--      idempotente y basta con corregir y reintentar): por cada
--      una de las tres tablas, el constraint debe existir y su `pg_get_constraintdef` contener `gerente_compras`, y la tabla debe tener
--      UN solo `check` sobre la columna `rol` (`pg_constraint` con `contype = 'c'` y `conkey` = el `attnum` de `rol` EN ESA TABLA: el
--      `lamina_gml_rol_check` de `lamina_gml`, cuyo `rol` es propio/mal_clasificado y no un rol de usuario, no cuenta). Además
--      `aprobaciones_direccion_rol_check` debe existir y SEGUIR SIN `gerente_compras`.
--   4. Registro en `public.migraciones_aplicadas` (convención de la 0035: la última sentencia).
--
-- QUÉ NO TOCA (ficha §0.1 E y §2.3, decisiones 280 y 281): `aprobaciones_direccion_rol_check` y `registrar_aprobacion_direccion`
-- (decide solo el admin); `importar_mesa_prototipo` (sin uso desde la decisión 219); las funciones con actor `restringido`
-- (`importar_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`) y `guardar_proveedor`, que comparan con
-- `'comprador'` (el gerente no es restringido, como el planner); `quitar_foto_linea` (sigue solo del admin). No toca DATOS: ni `insert`
-- (salvo el registro de la migración), ni `update`, ni `delete`, ni `truncate`. Nadie recibe el rol hasta que se publique el código de
-- 00b (la pantalla de `/usuarios` vigente no lo ofrece), así que aplicarla antes del código es inocuo: solo amplía lo permitido.
--
-- EXCEPCIÓN A «MIGRACIONES SIN DROP» (decisión 278, acotada): vale SOLO para reemplazar un `check` por otro más amplio con el mismo
-- nombre. Si la herramienta pide confirmar la operación destructiva por el `drop constraint`, la confirma Javier; no se esquiva ni se
-- reescribe la sentencia para que no la detecte.
--
-- Idempotente: se corre dos veces sin error y la segunda no cambia nada (`drop constraint if exists` + `add constraint` con el mismo
-- nombre y la misma definición, `create or replace function` con la misma firma, `revoke`/`grant`/`comment` repetibles, la poscondición
-- solo lee y el registro va con `on conflict do nothing`). Sin tablas nuevas (no hay RLS que activar). Cuerpos sin comentarios `--`
-- (el SQL Editor de Supabase los parsea mal dentro de `$$`); `security invoker`, `search_path` vacío y `execute` solo para
-- `service_role`, como sus versiones anteriores.

-- ===========================================================================================================================================
-- 1. Los tres `check` de rol (decisión 278: `drop constraint if exists` + `add constraint` en UNA sentencia, escrita literalmente)
-- ===========================================================================================================================================
alter table public.perfiles
  drop constraint if exists perfiles_rol_check,
  add constraint perfiles_rol_check check (rol in ('admin', 'planner', 'comprador', 'gerente_compras'));

alter table public.revisiones_seguimiento
  drop constraint if exists revisiones_seguimiento_rol_check,
  add constraint revisiones_seguimiento_rol_check check (rol in ('admin', 'planner', 'gerente_compras'));

alter table public.decisiones_lamina
  drop constraint if exists decisiones_lamina_rol_check,
  add constraint decisiones_lamina_rol_check check (rol in ('admin', 'planner', 'gerente_compras'));

-- `perfiles.rol` conserva su `default 'comprador'` (0013): el rol más restringido sigue siendo el de omisión.

-- ===========================================================================================================================================
-- 2. Funciones que comparan roles (misma firma; cuerpo de la última versión con la lista de roles ampliada)
-- ===========================================================================================================================================
-- 2.1 `agrupador_responsable_asignable(p_perfil)` (0032 §8.1): perfil ACTIVO con rol comprador, admin o gerente_compras; el planner no.
-- La usan las funciones de viajes, embarques y paquetes de la 0036 y la 0038 (y su espejo en TS, `puedeSerResponsableViaje`).
create or replace function public.agrupador_responsable_asignable(p_perfil uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfiles p
    where p.id = p_perfil
      and p.activo
      and p.rol in ('comprador', 'admin', 'gerente_compras')
  );
$$;

revoke execute on function public.agrupador_responsable_asignable(uuid) from public, anon, authenticated;
grant execute on function public.agrupador_responsable_asignable(uuid) to service_role;

comment on function public.agrupador_responsable_asignable(uuid) is
  'M8 08b-1 2.8, ampliada en la 0053 (M0 00b, decision 279): true si el perfil esta activo y es comprador, admin o gerente_compras (el planner no). Solo lectura. Solo service_role.';

-- 2.2 `guardar_corrida_mesa(p)` (0044 §12): el autor (`perfil_id`) puede ser admin, planner o gerente_compras activo. Lo demás, igual.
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
     and pf.rol in ('admin', 'planner', 'gerente_compras');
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
  'M7 07j 0.22.0 (2.3, I10): unica escritura de corridas motor y de mesa_valores_tienda. Candado de aviso por (mesa_corrida, anio); si la corrida vigente (mas reciente activa motor del mismo anio y k_prima) tiene la misma huella la devuelve con repetida true sin insertar; si no, inserta la corrida (created_at = clock_timestamp) y sus valores (1 a 12000, solo tiendas tipo Tienda). Autor: perfil_id debe ser un perfil activo admin, planner o gerente_compras (perfil_no_valido; gerente desde la 0053, M0 00b); usuario_nombre se lee de perfiles (el del cuerpo se ignora). Errores en el jsonb (codigo): payload_invalido, perfil_no_valido, sin_valores, demasiados_valores, tienda_no_valida. Solo service_role.';

-- 2.3 `registrar_decision_lamina(p)` (0044 §15): el autor puede ser admin, planner o gerente_compras activo; el `rol` que se guarda en
-- `decisiones_lamina` sale de `perfiles` (I-3), así que una decisión del gerente queda con `rol = 'gerente_compras'`, nunca `planner`.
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
     and pf.rol in ('admin', 'planner', 'gerente_compras');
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
  'M7 07j 0.22.0 (2.3, I3): unica escritura de decisiones_lamina fuera del importador. Candado de aviso por (lamina, anio); lamina inexistente o inactiva -> lamina_no_encontrada; version_vista distinta de la maxima -> lamina_cambio (con version, usuario_nombre y created_at de la ultima); autor: perfil activo admin, planner o gerente_compras (perfil_no_valido; gerente desde la 0053, M0 00b), nombre y rol leidos de perfiles (los del cuerpo se ignoran); retiro sin versiones o sin aprobacion vigente (sin_aprobacion), nota >= 10, copia corrida, gml_ids, tiendas, mix y eqmix de la version maxima; ajustes y aprobacion: corrida motor activa del anio (sin_corrida), gml_ids sin repetidos de 1 a 200 e iguales a la composicion activa de la lamina (gml_fuera_de_lamina con sobran y faltan); aprobacion exige d_cierre, d_siguiente y foto, fuentes del catalogo, cifras enteras de 0 a 100000000 y d_siguiente.valor = tiendas + aperturas (decision_invalida con detalle), nota con fuente manual (nota_requerida). Inserta version max + 1 y devuelve la fila sin foto. Errores en el jsonb (codigo), sin raise. Solo service_role.';

-- 2.4 `aplicar_decision_mesa(p)` (0046 §3): `lote.perfil_id` puede ser admin, planner o gerente_compras activo. `v_es_admin`
-- (`pf.rol = 'admin'`: sobrescribir una cifra fijada a mano por otra persona, MD009) NO cambia: ese poder sigue siendo del admin
-- (decisión 281). El resto del cuerpo es el de la 0046, sin tocar.
create or replace function public.aplicar_decision_mesa(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_lote jsonb := p -> 'lote';
  v_lams jsonb := coalesce(p -> 'laminas', '[]'::jsonb);
  v_regs jsonb := coalesce(p -> 'registros', '[]'::jsonb);
  v_tis jsonb := coalesce(p -> 'tiendas', '[]'::jsonb);
  v_lote_id uuid;
  v_proy_id uuid;
  v_tipo text;
  v_deshace uuid;
  v_huella text;
  v_calc timestamptz;
  v_anio integer;
  v_perfil uuid;
  v_es_admin boolean;
  v_proy public.proyecciones%rowtype;
  v_ex public.proyeccion_lotes%rowtype;
  v_des public.proyeccion_lotes%rowtype;
  v_d public.decisiones_lamina%rowtype;
  v_a public.proyeccion_fila_anios%rowtype;
  v_x public.proyeccion_fila_anios%rowtype;
  v_w public.proyeccion_fila_anios%rowtype;
  v_ti public.proyeccion_tiendas%rowtype;
  v_tx public.proyeccion_tiendas%rowtype;
  v_tw public.proyeccion_tiendas%rowtype;
  v_l jsonb;
  v_g jsonb;
  v_q jsonb;
  v_r jsonb;
  v_t jsonb;
  v_e jsonb;
  v_set jsonb;
  v_lid text;
  v_res text;
  v_rech text;
  v_dec uuid;
  v_dlam uuid;
  v_clave text;
  v_fila_activa boolean;
  v_ranio integer;
  v_obj boolean;
  v_n integer;
  v_suma bigint;
  v_lam_ids text[] := '{}'::text[];
  v_escritas text[] := '{}'::text[];
  v_ajeno_ok text[] := '{}'::text[];
  v_lam_dec jsonb := '{}'::jsonb;
  v_reg_ids uuid[] := '{}'::uuid[];
  v_lect uuid[] := '{}'::uuid[];
  v_ti_ids uuid[] := '{}'::uuid[];
  v_claves text[] := '{}'::text[];
  v_propias integer := 0;
  v_ajenas integer := 0;
  v_copiadas integer := 0;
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
  v_cols_tienda text[] := array[
    'decidido', 'origen', 'nota', 'propuesta_al_decidir', 'decidido_at', 'decidido_por_id', 'decidido_por_nombre'
  ];
begin
  if v_lote is null or jsonb_typeof(v_lote) <> 'object' or jsonb_typeof(v_lams) <> 'array'
     or jsonb_typeof(v_regs) <> 'array' or jsonb_typeof(v_tis) <> 'array' then
    raise exception 'payload_invalido: lote, laminas, registros o tiendas con forma incorrecta' using errcode = 'MD011';
  end if;
  v_lote_id := (v_lote ->> 'id')::uuid;
  v_proy_id := (v_lote ->> 'proyeccion_id')::uuid;
  v_tipo := v_lote ->> 'tipo';
  v_deshace := nullif(v_lote ->> 'deshace_lote_id', '')::uuid;
  v_huella := v_lote ->> 'huella_cuerpo';
  v_calc := (v_lote ->> 'calculado_at_esperado')::timestamptz;
  v_anio := (v_lote ->> 'anio')::integer;
  v_perfil := nullif(v_lote ->> 'perfil_id', '')::uuid;
  if v_lote_id is null or v_proy_id is null or v_huella is null or v_anio is null or v_perfil is null then
    raise exception 'payload_invalido: lote sin id, proyeccion_id, huella_cuerpo, anio o perfil_id' using errcode = 'MD011';
  end if;
  if v_tipo is null or v_tipo not in ('mesa', 'revertir_mesa') then
    raise exception 'payload_invalido: tipo de lote desconocido' using errcode = 'MD011';
  end if;
  if (v_tipo = 'revertir_mesa') <> (v_deshace is not null) then
    raise exception 'payload_invalido: deshace_lote_id va con el tipo revertir_mesa y solo con el' using errcode = 'MD011';
  end if;
  if v_tipo = 'mesa' and jsonb_array_length(v_lams) = 0 then
    raise exception 'payload_invalido: un lote mesa trae al menos una lamina' using errcode = 'MD011';
  end if;
  if v_tipo = 'revertir_mesa' and jsonb_array_length(v_lams) > 0 then
    raise exception 'payload_invalido: revertir_mesa no trae laminas, las copia del lote deshecho' using errcode = 'MD011';
  end if;

  select (pf.rol = 'admin') into v_es_admin
    from public.perfiles pf
   where pf.id = v_perfil
     and pf.activo
     and pf.rol in ('admin', 'planner', 'gerente_compras');
  if not found then
    raise exception 'payload_invalido: perfil_no_valido' using errcode = 'MD011';
  end if;

  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if jsonb_typeof(v_l) <> 'object' then
      raise exception 'payload_invalido: lamina que no es un objeto' using errcode = 'MD011';
    end if;
    v_lid := nullif(v_l ->> 'lamina_id', '');
    v_res := nullif(v_l ->> 'resultado', '');
    v_dec := nullif(v_l ->> 'decision_lamina_id', '')::uuid;
    if v_lid is null or v_res is null or char_length(v_res) > 60 or v_res = 'deshecha' then
      raise exception 'payload_invalido: lamina sin lamina_id o con resultado invalido' using errcode = 'MD011';
    end if;
    if v_lid = any (v_lam_ids) then
      raise exception 'payload_invalido: una lamina aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_lam_ids := v_lam_ids || v_lid;
    if v_res in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') and v_dec is null then
      raise exception 'payload_invalido: % exige decision_lamina_id', v_res using errcode = 'MD011';
    end if;
    if v_dec is not null and not exists (
      select 1 from public.decisiones_lamina d where d.id = v_dec and d.lamina_id = v_lid and d.anio = v_anio
    ) then
      raise exception 'payload_invalido: la decision no es de la lamina o del anio del lote' using errcode = 'MD011';
    end if;
    if (v_l ? 'gml' and jsonb_typeof(v_l -> 'gml') <> 'array') or (v_l ? 'lectura' and jsonb_typeof(v_l -> 'lectura') <> 'array') then
      raise exception 'payload_invalido: gml y lectura son arreglos' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as g
       where nullif(g ->> 'gml_id', '') is null or nullif(g ->> 'filas', '') is null or (g ->> 'filas')::integer < 0
    ) then
      raise exception 'payload_invalido: gml sin gml_id o sin filas' using errcode = 'MD011';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
       where nullif(q ->> 'id', '') is null or nullif(q ->> 'updated_at_esperado', '') is null
    ) then
      raise exception 'payload_invalido: lectura sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    v_lect := v_lect || coalesce((
      select array_agg((q ->> 'id')::uuid) from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as q
    ), '{}'::uuid[]);
    v_lam_dec := v_lam_dec || jsonb_build_object(v_lid, v_dec);
    if v_res in ('escrita', 'escrita_parcial') then
      v_escritas := v_escritas || v_lid;
      if coalesce((v_l ->> 'sobrescribir_ajeno')::boolean, false) then
        v_ajeno_ok := v_ajeno_ok || v_lid;
      end if;
    end if;
  end loop;

  for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
    if jsonb_typeof(v_r) <> 'object' or nullif(v_r ->> 'id', '') is null or nullif(v_r ->> 'fila_clave', '') is null
       or nullif(v_r ->> 'anio', '') is null then
      raise exception 'payload_invalido: registro sin id, fila_clave o anio' using errcode = 'MD011';
    end if;
    v_rech := nullif(v_r ->> 'rechazo', '');
    if v_rech is null then
      if (v_r ->> 'id')::uuid = any (v_reg_ids) then
        raise exception 'payload_invalido: un registro aparece dos veces en el lote' using errcode = 'MD011';
      end if;
      v_reg_ids := v_reg_ids || (v_r ->> 'id')::uuid;
    end if;
    v_ranio := (v_r ->> 'anio')::integer;
    if v_ranio not in (v_anio, v_anio + 1) then
      raise exception 'payload_invalido: un registro no es de Y ni de Y+1' using errcode = 'MD011';
    end if;
    if left(v_r ->> 'fila_clave', 7) in ('lamina:', 'tienda:') then
      raise exception 'payload_invalido: fila_clave reservada' using errcode = 'MD011';
    end if;
    if ((v_r ->> 'fila_clave') || '#' || v_ranio::text) = any (v_claves) then
      raise exception 'payload_invalido: una fila y anio aparecen dos veces en el lote' using errcode = 'MD011';
    end if;
    v_claves := v_claves || ((v_r ->> 'fila_clave') || '#' || v_ranio::text);
    if v_rech is not null then
      if v_tipo = 'mesa' then
        raise exception 'payload_invalido: un lote mesa es todo o nada, sus registros no traen rechazo' using errcode = 'MD011';
      end if;
      if char_length(v_rech) > 60 or v_rech = 'aplicada' then
        raise exception 'payload_invalido: rechazo invalido' using errcode = 'MD011';
      end if;
      if not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el registro rechazado no lo escribio el lote deshecho' using errcode = 'MD011';
      end if;
      continue;
    end if;
    if nullif(v_r ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: registro sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and not (coalesce(v_r ->> 'lamina_id', '') = any (v_escritas)) then
      raise exception 'payload_invalido: el registro no es de una lamina escrita del lote' using errcode = 'MD011';
    end if;
    if v_tipo = 'revertir_mesa' and not exists (
      select 1 from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'fila_anio'
         and lf.fila_clave = v_r ->> 'fila_clave'
         and lf.anio = v_ranio
         and lf.resultado = 'aplicada'
    ) then
      raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
    end if;
    v_set := coalesce(v_r -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' then
      raise exception 'payload_invalido: set no es un objeto' using errcode = 'MD011';
    end if;
    if exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_permitidas)) then
      raise exception 'payload_invalido: columna fuera de la lista fija de set' using errcode = 'MD011';
    end if;
    if coalesce((v_r ->> 'objetivo')::boolean, false) then
      if exists (select 1 from unnest(v_decision) as k where not (v_set ? k)) then
        raise exception 'payload_invalido: el set del objetivo lleva las nueve columnas de decision' using errcode = 'MD011';
      end if;
      v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, v_set);
      if v_tipo = 'mesa' then
        if v_x.decidido is null or v_x.origen is distinct from 'manual' or v_x.decision_lote_id is distinct from v_lote_id
           or v_x.decision_ia_fila_id is not null then
          raise exception 'payload_invalido: el objetivo de la mesa es manual, decidido y con decision_lote_id = el lote' using errcode = 'MD011';
        end if;
      else
        v_e := null;
        select lf.anterior into v_e
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio
           and lf.resultado = 'aplicada';
        if v_e is null then
          raise exception 'payload_invalido: el registro no lo escribio el lote deshecho' using errcode = 'MD011';
        end if;
        v_w := jsonb_populate_record(null::public.proyeccion_fila_anios, v_e);
        if v_x.decidido is distinct from v_w.decidido
           or v_x.origen is distinct from v_w.origen
           or v_x.nota is distinct from v_w.nota
           or v_x.propuesta_al_decidir is distinct from v_w.propuesta_al_decidir
           or v_x.decidido_por_id is distinct from v_w.decidido_por_id
           or v_x.decidido_por_nombre is distinct from v_w.decidido_por_nombre
           or v_x.decidido_at is distinct from v_w.decidido_at
           or v_x.decision_lote_id is distinct from v_w.decision_lote_id
           or v_x.decision_ia_fila_id is distinct from v_w.decision_ia_fila_id then
          raise exception 'payload_invalido: deshacer restaura exactamente la decision de anterior' using errcode = 'MD011';
        end if;
      end if;
    else
      if exists (select 1 from unnest(v_decision || 'crecimiento_pct'::text) as k where v_set ? k) then
        raise exception 'payload_invalido: un registro no objetivo no lleva columnas de decision' using errcode = 'MD011';
      end if;
    end if;
  end loop;

  for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
    if jsonb_typeof(v_t) <> 'object' or nullif(v_t ->> 'id', '') is null or nullif(v_t ->> 'updated_at_esperado', '') is null then
      raise exception 'payload_invalido: total de tienda sin id o sin updated_at_esperado' using errcode = 'MD011';
    end if;
    if (v_t ->> 'id')::uuid = any (v_ti_ids) then
      raise exception 'payload_invalido: un total de tienda aparece dos veces en el lote' using errcode = 'MD011';
    end if;
    v_ti_ids := v_ti_ids || (v_t ->> 'id')::uuid;
    v_set := coalesce(v_t -> 'set', '{}'::jsonb);
    if jsonb_typeof(v_set) <> 'object' or not (v_set ? 'decidido')
       or exists (select 1 from jsonb_object_keys(v_set) as k where k <> all (v_cols_tienda)) then
      raise exception 'payload_invalido: set del total de tienda fuera de su lista fija' using errcode = 'MD011';
    end if;
    if v_tipo = 'mesa' and (nullif(v_set ->> 'decidido', '') is null or v_set ->> 'origen' is distinct from 'manual') then
      raise exception 'payload_invalido: la mesa fija el total de tienda a mano con cifra' using errcode = 'MD011';
    end if;
    if v_t ? 'delta_por_gml' and jsonb_typeof(v_t -> 'delta_por_gml') not in ('object', 'null') then
      raise exception 'payload_invalido: delta_por_gml no es un objeto' using errcode = 'MD011';
    end if;
  end loop;

  select * into v_proy
    from public.proyecciones
   where id = v_proy_id
     for no key update;
  if not found then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;

  select * into v_ex
    from public.proyeccion_lotes
   where id = v_lote_id;
  if found then
    if v_ex.proyeccion_id is not distinct from v_proy_id and v_ex.huella_cuerpo = v_huella then
      return public.respuesta_decision_mesa(v_lote_id, true);
    end if;
    raise exception 'lote_ajeno' using errcode = 'MD004';
  end if;

  if not v_proy.activo then
    raise exception 'proyeccion_no_encontrada' using errcode = 'MD001';
  end if;
  if v_proy.estado <> 'en_trabajo' then
    raise exception 'proyeccion_%', v_proy.estado using errcode = 'MD001';
  end if;
  if v_proy.anio_en_curso <> v_anio then
    raise exception 'payload_invalido: el anio del lote no es el de la proyeccion' using errcode = 'MD011';
  end if;
  if v_proy.calculando_desde is not null and v_proy.calculando_desde > now() - interval '15 minutes' then
    raise exception 'calculo_en_curso' using errcode = 'MD002';
  end if;
  if v_proy.calculado_at is null or v_calc is distinct from v_proy.calculado_at then
    raise exception 'datos_cambiaron' using errcode = 'MD003';
  end if;
  if v_tipo = 'revertir_mesa' then
    select * into v_des
      from public.proyeccion_lotes
     where id = v_deshace;
    if not found or v_des.proyeccion_id is distinct from v_proy_id or v_des.tipo <> 'mesa' or v_des.anio <> v_anio then
      raise exception 'no_revertible' using errcode = 'MD005';
    end if;
    if exists (select 1 from public.proyeccion_lotes l where l.deshace_lote_id = v_deshace) then
      raise exception 'ya_deshecho' using errcode = 'MD005';
    end if;
    if exists (
      select 1 from public.proyeccion_lotes l
       where l.proyeccion_id = v_proy_id
         and l.tipo = 'mesa'
         and l.confirmacion_id = v_des.confirmacion_id
         and (l.created_at, l.id) > (v_des.created_at, v_des.id)
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: tanda_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
    if exists (
      select 1
        from public.proyeccion_lote_filas lf0
        join public.decisiones_lamina d0 on d0.id = lf0.decision_lamina_id
        join public.proyeccion_lotes l on l.proyeccion_id = v_proy_id
                                      and l.tipo = 'mesa'
                                      and l.confirmacion_id <> v_des.confirmacion_id
                                      and (l.created_at, l.id) > (v_des.created_at, v_des.id)
        join public.proyeccion_lote_filas lf1 on lf1.lote_id = l.id
                                            and lf1.objetivo = 'lamina'
                                            and lf1.resultado in ('escrita', 'escrita_parcial', 'adoptada')
        join public.decisiones_lamina d1 on d1.id = lf1.decision_lamina_id
       where lf0.lote_id = v_deshace
         and lf0.objetivo = 'lamina'
         and lf0.resultado in ('escrita', 'escrita_parcial', 'adoptada')
         and d1.lamina_id = d0.lamina_id
         and d1.anio = d0.anio
         and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
    ) then
      raise exception 'no_revertible: escritura_posterior_sin_deshacer' using errcode = 'MD005';
    end if;
  end if;

  for v_lid in select x from unnest(v_lam_ids) as x order by x collate "C" loop
    perform pg_advisory_xact_lock(hashtext('mesa_decision:' || v_lid), v_anio);
  end loop;
  for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
    if v_l ->> 'resultado' in ('escrita', 'escrita_parcial', 'adoptada', 'sin_cambios') then
      select * into v_d from public.decisiones_lamina where id = (v_l ->> 'decision_lamina_id')::uuid;
      if v_d.tipo <> 'aprobacion'
         or exists (
           select 1 from public.decisiones_lamina d2
            where d2.lamina_id = v_d.lamina_id
              and d2.anio = v_d.anio
              and d2.version > v_d.version
              and d2.tipo in ('aprobacion', 'retiro')
         )
         or not exists (select 1 from public.laminas lm where lm.id = v_d.lamina_id and lm.activo)
         or exists (
           select 1 from unnest(v_d.gml_ids) as g(gml_id)
            where not exists (
              select 1 from public.lamina_gml lg
               where lg.lamina_id = v_d.lamina_id and lg.gml_id = g.gml_id and lg.activo
            )
         )
         or exists (
           select 1 from public.lamina_gml lg
            where lg.lamina_id = v_d.lamina_id and lg.activo and not (lg.gml_id = any (v_d.gml_ids))
         ) then
        raise exception 'decision_no_vigente: %', v_d.lamina_id using errcode = 'MD008';
      end if;
      if v_l ->> 'resultado' = 'adoptada' and exists (
        select 1
          from public.proyeccion_lote_filas lf
          join public.proyeccion_lotes l on l.id = lf.lote_id
         where l.proyeccion_id = v_proy_id
           and l.tipo = 'mesa'
           and lf.objetivo = 'lamina'
           and lf.decision_lamina_id = v_d.id
           and lf.resultado in ('escrita', 'adoptada')
           and not exists (select 1 from public.proyeccion_lotes r where r.deshace_lote_id = l.id)
      ) then
        raise exception 'cambio_concurrente: ya_adoptada %', v_d.lamina_id using errcode = 'MD007';
      end if;
    end if;
  end loop;

  begin
    perform 1
       from public.proyeccion_fila_anios a
       join public.proyeccion_filas pf on pf.id = a.fila_id
      where a.id = any (v_reg_ids || v_lect)
        and pf.proyeccion_id = v_proy_id
      order by a.fila_id, a.anio
        for update of a;
    perform 1
       from public.proyeccion_tiendas t
      where t.id = any (v_ti_ids)
        and t.proyeccion_id = v_proy_id
      order by t.tienda_id, t.anio
        for update;

    for v_l in select e.value from jsonb_array_elements(v_lams) as e loop
      for v_g in select e.value from jsonb_array_elements(coalesce(v_l -> 'gml', '[]'::jsonb)) as e loop
        select count(*) into v_n
          from public.proyeccion_filas pf
         where pf.proyeccion_id = v_proy_id
           and pf.gml_id = (v_g ->> 'gml_id')::uuid
           and pf.activo;
        if v_n <> (v_g ->> 'filas')::integer then
          raise exception 'filas_cambiaron: %', v_g ->> 'gml_id' using errcode = 'MD006';
        end if;
      end loop;
      for v_q in select e.value from jsonb_array_elements(coalesce(v_l -> 'lectura', '[]'::jsonb)) as e loop
        select a.* into v_a
          from public.proyeccion_fila_anios a
          join public.proyeccion_filas pf on pf.id = a.fila_id
         where a.id = (v_q ->> 'id')::uuid
           and pf.proyeccion_id = v_proy_id;
        if not found or v_a.updated_at is distinct from (v_q ->> 'updated_at_esperado')::timestamptz then
          raise exception 'cambio_concurrente: %', v_q ->> 'id' using errcode = 'MD007';
        end if;
      end loop;
    end loop;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      if nullif(v_r ->> 'rechazo', '') is not null then
        continue;
      end if;
      select a.* into v_a
        from public.proyeccion_fila_anios a
        join public.proyeccion_filas pf on pf.id = a.fila_id
       where a.id = (v_r ->> 'id')::uuid
         and pf.proyeccion_id = v_proy_id;
      if not found then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      select pf.clave, pf.activo into v_clave, v_fila_activa
        from public.proyeccion_filas pf
       where pf.id = v_a.fila_id;
      if v_clave is distinct from v_r ->> 'fila_clave' or v_a.anio <> (v_r ->> 'anio')::integer then
        raise exception 'payload_invalido: fila_clave o anio no son los del registro' using errcode = 'MD011';
      end if;
      if v_tipo = 'mesa' and not exists (
        select 1
          from public.proyeccion_filas pf
          join public.lamina_gml lg on lg.gml_id = pf.gml_id and lg.activo
         where pf.id = v_a.fila_id
           and lg.lamina_id = v_r ->> 'lamina_id'
      ) then
        raise exception 'payload_invalido: el registro no es de un GML de la lamina' using errcode = 'MD011';
      end if;
      if v_a.updated_at is distinct from (v_r ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
      end if;
      if not v_a.activo or not v_fila_activa then
        raise exception 'filas_cambiaron: %', v_r ->> 'id' using errcode = 'MD006';
      end if;
      if coalesce((v_r ->> 'objetivo')::boolean, false) then
        if v_tipo = 'mesa' then
          v_x := jsonb_populate_record(null::public.proyeccion_fila_anios, coalesce(v_r -> 'set', '{}'::jsonb));
          if v_a.decidido is not null and v_a.origen = 'manual' and v_a.decision_lote_id is null
             and v_a.decision_ia_fila_id is null and v_a.decidido is distinct from v_x.decidido then
            if v_a.decidido_por_id is not distinct from v_perfil then
              v_propias := v_propias + 1;
            elsif v_proy.copiada_de_id is not null and v_a.decidido_at is not null and v_a.decidido_at < v_proy.created_at
              and left(coalesce(v_a.nota, ''), 16) = 'Mesa de decisión' and v_a.decidido_por_id is not null and (
              exists (
                select 1 from public.decisiones_lamina d
                 where d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and d.tipo = 'aprobacion'
                   and d.perfil_id = v_a.decidido_por_id
              )
              or exists (
                select 1
                  from public.proyeccion_lotes l
                  join public.proyeccion_lote_filas lf on lf.lote_id = l.id
                  join public.decisiones_lamina d on d.id = lf.decision_lamina_id
                 where l.proyeccion_id = v_proy.copiada_de_id
                   and l.tipo = 'mesa'
                   and l.perfil_id = v_a.decidido_por_id
                   and l.created_at < v_proy.created_at
                   and lf.objetivo = 'lamina'
                   and lf.resultado in ('escrita', 'escrita_parcial')
                   and d.lamina_id = v_r ->> 'lamina_id'
                   and d.anio = v_anio
                   and not exists (
                     select 1 from public.proyeccion_lotes r
                      where r.deshace_lote_id = l.id
                        and r.created_at < v_proy.created_at
                   )
              )
            ) then
              v_copiadas := v_copiadas + 1;
            else
              v_ajenas := v_ajenas + 1;
              if not (v_es_admin and (v_r ->> 'lamina_id') = any (v_ajeno_ok)) then
                raise exception 'manual_ajeno_sin_confirmar: %', v_r ->> 'lamina_id' using errcode = 'MD009';
              end if;
            end if;
          end if;
        elsif v_a.decision_lote_id is distinct from v_deshace then
          raise exception 'cambio_concurrente: %', v_r ->> 'id' using errcode = 'MD007';
        end if;
      end if;
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti
        from public.proyeccion_tiendas
       where id = (v_t ->> 'id')::uuid
         and proyeccion_id = v_proy_id;
      if not found or v_ti.updated_at is distinct from (v_t ->> 'updated_at_esperado')::timestamptz then
        raise exception 'cambio_concurrente: %', v_t ->> 'id' using errcode = 'MD007';
      end if;
      if not v_ti.activo then
        raise exception 'filas_cambiaron: %', v_t ->> 'id' using errcode = 'MD006';
      end if;
      if v_tipo = 'revertir_mesa' and not exists (
        select 1 from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'tienda'
           and lf.tienda_id = v_ti.tienda_id
           and lf.anio = v_ti.anio
           and lf.resultado = 'aplicada'
      ) then
        raise exception 'payload_invalido: el lote deshecho no movio ese total de tienda' using errcode = 'MD011';
      end if;
    end loop;

    v_fuente := case when v_tipo = 'mesa' then 'mesa' else 'revertir' end;

    for v_r in select e.value from jsonb_array_elements(v_regs) as e loop
      v_rech := nullif(v_r ->> 'rechazo', '');
      v_ranio := (v_r ->> 'anio')::integer;
      v_dlam := null;
      if v_tipo = 'mesa' then
        v_dlam := nullif(v_lam_dec ->> (v_r ->> 'lamina_id'), '')::uuid;
      else
        select lf.decision_lamina_id into v_dlam
          from public.proyeccion_lote_filas lf
         where lf.lote_id = v_deshace
           and lf.objetivo = 'fila_anio'
           and lf.fila_clave = v_r ->> 'fila_clave'
           and lf.anio = v_ranio;
      end if;
      if v_rech is not null then
        insert into public.proyeccion_lote_filas (
          lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, valor_actual, decidido_anterior,
          anterior, objetivo, decision_lamina_id
        )
        values (
          v_lote_id,
          (select pf.id from public.proyeccion_filas pf where pf.proyeccion_id = v_proy_id and pf.clave = v_r ->> 'fila_clave'),
          v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, v_rech, null,
          nullif(v_r ->> 'valor_esperado', '')::integer, nullif(v_r ->> 'valor_actual', '')::integer,
          nullif(v_r ->> 'decidido_anterior', '')::integer, null, 'fila_anio', v_dlam
        );
        continue;
      end if;

      select a.* into v_a from public.proyeccion_fila_anios a where a.id = (v_r ->> 'id')::uuid;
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
         and a.activo = true
      returning a.* into v_w;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      select sum(x) into v_suma from unnest(v_w.meses) as x;
      if (v_w.meses is null and v_w.decidido is not null and coalesce((v_r ->> 'objetivo')::boolean, false))
         or (v_w.meses is not null and coalesce(v_suma, 0) <> coalesce(v_w.decidido, v_w.propuesto, 0)) then
        raise exception 'meses_no_cuadran: %#%', v_r ->> 'fila_clave', v_ranio using errcode = 'MD010';
      end if;

      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, valor_esperado, decidido_anterior, anterior, objetivo,
        decision_lamina_id
      )
      values (
        v_lote_id, v_a.fila_id, v_r ->> 'fila_clave', coalesce(v_r ->> 'gm_clave', ''), v_ranio, v_fuente, 'aplicada',
        coalesce(v_w.decidido, v_w.propuesto, 0), nullif(v_r ->> 'valor_esperado', '')::integer, v_a.decidido,
        jsonb_build_object(
          'decidido', v_a.decidido,
          'origen', v_a.origen,
          'nota', v_a.nota,
          'propuesta_al_decidir', v_a.propuesta_al_decidir,
          'decidido_por_id', v_a.decidido_por_id,
          'decidido_por_nombre', v_a.decidido_por_nombre,
          'decidido_at', v_a.decidido_at,
          'decision_lote_id', v_a.decision_lote_id,
          'decision_ia_fila_id', v_a.decision_ia_fila_id,
          'vigente', coalesce(v_a.decidido, v_a.propuesto, 0)
        ),
        'fila_anio', v_dlam
      );
    end loop;

    for v_t in select e.value from jsonb_array_elements(v_tis) as e loop
      select * into v_ti from public.proyeccion_tiendas where id = (v_t ->> 'id')::uuid;
      v_set := coalesce(v_t -> 'set', '{}'::jsonb);
      v_tx := jsonb_populate_record(null::public.proyeccion_tiendas, v_set);
      update public.proyeccion_tiendas t
         set decidido = case when v_set ? 'decidido' then v_tx.decidido else t.decidido end,
             origen = case when v_set ? 'origen' then v_tx.origen else t.origen end,
             nota = case when v_set ? 'nota' then v_tx.nota else t.nota end,
             propuesta_al_decidir = case when v_set ? 'propuesta_al_decidir' then v_tx.propuesta_al_decidir else t.propuesta_al_decidir end,
             decidido_at = case when v_set ? 'decidido_at' then v_tx.decidido_at else t.decidido_at end,
             decidido_por_id = case when v_set ? 'decidido_por_id' then v_tx.decidido_por_id else t.decidido_por_id end,
             decidido_por_nombre = case when v_set ? 'decidido_por_nombre' then v_tx.decidido_por_nombre else t.decidido_por_nombre end
       where t.id = (v_t ->> 'id')::uuid
         and t.activo = true
      returning t.* into v_tw;
      get diagnostics v_n = row_count;
      if v_n <> 1 then
        raise exception 'registro_no_escrito' using errcode = 'MD012';
      end if;
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, decidido_anterior, anterior, objetivo, tienda_id
      )
      values (
        v_lote_id, null, 'tienda:' || v_ti.tienda_id::text, 'tienda', v_ti.anio, v_fuente, 'aplicada', v_tw.decidido, v_ti.decidido,
        jsonb_build_object(
          'decidido', v_ti.decidido,
          'origen', v_ti.origen,
          'nota', v_ti.nota,
          'propuesta_al_decidir', v_ti.propuesta_al_decidir,
          'decidido_at', v_ti.decidido_at,
          'decidido_por_id', v_ti.decidido_por_id,
          'decidido_por_nombre', v_ti.decidido_por_nombre,
          'delta_por_gml', case when jsonb_typeof(v_t -> 'delta_por_gml') = 'object' then v_t -> 'delta_por_gml' else null end
        ),
        'tienda', v_ti.tienda_id
      );
    end loop;

    if v_tipo = 'mesa' then
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, 'lamina:' || (e.value ->> 'lamina_id'), 'lamina', v_anio, v_fuente, e.value ->> 'resultado',
             nullif(e.value ->> 'valor', '')::integer, 'lamina', nullif(e.value ->> 'decision_lamina_id', '')::uuid
        from jsonb_array_elements(v_lams) as e;
    else
      insert into public.proyeccion_lote_filas (
        lote_id, fila_id, fila_clave, gm_clave, anio, fuente, resultado, valor, objetivo, decision_lamina_id
      )
      select v_lote_id, null, lf.fila_clave, 'lamina', v_anio, v_fuente, 'deshecha', lf.valor, 'lamina', lf.decision_lamina_id
        from public.proyeccion_lote_filas lf
       where lf.lote_id = v_deshace
         and lf.objetivo = 'lamina'
         and lf.resultado in ('escrita', 'escrita_parcial', 'adoptada');
    end if;

    select jsonb_build_object(
        'pedidas', count(*) filter (where f.objetivo = 'fila_anio'),
        'aplicadas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
        'rechazadas', coalesce((
          select jsonb_object_agg(q.resultado, q.n)
            from (
              select f2.resultado, count(*) as n
                from public.proyeccion_lote_filas f2
               where f2.lote_id = v_lote_id
                 and f2.objetivo = 'fila_anio'
                 and f2.resultado <> 'aplicada'
               group by f2.resultado
            ) q
        ), '{}'::jsonb),
        'por_fuente', '{"ia": {"filas": 0, "unidades": 0}, "metodo": {"filas": 0, "unidades": 0}}'::jsonb || jsonb_build_object(
          v_fuente, jsonb_build_object(
            'filas', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
            'unidades', coalesce(sum(f.valor) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'), 0)
          )
        ),
        'mesa', jsonb_build_object(
          'laminas', coalesce((
            select jsonb_object_agg(q.resultado, q.n)
              from (
                select f3.resultado, count(*) as n
                  from public.proyeccion_lote_filas f3
                 where f3.lote_id = v_lote_id
                   and f3.objetivo = 'lamina'
                 group by f3.resultado
              ) q
          ), '{}'::jsonb),
          'gml', (
            select count(distinct pf.gml_id)
              from public.proyeccion_lote_filas f4
              join public.proyeccion_filas pf on pf.id = f4.fila_id
             where f4.lote_id = v_lote_id
               and f4.objetivo = 'fila_anio'
               and f4.resultado = 'aplicada'
          ),
          'registros', count(*) filter (where f.objetivo = 'fila_anio' and f.resultado = 'aplicada'),
          'unidades_por_anio', coalesce((
            select jsonb_object_agg(q.anio::text, jsonb_build_object('antes', q.antes, 'despues', q.despues))
              from (
                select f5.anio, sum((f5.anterior ->> 'vigente')::integer) as antes, sum(f5.valor) as despues
                  from public.proyeccion_lote_filas f5
                 where f5.lote_id = v_lote_id
                   and f5.objetivo = 'fila_anio'
                   and f5.resultado = 'aplicada'
                 group by f5.anio
              ) q
          ), '{}'::jsonb),
          'manual_sobrescritas', jsonb_build_object('propias', v_propias, 'ajenas', v_ajenas, 'mesa_copiada', v_copiadas),
          'totales_tienda', count(*) filter (where f.objetivo = 'tienda')
        )
      )
      into v_resumen
      from public.proyeccion_lote_filas f
     where f.lote_id = v_lote_id;

    insert into public.proyeccion_lotes (
      id, confirmacion_id, proyeccion_id, tipo, revierte_lote_id, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion,
      filtro, resumen, efecto_gm_previsto, revision_confirmada, propuestas_gm, nota, perfil_id, usuario_nombre, created_at
    )
    select
      x.id, x.confirmacion_id, v_proy_id, v_tipo, null, v_deshace, v_anio, v_huella, v_proy.calculado_at,
      case when jsonb_typeof(x.filtro) = 'object' then x.filtro else '{}'::jsonb end,
      v_resumen,
      case when jsonb_typeof(x.efecto_gm_previsto) = 'array' then x.efecto_gm_previsto else '[]'::jsonb end,
      coalesce(x.revision_confirmada, false), '{}'::uuid[], x.nota, v_perfil, x.usuario_nombre, clock_timestamp()
    from jsonb_to_record(v_lote) as x(
      id uuid, confirmacion_id uuid, filtro jsonb, efecto_gm_previsto jsonb, revision_confirmada boolean, nota text, usuario_nombre text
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
        return public.respuesta_decision_mesa(v_lote_id, true);
      end if;
      raise exception 'lote_ajeno' using errcode = 'MD004';
  end;

  return public.respuesta_decision_mesa(v_lote_id, false);
end;
$$;

revoke execute on function public.aplicar_decision_mesa(jsonb) from public, anon, authenticated;
grant execute on function public.aplicar_decision_mesa(jsonb) to service_role;

comment on function public.aplicar_decision_mesa(jsonb) is
  'M7 07j E2 (0046): escribe un lote mesa (una tanda de la escritura de laminas aprobadas, o una adopcion) o revertir_mesa (deshace_lote_id: deshacer un lote mesa entero) en una transaccion, TODO O NADA. Valida el payload (MD011), bloquea la proyeccion (for no key update) antes de la idempotencia por lote.id (repetido o MD004), estado MD001, calculo vivo MD002, calculado_at MD003, lote deshecho MD005; candado de aviso por lamina (misma clave que registrar_decision_lamina) y aprobacion vigente y con la composicion de hoy MD008; pasada 1 for update en orden (fila_id, anio) y (tienda_id, anio): filas activas por GML MD006, updated_at MD007, manual ajeno sin admin ni casilla MD009 (con la excepcion de lo copiado por copiar_de); pasada 2 update de lista fija de 07g, Sigma meses = vigente MD010, row_count MD012. Lineas lamina, fila_anio (con anterior) y tienda (con delta_por_gml); resumen 07g + mesa; cabecera al final. Devuelve respuesta_decision_mesa. Autor (lote.perfil_id): perfil activo admin, planner o gerente_compras (MD011 perfil_no_valido; gerente desde la 0053, M0 00b); sobrescribir manual ajeno sigue exigiendo admin. Solo service_role.';

-- ===========================================================================================================================================
-- 3. Poscondición (ficha §2.2 paso 3): falla en voz alta si un `check` no quedó como se esperaba
-- ===========================================================================================================================================
-- Solo lee el catálogo. Por cada tabla de las tres: el constraint `<tabla>_rol_check` existe y admite `gerente_compras`, y la tabla tiene
-- exactamente UN `check` cuya única columna es `rol` (un `add constraint` repetido con otro nombre, o un `check` viejo que no se quitó,
-- dejaría dos y el más estrecho seguiría mandando). `aprobaciones_direccion_rol_check` debe existir y NO admitir `gerente_compras`.
do $$
declare
  v_tabla text;
  v_def text;
  v_n integer;
begin
  foreach v_tabla in array array['perfiles', 'revisiones_seguimiento', 'decisiones_lamina'] loop
    v_def := null;
    select pg_catalog.pg_get_constraintdef(c.oid)
      into v_def
      from pg_catalog.pg_constraint c
     where c.conrelid = pg_catalog.to_regclass('public.' || v_tabla)
       and c.conname = v_tabla || '_rol_check'
       and c.contype = 'c';
    if v_def is null or pg_catalog.strpos(v_def, '''gerente_compras''') = 0 then
      raise exception '0053 poscondicion: %_rol_check no admite gerente_compras (definicion: %)', v_tabla, coalesce(v_def, 'no existe');
    end if;

    select count(*)
      into v_n
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a
        on a.attrelid = c.conrelid
       and a.attname = 'rol'
       and not a.attisdropped
     where c.conrelid = pg_catalog.to_regclass('public.' || v_tabla)
       and c.contype = 'c'
       and c.conkey = array[a.attnum];
    if v_n <> 1 then
      raise exception '0053 poscondicion: la tabla % tiene % checks sobre la columna rol (se espera exactamente 1)', v_tabla, v_n;
    end if;
  end loop;

  v_def := null;
  select pg_catalog.pg_get_constraintdef(c.oid)
    into v_def
    from pg_catalog.pg_constraint c
   where c.conrelid = pg_catalog.to_regclass('public.aprobaciones_direccion')
     and c.conname = 'aprobaciones_direccion_rol_check'
     and c.contype = 'c';
  if v_def is null or pg_catalog.strpos(v_def, 'gerente_compras') > 0 then
    raise exception '0053 poscondicion: aprobaciones_direccion_rol_check debe existir y seguir sin gerente_compras (definicion: %)', coalesce(v_def, 'no existe');
  end if;
end
$$;

-- ===========================================================================================================================================
-- 4. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0053_rol_gerente_compras', 'M0 00b T1: rol gerente_compras en los checks de perfiles, revisiones_seguimiento y decisiones_lamina (aprobaciones_direccion sin cambios); agrupador_responsable_asignable, guardar_corrida_mesa, registrar_decision_lamina y aplicar_decision_mesa lo admiten')
on conflict (nombre) do nothing;
