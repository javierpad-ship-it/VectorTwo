-- 0051 · Ajustes de `deshacer_cierre_llegada` tras la revisión independiente de 08e (M8 · 08e; sobre 0.24.0 · M8 e).
--
-- Ficha: docs/modulos/08e-cierre-de-llegadas.md (§3.5 funciones, §5.4 deshacer, R-12, R-13, I7). Depende de 0032 (embarques, paquetes,
-- asignaciones, `agrupador_es_activa`, `agrupador_foto_embarque`, `compra_agrupador_eventos`), 0038 (`hito_confirmado`, paquete
-- `cancelado` en `agrupador_cambiar_estado`), 0035 (`migraciones_aplicadas`) y 0050 (`compra_cierres_llegada`, la versión anterior de
-- esta función, `compra_recalcular_estado` con recepciones de cierre). La 0050 ya está aplicada y no se edita: esta migración solo hace
-- `create or replace` de `deshacer_cierre_llegada` con la MISMA firma `(uuid, text, jsonb)` y el mismo contrato de salida.
--
-- Qué corrige:
--
--   I1 · Embarque «Recibido» con pendiente tras deshacer. En la 0050, al deshacer, el embarque volvía a `estado_embarque_antes` solo si
--   el cierre deshecho fue el que lo pasó a recibido y NO quedaban recepciones de otros cierres vigentes del embarque. Escenario: se cierra
--   el paquete T1 (el embarque sigue en tránsito) y luego el resto con el cierre B, que lo pasa a recibido. Deshacer B no devolvía el
--   estado (T1 sigue vigente) y deshacer T1 con B vigente tampoco (T1 no lo pasó a recibido): en los dos casos quedaba un embarque
--   `recibido` con unidades pendientes, que ya no se puede reprogramar (`cambiar_fecha` responde `embarque_no_editable`, 0038) ni
--   recibir asignaciones. Regla nueva, en este orden, tras borrar las recepciones del cierre y solo si el embarque sigue `recibido`:
--     (1) regla de la 0050, intacta: si el cierre deshecho lo pasó a recibido (`estado_embarque_despues = 'recibido'` y
--         `estado_embarque_antes <> 'recibido'`) y no le quedan recepciones de otros cierres vigentes -> `estado_embarque_antes`, con el
--         ajuste I7 (si era `planificado` y hoy tiene `hito_confirmado`, `en_transito`). Cubre también el «marcar recibido» sin unidades;
--     (2) si no, si alguna asignación ACTIVA del embarque queda con pendiente -> sale de recibido: `en_transito` si tiene
--         `hito_confirmado` o si el estado de antes de pasar a recibido era `en_transito`; si no, `planificado`;
--     (3) si no, sigue `recibido`.
--   «Asignación activa con pendiente» (para no complicar, como pidió la revisión): compra `confirmada` y
--   `agrupador_es_activa(...)` (línea activa, no recibida ni cancelada por completo; la línea ya está recalculada, porque se evalúa después
--   de `compra_recalcular_estado`) y `asignación.unidades` > Σ recepciones con `asignacion_id` = esa asignación. Las heredadas sin
--   `asignacion_id` (FIFO al leer) no cuentan: esto solo decide si el embarque puede seguir `recibido`, no reparte nada.
--   «Estado de antes de pasar a recibido» (desvío menor sobre la revisión, que pedía solo `hito_confirmado`): `en_transito` también puede
--   ponerse a mano sin hito (`agrupador_cambiar_estado` acción `en_transito`, 0038); para no perderlo se usa el `estado_embarque_antes`
--   del cierre que pasó el embarque a recibido: el deshecho, si fue él, o si no el último cierre VIGENTE del embarque que lo hizo. Es
--   fiable porque un embarque `recibido` no cambia de estado por otra vía mientras lo está (0038). Si no hay tal cierre (p. ej. lo
--   recibió `recibir_embarque`), queda la regla de la revisión: `hito_confirmado` -> `en_transito`, si no `planificado`. Nunca devuelve
--   un estado distinto de `planificado` o `en_transito` en la rama (2).
--   El evento del embarque sigue diciendo «; vuelve a X» cuando el estado cambia (ya lo hacía: compara `v_hacia` con el estado leído).
--
--   M2 · Deshacer sobre un agrupador cancelado. Si el embarque del cierre está `cancelado` o el paquete del cierre está `cancelado`
--   (estado de `compra_paquetes` que escribe `agrupador_cambiar_estado`, 0038), responde `no_editable` SIN escribir. Va después de
--   `ya_revertido` y `motivo_requerido` y antes de `cierre_modificado` (un agrupador cancelado manda sobre lo demás). El candado del
--   embarque (`for no key update`, ya tomado) serializa con la cancelación del paquete, que sube la revisión de su embarque.
--
-- Lo demás de la función no cambia: candados (embarque `for no key update` -> compras `for update` por id -> fila del cierre `for
-- update`), motivos (`no_encontrado`, `ya_revertido`, `motivo_requerido`, `cierre_modificado`, `saldo_cerrado`, `no_editable`), borrado
-- de las recepciones del cierre por compra con `compra_recalcular_estado`, revisiones + 1, eventos `deshacer_cierre`, marca de reversión,
-- no suelta el ingreso fijado del paquete (decisión 255) y la salida { ok, cierre_id, compras, embarque }.
--
-- Idempotente: `create or replace function` (misma firma), `revoke`/`grant`/`comment` repetibles y registro final con `on conflict do
-- nothing`. Sin `do $$ ... $$`, sin `drop`, `delete`, `update` ni `truncate` a nivel de migración. Sin tablas nuevas (no hay RLS que
-- activar). Cuerpo sin comentarios `--` (se aplica con `execute_sql` y el SQL Editor los parsea mal dentro de `$$`); `security invoker`,
-- `search_path` vacío, todo calificado, `execute` solo para `service_role`.

