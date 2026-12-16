# SEG 1 · Correcciones del diagnóstico de seguridad del 2026-12-15

> **Estado: construida, publicada en `0.36.0 · SEG 1` (2026-12-16).** Especificación del `arquitecto` (opus) del 2026-12-15, ajustada el 2026-12-16 con la revisión independiente del `arquitecto-revisor` (§13) y las respuestas de Javier (§12). Esta ficha ya describe lo construido: lo que se apartó de la especificación está en §15, «Cambios respecto a la especificación», y en la decisión 509. Migraciones `0059` y `0060` aplicadas en Vector2 el 2026-12-16, antes del código. **Antes de publicar, Javier hace las dos tareas de panel de §10.1** («Secure password change» apagado y protección de contraseñas filtradas activada). Falta el hito BC con Javier. Corrige lo que eligió Javier del diagnóstico `docs/diagnosticos/2026-12-15-seguridad.md` (hallazgos D-xx). Los S-xx de `docs/seguridad/auditoria-2026-10-total.md` se citan donde aplican.
>
> - **Versión: `0.36.0 · SEG 1`.** Lleva versión menor por la regla de las decisiones 298 y 491: hay rutas, una pantalla y migraciones nuevas. Antes se publicaron la `0.35.6 · UX 12` (las tarjetas de embarque con un color por mes de ingreso y el Excel de Proveedores solo para admin) y la `0.35.7 · Contactos` (08k, decisión 511), que entró como parche para no renumerar SEG 1 y llegó a la rama de SEG 1 por un merge. Commits con el prefijo `SEG 1:`.
> - **Orden: SEG 1 se construye después de UX 12**, encima de lo que UX 12 deje en la rama principal.
> - **Numeración: decisión 509, hito BC, migraciones `0059` y `0060`.** UX 10 tomó las decisiones 497 a 504 y reservó de la 505 a la 508 para UX 11. La 495 sigue reservada para la 16b, en pausa (sección AZ). La sección BB del checklist es de UX 10. UX 12 no toma la 509, la letra BC ni las migraciones `0059` y `0060`. Si otra entrega con migración cerrara antes, SEG 1 se corre un número y lo anota. Marcadores: `SEG1a` (auditoría y último admin) y `SEG1b` (borrar `prueba_conexion`).
> - **Solapes (conflictos de mezcla, no de diseño).** UX 10, ya publicada, tocó `usuarios-panel.tsx` y `sidebar.tsx`. UX 12 toca la pantalla de embarques y el Excel de Proveedores. UX 11 hará el menú plegable (reserva 508): «Mi cuenta» entra con ícono y rótulo para cuando el menú se pliegue (§4.1).
> - **Lo que no se toca, por decisión de Javier** (§1.2 y §12): `.claude/settings.json`, la duración de las sesiones, el tope de inactividad, el MFA y el largo mínimo de la contraseña, que sigue en 8.

## 1. Objetivo

Cerrar los hallazgos del diagnóstico que el código sí gobierna sin cambiar cómo trabaja nadie:

- Que la cookie de sesión viaje solo por HTTPS.
- Que la CSP frene de verdad. Hoy solo se observa.
- Que ninguna petición a la API llegue desde otro sitio.
- Que la administración de usuarios deje rastro.
- Que la regla «al menos un admin activo» no se pueda romper ni con dos admins actuando a la vez.
- Que cada persona cambie su propia contraseña sin perder la sesión del equipo que está usando. Sus sesiones en otros dispositivos se cierran.
- Que el admin pueda cortar las sesiones de una cuenta comprometida: al cambiarle la contraseña y, siempre, al desactivarla.
- Que «Cerrar sesión» cierre solo el dispositivo donde se pulsa.
- Que un bucle no tumbe la única instancia.
- Que los logs no citen datos de filas.
- Que la cadena de suministro de la CI quede fijada.

Publicar esta entrega no cierra ninguna sesión vigente.

### 1.1 Alcance

| D-xx | Qué se hace | Dónde |
|---|---|---|
| D-04 | `secure: true` en la cookie de sesión en producción. `HttpOnly` queda fuera (§3.1.4) | §3.1 |
| D-07 | CSP etapa 1 **aplicada**, con un interruptor para volver a solo observar. El interruptor se fija al construir | §3.2 |
| D-08 | Rechazo central de peticiones a `/api` que llegan desde otro sitio (`Sec-Fetch-Site` u `Origin` ajenos), con cualquier método. Va en los guards (`requireUser`). **El matcher del proxy no cambia** | §3.3 |
| D-18 | `X-Robots-Tag: noindex, nofollow` en toda respuesta | §3.4 |
| D-06 | Tabla `usuario_eventos` de solo inserción, escrita por `/api/usuarios` y `/api/cuenta/clave`; pestaña «Historial» en Usuarios, solo para el admin | §2.1, §3.5, §4.3 |
| D-11 | Trigger con candado `perfiles_conserva_admin`: el último admin se protege de forma atómica, también al eliminar por Auth | §2.1.4, §3.5 |
| D-02 (parcial) | «Mi cuenta»: cambio de la propia contraseña, que pide la actual, conserva la sesión de este equipo y cierra las demás de esa persona. El admin ya no cambia su propia contraseña desde Usuarios. Al cambiar la de otra persona, el diálogo avisa que se cierran sus sesiones. «Cerrar sesión» pasa a cerrar solo este dispositivo | §3.5.2, §3.5.3, §3.6, §3.11, §4.1, §4.2 |
| D-09 | Límite de frecuencia por perfil (`crearLimitadorFrecuencia`) en recálculos, IA e importadores | §3.7 |
| D-12 | Logs de errores de base sin `details` y con el `message` saneado, en todos los `console.*` de `src/` | §3.8 |
| D-14 | Acciones de la CI fijadas por SHA, `.github/dependabot.yml` y `npm audit fix` solo de desarrollo | §3.9 |
| D-16 | Borrar `public.prueba_conexion` (migración `0060`). El ACL por defecto de S-10 no se puede cambiar desde una migración (§2.3) | §2.2, §2.3 |
| D-17 | Corregir el comentario de `URL_PUBLICA` en `.env.local.example` | §3.10 |

### 1.2 Decisiones de Javier que enmarcan la ficha (2026-12-15 y 2026-12-16)

- **D-05, permisos de agentes:** `.claude/settings.json` **no se cambia**. Palabras de Javier: «Mis agentes no necesitan autorización. Otros agentes no pueden escribir en la base de datos». Se registra como **riesgo aceptado** en la decisión 509 (§11). La mitigación opcional, sin tocar permisos, queda como tarea de Javier (§10.6): acotar el MCP de Supabase al proyecto `tzjsxzmsvvhxyiooihyq`.
- **D-01 y D-03, sesión y MFA:** «No quiero que mi sesión se cierre». Por eso:
  - nada caduca ni cierra sesiones vigentes al publicar;
  - no hay tope de sesión ni de inactividad;
  - el MFA no es obligatorio;
  - `maxAge` sigue en 400 días;
  - en el panel no se toca nada de «Sessions» (§10.1).

  SEG 1 tiene tres cierres de sesión. Los tres los dispara una persona a propósito. Solo «Cerrar sesión» cierra la sesión del equipo en uso:
  1. **«Cerrar sesión» del menú** cierra **solo este dispositivo** (`scope: "local"`). Hoy cierra todos (§3.11).
  2. **Cambiar la propia contraseña en «Mi cuenta»**: este equipo sigue conectado y se cierran las sesiones de esa persona en otros dispositivos. Javier lo aceptó el 2026-12-16 (§3.6).
  3. **El admin cambia la contraseña de otra persona** desde Usuarios: se cierran las sesiones de esa persona. Es un efecto de Auth (§3.5.3). Desactivar la cuenta la corta siempre.
- **D-16, `prueba_conexion`:** se borra. Javier la verificó: 0 filas, una columna `id integer` y sin dependencias.
- **Contraseña mínima: se queda en 8.** `MIN_PASSWORD` no cambia (`src/lib/usuarios/esquemas.ts:4`) y el panel tampoco.
- **El historial de administración de usuarios es solo del admin.** El gerente de compras no lo ve.

## 2. Modelo de datos

### 2.1 Migración `0059_auditoria_usuarios.sql` (marcador `SEG1a`)

Es idempotente: `create … if not exists`, `create or replace function` y `create or replace trigger`. No lleva ningún `DROP`, termina con su poscondición y se registra en `migraciones_aplicadas`. Es **inocua para el código vigente** (§2.5).

#### 2.1.1 Tabla `usuario_eventos` (historial de solo inserción)

| Columna | Tipo | Nula | Notas |
|---|---|---|---|
| `id` | `uuid` | no | PK, `default gen_random_uuid()` |
| `solicitud_id` | `uuid` | no | Agrupa los eventos de una misma petición. Por ejemplo, un PATCH que cambia el rol y desactiva deja dos filas con el mismo `solicitud_id` |
| `accion` | `text` | no | Catálogo en zod y en el trigger de validación (§2.1.2). Son ocho: `crear`, `editar_nombre`, `cambiar_rol`, `desactivar`, `reactivar`, `cambiar_clave`, `eliminar` y `cambiar_clave_propia` |
| `objetivo_id` | `uuid` | no | Usuario afectado. **Sin FK** (ver abajo) |
| `objetivo_email` | `text` | no | Copia del correo del afectado en ese momento; `check (char_length between 3 and 320)` |
| `actor_id` | `uuid` | no | Quién lo hizo. **Sin FK** |
| `actor_email` | `text` | no | Copia; `check (char_length between 3 and 320)` |
| `actor_nombre` | `text` | sí | Copia de `perfiles.nombre` del actor; `check (≤ 120)` |
| `actor_rol` | `text` | no | Rol del actor al actuar (el de `perfiles.rol`). Lo valida el trigger de §2.1.2 contra `admin`, `planner`, `comprador` y `gerente_compras` |
| `antes` | `jsonb` | sí | Solo las claves `email`, `nombre`, `rol` y `activo` (§2.1.2) |
| `despues` | `jsonb` | sí | Ídem |
| `created_at` | `timestamptz` | no | `default now()` |

**Por qué cada decisión no obvia:**

- **Sin `activo` ni `updated_at`.** Es la misma excepción documentada que `compra_eventos`, `proveedor_eventos` y demás historiales: la fila nunca se edita.
- **`objetivo_id` y `actor_id` sin clave foránea.** La auditoría tiene que sobrevivir al borrado de cualquiera de los dos y **conservar el id**. Con `on delete set null`, el patrón de `proveedor_eventos`, se perdería justo el dato que permite atar los eventos de una cuenta borrada. Además, el evento `eliminar` se inserta **después** de que Auth borró al usuario y su perfil en cascada: con FK, esa inserción fallaría. Las copias `*_email` y `actor_nombre` mantienen el historial legible. Al no haber FK, la tabla es **inmutable sin excepciones**: no necesita el «salvo poner `perfil_id` en nulo» de los otros historiales.
- **`accion` y las claves de `antes`/`despues` se validan en un trigger y no en un `check`.** Así se sigue la regla de la decisión 284: un `check` solo se amplía con `drop constraint` (la excepción 278 vale para ese caso concreto), mientras que el trigger se reemplaza con `create or replace function`. Que nunca entre una contraseña ni un token es un invariante de seguridad. Por eso vive en la base y además en zod (§5, R9).
- **Los cierres de sesión no tienen evento propio.** En SEG 1 solo ocurren como efecto de cambiar una contraseña (§3.5.3 y §3.6), y ese cambio ya deja `cambiar_clave` o `cambiar_clave_propia`. «Cerrar sesión» del menú no se registra: es el uso normal. Si algún día hay un cierre independiente, la acción se suma reemplazando la función del trigger (decisión 284).
- **El rol del actor se guarda.** `cambiar_clave_propia` lo hace cualquier rol, y el admin de hoy puede no serlo mañana.
- **No hay retención automática.** Los correos copiados son datos personales: entran en D-13, fuera de alcance (§7).

Índices:

- `usuario_eventos_created_idx` sobre `(created_at desc, id desc)`: la lista del Historial, de lo más nuevo a lo más viejo, con «Mostrar más».
- `usuario_eventos_objetivo_idx` sobre `(objetivo_id, created_at desc)`: el filtro por usuario y la lista de usuarios distintos del filtro (§3.5.5).

La tabla tendrá decenas de filas al año, así que no hacen falta más índices.

#### 2.1.2 Triggers de `usuario_eventos`

- **`tg_usuario_eventos_valida()`**, trigger `usuario_eventos_valida`, `before insert`, por fila (`security invoker`, `search_path = ''`). Rechaza con `check_violation` y un mensaje que empieza por `usuario_eventos_invalido:` cuando:
  - `accion` no está en el catálogo de ocho;
  - `actor_rol` no es uno de los cuatro roles;
  - `antes` o `despues` no son nulos y o no son un objeto, o tienen alguna clave fuera de `{email, nombre, rol, activo}`. Comprobación: `(x - array['email','nombre','rol','activo']) <> '{}'::jsonb`.
- **`tg_usuario_eventos_inmutable()`**, usada por **dos** triggers: `usuario_eventos_inmutable`, `before update or delete` por fila, y `usuario_eventos_inmutable_truncate`, `before truncate` por sentencia. Rechaza siempre con `restrict_violation`, también para `service_role`. Copia el patrón de `tg_proveedor_eventos_inmutable` sin la excepción de las FK.
- RLS activo sin políticas. `revoke all … from public, anon, authenticated, service_role` y después `grant select, insert … to service_role`, el patrón de la `0035` y la `0039`. Las funciones de trigger se cierran igual: `revoke execute` a `public`, `anon` y `authenticated`, y `grant` a `service_role`.

#### 2.1.3 Función `guardar_perfil_usuario(p jsonb) returns jsonb`

Hace en **una transacción** el cambio del perfil y sus eventos. Así un cambio de rol o de estado nunca queda sin rastro, ni un rastro queda sin cambio. Es `security invoker` con `search_path = ''`, y `execute` solo para `service_role`.

- **Llamada desde la ruta**, con el argumento envuelto en `p`, como en `src/lib/proyeccion/servicio-deshacer.ts:313`:

  ```ts
  db.rpc("guardar_perfil_usuario", { p: { modo, objetivo_id, solicitud_id, actor, cambios } })
  ```
- **Entrada (`p`):**

  ```
  { modo: 'crear' | 'editar', objetivo_id, solicitud_id,
    actor: { id, email, nombre, rol },
    cambios: crear → { email, nombre?, rol }   ·   editar → { nombre?, rol?, activo? } }
  ```

  - En `crear` son obligatorios `email` y `rol`. El perfil nace activo.
  - En `editar` **no entra `email`**: el correo no se edita desde Vector2 (lo gobierna Auth, S-02). Una clave fuera de la lista del modo, `email` incluido en `editar`, responde `UE002 payload_invalido`. Así nadie puede cambiar el correo del perfil por esta vía y dejarlo distinto del de Auth.
- **`crear`:** inserta en `perfiles` (`id`, `email`, `nombre`, `rol`) y un evento `crear` con `despues = {email, nombre, rol, activo}`.
- **`editar`:**
  1. `select … for update` del perfil. Si no existe: `raise` con `UE001 objetivo_no_encontrado`.
  2. Calcula qué cambia de verdad.
  3. `update` solo de esas columnas.
  4. Inserta un evento por cada cambio efectivo: `editar_nombre`, `cambiar_rol`, y `desactivar` o `reactivar`. Cada uno lleva en `antes` y `despues` solo la clave que cambió.

  Si nada cambia, no escribe nada y devuelve el perfil tal cual.
- **Salida:** `{ perfil: <fila de perfiles>, eventos: <n> }`.
- **Errores:**
  - `UE001 objetivo_no_encontrado` (404 en la ruta);
  - `UE002 payload_invalido` (500, error de programación);
  - el `check_violation` del trigger de §2.1.4 (409 en la ruta), que deshace la transacción entera, eventos incluidos.

