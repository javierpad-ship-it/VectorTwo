-- 0049 · Captura manual, edición y confirmación de compras (M8 · 08g, entrega «0.13.1»; versión propuesta 0.23.0 · M8 g).
--
-- Ficha: docs/modulos/08g-captura-manual-de-compras.md (§2 modelo, §2.1 convenciones, §2.2 las cinco funciones, §5 reglas R1 a R20).
-- Decisiones propuestas D-08g-1 a D-08g-6. NUMERACIÓN: la 0026 que tenía reservada «0.13.1» se retira sin usarse (aplicarla detrás de
-- la 0048 rompería el orden de `migraciones_aplicadas`); la 0047 sigue reservada para E3a de 07j y la 0048 es de 08f. Depende de 0006
-- (`perfiles`), 0025 (`compras`, `compra_lineas`, `compra_linea_entregas`, `compra_linea_repartos`, `compra_linea_recepciones`,
-- `compra_eventos`, `compra_foto`, `compra_recalcular_estado`), 0032 (`compra_entrega_asignaciones`, `compra_embarques`,
-- `compra_foto_entregas`, `agrupador_es_activa`), 0035 (`migraciones_aplicadas`), 0038 (`compras.numero_oc` y el único parcial
-- `compras_proveedor_oc_uidx`) y 0039 (`compra_lineas.descripcion` y `.modelo`).
--
-- SE APLICA ANTES DEL CÓDIGO DE 08g y es inocua para el código desplegado: SOLO cinco funciones NUEVAS. Ninguna tabla, columna, índice,
-- trigger ni `create or replace` de una función existente (`importar_compra`, `editar_oc_compra` y `editar_ficha_linea` no se tocan).
--
-- Las cinco funciones (todas `returns jsonb`: `{ ok: true, compra_id, numero, revision, estado, estado_anterior?, linea_id? }` o
-- `{ ok: false, motivo, detalle? }`):
--   crear_compra(p_compra jsonb, p_actor jsonb)
--   editar_compra(p_compra uuid, p_revision integer, p_cambios jsonb, p_motivo text, p_actor jsonb, p_resumen text default null)
--   guardar_linea(p_compra uuid, p_revision integer, p_linea jsonb, p_motivo text, p_actor jsonb, p_resumen text default null)
--   quitar_linea(p_compra uuid, p_linea uuid, p_revision integer, p_motivo text, p_actor jsonb, p_resumen text default null)
--   confirmar_compra(p_compra uuid, p_revision integer, p_repartos jsonb, p_justificacion text, p_excede_tope jsonb, p_actor jsonb,
--                    p_resumen text default null)
-- `p_resumen` (texto corto del evento, lo arma la API con `resumenCambios`) no estaba en las firmas de la ficha, pero §2.1 paso 7 dice que
-- el resumen lo manda la API y la función lo recorta: va como ÚLTIMO parámetro con `default null`, así una llamada con los parámetros de
-- la ficha (por nombre, como hace `supabase.rpc`) sigue valiendo; si llega nulo, la función escribe un resumen propio. `crear_compra`
-- arma siempre el suyo.
-- `p_actor = { perfil_id, nombre, restringido? }`. RESTRINGIDO (comprador) como en `importar_compra` de la 0034: la clave `restringido:
-- true` lo activa y, como última barrera, también un `perfil_id` cuyo perfil tenga rol `comprador`. La clave solo AÑADE restricción.
--
-- PASOS COMUNES de las cuatro funciones que modifican una compra existente (ficha §2.1 y §0.12 de la 08):
--   1. `select … from compras where id = p_compra for update`. SOLO la compra: no bloquean viajes ni embarques. Leen las asignaciones
--      bajo el candado de la compra, que las funciones de agrupadores toman DESPUÉS de los embarques (08b §2.9): no hay ciclo de
--      interbloqueo; y como suben `revision`, un movimiento de agrupador planificado antes recibe `compra_cambio`.
--   2. No existe → `no_encontrada`; `cancelada` → `no_editable`; `revision <> p_revision` → `compra_cambio` (en ese orden).
--   3. Actor restringido: la compra debe ser `borrador` y `perfil_id = actor` (si no, `solo_borrador_propio`; `confirmar_compra` responde
--      `sin_permiso`: el comprador no confirma). Es la regla de la decisión 109, comprobada otra vez bajo el candado.
--   4. Pertenencia de la línea a la compra (`no_pertenece`) y línea activa (`linea_inactiva`).
--   5. Compra no borrador y `p_motivo` vacío → `motivo_requerido`. Va DESPUÉS de las demás validaciones de negocio: si la edición no se
--      puede hacer, se dice eso antes de pedir el motivo.
--   6. TODA validación va ANTES de la primera escritura: un `ok = false` no deja nada escrito. Lo que viola un `check` o una FK
--      (un periodo que no es día 1, un id de catálogo inexistente) lanza una excepción y deshace todo (R4).
--   7. Escribe, `compra_recalcular_estado(p_compra)`, `revision + 1`, `updated_by_*` y UN evento en `compra_eventos` con
--      `antes = compra_foto(c) || compra_foto_entregas(c)` tomado antes de escribir, `despues` igual después, `motivo` (recortado a 300) y
--      `resumen` (recortado a 300). `estado_anterior` en la respuesta deja a la API armar el aviso `vuelve_a_confirmada`.
--
-- ENTREGAS (crear_compra y guardar_linea): 1 a 24 por línea (`max_entregas` si pasan de 24; ninguna → `entregas_no_cuadran`), meses sin
-- repetir (la API los funde con `fundirEntregas`; uno repetido → `entregas_no_cuadran` con `detalle.periodo_repetido`), Σ = unidades
-- (`entregas_no_cuadran`) y ninguna antes del mes de la fecha de compra (`entrega_antes_de_compra`). Las entregas nuevas nacen con
-- `origen = 'manual'` y sin embarque. `llegada_periodo` = la primera entrega.
-- EDICIÓN DE ENTREGAS en `guardar_linea` (con `p_linea.id`): se emparejan por `periodo` con las actuales de la línea:
--   * actual con asignaciones (08b): debe seguir en la lista nueva con unidades ≥ Σ asignaciones (invariante I1 de 08b: se suman TODAS
--     las asignaciones de la entrega, igual que `aplicar_movimiento_agrupador`; si falta, la FK `restrict` impediría además borrarla).
--     Si falta o baja → `entrega_asignada` con `detalle = { periodo, asignadas, embarque }` (contrato 08b §3.10). Se actualiza EN EL
--     LUGAR: conserva `id`, asignaciones y `origen`. NINGUNA función de esta migración escribe `compra_entrega_asignaciones` (R11).
--   * actual sin asignaciones: si sigue el mes, en el lugar; si no, se borra (sus repartos caen por la cascada; su estado queda en el
--     `antes` del evento).
--   * nueva: `origen = 'manual'`.
--   Las recepciones no apuntan a entregas (FIFO al leer, regla 4 de la 08): reemplazar entregas nunca toca recepciones.
-- REPARTOS de un lote (`barrer_marca`), por entrega, enlazados por `entrega_periodo` (todavía no hay ids de entrega):
--   `[{ entrega_periodo, marca_id, genero_mundo_linea_id, equivalencia_id?, unidades, reparto_id?, reparto_version?, temporada?,
--      error_reparto_pp? }]`. Un reparto cuyo `entrega_periodo` no es de ninguna entrega de la línea → `sin_reparto`. En un borrador
--   pueden venir vacíos (lote sin reparto vigente, R9). Al editar: `p_linea.repartos` nulo o ausente los CONSERVA, un arreglo los
--   REEMPLAZA (R10, lo decide la API); una línea que pasa a `especifica` pierde los suyos. INVARIANTE D-08g-3: en una compra que no es
--   borrador, toda línea de lote activa queda con repartos que suman cada entrega; si no → `sin_reparto` (`guardar_linea`) y
--   `confirmar_compra` no confirma si alguna no lo cumple.
-- ESTRUCTURA DE LA LÍNEA (defensa en profundidad; la regla 15 completa la valida la API con `motivoRechazoLinea`): `tipo` solo
-- `especifica` o `barrer_marca` (otro → `tipo_no_disponible`, `barrer_mezcla` es de M9a); `especifica` con GML y EXACTAMENTE una de marca o
-- agrupación; `barrer_marca` con marca, sin GML, sin agrupación y sin equivalencia; unidades > 0. Si no → `linea_invalida`.
--
-- Por qué `quitar_linea` mira solo asignaciones ACTIVAS (`agrupador_es_activa`, ficha §2.2) y `guardar_linea` mira TODAS: desactivar una
-- línea no borra sus entregas (la asignación histórica sigue apuntando a una fila que existe), mientras que quitar un mes de una entrega
-- la borraría y la FK `restrict` lo impide para cualquier asignación.
--
-- OC (decisión 121): `crear_compra` y `editar_compra` (cambio de proveedor) capturan `unique_violation` de `compras_proveedor_oc_uidx` (y
-- solo de ese índice: cualquier otra se relanza) y devuelven `{ ok: false, motivo: 'oc_repetida', compra, detalle: { compra } }` con el
-- número de la compra viva del mismo proveedor que ya la tiene (`compra` arriba, como `editar_oc_compra`). La OC de `crear_compra` va
-- recortada; más de 40 caracteres → `oc_invalida` (mismo motivo que `editar_oc_compra`).
--
-- Idempotente: solo `create or replace function`, `revoke`/`grant`/`comment` repetibles y el registro final con `on conflict do nothing`.
-- Sin `do $$ … $$`. Sin `drop`, `delete`, `update` ni `truncate` A NIVEL DE MIGRACIÓN (dentro de los cuerpos sí: es su trabajo).
--
-- Seguridad: no hay tablas nuevas (nada que activar en RLS). Funciones `security invoker`, `search_path` vacío, todo calificado, sin SQL
-- dinámico, `execute` solo para `service_role` (`revoke … from public, anon, authenticated` explícito por función). Las funciones no
-- deciden el rol de la persona (lo hacen los guards de las rutas), salvo la regla `restringido`, que se repite bajo candado.
-- Los cuerpos van sin comentarios `--` (el SQL Editor de Supabase los parsea mal dentro de `$$` y se aplican por `execute_sql`): lo que
-- hay que saber de cada función está encima de ella.

