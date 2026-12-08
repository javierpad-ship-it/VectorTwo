-- 0054 · Etapas de una compra: negociación, propuesta, aprobación JPA, aprobación SA, OC emitida y desestimada (M8 · 08h, tanda T1).
--
-- Ficha: docs/modulos/08h-etapas-de-compra.md (§2 modelo, §2.5 trigger, §2.6 migración de datos, §2.7 funciones, §3.1 permisos, §5
-- reglas R-1 a R-14, R-16, R-19, R-26 a R-29; §12 agregado de SA por correo, R-30 a R-43). Decisiones propuestas 283 a 298 y 363 a 372 (en
-- la ficha el marcador era `00H1_etapas_compra`).
-- Depende de 0000 (`perfiles`, `tg_set_updated_at`), 0025 (`compras`, `compra_eventos`, `cancelar_compra`, `importar_compra`), 0032
-- (`compra_foto_entregas`, `tg_compra_agrupador_inmutable` como modelo), 0034 (`importar_compra`), 0035 (`migraciones_aplicadas`), 0049
-- (captura: `crear_compra`, `editar_compra`, `quitar_linea`, `confirmar_compra`), 0050 (`compra_foto`, `guardar_linea`,
-- `reprogramar_compra_suelta`, `flujo_k_prima`) y 0053 (rol `gerente_compras`).
--
-- Qué hace (en este orden, en UN solo archivo que se aplica entero en una sola transacción, como `execute_sql`):
--   1. PRECONDICIÓN (`do $$`, decisión 291 y §2.9): si hay líneas activas de compras no canceladas SIN ninguna entrega activa, falla y las
--      lista. No las arregla: una entrega de respaldo podría chocar con `unique (linea_id, periodo)` y arreglar datos de compras sin que
--      nadie lo vea no corresponde. En producción (2026-12-08, solo lectura) hay 0 casos.
--   2. Columnas nuevas de `compras`: `etapa` (nullable al agregarse; `not null` después del backfill), `etapa_desde` y `sin_aprobacion`.
--      Índice `compras_etapa_idx`.
--   3. Tablas nuevas `compra_aprobadores` (quiénes son JPA y SA) y `compra_etapa_cambios` (historial inmutable de etapas).
--   4. Ayudantes: `compra_registrar_etapa` (escribe la fila del historial) y `compras_migrar_etapas()` (backfill de un solo uso).
--   5. BACKFILL con el trigger `set_updated_at` de `compras` APAGADO (§2.6 paso 3): así `updated_at` («Modificado por», «Último cambio»
--      y el orden de la lista de 0.25.1) sigue diciendo la fecha del último cambio real y no la de la migración. Todo el archivo corre en
--      una transacción: si algo falla entre el `disable` y el `enable`, se revierte entero y el trigger nunca queda apagado (la
--      poscondición lo comprueba de todos modos).
--   6. `etapa` pasa a `not null` y recién entonces se crea el trigger de coherencia `tg_compras_etapa_coherente` (§2.5).
--   7. `create or replace` de funciones existentes, MISMA firma, con el cuerpo vigente copiado VERBATIM (pg_get_functiondef de la base
--      local, igual al de producción) más los cambios que se listan en cada una. Y la función nueva `cambiar_etapa_compra`.
--   8. RLS activo sin políticas y privilegios de las tablas nuevas.
--   9. POSCONDICIÓN (`do $$`) y registro en `migraciones_aplicadas` (convención de la 0035: la última sentencia).
--   Agregado §12 (desvío (h)): aprobador SA externo sin cuenta en `compra_aprobadores`, respuesta por correo en `compra_etapa_cambios`
--   la reserva de envíos `compra_correo_sa_intentos` y, en el bloque 7.9, `reservar_envio_correo_sa`, `registrar_envio_correo_sa` y
--   `registrar_respuesta_sa_correo`.
--
-- `estado` NO cambia de valores (decisión 283): `borrador`, `confirmada`, `recibida`, `cancelada`. Las cuatro etapas antes de la OC son
-- un `borrador`; «OC emitida» es el `confirmar` de 08g; «Desestimada» es una cancelación antes de la OC. Ninguna de las más de 50
-- comparaciones con `estado` en SQL ni `ESTADOS_QUE_CUENTAN` cambia, y el flujo da las mismas cifras antes y después.
--
-- CATÁLOGOS = ZOD (criterio I9): `etapa`, `compra_aprobadores.paso`, `compra_etapa_cambios.accion/desde/hacia` no llevan `check` de
-- catálogo. La coherencia entre `estado` y `etapa` la garantiza un TRIGGER reemplazable con `create or replace function`, no un `check`
-- (un `check` de pareja pediría `drop constraint` para ampliarse; la excepción de la decisión 278 vale solo para los `check` de rol).
-- Esta migración no tiene ningún `drop`, `delete` ni `truncate`; el único `update` a nivel de archivo está dentro de
-- `compras_migrar_etapas()`, que filtra `etapa is null` (convención de la 0025: nada de `UPDATE` suelto).
--
-- DESVÍOS RESPECTO DE LA FICHA (los explica cada sección):
--   (a) `compras.sin_aprobacion` (boolean) además de la columna homónima del historial: la lista y el detalle necesitan el sello
--       «Sin aprobación» sin leer el historial de cada compra. Lo pone el trigger al insertar una compra que nace en `oc_emitida` (carga
--       inicial) y el backfill en las que ya tenían OC; nunca vuelve a cambiar.
--   (b) `compra_etapa_cambios`: `service_role` recibe solo `select, insert`. La cascada `on delete set null` de `perfil_id` no exige
--       `update` (la acción referencial corre con los privilegios del dueño de la tabla, como en la 0052); el trigger de inmutabilidad
--       deja pasar ese único `update`.
--   (c) `confirmar_compra` mantiene su firma: el número de OC NO viaja en la llamada. Exige `numero_oc` ya guardado (`oc_requerida`); si
--       el cuerpo de la ruta trae un número, el backend lo guarda antes con `editar_oc_compra` (que no sube `revision` y responde
--       `oc_repetida`) y después confirma.
--   (d) `importar_compra`: además de los motivos de la ficha, `alta_sin_borrador` explícito (estado no borrador sin origen
--       `carga_inicial`; el trigger lo frena igual) y `datos_invalidos` si `estado` no es `borrador` ni `confirmada`. La fila `importar` del
--       historial se escribe solo cuando la importación CREA la compra (agregar líneas a una compra en negociación no cambia su etapa).
--   (e) `cambiar_etapa_compra`: `datos_invalidos` para una acción fuera del catálogo o `sustitucion` en una acción que no es aprobar; un
--       comprador que desestima una compra ajena recibe `sin_permiso` si es aprobador designado (R-29) y `solo_compra_propia` si no (R-10).
--   (f) `reprogramar_compra_suelta` en modo `previa_oc`: responde también `sin_suelto` bajo candado y exige que cada entrega mueva su parte
--       suelta ENTERA; un lote sin reparto guardado (válido en borrador) se mueve sin repartos: `reparto_sin_vector` se comprueba solo en
--       las líneas que tenían reparto antes de mover.
--   (g) La fila de la migración se firma `Migración 0054` (la ficha decía `Migración 00H1`, el marcador provisional).
--   (h) AGREGADO §12 «Aprobación de SA por correo» (2026-12-08, decisiones 363 a 372; la 370 manda ENMENDAR esta migración, que no está
--       aplicada en ningún entorno compartido, en vez de escribir una 0056). Cambios agrupados para auditar solo el diff:
--         · §3.1 `compra_aprobadores`: `perfil_id` nullable, `nombre`, `email`, checks de modo y formato, único parcial `(paso, email)` y
--           el trigger `tg_compra_aprobadores_externo` (ET002: `externo_solo_sa`, `email_de_usuario`). Este trigger es un añadido a la
--           ficha, que dejaba «solo SA» a zod y a las funciones: así la base también lo frena (y la mitad «al designar» de los cuatro
--           ojos) sin cerrar el catálogo con un `check` (ampliarlo a JPA sigue siendo un `create or replace function`).
--         · §3.2 `compra_etapa_cambios`: `por_correo`, `aprobador_nombre`, `respuesta_at` y el check `por_correo`.
--         · §4.1 `compra_registrar_etapa`: tres parámetros al final con valor por defecto (nueva firma de doce argumentos).
--         · §3.3 (nuevo, añadido a la ficha por los hallazgos B1 de seguridad y n.º 2 de QA): `compra_correo_sa_intentos`, la reserva de
--           cada envío por el servicio, para que el freno de 10 minutos sea ATÓMICO (dos «Enviar ahora» a la vez o el automático cruzado
--           con un reenvío no sacan dos correos) y para un tope de 5 fallos por compra y hora.
--         · §7.9 (nuevo): `reservar_envio_correo_sa` (añadida a la ficha: reserva bajo `pg_advisory_xact_lock` por compra ANTES de
--           llamar al proveedor; `reenvio_muy_seguido`, `demasiados_fallos`), `registrar_envio_correo_sa` (los envíos del servicio exigen
--           y cierran la reserva: `intento_invalido`; error `preparacion` si el servidor no pudo armar el correo) y
--           `registrar_respuesta_sa_correo`. Añadidos a la ficha: `sin_sa_externo` también en la base para los envíos declarados;
--           `aprobador_inactivo` si el externo tiene `activo = false`; el límite inferior de la fecha de respuesta es la aprobación JPA
--           de la ronda (la ficha decía «el último proponer», que es anterior y por eso más laxo). Anotar el OK NO exige un envío
--           registrado en la ronda ni compara la fecha con el envío (QA n.º 1: el correo pudo salir por fuera de Vector2 y declararse
--           tarde, o no declararse); la falta de envío es un aviso de la pantalla, no un rechazo.
--         · §9 poscondición: una sola firma de `compra_registrar_etapa`, checks y trigger nuevos, y los privilegios de cada función y
--           de las dos tablas.
--       La base NO protege a los externos de un `delete` del backend (la baja legítima usa la misma sentencia): `reemplazarAprobadores`
--       tiene que filtrar `perfil_id is not null` (R-30). Ver §3.1.
--
-- Idempotente: se corre dos veces sin error y la segunda no cambia nada (`add column if not exists`, `create … if not exists`,
-- `create or replace` de funciones y triggers, backfill que filtra `etapa is null` y `not exists`, `set not null` repetible,
-- `revoke`/`grant`/`comment` repetibles, registro con `on conflict do nothing`). Los cuerpos de las funciones no llevan comentarios `--`
-- (el SQL Editor de Supabase los parsea mal dentro de `$$`): lo que hay que saber de cada una está en el comentario que la precede.
--
-- DESPLIEGUE (§2.7): con esta migración aplicada y el código anterior publicado, «Confirmar» de un borrador migrado a `negociacion`
-- responde `sin_aprobacion`. Migración y código se publican en la misma ventana (T5), avisando que no se confirmen compras esos minutos.

-- ===========================================================================================================================================
-- 1. Precondición: ninguna línea activa sin entregas activas (decisión 291, §2.9). No arregla: falla y lista.
-- ===========================================================================================================================================
-- PRECONDICION-INICIO
do $$
declare
  v_n integer;
  v_lista text;
begin
  select count(*), string_agg(format('%s linea %s (llegada %s, %s u)', c.numero, l.id, to_char(l.llegada_periodo, 'YYYY-MM'), l.unidades),
                              '; ' order by c.numero, l.id)
    into v_n, v_lista
    from public.compra_lineas l
    join public.compras c on c.id = l.compra_id
   where l.activo
     and c.estado <> 'cancelada'
     and not exists (select 1 from public.compra_linea_entregas e where e.linea_id = l.id and e.activo);
  if v_n > 0 then
    raise exception '0054 precondicion: % linea(s) activa(s) sin entregas activas; corrigelas en el detalle de la compra y vuelve a aplicar: %',
      v_n, v_lista
      using errcode = 'ET000';
  end if;
end
$$;
-- PRECONDICION-FIN

-- ===========================================================================================================================================
-- 2. `compras`: etapa, etapa_desde, sin_aprobacion
-- ===========================================================================================================================================
-- `etapa`: catálogo de §2.1 validado por zod (negociacion, propuesta, aprobacion_jpa, aprobacion_sa, oc_emitida, desestimada). Se agrega
-- nullable y sin `default`: el backfill la rellena, después pasa a `not null`, y el trigger de §6 la deriva de `estado` al insertar.
-- «Aprobación JPA» es un HITO ALCANZADO (JPA ya aprobó; espera a SA), no «esperando a JPA» (pregunta 1, respuesta por defecto).
alter table public.compras add column if not exists etapa text;

-- `etapa_desde`: cuándo entró a la etapa actual (alimenta «días en la etapa» sin leer el historial de cientos de compras). Redundante con
-- `compra_etapa_cambios` a propósito; la escriben las mismas funciones (y el trigger) que escriben `etapa`. Las filas existentes reciben
-- `now()` al agregarse la columna y el backfill las corrige a la fecha real.
alter table public.compras add column if not exists etapa_desde timestamptz not null default now();

-- `sin_aprobacion` (desvío (a)): la compra llegó a `oc_emitida` sin pasar por JPA ni SA (carga inicial, decisión 293, o compra ya
-- confirmada antes de esta migración). Lo pone el trigger al insertar y el backfill; nadie más lo escribe y nunca vuelve a false.
alter table public.compras add column if not exists sin_aprobacion boolean not null default false;

create index if not exists compras_etapa_idx on public.compras (etapa);

comment on column public.compras.etapa is
  'M8 08h (0054): etapa comercial (negociacion, propuesta, aprobacion_jpa, aprobacion_sa, oc_emitida, desestimada; catalogo en zod). Coherente con estado por el trigger tg_compras_etapa_coherente: pre-OC => borrador; oc_emitida => confirmada, recibida o cancelada; desestimada => cancelada. La mueven cambiar_etapa_compra, confirmar_compra (emitir OC) y el trigger.';
comment on column public.compras.etapa_desde is
  'M8 08h (0054): cuando entro a la etapa actual. Redundante con compra_etapa_cambios para la lista (dias en la etapa).';
comment on column public.compras.sin_aprobacion is
  'M8 08h (0054): true si la compra llego a oc_emitida sin pasar por JPA ni SA (carga inicial o compra confirmada antes de la 0054). Lo pone el trigger al insertar y el backfill; nunca vuelve a false.';