Las acciones que **solo tocan Auth** (`cambiar_clave`, `eliminar` y `cambiar_clave_propia`) no pasan por esta función. La ruta las inserta directamente en `usuario_eventos` **apenas Auth responde bien** (§3.5 y §3.6). Auth es una llamada HTTP fuera de la transacción de la base, así que la atomicidad completa entre los dos mundos no existe. Lo que se garantiza está en §5 (R7).

#### 2.1.4 Trigger `perfiles_conserva_admin` (D-11)

```
create or replace function public.tg_perfiles_conserva_admin() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol is distinct from 'admin' or not new.activo) then
    perform pg_advisory_xact_lock(hashtextextended('vector2:perfiles_conserva_admin', 0));
    if not exists (select 1 from public.perfiles p where p.id <> old.id and p.rol = 'admin' and p.activo) then
      raise exception 'perfiles_conserva_admin: el sistema debe conservar al menos un administrador activo'
        using errcode = 'check_violation';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create or replace trigger perfiles_conserva_admin
  before update of rol, activo or delete on public.perfiles
  for each row execute function public.tg_perfiles_conserva_admin();
```

**La llave del candado** es `hashtextextended('vector2:perfiles_conserva_admin', 0)`: un `bigint` estable, derivado de un nombre con prefijo propio, para no chocar con otro candado de aviso de la base ni depender de una constante elegida a mano.

**Por qué funciona con dos admins a la vez.** El candado de aviso es de transacción. La segunda transacción espera a que la primera haga `commit`, y como la función es `volatile`, su `exists` toma una instantánea nueva y ya ve el cambio confirmado. Así, «A degrada a B» y «B degrada a A» a la vez dejan exactamente una de las dos aplicada. El candado solo se toma cuando el cambio quita a un admin activo: los demás `update` de `perfiles` no esperan nada.

**Por qué un trigger y no solo una función.** El `DELETE` de un usuario lo hace GoTrue (`auth.admin.deleteUser`), que borra `auth.users`, y el perfil cae en cascada. Esa cascada corre dentro de la transacción de GoTrue y fuera de cualquier función nuestra. El trigger es lo único que la alcanza: si el borrado dejaría el sistema sin admin, GoTrue recibe el error, deshace todo y responde con error (§3.5.4). La acción referencial de Postgres corre con el rol dueño de `perfiles` (`postgres`), igual que la cascada que ya funciona hoy. Aun así hay que verificarlo: §6.4, paso BC-G3.

**`motivoRechazo`** (`src/lib/usuarios/reglas.ts`) **se queda** como primera barrera, porque da los mensajes buenos («No puedes quitarte el rol de administrador»). El trigger es la barrera dura.

#### 2.1.5 Poscondición y humo

- **Poscondición** (`do $$` al final, como en la 278). Falla si:
  - no existen los **cuatro triggers** (`usuario_eventos_valida`, `usuario_eventos_inmutable`, `usuario_eventos_inmutable_truncate` y `perfiles_conserva_admin`) o las cuatro funciones (`tg_usuario_eventos_valida`, `tg_usuario_eventos_inmutable`, `tg_perfiles_conserva_admin` y `guardar_perfil_usuario`);
  - `anon` o `authenticated` tienen algún privilegio sobre `usuario_eventos` o sobre las funciones nuevas;
  - `service_role` tiene sobre `usuario_eventos` algo distinto de `select` e `insert`.
- **`scripts/humo-0059.sql`**, todo dentro de una transacción que termina en `rollback`, cubre:
  - inserción válida;
  - `accion` desconocida, clave `password` en `antes` y `antes` no objeto (rechazados);
  - `update`, `delete` y `truncate` rechazados;
  - **antes de probar el caso del único admin, desactiva a los demás admins de la semilla** para que quede exactamente uno activo. Después: degradar a ese único admin, desactivarlo y borrarlo vía `auth.users` (el stub local del script de validación) son rechazados;
  - con un segundo admin activo creado en el script, degradar a uno de los dos pasa;
  - `guardar_perfil_usuario` en `crear` y en `editar` con 0, 1 y 3 cambios, y `editar` con `email` en `cambios` responde `UE002`.
- Se suma `usuario_eventos` a las listas de `tests/integracion/inmutabilidad.int.test.ts` y `permisos.int.test.ts`.

### 2.2 Migración `0060_borrar_prueba_conexion.sql` (marcador `SEG1b`)

```
-- Sin cascade, a propósito: si apareciera una dependencia no prevista, el drop falla y no arrastra nada.
drop table if exists public.prueba_conexion;
-- poscondición: to_regclass('public.prueba_conexion') is null
-- registro en migraciones_aplicadas
```

- **Sin `cascade`**, explícitamente. Javier verificó que no hay dependencias. Si las hubiera, la migración tiene que fallar y no borrar nada más.
- **Va sola, separada de la `0059`, por la regla «Migraciones sin `DROP`» (2026-10-05).** Esa regla existe porque `execute_sql` se queda esperando una confirmación ante un `DROP`. Si queda aislada, la `0059` se aplica de una pasada. Para la `0060` se usa el precedente de la 278: se aplica con `apply_migration` y, si Supabase pide confirmar la operación destructiva, **la confirma Javier**, sin esquivarla. La alternativa es que Javier pegue la sentencia en el editor SQL del panel, como se hizo en la `0039`. Se registra como **segunda excepción** en la decisión 509 (§11), acotada a borrar una tabla residual sin dependencias que Javier verificó.
- **`if exists`.** La tabla solo existe en `vector-two`: se creó a mano y ninguna migración la define. En la base local y en la CI la sentencia no hace nada, así que la migración es idempotente.
- **No se tocan** las migraciones `0013` y `0037`, que la nombran como historia.

### 2.3 S-10: ACL por defecto de `supabase_admin`: no se cambia desde una migración

`alter default privileges for role supabase_admin in schema public revoke … from anon, authenticated` exige ser `supabase_admin` o miembro de ese rol. Las migraciones de Vector2 corren como `postgres`, y así lo prueba que los objetos creados queden con el ACL endurecido por la `0013`. El editor SQL del panel también corre como `postgres`. En Supabase, `postgres` no es superusuario ni miembro de `supabase_admin`, así que la sentencia fallaría con «permission denied». Además, la CI y la base local no tienen ese rol.

**Decisión:**

- La sentencia no va en la `0060`. Tampoco va como bloque condicional muerto.
- Se mantiene el **riesgo aceptado** de S-10. El impacto es nulo mientras nadie cree objetos en `public` como `supabase_admin`.
- **Mitigación:** la consulta de verificación de §10.1, punto 10 (ninguna tabla, función ni secuencia de `public` con privilegios para `anon` o `authenticated`), entra en la revisión periódica del agente `seguridad`.
- Si Javier quiere cerrarlo del todo, es un pedido a soporte de Supabase (§10.1).

### 2.4 Tipos

- `datos` regenera los tipos con `generate_typescript_types` del MCP después de aplicar las dos migraciones. Pasa a mano a `src/lib/supabase/database.types.ts` (archivo curado) la tabla `usuario_eventos` y la función `guardar_perfil_usuario`, y quita las tres menciones a `prueba_conexion` de los comentarios.
- En `tests/integracion/deriva-tipos.int.test.ts`, `TABLAS_SOLO_EN_PRODUCCION` pasa a `new Set()`, y se actualiza el comentario de la línea 19.

### 2.5 Orden de aplicación

Las dos migraciones se aplican en Vector2 **antes** de publicar el código, y las dos son inocuas para la `0.35.6 · UX 12`:

- La tabla y la función son nuevas y nadie las usa.
- El trigger solo actúa en el caso que la app ya rechaza en TS. En una carrera, la `0.35.6` respondería un 400 genérico en vez del 409; nunca deja al sistema sin admin.
- Nadie lee `prueba_conexion`.

Se actualiza el registro de reservas de `docs/PLAN.md` §5 en el mismo commit de `datos`.

## 3. Contratos de API y cambios de servidor

Todas las respuestas siguen `{ data }` / `{ error, codigo? }` de `src/lib/api/respuestas.ts`. Ningún handler cambia de guard salvo los nuevos. Los guards ganan, al principio de `requireUser`, el chequeo de origen de §3.3.

### 3.1 D-04: cookie de sesión con `Secure` en producción

**Archivos:**

- `src/lib/supabase/cookies.ts` (nuevo, **sin** `server-only`: lo usan el navegador y el proxy);
- `src/lib/supabase/server.ts`;
- `src/lib/supabase/browser.ts`;
- `src/proxy.ts`.

**Cambio:**

```ts
// src/lib/supabase/cookies.ts
export function opcionesCookieSesion(entorno: string | undefined = process.env.NODE_ENV): { secure?: true } {
  return entorno === "production" ? { secure: true } : {};
}
```

Los tres `createServerClient` / `createBrowserClient` pasan `cookieOptions: opcionesCookieSesion()`. `@supabase/ssr` 0.12.7 mezcla `{ ...DEFAULT_COOKIE_OPTIONS, ...cookieOptions }`, de modo que se conservan `path: "/"`, `sameSite: "lax"`, `httpOnly: false` y `maxAge` de 400 días. En el navegador, `process.env.NODE_ENV` queda fijado al construir. En desarrollo (`http://localhost`) no cambia nada.

#### 3.1.1 Por qué no se cierra ninguna sesión vigente (verificado en el código de `@supabase/ssr` 0.12.7)

1. **La sesión no vive en la cookie.** Vive en `auth.sessions`. La cookie solo transporta el token de acceso y el de refresco, y cambiar sus atributos no invalida ninguno de los dos.
2. **La cookie se reescribe solo cuando cambian los tokens.** `applyServerStorage` filtra `setCookiesToWrite` por `currentByName.get(name) !== value`. La cookie vieja, sin `Secure`, sigue igual hasta el siguiente refresco, que llega como mucho una hora después de usar la app (la vida del JWT). En ese momento llega `Set-Cookie` con el **mismo nombre** (`sb-<ref>-auth-token` y sus trozos `.0`, `.1`), el **mismo path** (`/`) y el **mismo dominio**: sin atributo `Domain`, cookie del host, igual que hoy. Ahora lleva `Secure`. El navegador identifica una cookie por nombre, dominio y path, y `Secure` no forma parte de esa clave: **reemplaza** la cookie y no crea una segunda.
3. **Un origen HTTPS puede sobrescribir una cookie sin `Secure`.** Lo prohibido por RFC 6265bis es lo contrario: que un origen sin HTTPS pise una `Secure`. Railway sirve todo por HTTPS (HSTS de dos años y `http` → `https`, verificado en el diagnóstico §3).
4. **Los trozos viejos que sobran** se borran con las mismas opciones (`removeCookieOptions` también lleva `secure`), así que no quedan trozos mezclados.
5. **`maxAge` no cambia** (400 días, que se renuevan en cada refresco). No hay caducidad nueva.
6. **Volver atrás tampoco cierra nada**: desde HTTPS, una cookie `Secure` se puede reescribir sin `Secure`.

#### 3.1.2 Riesgos

- Un `next start` local por `http://localhost` en **Safari/WebKit** rechaza cookies `Secure`, y el login local fallaría. Chromium y Firefox tratan `localhost` como contexto seguro y sí las aceptan. La prueba local se hace en Chromium (§6.3).
- Si una de las tres llamadas olvida la opción, los atributos alternan. Es inofensivo, pero incoherente: lo cierra la prueba estática de §6.1.

#### 3.1.3 `SameSite` sigue en `Lax`

Con `Strict`, el enlace «Ver en Vector2» del correo a SA o un marcador abierto desde otra app llegarían sin cookie y pasarían por `/login`.

#### 3.1.4 `HttpOnly` queda fuera, y por qué

`createBrowserClient` guarda y lee la sesión con `document.cookie`, y desde JavaScript no se puede escribir ni leer una cookie `HttpOnly`:

- El login (`signInWithPassword` en `login-form.tsx`) no podría guardar la sesión.
- Si el servidor la marcara `HttpOnly`, el navegador **no podría reemplazarla** al refrescar el token. La sesión del navegador quedaría desfasada.
- `BotonSalir` (`auth.signOut({ scope: "local" })` en el navegador, §3.11) no vería la sesión, no revocaría nada y no podría borrar la cookie. **Cerrar sesión dejaría de funcionar.**

Sería un cambio de arquitectura: login y logout por route handler, cookie solo del servidor (S-04, «server-side only auth»). Queda fuera (§7).

### 3.2 D-07: CSP etapa 1 aplicada

**Archivos:**

- `src/lib/seguridad/cabeceras.ts`;
- `next.config.ts`;
- `.env.local.example`;
- `tests/seguridad.cabeceras.test.ts`.

**Cambio:**

- `OpcionesCabeceras` gana `soloObservar: boolean`.
- `cabecerasDeSeguridad(op)`:
  - **por defecto (`soloObservar: false`)**: `Content-Security-Policy: construirCsp(op)`, la política completa de hoy, que ya incluye `frame-ancestors 'none'`. **No** se envía `Content-Security-Policy-Report-Only` y desaparece la cabecera aparte `frame-ancestors 'none'`;
  - **`soloObservar: true`**: exactamente lo de hoy, con `frame-ancestors 'none'` aplicada y la completa en `Report-Only`.
- `next.config.ts`: `soloObservar: process.env.CSP_SOLO_OBSERVAR === "1"`. La variable no es `NEXT_PUBLIC_`.
- **El interruptor se fija al construir.** `headers()` de `next.config.ts` se evalúa en `next build` y queda escrito en `.next/routes-manifest.json`; `next start` no vuelve a leer la variable. Consecuencias:
  - cambiar `CSP_SOLO_OBSERVAR` exige un **build nuevo**. Ponerla solo al arrancar no hace nada;
  - **solo vale `1`**. Cualquier otro valor (`true`, `si`, vacío) deja la CSP aplicada;
  - en Railway, cambiar una variable redespliega el servicio. Si ese redespliegue reconstruye, el interruptor funciona sin commit y se vuelve atrás en minutos. **Javier lo confirma en el hito** (BC-B5). Si Railway no reconstruyera, el interruptor exige además disparar un build (por ejemplo, un commit vacío) y se anota en el checklist.

  Se documenta así en `.env.local.example` (§3.10) y se prueba con build y start en §6.3.
- **Sin `'unsafe-eval'`: zod corre sin JIT en el navegador** (añadido al construir, §15). zod 4 probaba `new Function("")` al construir el primer `z.object` y, con la CSP aplicada, cada página con sesión dejaba una violación de `script-src`. `src/instrumentation-client.ts`, que Next ejecuta antes del código de la app y antes de hidratar, importa primero `src/lib/seguridad/zod-sin-eval.ts` (`z.config({ jitless: true })`). La política no gana `'unsafe-eval'`. Prueba: `tests/seg1.zod-sin-eval.test.ts`, en un proceso de Node aparte que cuenta los usos de `Function`.
- **Report-Only en la etapa 1: no.** Duplicar la misma política en Report-Only solo repite cada aviso en la consola. La cabecera Report-Only vuelve en la **etapa 2**, para observar la política con nonce antes de aplicarla. `cabecerasDeSeguridad` queda preparada para eso, pero la etapa 2 está fuera (§7).
- El comentario de cabecera de `cabeceras.ts` y el de `next.config.ts` se actualizan: «aplicada desde `0.36.0 · SEG 1`; el interruptor `CSP_SOLO_OBSERVAR=1` se lee al construir».

**Riesgos y por qué el riesgo es bajo** (análisis estático, que se confirma en §6.3):

- **Excel:** `xlsx` (`@e965/xlsx`) no usa `eval` ni `new Function` (0 coincidencias en `xlsx.mjs`). Se importa con `import("xlsx")`, un trozo de `/_next/static` (`script-src 'self'`). Descarga por `blob:` en un enlace y lectura con `arrayBuffer` sin red.
- **Fotos:** canvas, `blob:` y `data:` están en `img-src`. La foto grande es una URL firmada del origen de Supabase, también en `img-src`. La subida va a `/api` (`connect-src 'self'`). No hay `getUserMedia` (0 coincidencias).
- **Vista previa del correo:** `<iframe sandbox="" srcDoc>` hereda la política. Su `<style>` entra por `style-src 'unsafe-inline'`. Un `srcdoc` no se descarga y no pasa por `frame-src 'none'`. **Se verifica también en Safari de iPhone**: es el punto menos seguro.
- **Next y React:** los `<script>` en línea de Next entran por `'unsafe-inline'`. React no usa manejadores en atributo, así que `script-src-attr 'none'` no los afecta. Las fuentes de `next/font` vienen del mismo origen.
- **Lo que no se puede descartar estáticamente:** un `onload=` que meta alguna optimización de CSS de Next. Hoy no está activada. Se verá en la consola en el recorrido de §6.3.