-- ===========================================================================================================================================
-- 1. `crear_compra(p_compra, p_actor)`
-- ===========================================================================================================================================
-- p_compra = { proveedor_id, fecha_compra: 'aaaa-mm-dd', moneda?: 'PEN', numero_oc?, referencia?, nota?,
--              lineas: [{ tipo?: 'especifica', genero_mundo_linea_id?, equivalencia_id?, marca_id?, agrupacion_marca_id?, alcance?: {},
--                         tallas?: 'ambas', unidades, costo_unitario?, destino?: 'cd', tienda_id?, nota?, descripcion?, modelo?, avisos?: [],
--                         entregas: [{ periodo: 'aaaa-mm-01', unidades }], repartos?: [...] }] }   (1 a 50 líneas)
-- `viaje_id` se ignora: si la pantalla eligió viaje, la API llama después a `asignar_viaje_compras` en otra transacción (08b §3.9).
-- Inserta una compra `borrador` (sin `confirmada_*`) con `origen = intercompany_cd` si el proveedor es intercompany y `comprador` si no, a
-- nombre del actor (`perfil_id`, `usuario_nombre`, también `updated_by_*`), con `revision = 0` (como `importar_compra`). Cualquier rol
-- crea (D-08g-1): `restringido` no limita aquí. Evento `crear` con `antes` nulo.
-- Motivos: sin_lineas, max_lineas (> 50), oc_invalida, proveedor_inexistente, proveedor_inactivo, tipo_no_disponible, linea_invalida,
-- max_entregas, entregas_no_cuadran, entrega_antes_de_compra, sin_reparto (reparto sin entrega), oc_repetida. Los motivos de línea llevan
-- `detalle.linea` (índice desde 0 en `lineas`).
-- Devuelve { ok, compra_id, numero, revision, estado, lineas: [linea_id, …] } (en el orden de `p_compra.lineas`).
create or replace function public.crear_compra(p_compra jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_prov_id uuid := nullif(p_compra ->> 'proveedor_id', '')::uuid;
  v_prov public.proveedores%rowtype;
  v_fecha date := nullif(p_compra ->> 'fecha_compra', '')::date;
  v_oc text := nullif(btrim(p_compra ->> 'numero_oc'), '');
  v_lineas jsonb := p_compra -> 'lineas';
  v_l jsonb;
  v_i integer;
  v_tipo text;
  v_entregas jsonb;
  v_repartos jsonb;
  v_unidades integer;
  v_rep date;
  v_restriccion text;
  v_otra text;
  v_compra_id uuid;
  v_numero text;
  v_linea_id uuid;
  v_ids jsonb := '[]'::jsonb;
  v_total bigint := 0;
  v_estado text;
  v_revision integer;
begin
  if v_lineas is null or jsonb_typeof(v_lineas) <> 'array' or jsonb_array_length(v_lineas) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sin_lineas');
  end if;
  if jsonb_array_length(v_lineas) > 50 then
    return jsonb_build_object('ok', false, 'motivo', 'max_lineas');
  end if;
  if v_oc is not null and char_length(v_oc) > 40 then
    return jsonb_build_object('ok', false, 'motivo', 'oc_invalida');
  end if;
  if v_prov_id is null then
    return jsonb_build_object('ok', false, 'motivo', 'proveedor_inexistente');
  end if;
  select * into v_prov from public.proveedores p where p.id = v_prov_id;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'proveedor_inexistente');
  end if;
  if not v_prov.activo then
    return jsonb_build_object('ok', false, 'motivo', 'proveedor_inactivo');
  end if;

  for v_i in 0 .. jsonb_array_length(v_lineas) - 1 loop
    v_l := v_lineas -> v_i;
    v_tipo := coalesce(nullif(v_l ->> 'tipo', ''), 'especifica');
    v_unidades := nullif(v_l ->> 'unidades', '')::integer;
    v_entregas := case when jsonb_typeof(v_l -> 'entregas') = 'array' then v_l -> 'entregas' else '[]'::jsonb end;
    v_repartos := case when jsonb_typeof(v_l -> 'repartos') = 'array' then v_l -> 'repartos' else '[]'::jsonb end;

    if v_tipo not in ('especifica', 'barrer_marca') then
      return jsonb_build_object('ok', false, 'motivo', 'tipo_no_disponible', 'detalle', jsonb_build_object('linea', v_i));
    end if;
    if v_unidades is null or v_unidades <= 0
       or (v_tipo = 'especifica'
           and (nullif(v_l ->> 'genero_mundo_linea_id', '') is null
                or (nullif(v_l ->> 'marca_id', '') is null) = (nullif(v_l ->> 'agrupacion_marca_id', '') is null)))
       or (v_tipo = 'barrer_marca'
           and (nullif(v_l ->> 'genero_mundo_linea_id', '') is not null
                or nullif(v_l ->> 'agrupacion_marca_id', '') is not null
                or nullif(v_l ->> 'equivalencia_id', '') is not null
                or nullif(v_l ->> 'marca_id', '') is null)) then
      return jsonb_build_object('ok', false, 'motivo', 'linea_invalida', 'detalle', jsonb_build_object('linea', v_i));
    end if;
    if jsonb_array_length(v_entregas) > 24 then
      return jsonb_build_object('ok', false, 'motivo', 'max_entregas', 'detalle', jsonb_build_object('linea', v_i));
    end if;
    select x.periodo into v_rep
    from (select (e ->> 'periodo')::date as periodo from jsonb_array_elements(v_entregas) e) x
    group by x.periodo
    having count(*) > 1
    order by x.periodo
    limit 1;
    if v_rep is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran',
        'detalle', jsonb_build_object('linea', v_i, 'periodo_repetido', v_rep));
    end if;
    if jsonb_array_length(v_entregas) = 0
       or coalesce((select sum((e ->> 'unidades')::integer) from jsonb_array_elements(v_entregas) e), 0) <> v_unidades then
      return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran', 'detalle', jsonb_build_object('linea', v_i));
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_entregas) e
      where (e ->> 'periodo')::date < date_trunc('month', v_fecha)::date
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_antes_de_compra', 'detalle', jsonb_build_object('linea', v_i));
    end if;
    if v_tipo = 'barrer_marca' and exists (
      select 1 from jsonb_array_elements(v_repartos) r
      where not exists (
        select 1 from jsonb_array_elements(v_entregas) e
        where (e ->> 'periodo')::date = (r ->> 'entrega_periodo')::date
      )
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_reparto', 'detalle', jsonb_build_object('linea', v_i));
    end if;
  end loop;

  begin
    insert into public.compras (
      proveedor_id, origen, estado, fecha_compra, referencia, moneda, nota, numero_oc,
      perfil_id, usuario_nombre, updated_by_id, updated_by_nombre
    )
    values (
      v_prov_id,
      case when v_prov.es_intercompany then 'intercompany_cd' else 'comprador' end,
      'borrador',
      v_fecha,
      nullif(btrim(p_compra ->> 'referencia'), ''),
      coalesce(nullif(btrim(p_compra ->> 'moneda'), ''), 'PEN'),
      nullif(btrim(p_compra ->> 'nota'), ''),
      v_oc,
      v_perfil, v_nombre, v_perfil, v_nombre
    )
    returning id, numero into v_compra_id, v_numero;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      if v_restriccion is distinct from 'compras_proveedor_oc_uidx' then
        raise;
      end if;
      select c2.numero into v_otra
      from public.compras c2
      where c2.proveedor_id = v_prov_id
        and c2.estado <> 'cancelada'
        and upper(btrim(c2.numero_oc)) = upper(v_oc)
      order by c2.numero
      limit 1;
      return jsonb_build_object('ok', false, 'motivo', 'oc_repetida', 'compra', v_otra,
        'detalle', jsonb_build_object('compra', v_otra));
  end;

  for v_i in 0 .. jsonb_array_length(v_lineas) - 1 loop
    v_l := v_lineas -> v_i;
    v_tipo := coalesce(nullif(v_l ->> 'tipo', ''), 'especifica');
    v_entregas := v_l -> 'entregas';

    insert into public.compra_lineas (
      compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas,
      unidades, costo_unitario, llegada_periodo, destino, tienda_id, alcance, nota, avisos, descripcion, modelo
    )
    values (
      v_compra_id,
      v_tipo,
      nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
      nullif(v_l ->> 'equivalencia_id', '')::uuid,
      nullif(v_l ->> 'marca_id', '')::uuid,
      nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
      coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
      (v_l ->> 'unidades')::integer,
      nullif(v_l ->> 'costo_unitario', '')::numeric,
      (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_entregas) e),
      coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
      nullif(v_l ->> 'tienda_id', '')::uuid,
      case when v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'alcance') = 'object' then v_l -> 'alcance' else '{}'::jsonb end,
      nullif(btrim(v_l ->> 'nota'), ''),
      case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else '[]'::jsonb end,
      nullif(btrim(v_l ->> 'descripcion'), ''),
      nullif(btrim(v_l ->> 'modelo'), '')
    )
    returning id into v_linea_id;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (e ->> 'periodo')::date, (e ->> 'unidades')::integer, 'manual'
    from jsonb_array_elements(v_entregas) e;

    if v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'repartos') = 'array' then
      insert into public.compra_linea_repartos (
        linea_id, entrega_id, marca_id, genero_mundo_linea_id, equivalencia_id, unidades,
        reparto_id, reparto_version, temporada, error_reparto_pp
      )
      select
        v_linea_id,
        en.id,
        (r ->> 'marca_id')::uuid,
        (r ->> 'genero_mundo_linea_id')::uuid,
        nullif(r ->> 'equivalencia_id', '')::uuid,
        (r ->> 'unidades')::integer,
        nullif(r ->> 'reparto_id', '')::uuid,
        nullif(r ->> 'reparto_version', '')::integer,
        nullif(r ->> 'temporada', ''),
        nullif(r ->> 'error_reparto_pp', '')::numeric
      from jsonb_array_elements(v_l -> 'repartos') r
      join public.compra_linea_entregas en
        on en.linea_id = v_linea_id and en.periodo = (r ->> 'entrega_periodo')::date;
    end if;

    v_ids := v_ids || to_jsonb(v_linea_id);
    v_total := v_total + (v_l ->> 'unidades')::integer;
  end loop;

  v_estado := public.compra_recalcular_estado(v_compra_id);
  select c.revision into v_revision from public.compras c where c.id = v_compra_id;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    v_compra_id,
    null,
    'crear',
    null,
    public.compra_foto(v_compra_id) || public.compra_foto_entregas(v_compra_id),
    null,
    left(format('Compra creada en borrador: %s linea(s), %s u', jsonb_array_length(v_ids), v_total), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', v_compra_id,
    'numero', v_numero,
    'revision', v_revision,
    'estado', v_estado,
    'lineas', v_ids
  );