-- ===========================================================================================================================================
-- 3. Tablas nuevas
-- ===========================================================================================================================================
-- 3.1 `compra_aprobadores` (§2.3, decisión 286): JPA y SA son PERSONAS DESIGNADAS por el admin, no roles (un perfil tiene un solo rol y
-- quien aprueba puede ser también gerente, planner, comprador o admin). Varias por paso (titular y suplente); basta con que apruebe una.
-- Aprobador VÁLIDO = fila del paso con perfil `activo` (se calcula, no se guarda). `paso` = jpa | sa (zod, sin `check`). `on delete
-- cascade` como `responsables_genero_mundo`: borrar al usuario quita la designación; el historial conserva el nombre copiado. `activo` por
-- convención y sin uso: quitar una designación borra la fila (criterio de M1b). Sin semilla: los designa el admin.
--
-- AGREGADO §12 (desvío (h), decisión 363): APROBADOR EXTERNO SIN CUENTA (Samuel, SA que no entra a Vector2). Misma tabla, `perfil_id`
-- NULO y `nombre` + `email`. Dos modos excluyentes (check `perfil_o_externo`): perfil (nombre y correo salen de `perfiles`) o externo.
--   * `email` se guarda en minúsculas y sin espacios al borde (el check lo exige): así el único `(paso, email)` y la comparación con
--     `lower(perfiles.email)` son simples. El formato fino lo valida zod (`z.email()`); el check solo descarta basura evidente.
--   * `nombre`, de 2 a 120 y ya recortado (el check exige `nombre = btrim(nombre)`; el backend recorta antes de insertar).
--   * El único `(paso, perfil_id)` sigue igual: dos NULL no chocan, así que no estorba a los externos; el de ellos es el parcial
--     `compra_aprobadores_paso_email_uniq (paso, email) where email is not null` (el backend lo traduce como `externo_repetido`).
--   * Solo en el paso `sa` y con un correo que no sea de ningún perfil (activo o no): lo exige el trigger
--     `tg_compra_aprobadores_externo` (ET002 `externo_solo_sa` / `email_de_usuario`), NO un `check`: ampliar los externos a JPA (pregunta
--     12-7) es un `create or replace function`, sin DDL (criterio I9). Es la mitad «al designar» de los cuatro ojos (decisión 369); la
--     otra mitad, `externo_con_cuenta`, la comprueba `registrar_respuesta_sa_correo` bajo candado.
--   * Un externo NO cuenta como designado para aprobar desde la app: `cambiar_etapa_compra` compara `a.perfil_id = v_perfil`, que con
--     un NULL da falso. Aprobador externo VÁLIDO = fila del paso `sa` con `perfil_id` nulo y `activo` (quitarlo borra la fila).
--   * La base NO impide borrar a un externo: altas y bajas siguen con `.from()` desde el backend (ficha §12.4.3), y la baja legítima
--     de un externo (DELETE …/externos/[id]) es la misma sentencia que un borrado accidental; distinguirlas pediría una función con
--     bandera de sesión que la ficha no contempla. Queda para el backend: `reemplazarAprobadores` (consultas.ts) tiene que filtrar
--     `perfil_id is not null` en su `delete` (con `perfil_ids = []` hoy borraría también a los externos; R-30).
create table if not exists public.compra_aprobadores (
  id uuid primary key default gen_random_uuid(),
  paso text not null,
  perfil_id uuid
    constraint compra_aprobadores_perfil_id_fkey
      references public.perfiles(id) on delete cascade,
  nombre text
    constraint compra_aprobadores_nombre_check
      check (nombre is null or (nombre = btrim(nombre) and char_length(nombre) between 2 and 120)),
  email text
    constraint compra_aprobadores_email_check
      check (email is null or (email = lower(btrim(email)) and char_length(email) between 6 and 254 and email like '%_@_%._%')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compra_aprobadores_perfil_o_externo_check
    check ((perfil_id is not null and nombre is null and email is null)
        or (perfil_id is null and nombre is not null and email is not null))
);

create unique index if not exists compra_aprobadores_paso_perfil_uniq on public.compra_aprobadores (paso, perfil_id);
create unique index if not exists compra_aprobadores_paso_email_uniq on public.compra_aprobadores (paso, email) where email is not null;
create index if not exists compra_aprobadores_perfil_id_idx on public.compra_aprobadores (perfil_id);

create or replace trigger set_updated_at before update on public.compra_aprobadores
  for each row execute function public.tg_set_updated_at();

-- Trigger de externos (agregado §12): una fila sin perfil solo en el paso `sa` (`externo_solo_sa`) y con un correo que no sea el de
-- ningún perfil, activo o no (`email_de_usuario`: nadie se designa a sí mismo como externo, y el SA externo nunca es quien aprobó JPA).
-- Errcode propio ET002; el mensaje es el motivo. Corre también para service_role (es la última barrera si el backend no lo comprobó).
-- `lower(p.email)`: `perfiles.email` ya es único sin distinguir mayúsculas (`perfiles_email_uniq on (lower(email))`, 0000), y ese índice
-- sirve a esta búsqueda.
create or replace function public.tg_compra_aprobadores_externo()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.perfil_id is null and new.paso is distinct from 'sa' then
    raise exception 'externo_solo_sa'
      using errcode = 'ET002',
            detail = format('Un aprobador externo (sin usuario) solo se designa en el paso sa, no en %s.', coalesce(new.paso, 'nulo'));
  end if;
  if new.email is not null and exists (select 1 from public.perfiles p where lower(p.email) = new.email) then
    raise exception 'email_de_usuario'
      using errcode = 'ET002',
            detail = 'El correo de un aprobador externo no puede ser el de un usuario de Vector2.';
  end if;
  return new;
end;
$$;

revoke execute on function public.tg_compra_aprobadores_externo() from public, anon, authenticated;
grant execute on function public.tg_compra_aprobadores_externo() to service_role;

comment on function public.tg_compra_aprobadores_externo() is
  'M8 08h (0054, agregado 12): trigger de compra_aprobadores. Una fila sin perfil (aprobador externo) solo en el paso sa (externo_solo_sa) y con un correo que no sea el de ningun perfil, activo o no (email_de_usuario). Errcode ET002. Vale tambien para service_role.';

create or replace trigger compra_aprobadores_externo
  before insert or update of paso, perfil_id, email on public.compra_aprobadores
  for each row execute function public.tg_compra_aprobadores_externo();

comment on table public.compra_aprobadores is
  'M8 08h (0054): personas designadas por el admin para aprobar compras en el paso jpa o sa (varias por paso). Dos modos: perfil (perfil_id) o aprobador EXTERNO sin cuenta (perfil_id nulo, nombre y email en minusculas; solo paso sa, correo de ningun perfil: trigger compra_aprobadores_externo). Aprobador valido = fila del paso con perfil activo; un externo no cuenta como designado para aprobar desde la app: su respuesta por correo la registra un gestor (registrar_respuesta_sa_correo). La designacion habilita aprobar y devolver en su paso, no desestimar (decision 292). Solo service_role.';
comment on column public.compra_aprobadores.email is
  'M8 08h (0054, agregado 12): correo del aprobador externo, en minusculas. Lo usa solo el servidor (enviar, mailto de respaldo de los gestores, Administracion para el admin); nunca va al historial, a los eventos ni al Excel (B1).';

-- 3.2 `compra_etapa_cambios` (§2.4, decisión 289): una fila por cambio de etapa, índice estructurado de los eventos (como
-- `compra_embarque_validaciones` frente a `compra_agrupador_eventos`). Las fotos antes/después NO se duplican: viven en el evento de
-- `compra_eventos` al que apunta `compra_evento_id` (nulo solo en las filas `migracion`). `accion` (zod): crear, importar, proponer,
-- aprobar_jpa, aprobar_sa, emitir_oc, devolver, desestimar, migracion. `en_sustitucion`: el admin aprobó sin estar designado (R-9).
-- `sin_aprobacion`: la compra llegó a `oc_emitida` sin JPA ni SA (fila `importar` de una carga inicial y filas `migracion` de compras ya
-- confirmadas); nunca es true en una fila `emitir_oc`. `rol` es FOTO del rol del actor (sin `check`, para no depender de los roles
-- vigentes). Excepción documentada a la convención (como `compra_eventos`, decisión 60): sin `activo` ni `updated_at`.
--
-- AGREGADO §12 (desvío (h), §12.3.3): la respuesta de un SA EXTERNO por correo, anotada por otra persona. Las acciones siguen siendo
-- `aprobar_sa` y `devolver` (así la última aprobación JPA de la ronda, R-6, R-18 y la hoja ETAPAS no cambian); la fila suma:
--   * `por_correo`: la respuesta la dio un aprobador externo por correo y la registró otra persona;
--   * `aprobador_nombre`: QUIÉN aprobó o devolvió (el nombre del externo copiado: sobrevive a que se lo quite). Sin FK al externo y sin
--     su correo: el historial lo ven todos los roles (B1);
--   * `respuesta_at`: fecha y hora del correo de respuesta, declarada por quien registra.
-- En una fila `por_correo`, `perfil_id`, `usuario_nombre` y `rol` son QUIEN REGISTRÓ, y `motivo` es la nota obligatoria (evidencia o
-- lo que SA pidió cambiar). El check `por_correo` exige las tres columnas juntas, con motivo y sin sustitución (no es una sustitución:
-- quien aprueba es el externo), y ninguna de ellas en una fila normal.
create table if not exists public.compra_etapa_cambios (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null
    constraint compra_etapa_cambios_compra_id_fkey
      references public.compras(id) on delete restrict,
  compra_evento_id uuid
    constraint compra_etapa_cambios_compra_evento_id_fkey
      references public.compra_eventos(id) on delete restrict,
  accion text not null,
  desde text,
  hacia text not null,
  motivo text
    constraint compra_etapa_cambios_motivo_len_check check (motivo is null or char_length(motivo) between 1 and 300),
  en_sustitucion boolean not null default false,
  sin_aprobacion boolean not null default false,
  revision integer not null
    constraint compra_etapa_cambios_revision_check check (revision >= 0),
  perfil_id uuid
    constraint compra_etapa_cambios_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  usuario_nombre text not null
    constraint compra_etapa_cambios_usuario_nombre_len_check check (char_length(usuario_nombre) between 1 and 200),
  rol text not null,
  por_correo boolean not null default false,
  aprobador_nombre text
    constraint compra_etapa_cambios_aprobador_nombre_len_check
      check (aprobador_nombre is null or char_length(aprobador_nombre) between 1 and 200),
  respuesta_at timestamptz,
  created_at timestamptz not null default now(),
  constraint compra_etapa_cambios_por_correo_check
    check ((not por_correo and aprobador_nombre is null and respuesta_at is null)
        or (por_correo and aprobador_nombre is not null and respuesta_at is not null and motivo is not null and not en_sustitucion))
);

create index if not exists compra_etapa_cambios_compra_created_idx on public.compra_etapa_cambios (compra_id, created_at);
create index if not exists compra_etapa_cambios_perfil_id_idx on public.compra_etapa_cambios (perfil_id);
create index if not exists compra_etapa_cambios_compra_evento_id_idx on public.compra_etapa_cambios (compra_evento_id);

-- Inmutable también para service_role: rechaza update, delete y truncate, salvo el update que SOLO pone `perfil_id` en nulo (cascada
-- `set null` al borrar un usuario). Mismo cuerpo que `tg_compra_agrupador_inmutable` (0032), en función propia con el nombre de la ficha.
create or replace function public.tg_compra_etapa_cambios_inmutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.perfil_id is not null
       and new.perfil_id is null
       and (to_jsonb(new) - 'perfil_id') = (to_jsonb(old) - 'perfil_id') then
      return new;
    end if;
  end if;
  raise exception '% es un registro inmutable: no admite cambios, borrados ni vaciado', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

revoke execute on function public.tg_compra_etapa_cambios_inmutable() from public, anon, authenticated;
grant execute on function public.tg_compra_etapa_cambios_inmutable() to service_role;

comment on function public.tg_compra_etapa_cambios_inmutable() is
  'M8 08h (0054): trigger de compra_etapa_cambios. Rechaza delete, truncate y todo update salvo el que solo pone perfil_id en NULL. Vale tambien para service_role.';

create or replace trigger compra_etapa_cambios_inmutable
  before update or delete on public.compra_etapa_cambios
  for each row execute function public.tg_compra_etapa_cambios_inmutable();
create or replace trigger compra_etapa_cambios_sin_vaciado
  before truncate on public.compra_etapa_cambios
  for each statement execute function public.tg_compra_etapa_cambios_inmutable();

comment on table public.compra_etapa_cambios is
  'M8 08h (0054): historial inmutable de etapas, una fila por cambio, enlazada al evento de compra_eventos de la misma transaccion (nulo solo en las filas migracion). Solo insercion. Agregado 12: por_correo, aprobador_nombre y respuesta_at para la respuesta de un SA externo registrada por otra persona (perfil_id, usuario_nombre y rol = quien registro; motivo = la nota).';

-- 3.3 `compra_correo_sa_intentos` (agregado §12, desvío (h); freno ATÓMICO del envío por el servicio). Una fila por intento de enviar el
-- correo a SA por el servicio (canales `automatico` y `reenvio`), RESERVADA antes de llamar al proveedor y CERRADA después:
--   * `reservar_envio_correo_sa` (§7.9.0) la crea en `enviando` bajo `pg_advisory_xact_lock` por compra, después de comprobar el freno
--     (otro intento `enviando` o `enviado` de la ronda en los últimos 10 minutos -> `reenvio_muy_seguido`) y el tope de fallos (5 `fallido`
--     de la compra en la última hora -> `demasiados_fallos`). Así dos «Enviar ahora» a la vez, o el automático cruzado con un reenvío, no
--     sacan dos correos: el segundo espera el candado y ve la reserva del primero.
--   * `registrar_envio_correo_sa` (§7.9.1) la cierra (`enviado` o `fallido`, `cerrado_at`, `evento_id` del evento que deja), en la misma
--     transacción que el evento.
-- El envío al proveedor queda FUERA de ambas transacciones (§12.4.1). Un intento que nunca se cierra (el servidor cayó a mitad) sigue en
-- `enviando` y frena 10 minutos, como un envío correcto: es lo prudente si el correo pudo salir. `canal` y `estado` son catálogos de las
-- funciones (criterio I9: sin `check` de catálogo); el check de cierre solo ata `enviando` a «sin cerrar y sin evento». No es auditoría
-- (la auditoría es el evento `enviar_sa_correo`): se actualiza una vez, sin `activo` ni `updated_at`, y nadie la borra (sin privilegio).
create table if not exists public.compra_correo_sa_intentos (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null
    constraint compra_correo_sa_intentos_compra_id_fkey
      references public.compras(id) on delete restrict,
  canal text not null,
  revision integer not null
    constraint compra_correo_sa_intentos_revision_check check (revision >= 0),
  estado text not null default 'enviando',
  perfil_id uuid
    constraint compra_correo_sa_intentos_perfil_id_fkey
      references public.perfiles(id) on delete set null,
  evento_id uuid
    constraint compra_correo_sa_intentos_evento_id_fkey
      references public.compra_eventos(id) on delete restrict,
  created_at timestamptz not null default now(),
  cerrado_at timestamptz,
  constraint compra_correo_sa_intentos_cierre_check
    check ((estado = 'enviando' and cerrado_at is null and evento_id is null)
        or (estado <> 'enviando' and cerrado_at is not null and evento_id is not null))
);

create index if not exists compra_correo_sa_intentos_compra_created_idx on public.compra_correo_sa_intentos (compra_id, created_at);
create index if not exists compra_correo_sa_intentos_perfil_id_idx on public.compra_correo_sa_intentos (perfil_id);
create index if not exists compra_correo_sa_intentos_evento_id_idx on public.compra_correo_sa_intentos (evento_id);

comment on table public.compra_correo_sa_intentos is
  'M8 08h (0054, agregado 12): intentos de envio del correo a SA por el servicio (automatico, reenvio). reservar_envio_correo_sa los crea en enviando bajo candado por compra (freno de 10 min y tope de 5 fallos por hora) ANTES de llamar al proveedor; registrar_envio_correo_sa los cierra (enviado o fallido, evento_id). Sin politicas: solo service_role (select, insert, update).';

-- ===========================================================================================================================================
-- 4. Ayudantes
-- ===========================================================================================================================================
-- 4.1 `compra_registrar_etapa` (interno, sin candados): inserta la fila del historial con la `revision` vigente de la compra (la que dejó
-- la función que llama), el rol y el nombre LEÍDOS DE `perfiles` (el rol del cuerpo nunca se usa: si el perfil no existe queda
-- `desconocido`); el nombre sale de `p_actor.nombre` o, si falta, del perfil (cortado a 200). La llaman crear_compra, importar_compra,
-- confirmar_compra, cambiar_etapa_compra y (agregado §12) registrar_respuesta_sa_correo.
-- Agregado §12 (decisión 370): tres parámetros AL FINAL y con valor por defecto (`p_por_correo`, `p_aprobador_nombre`,
-- `p_respuesta_at`), así las cuatro llamadas de nueve argumentos no cambian. Como la 0054 no está aplicada en ningún entorno compartido,
-- la firma de nueve argumentos nunca existió fuera de las bases locales: `create or replace` crea solo la de doce y la poscondición
-- exige que haya UNA sola sobrecarga (con dos, las llamadas de nueve argumentos serían ambiguas). `p_aprobador_nombre` se recorta y se
-- corta a 200; el check `por_correo` de la tabla hace el resto.
create or replace function public.compra_registrar_etapa(
  p_compra uuid,
  p_evento uuid,
  p_accion text,
  p_desde text,
  p_hacia text,
  p_motivo text,
  p_en_sustitucion boolean,
  p_sin_aprobacion boolean,
  p_actor jsonb,
  p_por_correo boolean default false,
  p_aprobador_nombre text default null,
  p_respuesta_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_pf public.perfiles%rowtype;
  v_id uuid;
begin
  if v_perfil is not null then
    select * into v_pf from public.perfiles where id = v_perfil;
  end if;
  insert into public.compra_etapa_cambios (
    compra_id, compra_evento_id, accion, desde, hacia, motivo, en_sustitucion, sin_aprobacion, revision,
    perfil_id, usuario_nombre, rol, por_correo, aprobador_nombre, respuesta_at
  )
  select
    c.id, p_evento, p_accion, p_desde, p_hacia, left(nullif(btrim(p_motivo), ''), 300),
    coalesce(p_en_sustitucion, false), coalesce(p_sin_aprobacion, false), c.revision,
    v_pf.id,
    left(coalesce(nullif(btrim(p_actor ->> 'nombre'), ''), nullif(btrim(v_pf.nombre), ''), v_pf.email, 'Sin nombre'), 200),
    coalesce(v_pf.rol, 'desconocido'),
    coalesce(p_por_correo, false), left(nullif(btrim(p_aprobador_nombre), ''), 200), p_respuesta_at
  from public.compras c
  where c.id = p_compra
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb, boolean, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb, boolean, text, timestamptz)
  to service_role;

comment on function public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb, boolean, text, timestamptz) is
  'M8 08h (0054) (interno, sin candados): inserta una fila de compra_etapa_cambios con la revision vigente de la compra, el rol y el nombre leidos de perfiles (rol desconocido si no hay perfil). Agregado 12: p_por_correo, p_aprobador_nombre y p_respuesta_at (con valor por defecto) para la respuesta de un SA externo. Lo llaman crear_compra, importar_compra, confirmar_compra, cambiar_etapa_compra y registrar_respuesta_sa_correo. Solo service_role.';

-- 4.2 `compras_migrar_etapas()` (un solo uso, §2.6, decisión 291). Correspondencia:
--   borrador                                                   -> negociacion  (etapa_desde = created_at; pregunta 4)
--   confirmada, recibida                                       -> oc_emitida   (confirmada_at o created_at)
--   cancelada con confirmada_at, o de origen carga_inicial     -> oc_emitida   (cancelada después de la OC; confirmada_at o created_at)
--   cancelada sin confirmada_at                                -> desestimada  (cancelada_at o created_at)
-- `sin_aprobacion` = (etapa = oc_emitida). Inserta una fila `migracion` (desde nulo, `Migración 0054`, rol `sistema`, revision vigente)
-- por cada compra SIN filas en el historial. No sube `revision` ni escribe `compra_eventos` (no es una acción de una persona). Repetirla
-- no cambia nada: todo filtra `etapa is null` o `not exists`.
create or replace function public.compras_migrar_etapas()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compras integer;
  v_filas integer;