-- ===========================================================================================================================================
-- 1. `deshacer_cierre_llegada(p_cierre, p_motivo, p_actor)` (reemplaza la de la 0050, misma firma)
-- ===========================================================================================================================================
-- Variables nuevas: `v_pend` (queda alguna asignación activa del embarque con pendiente) y `v_antes_rec` (estado de antes de pasar a
-- recibido, ver arriba). La regla (1) conserva el texto exacto de la 0050.
create or replace function public.deshacer_cierre_llegada(p_cierre uuid, p_motivo text, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_motivo text := nullif(btrim(p_motivo), '');
  v_k public.compra_cierres_llegada%rowtype;
  v_e public.compra_embarques%rowtype;
  v_compra_ids uuid[];
  v_id uuid;
  v_antes jsonb;
  v_antes_e jsonb;
  v_estado text;
  v_rev integer;
  v_u integer;
  v_rot text;
  v_hacia text;
  v_pend boolean;
  v_antes_rec text;
  v_res_c jsonb := '[]'::jsonb;
  v_res_e jsonb;
begin
  select * into v_k from public.compra_cierres_llegada where id = p_cierre;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;

  if v_k.embarque_id is not null then
    perform 1 from public.compra_embarques e where e.id = v_k.embarque_id for no key update;
  end if;

  select coalesce(array_agg(distinct x.id order by x.id), '{}'::uuid[])
    into v_compra_ids
    from (
      select l.compra_id as id
      from public.compra_linea_recepciones r
      join public.compra_lineas l on l.id = r.linea_id
      where r.cierre_id = p_cierre
      union
      select (c ->> 'compra_id')::uuid
      from jsonb_array_elements(v_k.compras) c
    ) x;
  if cardinality(v_compra_ids) > 0 then
    perform 1 from public.compras c where c.id = any (v_compra_ids) order by c.id for update;
  end if;

  select * into v_k from public.compra_cierres_llegada where id = p_cierre for update;
  if v_k.revertido_at is not null then
    return jsonb_build_object('ok', false, 'motivo', 'ya_revertido');
  end if;
  if v_motivo is null or char_length(v_motivo) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;
  if exists (select 1 from public.compra_embarques e where e.id = v_k.embarque_id and e.estado = 'cancelado')
     or exists (select 1 from public.compra_paquetes p where p.id = v_k.paquete_id and p.estado = 'cancelado') then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.cierre_id = p_cierre), 0) <> v_k.unidades
     or exists (
       select 1
       from jsonb_to_recordset(v_k.compras) as c(compra_id uuid, unidades integer)
       where coalesce((select sum(r.unidades)
                         from public.compra_linea_recepciones r
                         join public.compra_lineas l on l.id = r.linea_id
                        where r.cierre_id = p_cierre and l.compra_id = c.compra_id), 0) <> c.unidades
     )
     or exists (
       select 1
       from public.compra_linea_recepciones r
       join public.compra_lineas l on l.id = r.linea_id
       where r.cierre_id = p_cierre
         and l.compra_id not in (select c.compra_id from jsonb_to_recordset(v_k.compras) as c(compra_id uuid))
     ) then
    return jsonb_build_object('ok', false, 'motivo', 'cierre_modificado');
  end if;
  if exists (select 1 from public.compras c where c.id = any (v_compra_ids) and c.cancelada_at is not null and c.estado <> 'cancelada') then
    return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
  end if;
  if exists (select 1 from public.compras c where c.id = any (v_compra_ids) and c.estado = 'cancelada') then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;

  if v_k.tipo = 'compra' then
    select 'Compra ' || c.numero || coalesce(' · OC ' || c.numero_oc, '') into v_rot from public.compras c where c.id = v_k.compra_id;
  elsif v_k.tipo = 'paquete' then
    select 'Paquete ' || p.codigo || ' de ' || e.codigo into v_rot
      from public.compra_paquetes p join public.compra_embarques e on e.id = v_k.embarque_id
     where p.id = v_k.paquete_id;
  else
    select 'Embarque ' || e.codigo into v_rot from public.compra_embarques e where e.id = v_k.embarque_id;
  end if;

  if v_k.embarque_id is not null then
    v_antes_e := public.agrupador_foto_embarque(v_k.embarque_id);
  end if;

  foreach v_id in array v_compra_ids loop
    select coalesce(sum(r.unidades), 0)::integer into v_u
      from public.compra_linea_recepciones r
      join public.compra_lineas l on l.id = r.linea_id
     where r.cierre_id = p_cierre and l.compra_id = v_id;
    v_antes := public.compra_foto(v_id);
    delete from public.compra_linea_recepciones r
     using public.compra_lineas l
     where l.id = r.linea_id and r.cierre_id = p_cierre and l.compra_id = v_id;
    v_estado := public.compra_recalcular_estado(v_id);
    update public.compras
       set revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_id
     returning revision into v_rev;
    insert into public.compra_eventos (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
    values (
      v_id, null, 'deshacer_cierre', v_antes, public.compra_foto(v_id), left(v_motivo, 300),
      left(format('Cierre deshecho: %s u de %s (stock de %s)', v_u, v_rot, public.compra_mes_corto(v_k.k_prima)), 300),
      v_perfil, v_nombre_actor
    );
    v_res_c := v_res_c || jsonb_build_array(jsonb_build_object('id', v_id, 'revision', v_rev, 'estado', v_estado));
  end loop;

  update public.compra_cierres_llegada
     set revertido_at = now(),
         revertido_por_id = v_perfil,
         revertido_por_nombre = coalesce(v_nombre_actor, 'Sin nombre'),
         motivo_reversion = v_motivo
   where id = p_cierre;

  if v_k.embarque_id is not null then
    select * into v_e from public.compra_embarques where id = v_k.embarque_id;
    v_hacia := v_e.estado;
    if v_e.estado = 'recibido' then
      if v_k.estado_embarque_despues = 'recibido'
         and coalesce(v_k.estado_embarque_antes, '') <> 'recibido'
         and not exists (
           select 1
           from public.compra_linea_recepciones r
           join public.compra_cierres_llegada k2 on k2.id = r.cierre_id
           where k2.embarque_id = v_e.id and k2.revertido_at is null and k2.id <> p_cierre
         ) then
        v_hacia := case when v_k.estado_embarque_antes = 'planificado' and v_e.hito_confirmado is not null then 'en_transito'
                        else coalesce(v_k.estado_embarque_antes, v_e.estado) end;
      else
        select exists (
          select 1
          from public.compra_entrega_asignaciones a
          join public.compra_linea_entregas en on en.id = a.entrega_id
          join public.compra_lineas l on l.id = en.linea_id
          join public.compras c on c.id = l.compra_id
          where a.embarque_id = v_e.id
            and c.estado = 'confirmada'
            and public.agrupador_es_activa(c.estado, l.activo, l.unidades, l.unidades_recibidas, l.unidades_canceladas)
            and a.unidades > coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.asignacion_id = a.id), 0)
        ) into v_pend;
        if v_pend then
          if v_k.estado_embarque_despues = 'recibido' and coalesce(v_k.estado_embarque_antes, '') <> 'recibido' then
            v_antes_rec := v_k.estado_embarque_antes;
          else
            select k2.estado_embarque_antes into v_antes_rec
              from public.compra_cierres_llegada k2
             where k2.embarque_id = v_e.id
               and k2.revertido_at is null
               and k2.id <> p_cierre
               and k2.estado_embarque_despues = 'recibido'
               and coalesce(k2.estado_embarque_antes, '') <> 'recibido'
             order by k2.created_at desc, k2.id desc
             limit 1;
          end if;
          v_hacia := case when v_e.hito_confirmado is not null or v_antes_rec = 'en_transito' then 'en_transito'
                          else 'planificado' end;
        end if;
      end if;
    end if;
    update public.compra_embarques
       set estado = v_hacia, revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_e.id
     returning revision into v_rev;
    insert into public.compra_agrupador_eventos (embarque_id, viaje_id, paquete_id, accion, antes, despues, motivo, resumen, compras, perfil_id, usuario_nombre)
    values (
      v_e.id, v_e.viaje_id, v_k.paquete_id, 'deshacer_cierre', v_antes_e, public.agrupador_foto_embarque(v_e.id), left(v_motivo, 300),
      left(format('Cierre deshecho: %s u de %s%s', v_k.unidades, v_rot,
                  case when v_hacia <> v_e.estado then '; vuelve a ' || v_hacia else '' end), 300),
      (select coalesce(jsonb_agg(jsonb_build_object('compra_id', x ->> 'id', 'revision_nueva', (x ->> 'revision')::integer)), '[]'::jsonb)
         from jsonb_array_elements(v_res_c) x),
      v_perfil, v_nombre_actor
    );
    v_res_e := jsonb_build_object('id', v_e.id, 'revision', v_rev, 'estado', v_hacia);
  end if;

  return jsonb_build_object('ok', true, 'cierre_id', p_cierre, 'compras', v_res_c, 'embarque', v_res_e);