end;
$$;

revoke execute on function public.crear_compra(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_compra(jsonb, jsonb) to service_role;

comment on function public.crear_compra(jsonb, jsonb) is
  'M8 08g (0049): crea UNA compra en borrador con sus lineas (1 a 50), entregas (origen manual) y repartos por entrega de los lotes, en una transaccion. origen intercompany_cd si el proveedor es intercompany, comprador si no; a nombre del actor; revision 0; evento crear. No asigna viaje. Motivos: sin_lineas, max_lineas, oc_invalida, proveedor_inexistente, proveedor_inactivo, tipo_no_disponible, linea_invalida, max_entregas, entregas_no_cuadran, entrega_antes_de_compra, sin_reparto, oc_repetida (con el numero de la compra que ya tiene la OC). Solo service_role.';

-- ===========================================================================================================================================
-- 2. `editar_compra(p_compra, p_revision, p_cambios, p_motivo, p_actor, p_resumen)`
-- ===========================================================================================================================================
-- Cambia SOLO las claves PRESENTES en `p_cambios` de `proveedor_id`, `fecha_compra`, `referencia`, `moneda` y `nota` (la OC sigue en
-- `editar_oc_compra` y el viaje en `asignar_viaje_compras`). `referencia` y `nota` presentes con nulo o vacío se borran; `proveedor_id`,
-- `fecha_compra` y `moneda` presentes con nulo se ignoran (son obligatorias). Si cambia el proveedor, recalcula `origen` entre `comprador`
-- e `intercompany_cd` (`carga_inicial` se conserva). Evento `editar_cabecera`.
-- Motivos: los comunes (no_encontrada, no_editable, compra_cambio, solo_borrador_propio, motivo_requerido); sin_cambios (ninguna clave
-- presente cambia el valor guardado; va antes de motivo_requerido), proveedor_inexistente, proveedor_inactivo, fecha_posterior_a_recepcion
-- (alguna recepción de la compra con `recibida_periodo` anterior al mes de la nueva fecha; espejo de `recepcion_antes_de_compra`),
-- entrega_antes_de_compra (alguna entrega de una línea ACTIVA antes del mes de la nueva fecha), oc_repetida (cambiar de proveedor una compra
-- con OC que choca con `compras_proveedor_oc_uidx`, 08b-1b §2.11).
-- Devuelve además `cambios`: las claves que cambiaron (la API arma con ellas `clave_otro_proveedor` y `moneda_sin_conversion`).
create or replace function public.editar_compra(
  p_compra uuid,
  p_revision integer,
  p_cambios jsonb,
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
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_prov public.proveedores%rowtype;
  v_cambios jsonb := case when jsonb_typeof(p_cambios) = 'object' then p_cambios else '{}'::jsonb end;
  v_prov_id uuid;
  v_fecha date;
  v_ref text;
  v_moneda text;
  v_nota text;
  v_origen text;
  v_lista text[] := '{}';
  v_restriccion text;
  v_otra text;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_c.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_restringido
     and (v_c.estado <> 'borrador' or v_perfil is null or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;

  v_prov_id := case when v_cambios -> 'proveedor_id' is not null
                    then coalesce(nullif(v_cambios ->> 'proveedor_id', '')::uuid, v_c.proveedor_id)
                    else v_c.proveedor_id end;
  v_fecha := case when v_cambios -> 'fecha_compra' is not null
                  then coalesce(nullif(v_cambios ->> 'fecha_compra', '')::date, v_c.fecha_compra)
                  else v_c.fecha_compra end;
  v_ref := case when v_cambios -> 'referencia' is not null
                then nullif(btrim(v_cambios ->> 'referencia'), '')
                else v_c.referencia end;
  v_moneda := case when v_cambios -> 'moneda' is not null
                   then coalesce(nullif(btrim(v_cambios ->> 'moneda'), ''), v_c.moneda)
                   else v_c.moneda end;
  v_nota := case when v_cambios -> 'nota' is not null
                 then nullif(btrim(v_cambios ->> 'nota'), '')
                 else v_c.nota end;

  if v_prov_id is distinct from v_c.proveedor_id then
    v_lista := v_lista || 'proveedor_id'::text;
  end if;
  if v_fecha is distinct from v_c.fecha_compra then
    v_lista := v_lista || 'fecha_compra'::text;
  end if;
  if v_ref is distinct from v_c.referencia then
    v_lista := v_lista || 'referencia'::text;
  end if;
  if v_moneda is distinct from v_c.moneda then
    v_lista := v_lista || 'moneda'::text;
  end if;
  if v_nota is distinct from v_c.nota then
    v_lista := v_lista || 'nota'::text;
  end if;
  if cardinality(v_lista) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sin_cambios');
  end if;

  v_origen := v_c.origen;
  if v_prov_id is distinct from v_c.proveedor_id then
    select * into v_prov from public.proveedores p where p.id = v_prov_id;
    if not found then
      return jsonb_build_object('ok', false, 'motivo', 'proveedor_inexistente');
    end if;
    if not v_prov.activo then
      return jsonb_build_object('ok', false, 'motivo', 'proveedor_inactivo');
    end if;
    if v_c.origen in ('comprador', 'intercompany_cd') then
      v_origen := case when v_prov.es_intercompany then 'intercompany_cd' else 'comprador' end;
    end if;
  end if;

  if v_fecha is distinct from v_c.fecha_compra then
    if exists (
      select 1
      from public.compra_linea_recepciones r
      join public.compra_lineas l on l.id = r.linea_id
      where l.compra_id = p_compra
        and r.recibida_periodo < date_trunc('month', v_fecha)::date
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'fecha_posterior_a_recepcion');
    end if;
    if exists (
      select 1
      from public.compra_linea_entregas e
      join public.compra_lineas l on l.id = e.linea_id
      where l.compra_id = p_compra
        and l.activo
        and e.periodo < date_trunc('month', v_fecha)::date
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_antes_de_compra');
    end if;
  end if;

  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  begin
    update public.compras
    set proveedor_id = v_prov_id,
        origen = v_origen,
        fecha_compra = v_fecha,
        referencia = v_ref,
        moneda = v_moneda,
        nota = v_nota
    where id = p_compra;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      if v_restriccion is distinct from 'compras_proveedor_oc_uidx' then
        raise;
      end if;
      select c2.numero into v_otra
      from public.compras c2
      where c2.proveedor_id = v_prov_id
        and c2.id <> p_compra
        and c2.estado <> 'cancelada'
        and upper(btrim(c2.numero_oc)) = upper(btrim(v_c.numero_oc))
      order by c2.numero
      limit 1;
      return jsonb_build_object('ok', false, 'motivo', 'oc_repetida', 'compra', v_otra,
        'detalle', jsonb_build_object('compra', v_otra));
  end;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'editar_cabecera',
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    left(v_motivo, 300),
    left(coalesce(nullif(btrim(p_resumen), ''), 'Cabecera editada: ' || array_to_string(v_lista, ', ')), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado,
    'cambios', to_jsonb(v_lista)
  );
end;
$$;

revoke execute on function public.editar_compra(uuid, integer, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.editar_compra(uuid, integer, jsonb, text, jsonb, text) to service_role;

comment on function public.editar_compra(uuid, integer, jsonb, text, jsonb, text) is
  'M8 08g (0049): edita la cabecera de una compra (solo las claves presentes de proveedor_id, fecha_compra, referencia, moneda y nota). Bloquea la compra, compara revision, aplica la regla restringido (comprador: solo su borrador), exige motivo si no es borrador, recalcula origen al cambiar de proveedor (carga_inicial se conserva), recalcula estado, sube revision y deja el evento editar_cabecera. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, sin_cambios, proveedor_inexistente, proveedor_inactivo, fecha_posterior_a_recepcion, entrega_antes_de_compra, motivo_requerido, oc_repetida. Solo service_role.';

-- ===========================================================================================================================================
-- 3. `guardar_linea(p_compra, p_revision, p_linea, p_motivo, p_actor, p_resumen)`
-- ===========================================================================================================================================
-- p_linea = { id?, tipo?, genero_mundo_linea_id?, equivalencia_id?, marca_id?, agrupacion_marca_id?, alcance?, tallas?, unidades,
--             costo_unitario?, destino?, tienda_id?, nota?, descripcion?, modelo?, avisos?, entregas: [...], repartos?: [...] | null }
--   * SIN `id`: agrega una línea (con `descripcion` y `modelo` opcionales), sus entregas y repartos. Evento `agregar_linea`.
--   * CON `id`: reemplaza la línea entera (tipo, GML, equivalencia, marca o agrupación, alcance, tallas, unidades, costo, destino, tienda,
--     nota y, si viene, `avisos`) y sus entregas (emparejadas por mes, ver arriba); repartos según R10. NO toca `descripcion` ni `modelo`
--     (siguen en `editar_ficha_linea`, D-08g-6) ni `clave_importacion`, `huella_importacion`, `unidades_recibidas`, `unidades_canceladas`.
--     Evento `editar_linea`.
-- SALDO CERRADO (compra con `cancelada_at`): no se agregan líneas y, al editar, no cambian unidades ni entregas (`saldo_cerrado`); lo demás
-- (GML, marca, costo…) sí.
-- Orden de los motivos: comunes (no_encontrada, no_editable, compra_cambio, solo_borrador_propio), no_pertenece, linea_inactiva,
-- tipo_no_disponible, linea_invalida, unidades_menores_que_recibidas, saldo_cerrado, max_entregas, entregas_no_cuadran,
-- entrega_antes_de_compra, entrega_asignada, sin_reparto, motivo_requerido.
create or replace function public.guardar_linea(
  p_compra uuid,
  p_revision integer,
  p_linea jsonb,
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
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_l jsonb := case when jsonb_typeof(p_linea) = 'object' then p_linea else '{}'::jsonb end;
  v_linea_id uuid;
  v_editar boolean;
  v_tipo text;
  v_unidades integer;
  v_entregas jsonb;
  v_repartos jsonb;
  v_c public.compras%rowtype;
  v_old public.compra_lineas%rowtype;
  v_rep date;
  v_det jsonb;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  v_linea_id := nullif(v_l ->> 'id', '')::uuid;
  v_editar := v_linea_id is not null;
  v_tipo := coalesce(nullif(v_l ->> 'tipo', ''), 'especifica');
  v_unidades := nullif(v_l ->> 'unidades', '')::integer;
  v_entregas := case when jsonb_typeof(v_l -> 'entregas') = 'array' then v_l -> 'entregas' else '[]'::jsonb end;
  v_repartos := case when jsonb_typeof(v_l -> 'repartos') = 'array' then v_l -> 'repartos' else null end;

  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_c.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_restringido
     and (v_c.estado <> 'borrador' or v_perfil is null or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;

  if v_editar then
    select * into v_old from public.compra_lineas l where l.id = v_linea_id and l.compra_id = p_compra;
    if not found then
      return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
    end if;
    if not v_old.activo then
      return jsonb_build_object('ok', false, 'motivo', 'linea_inactiva');
    end if;
  end if;

  if v_tipo not in ('especifica', 'barrer_marca') then
    return jsonb_build_object('ok', false, 'motivo', 'tipo_no_disponible');
  end if;
  if v_unidades is null or v_unidades <= 0
     or (v_tipo = 'especifica'
         and (nullif(v_l ->> 'genero_mundo_linea_id', '') is null
              or (nullif(v_l ->> 'marca_id', '') is null) = (nullif(v_l ->> 'agrupacion_marca_id', '') is null)))
     or (v_tipo = 'barrer_marca'
         and (nullif(v_l ->> 'genero_mundo_linea_id', '') is not null
              or nullif(v_l ->> 'agrupacion_marca_id', '') is not null
              or nullif(v_l ->> 'equivalencia_id', '') is not null
              or nullif(v_l ->> 'marca_id', '') is null)) then
    return jsonb_build_object('ok', false, 'motivo', 'linea_invalida');
  end if;

  if v_editar and v_unidades < v_old.unidades_recibidas then
    return jsonb_build_object('ok', false, 'motivo', 'unidades_menores_que_recibidas',
      'detalle', jsonb_build_object('recibidas', v_old.unidades_recibidas));
  end if;

  if v_c.cancelada_at is not null then
    if not v_editar then
      return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
    end if;
    if v_unidades <> v_old.unidades
       or exists (
         select e.periodo, e.unidades from public.compra_linea_entregas e where e.linea_id = v_linea_id
         except
         select (n ->> 'periodo')::date, (n ->> 'unidades')::integer from jsonb_array_elements(v_entregas) n
       )
       or exists (
         select (n ->> 'periodo')::date, (n ->> 'unidades')::integer from jsonb_array_elements(v_entregas) n
         except
         select e.periodo, e.unidades from public.compra_linea_entregas e where e.linea_id = v_linea_id
       ) then
      return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
    end if;
  end if;

  if jsonb_array_length(v_entregas) > 24 then
    return jsonb_build_object('ok', false, 'motivo', 'max_entregas');
  end if;
  select x.periodo into v_rep
  from (select (e ->> 'periodo')::date as periodo from jsonb_array_elements(v_entregas) e) x
  group by x.periodo
  having count(*) > 1
  order by x.periodo
  limit 1;
  if v_rep is not null then
    return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran',
      'detalle', jsonb_build_object('periodo_repetido', v_rep));
  end if;
  if jsonb_array_length(v_entregas) = 0
     or coalesce((select sum((e ->> 'unidades')::integer) from jsonb_array_elements(v_entregas) e), 0) <> v_unidades then
    return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_entregas) e
    where (e ->> 'periodo')::date < date_trunc('month', v_c.fecha_compra)::date
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'entrega_antes_de_compra');
  end if;

  if v_editar then
    select jsonb_build_object('periodo', x.periodo, 'asignadas', x.asignadas, 'embarque', x.embarque)
    into v_det
    from (
      select e.periodo,
             sum(a.unidades)::integer as asignadas,
             min(b.codigo) as embarque,
             coalesce((select sum((n ->> 'unidades')::integer)
                       from jsonb_array_elements(v_entregas) n
                       where (n ->> 'periodo')::date = e.periodo), 0) as nuevas
      from public.compra_linea_entregas e
      join public.compra_entrega_asignaciones a on a.entrega_id = e.id
      join public.compra_embarques b on b.id = a.embarque_id
      where e.linea_id = v_linea_id
      group by e.id, e.periodo
    ) x
    where x.nuevas < x.asignadas
    order by x.periodo
    limit 1;
    if v_det is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_asignada', 'detalle', v_det);
    end if;
  end if;

  if v_tipo = 'barrer_marca' then
    if v_repartos is not null and exists (
      select 1 from jsonb_array_elements(v_repartos) r
      where not exists (
        select 1 from jsonb_array_elements(v_entregas) e
        where (e ->> 'periodo')::date = (r ->> 'entrega_periodo')::date
      )
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_reparto');
    end if;
    if v_c.estado <> 'borrador' and exists (
      select 1
      from jsonb_array_elements(v_entregas) e
      where (e ->> 'unidades')::integer <> case
              when v_repartos is not null then
                coalesce((select sum((r ->> 'unidades')::integer)
                          from jsonb_array_elements(v_repartos) r
                          where (r ->> 'entrega_periodo')::date = (e ->> 'periodo')::date), 0)
              when v_editar then
                coalesce((select sum(rp.unidades)
                          from public.compra_linea_repartos rp
                          join public.compra_linea_entregas ce on ce.id = rp.entrega_id
                          where ce.linea_id = v_linea_id and ce.periodo = (e ->> 'periodo')::date), 0)
              else 0
            end
    ) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_reparto');
    end if;
  end if;

  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  if v_editar then
    update public.compra_lineas
    set tipo = v_tipo,
        genero_mundo_linea_id = nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
        equivalencia_id = nullif(v_l ->> 'equivalencia_id', '')::uuid,
        marca_id = nullif(v_l ->> 'marca_id', '')::uuid,
        agrupacion_marca_id = nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
        tallas = coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
        unidades = v_unidades,
        costo_unitario = nullif(v_l ->> 'costo_unitario', '')::numeric,
        llegada_periodo = (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_entregas) e),
        destino = coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
        tienda_id = nullif(v_l ->> 'tienda_id', '')::uuid,
        alcance = case when v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'alcance') = 'object'
                       then v_l -> 'alcance' else '{}'::jsonb end,
        nota = nullif(btrim(v_l ->> 'nota'), ''),
        avisos = case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else avisos end
    where id = v_linea_id;

    if v_tipo <> 'barrer_marca' or v_repartos is not null then
      delete from public.compra_linea_repartos where linea_id = v_linea_id;
    end if;

    delete from public.compra_linea_entregas e
    where e.linea_id = v_linea_id
      and not exists (
        select 1 from jsonb_array_elements(v_entregas) n where (n ->> 'periodo')::date = e.periodo
      );

    update public.compra_linea_entregas e
    set unidades = (n ->> 'unidades')::integer
    from jsonb_array_elements(v_entregas) n
    where e.linea_id = v_linea_id
      and e.periodo = (n ->> 'periodo')::date
      and e.unidades <> (n ->> 'unidades')::integer;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (n ->> 'periodo')::date, (n ->> 'unidades')::integer, 'manual'
    from jsonb_array_elements(v_entregas) n
    where not exists (
      select 1 from public.compra_linea_entregas e
      where e.linea_id = v_linea_id and e.periodo = (n ->> 'periodo')::date
    );
  else
    insert into public.compra_lineas (
      compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas,
      unidades, costo_unitario, llegada_periodo, destino, tienda_id, alcance, nota, avisos, descripcion, modelo
    )
    values (
      p_compra,
      v_tipo,
      nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
      nullif(v_l ->> 'equivalencia_id', '')::uuid,
      nullif(v_l ->> 'marca_id', '')::uuid,
      nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
      coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
      v_unidades,
      nullif(v_l ->> 'costo_unitario', '')::numeric,
      (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_entregas) e),
      coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
      nullif(v_l ->> 'tienda_id', '')::uuid,
      case when v_tipo = 'barrer_marca' and jsonb_typeof(v_l -> 'alcance') = 'object' then v_l -> 'alcance' else '{}'::jsonb end,
      nullif(btrim(v_l ->> 'nota'), ''),
      case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else '[]'::jsonb end,
      nullif(btrim(v_l ->> 'descripcion'), ''),
      nullif(btrim(v_l ->> 'modelo'), '')
    )
    returning id into v_linea_id;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (n ->> 'periodo')::date, (n ->> 'unidades')::integer, 'manual'
    from jsonb_array_elements(v_entregas) n;
  end if;

  if v_tipo = 'barrer_marca' and v_repartos is not null then
    insert into public.compra_linea_repartos (
      linea_id, entrega_id, marca_id, genero_mundo_linea_id, equivalencia_id, unidades,
      reparto_id, reparto_version, temporada, error_reparto_pp
    )
    select
      v_linea_id,
      en.id,
      (r ->> 'marca_id')::uuid,
      (r ->> 'genero_mundo_linea_id')::uuid,
      nullif(r ->> 'equivalencia_id', '')::uuid,
      (r ->> 'unidades')::integer,
      nullif(r ->> 'reparto_id', '')::uuid,
      nullif(r ->> 'reparto_version', '')::integer,
      nullif(r ->> 'temporada', ''),
      nullif(r ->> 'error_reparto_pp', '')::numeric
    from jsonb_array_elements(v_repartos) r
    join public.compra_linea_entregas en
      on en.linea_id = v_linea_id and en.periodo = (r ->> 'entrega_periodo')::date;
  end if;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    v_linea_id,
    case when v_editar then 'editar_linea' else 'agregar_linea' end,
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    left(v_motivo, 300),
    left(coalesce(
      nullif(btrim(p_resumen), ''),
      case when v_editar
           then format('Linea editada: %s u en %s entrega(s)', v_unidades, jsonb_array_length(v_entregas))
           else format('Linea agregada: %s u en %s entrega(s)', v_unidades, jsonb_array_length(v_entregas)) end
    ), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado,
    'linea_id', v_linea_id
  );
end;
$$;

revoke execute on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) to service_role;

comment on function public.guardar_linea(uuid, integer, jsonb, text, jsonb, text) is
  'M8 08g (0049): agrega (sin p_linea.id; evento agregar_linea) o reemplaza (con id; evento editar_linea) una linea con sus entregas y repartos. Al editar empareja las entregas por mes, actualiza en el lugar las que tienen asignaciones de embarque (nunca escribe asignaciones), conserva descripcion, modelo y claves de importacion, y repartos nulos se conservan. Bloquea la compra, compara revision, regla restringido, motivo si no es borrador, recalcula estado, sube revision. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, no_pertenece, linea_inactiva, tipo_no_disponible, linea_invalida, unidades_menores_que_recibidas, saldo_cerrado, max_entregas, entregas_no_cuadran, entrega_antes_de_compra, entrega_asignada, sin_reparto, motivo_requerido. Solo service_role.';

-- ===========================================================================================================================================
-- 4. `quitar_linea(p_compra, p_linea, p_revision, p_motivo, p_actor, p_resumen)`
-- ===========================================================================================================================================
-- `activo = false` (una línea nunca se borra, §0.12 de la 08). Sus entregas y repartos quedan, pero no cuentan (el flujo lee solo líneas
-- activas). Evento `quitar_linea`.
-- Motivos: comunes, no_pertenece, linea_inactiva, linea_con_recepciones, entrega_asignada (alguna entrega de la línea tiene asignaciones
-- ACTIVAS según `agrupador_es_activa`; `detalle = { periodo, asignadas, embarque }`), ultima_linea (la compra no es borrador y es su única
-- línea activa: se cancela la compra, no se vacía), motivo_requerido. En un borrador sí se puede quitar la última línea (confirmar
-- responderá `sin_lineas`).
create or replace function public.quitar_linea(
  p_compra uuid,
  p_linea uuid,
  p_revision integer,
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
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_motivo text := nullif(btrim(p_motivo), '');
  v_c public.compras%rowtype;
  v_l public.compra_lineas%rowtype;
  v_det jsonb;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_c.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_restringido
     and (v_c.estado <> 'borrador' or v_perfil is null or v_c.perfil_id is distinct from v_perfil) then
    return jsonb_build_object('ok', false, 'motivo', 'solo_borrador_propio');
  end if;

  select * into v_l from public.compra_lineas l where l.id = p_linea and l.compra_id = p_compra;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
  end if;
  if not v_l.activo then
    return jsonb_build_object('ok', false, 'motivo', 'linea_inactiva');
  end if;

  if v_l.unidades_recibidas > 0
     or exists (select 1 from public.compra_linea_recepciones r where r.linea_id = p_linea) then
    return jsonb_build_object('ok', false, 'motivo', 'linea_con_recepciones');
  end if;

  if public.agrupador_es_activa(v_c.estado, v_l.activo, v_l.unidades, v_l.unidades_recibidas, v_l.unidades_canceladas) then
    select jsonb_build_object('periodo', x.periodo, 'asignadas', x.asignadas, 'embarque', x.embarque)
    into v_det
    from (
      select e.periodo, sum(a.unidades)::integer as asignadas, min(b.codigo) as embarque
      from public.compra_linea_entregas e
      join public.compra_entrega_asignaciones a on a.entrega_id = e.id
      join public.compra_embarques b on b.id = a.embarque_id
      where e.linea_id = p_linea
      group by e.id, e.periodo
    ) x
    order by x.periodo
    limit 1;
    if v_det is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_asignada', 'detalle', v_det);
    end if;
  end if;

  if v_c.estado <> 'borrador'
     and not exists (
       select 1 from public.compra_lineas l where l.compra_id = p_compra and l.activo and l.id <> p_linea
     ) then
    return jsonb_build_object('ok', false, 'motivo', 'ultima_linea');
  end if;

  if v_c.estado <> 'borrador' and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  update public.compra_lineas set activo = false where id = p_linea;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    p_linea,
    'quitar_linea',
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    left(v_motivo, 300),
    left(coalesce(nullif(btrim(p_resumen), ''), format('Linea quitada: %s u', v_l.unidades)), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado,
    'linea_id', p_linea
  );
end;
$$;

revoke execute on function public.quitar_linea(uuid, uuid, integer, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.quitar_linea(uuid, uuid, integer, text, jsonb, text) to service_role;

comment on function public.quitar_linea(uuid, uuid, integer, text, jsonb, text) is
  'M8 08g (0049): desactiva una linea (activo = false; nunca se borra; sus entregas y repartos quedan sin contar). Bloquea la compra, compara revision, regla restringido, motivo si no es borrador, recalcula estado, sube revision y deja el evento quitar_linea. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, no_pertenece, linea_inactiva, linea_con_recepciones, entrega_asignada (asignaciones activas), ultima_linea (compra no borrador), motivo_requerido. Solo service_role.';

-- ===========================================================================================================================================
-- 5. `confirmar_compra(p_compra, p_revision, p_repartos, p_justificacion, p_excede_tope, p_actor, p_resumen)`
-- ===========================================================================================================================================
-- `borrador` → `confirmada`. Reemplaza los repartos de TODAS las líneas activas `barrer_marca` con `p_repartos`, que la API calcula con el
-- reparto vigente de hoy (R9):
--   p_repartos = [{ linea_id, entrega_periodo, marca_id, genero_mundo_linea_id, equivalencia_id?, unidades, reparto_id?, reparto_version?,
--                   temporada?, error_reparto_pp? }]   (plano: una fila por línea × entrega × marca × GML × equivalencia)
-- Escribe `confirmada_at`, `confirmada_por_*`, `justificacion_exceso` (recortada a 300) y `excede_tope_al_confirmar` (la foto
-- `[{ linea_id, fila, periodo, imi, exceso }]` que calculó la API; `[]` si no hubo o no se evaluó). Recalcula estado. Evento `confirmar`
-- con la justificación en `motivo`.
-- Motivos: no_encontrada, no_editable, compra_cambio, sin_permiso (actor restringido: el comprador no confirma), ya_confirmada (estado
-- distinto de borrador), sin_lineas (ninguna línea activa), no_pertenece (un reparto de una línea que no es un lote activo de esta compra),
-- sin_reparto (`detalle.lineas`: lotes activos con alguna entrega cuyos repartos no suman sus unidades, o con un reparto sin entrega),
-- exceso_sin_justificar (`p_excede_tope` no vacío y justificación vacía; la API ya lo frena con el cálculo del servidor, esto es la última
-- barrera de la decisión 26).
create or replace function public.confirmar_compra(
  p_compra uuid,
  p_revision integer,
  p_repartos jsonb,
  p_justificacion text,
  p_excede_tope jsonb,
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
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_just text := left(nullif(btrim(p_justificacion), ''), 300);
  v_rep jsonb := case when jsonb_typeof(p_repartos) = 'array' then p_repartos else '[]'::jsonb end;
  v_exc jsonb := case when jsonb_typeof(p_excede_tope) = 'array' then p_excede_tope else '[]'::jsonb end;
  v_c public.compras%rowtype;
  v_malas jsonb;
  v_n integer;
  v_total bigint;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
begin
  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_c.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_restringido then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
  if v_c.estado <> 'borrador' then
    return jsonb_build_object('ok', false, 'motivo', 'ya_confirmada');
  end if;

  select count(*), coalesce(sum(l.unidades), 0) into v_n, v_total
  from public.compra_lineas l
  where l.compra_id = p_compra and l.activo;
  if v_n = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sin_lineas');
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_rep) r
    where not exists (
      select 1 from public.compra_lineas l
      where l.id = nullif(r ->> 'linea_id', '')::uuid
        and l.compra_id = p_compra
        and l.activo
        and l.tipo = 'barrer_marca'
    )
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'no_pertenece');
  end if;

  select jsonb_agg(x.id order by x.id) into v_malas
  from (
    select l.id
    from public.compra_lineas l
    where l.compra_id = p_compra
      and l.activo
      and l.tipo = 'barrer_marca'
      and (
        exists (
          select 1 from public.compra_linea_entregas e
          where e.linea_id = l.id
            and e.unidades <> coalesce((
              select sum((r ->> 'unidades')::integer) from jsonb_array_elements(v_rep) r
              where (r ->> 'linea_id')::uuid = l.id and (r ->> 'entrega_periodo')::date = e.periodo), 0)
        )
        or exists (
          select 1 from jsonb_array_elements(v_rep) r
          where (r ->> 'linea_id')::uuid = l.id
            and not exists (
              select 1 from public.compra_linea_entregas e
              where e.linea_id = l.id and e.periodo = (r ->> 'entrega_periodo')::date
            )
        )
      )
  ) x;
  if v_malas is not null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_reparto', 'detalle', jsonb_build_object('lineas', v_malas));
  end if;

  if jsonb_array_length(v_exc) > 0 and v_just is null then
    return jsonb_build_object('ok', false, 'motivo', 'exceso_sin_justificar', 'detalle', jsonb_build_object('excede_tope', v_exc));
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  delete from public.compra_linea_repartos rp
  using public.compra_lineas l
  where rp.linea_id = l.id
    and l.compra_id = p_compra
    and l.activo
    and l.tipo = 'barrer_marca';

  insert into public.compra_linea_repartos (
    linea_id, entrega_id, marca_id, genero_mundo_linea_id, equivalencia_id, unidades,
    reparto_id, reparto_version, temporada, error_reparto_pp
  )
  select
    en.linea_id,
    en.id,
    (r ->> 'marca_id')::uuid,
    (r ->> 'genero_mundo_linea_id')::uuid,
    nullif(r ->> 'equivalencia_id', '')::uuid,
    (r ->> 'unidades')::integer,
    nullif(r ->> 'reparto_id', '')::uuid,
    nullif(r ->> 'reparto_version', '')::integer,
    nullif(r ->> 'temporada', ''),
    nullif(r ->> 'error_reparto_pp', '')::numeric
  from jsonb_array_elements(v_rep) r
  join public.compra_linea_entregas en
    on en.linea_id = (r ->> 'linea_id')::uuid and en.periodo = (r ->> 'entrega_periodo')::date;

  update public.compras
  set estado = 'confirmada',
      confirmada_at = now(),
      confirmada_por_id = v_perfil,
      confirmada_por_nombre = v_nombre,
      justificacion_exceso = v_just,
      excede_tope_al_confirmar = v_exc
  where id = p_compra;

  v_estado := public.compra_recalcular_estado(p_compra);

  update public.compras
  set revision = revision + 1,
      updated_by_id = v_perfil,
      updated_by_nombre = v_nombre
  where id = p_compra
  returning revision into v_revision;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'confirmar',
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    v_just,
    left(coalesce(
      nullif(btrim(p_resumen), ''),
      format('Compra confirmada: %s linea(s), %s u%s', v_n, v_total,
             case when jsonb_array_length(v_exc) > 0 then ', con exceso justificado' else '' end)
    ), 300),
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado
  );
end;
$$;

revoke execute on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) to service_role;

comment on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) is
  'M8 08g (0049): confirma un borrador (borrador -> confirmada) en una transaccion: reemplaza los repartos de todos sus lotes activos con los que calcula la API con el reparto vigente de hoy, escribe confirmada_*, justificacion_exceso y excede_tope_al_confirmar, recalcula estado, sube revision y deja el evento confirmar con la justificacion. Motivos: no_encontrada, no_editable, compra_cambio, sin_permiso (comprador), ya_confirmada, sin_lineas, no_pertenece, sin_reparto (detalle.lineas), exceso_sin_justificar. Solo service_role.';

-- ===========================================================================================================================================
-- 6. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0049_compras_captura', 'M8 08g 0.23.0: crear_compra, editar_compra, guardar_linea, quitar_linea y confirmar_compra (captura manual, edicion y confirmacion de compras). Solo funciones nuevas')
on conflict (nombre) do nothing;