begin
  update public.compras c
     set etapa = x.etapa,
         etapa_desde = x.desde,
         sin_aprobacion = (x.etapa = 'oc_emitida')
    from (
      select c2.id,
             case
               when c2.estado = 'borrador' then 'negociacion'
               when c2.estado in ('confirmada', 'recibida') then 'oc_emitida'
               when c2.estado = 'cancelada' and (c2.confirmada_at is not null or c2.origen = 'carga_inicial') then 'oc_emitida'
               else 'desestimada'
             end as etapa,
             case
               when c2.estado = 'borrador' then c2.created_at
               when c2.estado in ('confirmada', 'recibida') then coalesce(c2.confirmada_at, c2.created_at)
               when c2.estado = 'cancelada' and (c2.confirmada_at is not null or c2.origen = 'carga_inicial')
                 then coalesce(c2.confirmada_at, c2.created_at)
               else coalesce(c2.cancelada_at, c2.created_at)
             end as desde
        from public.compras c2
       where c2.etapa is null
    ) x
   where c.id = x.id
     and c.etapa is null;
  get diagnostics v_compras = row_count;

  insert into public.compra_etapa_cambios (
    compra_id, compra_evento_id, accion, desde, hacia, motivo, en_sustitucion, sin_aprobacion, revision,
    perfil_id, usuario_nombre, rol
  )
  select c.id, null, 'migracion', null, c.etapa, null, false, (c.etapa = 'oc_emitida'), c.revision,
         null, 'Migración 0054', 'sistema'
    from public.compras c
   where c.etapa is not null
     and not exists (select 1 from public.compra_etapa_cambios x where x.compra_id = c.id);
  get diagnostics v_filas = row_count;

  return jsonb_build_object('compras', v_compras, 'filas_migracion', v_filas);
end;
$$;

revoke execute on function public.compras_migrar_etapas() from public, anon, authenticated;
grant execute on function public.compras_migrar_etapas() to service_role;

comment on function public.compras_migrar_etapas() is
  'M8 08h (0054), de un solo uso: rellena compras.etapa, etapa_desde y sin_aprobacion donde etapa es nula (borrador -> negociacion; confirmada o recibida -> oc_emitida; cancelada con confirmada_at o de carga_inicial -> oc_emitida; cancelada sin confirmada_at -> desestimada) e inserta una fila migracion por compra sin historial. No sube revision ni escribe compra_eventos. Idempotente. Solo service_role.';

-- ===========================================================================================================================================
-- 5. Backfill con `set_updated_at` apagado (§2.6 paso 3)
-- ===========================================================================================================================================
alter table public.compras disable trigger set_updated_at;
select public.compras_migrar_etapas();
alter table public.compras enable trigger set_updated_at;

-- ===========================================================================================================================================
-- 6. `etapa not null` y trigger de coherencia (§2.5)
-- ===========================================================================================================================================
alter table public.compras alter column etapa set not null;

-- `tg_compras_etapa_coherente` (before insert or update of estado, etapa on compras). Rechazos con errcode ET001 y el motivo como mensaje
-- (el backend lo traduce si una versión vieja del código llega hasta aquí):
--   0. INSERT con `estado` distinto de `borrador` y `origen` distinto de `carga_inicial` -> `alta_sin_borrador`. Toda compra nace en
--      negociación; la única que nace con la OC emitida es la carga inicial de compras ya hechas (decisión 293).
--   1. INSERT con `etapa` nula: la deriva de `estado` (borrador -> negociacion; confirmada o recibida -> oc_emitida; cancelada ->
--      desestimada), así `crear_compra` e `importar_compra` no necesitan escribirla. Si nace en `oc_emitida`, `sin_aprobacion = true`.
--   2. UPDATE `borrador -> confirmada`: exige que la etapa anterior sea `aprobacion_sa` (si no, `etapa_sin_aprobar`) y pone `oc_emitida`
--      con `etapa_desde = now()`. Última barrera: ni una versión vieja de la API ni una llamada directa confirman sin pasar por SA (R-4).
--   3. UPDATE `borrador -> cancelada`: pone `desestimada` con `etapa_desde = now()`.
--   4. Siempre, al final: la tabla de §2.1 (pre-OC => borrador; oc_emitida => confirmada, recibida o cancelada; desestimada => cancelada);
--      lo demás -> `etapa_incoherente`.
-- No decide permisos ni el orden de las etapas pre-OC: eso es de `cambiar_etapa_compra`.
create or replace function public.tg_compras_etapa_coherente()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.estado is distinct from 'borrador' and new.origen is distinct from 'carga_inicial' then
      raise exception 'alta_sin_borrador'
        using errcode = 'ET001',
              detail = format('Una compra nueva nace en borrador (negociacion); solo la carga inicial nace con estado %s.', new.estado);
    end if;
    if new.etapa is null then
      new.etapa := case new.estado
                     when 'borrador' then 'negociacion'
                     when 'confirmada' then 'oc_emitida'
                     when 'recibida' then 'oc_emitida'
                     when 'cancelada' then 'desestimada'
                   end;
      new.etapa_desde := now();
    end if;
    if new.etapa = 'oc_emitida' then
      new.sin_aprobacion := true;
    end if;
  else
    if old.estado = 'borrador' and new.estado = 'confirmada' then
      if old.etapa is distinct from 'aprobacion_sa' then
        raise exception 'etapa_sin_aprobar'
          using errcode = 'ET001',
                detail = format('La compra %s esta en %s: la OC se emite solo desde aprobacion_sa.', old.numero, old.etapa);
      end if;
      new.etapa := 'oc_emitida';
      new.etapa_desde := now();
    elsif old.estado = 'borrador' and new.estado = 'cancelada' then
      new.etapa := 'desestimada';
      new.etapa_desde := now();
    end if;
  end if;

  if not (
       (new.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') and new.estado = 'borrador')
    or (new.etapa = 'oc_emitida' and new.estado in ('confirmada', 'recibida', 'cancelada'))
    or (new.etapa = 'desestimada' and new.estado = 'cancelada')
  ) then
    raise exception 'etapa_incoherente'
      using errcode = 'ET001',
            detail = format('estado %s con etapa %s', new.estado, coalesce(new.etapa, 'nula'));
  end if;
  return new;
end;
$$;

revoke execute on function public.tg_compras_etapa_coherente() from public, anon, authenticated;
grant execute on function public.tg_compras_etapa_coherente() to service_role;

comment on function public.tg_compras_etapa_coherente() is
  'M8 08h (0054): trigger de compras. Al insertar rechaza estado no borrador salvo origen carga_inicial (alta_sin_borrador), deriva la etapa nula de estado y marca sin_aprobacion si nace en oc_emitida; borrador -> confirmada exige etapa aprobacion_sa (etapa_sin_aprobar) y pone oc_emitida; borrador -> cancelada pone desestimada; siempre exige la tabla estado/etapa de la ficha 08h 2.1 (etapa_incoherente). Errcode ET001.';

create or replace trigger compras_etapa_coherente
  before insert or update of estado, etapa on public.compras
  for each row execute function public.tg_compras_etapa_coherente();

-- ===========================================================================================================================================
-- 7. Funciones (plpgsql, security invoker, search_path vacío, solo service_role, returns jsonb { ok: true, … } | { ok: false, motivo })
-- ===========================================================================================================================================
-- 7.1 `compra_foto` (0050): igual, más la clave `etapa` (R-27). Las demás claves conservan nombre y forma. En la frontera de la migración
-- el `despues` del último evento viejo no tiene `etapa` y el `antes` del primero nuevo sí: la continuidad se compara sin esa clave en ese
-- par (como al sumar `entrega_id` en la 0050).
create or replace function public.compra_foto(p_compra uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'estado', c.estado,
    'etapa', c.etapa,
    'revision', c.revision,
    'saldo_cerrado', (c.estado = 'recibida' and c.cancelada_at is not null),
    'lineas', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'id', l.id,
                  'unidades', l.unidades,
                  'unidades_recibidas', l.unidades_recibidas,
                  'unidades_canceladas', l.unidades_canceladas)
                order by l.created_at, l.id)
         from public.compra_lineas l
         where l.compra_id = c.id),
      '[]'::jsonb),
    'recepciones', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'id', r.id,
                  'linea_id', r.linea_id,
                  'recibida_periodo', r.recibida_periodo,
                  'unidades', r.unidades,
                  'fecha_recepcion', r.fecha_recepcion,
                  'origen', r.origen,
                  'entrega_id', r.entrega_id,
                  'asignacion_id', r.asignacion_id,
                  'cierre_id', r.cierre_id)
                order by r.recibida_periodo, r.created_at, r.id)
         from public.compra_linea_recepciones r
         join public.compra_lineas l on l.id = r.linea_id
         where l.compra_id = c.id),
      '[]'::jsonb)
  )
  from public.compras c
  where c.id = p_compra;
$$;

revoke execute on function public.compra_foto(uuid) from public, anon, authenticated;
grant execute on function public.compra_foto(uuid) to service_role;

comment on function public.compra_foto(uuid) is
  'M8 0.13.0 + 08e (0050) + 08h (0054): instantanea de una compra (estado, etapa, revision, saldo cerrado, lineas con recibidas y canceladas, recepciones con entrega_id, asignacion_id y cierre_id) para los campos antes y despues de compra_eventos. Solo lectura. Solo service_role.';

-- 7.2 `cancelar_compra` (0025): igual, más `usar_desestimar` (con `detalle.etapa`) si la compra está en una etapa previa a la OC
-- (desestimar tiene otros permisos y otra fila de historial). Con OC emitida, igual que hoy.
create or replace function public.cancelar_compra(p_compra uuid, p_revision integer, p_motivo text, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compra public.compras%rowtype;
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_motivo text := btrim(p_motivo);
  v_antes jsonb;
  v_estado text;
  v_recibidas bigint;
  v_canceladas bigint;
  v_revision integer;
begin
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_compra.revision <> p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_compra.estado = 'cancelada' then
    return jsonb_build_object('ok', false, 'motivo', 'no_editable');
  end if;
  if v_compra.estado = 'recibida' then
    return jsonb_build_object('ok', false, 'motivo', 'recibida');
  end if;
  if v_compra.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') then
    return jsonb_build_object('ok', false, 'motivo', 'usar_desestimar', 'detalle', jsonb_build_object('etapa', v_compra.etapa));
  end if;
  if v_motivo is null or char_length(v_motivo) not between 1 and 200 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  v_antes := public.compra_foto(p_compra);

  select coalesce(sum(l.unidades_recibidas), 0) into v_recibidas
  from public.compra_lineas l
  where l.compra_id = p_compra;

  update public.compras
  set cancelada_at = now(),
      cancelada_por_id = v_perfil,
      cancelada_por_nombre = v_nombre,
      motivo_cancelacion = v_motivo,
      estado = case when v_recibidas = 0 then 'cancelada' else estado end
  where id = p_compra;

  if v_recibidas = 0 then
    v_estado := 'cancelada';
    v_canceladas := 0;
  else
    v_estado := public.compra_recalcular_estado(p_compra);
    select coalesce(sum(l.unidades_canceladas), 0) into v_canceladas
    from public.compra_lineas l
    where l.compra_id = p_compra;
  end if;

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
    'cancelar',
    v_antes,
    public.compra_foto(p_compra),
    v_motivo,
    case
      when v_recibidas = 0 then 'Compra cancelada'
      else format('Saldo cancelado: %s u; la compra queda recibida (%s u recibidas)', v_canceladas, v_recibidas)
    end,
    v_perfil,
    v_nombre
  );

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'revision', v_revision,
    'estado', v_estado,
    'unidades_canceladas', v_canceladas
  );
end;
$$;

revoke execute on function public.cancelar_compra(uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.cancelar_compra(uuid, integer, text, jsonb) to service_role;

comment on function public.cancelar_compra(uuid, integer, text, jsonb) is
  'M8 0.13.0 (ficha 0.11) + 08h (0054): cancela una compra con OC emitida en una transaccion. Sin recepciones queda cancelada; con recepciones cierra el saldo (canceladas = unidades - recibidas) y queda recibida con cancelada_at; todo recibido devuelve el motivo recibida. Antes de la OC responde usar_desestimar (se usa cambiar_etapa_compra). Exige motivo de 1 a 200 caracteres. Deja el evento cancelar. Solo service_role.';

-- 7.3 `confirmar_compra` (0049) = EMITIR LA OC (decisión 287): igual, más (después de `ya_confirmada`) `sin_aprobacion` con
-- `detalle.etapa` si la etapa no es `aprobacion_sa` (R-4) y `oc_requerida` si la compra no tiene `numero_oc` guardado (R-14, desvío (c)).
-- El trigger pone `oc_emitida`; la función inserta la fila `emitir_oc` con el id del evento `confirmar`. El resumen por defecto dice
-- «OC <número> emitida: …». El comprador sigue sin poder confirmar (`sin_permiso`; pregunta 6).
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
  v_evento uuid;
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
  if v_c.etapa is distinct from 'aprobacion_sa' then
    return jsonb_build_object('ok', false, 'motivo', 'sin_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
  end if;
  if v_c.numero_oc is null then
    return jsonb_build_object('ok', false, 'motivo', 'oc_requerida');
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
      format('OC %s emitida: %s linea(s), %s u%s', v_c.numero_oc, v_n, v_total,
             case when jsonb_array_length(v_exc) > 0 then ', con exceso justificado' else '' end)
    ), 300),
    v_perfil,
    v_nombre
  )
  returning id into v_evento;

  perform public.compra_registrar_etapa(p_compra, v_evento, 'emitir_oc', 'aprobacion_sa', 'oc_emitida', v_just, false, false, p_actor);

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'estado', v_estado,
    'estado_anterior', v_c.estado,
    'etapa', 'oc_emitida',
    'numero_oc', v_c.numero_oc
  );
end;
$$;

revoke execute on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) to service_role;

comment on function public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text) is
  'M8 08g (0049) + 08h (0054): emite la OC (borrador en aprobacion_sa -> confirmada / oc_emitida) en una transaccion: reemplaza los repartos de todos sus lotes activos con los que calcula la API con el reparto vigente de hoy, escribe confirmada_*, justificacion_exceso y excede_tope_al_confirmar, recalcula estado, sube revision, deja el evento confirmar con la justificacion y la fila emitir_oc de compra_etapa_cambios. Motivos: no_encontrada, no_editable, compra_cambio, sin_permiso (comprador), ya_confirmada, sin_aprobacion (detalle.etapa), oc_requerida, sin_lineas, no_pertenece, sin_reparto (detalle.lineas), exceso_sin_justificar. Solo service_role.';

