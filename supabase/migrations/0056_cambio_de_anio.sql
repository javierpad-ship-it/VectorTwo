-- 0056 · Cambio de año de la proyección viva (M7 · 07k, entrega E3, marcador `07K3`; decisión propuesta 343).
--
-- Ficha: docs/modulos/07k-proyeccion-continua.md (§2.1 modelo de estados, §2.7 `pasar_viva`, §2.8 diagrama, §3.2 ruta
-- `/api/proyeccion/cambio-de-anio`, §5.6 cambio de año, §6 QA de E3). Reutiliza las convenciones de la `0055` (07K1).
-- NUMERACIÓN: toma la `0056` porque cierra antes que la T3 condicional de M16, que pasa a «la siguiente libre» (decisión 48).
-- Depende de 0018 (`proyecciones` y sus tablas hijas), 0035 (`migraciones_aplicadas`), 0046 (`copiada_de_id`), 0050 (`flujo_k_prima`) y
-- 0055 (`es_viva`, metadatos de foto, `proyeccion_eventos`, `proyeccion_revision`, `proyeccion_fotos_referencia`,
-- `tomar_foto_proyeccion`, `huella_proyeccion` de la 0041 y los triggers de foto inmutable y guardia).
--
-- QUÉ CREA (solo dos funciones; ninguna tabla, columna, índice ni `check` nuevo o cambiado):
--   1. `registrar_herencia_anio(p jsonb) returns jsonb`: comprueba POR CLAVE que las decisiones del año siguiente de la viva saliente
--      (Y+1) están en el año en curso de la en preparación (la nueva, Y+1), anota la REVISIÓN de la saliente que se copió y devuelve las
--      heredadas, las no heredadas con su motivo y las que quedaron bajo lo vendido. Deja un evento `cambio_de_anio` (accion `heredar`).
--   2. `pasar_viva(p jsonb) returns jsonb`: el pase, atómico. PV005 si la saliente cambió desde la herencia; la saliente pasa a foto
--      `cierre_anio` (archivada, sin `es_viva`, conserva su histórico), la nueva pasa a `es_viva` y toma su referencia (año nuevo, k').
--
-- NADA DE CONSTRAINTS QUE AMPLIAR: el `check` de `foto_motivo` ya admite `cierre_anio` (0055), `proyecciones_foto_campos_check` ya exige
-- `foto_de_id` nulo en `cierre_anio` (la foto ES la proyección que cambió de estado), el tipo de evento `cambio_de_anio` ya existe y
-- `copiada_de_id` (0046) no tiene ningún `check` de año: «copiar_de del año siguiente al año en curso» es una regla de TypeScript
-- (`crearProyeccion`, código `copia_otro_anio`), no de la base. Por eso no hay ningún `alter table`.
--
-- DESVÍOS RESPECTO A LA FICHA (lo que la ficha deja abierto se resolvió con lo más conservador; también en el informe de T1):
--   D1. LA COPIA NO LA HACE SQL. La ficha (§5.6.3) dice que las decisiones de 2027 «se copian … por clave» y que «`copiar_de` se amplía a
--       año siguiente → año en curso». Copiar en SQL solo `decidido`, `origen`, `nota` y la firma dejaría la nueva incoherente: el reparto
--       en meses (Σ meses = vigente, regla 49, con enero ya real y la curva y el φ del año) y la propuesta de Y+2 que sale de la decisión de
--       Y+1 (B2, `recalcularBaseSiguiente`) los calcula el motor de TypeScript (`armarRegistro`, `repartirVigente`). La copia la hace el
--       cálculo de la nueva con `previasDe = saliente` (el `copiar_de` de hoy: las claves `clave#anio` de la Y+1 de la saliente son las de la
--       Y de la nueva, así que basta quitar la regla «mismo año» para este caso). Lo que SQL sí hace, y es lo que la ficha pide de la base:
--       verificar la copia por clave (R21), anotar la revisión de la saliente que se copió y negarse si cambió (PV005).
--   D2. DÓNDE SE ANOTA LA REVISIÓN. En un evento `cambio_de_anio` de la nueva con `resumen.accion = 'heredar'` (inmutable, ya existe el tipo),
--       no en una columna nueva. `pasar_viva` recibe su id (`herencia_evento_id`): así el pase es idempotente y no adivina cuál herencia vale.
--       El servidor lee la revisión de la saliente ANTES de leer sus decisiones para el cálculo y la pasa (`revision_saliente`); la función
--       la compara con la de ahora (antes y después de la comparación): si alguien decidió en el medio, PV005 ya en la herencia.
--   D3. CÓDIGOS. La ficha nombra PV001 a PV005 y solo define PV005. Quedan: PV001 `payload_invalido`, PV002 `anio_no_disponible`, PV003
--       `datos_cambiaron`, PV004 `calculo_en_curso`, PV005 `viva_cambio` (son los `409` de §3.2) y, además, PV006 `poscondicion` (no está en
--       la ficha; patrón de PA006 y RV003 de la 0055). La herencia usa HA001 a HA003 y PV005.
--   D4. EL PASE BLOQUEA LAS ESCRITURAS UN INSTANTE, CON EL ORDEN DE CANDADOS DE LOS DEMÁS ESCRITORES: PRIMERO LA FILA, DESPUÉS LAS HIJAS.
--       `pasar_viva` bloquea las dos proyecciones (por id, `for no key update`) y DESPUÉS toma `share row exclusive` en las cuatro tablas
--       hijas. Es el orden que ya siguen todos los escritores que tocan la fila de `proyecciones`: las funciones de la 0055
--       (`aplicar_lote_proyeccion`, `devolver_cola_larga`, `aplicar_decision_mesa`, `tomar_foto_proyeccion`, `aprobar_direccion_con_foto`,
--       `pasar_a_proyeccion_viva`, `revertir_paso_a_viva`) y `registrar_herencia_anio` bloquean la fila antes de escribir en las hijas. Las
--       escrituras directas de TypeScript son una sentencia por transacción (PostgREST): toman `row exclusive` en una tabla hija y el trigger
--       de guardia solo lee la fila de `proyecciones` (sin bloquearla) y sube la de `proyeccion_revision`; un `insert` hijo toma además
--       `for key share` en la fila por la FK, que no choca con `for no key update` (por eso el pase ya no usa `for update`: no cambia ninguna
--       columna clave). La primera versión tomaba las hijas antes que la fila y se cruzaba con los lotes (fila → hijas): 40P01.
--       La carrera que el candado cierra sigue cerrada (una decisión sobre la saliente que pasó la guardia con la saliente aún viva terminaría
--       escrita en la foto `cierre_anio`): (a) una escritura en curso (con `row exclusive`) hace esperar al pase en las hijas y, al seguir, el
--       pase relee la revisión y responde PV005; (b) un lote con la fila tomada hace esperar al pase en la fila, con el mismo final; (c) una
--       escritura que llega con el pase en curso espera (en las hijas o en la fila) y, al seguir, la guardia o la función relee la proyección y
--       la rechaza (`foto_inmutable`, o el estado). Dos pases a la vez se ordenan en la fila: el segundo espera y sale `repetida`.
--       QUEDA UN CICLO RARO: si falta la referencia (año saliente, k') —la publicación de enero la toma—, la guardia de la primera escritura en
--       la viva toma la foto mensual con `tomar_foto_proyeccion`, que pide la fila cuando la escritura ya tiene `row exclusive`. Si esa
--       escritura cae justo entre los dos candados del pase, el detector de interbloqueos aborta a uno (normalmente el pase, que esperaba
--       antes; 40P01, nada cambia). La ruta reintenta una vez y, si vuelve, responde `409 operacion_cruzada`. Dura lo que dura el pase (una
--       copia, unos 250 ms con 4 524 filas).
--   D5. REFERENCIA DE LA SALIENTE. La ficha da por hecho que la referencia (año saliente, k') la tomó la publicación de enero. Si falta, el
--       pase la crea apuntando a la propia foto `cierre_anio` (lo que Compras leía hasta el pase; sin una segunda copia de 8 a 10 MB).
--   D6. NOMBRES. La saliente pasa a «Cierre 2026–2027» (§4.5) y la nueva a «Proyección 2027–2028»; si el nombre ya existe en su año, se le
--       agregan cuatro caracteres del id (como las fotos automáticas de la 0055).
--   D7. LA NUEVA NO DEBE CAMBIAR ENTRE LA HERENCIA Y EL PASE: la herencia anota también la revisión de la nueva y el pase responde PV003
--       `datos_cambiaron` si se movió (la verificación de R21 dejaría de valer). Se repite la herencia, igual que con PV005.
--   D8. `revertir_paso_a_viva` (0055) se niega (RV001) en cuanto existe un evento `cambio_de_anio`, también el de una herencia sin pase.
--       Es lo conservador: deshacer el paso de diciembre después de empezar el cambio de año no tiene sentido. Retirar la en preparación
--       (TypeScript, `eliminarProyeccionDb`) borra sus eventos por la cascada que la 0055 ya admite y lo vuelve a permitir.
--
-- FLUJO PREVISTO (TypeScript, T2; aquí solo la base): leer la revisión de la saliente → crear la nueva con `copiar_de = saliente` y
-- `hasta_periodo = k'` y calcularla (la herencia ocurre en el cálculo) → `registrar_herencia_anio` → `pasar_viva`. Si el cálculo falla, la
-- nueva se retira y nada cambia para Compras. Si sale PV005 o PV003, se recalcula la nueva con `previasDe = saliente` y se repiten la
-- herencia y el pase.
--
-- Idempotente: solo `create or replace function`, `revoke`/`grant`/`comment` repetibles y el registro con `on conflict do nothing`. Sin
-- `drop`, `delete`, `truncate`, `update` ni bloques `do` a nivel de migración. Los cuerpos van sin comentarios `--` (el SQL Editor de
-- Supabase los parsea mal dentro de `$$`): lo que hay que saber de cada función está encima. `security invoker`, `search_path` vacío, todo
-- calificado con esquema. `execute` solo para `service_role` (la ruta `/api/proyeccion/cambio-de-anio`, con `requirePlanner`).

-- ===========================================================================================================================================
-- 1. `registrar_herencia_anio(p jsonb) returns jsonb` (§5.6.3, R21)
-- ===========================================================================================================================================
-- ENTRADA: { saliente_id, nueva_id, revision_saliente (la de `proyeccion_revision` que el servidor leyó ANTES de leer las decisiones de la
--            saliente para el cálculo de la nueva), perfil_id?, usuario_nombre, rol? ('admin'|'planner'|'gerente_compras'|'sistema',
--            por defecto 'sistema'), nota? (<= 300) }
-- PRECONDICIONES (raise, nada cambia):
--   HA001 `payload_invalido`;
--   HA002 `no_es_cambio_de_anio` (la saliente no es la viva activa en trabajo, o la nueva no es una en trabajo activa, sin `es_viva` ni
--         foto, del año siguiente y con `copiada_de_id` = la saliente) o `anio_no_disponible` (k' = `flujo_k_prima()` no está en el año
--         nuevo: todavía no se publicó enero);
--   HA003 `calculo_en_curso` (la nueva calcula hace menos de 15 min, tiene `calculo_incompleto` o nunca terminó un cálculo);
--   PV005 `viva_cambio` (la revisión de la saliente no es `revision_saliente`, o cambió mientras se comparaba: alguien decidió en el medio).
-- QUÉ SE HEREDA (las decisiones del año nuevo de la saliente, R21): registros activos de filas activas con `decidido` y `origen` en
--   (`propuesta`, `manual`) —base y de tienda, nunca `escalada`— y totales de tienda activos con `decidido`. Cada uno se busca en la nueva
--   por `clave` (registro) o por `tienda_id` (total de tienda), en el año nuevo. Es heredada si existe, está activa, está decidida, no es
--   `escalada` y tiene el MISMO `decidido`. Si no, motivo: `sin_fila`, `fila_inactiva`, `sin_registro`, `registro_inactivo`,
--   `sin_decidir`, `escalada` o `decidido_distinto`. Una heredada con `decidido < vendido` (lo vendido en enero ya la supera) va además en
--   `bajo_vendido`: se avisa, no se rechaza (§5.6.3). `crecimiento_pct` sin decisión no es una decisión y no se mira.
-- EFECTO: un evento `cambio_de_anio` en la nueva con `resumen = { accion: 'heredar', saliente_id, nueva_id, anio_nuevo, periodo_k,
--   revision_saliente, revision_nueva, heredadas, no_heredadas_n, bajo_vendido_n, por_motivo, no_heredadas_muestra (las 40 primeras) }`.
--   No escribe en las tablas hijas (no mueve la revisión de ninguna de las dos).
-- SALIDA: { herencia_evento_id, saliente_id, nueva_id, anio_nuevo, k: 'aaaa-mm', revision_saliente, revision_nueva, heredadas,
--   no_heredadas: [{ objetivo: 'registro'|'total_tienda', clave, tienda_id, motivo, decidido, decidido_nueva }],
--   bajo_vendido: [{ objetivo, clave, tienda_id, decidido, vendido }], por_motivo: { motivo: n } }.
-- El evento lleva `created_at = clock_timestamp()` (no `now()`): dos herencias de una misma transacción quedan ordenadas y el pase
-- reconoce siempre la más reciente.
-- Bloquea las dos proyecciones `for no key update` (se ordena con el pase y con las fotos). Las dos lecturas de la revisión rodean la
-- comparación, que es UNA sentencia (una instantánea): si una escritura de la saliente confirmó entre ellas, la revisión cambió.
create or replace function public.registrar_herencia_anio(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_sal_id uuid;
  v_nueva_id uuid;
  v_perfil uuid;
  v_rev_dada bigint;
  v_usuario text := nullif(btrim(coalesce(p ->> 'usuario_nombre', '')), '');
  v_rol text := coalesce(nullif(p ->> 'rol', ''), 'sistema');
  v_nota text := nullif(btrim(coalesce(p ->> 'nota', '')), '');
  v_sal public.proyecciones%rowtype;
  v_nueva public.proyecciones%rowtype;
  v_k date;
  v_rev_antes bigint;
  v_rev_despues bigint;
  v_rev_nueva bigint;
  v_cmp jsonb;
  v_ev uuid;
begin
  begin
    v_sal_id := nullif(p ->> 'saliente_id', '')::uuid;
    v_nueva_id := nullif(p ->> 'nueva_id', '')::uuid;
    v_perfil := nullif(p ->> 'perfil_id', '')::uuid;
    v_rev_dada := (p ->> 'revision_saliente')::bigint;
  exception when others then
    raise exception 'payload_invalido: saliente_id, nueva_id o perfil_id no son uuid, o revision_saliente no es un entero' using errcode = 'HA001';
  end;
  if v_sal_id is null or v_nueva_id is null or v_sal_id = v_nueva_id or v_rev_dada is null or v_rev_dada < 0 then
    raise exception 'payload_invalido: faltan saliente_id, nueva_id (distintas) o revision_saliente' using errcode = 'HA001';
  end if;
  if v_usuario is null or char_length(v_usuario) > 200 or (v_nota is not null and char_length(v_nota) > 300)
     or v_rol not in ('admin', 'planner', 'gerente_compras', 'sistema') then
    raise exception 'payload_invalido: usuario_nombre (1 a 200), nota (<= 300) o rol' using errcode = 'HA001';
  end if;

  perform 1 from public.proyecciones where id in (v_sal_id, v_nueva_id) order by id for no key update;
  select * into v_sal from public.proyecciones where id = v_sal_id;
  select * into v_nueva from public.proyecciones where id = v_nueva_id;
  if v_sal.id is null or v_nueva.id is null
     or not v_sal.es_viva or v_sal.estado <> 'en_trabajo' or not v_sal.activo
     or v_nueva.es_viva or v_nueva.estado <> 'en_trabajo' or not v_nueva.activo or v_nueva.foto_motivo is not null
     or v_nueva.anio_en_curso <> v_sal.anio_en_curso + 1
     or v_nueva.copiada_de_id is distinct from v_sal.id then
    raise exception 'no_es_cambio_de_anio: la saliente no es la viva o la nueva no es su en preparacion del anio siguiente (copiada de ella)'
      using errcode = 'HA002';
  end if;
  v_k := public.flujo_k_prima(null);
  if v_k is null or extract(year from v_k)::integer <> v_nueva.anio_en_curso then
    raise exception 'anio_no_disponible: el ultimo mes publicado (%) no es del anio %', v_k, v_nueva.anio_en_curso using errcode = 'HA002';
  end if;
  if v_nueva.calculo_incompleto or v_nueva.calculado_at is null
     or (v_nueva.calculando_desde is not null and v_nueva.calculando_desde > now() - interval '15 minutes') then
    raise exception 'calculo_en_curso: la nueva se esta calculando o no termino de calcularse' using errcode = 'HA003';
  end if;

  v_rev_antes := coalesce((select r.revision from public.proyeccion_revision r where r.proyeccion_id = v_sal_id), 0);
  if v_rev_antes <> v_rev_dada then
    raise exception 'viva_cambio: la saliente cambio durante la herencia (revision %, la herencia copio la %)', v_rev_antes, v_rev_dada
      using errcode = 'PV005';
  end if;

  with dec as (
    select 'registro'::text as objetivo, f.clave, f.tienda_id, a.decidido
      from public.proyeccion_filas f
      join public.proyeccion_fila_anios a on a.fila_id = f.id
     where f.proyeccion_id = v_sal_id
       and f.activo
       and a.activo
       and a.anio = v_nueva.anio_en_curso
       and a.decidido is not null
       and a.origen in ('propuesta', 'manual')
    union all
    select 'total_tienda'::text, null::text, t.tienda_id, t.decidido
      from public.proyeccion_tiendas t
     where t.proyeccion_id = v_sal_id
       and t.activo
       and t.anio = v_nueva.anio_en_curso
       and t.decidido is not null
  ),
  cmp as (
    select d.objetivo, d.clave, d.tienda_id, d.decidido, n.decidido as decidido_nueva, n.vendido,
           case
             when d.objetivo = 'registro' and nf.id is null then 'sin_fila'
             when d.objetivo = 'registro' and not nf.activo then 'fila_inactiva'
             when n.existe is null then 'sin_registro'
             when not n.activo then 'registro_inactivo'
             when n.decidido is null then 'sin_decidir'
             when n.origen = 'escalada' then 'escalada'
             when n.decidido <> d.decidido then 'decidido_distinto'
           end as motivo
      from dec d
      left join public.proyeccion_filas nf
        on d.objetivo = 'registro' and nf.proyeccion_id = v_nueva_id and nf.clave = d.clave
      left join lateral (
        select true as existe, a.activo, a.decidido, a.origen, a.vendido
          from public.proyeccion_fila_anios a
         where d.objetivo = 'registro' and a.fila_id = nf.id and a.anio = v_nueva.anio_en_curso
        union all
        select true, t.activo, t.decidido, t.origen, t.vendido
          from public.proyeccion_tiendas t
         where d.objetivo = 'total_tienda' and t.proyeccion_id = v_nueva_id and t.tienda_id = d.tienda_id
           and t.anio = v_nueva.anio_en_curso
      ) n on true
  )
  select jsonb_build_object(
           'heredadas', count(*) filter (where c.motivo is null),
           'no_heredadas', coalesce(jsonb_agg(jsonb_build_object('objetivo', c.objetivo, 'clave', c.clave, 'tienda_id', c.tienda_id,
                                                'motivo', c.motivo, 'decidido', c.decidido, 'decidido_nueva', c.decidido_nueva)
                                     order by c.objetivo, c.clave, c.tienda_id) filter (where c.motivo is not null), '[]'::jsonb),
           'bajo_vendido', coalesce(jsonb_agg(jsonb_build_object('objetivo', c.objetivo, 'clave', c.clave, 'tienda_id', c.tienda_id,
                                                'decidido', c.decidido, 'vendido', c.vendido)
                                     order by c.objetivo, c.clave, c.tienda_id)
                                     filter (where c.motivo is null and c.decidido < c.vendido), '[]'::jsonb),
           'por_motivo', coalesce((select jsonb_object_agg(m.motivo, m.n)
                                     from (select x.motivo, count(*) as n from cmp x where x.motivo is not null group by x.motivo) m),
                                  '{}'::jsonb))
    into v_cmp
    from cmp c;

  v_rev_despues := coalesce((select r.revision from public.proyeccion_revision r where r.proyeccion_id = v_sal_id), 0);
  if v_rev_despues <> v_rev_antes then
    raise exception 'viva_cambio: la saliente cambio mientras se comparaba la herencia (revision % -> %)', v_rev_antes, v_rev_despues
      using errcode = 'PV005';
  end if;
  v_rev_nueva := coalesce((select r.revision from public.proyeccion_revision r where r.proyeccion_id = v_nueva_id), 0);

  insert into public.proyeccion_eventos (proyeccion_id, tipo, resumen, nota, perfil_id, usuario_nombre, rol, created_at, updated_at)
  values (
    v_nueva_id, 'cambio_de_anio',
    jsonb_build_object(
      'accion', 'heredar', 'saliente_id', v_sal_id, 'nueva_id', v_nueva_id, 'anio_nuevo', v_nueva.anio_en_curso,
      'periodo_k', to_char(v_k, 'YYYY-MM-DD'), 'revision_saliente', v_rev_antes, 'revision_nueva', v_rev_nueva,
      'heredadas', v_cmp -> 'heredadas', 'no_heredadas_n', jsonb_array_length(v_cmp -> 'no_heredadas'),
      'bajo_vendido_n', jsonb_array_length(v_cmp -> 'bajo_vendido'), 'por_motivo', v_cmp -> 'por_motivo',
      'no_heredadas_muestra', coalesce((select jsonb_agg(x.e order by x.i)
                                          from jsonb_array_elements(v_cmp -> 'no_heredadas') with ordinality as x(e, i)
                                         where x.i <= 40), '[]'::jsonb)),
    v_nota, v_perfil, v_usuario, v_rol, clock_timestamp(), clock_timestamp()
  )
  returning id into v_ev;

  return jsonb_build_object(
    'herencia_evento_id', v_ev, 'saliente_id', v_sal_id, 'nueva_id', v_nueva_id, 'anio_nuevo', v_nueva.anio_en_curso,
    'k', to_char(v_k, 'YYYY-MM'), 'revision_saliente', v_rev_antes, 'revision_nueva', v_rev_nueva) || v_cmp;
end;
$$;

revoke execute on function public.registrar_herencia_anio(jsonb) from public, anon, authenticated;
grant execute on function public.registrar_herencia_anio(jsonb) to service_role;
comment on function public.registrar_herencia_anio(jsonb) is
  'M7 07k E3 (0056): verifica por clave que las decisiones del anio nuevo de la viva saliente (registros base y de tienda no escalados, y totales de tienda) estan en el anio en curso de la en preparacion (copiada de ella, del anio siguiente), anota la revision de la saliente que se copio (evento cambio_de_anio, accion heredar) y devuelve heredadas, no_heredadas con motivo (sin_fila, fila_inactiva, sin_registro, registro_inactivo, sin_decidir, escalada, decidido_distinto) y bajo_vendido. La copia la hace el calculo de la nueva (copiar_de). HA001 payload_invalido, HA002 no_es_cambio_de_anio o anio_no_disponible, HA003 calculo_en_curso, PV005 viva_cambio. Solo service_role.';

-- ===========================================================================================================================================
-- 2. `pasar_viva(p jsonb) returns jsonb` (§2.7, §5.6.4, R21): EL PASE, en una transacción
-- ===========================================================================================================================================
-- ENTRADA: { saliente_id, nueva_id, herencia_evento_id (el que devolvió `registrar_herencia_anio`), perfil_id?, usuario_nombre,
--            rol? (por defecto 'sistema'), nota? (<= 300) }
-- PASOS:
--   0. Valida el cuerpo (PV001). Bloquea las dos proyecciones (por id, `for no key update`) y DESPUÉS toma `share row exclusive` en las
--      cuatro tablas hijas (D4: el orden de los demás escritores, fila → hijas).
--   1. REINTENTO: si ya existe el evento `cambio_de_anio` (accion `pasar`) de esa herencia, devuelve la misma respuesta con
--      `repetida: true` y no hace nada más (un reintento de red, o dos pases a la vez: el segundo espera al primero y sale repetido).
--   2. PRECONDICIONES (raise, nada cambia):
--      PV002 `anio_no_disponible`: la saliente no es la viva activa en trabajo; la nueva no es una en trabajo activa sin `es_viva` ni foto, del
--            año siguiente y copiada de la saliente; k' (`flujo_k_prima()`) no está en el año nuevo; o ya hay una referencia activa para
--            (año nuevo, k');
--      PV003 `datos_cambiaron`: la herencia no existe, no es de este par o hay otra más reciente; la nueva no está calculada hasta k'
--            (`hasta_periodo` ≠ k': se publicó otro mes); o la revisión de la nueva no es la que anotó la herencia (D7);
--      PV004 `calculo_en_curso`: alguna de las dos se está calculando (menos de 15 min) o tiene `calculo_incompleto`;
--      PV005 `viva_cambio`: la revisión de la saliente no es la que anotó la herencia (alguien decidió entre la herencia y el pase).
--   3. EFECTO: la saliente → `archivada`, sin `es_viva`, `foto_motivo = 'cierre_anio'`, `foto_huella` = su huella, `foto_tomada_at = now()`,
--      `foto_por_*` = quien confirma, nombre «Cierre Y–Y+1» (D6). Conserva su id, sus filas, su histórico y sus lotes (no es una copia).
--      Referencia (año saliente, k'): si falta, → la foto `cierre_anio` (D5). La nueva → `es_viva` y nombre «Proyección Y+1–Y+2». Luego
--      `tomar_foto_proyeccion` (mensual, año nuevo, k') toma la referencia de la nueva: su estado de partida (copia; evento `foto`).
--      Evento `cambio_de_anio` en la nueva (accion `pasar`, `foto_id` = la foto `cierre_anio`) con la respuesta guardada (para el reintento).
--   4. POSCONDICIONES (PV006, raise y vuelta atrás de todo): una sola viva, que es la nueva; la saliente es foto `cierre_anio` con los mismos
--      conteos (filas, registros, tiendas, crecimientos) y la misma huella que antes del pase; hay referencia activa de (año nuevo, k') con
--      una foto de la nueva y de (año saliente, k').
-- SALIDA: { viva_id, foto_cierre_id, foto_referencia_id, referencia_saliente_foto_id, referencia_saliente_creada, anio_nuevo,
--   periodo_referencia: 'aaaa-mm-01', nombre_viva, nombre_foto, herencia_evento_id, revision_saliente, heredadas, evento_id, repetida }.
-- No toca tablas de venta ni cargas. Un fallo en cualquier paso (también dentro de `tomar_foto_proyeccion`) revierte todo: Compras sigue
-- leyendo la saliente.
create or replace function public.pasar_viva(p jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_sal_id uuid;
  v_nueva_id uuid;
  v_her_id uuid;
  v_perfil uuid;
  v_usuario text := nullif(btrim(coalesce(p ->> 'usuario_nombre', '')), '');
  v_rol text := coalesce(nullif(p ->> 'rol', ''), 'sistema');
  v_nota text := nullif(btrim(coalesce(p ->> 'nota', '')), '');
  v_sal public.proyecciones%rowtype;
  v_nueva public.proyecciones%rowtype;
  v_her public.proyeccion_eventos%rowtype;
  v_prev public.proyeccion_eventos%rowtype;
  v_k date;
  v_rev_sal bigint;
  v_rev_nueva bigint;
  v_huella_sal text;
  v_antes jsonb;
  v_despues jsonb;
  v_nombre_foto text;
  v_nombre_viva text;
  v_ref_sal uuid;
  v_ref_sal_creada boolean := false;
  v_foto jsonb;
  v_res jsonb;
  v_ev uuid;
begin
  begin
    v_sal_id := nullif(p ->> 'saliente_id', '')::uuid;
    v_nueva_id := nullif(p ->> 'nueva_id', '')::uuid;
    v_her_id := nullif(p ->> 'herencia_evento_id', '')::uuid;
    v_perfil := nullif(p ->> 'perfil_id', '')::uuid;
  exception when others then
    raise exception 'payload_invalido: saliente_id, nueva_id, herencia_evento_id o perfil_id no son uuid' using errcode = 'PV001';
  end;
  if v_sal_id is null or v_nueva_id is null or v_her_id is null or v_sal_id = v_nueva_id then
    raise exception 'payload_invalido: faltan saliente_id, nueva_id (distintas) o herencia_evento_id' using errcode = 'PV001';
  end if;
  if v_usuario is null or char_length(v_usuario) > 200 or (v_nota is not null and char_length(v_nota) > 300)
     or v_rol not in ('admin', 'planner', 'gerente_compras', 'sistema') then
    raise exception 'payload_invalido: usuario_nombre (1 a 200), nota (<= 300) o rol' using errcode = 'PV001';
  end if;

  perform 1 from public.proyecciones where id in (v_sal_id, v_nueva_id) order by id for no key update;
  lock table public.proyeccion_filas, public.proyeccion_fila_anios, public.proyeccion_tiendas, public.proyeccion_crecimientos
    in share row exclusive mode;

  select e.* into v_prev
    from public.proyeccion_eventos e
   where e.proyeccion_id = v_nueva_id
     and e.tipo = 'cambio_de_anio'
     and e.resumen ->> 'accion' = 'pasar'
     and e.resumen ->> 'herencia_evento_id' = v_her_id::text
   order by e.created_at, e.id
   limit 1;
  if found then
    return (v_prev.resumen -> 'respuesta') || jsonb_build_object('evento_id', v_prev.id, 'repetida', true);
  end if;

  select * into v_sal from public.proyecciones where id = v_sal_id;
  select * into v_nueva from public.proyecciones where id = v_nueva_id;
  if v_sal.id is null or v_nueva.id is null
     or not v_sal.es_viva or v_sal.estado <> 'en_trabajo' or not v_sal.activo
     or v_nueva.es_viva or v_nueva.estado <> 'en_trabajo' or not v_nueva.activo or v_nueva.foto_motivo is not null
     or v_nueva.anio_en_curso <> v_sal.anio_en_curso + 1
     or v_nueva.copiada_de_id is distinct from v_sal.id then
    raise exception 'anio_no_disponible: la saliente no es la viva o la nueva no es su en preparacion del anio siguiente (copiada de ella)'
      using errcode = 'PV002';
  end if;
  v_k := public.flujo_k_prima(null);
  if v_k is null or extract(year from v_k)::integer <> v_nueva.anio_en_curso then
    raise exception 'anio_no_disponible: el ultimo mes publicado (%) no es del anio %', v_k, v_nueva.anio_en_curso using errcode = 'PV002';
  end if;
  if exists (
    select 1 from public.proyeccion_fotos_referencia r
     where r.anio_en_curso = v_nueva.anio_en_curso and r.periodo = v_k and r.activo
  ) then
    raise exception 'anio_no_disponible: ya hay una referencia para (%, %)', v_nueva.anio_en_curso, v_k using errcode = 'PV002';
  end if;

  select * into v_her from public.proyeccion_eventos where id = v_her_id;
  if not found or v_her.proyeccion_id <> v_nueva_id or v_her.tipo <> 'cambio_de_anio'
     or v_her.resumen ->> 'accion' is distinct from 'heredar'
     or v_her.resumen ->> 'saliente_id' is distinct from v_sal_id::text then
    raise exception 'datos_cambiaron: la herencia no existe o no es de este cambio de anio' using errcode = 'PV003';
  end if;
  if exists (
    select 1 from public.proyeccion_eventos e
     where e.proyeccion_id = v_nueva_id
       and e.tipo = 'cambio_de_anio'
       and e.resumen ->> 'accion' = 'heredar'
       and e.id <> v_her_id
       and e.created_at > v_her.created_at
  ) then
    raise exception 'datos_cambiaron: hay una herencia mas reciente' using errcode = 'PV003';
  end if;
  if v_nueva.hasta_periodo <> v_k then
    raise exception 'datos_cambiaron: la nueva esta calculada hasta % y el ultimo mes publicado es %', v_nueva.hasta_periodo, v_k
      using errcode = 'PV003';
  end if;

  if v_sal.calculo_incompleto or v_nueva.calculo_incompleto or v_nueva.calculado_at is null
     or (v_sal.calculando_desde is not null and v_sal.calculando_desde > now() - interval '15 minutes')
     or (v_nueva.calculando_desde is not null and v_nueva.calculando_desde > now() - interval '15 minutes') then
    raise exception 'calculo_en_curso' using errcode = 'PV004';
  end if;

  v_rev_nueva := coalesce((select r.revision from public.proyeccion_revision r where r.proyeccion_id = v_nueva_id), 0);
  if v_rev_nueva::text is distinct from (v_her.resumen ->> 'revision_nueva') then
    raise exception 'datos_cambiaron: la nueva cambio despues de la herencia (revision %, la herencia anoto %)',
      v_rev_nueva, v_her.resumen ->> 'revision_nueva' using errcode = 'PV003';
  end if;
  v_rev_sal := coalesce((select r.revision from public.proyeccion_revision r where r.proyeccion_id = v_sal_id), 0);
  if v_rev_sal::text is distinct from (v_her.resumen ->> 'revision_saliente') then
    raise exception 'viva_cambio: la saliente cambio despues de la herencia (revision %, la herencia copio la %)',
      v_rev_sal, v_her.resumen ->> 'revision_saliente' using errcode = 'PV005';
  end if;

  v_huella_sal := public.huella_proyeccion(v_sal_id);
  v_antes := jsonb_build_object(
    'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = v_sal_id),
    'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                   where f.proyeccion_id = v_sal_id),
    'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = v_sal_id),
    'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = v_sal_id));

  v_nombre_foto := 'Cierre ' || v_sal.anio_en_curso::text || '–' || (v_sal.anio_en_curso + 1)::text;
  if exists (select 1 from public.proyecciones x
              where x.anio_en_curso = v_sal.anio_en_curso and upper(x.nombre) = upper(v_nombre_foto) and x.id <> v_sal_id) then
    v_nombre_foto := v_nombre_foto || ' · ' || left(v_sal_id::text, 4);
  end if;
  v_nombre_viva := 'Proyección ' || v_nueva.anio_en_curso::text || '–' || (v_nueva.anio_en_curso + 1)::text;
  if exists (select 1 from public.proyecciones x
              where x.anio_en_curso = v_nueva.anio_en_curso and upper(x.nombre) = upper(v_nombre_viva) and x.id <> v_nueva_id) then
    v_nombre_viva := v_nombre_viva || ' · ' || left(v_nueva_id::text, 4);
  end if;

  update public.proyecciones
     set estado = 'archivada',
         es_viva = false,
         foto_motivo = 'cierre_anio',
         foto_de_id = null,
         foto_huella = v_huella_sal,
         foto_tomada_at = now(),
         foto_por_id = v_perfil,
         foto_por_nombre = v_usuario,
         nombre = v_nombre_foto,
         calculando_desde = null
   where id = v_sal_id;

  select r.foto_id into v_ref_sal
    from public.proyeccion_fotos_referencia r
   where r.anio_en_curso = v_sal.anio_en_curso and r.periodo = v_k and r.activo;
  if not found then
    insert into public.proyeccion_fotos_referencia (anio_en_curso, periodo, foto_id)
    values (v_sal.anio_en_curso, v_k, v_sal_id);
    v_ref_sal := v_sal_id;
    v_ref_sal_creada := true;
  end if;

  update public.proyecciones
     set es_viva = true,
         nombre = v_nombre_viva
   where id = v_nueva_id;

  v_foto := public.tomar_foto_proyeccion(jsonb_build_object(
    'proyeccion_id', v_nueva_id, 'motivo', 'mensual', 'anio', v_nueva.anio_en_curso, 'periodo', to_char(v_k, 'YYYY-MM-DD'),
    'perfil_id', v_perfil, 'usuario_nombre', v_usuario, 'rol', v_rol,
    'nota', 'Estado de partida de la Proyección ' || v_nueva.anio_en_curso::text || '–' || (v_nueva.anio_en_curso + 1)::text
            || ' (cambio de año)'));

  v_res := jsonb_build_object(
    'viva_id', v_nueva_id, 'foto_cierre_id', v_sal_id, 'foto_referencia_id', v_foto ->> 'foto_id',
    'referencia_saliente_foto_id', v_ref_sal, 'referencia_saliente_creada', v_ref_sal_creada,
    'anio_nuevo', v_nueva.anio_en_curso, 'periodo_referencia', to_char(v_k, 'YYYY-MM-DD'),
    'nombre_viva', v_nombre_viva, 'nombre_foto', v_nombre_foto, 'herencia_evento_id', v_her_id,
    'revision_saliente', v_rev_sal, 'heredadas', v_her.resumen -> 'heredadas');

  insert into public.proyeccion_eventos (proyeccion_id, tipo, foto_id, resumen, nota, perfil_id, usuario_nombre, rol)
  values (
    v_nueva_id, 'cambio_de_anio', v_sal_id,
    jsonb_build_object(
      'accion', 'pasar', 'herencia_evento_id', v_her_id, 'saliente_id', v_sal_id, 'nueva_id', v_nueva_id,
      'nombre_saliente_antes', v_sal.nombre, 'nombre_nueva_antes', v_nueva.nombre, 'huella_saliente', v_huella_sal,
      'conteos_saliente', v_antes, 'respuesta', v_res),
    v_nota, v_perfil, v_usuario, v_rol
  )
  returning id into v_ev;

  v_despues := jsonb_build_object(
    'filas', (select count(*) from public.proyeccion_filas f where f.proyeccion_id = v_sal_id),
    'registros', (select count(*) from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id
                   where f.proyeccion_id = v_sal_id),
    'tiendas', (select count(*) from public.proyeccion_tiendas t where t.proyeccion_id = v_sal_id),
    'crecimientos', (select count(*) from public.proyeccion_crecimientos c where c.proyeccion_id = v_sal_id));

  if (select count(*) from public.proyecciones x where x.es_viva) <> 1
     or not exists (select 1 from public.proyecciones x where x.id = v_nueva_id and x.es_viva and x.estado = 'en_trabajo')
     or not exists (select 1 from public.proyecciones x
                     where x.id = v_sal_id and x.estado = 'archivada' and not x.es_viva and x.foto_motivo = 'cierre_anio')
     or v_despues is distinct from v_antes
     or public.huella_proyeccion(v_sal_id) is distinct from v_huella_sal
     or not exists (select 1 from public.proyeccion_fotos_referencia r join public.proyecciones f on f.id = r.foto_id
                     where r.anio_en_curso = v_nueva.anio_en_curso and r.periodo = v_k and r.activo and f.foto_de_id = v_nueva_id)
     or not exists (select 1 from public.proyeccion_fotos_referencia r
                     where r.anio_en_curso = v_sal.anio_en_curso and r.periodo = v_k and r.activo) then
    raise exception 'poscondicion: el pase no dejo una viva (la nueva), la saliente como foto cierre_anio intacta (antes %, despues %) y las dos referencias',
      v_antes, v_despues using errcode = 'PV006';
  end if;

  return v_res || jsonb_build_object('evento_id', v_ev, 'repetida', false);
end;
$$;

revoke execute on function public.pasar_viva(jsonb) from public, anon, authenticated;
grant execute on function public.pasar_viva(jsonb) to service_role;
comment on function public.pasar_viva(jsonb) is
  'M7 07k E3 (0056): el cambio de anio, atomico. Bloquea las dos proyecciones (for no key update) y despues las cuatro tablas hijas (share row exclusive), el orden de los demas escritores (fila y luego hijas); reintento idempotente por herencia_evento_id (repetida). PV001 payload_invalido, PV002 anio_no_disponible, PV003 datos_cambiaron (herencia ajena o vieja, nueva no calculada hasta k prima o cambiada tras la herencia), PV004 calculo_en_curso, PV005 viva_cambio (la saliente cambio desde la herencia), PV006 poscondicion. La saliente pasa a archivada + cierre_anio sin es_viva (con su historico; referencia de su anio y k prima si faltaba), la nueva a es_viva y toma su referencia (anio nuevo, k prima) con tomar_foto_proyeccion; evento cambio_de_anio (accion pasar). Solo service_role.';

-- ===========================================================================================================================================
-- 3. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0056_cambio_de_anio', 'M7 07k E3 (07K3): cambio de anio de la proyeccion viva; registrar_herencia_anio (verifica por clave la herencia del anio siguiente de la saliente al anio en curso de la nueva y anota la revision de la saliente) y pasar_viva (PV001 a PV006: la saliente a foto cierre_anio, la nueva a viva con su referencia de k prima, en una transaccion)')
on conflict (nombre) do nothing;