### 3.3 D-08: rechazo central de peticiones de otro sitio, en los guards

**Decisión de diseño (hallazgo I1 de la revisión).** La primera versión de esta ficha sumaba `"/api/:path*"` al matcher de `src/proxy.ts`. Se descarta: cuando el proxy corre sobre una ruta, Next **clona el cuerpo de cada petición y lo guarda en memoria** para que lo lean el proxy y el handler, con un tope por defecto de 10 MB, y si el cuerpo lo pasa **lo corta en silencio** y solo deja un aviso en el log (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/proxyClientMaxBodySize.md`). Eso duplicaría en memoria cada importación de hasta 6 MB (`MAX_BYTES_CUERPO`, `src/lib/api/respuestas.ts:42`) **antes de autenticar** y abriría la puerta a cuerpos truncados. La alternativa de fijar `experimental.proxyClientMaxBodySize: "7mb"` atada a `MAX_BYTES_CUERPO` se descarta también: sigue copiando cuerpos antes de autenticar y depende de una opción experimental.

**Elegido:** el chequeo va en los guards. `requireUser`, la base de `requirePlanner`, `requireVerUsuarios` y `requireAdmin`, lo hace **lo primero**, con `headers()` de `next/headers`, antes de crear el cliente de Supabase. Todo handler de `/api` empieza por un guard (lo exige `tests/api.guards.estatico.test.ts`), así que el chequeo cubre la API entera **con cualquier método** y sin tocar el matcher. `headers()` no hace I/O y no copia el cuerpo.

**Archivos:**

- `src/lib/seguridad/origen.ts` (nuevo, puro, sin `server-only`);
- `src/lib/auth/guard.ts`;
- `src/lib/fotos/validar.ts`: pasa a importar `origenPermitido` y `CabecerasOrigen` desde `origen.ts` y los reexporta para no romper nada. **Se corrige el comentario de la línea 7**, que pasa a decir: «`leerSubida` lee la petición COMPLETA con tope (nunca `request.formData()` directo). `src/proxy.ts` no corre sobre `/api`, a propósito (SEG 1, decisión 509: así Next no clona el cuerpo antes del handler), y no hay otro límite de cuerpo. El chequeo de origen general está en los guards; el de aquí es la segunda barrera.»;
- `src/proxy.ts`: **no cambia** (solo gana `cookieOptions`, §3.1).

**Función pura:**

```ts
// src/lib/seguridad/origen.ts
export type CabecerasOrigen = { origin: string | null; host: string | null; forwardedHost: string | null; urlHost?: string };
export type DatosOrigen = CabecerasOrigen & { secFetchSite: string | null };
export function origenPermitido(c: CabecerasOrigen): boolean; // la de hoy, movida; urlHost pasa a opcional
/** null = pasa; "origen_no_permitido" = se rechaza. No depende del método. */
export function rechazoPorOrigen(d: DatosOrigen): null | "origen_no_permitido";
```

`urlHost` pasa a opcional porque `headers()` no da la URL. Detrás de Railway, el host propio llega en `x-forwarded-host` y en `host`, que es lo que ya usa `origenPermitido` antes que `urlHost`. La subida de fotos lo sigue pasando.

**Reglas, en este orden y para cualquier método:**

1. Si llega `Sec-Fetch-Site`:
   - `same-origin` y `none` pasan;
   - `same-site`, `cross-site` o cualquier otro valor se rechazan. Se rechaza `same-site` porque no se sabe si `up.railway.app` está en la Public Suffix List (diagnóstico §5): sin verificar, otra app `*.up.railway.app` podría contar como del mismo sitio. Vector2 no tiene subdominios hermanos legítimos.
2. Sin `Sec-Fetch-Site`, si llega `Origin`, tiene que pasar `origenPermitido`. Un `Origin` ajeno, mal formado o la cadena `"null"` se rechazan.
3. Sin ninguna de las dos cabeceras, pasa. Así llegan los clientes que no son navegador: `curl`, scripts y el chequeo de salud de Railway. No traen la cookie solos, así que no son un vector de CSRF. Los navegadores sin `Sec-Fetch-Site` (Safari anterior a 16.4) sí mandan `Origin` en todo POST, PUT, PATCH y DELETE, y en toda lectura entre orígenes.

**Por qué ahora con cualquier método y no solo con los que mutan.** El guard no conoce el método, y no hace falta: ningún uso legítimo de `/api` llega desde otro sitio. Las descargas de Excel y las lecturas de la app son `same-origin`. El enlace «Ver en Vector2» del correo apunta a una página, no a `/api`. Las páginas no pasan por estos guards (usan `perfilActual`), así que abrir Vector2 desde otro sitio sigue funcionando. Rechazar también las lecturas cierra la lectura con cookie desde otro sitio, que hoy ya frena el navegador por CORS, pero sin depender de eso.

**En el guard:**

```ts
// al principio de requireUser(), antes de supabaseServer()
const h = await headers();
const motivo = rechazoPorOrigen({ secFetchSite: h.get("sec-fetch-site"), origin: h.get("origin"), host: h.get("host"), forwardedHost: h.get("x-forwarded-host") });
if (motivo) → { user: null, perfil: null, rol: null, response: errorConCodigo("La petición llega desde otro sitio y no se acepta.", 403, "origen_no_permitido") }
```

Al rechazar, deja `console.warn("[origen] 403", { sec_fetch_site, origen_host })`, sin cookies, sin correo y sin la ruta (`headers()` no la trae; el registro HTTP de Railway sí la tiene).

**Riesgos:**

- Una llamada legítima sin esas cabeceras pasa (regla 3).
- No hay webhooks ni receptores externos: 0 coincidencias de `webhook` o `csp-report` en `src/app/api`.
- No hay Server Actions (0 `"use server"`).
- Las 76 pruebas de rutas simulan el módulo del guard entero (`vi.mock("@/lib/auth/guard")`): no se enteran de `headers()`. La prueba del guard simula `next/headers` (§6.1).
- La subida de fotos conserva su chequeo propio como segunda barrera. Con SEG 1, un `Origin` ajeno se frena antes en el guard con `origen_no_permitido` en vez de `origen_invalido`. Si el cliente de fotos traduce `origen_invalido`, `frontend` le suma `origen_no_permitido` con el mismo texto.
- `leerCuerpo` ya exige JSON (415, S-06).
- Una prueba estática impide que alguien vuelva a meter `/api` en el matcher del proxy sin pasar por esta discusión (R3).

### 3.4 D-18: `X-Robots-Tag`

En `cabecerasDeSeguridad` se añade `{ key: "X-Robots-Tag", value: "noindex, nofollow" }` para `/:path*`, lo que incluye `/login` y las respuestas de `/api`. **No** hay `robots.txt` público: obligaría a sacar `robots.txt` del proxy (hoy redirige a `/login`) y a abrir la primera ruta sin sesión antes de la PWA (D-19). La cabecera basta, porque un rastreador que pide `/robots.txt` termina en `/login`, que ya dice `noindex` (pregunta 2 de la §14).

### 3.5 D-06 y D-11: rutas de usuarios

**Archivos:**

- `src/app/api/usuarios/route.ts` y `src/app/api/usuarios/[id]/route.ts`;
- `src/app/api/usuarios/eventos/route.ts` (nuevo);
- `src/lib/usuarios/eventos.ts` (nuevo, puro): catálogo `ACCIONES_USUARIO` (ocho), `eventosDeCambio(antes, despues)`, `fotoPerfil(p)` (solo `email`, `nombre`, `rol` y `activo`) y `describirEvento(e)` para la pantalla;
- `src/lib/usuarios/registro-eventos.ts` (nuevo, `server-only`): `insertarEventosUsuario(db, filas)`, que nunca lanza, devuelve `ok` y, si falla, deja `console.error("[usuarios] evento no registrado", { accion, objetivo_id })` sin correos;
- `src/lib/api/errores-db.ts`: el texto que contiene `perfiles_conserva_admin` se traduce a **409** con `codigo: "ultimo_admin"` y el mensaje de siempre, «El sistema debe conservar al menos un administrador activo.». Hoy un `check_violation` cae en 400, así que esto es una rama propia;
- `src/lib/usuarios/errores-auth.ts`: `describirErrorAuth` gana, **antes** de la rama que busca `password` en el texto, tres casos: `reauthentication_needed` → 409 «Para cambiar la contraseña, el sistema de usuarios pide una verificación extra que Vector2 no usa. Avisa al administrador.» (§10.1, punto 3); `same_password` → 400 «La contraseña nueva tiene que ser distinta de la actual.»; `over_request_rate_limit` o estado 429 → 429 «Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.». Hoy el primero caería en «La contraseña no cumple los requisitos», que confunde;
- `src/lib/usuarios/esquemas.ts`.

**Contraseñas en zod** (`esquemas.ts`): el esquema `password` que comparten crear, editar y «Mi cuenta» pasa a `.min(MIN_PASSWORD).max(72)`, con `MIN_PASSWORD = 8` sin cambios. El tope de 72 es el de bcrypt en GoTrue. GoTrue cuenta bytes: una contraseña de 72 caracteres con tildes o ñ puede pasarse, y entonces Auth responde `weak_password` o un 422 que `traducirErrorAuth` convierte en 400. Mensaje del tope: «La contraseña puede tener como máximo 72 caracteres.».

El actor de cada evento se arma con `perfil` y `rol` del guard. Cada petición genera un `solicitud_id` con `crypto.randomUUID()`.

#### 3.5.1 `POST /api/usuarios` (crear, `requireAdmin`)

Igual que hoy hasta `createUser`. Después llama a `rpc("guardar_perfil_usuario", { p: { modo: "crear", objetivo_id, solicitud_id, actor, cambios: { email, nombre, rol } } })` en lugar del `insert` directo. Si falla, deshace el usuario de Auth, como hoy. Respuesta `201 { data: perfil }`, sin cambios.

#### 3.5.2 `PATCH /api/usuarios/[id]` (editar, `requireAdmin`)

**Esquema** (`editarUsuarioSchema`):

- `password` usa el esquema común (8 a 72). `MIN_PASSWORD` **no cambia**;
- **la contraseña va sola** (hallazgo I4): `password` junto con `nombre`, `rol` o `activo` se rechaza con 400 `clave_sola` y el mensaje «La contraseña se cambia sola, sin otros cambios en la misma solicitud.». **Construido:** el código `clave_sola` lo pone la ruta, no el esquema. Un `refine` de zod solo entrega el texto, así que la ruta valida con el esquema base y después llama a `claveMezclada(datos)` (`src/lib/usuarios/esquemas.ts`) para responder `errorConCodigo(MENSAJE_CLAVE_SOLA, 400, "clave_sola")` antes de tocar Auth (§15). Así un fallo del `rpc` de los otros cambios no puede dejar la contraseña cambiada sin evento. `dialogo-clave.tsx` ya manda solo `{ password }` (`usuarios-panel.tsx:94`); una vista pura lo fija (§6.1);
- no hay `cerrar_sesiones`: el cierre es un efecto del cambio de contraseña (§3.5.3).

**Regla nueva, antes de tocar Auth** (pura, junto a `motivoRechazo`):

- `objetivo = actor` y `password` → **409 `usar_mi_cuenta`**: «Tu propia contraseña se cambia en Mi cuenta.». Dos motivos:
  - `admin.updateUserById` con contraseña probablemente cierra **todas** las sesiones de la cuenta (§3.5.3), y eso incluiría la sesión del admin en el equipo que está usando;
  - el cambio propio tiene que pedir la contraseña actual: una sesión de admin robada no puede fijar la contraseña del propio admin sin conocerla.

  La pantalla no ofrece esa acción en la fila propia (§4.2); el servidor la rechaza igual.

**Orden:**

- **Si llega `password`** (sola, sobre otra persona):
  1. `admin.updateUserById(id, { password })`. Si falla, `traducirErrorAuth`.
  2. **Apenas Auth responde bien**, evento `cambiar_clave` (sin `antes` ni `despues`), antes de cualquier otro paso.
  3. `200 { data: perfil }`, con el perfil leído al principio (no cambia).
- **Si no**:
  1. Auth, como hoy, solo si cambia `activo` (el bloqueo).
  2. `rpc("guardar_perfil_usuario", { p: { modo: "editar", … } })` si cambian nombre, rol o activo. Si falla, se revierte el bloqueo como hoy. Si el error es `perfiles_conserva_admin`, responde **409 `ultimo_admin`**: es la carrera de D-11.
  3. `200 { data: perfil }`, como hoy.

#### 3.5.3 Cambiar la contraseña de otra persona cierra sus sesiones (efecto de Auth, sin código propio)

Según la revisión, `admin.updateUserById(id, { password })` llega en GoTrue a `User.UpdatePassword` con `sessionID` nulo, que hace un `Logout` de **todas** las sesiones de esa cuenta. No se puede confirmar sin probarlo. Por eso:

- **No se escribe ningún mecanismo propio de cierre.** Se retira el `cerrarTodasLasSesiones` de la primera versión de esta ficha (inicio de sesión desechable con la contraseña nueva y `signOut({ scope: "global" })`) y la casilla que lo pedía. Tampoco se borra `auth.sessions` por SQL: haría falta una función `security definer` que llegue al esquema `auth`, y no se abre esa puerta.
- **El diálogo avisa:** «Se cerrarán sus sesiones abiertas.» (§4.2). El texto vive en una sola constante, `AVISO_SESIONES_OTRO`, en `src/lib/usuarios/textos-clave.ts`.
- **Se verifica en el hito** (BC-E1) con un usuario de prueba abierto en otro navegador y contando sus filas en `auth.sessions`.
- **Si BC-E1 muestra que no se cierran**, el aviso sería falso. Antes de cerrar el hito, `frontend` cambia la constante a «Sus sesiones abiertas siguen activas. Para sacarlo ya, desactiva la cuenta.» y el `documentador` lo anota en la 509 y en «Desvíos». No hay que rediseñar nada.
- **El corte garantizado es Desactivar.** El bloqueo de Auth impide refrescar, `requireUser` lee `activo` en cada petición de la API y `perfilActual` muestra la pantalla de cuenta bloqueada en cada página. Esto ya funciona hoy.

#### 3.5.4 `DELETE /api/usuarios/[id]` (`requireAdmin`)

1. Igual que hoy hasta `deleteUser`.
2. Si `deleteUser` falla, se vuelve a cargar el estado y se aplica `motivoRechazo`. Si ahora hay motivo (otro admin se degradó entretanto y el trigger frenó la cascada), responde 409 con ese mensaje. Si no, responde con `traducirErrorAuth`, como hoy.
3. Si tiene éxito, inserta el evento `eliminar` con `antes = fotoPerfil(objetivo)` leído antes de borrar.

Respuesta sin cambios.

#### 3.5.5 `GET /api/usuarios/eventos` (nuevo, `requireAdmin`)

**Consulta** (zod con el `leerConsulta` de `src/lib/proyeccion/rutas.ts`; si se usa fuera de proyección, mejor moverlo a `src/lib/api/`):

- `objetivo?: uuid`;
- `accion?: enum ACCIONES_USUARIO`;
- `antes?: uuid`: cursor, id del último evento visto; el servidor lee su `created_at`;
- `limite?: 1..200`, por defecto 50.

**Respuesta:** `200 { data: { eventos: UsuarioEventoApi[], siguiente: string | null, objetivos: ObjetivoHistorial[] | null } }`.

```ts
type UsuarioEventoApi = {
  id: string; created_at: string; solicitud_id: string; accion: AccionUsuario;
  objetivo_id: string; objetivo_email: string; objetivo_vigente: boolean; // existe hoy en perfiles
  actor_id: string; actor_email: string; actor_nombre: string | null; actor_rol: Rol;
  antes: FotoPerfilParcial | null; despues: FotoPerfilParcial | null;
};
/** Para el filtro «Usuario» (hallazgo M12): los objetivo_id distintos del historial, con el correo más reciente. */
type ObjetivoHistorial = { id: string; email: string; vigente: boolean };
```

- `objetivos` llega **solo en la primera página** (sin `antes`) y vale `null` en las siguientes. Es la lista de `objetivo_id` distintos de toda la tabla, sin aplicar los filtros, con el `objetivo_email` de su evento más reciente y `vigente` según exista hoy en `perfiles`. Con decenas de filas al año, es una consulta trivial que usa `usuario_eventos_objetivo_idx`.

**Errores:**

- 400 si la consulta es inválida;
- 401 y 403 desde el guard. El gerente de compras recibe 403 (decisión de Javier, §1.2);
- 404 si el cursor no existe: «Ese punto del historial ya no está; vuelve a cargar.».

Esta ruta se declara en el analizador de guards como lectura de admin.

### 3.6 D-02 parcial: `POST /api/cuenta/clave` (nuevo, `requireUser`, cualquier rol)

**Cuerpo** (zod `cambiarClavePropiaSchema`, `.strict()`):

```
{ clave_actual: string 1..72, clave_nueva: password (MIN_PASSWORD = 8 .. 72) }
```

- `refine`: `clave_nueva !== clave_actual` («La contraseña nueva tiene que ser distinta de la actual.»).
- `.strict()`: una clave de más, como el `cerrar_otras` de la primera versión, responde 400.

**Pasos:**

1. Guard (con el chequeo de origen de §3.3) y después `frenoDeFrecuencia("clave_propia", perfil.id)`: **5 por 15 minutos**. Si se pasa, 429 `demasiadas_solicitudes` (§3.7). Frena que alguien con una sesión abierta adivine la contraseña actual.
2. `leerCuerpo`.
3. `verificarClave(user.email, clave_actual)` (§3.6.1), con el cliente desechable `persistSession: false`:
   - si no es la contraseña, responde **400 `clave_actual_incorrecta`**: «La contraseña actual no es correcta.»;
   - si Auth limita, responde **429 `demasiadas_solicitudes`**;
   - otro fallo responde 500 genérico.
4. **Cambio con la sesión del propio usuario:** `(await supabaseServer()).auth.updateUser({ password: clave_nueva })`. Es `PUT /auth/v1/user` con el token de la sesión de esta petición. En GoTrue, cambiar la contraseña por esta vía llama a `LogoutAllExceptMe`: **conserva la sesión de este equipo y cierra todas las demás de esa persona**, la sesión de verificación del paso 3 incluida. Si `auth-js` reescribe la cookie (guarda el usuario actualizado), lo hace con las opciones de §3.1. Errores, por `traducirErrorAuth`:
   - `weak_password` (también la contraseña filtrada, si el panel lo activa): 400;
   - `reauthentication_needed`: 409 `reautenticacion_requerida` (§3.5, §10.1 punto 3);
   - 429: 429;
   - sesión ausente o vencida: 401.
5. **Apenas Auth responde bien**, evento `cambiar_clave_propia` (actor = objetivo).
6. **Respuesta:** `200 { data: { cambiada: true } }`.

**Por qué `updateUser` del cliente de sesión y no `admin.updateUserById`:**

- `admin.updateUserById` no conoce la sesión en uso. Según la revisión, cierra **todas** las sesiones de la cuenta, y eso sacaría a la persona del equipo donde está cambiando la contraseña. Va contra «no quiero que mi sesión se cierre».
- `updateUser` lleva el identificador de la sesión en su token, y GoTrue conserva exactamente esa.
- La contraseña actual se comprueba en el servidor (paso 3) antes de llamar a Auth. `updateUser` no la pide.
- La llamada sale del **servidor**, no del navegador: el navegador nunca llama a `updateUser` y la ruta controla la verificación, el límite y el evento.

**Lo que no se puede confirmar sin probar** es que GoTrue, en la versión de Supabase de hoy, conserve la sesión actual. Ese riesgo está en §9 y se verifica en el hito (BC-D) con dos navegadores y un usuario de prueba, contando sus filas en `auth.sessions`. Esa verificación en producción la hace Javier.

**Pruebas estáticas** (R6): `.auth.updateUser(` solo puede aparecer en `src/app/api/cuenta/clave/route.ts`, y esa ruta no llama a `admin.updateUserById` ni a `signOut`.

**Analizador de guards:** `POST /api/cuenta/clave` es una escritura con `requireUser`. Se añade a `ESCRITURAS_ABIERTAS_A_COMPRADOR` en `tests/api.guards.analizador.ts`, citando la decisión 509.

#### 3.6.1 `src/lib/auth/sesion-desechable.ts` (`server-only`)

- **`verificarClave(email, clave): Promise<"ok" | "incorrecta" | "limitado" | "error">`**:
  - cliente desechable de `@supabase/supabase-js` con `persistSession: false`, `autoRefreshToken: false` y `detectSessionInUrl: false`, que no toca cookies;
  - `signInWithPassword`;
  - si entra, revoca **solo** esa sesión de prueba. Vale cualquiera de las dos formas, a elección de `backend`: `signOut({ scope: "local" })` del mismo cliente desechable, o `supabaseAdmin().auth.admin.signOut(access_token, "local")` con el token de la sesión de prueba (hallazgo M7). Si falla, `console.error` sin correo y sigue: el `updateUser` del paso 4 la cierra igual, porque cierra todas las sesiones salvo la de la petición.
- Es la única función del módulo. No hay `cerrarTodasLasSesiones`.
- Usa `supabaseUrl()` y `supabaseAnonKey()` de `src/lib/supabase/env.ts`. Nunca escribe cookies ni toca el cliente de sesión de la petición.

### 3.7 D-09: límite de frecuencia por perfil en rutas costosas

**Archivos:**

- `src/lib/seguridad/limites-rutas.ts` (nuevo);
- las rutas de la tabla;
- opcional: `src/lib/proyeccion/limite-deshacer.ts` puede pasar a usar el ayudante sin cambiar su tope (30 por minuto).

```ts
export type GrupoLimite = "recalculo" | "calculo_agrupacion" | "calculo_curvas" | "importacion" | "ia" | "ia_paso" | "clave_propia";
export const LIMITES: Record<GrupoLimite, { maximo: number; ventanaMs: number }>;
/** null = pasa; si no, la respuesta 429 lista (errorConCodigo + Retry-After + console.warn con perfil_id y grupo). */
export function frenoDeFrecuencia(grupo: GrupoLimite, perfilId: string): NextResponse | null;
```

- Un limitador por grupo (`crearLimitadorFrecuencia`) con clave `perfil.id`.
- **Los limitadores viven en `globalThis[Symbol.for("vector2.limites")]`** (hallazgo I3), un `Map<GrupoLimite, LimitadorFrecuencia>` que se crea la primera vez, con el mismo patrón que `src/lib/api/epoca-maestros.ts:9`. Así dos copias del módulo (recarga en caliente o *bundles* distintos de Next para cada ruta) comparten el mismo contador y el tope no se multiplica por el número de rutas del grupo.
- Se llama **justo después del guard y antes de leer el cuerpo o la base**, como en el Deshacer.
- **Mensaje:** «Hiciste muchas solicitudes de este tipo en poco tiempo. Espera N segundos y vuelve a intentarlo.» (`429`, `codigo: "demasiadas_solicitudes"`, `Retry-After`). **Construido:** la espera se dice en segundos hasta 90 y, por encima, en minutos redondeados hacia arriba («Espera unos 13 minutos…»), con `textoEspera` de `src/lib/seguridad/espera.ts`, que comparten el servidor y el cliente. `Retry-After` sigue en segundos exactos (§15).

La tabla refleja lo construido. Los topes de `importacion` y el grupo `calculo_curvas` se apartan de la especificación (§15).

| Grupo | Rutas (todas `POST`) | Tope por perfil | Por qué no molesta |
|---|---|---|---|
| `recalculo` | `proyeccion/proyecciones/[id]/calcular`, `mesa/corridas`, `proyeccion/factores/sincronizar`, `proyeccion/cambio-de-anio` | 12 / 10 min | Un Recalcular dura minutos y ya hay `calculo_en_curso`. Doce en diez minutos es más de lo que alguien pulsa a mano |
| `calculo_agrupacion` | `proyeccion/proyecciones/[id]/aplicar-curva` (solo esa) | 60 / 10 min | Escribe, y cada llamada sale de un clic con confirmación. Aplicar fila por fila en una línea larga son 15 a 20 llamadas en diez minutos |
| `calculo_curvas` | `curvas/agrupaciones/[id]/calcular` | 600 / 10 min | Lectura con cuerpo, pero cara. La vista de trabajo de Curvas la llama al abrir, al navegar y en cada pausa de un ajuste de parámetro; un planner afinando llega a unas 200 en diez minutos |
| `importacion` | `agrupaciones-estacionalidad/importar`, `arbol/importar`, `arbol/nodos/nivel/importar`, `compras/agrupadores/importar`, `compras/importar`, `estacionalidad/importar`, `marcas/conjuntos/importar`, `marcas/gml-especial/importar`, `marcas/importar`, `mesa/catalogo/previsualizar`, `mesa/importar`, `mesa/importar/previsualizar`, `precios-objetivo/importar`, `tiendas/importar`, `ventas/mapeos/importar`, `ventas/previsualizar` | 120 / 10 min (compartido) | El diálogo del catálogo de la Mesa pide una vista previa por cada GML de crecimiento que se marca o desmarca: una sesión normal pasa de 30 |
| `ia` | `ia/evaluaciones`, `proyeccion/proyecciones/[id]/ia/corridas` | 10 / 10 min | Crear corridas o evaluaciones; la IA está oculta (decisión 173) |
| `ia_paso` | `ia/evaluaciones/[id]/gm/[clave]/paso`, `…/pliegues/[pliegue]/preparar`, `…/ia/corridas/[corridaId]/gm/[clave]/paso`, `…/terminar` | 600 / 10 min | El cliente los llama en bucle por GM; ya hay semáforos de 3 por proceso |
| `clave_propia` | `cuenta/clave` | 5 / 15 min | §3.6 |

- **Fuera del límite, y por qué:**
  - la carga de venta por tandas (`ventas/cargas`, `ventas/cargas/[id]/filas`, `…/publicar`): una recarga de varios meses manda cientos de tandas legítimas, cada una con su tope de 10 000 filas y el estado `en_curso` por periodo;
  - las lecturas pesadas, como `GET /api/cobertura`: D-09, segunda parte, queda fuera (§7).
- **Al construir**, `backend` revisa en el cliente de cada ruta el número máximo de llamadas del flujo normal y confirma que el tope es al menos el triple. Si no lo es, sube el tope y lo anota en «Desvíos».
- Una sola instancia: el límite es por proceso, como el de REND 1.

### 3.8 D-12: logs de errores de base sin valores de fila

**Archivos:**

- `src/lib/api/errores-db.ts`;
- `src/lib/proyeccion/avance-escritor.ts`, que hoy registra el `PostgrestError` entero;
- los `console.*` que imprimen el `message` de un `PostgrestError`:
  - `src/app/api/tiendas/[id]/route.ts:89`;
  - `src/app/api/ventas/cargas/[id]/publicar/route.ts:57`;
  - `src/lib/cobertura/servicio.ts:262`;
  - `src/lib/compras/agrupadores/servicio.ts:1388`;
  - `src/lib/ventas/consultas.ts:287` y `:293`;
  - `src/lib/mesa/servicio-escribir.ts:56` y `:59`;
  - `src/lib/mesa/servicio-importar.ts:397` y `:408`;
  - `src/lib/mesa/servicio-simular.ts:457` y `:474`;
- los `console.*` con `e instanceof Error ? e.message : e`. `PostgrestError` **extiende `Error`** en postgrest-js 2.117.2, así que un error de base lanzado con `throw error` también puede llegar por ahí.

**Cambio:**

- `datosParaLogDb(err, contexto)` devuelve `{ code, hint, message: sanearMensajeDb(err.message) }` y **nunca `details`**. Para el contexto `IA:` sigue devolviendo solo `{ code, hint }`.
- `sanearMensajeDb(m)` (pura, exportada) hace cuatro cosas:
  - `Key (col)=(valor)` pasa a `Key (col)=(…)`;
  - `Failing row contains (…cualquier cosa…)` pasa a `Failing row contains (…)`;
  - `: "valor"` tras `invalid input syntax for type X` pasa a `: "…"`;
  - recorta a 300 caracteres.

  Los mensajes propios de nuestras funciones (`calculo_en_curso`, `UE001 …`, `perfiles_conserva_admin: …`) pasan intactos. Sobre un mensaje que no es de base no hace daño: como mucho lo recorta.
- **Regla para todo `src/`** (la prueba estática de R11): toda llamada `console.error`, `console.warn`, `console.info` o `console.log` cuyo texto (la llamada completa, aunque ocupe varias líneas) contenga `.message` tiene que pasar ese mensaje por `sanearMensajeDb(` o por `datosParaLogDb(`. La única excepción es una lista cerrada, `MENSAJES_DE_AUTH`, en la prueba: los errores de Auth de `src/app/api/usuarios/route.ts` (al deshacer el usuario), `src/app/api/usuarios/[id]/route.ts` (al revertir el bloqueo) y `src/lib/usuarios/errores-auth.ts`, que no traen valores de fila. En particular, la prueba falla con cualquier `.error.message` dentro de un `console.*` fuera de `sanearMensajeDb`. Hoy son 24 llamadas: 21 pasan a `sanearMensajeDb` y 3 quedan en la lista.
- La prueba también prohíbe `.details` dentro de un `console.*` de `src/`.

**Riesgo:** al depurar se pierde `details`. El `code` y el mensaje saneado bastan para ubicar la restricción. Los `details` que lee la lógica (DE001 `demasiado_grande`, en `deshacer-reglas.ts`) no cambian: solo se toca lo que va al log.

### 3.9 D-14: suministro de la CI

**Archivos:** `.github/workflows/ci.yml`, `.github/dependabot.yml` (nuevo), `package-lock.json`.

**Acciones por SHA.** Los cuatro `uses:` (`actions/checkout@v4` y `actions/setup-node@v4`, en los dos trabajos) pasan a `actions/checkout@<sha de 40> # v4.x.y`. El SHA se resuelve con `gh api repos/actions/checkout/git/ref/tags/v4.x.y`; si la etiqueta es anotada, se sigue a `…/git/tags/<sha>` hasta el commit. **No se copia ningún SHA de memoria.** **Construido:** las dos acciones quedaron en `v4.4.0` y los SHA se resolvieron con `git ls-remote` contra los repositorios de `actions/checkout` y `actions/setup-node` (la línea `^{}` da el commit de una etiqueta anotada), no con `gh api` (§15).

**`.github/dependabot.yml`:**

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: "/"
    schedule: { interval: weekly, day: monday, time: "06:00", timezone: America/Lima }
    open-pull-requests-limit: 5
    commit-message: { prefix: "Dependencias" }
    groups:
      desarrollo: { dependency-type: development, update-types: [minor, patch] }
    ignore:
      - dependency-name: "xlsx"            # alias fijo npm:@e965/xlsx@0.20.3 (C2, S-05): se cambia solo con decisión
      - dependency-name: "*"
        update-types: ["version-update:semver-major"]   # un salto mayor (Next, React, zod…) pide su propia ficha
  - package-ecosystem: github-actions
    directory: "/"
    schedule: { interval: weekly, day: monday, time: "06:00", timezone: America/Lima }
    commit-message: { prefix: "Dependencias" }
```

Dependabot actualiza las acciones fijadas por SHA y conserva el comentario de versión. Sus PR corren la CI (`pull_request`) sin secretos y **no se fusionan solas**. Railway despliega solo la rama principal.

**`npm audit fix` sin `--force`.** Hoy hay 9 avisos, todos de desarrollo: `vite` alto y directo, `cross-spawn` crítico transitivo, y la familia `@typescript-eslint` y `minimatch` moderada. Se aceptan solo los cambios del lockfile que no tocan dependencias de producción. Después tienen que pasar las cuatro puertas: lint, `tsc`, `vitest` y `build`. Si algo pide `--force` o rompe una puerta, se deja para que lo proponga Dependabot y se anota. `npm audit --omit=dev` tiene que seguir en 0.

**Construido:** `npm audit fix` sin `--force` actualizó `vite`, `cross-spawn`, la familia `@typescript-eslint`, `minimatch` y `semver`. Arrastró dos cambios del lockfile en dependencias de producción, los dos compatibles: `semver` 7.8.6 dentro de `sharp`, que además cierra un aviso nuevo de producción, y `source-map-js` 1.3.0, que pide `postcss`. Se aceptaron porque no cambian ninguna versión mayor y las cuatro puertas pasaron. `npm audit` y `npm audit --omit=dev` quedan en 0 (§15).

**Opcional, si hay red:** cotejar `@e965/xlsx@0.20.3` contra los sha256 del tarball oficial que lista la auditoría (S-05, «Pendiente»), con `npm pack` y `sha256sum`. Es solo lectura y se anota el resultado.

### 3.10 D-17: `.env.local.example`

El comentario de `URL_PUBLICA` dice hoy «Sin ella se usa el origen de la petición», que es lo contrario de `src/lib/correo/configuracion.ts` (hallazgo M1 de 08h). Pasa a:

```
# Base del enlace «Ver en Vector2» dentro del correo a SA (https://...). OBLIGATORIA para el envío automático:
# sin ella el servidor no envía, y la vista previa y el respaldo «Abrir en mi correo» van sin ese enlace.
# Nunca se usa el origen de la petición (la cabecera Host la controla quien llama).
URL_PUBLICA=
```

En el mismo archivo se documenta `CSP_SOLO_OBSERVAR` (§3.2, hallazgo I2):

```
# Interruptor de emergencia de la CSP (SEG 1, decisión 509). Solo vale "1": vuelve a solo observar (Report-Only).
# Cualquier otro valor, o vacía, deja la CSP aplicada. Se lee AL CONSTRUIR (next.config → routes-manifest):
# cambiarla exige reconstruir; ponerla solo al arrancar no hace nada. En Railway, cambiar la variable redespliega.
CSP_SOLO_OBSERVAR=
```

### 3.11 D-02: «Cerrar sesión» cierra solo este dispositivo

**Archivo:** `src/components/layout/boton-salir.tsx`.

- La línea 25 pasa de `await supabaseBrowser().auth.signOut();` a `await supabaseBrowser().auth.signOut({ scope: "local" });`.
- Con `scope: "local"`, `auth-js` 2.117.2 **sí revoca esa sesión en el servidor**: `_signOut` llama a `this.admin.signOut(accessToken, scope)` (`GoTrueClient.js:3436`) y después borra la sesión guardada, con lo que desaparece la cookie. Las demás sesiones de la persona (otro navegador, el teléfono) siguen abiertas.
- `cuenta-bloqueada.tsx` usa el mismo `BotonSalir`, así que queda cubierto sin tocarlo.
- Para cerrar todo desde un equipo compartido, la persona cambia su contraseña en «Mi cuenta» (§3.6), que cierra las demás. Un admin lo consigue con «Desactivar».
- **R15**, prueba estática: no puede quedar en `src/` ninguna llamada `signOut()` sin `scope`. La prueba mira código, no comentarios: `src/lib/catalogos/instancia.ts:88` y `:97` nombran `signOut()` en comentarios. `frontend` los actualiza a `signOut({ scope: "local" })` para que la búsqueda pueda ser simple, o la prueba quita los comentarios antes de buscar.

## 4. Pantallas

### 4.1 «Mi cuenta» (`/cuenta`, nueva, los cuatro roles)

- **Acceso:** entrada «Mi cuenta» en el pie del menú lateral (`sidebar.tsx`), junto a «Cerrar sesión», con el mismo estilo de enlace de texto.
  - **Lleva ícono y rótulo** (hallazgo M11). El ícono va en `iconos-menu.tsx` con el mismo tamaño y trazo que los demás. Cuando UX 11 pliegue el menú (reserva 508), «Mi cuenta» queda como ícono con nombre accesible («Mi cuenta», en `aria-label` o en un texto `sr-only`) y `title`, igual que las demás entradas plegadas. Mientras el menú no se pliegue, se ven los dos.
  - SEG 1 respeta lo que UX 10 y UX 12 hayan dejado en `sidebar.tsx`.
- **«Tus datos»** (solo lectura): nombre, correo y rol. Debajo, la línea: «Para cambiar tu nombre o tu correo, pídeselo a un administrador.»
- **«Cambiar contraseña»**, con estos campos:
  - Contraseña actual (`autocomplete="current-password"`, `maxLength` 72);
  - Contraseña nueva (`new-password`, `maxLength` 72, con la pista «Mínimo 8 caracteres.», que sale de `MIN_PASSWORD`);
  - Repite la contraseña nueva;
  - **aviso fijo, sin casilla**, encima del botón: «Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.»;
  - botón «Guardar contraseña».
- **Validaciones en pantalla** (pura, `validarClaveNueva`, que pasa de `src/app/(app)/usuarios/clave-nueva.ts` a `src/lib/usuarios/clave-nueva.ts` para compartirla):
  - contraseña actual obligatoria;
  - entre `MIN_PASSWORD` (8) y 72 caracteres;
  - las dos copias iguales;
  - la nueva distinta de la actual.
- **Mensajes:**
  - **400 `clave_actual_incorrecta`**, bajo el campo de la actual: «La contraseña actual no es correcta.»;
  - **400 por contraseña débil o filtrada**, bajo el campo de la nueva: el texto del servidor;
  - **409 `reautenticacion_requerida`** y **429**: el texto del servidor en un `Alert`;
  - **éxito**: «Listo: tu contraseña cambió. Este equipo sigue conectado; tus sesiones en otros dispositivos se cerraron.»

  Después del éxito, los campos se vacían. **La pantalla no navega ni cierra la sesión.**

### 4.2 Usuarios: diálogo «Cambiar contraseña» (admin)

- **En la fila de otro usuario**, el diálogo actual (`dialogo-clave.tsx`) **no suma ninguna casilla**. Su descripción pasa a: «Usuario *correo*. La contraseña anterior deja de valer en cuanto se guarda. Se cerrarán sus sesiones abiertas.». La última frase es la constante `AVISO_SESIONES_OTRO` (§3.5.3).
- El diálogo manda solo `{ password }`, nunca junto con nombre, rol o estado (§3.5.2).
- **Tras guardar:** el aviso sigue siendo el de antes, «Contraseña de *correo* actualizada.». La especificación lo citaba como «Contraseña cambiada.», pero ese no era el texto vigente y no se cambió (§15).
- **En la fila propia** (la del admin que mira), **no aparece la acción «Clave»** («Cambiar contraseña»). En su lugar va un enlace «Mi cuenta» (`EnlaceBoton`) a `/cuenta`. La lista de Usuarios no tiene tarjetas en el celular (la especificación las suponía): es la misma tabla en todos los anchos (§15). El servidor rechaza el intento igual (409 `usar_mi_cuenta`, §3.5.2).

### 4.3 Usuarios › «Historial» (nueva pestaña, solo admin)

- **Pestañas** «Usuarios» y «Historial» con `usePestanaUrl` (`?pestana=historial`). El gerente de compras no ve la pestaña.
- **Filtros:**
  - «Usuario»: «Todos», más la **unión** de los perfiles actuales y de los `objetivos` del historial (§3.5.5), sin repetir, ordenada por correo. Los que ya no existen salen con «(eliminado)». Así se puede filtrar por una cuenta borrada (hallazgo M12);
  - «Acción»: el catálogo en texto llano;
  - con la regla del arreglo 12 de UX 3 para la barra de filtros.
- **Tabla** (`DataTable`, tarjetas en el celular según el patrón de UX 5):

| Columna | Contenido |
|---|---|
| Cuándo | `instantePantalla` en hora de Lima |
| Quién | `actor_nombre ?? actor_email`, con el rol en letra chica |
| A quién | `objetivo_email`, más «(eliminado)» si `objetivo_vigente` es falso |
| Qué | `describirEvento(e)`: «Creó el usuario (planner)», «Cambió el rol: comprador → planner», «Cambió el nombre: — → Ana», «Desactivó», «Reactivó», «Cambió la contraseña», «Eliminó el usuario», «Cambió su propia contraseña» |

- «Mostrar más», con el cursor `siguiente`.
- **Vacío:** «Todavía no hay cambios registrados. El historial empieza con la versión 0.36.0.». No hay relleno hacia atrás: antes no había nada que registrar.
- **Nunca se muestra** una contraseña ni un dato que no sea correo, nombre, rol o estado.

### 4.4 Errores comunes que puede ver cualquiera

- **429** en Recalcular o en los importadores: el mensaje del servidor en el `Alert` de la pantalla. El cliente `api` ya muestra `error` y, desde SEG 1, `ErrorApi` guarda la espera de `Retry-After`. En «Mi cuenta», tras un 429 el botón espera lo que pide `Retry-After` y el foco va al `Alert`.
- **429 en los pasos de la IA** (propuesta y evaluación, construido además de lo especificado, §15): el bucle no corta la corrida. Espera lo que pide `Retry-After` y vuelve a llamar, hasta 3 veces seguidas (`REINTENTOS_LIMITE`). Mientras espera se ve «Esperando unos N minutos por el límite de solicitudes… se reintenta solo. «Detener» corta la espera.», y «Detener» la corta en el acto (`esperarMs` con `AbortSignal`, también al desmontar).
- **403 `origen_no_permitido`**: no debería verse en el uso normal. Si se ve, sale el texto del servidor.

### 4.5 Qué ve cada rol

| | Mi cuenta | Usuarios › lista | Usuarios › Historial | Cambiar la contraseña de otro (cierra sus sesiones) |
|---|---|---|---|---|
| Admin | sí | edita (su propia contraseña, solo en Mi cuenta) | sí | sí |
| Gerente de compras | sí | solo lectura (decisión 277) | no | no |
| Planner | sí | no | no | no |
| Comprador | sí | no | no | no |

«Cerrar sesión» cierra solo el dispositivo donde se pulsa, para los cuatro roles (§3.11).

## 5. Reglas de negocio (cada una con su prueba vitest)

| # | Regla | Prueba |
|---|---|---|
| R1 | En producción, las tres creaciones de cliente de Supabase pasan `secure: true`. Nunca `httpOnly: true`, nunca otro `maxAge` y nunca otro `sameSite` | `tests/seg1.cookies.test.ts` (pura y estática sobre los tres archivos) |
| R2 | Por defecto, la CSP completa va **aplicada**, incluye `frame-ancestors 'none'` y no hay `Report-Only`. Con `soloObservar` vuelve exactamente lo de hoy. `next.config.ts` solo activa `soloObservar` con el valor exacto `"1"` | `tests/seguridad.cabeceras.test.ts` |
| R3 | Una petición a `/api`, **con cualquier método**, con `Sec-Fetch-Site` distinto de `same-origin` y `none`, o sin ella pero con `Origin` ajeno, mal formado o `"null"`, se rechaza con 403 `origen_no_permitido` en `requireUser` **antes de crear el cliente de Supabase o tocar la base**. Sin las dos cabeceras, pasa. Los cuatro guards heredan el rechazo. El matcher de `src/proxy.ts` sigue excluyendo `/api` | `tests/seg1.origen.test.ts` (matriz pura), `tests/seg1.guard-origen.test.ts` (`next/headers` simulado; `supabaseServer` simulado que falla si se llama; los cuatro guards) y estática sobre `src/proxy.ts` (el matcher conserva `(?!api` y no contiene `/api/:path*`) |
| R4 | El sistema conserva siempre al menos un admin activo, también con dos cambios simultáneos y al eliminar por Auth | `tests/usuarios.reglas.test.ts` (TS) y la integración de §6.2 (concurrencia real) |
| R5 | Cada creación, cambio de nombre, de rol o de estado, cambio de contraseña (de otro o propio) y eliminación deja exactamente los eventos de su catálogo de ocho, con actor, objetivo y el mismo `solicitud_id` por petición. Un PATCH que no cambia nada no deja eventos | `tests/seg1.usuarios-eventos.test.ts` (`eventosDeCambio`) y `tests/seg1.usuarios-rutas.test.ts` |
| R6 | Ninguna acción de Vector2, salvo «Cerrar sesión», cierra la sesión del equipo en uso. (a) Un PATCH con `password` sobre uno mismo responde 409 `usar_mi_cuenta` sin tocar Auth. (b) «Mi cuenta» cambia la contraseña con `auth.updateUser` del cliente de sesión y nunca llama a `admin.updateUserById` ni a `signOut`. (c) `.auth.updateUser(` **solo** aparece en `src/app/api/cuenta/clave/route.ts`. (d) `scope: "global"` no aparece en `src/` | `tests/seg1.cuenta-clave.test.ts`, `tests/seg1.usuarios-rutas.test.ts` y estática (c y d) |
| R7 | Un cambio de perfil y sus eventos se escriben juntos (función atómica). El evento de una acción solo de Auth se inserta **apenas Auth responde bien**, antes de cualquier otro paso. Si esa inserción falla, la acción no se deshace, se registra en el log sin correos y la respuesta es de éxito. Un PATCH con `password` y cualquier otro campo se rechaza con 400 `clave_sola` antes de tocar Auth | `tests/seg1.usuarios-rutas.test.ts` y `tests/usuarios.esquemas.test.ts` |
| R8 | El cambio propio de contraseña exige la actual y se frena a las 5 solicitudes en 15 minutos por perfil | `tests/seg1.cuenta-clave.test.ts` |
| R9 | `usuario_eventos.antes` y `.despues` solo llevan `email`, `nombre`, `rol` y `activo`. Ninguna ruta pone ahí `password`, `clave_*` ni tokens | `tests/seg1.usuarios-eventos.test.ts` (`fotoPerfil`) y humo e integración (el trigger lo rechaza) |
| R10 | Cada ruta de la tabla de §3.7 llama a `frenoDeFrecuencia` con su grupo justo después del guard, y antes de `leerCuerpo` y de cualquier consulta. Pasado el tope responde 429 con `Retry-After`. Los perfiles no se estorban entre sí. Dos cargas del módulo comparten el mismo contador (`globalThis[Symbol.for("vector2.limites")]`) | `tests/seg1.limites.test.ts` (puro, con `vi.resetModules()` y una segunda importación, y estático con el analizador de guards) |
| R11 | Ningún log de `src/` lleva `details`. Todo `.message` dentro de un `console.*` pasa por `sanearMensajeDb` o `datosParaLogDb`, salvo la lista cerrada `MENSAJES_DE_AUTH` (§3.8). En particular, ningún `.error.message` en un `console.*` fuera de `sanearMensajeDb` | `tests/seg1.errores-db.test.ts` (pura y estática sobre `src/`) |
| R12 | Todo `uses:` de `.github/workflows/*.yml` está fijado a un SHA de 40 caracteres hexadecimales. `dependabot.yml` tiene `npm` y `github-actions` semanales | `tests/seg1.ci.test.ts` (lectura de texto, sin librería YAML) |
| R13 | Toda respuesta lleva `X-Robots-Tag: noindex, nofollow` | `tests/seguridad.cabeceras.test.ts` |
| R14 | `.env.local.example` no dice que se use el origen de la petición, y documenta `CSP_SOLO_OBSERVAR` diciendo que solo vale `1` y que exige reconstruir | `tests/seg1.env-ejemplo.test.ts` |
| R15 | «Cerrar sesión» cierra solo este dispositivo: `boton-salir.tsx` llama a `signOut({ scope: "local" })` y en `src/` no queda ninguna llamada `signOut()` sin `scope` | `tests/seg1.cerrar-sesion.test.ts` (estática) |
| R16 | Toda contraseña nueva (crear, editar y «Mi cuenta») tiene entre 8 (`MIN_PASSWORD`, sin cambios) y 72 caracteres; `clave_actual`, entre 1 y 72 | `tests/usuarios.esquemas.test.ts` |

## 6. Criterios de aceptación · hito BC

### 6.1 Pruebas unitarias (vitest, node, `*.test.ts`)

Las de §5, más estas:

- **`tests/api.guards.analizador.ts` y `tests/api.guards.estatico.test.ts`:** `POST /api/cuenta/clave` registrada como escritura abierta a todos los roles (decisión 509) y `GET /api/usuarios/eventos` con `requireAdmin`.
- **`tests/seg1.guard-origen.test.ts`:** con `next/headers` simulado:
  - `sec-fetch-site: cross-site` y `same-site` → 403 `origen_no_permitido` en `requireUser`, `requirePlanner`, `requireVerUsuarios` y `requireAdmin`, sin llamar a `supabaseServer` ni a `supabaseAdmin`;
  - `same-origin` y `none` → sigue al flujo de hoy (401 sin sesión, en el simulado);
  - sin `sec-fetch-site` y `origin: https://otro.example` → 403; `origin: "null"` → 403; `origin` del propio host (por `x-forwarded-host` o `host`) → pasa;
  - sin ninguna de las dos → pasa.
- **`tests/seg1.usuarios-rutas.test.ts`**, con Supabase simulado (cliente admin, `rpc` y `auth.admin.*`):
  - PATCH con `password` sobre otro: llama a `updateUserById(id, { password })`, inserta `cambiar_clave` justo después y no llama a `rpc`. Responde `200 { data: perfil }`;
  - PATCH con `password` y `rol` (o `nombre`, o `activo`): 400 `clave_sola` y `updateUserById` no se llama;
  - PATCH con `password` sobre uno mismo: 409 `usar_mi_cuenta` y `updateUserById` no se llama;
  - si la inserción del evento falla tras un cambio de contraseña: `200`, la contraseña cambiada y un `console.error` sin correos;
  - `rpc` se llama con `{ p: { modo, objetivo_id, solicitud_id, actor, cambios } }`;
  - si `rpc` responde `perfiles_conserva_admin`: 409 `ultimo_admin`, con el bloqueo revertido si lo hubo;
  - DELETE con `deleteUser` fallido y estado nuevo sin otro admin: 409 con el mensaje de la regla;
  - ningún cuerpo de inserción en `usuario_eventos` contiene la contraseña (se busca el literal en el JSON enviado).
- **`tests/seg1.cuenta-clave.test.ts`:**
  - contraseña actual errónea: 400 `clave_actual_incorrecta` y `updateUser` no se llama;
  - correcta: `signInWithPassword` del cliente desechable, la revocación de esa sesión de prueba, y después **una** llamada a `auth.updateUser({ password })` del cliente de sesión (`supabaseServer`). Nunca `admin.updateUserById` y nunca `signOut` del cliente de sesión. El evento `cambiar_clave_propia` se inserta después de que `updateUser` respondió bien;
  - `updateUser` con `weak_password` → 400; con `reauthentication_needed` → 409 `reautenticacion_requerida`; en los dos casos sin evento;
  - cuerpo con `cerrar_otras` → 400 (`.strict()`);
  - `clave_nueva` de 7 o de 73 caracteres → 400;
  - la sexta solicitud en 15 minutos: 429.
- **`tests/usuarios.errores-auth.test.ts`:** los tres casos nuevos de `describirErrorAuth` y que `reauthentication_needed` no cae en «La contraseña no cumple los requisitos».
- **`tests/seg1.usuarios-eventos-api.test.ts`:** `GET /api/usuarios/eventos` filtra, pagina con cursor, devuelve `objetivos` solo en la primera página (con un objetivo eliminado marcado `vigente: false`), responde 403 al gerente y 404 con un cursor inexistente.
- **Vistas puras de pantalla** (`renderToStaticMarkup`, como en UX 9):
  - `describirEvento` para las ocho acciones;
  - el diálogo de otro usuario muestra «Se cerrarán sus sesiones abiertas.» y no tiene casilla;
  - la fila propia lleva el enlace «Mi cuenta» y no la acción «Cambiar contraseña»;
  - «Mi cuenta» muestra el aviso «Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.» y no tiene casilla;
  - la entrada «Mi cuenta» del menú tiene ícono y nombre accesible;
  - el envío del diálogo de contraseña de admin manda solo `{ password }`.

### 6.2 Integración (Postgres real, `tests/integracion/usuarios-auditoria.int.test.ts`)

- **Preparación:** antes de los casos del último admin, se desactivan los demás admins de la semilla para que quede exactamente uno activo (como en el humo, §2.1.5).
- **Dos conexiones:** con dos admins activos, A degrada a B y B degrada a A a la vez. Exactamente una confirma, la otra recibe `check_violation` con `perfiles_conserva_admin`, y al final queda un admin activo. Lo mismo con «desactivar» y con `delete from auth.users` en el stub local, que cae en cascada.
- **`guardar_perfil_usuario`:**
  - `crear` deja el perfil y un evento;
  - `editar` con rol y activo deja dos eventos con el mismo `solicitud_id`;
  - `editar` con `email` en `cambios` responde `UE002` y no cambia nada;
  - un error del trigger no deja ni el cambio ni los eventos.
- **`usuario_eventos`:**
  - `update`, `delete` y `truncate` rechazados para `service_role`;
  - insertar con `antes` que lleva `password`, o con una acción desconocida (por ejemplo, `cerrar_sesiones`), rechazado;
  - `anon` y `authenticated` sin privilegios; `service_role` solo con `select` e `insert`.
- **Deriva de tipos** en verde, con `TABLAS_SOLO_EN_PRODUCCION` vacío.

### 6.3 Comprobaciones antes de publicar (QA, en Chromium local)

Se hacen con `npm run build && npm start` en local, en `google-chrome` (está en `/usr/bin/google-chrome`), con DevTools abiertas. En **Console** se filtra por «Content Security Policy» y «Refused». En **Network** se buscan peticiones `(blocked:csp)`. Se entra con un **usuario de prueba**, no con la cuenta de Javier. La base es la de producción, así que no se aplica ninguna importación ni se guarda nada salvo lo que se indica.

1. **El interruptor se fija al construir** (hallazgo I2):
   - `npm run build && npm start`: `curl -sI http://localhost:3000/login` muestra `Content-Security-Policy` completa, sin `-Report-Only`, y `X-Robots-Tag: noindex, nofollow`;
   - parar y arrancar con `CSP_SOLO_OBSERVAR=1 npm start`, **sin reconstruir**: las cabeceras **no cambian**;
   - `CSP_SOLO_OBSERVAR=1 npm run build && npm start`: vuelve lo de hoy (`frame-ancestors 'none'` aplicada y la completa en `Report-Only`);
   - `CSP_SOLO_OBSERVAR=true npm run build && npm start`: la CSP sigue aplicada;
   - reconstruir sin la variable para el resto del recorrido.
2. `/login` → Inicio → Flujo: **descargar el Excel** desde la tarjeta de totales. También en Compras › Registro, en la Mesa (Excel de cinco hojas) y en Proyección (libro).
3. **Importar Excel:** Maestros › Marcas › Importar, elegir un `.xlsx` y un `.csv` y llegar a la vista previa. **No aplicar.**
4. **Fotos:** con la emulación de iPhone de DevTools, ir a Compras › Fotos, elegir un JPEG y ver su vista previa. Solo en un borrador de prueba: subirla, abrir el visor grande (URL firmada de Supabase) y quitarla.
5. **Vista previa del correo a SA:** en una compra en «Aprobación SA», abrir el diálogo del correo. El iframe se pinta con estilos y sin avisos.
6. Abrir y cerrar un `Modal`, una confirmación, una `Ayuda` y el menú del celular.
7. **Cero violaciones** en la consola durante todo el recorrido. Si aparece alguna, no se publica: se corrige la política o se construye con `CSP_SOLO_OBSERVAR=1` y se anota.
8. **Origen** (`curl` local):
   - `curl -i -X POST -H 'Origin: https://otro.example' -H 'Content-Type: application/json' localhost:3000/api/usuarios -d '{}'` → `403 origen_no_permitido`;
   - lo mismo con `-H 'Sec-Fetch-Site: cross-site'` → 403;
   - `curl -i -H 'Sec-Fetch-Site: cross-site' localhost:3000/api/usuarios` (un GET) → 403;
   - sin `Origin` ni `Sec-Fetch-Site` → `401` del guard;
   - en la app, guardar algo cualquiera (por ejemplo, un filtro o una nota de un borrador de prueba) y descargar un Excel funcionan; en Network, las peticiones a `/api` llevan `Sec-Fetch-Site: same-origin`.
9. **Cerrar sesión local:** con el usuario de prueba abierto en dos perfiles de Chrome, «Cerrar sesión» en uno lo lleva a `/login` y el otro sigue dentro al navegar.

### 6.4 Checklist manual (sección **BC** de `docs/pruebas/cowork-checklist.md`, en producción con `0.36.0 · SEG 1`)

Para contar sesiones se usa, en el SQL Editor del panel y solo para leer, `select count(*) from auth.sessions where user_id = '<id del usuario de prueba>';`. Los pasos con el usuario de prueba en producción los hace Javier.

**BC-A · Sesiones** (laptop y teléfono de Javier)

1. **Antes de publicar:** Javier tiene sesión abierta en la laptop y en el teléfono.
2. **Después de publicar:** sigue usando las dos sin volver a entrar.
3. Pasada al menos una hora de uso, en DevTools › Application › Cookies, `sb-…-auth-token` muestra ✓ en **Secure**, ✗ en **HttpOnly** y **Lax**. Las dos sesiones siguen abiertas.
4. **Cerrar sesión en la laptop no te saca del teléfono.** «Cerrar sesión» en la laptop lleva a `/login`; en el teléfono, al navegar a otra pantalla, sigue dentro. Volver a entrar en la laptop funciona igual que antes.

**BC-B · CSP en uso real**

1. En la laptop, repetir §6.3, pasos 2 a 6, en producción: cero violaciones.
2. En el **iPhone (Safari)**: subir una foto desde la cámara y abrir la vista previa del correo a SA.
3. En el **Android (Chrome)**: lo mismo.
4. Si algo falla, poner `CSP_SOLO_OBSERVAR=1` en Railway y avisar.
5. **Cambiar una variable en Railway dispara un build nuevo.** Javier crea una variable inocua (`SEG1_PRUEBA_BUILD=1`), mira en Deployments que el despliegue que arranca tiene fase de **Build** (no solo de Deploy), y después la borra. Si no hay build, se anota: el interruptor de la CSP exige además disparar un build (§3.2).

**BC-C · Origen**

1. QA repite §6.3, paso 8, contra producción con `curl`.
2. El uso normal no da ningún 403.

**BC-D · Mi cuenta** (Javier, con un usuario de prueba abierto en dos navegadores, A y B)

1. Con el usuario de prueba abierto en A y en B, el conteo de `auth.sessions` da al menos 2.
2. En A, Mi cuenta: se ve el aviso «Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.». Cambiar la contraseña: aparece el aviso de éxito y A **sigue dentro** al navegar a otra pantalla.
3. En B, la siguiente navegación lleva a `/login`.
4. El conteo de `auth.sessions` da **1** (la de A). Si da 0 y A también cae a `/login`, se cumplió el riesgo de §9: se detiene el hito y se avisa.
5. En una ventana privada, entrar con la contraseña nueva funciona y con la vieja no.
6. Con una contraseña actual errónea aparece el mensaje bajo el campo. Al sexto intento seguido aparece el aviso de espera.
7. Solo si los pasos 2 a 4 salieron bien, y si Javier quiere: repetir con su propia cuenta desde la laptop. El teléfono pide volver a entrar; la laptop sigue.

**BC-E · Cambiar la contraseña de otro** (Javier como admin, sobre un usuario de prueba con sesión abierta en otro navegador)

1. El diálogo dice «Se cerrarán sus sesiones abiertas.». Tras guardar, el conteo de `auth.sessions` del usuario de prueba da **0**, y en su navegador la siguiente navegación lleva a `/login`. Entra con la contraseña nueva. **Si sigue dentro**, el aviso es falso: se aplica el texto alternativo de §3.5.3 antes de cerrar el hito.
2. La sesión del admin sigue abierta.
3. En la fila propia no aparece «Cambiar contraseña»; aparece «Mi cuenta».

**BC-F · Historial**

1. Usuarios › Historial muestra cada acción de BC-D, BC-E y BC-G con quién, a quién y qué. Ninguna contraseña aparece.
2. Los filtros por usuario y por acción y «Mostrar más» funcionan. El filtro «Usuario» incluye al usuario eliminado en BC-G, marcado «(eliminado)».
3. Como gerente de compras, la pestaña no aparece.

**BC-G · Último admin** (producción tiene **2 admins reales**)

1. Quitarse el rol de admin a uno mismo da el mensaje de siempre.
2. **Con un admin de prueba**, creado para esto: degradarlo funciona y queda en el Historial. Después, eliminarlo. **Nunca se degrada, desactiva ni elimina al segundo admin real.**
3. **Eliminar un usuario de prueba no admin funciona.** Esto confirma que el trigger no estorba la cascada de Auth (§2.1.4).

**BC-H · Límites**

Un Recalcular normal y una importación normal (previsualizar y aplicar) funcionan sin aviso. El 429 lo prueba QA con un bucle local, no Javier.

**BC-I · Base**

1. El advisor `no_primary_key` ya no lista `prueba_conexion`.
2. `migraciones_aplicadas` tiene `0059_auditoria_usuarios` y `0060_borrar_prueba_conexion`.

## 7. Fuera de alcance

- **Por decisión de Javier:**
  - MFA (D-01, cualquier rol);
  - tope de sesión e inactividad (D-03);
  - cambios en `.claude/settings.json` (D-05);
  - cambios en «Sessions» del panel;
  - subir el largo mínimo de la contraseña: se queda en 8.
- **`HttpOnly` y el login por servidor** (D-04, S-04): exigen rehacer login y logout (§3.1.4).
- **CSP etapa 2 con nonce** (D-07): exige `/login` dinámica y su propia ficha. Ahí vuelve `Report-Only`.
- **Recuperación de contraseña por correo**, clave temporal de un solo uso y forzar el cambio en el primer ingreso (resto de D-02).
- **Cerrar las sesiones de otra persona sin cambiarle la contraseña** (S-03): no hay forma por id en el SDK. Hoy el corte garantizado es Desactivar (§3.5.3).
- **«Cerrar mis otras sesiones» sin cambiar la contraseña**: no se ofrece en SEG 1.
- **Chequeo de origen en las páginas** (Server Components): las páginas no mutan, y D-08 es de la API.
- **Login con freno propio** (D-10): depende de los límites de Auth del panel (§10.1).
- **Eventos de maestros** (resto de D-06): Marcas, Tiendas, Árbol y demás, después.
- **Límite en lecturas pesadas** (resto de D-09) y alerta de reinicios.
- **Lo demás del diagnóstico:**
  - retención de datos personales y `usuario_nombre` (D-13);
  - «Mis GM» (D-15, decisión tomada);
  - PWA (D-19);
  - monitoreo, respaldos ensayados y RPO/RTO (D-20; los respaldos van como tarea de Javier en §10.5);
  - correo del primer admin en `0000_base.sql` (S-14).
- **`robots.txt` público** (§3.4).

## 8. Lotes, orden y commits

SEG 1 arranca cuando UX 12 (`0.35.6`) ya está en la rama principal.

| Lote | Agente | Contenido | Commit |
|---|---|---|---|
| A | `datos` (opus) | `0059` y `0060`, `humo-0059.sql`, integración de §6.2, listas de inmutabilidad y permisos, tipos y deriva. Aplica en Vector2 la `0059` y la `0060` antes de publicar; la `0060`, con la confirmación de Javier (§2.2). Actualiza el registro de §5 de `PLAN.md` | `SEG 1: migraciones 0059 (auditoría de usuarios y último admin) y 0060 (borrar prueba_conexion)` |
| B1 | `backend` (opus) | D-04, D-07 (con el interruptor fijado al construir), D-08 en los guards (`origen.ts`, `guard.ts`, comentario de `validar.ts`), D-18 y D-17. No depende de A: puede ir en paralelo | `SEG 1: cookie Secure, CSP aplicada, rechazo de origen ajeno en los guards y X-Robots-Tag` |
| B2 | `backend` | D-06, D-11 (mapeo 409), D-02 (rutas de usuarios, `POST /api/cuenta/clave`, `sesion-desechable` con solo `verificarClave`, casos nuevos de `errores-auth`, esquemas con 8 a 72 y la contraseña sola). Depende de A | `SEG 1: historial de usuarios, último admin atómico y cambio de contraseña propio` |
| B3 | `backend` | D-09 (limitadores en `globalThis`) y D-12 (todos los `console.*` de §3.8) | `SEG 1: límites de frecuencia en rutas costosas y logs sin valores de fila` |
| B4 | `backend` | D-14 | `SEG 1: acciones de CI por SHA, Dependabot y audit fix de desarrollo` |
| C | `frontend` (opus) | Mi cuenta (con su entrada de menú con ícono y rótulo), aviso en el diálogo de admin, enlace «Mi cuenta» en la fila propia, pestaña Historial con el filtro de usuarios eliminados, «Cerrar sesión» local (§3.11, R15). Depende de B2 | `SEG 1: Mi cuenta, historial de usuarios y cerrar sesión solo en este dispositivo` |
| — | `qa`, `seguridad` (sonnet), `pruebas` (haiku) | §6.3, revisión y VERDE/ÁMBAR/ROJO | — |
| — | `documentador` | Decisión 509, CHANGELOG, PLAN (fila, versiones y reservas), checklist BC, `auditoria-2026-10-total.md` §6 (S-01, S-03, S-04, S-06, S-09 y S-18) y `APP_VERSION = "0.36.0 · SEG 1"` | `SEG 1: documentación de la 0.36.0` |

**Publicación:**

1. `0059` y `0060` aplicadas.
2. Código con las cuatro puertas en verde.
3. §6.3 sin violaciones.
4. Javier confirma en el panel lo de §10.1, punto 3 («Secure password change» apagado), y activa la protección de contraseñas filtradas (punto 1).
5. Despliegue.
6. Hito BC.

La versión vigente al terminar es la que Javier verá al pie del menú: `0.36.0 · SEG 1`.

## 9. Riesgos y casos borde

| Punto | Riesgo | Mitigación |
|---|---|---|
| D-04 | Login local en Safari con `next start` por `http` | La prueba local es en Chromium; en desarrollo no hay `Secure` |
| D-04 | Que alguien añada `httpOnly` «por completar» | R1 lo prohíbe y §3.1.4 explica por qué |
| D-07 | Una violación que el análisis estático no ve (Safari, `srcdoc`) | §6.3, BC-B en dos teléfonos e interruptor `CSP_SOLO_OBSERVAR=1` en Railway |
| D-07 | Que alguien crea que el interruptor funciona sin reconstruir, o lo ponga en `true` | Documentado en `.env.local.example` (R14), solo vale `1` (R2), probado con build y start (§6.3) y confirmado en Railway (BC-B5) |
| D-08 | Un cliente legítimo con `Origin` raro (extensión, vista previa de otra app) | No hay usos legítimos de `/api` desde otro sitio. El 403 deja un aviso en el log y se ve en BC-C |
| D-08 | Que alguien vuelva a meter `/api` en el matcher del proxy y Next empiece a clonar cuerpos antes de autenticar, con corte silencioso a 10 MB | El chequeo está en los guards; la prueba estática de R3 falla si el matcher deja de excluir `/api`, y el comentario de `validar.ts` explica por qué |
| D-08 | Un handler que no empiece por un guard quedaría sin chequeo de origen | `tests/api.guards.estatico.test.ts` ya exige un guard en todo handler |
| D-06 | Acción de Auth hecha y evento no escrito (corte de red) | R7: el evento se escribe apenas Auth responde y, si falla, se registra en el log con ids y sin correos. La auditoría del panel de Auth es la segunda fuente (§10.1) |
| D-06 | Correos copiados en el historial (dato personal) | Igual que `usuario_nombre` hoy; retención en D-13 |
| D-11 | La cascada de Auth corre con otro rol y el trigger falla por permisos, con lo que ningún usuario se podría eliminar | Las acciones referenciales corren como el dueño de `perfiles`. BC-G3 lo prueba en producción. Si fallara, la `0059` se enmienda para no actuar en `DELETE` y el borrado vuelve a quedar con solo la regla de TS |
| D-11 | Dos admins se desactivan a la vez y los dos quedan bloqueados en Auth un instante antes de que uno se revierta | Se acepta: la regla queda cumplida y el bloqueo revertido |
| D-11 | Degradar por error al segundo admin real en el hito | BC-G usa un admin de prueba y lo prohíbe por escrito |
| D-02 | **Si GoTrue cambiara y `updateUser` cerrara también la sesión actual**, quien cambia su contraseña en «Mi cuenta» tendría que volver a entrar en el equipo donde la cambió | Se detecta en el hito BC-D con dos navegadores y un usuario de prueba: el conteo de `auth.sessions` tiene que pasar de 2 a 1 y A tiene que seguir dentro. Si da 0, se detiene el hito, se avisa a Javier y se rediseña. Nadie pierde datos: solo vuelve a entrar con la contraseña nueva |
| D-02 | Que «Secure password change» esté encendido en el panel: GoTrue pediría reautenticación por correo a toda sesión de más de 24 horas, y con sesiones de 400 días «Mi cuenta» fallaría casi siempre | §10.1, punto 3, se confirma antes de publicar. Si pasa, la ruta responde 409 `reautenticacion_requerida` con un texto claro, no el genérico |
| D-02 | Que cambiar la contraseña de otro **no** cierre sus sesiones (la revisión cree que sí, sin confirmar) | BC-E1 lo mide. Si no las cierra, se cambia la constante del aviso (§3.5.3). Desactivar corta siempre |
| D-02 | Verificar la contraseña por inicio de sesión consume el límite de Auth por IP (todas desde Railway) | 5 por 15 minutos por perfil en la app. Pocos usuarios. El 429 de Auth se traduce |
| D-02 | Sesión de prueba sobrante si falla su revocación | El `updateUser` siguiente la cierra igual (cierra todas menos la de la petición). Se registra en el log |
| D-02 | Una contraseña de 72 caracteres con tildes pasa de 72 bytes | Auth la rechaza y `traducirErrorAuth` da 400 |
| D-02 | «Cerrar sesión» local en un equipo compartido deja abiertas las demás sesiones | Es lo que Javier eligió. Para cerrar todo, cambiar la contraseña en «Mi cuenta»; un admin puede desactivar la cuenta |
| D-09 | Un tope que estorba un flujo real | Revisión del máximo de cada cliente al construir (§3.7) y la constante se sube sin migración |
| D-09 | Que cada *bundle* de ruta cree su propio limitador y el tope compartido se multiplique | Limitadores en `globalThis[Symbol.for("vector2.limites")]` (R10) |
| D-12 | Depurar sin `details` | `code`, el mensaje saneado y la restricción bastan. Los `details` usados por la lógica no cambian |
| D-14 | Dependabot abre PR que nadie revisa | Límite de 5, grupo de desarrollo y sin saltos mayores. No se fusionan solas |
| D-16 | `execute_sql` se queda esperando la confirmación del `DROP` | Migración aislada. Javier confirma o la pega en el panel (precedente de la `0039`) |

## 10. Tareas de Javier en paneles (no tocan la duración de la sesión)

### 10.1 Supabase › Authentication

**Antes de publicar la `0.36.0 · SEG 1`, dos tareas que no pueden esperar:**

- **«Secure password change» en OFF** (Authentication › Providers › Email; punto 3). Con esa opción encendida, «Mi cuenta» respondería 409 `reautenticacion_requerida` a casi todos, porque las sesiones duran 400 días y GoTrue pide reautenticación por correo pasadas 24 horas.
- **Activar la protección de contraseñas filtradas** (Attack Protection › Leaked password protection; punto 1). Desde esta versión cada persona fija su propia contraseña en «Mi cuenta», y esta protección rechaza las que aparecen en filtraciones conocidas.

El resto de esta sección se puede hacer después de publicar.

1. **Attack Protection › Leaked password protection:** activar. Cierra S-01 y el advisor `auth_leaked_password_protection`. Puede exigir plan Pro: verificar. Aplica al fijar una contraseña, tanto en «Mi cuenta» como en Usuarios.
2. **Passwords › Minimum length: se queda en 8**, igual que `MIN_PASSWORD`. No se toca. Sin exigir mezcla de caracteres.
3. **Providers › Email: «Secure password change» apagado.** Confirmarlo **antes de publicar**. Si estuviera encendido, GoTrue pediría reautenticación por correo para cambiar la contraseña con `updateUser` en sesiones de más de 24 horas, y «Mi cuenta» respondería 409 `reautenticacion_requerida`. Vector2 ya comprueba la contraseña actual en el servidor.
4. **Sign In / Providers:** confirmar que **«Allow new users to sign up» está apagado** (S-02), que el único proveedor es correo y contraseña y que «Secure email change» está encendido.
5. **Rate Limits:** revisar y anotar los de inicio de sesión, registro, refresco de token y verificación. Recordar que la verificación de contraseña de «Mi cuenta» sale desde la IP de Railway.
6. **Audit logs:** comprobar dónde quedan hoy los eventos de Auth (`auth.audit_log_entries` = 0 en el diagnóstico) y su retención en Logs. Decidir si se escriben también en la base.
7. **Sessions: no tocar.** Ni «Time-box user sessions», ni «Inactivity timeout», ni «Single session per user». Es decisión de Javier. La detección de reuso de tokens de refresco queda como esté.
8. **No activar sin rediseñar antes** (hallazgo M7):
   - **CAPTCHA de Attack Protection.** El login y la verificación de la contraseña actual de «Mi cuenta» hacen `signInWithPassword` sin token de CAPTCHA: los dos dejarían de funcionar;
   - **«Single session per user».** Cada verificación de «Mi cuenta» abre una sesión de prueba, que cerraría la sesión real de la persona. Además contradice «no quiero que mi sesión se cierre».
9. **MFA:** sin cambios en la app. Recomendado, y distinto: MFA en **tu propia cuenta del panel de Supabase**, de GitHub y de Railway. Son las llaves de todo, y eso no cierra ninguna sesión de Vector2.
10. **Verificación periódica de S-10** (SQL Editor, solo lectura). Esta consulta tiene que devolver 0 filas:

    ```sql
    select 'tabla' as tipo, table_name as objeto, grantee, privilege_type
      from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'authenticated')
    union all
    select 'funcion', routine_name, grantee, privilege_type
      from information_schema.role_routine_grants
     where routine_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
    union all
    select 'secuencia', c.relname, r.rol, p.priv
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     cross join (values ('anon'), ('authenticated')) as r(rol)
     cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) as p(priv)
     where n.nspname = 'public' and c.relkind = 'S'
       and has_sequence_privilege(r.rol, c.oid, p.priv);
    ```

    Si sale alguna fila, se revisa con el agente `seguridad`. Opcional: pedir a soporte de Supabase que quite los privilegios por defecto de `supabase_admin` en `public` para `anon` y `authenticated`.

### 10.2 Railway

- Las llaves secretas (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `RESEND_API_KEY`) solo como variables del servicio. Las `NEXT_PUBLIC_*` son las de `vector-two`.
- Miembros del proyecto, solo los necesarios, con MFA en las cuentas.
- **Una sola réplica.** Los límites de frecuencia y las cachés de REND 1 son por proceso.
- Sin entornos de PR con secretos de producción.
- Conocer el interruptor `CSP_SOLO_OBSERVAR=1` (§3.2): solo vale `1` y necesita un build nuevo. BC-B5 confirma si cambiar la variable lo dispara.

### 10.3 GitHub

- **Protección de la rama principal:** sin `force push` ni borrado. Exigir la CI en verde si el flujo de trabajo pasa por PR; si los agentes empujan directo, solo lo primero.
- **Secret scanning y push protection:** activar si el plan del repositorio lo permite.
- **Dependabot alerts y security updates:** activar. Las version updates las trae `.github/dependabot.yml`.
- Revisar las apps y llaves con acceso al repo (Railway y la app de Claude) con permisos mínimos.

### 10.4 Resend

- SPF, DKIM y DMARC del dominio remitente. DMARC empieza en `p=none` con informes y después pasa a `quarantine`.
- Llave de API con permiso solo de envío y solo para ese dominio.
- El rastreo de clics y aperturas sigue apagado (PLAN §2).

### 10.5 Respaldos

- Confirmar los respaldos diarios del plan y su retención. Evaluar **PITR**, que tiene costo.
- Los objetos de Storage (`compras-fotos`) **no** van en el respaldo de la base: decidir cómo se respaldan.
- El ensayo de restauración es de la tanda 3 (D-20).

### 10.6 MCP de Supabase (mitigación opcional de D-05, sin tocar permisos)

Acotar el servidor MCP que usa Claude Code al proyecto `tzjsxzmsvvhxyiooihyq`, con el parámetro de proyecto de su URL o configuración. Así, aunque los permisos sigan en `allow`, una instrucción inyectada no alcanza `lukers-compras` ni otro proyecto de la organización. Es opcional y lo decide Javier.

## 11. Decisión propuesta (509, la registra el `documentador`)

Registrada en `docs/DECISIONES.md` el 2026-12-16, con los desvíos de §15. Lo que sigue es la propuesta tal como se aprobó para construir.

**509 · SEG 1: correcciones del diagnóstico de seguridad del 2026-12-15.**

- **Riesgo aceptado (D-05):** los agentes conservan `apply_migration` y `execute_sql` en `allow` («Mis agentes no necesitan autorización. Otros agentes no pueden escribir en la base de datos»). Mitigación opcional: MCP acotado al proyecto (§10.6).
- **Sesiones (D-01, D-03):** sin caducidad, sin tope de inactividad y sin MFA obligatorio. Publicar SEG 1 no cierra ninguna sesión vigente. Hay tres cierres, todos a propósito:
  - «Cerrar sesión» cierra **solo este dispositivo** (`signOut({ scope: "local" })`, que revoca esa sesión en el servidor);
  - cambiar la propia contraseña en «Mi cuenta» conserva la sesión de este equipo y cierra las demás de esa persona (aceptado por Javier el 2026-12-16);
  - cambiar la contraseña de otra persona cierra sus sesiones (efecto de Auth, verificado en el hito BC-E1). Desactivar corta siempre.
- **Cookie (D-04):** `Secure` en producción, sin `HttpOnly`, con `SameSite=Lax` y 400 días.
- **CSP (D-07):** la etapa 1 se aplica, con el interruptor `CSP_SOLO_OBSERVAR=1` para volver a observar. Se lee al construir y solo vale `1`. `Report-Only` vuelve con la etapa 2.
- **Origen (D-08):** `requireUser`, y con él todos los guards, rechaza con 403 cualquier petición a `/api`, con cualquier método, cuando `Sec-Fetch-Site` no es `same-origin` ni `none`, o cuando falta y el `Origin` es ajeno. Sin las dos cabeceras, pasa. **El proxy sigue sin correr sobre `/api`**, para que Next no clone ni guarde en memoria el cuerpo de cada petición antes de autenticar (`proxyClientMaxBodySize`).
- **Auditoría (D-06):** `usuario_eventos`, de solo inserción, sin FK en el actor ni en el objetivo para sobrevivir al borrado, con un catálogo de ocho acciones y claves de `antes`/`despues` en lista blanca validada por trigger. Pestaña Historial solo para el admin.
- **Último admin (D-11):** trigger `perfiles_conserva_admin` con candado de aviso (`hashtextextended('vector2:perfiles_conserva_admin', 0)`), también contra la cascada de Auth.
- **Contraseña (D-02 parcial):** «Mi cuenta» verifica la actual con un cliente desechable y cambia con `auth.updateUser` del cliente de sesión, desde el servidor. El admin no cambia su propia contraseña desde Usuarios (409 `usar_mi_cuenta`). En el PATCH de admin, la contraseña va sola y su evento se escribe apenas Auth responde. Largo entre 8 (`MIN_PASSWORD`, sin cambios) y 72.
- **Frecuencia (D-09):** topes por perfil y grupo (§3.7), con los limitadores en `globalThis`. La carga de venta queda fuera.
- **Logs (D-12):** sin `details` y con el `message` saneado en todo `console.*` de `src/`, salvo una lista cerrada de errores de Auth.
- **CI (D-14):** acciones por SHA, Dependabot semanal sin saltos mayores y sin `xlsx`, y `npm audit fix` de desarrollo.
- **Segunda excepción a «Migraciones sin `DROP`»:** `0060`, `drop table if exists public.prueba_conexion` sin `cascade`, sola en su archivo y confirmada por Javier si Supabase lo pide. Vale solo para borrar una tabla residual sin dependencias verificada por Javier.
- **S-10:** no se cambia desde una migración (corren como `postgres`); se verifica periódicamente con tablas, funciones y secuencias.
- **D-17 y D-18:** comentario de `URL_PUBLICA` corregido y `X-Robots-Tag: noindex, nofollow`, sin `robots.txt`.
- **Panel:** no activar el CAPTCHA ni «Single session per user» sin rediseñar; «Secure password change» apagado.
- **Versión** `0.36.0 · SEG 1`, después de `0.35.6 · UX 12`. Commits `SEG 1:`. Hito BC.
- *Descartado:*
  - `HttpOnly` con el login de hoy;
  - borrar `auth.sessions` con una función `security definer`;
  - `admin.updateUserById` para el cambio propio (cerraría también la sesión en uso);
  - la casilla «cerrar sus sesiones» con inicio de sesión desechable y `signOut` global, y la casilla «cerrar mis otras sesiones»;
  - el chequeo de origen en el proxy con `/api` en el matcher, con o sin `proxyClientMaxBodySize`;
  - subir el mínimo de contraseña a 12;
  - un receptor de informes de CSP;
  - `robots.txt` público;
  - FK `on delete set null` en el historial de usuarios.

## 12. Respuestas de Javier (2026-12-16)

Mandan sobre cualquier otra parte de la ficha.

1. **Contraseña mínima: se queda en 8.** Se borró toda subida a 12 (antes en §3.5.2, en la pista de §4.1, en §9, en §10.1 punto 2, en §11, en la pregunta 2 y en BC-D6). `MIN_PASSWORD` no cambia y no hay tarea de panel que la suba.
2. **«Cerrar sesión» cierra solo este dispositivo** (`scope: "local"`): §3.11, R15 y BC-A4 («Cerrar sesión en la laptop no te saca del teléfono»). Se corrigieron §1.2 y §7.
3. **Cambiar la propia contraseña en «Mi cuenta» conserva la sesión del equipo en uso y cierra las demás de esa persona.** Javier lo aceptó porque no se puede confirmar si `admin.updateUserById({ password })` revoca todas las sesiones, y la revisión cree que sí. Por eso:
   - «Mi cuenta» verifica la actual con el cliente desechable y cambia con `(await supabaseServer()).auth.updateUser({ password })` (§3.6);
   - la casilla pasó a ser un aviso fijo (§4.1);
   - se quitaron `cerrarTodasLasSesiones` y la casilla del admin (§3.5.3, §3.6.1, §4.2);
   - el diálogo del admin avisa que se cerrarán las sesiones de la otra persona (§4.2);
   - el admin no cambia su propia contraseña desde Usuarios: 409 `usar_mi_cuenta` en el servidor y la acción oculta en la pantalla (§3.5.2, §4.2);
   - se ajustaron R5, R6 y R7, §9 (riesgo de que `updateUser` cierre también la sesión actual y cómo se detecta), BC-D y BC-E;
   - la verificación con usuario de prueba en producción la hace Javier en el hito.
4. **Siguen vigentes las respuestas del 2026-12-15:**
   - no se toca `.claude/settings.json`;
   - sin tope de sesión, sin cierre por inactividad y sin MFA obligatoria;
   - se borra `prueba_conexion` en la `0060`;
   - el historial de administración de usuarios es solo del admin.
5. **Versión y numeración:** `0.36.0 · SEG 1`, decisión 509, hito BC, migraciones `0059` y `0060`, después de `0.35.6 · UX 12`.

Con esto quedan respondidas las preguntas 1 a 6 de la primera versión (versión, largo mínimo, la propia contraseña desde Usuarios, historial del gerente, casillas de cierre, que ya no existen, y «Cerrar sesión»).

## 13. Revisión incorporada

Revisión independiente del `arquitecto-revisor` (opus) sobre la primera versión.

| Hallazgo | Qué decía | Qué se hizo | Dónde |
|---|---|---|---|
| I1 | Meter `/api/:path*` en el matcher del proxy hace que Next clone y guarde en memoria cada cuerpo, con tope de 10 MB y corte silencioso | Se eligió el chequeo en los guards con `headers()`, para cualquier método, sin tocar el matcher. Se descartó `proxyClientMaxBodySize`. Se corrige el comentario de `validar.ts:7`. Prueba estática del matcher | §3.3, R3, §9, §11 |
| I2 | `CSP_SOLO_OBSERVAR` queda fijado al construir (`routes-manifest`) | Documentado en §3.2 y en `.env.local.example`; solo vale `1`; prueba con build y start; Javier confirma el build de Railway | §3.2, §3.10, §6.3 paso 1, BC-B5, R2, R14 |
| I3 | Los limitadores pueden duplicarse por *bundle* | `globalThis[Symbol.for("vector2.limites")]`, como `epoca-maestros.ts:9` | §3.7, R10 |
| I4 | Un PATCH con `password` más rol o estado puede dejar la contraseña cambiada sin evento si el `rpc` falla | `password` va sola (400 `clave_sola`); el evento se escribe apenas Auth responde; el diálogo nunca los junta | §3.5.2, R7, §6.1 |
| I5 | `email` en `editar` de `guardar_perfil_usuario` | Se quitó de la entrada de `editar`; si llega, `UE002` | §2.1.3, §2.1.5, §6.2 |
| M1 | Faltaban logs de `PostgrestError.message` en D-12 | Se sumaron los nueve sitios; la regla estática cubre todo `.message` en `console.*` y en particular `.error.message` | §3.8, R11 |
| M2 | La llamada es `rpc("guardar_perfil_usuario", { p: {...} })` | Corregido | §2.1.3, §3.5.1, §3.5.2, §6.1 |
| M3 | Llave del candado | `hashtextextended('vector2:perfiles_conserva_admin', 0)` | §2.1.4 |
| M4 | El humo tiene que dejar un solo admin antes de probar «degradar al único admin» | Desactiva primero a los demás admins de la semilla; ídem en la integración | §2.1.5, §6.2 |
| M5 | Son cuatro triggers | Poscondición con los cuatro triggers por nombre y las cuatro funciones | §2.1.2, §2.1.5 |
| M6 | `.max(72)` en las contraseñas | En el esquema común y en `clave_actual` | §3.5, §3.6, R16 |
| M7 | CAPTCHA y «Single session per user» rompen el diseño; revocación opcional con `admin.signOut` | En §10.1 punto 8; la revocación de la sesión de verificación admite las dos formas | §10.1, §3.6.1 |
| M8 | La consulta de S-10 tiene que mirar funciones y secuencias | Suma `role_routine_grants` y `has_sequence_privilege` | §10.1 punto 10, §2.3 |
| M9 | Producción tiene 2 admins reales | BC-G usa un admin de prueba y prohíbe tocar al segundo admin real | BC-G2, §9 |
| M10 | La `0060` tiene que decir «sin `cascade`» | Dicho en la sentencia y en el texto | §2.2 |
| M11 | «Mi cuenta» con ícono y rótulo para el menú plegado | Añadido, con la reserva 508 de UX 11 | §4.1, §6.1 |
| M12 | El filtro «Usuario» del Historial tiene que incluir los usuarios eliminados | La API devuelve `objetivos` distintos en la primera página; la pantalla los une a los perfiles actuales | §3.5.5, §4.3, BC-F2 |

**Añadido por el arquitecto al incorporar la revisión:**

- «Secure password change» del panel rompería `updateUser` en sesiones de más de 24 horas. Ahora es una tarea de panel previa a publicar (§10.1, punto 3), con un error propio, `reautenticacion_requerida`.
- `describirErrorAuth` hoy traduciría ese error a «La contraseña no cumple los requisitos», porque busca `password` en el texto. Se suman tres casos antes de esa rama (§3.5).
- `PostgrestError` extiende `Error`, así que la regla de D-12 también cubre `e instanceof Error ? e.message` (§3.8).

## 14. Preguntas abiertas para Javier

Ninguna bloquea la construcción: si no hay respuesta, se construye con el valor por defecto.

1. **Topes de frecuencia** (§3.7: 12 recálculos, 60 cálculos por agrupación y 40 importaciones por cada diez minutos, por persona). ¿Algún flujo tuyo los supera? *Por defecto: esos valores.* **Al construir** se midieron los flujos y dos topes se movieron (§15): importación a 120 y el cálculo de Curvas en su propio grupo de 600. La pregunta sigue abierta para el hito: si un flujo real se frena, la constante se sube sin migración.
2. **`robots.txt`.** ¿Basta la cabecera `noindex` o quieres además el archivo público? *Por defecto: solo la cabecera.*
3. **MCP acotado al proyecto** (§10.6). ¿Lo haces? *Por defecto: queda como tarea opcional tuya.*
4. **Si en el hito resulta que cambiar la contraseña de otra persona no cierra sus sesiones** (BC-E1), ¿te basta con que el aviso lo diga y que el corte inmediato sea «Desactivar»? *Por defecto: sí. Cambiamos el texto antes de cerrar el hito y no rediseñamos.*

## 15. Cambios respecto a la especificación

Lo construido está en los commits `SEG 1:` de la rama, de `891e635` a `a0b0424` (el merge `7ca775e` trae la `0.35.7 · Contactos`, que no es de SEG 1). Todo lo de §1.1 se construyó. Estos son los puntos en que el código se apartó de lo escrito arriba, y por qué. Van también en la decisión 509.

| # | Especificación | Construido | Por qué |
|---|---|---|---|
| 1 | `importacion`: 40 por 10 minutos | **120** por 10 minutos | El diálogo del catálogo de la Mesa pide una vista previa (`mesa/catalogo/previsualizar`) por cada GML de crecimiento que se marca o desmarca. Una sesión normal pasa de 30, y la regla de §3.7 pide un tope de al menos el triple del uso normal |
| 2 | `curvas/agrupaciones/[id]/calcular` en `calculo_agrupacion` (60) | Grupo propio **`calculo_curvas`, 600** por 10 minutos | Uso medido en QA: la vista de trabajo de Curvas la llama al abrir cada agrupación, al navegar y en cada pausa de un ajuste de parámetro (300 ms), más «Comparar con el sistema». Un planner afinando llega a unas 200 en diez minutos y con 60 se frenaba a los pocos minutos. Es una lectura: 600 sigue frenando un bucle o un script |
| 3 | `calculo_agrupacion` con dos rutas | **Solo `aplicar-curva`** (60) | Esa ruta escribe y cada llamada sale de un clic con confirmación. Separarla evita que un rato largo en Curvas deje sin «Aplicar curva» en Proyección |
| 4 | El 429 dice «Espera N segundos» | En segundos hasta 90 y **en minutos por encima** («Espera unos 13 minutos…») | Hallazgo 5 de QA: con ventanas de 10 minutos, «754 segundos» no le dice nada a nadie. `textoEspera` (`src/lib/seguridad/espera.ts`) es compartida por el servidor y el cliente. `Retry-After` sigue en segundos exactos |
| 5 | `npm audit fix` solo de desarrollo | Tocó también **`semver`** (dentro de `sharp`, 7.8.6) y **`source-map-js`** (1.3.0, que pide `postcss`), dos dependencias de producción | Cambios compatibles, sin salto mayor, y el de `semver` cierra un aviso nuevo de producción. Las cuatro puertas pasaron y `npm audit` queda en 0, también con `--omit=dev` |
| 6 | SHA de las acciones con `gh api` | Con **`git ls-remote`** (`v4.4.0` de `actions/checkout` y `actions/setup-node`) | Da el mismo commit, siguiendo la etiqueta anotada (`^{}`), sin depender de la API de GitHub. Ningún SHA se copió de memoria |
| 7 | `clave_sola` desde un `refine` del esquema | **El código lo pone la ruta** (`claveMezclada` y `errorConCodigo(…, 400, "clave_sola")`) | Un `refine` de zod solo entrega el texto, no un código. El efecto es el mismo: se rechaza antes de tocar Auth |
| 8 | Tras cambiar la contraseña de otro, «Contraseña cambiada.» | **Sigue «Contraseña de *correo* actualizada.»** | Es el texto que ya había. La especificación decía «como hoy» con un texto que no era el vigente, y no había motivo para cambiarlo |
| 9 | La fila propia sin «Cambiar contraseña» en la tabla **y en las tarjetas del celular** | La lista de Usuarios **no tiene tarjetas en el celular** | Nunca las tuvo: es la misma tabla en todos los anchos. El enlace «Mi cuenta» de la fila propia no se parte en dos líneas (hallazgo 6 de QA). El Historial sí tiene tarjetas en el celular |
| 10 | El 429 de los pasos de la IA se muestra como error | **El bucle reintenta**: espera lo que pide `Retry-After` y vuelve a llamar, hasta 3 veces seguidas, con un aviso visible y una espera que «Detener» corta en el acto | Un 429 en mitad de una corrida no es un fallo de la corrida: es el freno de `ia_paso` pidiendo esperar. Cortarla por eso obligaría a empezar de nuevo (hallazgo 7 de QA para el aviso y la cancelación) |
| 11 | CSP aplicada (sin mención de zod) | **zod sin JIT** en el navegador desde `src/instrumentation-client.ts` | zod 4 probaba `new Function` y cada página con sesión dejaba una violación de `script-src`. Así la CSP sigue sin `'unsafe-eval'` (hallazgo 1 de QA; §3.2) |

**Otros detalles de construcción, sin cambio de diseño:**

- En «Mi cuenta», tras un error o un 429 el foco va al `Alert` en vez de caer en `<body>` (hallazgo 4 de QA). Tras un 429, el botón espera lo que pide `Retry-After`.
- «Mi cuenta», «Cerrar sesión» y la versión del pie del menú no se parten en dos líneas: la fila se parte y la versión baja entera a la derecha (hallazgo 6 de QA). La ruta `/cuenta` va en `nav.ts` con `enMenu: false`: se llega por el pie del menú, no por un bloque.
- Las pruebas vacían los limitadores antes de cada caso (`tests/setup-seg1.ts`), para que las solicitudes de una prueba no frenen a la siguiente.
- El aviso de BC-E1 sigue como se especificó («Se cerrarán sus sesiones abiertas.»). Si el hito muestra que no se cierran, se cambia la constante `AVISO_SESIONES_OTRO` de `src/lib/usuarios/textos-clave.ts` antes de cerrarlo y se anota aquí y en la 509.

**Pendiente de documentación:** la actualización de `docs/seguridad/auditoria-2026-10-total.md` §6 (S-01, S-03, S-04, S-06, S-09 y S-18) que pedía §8 no se hizo en este cierre. S-01 depende además de que Javier active la protección de contraseñas filtradas (§10.1).

**Pruebas al cerrar:** `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde, con 12 643 pruebas (4 omitidas). La integración de §6.2 (`tests/integracion/usuarios-auditoria.int.test.ts`) corre contra Postgres real e incluye el último admin con dos conexiones a la vez.