-- 7.4 R-5 «lo que se aprueba es lo que se ve»: `editar_compra` (0049), `guardar_linea` (0050) y `quitar_linea` (0049) responden
-- `en_aprobacion` (con `detalle.etapa`) en propuesta, aprobación JPA y aprobación SA, justo después de la regla del borrador propio. En
-- negociación y con OC emitida, igual que hoy. OC, fotos, descripción, modelo, viaje, embarque y fechas por agrupador siguen abiertos.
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
  if v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') then
    return jsonb_build_object('ok', false, 'motivo', 'en_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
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
  'M8 08g (0049) + 08h (0054): edita la cabecera de una compra (solo las claves presentes de proveedor_id, fecha_compra, referencia, moneda y nota). Bloquea la compra, compara revision, aplica la regla restringido (comprador: solo su borrador), en propuesta o aprobaciones responde en_aprobacion, exige motivo si no es borrador, recalcula origen al cambiar de proveedor (carga_inicial se conserva), recalcula estado, sube revision y deja el evento editar_cabecera. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, en_aprobacion, sin_cambios, proveedor_inexistente, proveedor_inactivo, fecha_posterior_a_recepcion, entrega_antes_de_compra, motivo_requerido, oc_repetida. Solo service_role.';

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
  if v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') then
    return jsonb_build_object('ok', false, 'motivo', 'en_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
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

    select jsonb_build_object('periodo', x.periodo, 'cerradas', x.cerradas)
    into v_det
    from (
      select e.periodo,
             (select coalesce(sum(cr.unidades), 0) from public.compra_linea_recepciones cr where cr.entrega_id = e.id)::integer as cerradas,
             (select coalesce(sum(cr.unidades), 0) from public.compra_linea_recepciones cr
               where cr.entrega_id = e.id and cr.asignacion_id is null)::integer as sueltas,
             (select coalesce(sum(a.unidades), 0) from public.compra_entrega_asignaciones a where a.entrega_id = e.id)::integer as asignadas,
             (select sum((n ->> 'unidades')::integer)
                from jsonb_array_elements(v_entregas) n
               where (n ->> 'periodo')::date = e.periodo) as nuevas
      from public.compra_linea_entregas e
      where e.linea_id = v_linea_id
        and exists (select 1 from public.compra_linea_recepciones cr where cr.entrega_id = e.id)
    ) x
    where x.nuevas is null or x.nuevas < x.asignadas + x.sueltas
    order by x.periodo
    limit 1;
    if v_det is not null then
      return jsonb_build_object('ok', false, 'motivo', 'entrega_con_cierre', 'detalle', v_det);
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
  'M8 08g (0049) + 08e (0050) + 08h (0054): agrega (sin p_linea.id; evento agregar_linea) o reemplaza (con id; evento editar_linea) una linea con sus entregas y repartos. Al editar empareja las entregas por mes, actualiza en el lugar las que tienen asignaciones de embarque (nunca escribe asignaciones), conserva descripcion, modelo y claves de importacion, y repartos nulos se conservan. Desde 08e una entrega con recepciones dirigidas debe seguir en el mismo mes con unidades >= asignaciones + dirigidas sueltas (entrega_con_cierre con detalle { periodo, cerradas }). Desde 08h, en propuesta o aprobaciones responde en_aprobacion. Bloquea la compra, compara revision, regla restringido, motivo si no es borrador, recalcula estado, sube revision. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, en_aprobacion, no_pertenece, linea_inactiva, tipo_no_disponible, linea_invalida, unidades_menores_que_recibidas, saldo_cerrado, max_entregas, entregas_no_cuadran, entrega_antes_de_compra, entrega_asignada, entrega_con_cierre, sin_reparto, motivo_requerido. Solo service_role.';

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
  if v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') then
    return jsonb_build_object('ok', false, 'motivo', 'en_aprobacion', 'detalle', jsonb_build_object('etapa', v_c.etapa));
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
  'M8 08g (0049) + 08h (0054): desactiva una linea (activo = false; nunca se borra; sus entregas y repartos quedan sin contar). Bloquea la compra, compara revision, regla restringido, en propuesta o aprobaciones responde en_aprobacion, motivo si no es borrador, recalcula estado, sube revision y deja el evento quitar_linea. Motivos: no_encontrada, no_editable, compra_cambio, solo_borrador_propio, en_aprobacion, no_pertenece, linea_inactiva, linea_con_recepciones, entrega_asignada (asignaciones activas), ultima_linea (compra no borrador), motivo_requerido. Solo service_role.';

-- 7.5 `crear_compra` (0049): igual, más la fila `crear` (desde nulo, hacia `negociacion`) con el id del evento `crear`. La etapa la
-- deriva el trigger; la respuesta suma `etapa`.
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
  v_evento uuid;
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
  )
  returning id into v_evento;

  perform public.compra_registrar_etapa(v_compra_id, v_evento, 'crear', null, 'negociacion', null, false, false, p_actor);

  return jsonb_build_object(
    'ok', true,
    'compra_id', v_compra_id,
    'numero', v_numero,
    'revision', v_revision,
    'estado', v_estado,
    'etapa', 'negociacion',
    'lineas', v_ids
  );
end;
$$;

revoke execute on function public.crear_compra(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_compra(jsonb, jsonb) to service_role;

comment on function public.crear_compra(jsonb, jsonb) is
  'M8 08g (0049) + 08h (0054): crea UNA compra en borrador (etapa negociacion) con sus lineas (1 a 50), entregas (origen manual) y repartos por entrega de los lotes, en una transaccion. origen intercompany_cd si el proveedor es intercompany, comprador si no; a nombre del actor; revision 0; evento crear y fila crear de compra_etapa_cambios. No asigna viaje. Motivos: sin_lineas, max_lineas, oc_invalida, proveedor_inexistente, proveedor_inactivo, tipo_no_disponible, linea_invalida, max_entregas, entregas_no_cuadran, entrega_antes_de_compra, sin_reparto, oc_repetida (con el numero de la compra que ya tiene la OC). Solo service_role.';

-- 7.6 `importar_compra` (0034), decisión 293 y R-26:
--   (a) SIN valores por defecto peligrosos: `estado` y `origen` son obligatorios en `p_compra` (antes, ausentes, valían `confirmada` y
--       `carga_inicial`); ausentes, o `estado` fuera de borrador/confirmada -> `datos_invalidos`.
--   (b) CARGA INICIAL (`estado` = confirmada): exige `origen = carga_inicial` (`alta_sin_borrador`), perfil del actor LEÍDO DE `perfiles`
--       admin y activo (`solo_admin`) y `p_compra.motivo` de 1 a 300 (`motivo_requerido`). El evento `importar` lleva ese motivo y su
--       resumen empieza con «Carga inicial sin aprobación.»; la compra nace en `oc_emitida` con `sin_aprobacion` (trigger) y la fila
--       `importar` del historial va con `sin_aprobacion = true`.
--   (c) AGREGAR LÍNEAS a una compra existente solo en `negociacion`: `compra_con_oc` si tiene la OC emitida (para todos los roles y también
--       en la carga inicial: para eso está la captura con motivo, decisión 240) y `compra_en_aprobacion` (con `detalle.etapa`) en propuesta
--       o aprobaciones. Ambos llevan `compra` (número). `saldo_cerrado` sigue primero; `compra_no_borrador` (comprador) después.
--   La fila `importar` se escribe solo cuando la importación crea la compra (desvío (d)). La respuesta suma `etapa`.
create or replace function public.importar_compra(p_compra jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(p_actor ->> 'nombre', '');
  v_prov_id uuid := nullif(p_compra ->> 'proveedor_id', '')::uuid;
  v_prov_nombre text := nullif(btrim(p_compra ->> 'proveedor_nombre'), '');
  v_prov_activo boolean;
  v_prov_creado boolean := false;
  v_referencia text := nullif(btrim(p_compra ->> 'referencia'), '');
  v_estado_nuevo text := nullif(btrim(p_compra ->> 'estado'), '');
  v_origen_nuevo text := nullif(btrim(p_compra ->> 'origen'), '');
  v_motivo text := nullif(btrim(p_compra ->> 'motivo'), '');
  v_carga boolean;
  v_es_admin boolean;
  v_etapa text;
  v_evento uuid;
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_compra public.compras%rowtype;
  v_existia boolean := false;
  v_compra_id uuid;
  v_antes jsonb;
  v_estado text;
  v_revision integer;
  v_numero text;
  v_l jsonb;
  v_linea_id uuid;
  v_ids jsonb := '[]'::jsonb;
  v_unidades bigint := 0;
  v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('vector2:importar_compra', 0));

  if not v_restringido and v_perfil is not null then
    select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
  end if;

  if v_estado_nuevo is null or v_origen_nuevo is null or v_estado_nuevo not in ('borrador', 'confirmada') then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  v_carga := v_estado_nuevo <> 'borrador';
  if v_carga and v_origen_nuevo <> 'carga_inicial' then
    return jsonb_build_object('ok', false, 'motivo', 'alta_sin_borrador');
  end if;
  if v_carga then
    select exists (
      select 1 from public.perfiles pf where pf.id = v_perfil and pf.activo and pf.rol = 'admin'
    ) into v_es_admin;
    if not coalesce(v_es_admin, false) then
      return jsonb_build_object('ok', false, 'motivo', 'solo_admin');
    end if;
    if v_motivo is null or char_length(v_motivo) > 300 then
      return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
    end if;
  end if;

  if p_compra -> 'lineas' is null
     or jsonb_typeof(p_compra -> 'lineas') <> 'array'
     or jsonb_array_length(p_compra -> 'lineas') = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sin_lineas');
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_compra -> 'lineas') l
    where coalesce(
            (select sum((e ->> 'unidades')::integer) from jsonb_array_elements(l -> 'entregas') e),
            0
          ) <> (l ->> 'unidades')::integer
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'entregas_no_cuadran');
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_compra -> 'lineas') l
    where coalesce(
            (select sum((x ->> 'unidades')::integer) from jsonb_array_elements(l -> 'recepciones') x),
            0
          ) > (l ->> 'unidades')::integer
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'excede_pendiente');
  end if;

  if exists (
    select 1
    from (
      select l ->> 'clave_importacion' as clave
      from jsonb_array_elements(p_compra -> 'lineas') l
      where nullif(l ->> 'clave_importacion', '') is not null
    ) k
    group by k.clave
    having count(*) > 1
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'clave_existente');
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_compra -> 'lineas') l
    join public.compra_lineas cl on cl.clave_importacion = (l ->> 'clave_importacion')
    join public.compras c on c.id = cl.compra_id and c.estado <> 'cancelada'
    where nullif(l ->> 'clave_importacion', '') is not null
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'clave_existente');
  end if;

  if v_prov_id is not null then
    select p.activo into v_prov_activo from public.proveedores p where p.id = v_prov_id;
    if not found then
      return jsonb_build_object('ok', false, 'motivo', 'proveedor_inexistente');
    end if;
  elsif v_prov_nombre is not null then
    select p.id, p.activo into v_prov_id, v_prov_activo
    from public.proveedores p
    where upper(p.nombre) = upper(v_prov_nombre);
  else
    return jsonb_build_object('ok', false, 'motivo', 'proveedor_requerido');
  end if;

  if v_prov_id is not null and not v_prov_activo then
    return jsonb_build_object('ok', false, 'motivo', 'proveedor_inactivo');
  end if;

  if v_prov_id is not null and v_referencia is not null then
    select * into v_compra
    from public.compras c
    where c.proveedor_id = v_prov_id
      and upper(btrim(c.referencia)) = upper(v_referencia)
      and c.estado <> 'cancelada'
    order by c.created_at, c.id
    limit 1
    for update;
    v_existia := found;
    if v_existia and v_compra.cancelada_at is not null then
      return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado');
    end if;
    if v_existia and v_compra.etapa = 'oc_emitida' then
      return jsonb_build_object('ok', false, 'motivo', 'compra_con_oc', 'compra', v_compra.numero);
    end if;
    if v_existia and v_compra.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') then
      return jsonb_build_object('ok', false, 'motivo', 'compra_en_aprobacion', 'compra', v_compra.numero,
        'detalle', jsonb_build_object('etapa', v_compra.etapa));
    end if;
    if v_existia
       and v_restringido
       and (v_compra.estado <> 'borrador' or v_perfil is null or v_compra.perfil_id is distinct from v_perfil) then
      return jsonb_build_object('ok', false, 'motivo', 'compra_no_borrador');
    end if;
  end if;

  if v_prov_id is null then
    insert into public.proveedores (nombre, es_intercompany, perfil_id, usuario_nombre)
    values (v_prov_nombre, coalesce((p_compra ->> 'proveedor_es_intercompany')::boolean, false), v_perfil, v_nombre)
    returning id into v_prov_id;
    v_prov_creado := true;
  end if;

  if v_existia then
    v_compra_id := v_compra.id;
    v_numero := v_compra.numero;
    v_antes := public.compra_foto(v_compra_id);
  else
    insert into public.compras (
      proveedor_id, origen, estado, fecha_compra, referencia, moneda, nota,
      confirmada_at, confirmada_por_id, confirmada_por_nombre,
      perfil_id, usuario_nombre, updated_by_id, updated_by_nombre
    )
    values (
      v_prov_id,
      v_origen_nuevo,
      v_estado_nuevo,
      (p_compra ->> 'fecha_compra')::date,
      v_referencia,
      coalesce(nullif(p_compra ->> 'moneda', ''), 'PEN'),
      nullif(p_compra ->> 'nota', ''),
      case when v_estado_nuevo = 'borrador' then null else now() end,
      case when v_estado_nuevo = 'borrador' then null else v_perfil end,
      case when v_estado_nuevo = 'borrador' then null else v_nombre end,
      v_perfil, v_nombre, v_perfil, v_nombre
    )
    returning id, numero into v_compra_id, v_numero;
    v_antes := null;
  end if;

  for v_l in select value from jsonb_array_elements(p_compra -> 'lineas') loop
    insert into public.compra_lineas (
      compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas,
      unidades, costo_unitario, llegada_periodo, destino, tienda_id, alcance,
      clave_importacion, huella_importacion, nota, avisos
    )
    values (
      v_compra_id,
      coalesce(nullif(v_l ->> 'tipo', ''), 'especifica'),
      nullif(v_l ->> 'genero_mundo_linea_id', '')::uuid,
      nullif(v_l ->> 'equivalencia_id', '')::uuid,
      nullif(v_l ->> 'marca_id', '')::uuid,
      nullif(v_l ->> 'agrupacion_marca_id', '')::uuid,
      coalesce(nullif(v_l ->> 'tallas', ''), 'ambas'),
      (v_l ->> 'unidades')::integer,
      nullif(v_l ->> 'costo_unitario', '')::numeric,
      (select min((e ->> 'periodo')::date) from jsonb_array_elements(v_l -> 'entregas') e),
      coalesce(nullif(v_l ->> 'destino', ''), 'cd'),
      nullif(v_l ->> 'tienda_id', '')::uuid,
      case when jsonb_typeof(v_l -> 'alcance') = 'object' then v_l -> 'alcance' else '{}'::jsonb end,
      nullif(v_l ->> 'clave_importacion', ''),
      nullif(v_l ->> 'huella_importacion', ''),
      nullif(v_l ->> 'nota', ''),
      case when jsonb_typeof(v_l -> 'avisos') = 'array' then v_l -> 'avisos' else '[]'::jsonb end
    )
    returning id into v_linea_id;

    insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen)
    select v_linea_id, (e ->> 'periodo')::date, (e ->> 'unidades')::integer, coalesce(nullif(e ->> 'origen', ''), 'importada')
    from jsonb_array_elements(v_l -> 'entregas') e;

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
    left join public.compra_linea_entregas en
      on en.linea_id = v_linea_id and en.periodo = (r ->> 'entrega_periodo')::date;

    insert into public.compra_linea_recepciones
      (linea_id, recibida_periodo, unidades, fecha_recepcion, origen, perfil_id, usuario_nombre, nota)
    select v_linea_id, (x ->> 'recibida_periodo')::date, (x ->> 'unidades')::integer, (x ->> 'fecha_recepcion')::date,
           'importada', v_perfil, v_nombre, nullif(x ->> 'nota', '')
    from jsonb_array_elements(v_l -> 'recepciones') x;

    v_ids := v_ids || jsonb_build_array(
      jsonb_build_object('clave_importacion', nullif(v_l ->> 'clave_importacion', ''), 'linea_id', v_linea_id)
    );
    v_unidades := v_unidades + (v_l ->> 'unidades')::integer;
    v_n := v_n + 1;
  end loop;

  v_estado := public.compra_recalcular_estado(v_compra_id);

  if v_existia then
    update public.compras
    set revision = revision + 1,
        updated_by_id = v_perfil,
        updated_by_nombre = v_nombre
    where id = v_compra_id
    returning revision into v_revision;
  else
    select c.revision into v_revision from public.compras c where c.id = v_compra_id;
  end if;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    v_compra_id,
    null,
    'importar',
    v_antes,
    public.compra_foto(v_compra_id) || jsonb_build_object('importado', v_ids),
    case when v_carga then v_motivo end,
    left(case when v_carga then 'Carga inicial sin aprobación. ' else '' end
         || format('Importada%s: %s linea(s) nueva(s), %s u', case when v_existia then ' en compra existente' else '' end, v_n, v_unidades),
         300),
    v_perfil,
    v_nombre
  )
  returning id into v_evento;

  select c.etapa into v_etapa from public.compras c where c.id = v_compra_id;
  if not v_existia then
    perform public.compra_registrar_etapa(
      v_compra_id, v_evento, 'importar', null, v_etapa,
      case when v_carga then v_motivo end, false, v_etapa = 'oc_emitida', p_actor);
  end if;

  return jsonb_build_object(
    'ok', true,
    'compra_id', v_compra_id,
    'numero', v_numero,
    'revision', v_revision,
    'estado', v_estado,
    'etapa', v_etapa,
    'creada', not v_existia,
    'proveedor_id', v_prov_id,
    'proveedor_creado', v_prov_creado,
    'lineas', v_ids
  );
end;
$$;