end;
$$;

revoke execute on function public.deshacer_cierre_llegada(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.deshacer_cierre_llegada(uuid, text, jsonb) to service_role;

comment on function public.deshacer_cierre_llegada(uuid, text, jsonb) is
  'M8 08e (0050, ajustada en 0051): deshace un cierre entero con motivo. Bloquea el embarque (for no key update), sus compras (for update) y la fila del cierre. Motivos: no_encontrado, ya_revertido, motivo_requerido, no_editable (embarque o paquete del cierre cancelado, o compra cancelada), cierre_modificado, saldo_cerrado. Borra las recepciones del cierre, recalcula cada compra, sube revisiones y marca revertido_*. Embarque recibido: si el cierre lo paso a recibido y no le quedan otros cierres vigentes con recepciones, vuelve a estado_embarque_antes (en_transito si era planificado y tiene hito_confirmado); si no, y alguna asignacion activa de compra confirmada queda con pendiente (unidades > recepciones con esa asignacion_id), sale de recibido: en_transito si tiene hito_confirmado o si estaba en_transito antes de pasar a recibido, si no planificado. Eventos deshacer_cierre en compra_eventos y compra_agrupador_eventos («; vuelve a X» si cambia el estado). No suelta el ingreso fijado de un paquete. Devuelve { ok, cierre_id, compras, embarque }. Solo service_role.';

-- ===========================================================================================================================================
-- 2. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0051_cierre_llegadas_ajustes', 'M8 08e 0.24.x: deshacer_cierre_llegada con la misma firma: un embarque recibido con pendiente tras deshacer (cierres de paquete y del resto) sale de recibido (I1); no_editable si el embarque o el paquete del cierre esta cancelado (M2)')
on conflict (nombre) do nothing;