revoke execute on function public.importar_compra(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.importar_compra(jsonb, jsonb) to service_role;

comment on function public.importar_compra(jsonb, jsonb) is
  'M8 0.13.0 + 08b-1 correcciones (0034) + 08h (0054): importa UNA compra en una transaccion bajo un candado consultivo global. estado (borrador o confirmada) y origen son obligatorios (datos_invalidos). La carga inicial (estado confirmada) exige origen carga_inicial (alta_sin_borrador), actor admin activo leido de perfiles (solo_admin) y p_compra.motivo de 1 a 300 (motivo_requerido); nace en oc_emitida con sin_aprobacion y fila importar. Solo agrega lineas a una compra existente en negociacion (compra_con_oc, compra_en_aprobacion). Si el actor es restringido (comprador), solo a su borrador propio (compra_no_borrador). Motivos: datos_invalidos, alta_sin_borrador, solo_admin, motivo_requerido, sin_lineas, entregas_no_cuadran, excede_pendiente, clave_existente, proveedor_requerido, proveedor_inexistente, proveedor_inactivo, saldo_cerrado, compra_con_oc, compra_en_aprobacion, compra_no_borrador. Solo service_role.';

-- 7.7 `reprogramar_compra_suelta` (0050), modo `previa_oc` (§2.9, decisión 294, R-28). Sin `p_plan.modo`: EXACTAMENTE lo de hoy (solo lo
-- vencido de una compra `confirmada`; un borrador responde `no_editable`). Con `p_plan.modo = 'previa_oc'` (otro valor: plan inválido):
--   * la compra tiene que ser `borrador` (cualquiera de las cuatro etapas previas a la OC); si no -> `no_previa_oc`;
--   * regla del borrador propio: un comprador (restringido, o perfil comprador) mueve solo las suyas -> `solo_compra_propia`;
--   * no exige que las entregas estén vencidas (`no_vencida` no aplica); el destino sigue siendo `> k'` (`sigue_vencida`) y no anterior
--     al mes de la compra (`llegada_antes_de_compra`); motivo y causa obligatorios como hoy;
--   * cada entrega del plan mueve su parte suelta ENTERA (lo no asignado a un embarque o paquete, menos lo cerrado dirigido a ella): sin
--     parte suelta -> `sin_suelto`; un plan que mueve otra cantidad es un plan inválido (AG002). Sin movimientos -> `sin_suelto`;
--   * `reparto_sin_vector` solo en las líneas que tenían reparto antes de mover (un lote en borrador puede no tenerlo todavía);
--   * NO toca la etapa: las aprobaciones siguen valiendo. Sube `revision` y deja el evento `reprogramar_suelta` de siempre.
-- La respuesta suma `etapa` y `modo` (`previa_oc` | `vencidas`).
create or replace function public.reprogramar_compra_suelta(p_plan jsonb, p_actor jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre_actor text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_motivo text := nullif(btrim(p_plan ->> 'motivo'), '');
  v_causa text := nullif(btrim(p_plan ->> 'causa'), '');
  v_movs jsonb := case when jsonb_typeof(p_plan -> 'movimientos') = 'array' then p_plan -> 'movimientos' else '[]'::jsonb end;
  v_compra uuid;
  v_c public.compras%rowtype;
  v_per date;
  v_k date;
  v_lineas uuid[];
  v_origen uuid[];
  v_desde text[];
  v_desde_txt text;
  v_total integer;
  v_mm jsonb;
  v_antes jsonb;
  v_estado text;
  v_rev integer;
  v_modo text := nullif(btrim(p_plan ->> 'modo'), '');
  v_previa boolean := false;
  v_restringido boolean := coalesce(p_actor ->> 'restringido', '') = 'true';
  v_con_reparto uuid[];
begin
  begin
    if coalesce(p_plan ->> 'periodo', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
      raise exception 'plan invalido: periodo' using errcode = 'AG002';
    end if;
    if p_plan ? 'k_prima' and nullif(p_plan ->> 'k_prima', '') is not null
       and p_plan ->> 'k_prima' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
      raise exception 'plan invalido: k_prima' using errcode = 'AG002';
    end if;
    if v_causa is not null
       and v_causa not in ('pago', 'produccion', 'naviera', 'aduana', 'transporte', 'cola_conteo', 'programacion', 'correccion', 'otro') then
      raise exception 'plan invalido: causa fuera del catalogo' using errcode = 'AG002';
    end if;
    if v_modo is not null and v_modo <> 'previa_oc' then
      raise exception 'plan invalido: modo' using errcode = 'AG002';
    end if;
    v_previa := v_modo is not null;
    v_per := ((p_plan ->> 'periodo') || '-01')::date;
    v_compra := nullif(p_plan ->> 'compra_id', '')::uuid;

    select * into v_c from public.compras where id = v_compra for update;
    if not found then
      raise exception 'no_encontrada' using errcode = 'AG001';
    end if;
    if v_c.revision is distinct from nullif(p_plan ->> 'revision', '')::integer then
      raise exception 'compra_cambio' using errcode = 'AG001';
    end if;
    if v_previa then
      if v_c.estado <> 'borrador' then
        raise exception 'no_previa_oc' using errcode = 'AG001';
      end if;
      if not v_restringido and v_perfil is not null then
        select exists (select 1 from public.perfiles pf where pf.id = v_perfil and pf.rol = 'comprador') into v_restringido;
      end if;
      if v_restringido and (v_perfil is null or v_c.perfil_id is distinct from v_perfil) then
        raise exception 'solo_compra_propia' using errcode = 'AG001';
      end if;
    elsif v_c.estado <> 'confirmada' then
      raise exception 'no_editable' using errcode = 'AG001';
    end if;

    v_k := public.flujo_k_prima();
    if v_k is null
       or (nullif(p_plan ->> 'k_prima', '') is not null and ((p_plan ->> 'k_prima') || '-01')::date <> v_k) then
      raise exception 'periodo_cambio' using errcode = 'AG001';
    end if;
    if v_per <= v_k then
      raise exception 'sigue_vencida' using errcode = 'AG001';
    end if;
    if v_per < date_trunc('month', v_c.fecha_compra)::date then
      raise exception 'llegada_antes_de_compra' using errcode = 'AG001';
    end if;
    if v_motivo is null or char_length(v_motivo) > 300 then
      raise exception 'motivo_requerido' using errcode = 'AG001';
    end if;
    if v_causa is null then
      raise exception 'causa_requerida' using errcode = 'AG001';
    end if;
    if jsonb_array_length(v_movs) = 0 then
      raise exception '%', case when v_previa then 'sin_suelto' else 'sin_vencido' end using errcode = 'AG001';
    end if;

    if exists (
      select 1 from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer)
      where m.linea_id is null or m.entrega_id is null or m.unidades is null or m.unidades <= 0
    ) then
      raise exception 'plan invalido: movimiento mal formado' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid)
      left join public.compra_lineas l on l.id = m.linea_id
      left join public.compra_linea_entregas e on e.id = m.entrega_id
      where l.id is null or l.compra_id <> v_compra or not l.activo or e.id is null or e.linea_id <> l.id
    ) then
      raise exception 'no_pertenece' using errcode = 'AG001';
    end if;
    if not v_previa and exists (
      select 1
      from jsonb_to_recordset(v_movs) as m(entrega_id uuid)
      join public.compra_linea_entregas e on e.id = m.entrega_id
      where e.periodo > v_k
    ) then
      raise exception 'no_vencida' using errcode = 'AG001';
    end if;
    if v_previa and exists (
      select 1
      from (select distinct m.entrega_id from jsonb_to_recordset(v_movs) as m(entrega_id uuid)) d
      join public.compra_linea_entregas e on e.id = d.entrega_id
      where e.unidades
            - coalesce((select sum(a.unidades) from public.compra_entrega_asignaciones a where a.entrega_id = e.id), 0)
            - coalesce((select sum(cr.unidades) from public.compra_linea_recepciones cr
                         where cr.entrega_id = e.id and cr.asignacion_id is null), 0) <= 0
    ) then
      raise exception 'sin_suelto' using errcode = 'AG001';
    end if;
    if v_previa and exists (
      select 1
      from (
        select m.entrega_id, sum(m.unidades) as u
        from jsonb_to_recordset(v_movs) as m(entrega_id uuid, unidades integer)
        group by m.entrega_id
      ) s
      join public.compra_linea_entregas e on e.id = s.entrega_id
      where s.u <> e.unidades
                   - coalesce((select sum(a.unidades) from public.compra_entrega_asignaciones a where a.entrega_id = e.id), 0)
                   - coalesce((select sum(cr.unidades) from public.compra_linea_recepciones cr
                                where cr.entrega_id = e.id and cr.asignacion_id is null), 0)
    ) then
      raise exception 'plan invalido: el modo previa_oc mueve la parte suelta entera de cada entrega' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from (
        select m.linea_id, sum(m.unidades) as u
        from jsonb_to_recordset(v_movs) as m(linea_id uuid, unidades integer)
        group by m.linea_id
      ) s
      join public.compra_lineas l on l.id = s.linea_id
      where s.u > l.unidades - l.unidades_recibidas - l.unidades_canceladas
    ) then
      raise exception 'excede_entrega' using errcode = 'AG001';
    end if;

    select array_agg(distinct m.linea_id), array_agg(distinct m.entrega_id), sum(m.unidades)::integer
      into v_lineas, v_origen, v_total
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer);
    select array_agg(distinct to_char(e.periodo, 'YYYY-MM') order by to_char(e.periodo, 'YYYY-MM'))
      into v_desde
      from public.compra_linea_entregas e
     where e.id = any (v_origen);

    select coalesce(jsonb_agg(jsonb_build_object(
             'asignacion_id', null,
             'entrega_id', m.entrega_id,
             'linea_id', m.linea_id,
             'compra_id', v_compra,
             'unidades', m.unidades,
             'destino', jsonb_build_object('periodo', p_plan ->> 'periodo', 'embarque_id', null, 'paquete_id', null))), '[]'::jsonb)
      into v_mm
      from jsonb_to_recordset(v_movs) as m(linea_id uuid, entrega_id uuid, unidades integer);

    v_antes := public.compra_foto(v_compra) || public.compra_foto_entregas(v_compra);

    select array_agg(distinct rp.linea_id) into v_con_reparto
      from public.compra_linea_repartos rp
     where rp.linea_id = any (v_lineas);

    perform public.agrupador_mover_entregas(v_mm, coalesce(p_plan -> 'repartos', '[]'::jsonb), p_actor);

    if exists (
      select 1
      from jsonb_to_recordset(coalesce(p_plan -> 'entregas', '[]'::jsonb)) as x(linea_id uuid, periodo text, unidades integer)
      where coalesce(
              (select e.unidades from public.compra_linea_entregas e
                where e.linea_id = x.linea_id and e.periodo = (left(x.periodo, 7) || '-01')::date),
              0
            ) <> x.unidades
    ) then
      raise exception 'plan inconsistente: las entregas que dejo la base no coinciden con el plan' using errcode = 'AG002';
    end if;
    if exists (
      select 1
      from public.compra_linea_entregas e
      join public.compra_lineas l on l.id = e.linea_id
      where l.id = any (v_lineas)
        and l.tipo <> 'especifica'
        and (e.periodo = v_per or e.id = any (v_origen))
        and (not v_previa or l.id = any (coalesce(v_con_reparto, '{}'::uuid[])))
        and coalesce((select sum(r.unidades) from public.compra_linea_repartos r where r.entrega_id = e.id), 0) <> e.unidades
    ) then
      raise exception 'reparto_sin_vector' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from public.compra_lineas l
      where l.id = any (v_lineas)
        and coalesce((select sum(e.unidades) from public.compra_linea_entregas e where e.linea_id = l.id), 0) <> l.unidades
    ) then
      raise exception 'invariante I3: la suma de las entregas ya no es la de la linea' using errcode = 'AG002';
    end if;
    if exists (
      select 1 from public.compra_lineas l
      where l.id = any (v_lineas)
        and (select count(*) from public.compra_linea_entregas e where e.linea_id = l.id) > 24
    ) then
      raise exception 'max_entregas' using errcode = 'AG001';
    end if;

    v_estado := public.compra_recalcular_estado(v_compra);
    update public.compras
       set revision = revision + 1, updated_by_id = v_perfil, updated_by_nombre = v_nombre_actor
     where id = v_compra
     returning revision into v_rev;

    select string_agg(public.compra_mes_corto((d || '-01')::date), ', ' order by d) into v_desde_txt from unnest(v_desde) d;
    if position(', ' in v_desde_txt) > 0 then
      v_desde_txt := regexp_replace(v_desde_txt, ', ([^,]*)$', ' y \1');
    end if;

    insert into public.compra_eventos (compra_id, linea_id, accion, antes, despues, motivo, causa, resumen, perfil_id, usuario_nombre)
    values (
      v_compra,
      case when cardinality(v_lineas) = 1 then v_lineas[1] else null end,
      'reprogramar_suelta',
      v_antes,
      public.compra_foto(v_compra) || public.compra_foto_entregas(v_compra),
      left(v_motivo, 300),
      v_causa,
      left(coalesce(nullif(btrim(p_plan ->> 'resumen'), ''),
                    format('%s → %s (%s u)', v_desde_txt, public.compra_mes_corto(v_per), v_total)), 300),
      v_perfil,
      v_nombre_actor
    );

    return jsonb_build_object(
      'ok', true, 'compra_id', v_compra, 'numero', v_c.numero, 'revision', v_rev, 'estado', v_estado, 'etapa', v_c.etapa,
      'modo', coalesce(v_modo, 'vencidas'),
      'desde', to_jsonb(v_desde), 'hacia', p_plan ->> 'periodo', 'unidades', v_total
    );
  exception
    when sqlstate 'AG001' then
      return jsonb_build_object('ok', false, 'motivo', sqlerrm);
  end;
end;
$$;

revoke execute on function public.reprogramar_compra_suelta(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.reprogramar_compra_suelta(jsonb, jsonb) to service_role;

comment on function public.reprogramar_compra_suelta(jsonb, jsonb) is
  'M8 08e + 08h (0054): sin modo, reprograma una compra confirmada sin embarque: mueve sus partes sueltas vencidas (entregas <= k prima) a un mes posterior a k prima con agrupador_mover_entregas. Con p_plan.modo = previa_oc, mueve la parte suelta entera de las entregas del plan (vencidas o no) de una compra borrador antes de la OC, con la regla del borrador propio, sin tocar la etapa. Bloquea la compra y compara revision. Motivos: no_encontrada, compra_cambio, no_editable, no_previa_oc, solo_compra_propia, periodo_cambio, sigue_vencida, llegada_antes_de_compra, motivo_requerido, causa_requerida, sin_vencido, sin_suelto, no_pertenece, no_vencida, excede_entrega, reparto_sin_vector, max_entregas. Recalcula, sube revision y deja el evento reprogramar_suelta con motivo y causa. Todo rechazo deshace lo escrito. Solo service_role.';

-- 7.8 `cambiar_etapa_compra` (nueva, §2.7, §3.1, R-2 y R-6 a R-13, R-19, R-29). Acciones y transiciones:
--   proponer     negociacion -> propuesta          (≥ 1 línea activa: `sin_lineas`; ninguna entrega activa en un mes ≤ k': `llegada_vencida`
--                                                   con `detalle = { k_prima, entregas: [{ linea_id, periodo }] }`)
--   aprobar_jpa  propuesta -> aprobacion_jpa
--   aprobar_sa   aprobacion_jpa -> aprobacion_sa    (cuatro ojos: no quien aprobó JPA en la ronda vigente, tampoco en sustitución)
--   devolver     propuesta | aprobacion_jpa | aprobacion_sa -> negociacion   (motivo; reinicia la ronda, R-6)
--   desestimar   cualquier etapa pre-OC -> desestimada (estado cancelada, cancelada_*, motivo_cancelacion = motivo cortado a 200)
-- Lo demás -> `transicion_invalida` con `detalle = { etapa, accion }` (saltar pasos, devolver desde negociación, mover una desestimada o
-- una OC emitida). Una acción fuera del catálogo, o `sustitucion` en una acción que no es aprobar -> `datos_invalidos`.
-- Permisos (§3.1), con el perfil LEÍDO DE `perfiles` bajo candado (nunca el rol del cuerpo); perfil inexistente o inactivo -> `sin_permiso`
-- (o `aprobador_inactivo` si está designado para el paso de la acción):
--   * gestores = admin, planner y gerente_compras (0053): proponen, devuelven y desestiman cualquiera.
--   * comprador: propone, devuelve y desestima solo las suyas (`compras.perfil_id`) -> `solo_compra_propia`; si es aprobador designado
--     y desestima una ajena -> `sin_permiso` (R-29: la designación no da desestimar, decisión 292).
--   * aprobar_jpa / aprobar_sa: solo un designado del paso (`no_es_aprobador`), o el admin con `sustitucion = true` y motivo
--     (`en_sustitucion = true` si no está designado); otro rol con `sustitucion` -> `sin_permiso`.
--   * devolver: además, el designado del paso PENDIENTE (JPA en propuesta, SA en aprobacion_jpa).
--   * El creador puede aprobar si es el designado: los cuatro ojos se exigen solo entre JPA y SA (pregunta 9).
-- Motivo obligatorio (1 a 300) en devolver, desestimar y toda sustitución -> `motivo_requerido`. Bloquea la compra (`for update`),
-- compara revision (`compra_cambio`: de dos aprobaciones simultáneas una gana, R-13), escribe, sube revision y `updated_by_*`, deja UN
-- evento `cambiar_etapa` (resumen legible: «Aprobada como JPA por …», «Devuelta a negociación por …: motivo») y la fila del historial con
-- el id del evento. Respuesta: `{ ok, compra_id, numero, revision, etapa, etapa_anterior, estado, en_sustitucion }`.
create or replace function public.cambiar_etapa_compra(
  p_compra uuid,
  p_revision integer,
  p_accion text,
  p_motivo text,
  p_sustitucion boolean,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_accion text := nullif(btrim(p_accion), '');
  v_motivo text := nullif(btrim(p_motivo), '');
  v_sust boolean := coalesce(p_sustitucion, false);
  v_pf public.perfiles%rowtype;
  v_c public.compras%rowtype;
  v_hacia text;
  v_paso text;
  v_gestor boolean;
  v_propia boolean;
  v_designado boolean := false;
  v_en_sust boolean := false;
  v_jpa uuid;
  v_k date;
  v_vencidas jsonb;
  v_antes jsonb;
  v_revision integer;
  v_evento uuid;
  v_quien text;
  v_resumen text;
begin
  if v_accion is null or v_accion not in ('proponer', 'aprobar_jpa', 'aprobar_sa', 'devolver', 'desestimar') then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.revision is distinct from p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;

  v_hacia := case
    when v_accion = 'proponer' and v_c.etapa = 'negociacion' then 'propuesta'
    when v_accion = 'aprobar_jpa' and v_c.etapa = 'propuesta' then 'aprobacion_jpa'
    when v_accion = 'aprobar_sa' and v_c.etapa = 'aprobacion_jpa' then 'aprobacion_sa'
    when v_accion = 'devolver' and v_c.etapa in ('propuesta', 'aprobacion_jpa', 'aprobacion_sa') then 'negociacion'
    when v_accion = 'desestimar' and v_c.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') then 'desestimada'
  end;
  if v_hacia is null or v_c.estado <> 'borrador' then
    return jsonb_build_object('ok', false, 'motivo', 'transicion_invalida',
      'detalle', jsonb_build_object('etapa', v_c.etapa, 'accion', v_accion));
  end if;

  v_paso := case
    when v_accion = 'aprobar_jpa' then 'jpa'
    when v_accion = 'aprobar_sa' then 'sa'
    when v_accion = 'devolver' and v_c.etapa = 'propuesta' then 'jpa'
    when v_accion = 'devolver' and v_c.etapa = 'aprobacion_jpa' then 'sa'
  end;
  if v_perfil is not null then
    select * into v_pf from public.perfiles where id = v_perfil;
    if v_paso is not null then
      select exists (
        select 1 from public.compra_aprobadores a where a.paso = v_paso and a.perfil_id = v_perfil
      ) into v_designado;
    end if;
  end if;
  if v_pf.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
  if not v_pf.activo then
    return jsonb_build_object('ok', false, 'motivo', case when v_designado then 'aprobador_inactivo' else 'sin_permiso' end);
  end if;

  v_gestor := v_pf.rol in ('admin', 'planner', 'gerente_compras');
  v_propia := coalesce(v_c.perfil_id = v_perfil, false);

  if v_sust and v_pf.rol <> 'admin' then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;
  if v_sust and v_accion not in ('aprobar_jpa', 'aprobar_sa') then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  if v_accion in ('proponer', 'desestimar') then
    if not v_gestor and not v_propia then
      if v_accion = 'desestimar'
         and exists (select 1 from public.compra_aprobadores a where a.perfil_id = v_perfil) then
        return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
      end if;
      return jsonb_build_object('ok', false, 'motivo', case when v_pf.rol = 'comprador' then 'solo_compra_propia' else 'sin_permiso' end);
    end if;
  elsif v_accion = 'devolver' then
    if not (v_gestor or v_propia or v_designado) then
      return jsonb_build_object('ok', false, 'motivo', case when v_pf.rol = 'comprador' then 'solo_compra_propia' else 'sin_permiso' end);
    end if;
  else
    if v_designado then
      v_en_sust := false;
    elsif v_sust then
      v_en_sust := true;
    else
      return jsonb_build_object('ok', false, 'motivo', 'no_es_aprobador');
    end if;
    if v_accion = 'aprobar_sa' then
      select x.perfil_id into v_jpa
        from public.compra_etapa_cambios x
       where x.compra_id = p_compra and x.accion = 'aprobar_jpa'
       order by x.revision desc, x.created_at desc
       limit 1;
      if v_jpa is not null and v_jpa = v_perfil then
        return jsonb_build_object('ok', false, 'motivo', 'mismo_aprobador');
      end if;
    end if;
  end if;

  if (v_accion in ('devolver', 'desestimar') or v_sust) and v_motivo is null then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;
  if v_motivo is not null and char_length(v_motivo) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  if v_accion = 'proponer' then
    if not exists (select 1 from public.compra_lineas l where l.compra_id = p_compra and l.activo) then
      return jsonb_build_object('ok', false, 'motivo', 'sin_lineas');
    end if;
    v_k := public.flujo_k_prima();
    if v_k is not null then
      select jsonb_agg(jsonb_build_object('linea_id', l.id, 'periodo', to_char(e.periodo, 'YYYY-MM')) order by e.periodo, l.id)
        into v_vencidas
        from public.compra_lineas l
        join public.compra_linea_entregas e on e.linea_id = l.id
       where l.compra_id = p_compra
         and l.activo
         and e.activo
         and e.periodo <= v_k;
      if v_vencidas is not null then
        return jsonb_build_object('ok', false, 'motivo', 'llegada_vencida',
          'detalle', jsonb_build_object('k_prima', to_char(v_k, 'YYYY-MM'), 'entregas', v_vencidas));
      end if;
    end if;
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  if v_accion = 'desestimar' then
    update public.compras
       set estado = 'cancelada',
           cancelada_at = now(),
           cancelada_por_id = v_perfil,
           cancelada_por_nombre = v_nombre,
           motivo_cancelacion = left(v_motivo, 200),
           revision = revision + 1,
           updated_by_id = v_perfil,
           updated_by_nombre = v_nombre
     where id = p_compra
     returning revision into v_revision;
  else
    update public.compras
       set etapa = v_hacia,
           etapa_desde = now(),
           revision = revision + 1,
           updated_by_id = v_perfil,
           updated_by_nombre = v_nombre
     where id = p_compra
     returning revision into v_revision;
  end if;

  v_quien := coalesce(v_nombre, nullif(btrim(v_pf.nombre), ''), v_pf.email);
  v_resumen := case v_accion
    when 'proponer' then 'Enviada a aprobación por ' || v_quien
    when 'aprobar_jpa' then 'Aprobada como JPA por ' || v_quien || case when v_en_sust then ' (en sustitución)' else '' end
    when 'aprobar_sa' then 'Aprobada como SA por ' || v_quien || case when v_en_sust then ' (en sustitución)' else '' end
    when 'devolver' then 'Devuelta a negociación por ' || v_quien || ': ' || v_motivo
    else 'Desestimada por ' || v_quien || ': ' || v_motivo
  end;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'cambiar_etapa',
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    v_motivo,
    left(v_resumen, 300),
    v_perfil,
    v_nombre
  )
  returning id into v_evento;

  perform public.compra_registrar_etapa(p_compra, v_evento, v_accion, v_c.etapa, v_hacia, v_motivo, v_en_sust, false, p_actor);

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'etapa', v_hacia,
    'etapa_anterior', v_c.etapa,
    'estado', case when v_accion = 'desestimar' then 'cancelada' else 'borrador' end,
    'en_sustitucion', v_en_sust
  );
end;
$$;

revoke execute on function public.cambiar_etapa_compra(uuid, integer, text, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.cambiar_etapa_compra(uuid, integer, text, text, boolean, jsonb) to service_role;

comment on function public.cambiar_etapa_compra(uuid, integer, text, text, boolean, jsonb) is
  'M8 08h (0054): mueve la etapa de una compra antes de la OC (proponer, aprobar_jpa, aprobar_sa, devolver, desestimar) con los permisos de la ficha 08h 3.1 leidos de perfiles y compra_aprobadores bajo candado, cuatro ojos entre JPA y SA, sustitucion solo del admin con motivo. Deja el evento cambiar_etapa y la fila de compra_etapa_cambios. Motivos: datos_invalidos, no_encontrada, compra_cambio, transicion_invalida (detalle.etapa, detalle.accion), sin_permiso, solo_compra_propia, no_es_aprobador, aprobador_inactivo, mismo_aprobador, motivo_requerido, sin_lineas, llegada_vencida (detalle.k_prima, detalle.entregas). Solo service_role.';

-- ===========================================================================================================================================
-- 7.9 Agregado SA por correo (ficha 08h §12, decisiones 363 a 372; desvío (h)). Ninguna función SQL llama a la red: el correo lo envía el
-- servidor por el servicio transaccional DESPUÉS de que `cambiar_etapa_compra` confirmó `aprobar_jpa`, fuera de esta transacción
-- (§12.4.1). `cambiar_etapa_compra`, `confirmar_compra` y el trigger de coherencia no cambian.
-- ===========================================================================================================================================
-- 7.9.0 `reservar_envio_correo_sa(p_compra, p_revision, p_canal, p_actor)` (agregado §12, desvío (h); R-40, R-41; hallazgos B1 de
-- seguridad y n.º 2 de QA). FRENO ATÓMICO del envío por el servicio: el servidor la llama ANTES de entregar el correo al proveedor y solo
-- envía si responde `ok`; con el resultado, `registrar_envio_correo_sa` cierra la reserva (`p_detalle.intento`). El envío queda fuera de
-- las dos transacciones.
--   Candado: `pg_advisory_xact_lock(hashtextextended('vector2:correo_sa:' || compra, 0))`, por compra. Dos reservas a la vez (dos «Enviar
--   ahora», o el automático cruzado con un reenvío) se ponen en fila: la segunda entra cuando la primera confirmó y ve su fila `enviando`.
--   Además `for share` de la compra (no la escribe): una reserva no se cruza con un cambio de etapa a medias.
--   p_canal    `automatico` (al aprobar JPA) o `reenvio` («Enviar ahora» / «Reenviar a SA»). Los declarados (mailto, copiar) no reservan.
--   Comprobaciones, en orden (las mismas reglas de quién que `registrar_envio_correo_sa`):
--     `datos_invalidos` (canal fuera de catálogo, compra o revisión nulas), `no_encontrada`, `no_espera_sa` (la compra no está en
--     `aprobacion_jpa` con `borrador`; `detalle.etapa`), `compra_cambio` (solo reenvío: la revisión no es la vigente), `sin_permiso`
--     (automático: el perfil de la ÚLTIMA fila `aprobar_jpa` y con su revisión, sea cual sea su rol; reenvío: admin, planner o gerente de
--     compras ACTIVOS, leídos de `perfiles`), `sin_sa_externo` (ningún SA externo activo: no hay a quién escribir),
--     `reenvio_muy_seguido` (otro intento `enviando` o `enviado` de la RONDA VIGENTE, `created_at ≥ etapa_desde`, en los últimos 10
--     minutos; `detalle.desde` y `detalle.hasta`; un `fallido` no frena, R-41) y `demasiados_fallos` (5 o más intentos `fallido` de la
--     compra en la última hora, de cualquier ronda: no se martilla al proveedor; `detalle.fallos` y `detalle.hasta`).
--   Respuesta: `{ ok, intento_id, compra_id, numero, revision (la vigente), canal }`.
create or replace function public.reservar_envio_correo_sa(
  p_compra uuid,
  p_revision integer,
  p_canal text,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_canal text := nullif(btrim(p_canal), '');
  v_c public.compras%rowtype;
  v_pf public.perfiles%rowtype;
  v_jpa_perfil uuid;
  v_jpa_revision integer;
  v_ultimo timestamptz;
  v_fallos integer;
  v_desde_fallos timestamptz;
  v_id uuid;
begin
  if p_compra is null or p_revision is null or p_revision < 0 or v_canal is null or v_canal not in ('automatico', 'reenvio') then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('vector2:correo_sa:' || p_compra::text, 0));

  select * into v_c from public.compras where id = p_compra for share;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.etapa is distinct from 'aprobacion_jpa' or v_c.estado is distinct from 'borrador' then
    return jsonb_build_object('ok', false, 'motivo', 'no_espera_sa', 'detalle', jsonb_build_object('etapa', v_c.etapa));
  end if;
  if v_canal = 'reenvio' and v_c.revision is distinct from p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;

  if v_perfil is not null then
    select * into v_pf from public.perfiles where id = v_perfil;
  end if;
  if v_canal = 'automatico' then
    select x.perfil_id, x.revision into v_jpa_perfil, v_jpa_revision
      from public.compra_etapa_cambios x
     where x.compra_id = p_compra and x.accion = 'aprobar_jpa'
     order by x.revision desc, x.created_at desc
     limit 1;
    if v_pf.id is null or v_jpa_perfil is distinct from v_pf.id or v_jpa_revision is distinct from p_revision then
      return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
    end if;
  elsif v_pf.id is null or not v_pf.activo or v_pf.rol not in ('admin', 'planner', 'gerente_compras') then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  if not exists (select 1 from public.compra_aprobadores a where a.paso = 'sa' and a.perfil_id is null and a.activo) then
    return jsonb_build_object('ok', false, 'motivo', 'sin_sa_externo');
  end if;

  select max(i.created_at) into v_ultimo
    from public.compra_correo_sa_intentos i
   where i.compra_id = p_compra
     and i.estado in ('enviando', 'enviado')
     and i.created_at >= v_c.etapa_desde
     and i.created_at > now() - interval '10 minutes';
  if v_ultimo is not null then
    return jsonb_build_object('ok', false, 'motivo', 'reenvio_muy_seguido',
      'detalle', jsonb_build_object('desde', v_ultimo, 'hasta', v_ultimo + interval '10 minutes'));
  end if;

  select count(*), min(i.created_at) into v_fallos, v_desde_fallos
    from public.compra_correo_sa_intentos i
   where i.compra_id = p_compra
     and i.estado = 'fallido'
     and i.created_at > now() - interval '1 hour';
  if v_fallos >= 5 then
    return jsonb_build_object('ok', false, 'motivo', 'demasiados_fallos',
      'detalle', jsonb_build_object('fallos', v_fallos, 'hasta', v_desde_fallos + interval '1 hour'));
  end if;

  insert into public.compra_correo_sa_intentos (compra_id, canal, revision, perfil_id)
  values (p_compra, v_canal, p_revision, v_perfil)
  returning id into v_id;

  return jsonb_build_object(
    'ok', true,
    'intento_id', v_id,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_c.revision,
    'canal', v_canal
  );
end;
$$;

revoke execute on function public.reservar_envio_correo_sa(uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.reservar_envio_correo_sa(uuid, integer, text, jsonb) to service_role;

comment on function public.reservar_envio_correo_sa(uuid, integer, text, jsonb) is
  'M8 08h (0054, agregado 12): reserva UN intento de envio del correo a SA por el servicio (automatico o reenvio) ANTES de llamar al proveedor, bajo pg_advisory_xact_lock por compra: freno de 10 minutos (otro intento enviando o enviado de la ronda) y tope de 5 fallidos por compra y hora. Mismas reglas de quien que registrar_envio_correo_sa. Motivos: datos_invalidos, no_encontrada, no_espera_sa (detalle.etapa), compra_cambio (reenvio), sin_permiso, sin_sa_externo, reenvio_muy_seguido (detalle.desde, hasta), demasiados_fallos (detalle.fallos, hasta). Responde intento_id, que registrar_envio_correo_sa exige y cierra. Solo service_role.';

-- 7.9.1 `registrar_envio_correo_sa(p_compra, p_revision, p_detalle, p_actor)` (§12.3.5 y §12.3.6, decisión 367, R-35, R-40, R-41). Deja
-- UN evento `enviar_sa_correo` en `compra_eventos` por intento. NO sube `revision`, NO toca `compras` (ni `updated_at` ni «Modificado
-- por») y no cambia la etapa ni escribe `compra_etapa_cambios`: mismo criterio que `editar_oc_compra`. `antes` = nulo.
--   `p_detalle` (las claves desconocidas se DESCARTAN; una clave conocida mal formada -> `datos_invalidos`):
--     canal      automatico | reenvio (por el servicio) | mailto | copiar (declarados por una persona)
--     resultado  enviado | fallido (solo automatico y reenvio) | declarado (solo mailto y copiar)
--     formato    texto de 1 a 20 («SA-1»)
--     para       NOMBRES de los SA externos (1 a 20 textos de 1 a 200, recortados). Obligatorio
--     cc         NOMBRES en copia (0 a 20, mismas reglas). Opcional
--     error      { codigo (a-z y _, 1 a 40), detalle (opcional) }: obligatorio si fallido, descartado si no
--     mensaje_id id del proveedor (1 a 200): obligatorio si enviado, descartado si no
--     lineas     entero ≥ 0; total { unidades: número, costo: número o nulo, moneda: texto de 1 a 10 o nulo }; huella (sha256 en hex,
--                64 caracteres). Opcionales
--     intento    id de la reserva de `reservar_envio_correo_sa` (§7.9.0): OBLIGATORIO en `automatico` y `reenvio` (`datos_invalidos` si
--                falta o no es un uuid), descartado en los declarados. Tiene que ser un intento `enviando` de ESTA compra, con el mismo
--                canal, la misma revisión y el mismo perfil (si no -> `intento_invalido`); la función lo CIERRA (`enviado` o `fallido`,
--                `cerrado_at`, `evento_id`) en la misma transacción que el evento, y lo guarda en `despues.intento`.
--   SIN CUERPO NI CORREOS EN EL REGISTRO (B1): `para` y `cc` rechazan cualquier texto con «@» (`datos_invalidos`), y del `detalle` del
--   error del proveedor se tacha todo lo que parezca un correo («[correo]») antes de cortarlo a 200. No hay ninguna clave de texto libre
--   más. El `resumen` lo arma la función (nunca viene del cuerpo).
--   Canales `automatico` y `reenvio`: registran un HECHO YA OCURRIDO (el servicio ya envió o falló), así que no comparan la revisión ni
--   la etapa: `p_revision` es la que se envió (solo se exige que no sea mayor que la vigente). Canales `mailto` y `copiar`: exigen la
--   revisión vigente (`compra_cambio`) y etapa `aprobacion_jpa` con `borrador` (`no_espera_sa`, con `detalle.etapa`).
--   Quién (perfil LEÍDO de `perfiles`, nunca el rol del cuerpo): `automatico`, el perfil de la ÚLTIMA fila `aprobar_jpa` de la compra
--   (quien acaba de aprobar, sea cual sea su rol, también comprador) y con `p_revision` = la revisión de esa fila (lo que se envía al
--   aprobar es la revisión que dejó la aprobación); los demás canales, admin, planner o gerente de compras ACTIVOS. Si no -> `sin_permiso`.
--   Los declarados exigen además un SA externo activo (`sin_sa_externo`, R-35): sin él no hubo a quién escribir. Los del servicio no,
--   porque el hecho ya ocurrió.
--   Candado: `for share` de la compra (la función no la escribe). Basta para que un declarado no se cruce con un cambio de etapa: espera
--   a que la otra transacción termine y entonces compara la revisión y la etapa ya confirmadas; dos envíos no se bloquean entre sí.
--   Motivos, en orden: `datos_invalidos`, `no_encontrada`, `compra_cambio` y `no_espera_sa` (solo declarados), `sin_permiso`,
--   `sin_sa_externo` (solo declarados), `intento_invalido` (solo los del servicio). Error codigo `preparacion` (agregado): el servidor no
--   pudo armar el correo tras reservar (lectura de la compra o de los destinatarios) y lo registra igual como `fallido`. Respuesta: `{ ok, compra_id, numero, evento_id, revision (la vigente), revision_enviada, canal,
--   resultado }`.
create or replace function public.registrar_envio_correo_sa(
  p_compra uuid,
  p_revision integer,
  p_detalle jsonb,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_canal text;
  v_resultado text;
  v_formato text;
  v_para jsonb;
  v_cc jsonb;
  v_error jsonb;
  v_error_detalle text;
  v_mensaje_id text;
  v_lineas jsonb;
  v_total jsonb;
  v_huella text;
  v_intento uuid;
  v_int public.compra_correo_sa_intentos%rowtype;
  v_declarado boolean;
  v_c public.compras%rowtype;
  v_pf public.perfiles%rowtype;
  v_jpa_perfil uuid;
  v_jpa_revision integer;
  v_despues jsonb;
  v_quien text;
  v_para_txt text;
  v_cc_txt text;
  v_etiqueta text;
  v_resumen text;
  v_evento uuid;
begin
  if p_detalle is null or jsonb_typeof(p_detalle) <> 'object' or p_revision is null or p_revision < 0 then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  v_canal := case when jsonb_typeof(p_detalle -> 'canal') = 'string' then p_detalle ->> 'canal' end;
  v_resultado := case when jsonb_typeof(p_detalle -> 'resultado') = 'string' then p_detalle ->> 'resultado' end;
  v_formato := case when jsonb_typeof(p_detalle -> 'formato') = 'string' then nullif(btrim(p_detalle ->> 'formato'), '') end;
  if v_canal is null or v_canal not in ('automatico', 'reenvio', 'mailto', 'copiar')
     or v_resultado is null
     or not ((v_canal in ('automatico', 'reenvio') and v_resultado in ('enviado', 'fallido'))
          or (v_canal in ('mailto', 'copiar') and v_resultado = 'declarado'))
     or v_formato is null or char_length(v_formato) > 20 then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  v_declarado := v_canal in ('mailto', 'copiar');
  if not v_declarado then
    if jsonb_typeof(p_detalle -> 'intento') is distinct from 'string'
       or (p_detalle ->> 'intento') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
    v_intento := (p_detalle ->> 'intento')::uuid;
  end if;

  v_para := p_detalle -> 'para';
  v_cc := coalesce(nullif(p_detalle -> 'cc', 'null'::jsonb), '[]'::jsonb);
  if jsonb_typeof(v_para) is distinct from 'array' or jsonb_typeof(v_cc) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  if jsonb_array_length(v_para) not between 1 and 20 or jsonb_array_length(v_cc) > 20
     or exists (
          select 1 from jsonb_array_elements(v_para || v_cc) e
           where jsonb_typeof(e) <> 'string'
              or char_length(btrim(e #>> '{}')) not between 1 and 200
              or position('@' in e #>> '{}') > 0) then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  select coalesce(jsonb_agg(to_jsonb(btrim(e #>> '{}')) order by o), '[]'::jsonb) into v_para
    from jsonb_array_elements(v_para) with ordinality t(e, o);
  select coalesce(jsonb_agg(to_jsonb(btrim(e #>> '{}')) order by o), '[]'::jsonb) into v_cc
    from jsonb_array_elements(v_cc) with ordinality t(e, o);

  if v_resultado = 'fallido' then
    if jsonb_typeof(p_detalle -> 'error') is distinct from 'object'
       or jsonb_typeof(p_detalle -> 'error' -> 'codigo') is distinct from 'string'
       or (p_detalle -> 'error' ->> 'codigo') !~ '^[a-z_]{1,40}$'
       or coalesce(jsonb_typeof(p_detalle -> 'error' -> 'detalle'), 'null') not in ('string', 'null') then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
    v_error_detalle := left(nullif(btrim(regexp_replace(p_detalle -> 'error' ->> 'detalle',
                                                          '[^[:space:]<>"'',;:()]+@[^[:space:]<>"'',;:()]+', '[correo]', 'g')), ''), 200);
    v_error := jsonb_build_object('codigo', p_detalle -> 'error' ->> 'codigo')
               || case when v_error_detalle is not null then jsonb_build_object('detalle', v_error_detalle) else '{}'::jsonb end;
  end if;

  if v_resultado = 'enviado' then
    v_mensaje_id := case when jsonb_typeof(p_detalle -> 'mensaje_id') = 'string' then nullif(btrim(p_detalle ->> 'mensaje_id'), '') end;
    if v_mensaje_id is null or char_length(v_mensaje_id) > 200 then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
  end if;

  if coalesce(p_detalle -> 'lineas', 'null'::jsonb) <> 'null'::jsonb then
    if jsonb_typeof(p_detalle -> 'lineas') <> 'number' or (p_detalle ->> 'lineas') !~ '^[0-9]{1,6}$' then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
    v_lineas := p_detalle -> 'lineas';
  end if;
  if coalesce(p_detalle -> 'total', 'null'::jsonb) <> 'null'::jsonb then
    if jsonb_typeof(p_detalle -> 'total') <> 'object'
       or jsonb_typeof(p_detalle -> 'total' -> 'unidades') is distinct from 'number'
       or coalesce(jsonb_typeof(p_detalle -> 'total' -> 'costo'), 'null') not in ('number', 'null')
       or coalesce(jsonb_typeof(p_detalle -> 'total' -> 'moneda'), 'null') not in ('string', 'null')
       or char_length(coalesce(p_detalle -> 'total' ->> 'moneda', 'X')) not between 1 and 10 then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
    v_total := jsonb_build_object('unidades', p_detalle -> 'total' -> 'unidades',
                                  'costo', coalesce(p_detalle -> 'total' -> 'costo', 'null'::jsonb),
                                  'moneda', coalesce(p_detalle -> 'total' -> 'moneda', 'null'::jsonb));
  end if;
  if coalesce(p_detalle -> 'huella', 'null'::jsonb) <> 'null'::jsonb then
    if jsonb_typeof(p_detalle -> 'huella') <> 'string' or (p_detalle ->> 'huella') !~ '^[0-9a-f]{64}$' then
      return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
    end if;
    v_huella := p_detalle ->> 'huella';
  end if;

  select * into v_c from public.compras where id = p_compra for share;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_declarado then
    if v_c.revision is distinct from p_revision then
      return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
    end if;
    if v_c.etapa is distinct from 'aprobacion_jpa' or v_c.estado is distinct from 'borrador' then
      return jsonb_build_object('ok', false, 'motivo', 'no_espera_sa', 'detalle', jsonb_build_object('etapa', v_c.etapa));
    end if;
  elsif p_revision > v_c.revision then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;

  if v_perfil is not null then
    select * into v_pf from public.perfiles where id = v_perfil;
  end if;
  if v_canal = 'automatico' then
    select x.perfil_id, x.revision into v_jpa_perfil, v_jpa_revision
      from public.compra_etapa_cambios x
     where x.compra_id = p_compra and x.accion = 'aprobar_jpa'
     order by x.revision desc, x.created_at desc
     limit 1;
    if v_pf.id is null or v_jpa_perfil is distinct from v_pf.id or v_jpa_revision is distinct from p_revision then
      return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
    end if;
  elsif v_pf.id is null or not v_pf.activo or v_pf.rol not in ('admin', 'planner', 'gerente_compras') then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  if v_declarado and not exists (
    select 1 from public.compra_aprobadores a where a.paso = 'sa' and a.perfil_id is null and a.activo
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'sin_sa_externo');
  end if;

  if not v_declarado then
    select * into v_int from public.compra_correo_sa_intentos where id = v_intento for update;
    if v_int.id is null or v_int.compra_id is distinct from p_compra or v_int.canal is distinct from v_canal
       or v_int.estado is distinct from 'enviando' or v_int.revision is distinct from p_revision
       or v_int.perfil_id is distinct from v_perfil then
      return jsonb_build_object('ok', false, 'motivo', 'intento_invalido');
    end if;
  end if;

  v_despues := jsonb_build_object('revision', p_revision, 'formato', v_formato, 'canal', v_canal, 'resultado', v_resultado,
                                  'para', v_para, 'cc', v_cc)
    || case when v_intento is not null then jsonb_build_object('intento', v_intento) else '{}'::jsonb end
    || case when v_error is not null then jsonb_build_object('error', v_error) else '{}'::jsonb end
    || case when v_mensaje_id is not null then jsonb_build_object('mensaje_id', v_mensaje_id) else '{}'::jsonb end
    || case when v_lineas is not null then jsonb_build_object('lineas', v_lineas) else '{}'::jsonb end
    || case when v_total is not null then jsonb_build_object('total', v_total) else '{}'::jsonb end
    || case when v_huella is not null then jsonb_build_object('huella', v_huella) else '{}'::jsonb end;

  select string_agg(case when z.o = 1 then '' when z.o = z.n then ' y ' else ', ' end || z.x, '' order by z.o) into v_para_txt
    from (select e #>> '{}' as x, t.o, count(*) over () as n from jsonb_array_elements(v_para) with ordinality t(e, o)) z;
  select string_agg(case when z.o = 1 then '' when z.o = z.n then ' y ' else ', ' end || z.x, '' order by z.o) into v_cc_txt
    from (select e #>> '{}' as x, t.o, count(*) over () as n from jsonb_array_elements(v_cc) with ordinality t(e, o)) z;
  v_quien := coalesce(v_nombre, nullif(btrim(v_pf.nombre), ''), 'Sin nombre');
  v_etiqueta := case v_error ->> 'codigo'
    when 'tiempo_agotado' then 'tiempo agotado'
    when 'rechazado' then 'rechazado por el servicio'
    when 'red' then 'error de red'
    when 'configuracion' then 'servicio mal configurado'
    when 'preparacion' then 'no se pudo preparar el correo'
    else v_error ->> 'codigo'
  end;
  v_resumen := case
    when v_canal = 'automatico' and v_resultado = 'enviado' then
      format('Correo a SA enviado al aprobar JPA: a %s%s · rev. %s', v_para_txt,
             case when v_cc_txt is not null then ', copia a ' || v_cc_txt else '' end, p_revision)
    when v_canal = 'automatico' then
      format('Correo a SA NO enviado (%s): usa Reenviar a SA · rev. %s', v_etiqueta, p_revision)
    when v_canal = 'reenvio' and v_resultado = 'enviado' then
      format('Correo a SA reenviado por %s: a %s%s · rev. %s', v_quien, v_para_txt,
             case when v_cc_txt is not null then ', copia a ' || v_cc_txt else '' end, p_revision)
    when v_canal = 'reenvio' then
      format('Correo a SA NO reenviado por %s (%s): usa Reenviar a SA o tu correo · rev. %s', v_quien, v_etiqueta, p_revision)
    when v_canal = 'mailto' then
      format('Correo a SA enviado por %s desde su correo (declarado) · rev. %s', v_quien, p_revision)
    else
      format('Correo a SA enviado por %s desde su correo, con el texto copiado de Vector2 (declarado) · rev. %s', v_quien, p_revision)
  end;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (p_compra, null, 'enviar_sa_correo', null, v_despues, null, left(v_resumen, 300), v_perfil, v_nombre)
  returning id into v_evento;

  if v_intento is not null then
    update public.compra_correo_sa_intentos
       set estado = v_resultado, cerrado_at = now(), evento_id = v_evento
     where id = v_intento;
  end if;

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'evento_id', v_evento,
    'revision', v_c.revision,
    'revision_enviada', p_revision,
    'canal', v_canal,
    'resultado', v_resultado
  );
end;
$$;

revoke execute on function public.registrar_envio_correo_sa(uuid, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.registrar_envio_correo_sa(uuid, integer, jsonb, jsonb) to service_role;

comment on function public.registrar_envio_correo_sa(uuid, integer, jsonb, jsonb) is
  'M8 08h (0054, agregado 12): registra UN intento de envio del correo a SA como evento enviar_sa_correo (antes nulo; despues = revision, formato, canal, resultado, para y cc con NOMBRES, error, mensaje_id, lineas, total, huella; sin cuerpo ni correos). No sube revision ni toca compras. Canales automatico y reenvio (hecho ya ocurrido: sin comparar revision ni etapa; automatico solo por quien hizo la ultima aprobar_jpa y con su revision, sea cual sea su rol) y mailto y copiar (declarados: revision vigente, etapa aprobacion_jpa, SA externo activo). Reenvio y declarados: admin, planner o gerente de compras activos. Los del servicio exigen detalle.intento (la reserva de reservar_envio_correo_sa, enviando, misma compra, canal, revision y perfil) y la cierran con el resultado. Motivos: datos_invalidos, no_encontrada, compra_cambio, no_espera_sa (detalle.etapa), sin_permiso, sin_sa_externo, intento_invalido. Solo service_role.';

-- 7.9.2 `registrar_respuesta_sa_correo(p_compra, p_revision, p_respuesta, p_aprobador, p_respuesta_at, p_nota, p_actor)` (§12.3.3,
-- §12.3.4 y §12.3.6, decisiones 368 y 369, R-36 a R-38). Un gestor anota la respuesta que el SA externo dio por correo:
--   aprobar   aprobacion_jpa -> aprobacion_sa   (fila `aprobar_sa`)
--   devolver  aprobacion_jpa -> negociacion     (fila `devolver`: reinicia la ronda, R-6 y R-39)
-- Pasos comunes de §2.7: candado `for update` de la compra, revisión (`compra_cambio`), sube `revision` y `updated_by_*` = QUIEN REGISTRA,
-- `etapa_desde = now()`, UN evento `cambiar_etapa` («Aprobó SA: {externo} (por correo, 08/12/2026 10:32) · registró: {quien}»; al
-- devolver, «Devolvió SA: …: {nota}»; hora de Lima) y la fila del historial con `por_correo = true`, `aprobador_nombre` (copiado del
-- externo), `respuesta_at`, `motivo` = la nota y `en_sustitucion = false` (no es una sustitución: quien aprueba es el externo).
-- Quién registra: admin, planner o gerente de compras ACTIVOS, leído de `perfiles`; el COMPRADOR NUNCA (`sin_permiso`), aunque sea el
-- creador o aprobador designado. Sí puede quien aprobó JPA (Javier): la aprobación es del externo y la fila guarda a Javier como quien
-- registró; por eso aquí no hay `mismo_aprobador` (la sustitución SA por quien aprobó JPA sigue respondiendo `mismo_aprobador` en
-- `cambiar_etapa_compra`, R-37).
-- CASOS BORDE (cada uno con su respuesta):
--   * Otra revisión que la enviada / compra devuelta y vuelta a proponer: `p_revision` tiene que ser la VIGENTE (`compra_cambio`) y la
--     compra tiene que estar en `aprobacion_jpa` (`transicion_invalida`). NO exige un envío registrado en la ronda (QA n.º 1): el correo
--     pudo salir por fuera de Vector2 (Javier lo manda desde su Outlook sin el diálogo) y el OK se anota igual; la pantalla avisa «No hay
--     registro de un correo a SA en esta ronda; si se envió por fuera, dilo en la nota» (§12.6). Un OK de una ronda ANTERIOR queda fuera
--     por la fecha (`anterior_a_jpa`, abajo). Dentro de la ronda la revisión puede haber subido sin cambiar el contenido (viajes,
--     embarques, OC, fechas: logística abierta en toda etapa pre-OC; el contenido está congelado desde `proponer`, R-5): no se rechaza, y
--     la respuesta devuelve `revision_enviada` (la del último envío correcto de la ronda, o nulo si no hay) para que la pantalla avise si
--     difiere (`avisoCorreoDesactualizado`, R-39).
--   * `respuesta_at` futura: más de 5 minutos después de `now()` (tolerancia por relojes) -> `fecha_respuesta_invalida` con
--     `detalle = { causa: 'futura', maximo }`.
--   * `respuesta_at` anterior a la aprobación JPA de la ronda (`etapa_desde`, truncada al minuto, porque la pantalla pide la hora sin
--     segundos) -> `{ causa: 'anterior_a_jpa', minimo }`. No hay límite por el envío: un envío registrado (o declarado) DESPUÉS del OK es
--     normal cuando el correo salió por fuera y se declara tarde.
--   * Dos registros a la vez: el `for update` los pone en fila y el segundo, con la revisión ya subida, recibe `compra_cambio` (R-38).
--   * El externo quitado (fila borrada), de otro paso, o que es una designación de perfil -> `no_es_aprobador`; con `activo = false`
--     -> `aprobador_inactivo`. La fila del externo se lee `for share`: un admin que lo quita a la vez espera a que termine el registro, o
--     el registro ve que ya no está.
--   * Cuatro ojos (decisión 369): si para entonces algún perfil, activo o no, tiene el correo del externo -> `externo_con_cuenta` (que
--     apruebe desde Vector2). Con el trigger `email_de_usuario` al designar, el SA externo nunca es quien aprobó JPA.
-- Motivos, en orden: `datos_invalidos` (respuesta fuera de catálogo, sin aprobador o sin fecha), `no_encontrada`, `compra_cambio`,
-- `transicion_invalida` (`detalle = { etapa, respuesta }`), `sin_permiso`, `no_es_aprobador`, `aprobador_inactivo`, `externo_con_cuenta`,
-- `motivo_requerido` (nota vacía o de más de 300), `fecha_respuesta_invalida`. Respuesta: `{ ok, compra_id, numero,
-- revision, etapa, etapa_anterior, estado, en_sustitucion: false, por_correo: true, aprobador_nombre, respuesta_at, revision_enviada }`.
create or replace function public.registrar_respuesta_sa_correo(
  p_compra uuid,
  p_revision integer,
  p_respuesta text,
  p_aprobador uuid,
  p_respuesta_at timestamptz,
  p_nota text,
  p_actor jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perfil uuid := nullif(p_actor ->> 'perfil_id', '')::uuid;
  v_nombre text := nullif(btrim(p_actor ->> 'nombre'), '');
  v_resp text := nullif(btrim(p_respuesta), '');
  v_nota text := nullif(btrim(p_nota), '');
  v_c public.compras%rowtype;
  v_pf public.perfiles%rowtype;
  v_a public.compra_aprobadores%rowtype;
  v_accion text;
  v_hacia text;
  v_rev_enviada integer;
  v_min_jpa timestamptz;
  v_maximo timestamptz;
  v_antes jsonb;
  v_revision integer;
  v_evento uuid;
  v_quien text;
  v_fecha text;
  v_resumen text;
begin
  if v_resp is null or v_resp not in ('aprobar', 'devolver') or p_aprobador is null or p_respuesta_at is null then
    return jsonb_build_object('ok', false, 'motivo', 'datos_invalidos');
  end if;
  v_accion := case v_resp when 'aprobar' then 'aprobar_sa' else 'devolver' end;
  v_hacia := case v_resp when 'aprobar' then 'aprobacion_sa' else 'negociacion' end;

  select * into v_c from public.compras where id = p_compra for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrada');
  end if;
  if v_c.revision is distinct from p_revision then
    return jsonb_build_object('ok', false, 'motivo', 'compra_cambio');
  end if;
  if v_c.etapa is distinct from 'aprobacion_jpa' or v_c.estado is distinct from 'borrador' then
    return jsonb_build_object('ok', false, 'motivo', 'transicion_invalida',
      'detalle', jsonb_build_object('etapa', v_c.etapa, 'respuesta', v_resp));
  end if;

  if v_perfil is not null then
    select * into v_pf from public.perfiles where id = v_perfil;
  end if;
  if v_pf.id is null or not v_pf.activo or v_pf.rol not in ('admin', 'planner', 'gerente_compras') then
    return jsonb_build_object('ok', false, 'motivo', 'sin_permiso');
  end if;

  select * into v_a from public.compra_aprobadores where id = p_aprobador for share;
  if v_a.id is null or v_a.paso is distinct from 'sa' or v_a.perfil_id is not null then
    return jsonb_build_object('ok', false, 'motivo', 'no_es_aprobador');
  end if;
  if not v_a.activo then
    return jsonb_build_object('ok', false, 'motivo', 'aprobador_inactivo');
  end if;
  if exists (select 1 from public.perfiles p where lower(p.email) = v_a.email) then
    return jsonb_build_object('ok', false, 'motivo', 'externo_con_cuenta');
  end if;

  if v_nota is null or char_length(v_nota) > 300 then
    return jsonb_build_object('ok', false, 'motivo', 'motivo_requerido');
  end if;

  select (array_agg((e.despues ->> 'revision')::integer order by e.created_at desc, e.id desc))[1]
    into v_rev_enviada
    from public.compra_eventos e
   where e.compra_id = p_compra
     and e.accion = 'enviar_sa_correo'
     and e.created_at >= v_c.etapa_desde
     and e.despues ->> 'resultado' in ('enviado', 'declarado');

  v_maximo := now() + interval '5 minutes';
  v_min_jpa := date_trunc('minute', v_c.etapa_desde);
  if p_respuesta_at > v_maximo then
    return jsonb_build_object('ok', false, 'motivo', 'fecha_respuesta_invalida',
      'detalle', jsonb_build_object('causa', 'futura', 'maximo', v_maximo));
  end if;
  if p_respuesta_at < v_min_jpa then
    return jsonb_build_object('ok', false, 'motivo', 'fecha_respuesta_invalida',
      'detalle', jsonb_build_object('causa', 'anterior_a_jpa', 'minimo', v_min_jpa));
  end if;

  v_antes := public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra);

  update public.compras
     set etapa = v_hacia,
         etapa_desde = now(),
         revision = revision + 1,
         updated_by_id = v_perfil,
         updated_by_nombre = v_nombre
   where id = p_compra
   returning revision into v_revision;

  v_quien := coalesce(v_nombre, nullif(btrim(v_pf.nombre), ''), 'Sin nombre');
  v_fecha := to_char(p_respuesta_at at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI');
  v_resumen := case v_resp
    when 'aprobar' then format('Aprobó SA: %s (por correo, %s) · registró: %s', v_a.nombre, v_fecha, v_quien)
    else format('Devolvió SA: %s (por correo, %s) · registró: %s: %s', v_a.nombre, v_fecha, v_quien, v_nota)
  end;

  insert into public.compra_eventos
    (compra_id, linea_id, accion, antes, despues, motivo, resumen, perfil_id, usuario_nombre)
  values (
    p_compra,
    null,
    'cambiar_etapa',
    v_antes,
    public.compra_foto(p_compra) || public.compra_foto_entregas(p_compra),
    v_nota,
    left(v_resumen, 300),
    v_perfil,
    v_nombre
  )
  returning id into v_evento;

  perform public.compra_registrar_etapa(p_compra, v_evento, v_accion, 'aprobacion_jpa', v_hacia, v_nota, false, false, p_actor,
                                        true, v_a.nombre, p_respuesta_at);

  return jsonb_build_object(
    'ok', true,
    'compra_id', p_compra,
    'numero', v_c.numero,
    'revision', v_revision,
    'etapa', v_hacia,
    'etapa_anterior', 'aprobacion_jpa',
    'estado', 'borrador',
    'en_sustitucion', false,
    'por_correo', true,
    'aprobador_nombre', v_a.nombre,
    'respuesta_at', p_respuesta_at,
    'revision_enviada', v_rev_enviada
  );
end;
$$;

revoke execute on function public.registrar_respuesta_sa_correo(uuid, integer, text, uuid, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.registrar_respuesta_sa_correo(uuid, integer, text, uuid, timestamptz, text, jsonb) to service_role;

comment on function public.registrar_respuesta_sa_correo(uuid, integer, text, uuid, timestamptz, text, jsonb) is
  'M8 08h (0054, agregado 12): un gestor (admin, planner o gerente de compras activo; nunca el comprador; tambien quien aprobo JPA) registra la respuesta de un SA EXTERNO por correo: aprobar (aprobacion_jpa -> aprobacion_sa) o devolver (-> negociacion). Candado for update, revision vigente, sube revision, evento cambiar_etapa y fila aprobar_sa / devolver con por_correo, aprobador_nombre, respuesta_at y la nota como motivo. No exige un envio registrado (el correo pudo salir por fuera): pide una fecha de respuesta no futura (5 min) ni anterior a la aprobacion JPA de la ronda. Motivos: datos_invalidos, no_encontrada, compra_cambio, transicion_invalida (detalle.etapa), sin_permiso, no_es_aprobador, aprobador_inactivo, externo_con_cuenta, motivo_requerido, fecha_respuesta_invalida (detalle.causa futura o anterior_a_jpa, minimo o maximo). Solo service_role.';

-- ===========================================================================================================================================
-- 8. RLS (sin políticas: solo el backend con service_role) y privilegios
-- ===========================================================================================================================================
alter table public.compra_aprobadores enable row level security;
alter table public.compra_etapa_cambios enable row level security;
alter table public.compra_correo_sa_intentos enable row level security;

-- `revoke all` primero: los privilegios por defecto de Supabase (y de la 0013) dan `all` a anon, authenticated y service_role.
--   compra_aprobadores: select, insert, update, delete (el admin reemplaza el conjunto de un paso borrando y agregando filas).
--   compra_etapa_cambios: select, insert (solo inserción; desvío (b): la cascada `set null` no necesita `update`).
revoke all on public.compra_aprobadores from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.compra_aprobadores to service_role;

revoke all on public.compra_etapa_cambios from public, anon, authenticated, service_role;
grant select, insert on public.compra_etapa_cambios to service_role;

--   compra_correo_sa_intentos (agregado §12): select, insert, update (la reserva y su cierre); sin delete ni truncate.
revoke all on public.compra_correo_sa_intentos from public, anon, authenticated, service_role;
grant select, insert, update on public.compra_correo_sa_intentos to service_role;

-- ===========================================================================================================================================
-- 9. Poscondición (`do $$`: falla en voz alta dentro de la misma transacción y revierte todo, registro incluido)
-- ===========================================================================================================================================
-- Comprueba: ninguna compra con etapa nula; ninguna combinación estado/etapa incoherente; toda compra con al menos una fila de historial
-- y ninguna con más de una fila `migracion`; `sin_aprobacion` de cada fila `migracion` = (hacia = oc_emitida) y `compras.sin_aprobacion`
-- verdadero en toda compra cuya fila `migracion` lo es; el trigger `set_updated_at` de `compras` habilitado (`tgenabled = 'O'`); el
-- trigger de coherencia presente y habilitado; RLS activo en las tablas nuevas.
-- Agregado §12 (desvío (h)): `compra_registrar_etapa` con UNA sola sobrecarga (la de doce argumentos); los checks, el único parcial y el
-- trigger de externos presentes; ninguna fila de `compra_aprobadores` que viole las reglas de externos; y los PRIVILEGIOS: cada función de
-- esta migración ejecutable por service_role y por nadie más (ni public, ni anon, ni authenticated), y las tablas nuevas
-- (`compra_aprobadores`, `compra_etapa_cambios`, `compra_correo_sa_intentos` con su check de cierre) con exactamente los privilegios de
-- §8 (anon y authenticated sin ninguno). El humo lee este bloque entre las marcas y comprueba que falla
-- cuando se rompe cada una de esas reglas.
-- POSCONDICION-INICIO
do $$
declare
  v_n integer;
  v_f text;
begin
  select count(*) into v_n from public.compras where etapa is null;
  if v_n > 0 then
    raise exception '0054 poscondicion: % compra(s) con etapa nula', v_n;
  end if;

  select count(*) into v_n
    from public.compras c
   where not (
        (c.etapa in ('negociacion', 'propuesta', 'aprobacion_jpa', 'aprobacion_sa') and c.estado = 'borrador')
     or (c.etapa = 'oc_emitida' and c.estado in ('confirmada', 'recibida', 'cancelada'))
     or (c.etapa = 'desestimada' and c.estado = 'cancelada'));
  if v_n > 0 then
    raise exception '0054 poscondicion: % compra(s) con estado y etapa incoherentes', v_n;
  end if;

  select count(*) into v_n
    from public.compras c
   where not exists (select 1 from public.compra_etapa_cambios x where x.compra_id = c.id);
  if v_n > 0 then
    raise exception '0054 poscondicion: % compra(s) sin fila en compra_etapa_cambios', v_n;
  end if;

  select count(*) into v_n
    from (select x.compra_id from public.compra_etapa_cambios x where x.accion = 'migracion' group by x.compra_id having count(*) > 1) d;
  if v_n > 0 then
    raise exception '0054 poscondicion: % compra(s) con mas de una fila migracion', v_n;
  end if;

  select count(*) into v_n
    from public.compra_etapa_cambios x
    join public.compras c on c.id = x.compra_id
   where x.accion = 'migracion'
     and (x.sin_aprobacion is distinct from (x.hacia = 'oc_emitida') or (x.sin_aprobacion and not c.sin_aprobacion));
  if v_n > 0 then
    raise exception '0054 poscondicion: % fila(s) migracion con sin_aprobacion incoherente', v_n;
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.compras'::regclass and tgname = 'set_updated_at' and tgenabled = 'O'
  ) then
    raise exception '0054 poscondicion: el trigger set_updated_at de compras no esta habilitado';
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.compras'::regclass and tgname = 'compras_etapa_coherente' and tgenabled = 'O'
  ) then
    raise exception '0054 poscondicion: falta el trigger compras_etapa_coherente';
  end if;

  if exists (
    select 1 from pg_class
     where oid in ('public.compra_aprobadores'::regclass, 'public.compra_etapa_cambios'::regclass, 'public.compra_correo_sa_intentos'::regclass)
       and not relrowsecurity
  ) then
    raise exception '0054 poscondicion: RLS inactivo en una tabla nueva';
  end if;

  select count(*) into v_n from pg_proc where pronamespace = 'public'::regnamespace and proname = 'compra_registrar_etapa';
  if v_n <> 1
     or to_regprocedure('public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb, boolean, text, timestamptz)') is null then
    raise exception '0054 poscondicion: compra_registrar_etapa debe tener una sola firma (la de doce argumentos) y tiene %', v_n;
  end if;

  if (select count(*) from pg_constraint
       where conname in ('compra_aprobadores_perfil_o_externo_check', 'compra_aprobadores_nombre_check', 'compra_aprobadores_email_check',
                         'compra_etapa_cambios_por_correo_check', 'compra_etapa_cambios_aprobador_nombre_len_check',
                         'compra_correo_sa_intentos_cierre_check')) <> 6
     or to_regclass('public.compra_aprobadores_paso_email_uniq') is null
     or not exists (select 1 from pg_trigger
                     where tgrelid = 'public.compra_aprobadores'::regclass and tgname = 'compra_aprobadores_externo' and tgenabled = 'O') then
    raise exception '0054 poscondicion: faltan checks, el unico (paso, email) o el trigger de externos de compra_aprobadores (o el check de cierre de compra_correo_sa_intentos)';
  end if;

  select count(*) into v_n
    from public.compra_aprobadores a
   where a.perfil_id is null
     and (a.paso <> 'sa' or exists (select 1 from public.perfiles p where lower(p.email) = a.email));
  if v_n > 0 then
    raise exception '0054 poscondicion: % aprobador(es) externo(s) fuera del paso sa o con el correo de un usuario', v_n;
  end if;

  foreach v_f in array array[
    'public.tg_compra_etapa_cambios_inmutable()',
    'public.tg_compra_aprobadores_externo()',
    'public.compra_registrar_etapa(uuid, uuid, text, text, text, text, boolean, boolean, jsonb, boolean, text, timestamptz)',
    'public.compras_migrar_etapas()',
    'public.tg_compras_etapa_coherente()',
    'public.compra_foto(uuid)',
    'public.cancelar_compra(uuid, integer, text, jsonb)',
    'public.confirmar_compra(uuid, integer, jsonb, text, jsonb, jsonb, text)',
    'public.editar_compra(uuid, integer, jsonb, text, jsonb, text)',
    'public.guardar_linea(uuid, integer, jsonb, text, jsonb, text)',
    'public.quitar_linea(uuid, uuid, integer, text, jsonb, text)',
    'public.crear_compra(jsonb, jsonb)',
    'public.importar_compra(jsonb, jsonb)',
    'public.reprogramar_compra_suelta(jsonb, jsonb)',
    'public.cambiar_etapa_compra(uuid, integer, text, text, boolean, jsonb)',
    'public.reservar_envio_correo_sa(uuid, integer, text, jsonb)',
    'public.registrar_envio_correo_sa(uuid, integer, jsonb, jsonb)',
    'public.registrar_respuesta_sa_correo(uuid, integer, text, uuid, timestamptz, text, jsonb)'
  ] loop
    if to_regprocedure(v_f) is null then
      raise exception '0054 poscondicion: falta la funcion %', v_f;
    end if;
    if not has_function_privilege('service_role', to_regprocedure(v_f), 'execute')
       or has_function_privilege('anon', to_regprocedure(v_f), 'execute')
       or has_function_privilege('authenticated', to_regprocedure(v_f), 'execute')
       or exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
                   where p.oid = to_regprocedure(v_f) and x.grantee = 0 and x.privilege_type = 'EXECUTE') then
      raise exception '0054 poscondicion: privilegios de execute incorrectos en % (solo service_role)', v_f;
    end if;
  end loop;

  if not (has_table_privilege('service_role', 'public.compra_aprobadores', 'select')
          and has_table_privilege('service_role', 'public.compra_aprobadores', 'insert')
          and has_table_privilege('service_role', 'public.compra_aprobadores', 'update')
          and has_table_privilege('service_role', 'public.compra_aprobadores', 'delete')
          and not has_table_privilege('service_role', 'public.compra_aprobadores', 'truncate')
          and has_table_privilege('service_role', 'public.compra_etapa_cambios', 'select')
          and has_table_privilege('service_role', 'public.compra_etapa_cambios', 'insert')
          and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'update')
          and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'delete')
          and not has_table_privilege('service_role', 'public.compra_etapa_cambios', 'truncate')
          and has_table_privilege('service_role', 'public.compra_correo_sa_intentos', 'select')
          and has_table_privilege('service_role', 'public.compra_correo_sa_intentos', 'insert')
          and has_table_privilege('service_role', 'public.compra_correo_sa_intentos', 'update')
          and not has_table_privilege('service_role', 'public.compra_correo_sa_intentos', 'delete')
          and not has_table_privilege('service_role', 'public.compra_correo_sa_intentos', 'truncate'))
     or exists (select 1
                  from unnest(array['anon', 'authenticated']) ro,
                       unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) pr,
                       unnest(array['public.compra_aprobadores', 'public.compra_etapa_cambios', 'public.compra_correo_sa_intentos']) t
                 where has_table_privilege(ro, t, pr)) then
    raise exception '0054 poscondicion: privilegios de tabla incorrectos en compra_aprobadores, compra_etapa_cambios o compra_correo_sa_intentos';
  end if;
end
$$;
-- POSCONDICION-FIN

-- ===========================================================================================================================================
-- 10. Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0054_etapas_compra', 'M8 08h T1: compras.etapa/etapa_desde/sin_aprobacion, compra_aprobadores, compra_etapa_cambios inmutable, trigger de coherencia, backfill (borrador -> negociacion; con OC -> oc_emitida sin aprobacion), cambiar_etapa_compra, R-5, emitir OC con numero, modo previa_oc y compra_foto con etapa. Agregado 12: SA externo por correo (compra_correo_sa_intentos, reservar_envio_correo_sa, registrar_envio_correo_sa, registrar_respuesta_sa_correo)')
on conflict (nombre) do nothing;
