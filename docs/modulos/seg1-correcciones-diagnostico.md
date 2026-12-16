# SEG 1 · Correcciones del diagnóstico de seguridad del 2026-12-15

> **Estado: especificación del `arquitecto` (opus) del 2026-12-15, sin construir.** Parte de `0.35.4 · UX 9` (HEAD `0b4d0c0`; los dos diagnósticos del día están en `ef40b1b`). Corrige lo que eligió Javier del diagnóstico `docs/diagnosticos/2026-12-15-seguridad.md` (hallazgos D-xx). Los S-xx de `docs/seguridad/auditoria-2026-10-total.md` se citan donde aplican.
>
> - **Versión: `0.35.6 · SEG 1`**, como se pidió. Ojo: por la regla de las decisiones 298 y 491 (una función nueva visible, una ruta nueva o una migración llevan versión menor) correspondería `0.36.0 · SEG 1`. Lo confirma Javier (pregunta 1 de la §12). Commits con el prefijo `SEG 1:`.
> - **Depende de la numeración de UX 10.** En paralelo se escribió `docs/modulos/ux10-tanda1-diagnostico-diseno.md`: `0.35.5 · UX 10`, sin migración ni rutas, con las **decisiones 497 a 504**, la **reserva de la 505 a la 508** para las decisiones de producto de UX 11 y el **hito BB**. Esta ficha va detrás. Según `docs/DECISIONES.md` (la 495 está reservada para la 16b en pausa y la 496 es de UX 9), según `docs/pruebas/cowork-checklist.md` (BA es la última sección y AZ está reservada para la 16b) y según esa ficha, SEG 1 toma la **decisión 509** y el **hito BC**. UX 11 no tiene letra reservada.
> - **Qué pasa si la numeración se mueve.** Si UX 10 cambia sus números, si se retiran las reservas 505 a 508, o si UX 10 se parte y su Lote 2 toma `0.35.6 · UX 10b` (su §10 lo contempla, aunque «no es lo previsto»), SEG 1 toma la siguiente versión, decisión y letra libres al cerrar.
> - **Solapes con UX 10 y UX 11 (conflictos de mezcla, no de diseño).** UX 10 toca `usuarios-panel.tsx` (el «*» y la leyenda de los obligatorios) y `sidebar.tsx` (el área de la versión). UX 11 hará el menú plegable (reserva 508). SEG 1 se construye encima de UX 10 y respeta esos cambios.
> - **Migraciones: `0059` y `0060`**: la siguiente libre según el registro único de `docs/PLAN.md` §5 es la `0059`, porque la `0058` la tomó `0.35.0 · M7`. UX 10 confirma que cierra sin migración. Si otra entrega con migración cerrara antes, se corren un número. Marcadores: `SEG1a` (auditoría y último admin) y `SEG1b` (borrar `prueba_conexion`).
> - **Lo que no se toca, por decisión de Javier** (§1.2): `.claude/settings.json`, la duración de las sesiones, el tope de inactividad y el MFA.

## 1. Objetivo

Cerrar los hallazgos del diagnóstico que el código sí gobierna sin cambiar cómo trabaja nadie:

- Que la cookie de sesión viaje solo por HTTPS.
- Que la CSP frene de verdad. Hoy solo se observa.
- Que ninguna escritura llegue desde otro sitio.
- Que la administración de usuarios deje rastro.
- Que la regla «al menos un admin activo» no se pueda romper ni con dos admins actuando a la vez.
- Que cada persona cambie su propia contraseña y que el admin pueda cortar las sesiones de una cuenta comprometida.
- Que un bucle no tumbe la única instancia.
- Que los logs no citen datos de filas.
- Que la cadena de suministro de la CI quede fijada.

Ninguna sesión vigente se cierra por esta entrega.

### 1.1 Alcance

| D-xx | Qué se hace | Dónde |
|---|---|---|
| D-04 | `secure: true` en la cookie de sesión en producción. `HttpOnly` queda fuera (§3.1.4) | §3.1 |
| D-07 | CSP etapa 1 **aplicada**, con un interruptor para volver a solo observar | §3.2 |
| D-08 | Rechazo central de métodos que mutan con `Sec-Fetch-Site` u `Origin` ajenos, en `src/proxy.ts` | §3.3 |
| D-18 | `X-Robots-Tag: noindex, nofollow` en toda respuesta | §3.4 |
| D-06 | Tabla `usuario_eventos` de solo inserción, escrita por `/api/usuarios` y `/api/cuenta/clave`; pestaña «Historial» en Usuarios (solo admin) | §2.1, §3.5, §4.3 |
| D-11 | Trigger con candado `perfiles_conserva_admin`: último admin atómico, también al eliminar por Auth | §2.1.4, §3.5 |
| D-02 (parcial) | «Mi cuenta» con cambio de contraseña propio (pide la actual y no cierra la sesión). Al resetear la de **otro** usuario, casilla opcional para cerrar sus sesiones; nunca las propias | §3.6, §3.5.3, §4.1, §4.2 |
| D-09 | Límite de frecuencia por perfil (`crearLimitadorFrecuencia`) en recálculos, IA e importadores | §3.7 |
| D-12 | Logs de errores de base sin `details` y con el `message` saneado | §3.8 |
| D-14 | Acciones de la CI fijadas por SHA, `.github/dependabot.yml` y `npm audit fix` solo de desarrollo | §3.9 |
| D-16 | Borrar `public.prueba_conexion` (migración `0060`). El ACL por defecto de S-10 no se puede cambiar desde una migración (§2.3) | §2.2, §2.3 |
| D-17 | Corregir el comentario de `URL_PUBLICA` en `.env.local.example` | §3.10 |

### 1.2 Decisiones de Javier que enmarcan la ficha (2026-12-15)

- **D-05, permisos de agentes:** `.claude/settings.json` **no se cambia**. Palabras de Javier: «Mis agentes no necesitan autorización. Otros agentes no pueden escribir en la base de datos». Se registra como **riesgo aceptado** en la decisión 509 (§11). La mitigación opcional, sin tocar permisos, queda como tarea de Javier (§10.6): acotar el MCP de Supabase al proyecto `tzjsxzmsvvhxyiooihyq`.
- **D-01 y D-03, sesión y MFA:** «No quiero que mi sesión se cierre». Por eso:
  - nada caduca ni cierra sesiones vigentes;
  - no hay tope de sesión ni de inactividad;
  - el MFA no es obligatorio;
  - `maxAge` sigue en 400 días;
  - en el panel no se toca nada de «Sessions» (§10.1).
  
  Los dos únicos cierres de sesión de SEG 1 son **opcionales, con casilla y nunca sobre la sesión en uso**: el admin cierra las de **otro** usuario (§3.5.3) y una persona cierra las suyas en **otros** dispositivos (§3.6).
- **D-16, `prueba_conexion`:** se borra. Javier la verificó: 0 filas, una columna `id integer` y sin dependencias.

## 2. Modelo de datos

### 2.1 Migración `0059_auditoria_usuarios.sql` (marcador `SEG1a`)

Es idempotente: `create … if not exists`, `create or replace function` y `create or replace trigger`. No lleva ningún `DROP`, termina con su poscondición y se registra en `migraciones_aplicadas`. Es **inocua para el código vigente** (§2.5).

#### 2.1.1 Tabla `usuario_eventos` (historial de solo inserción)

| Columna | Tipo | Nula | Notas |
|---|---|---|---|
| `id` | `uuid` | no | PK, `default gen_random_uuid()` |
| `solicitud_id` | `uuid` | no | Agrupa los eventos de una misma petición. Por ejemplo, un PATCH que cambia el rol y desactiva deja dos filas con el mismo `solicitud_id` |
| `accion` | `text` | no | Catálogo en zod y en el trigger de validación (§2.1.2): `crear`, `editar_nombre`, `cambiar_rol`, `desactivar`, `reactivar`, `cambiar_clave`, `cerrar_sesiones`, `eliminar`, `cambiar_clave_propia`, `cerrar_otras_sesiones_propias` |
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
- **El rol del actor se guarda.** `cambiar_clave_propia` lo hace cualquier rol, y el admin de hoy puede no serlo mañana.
- **No hay retención automática.** Los correos copiados son datos personales: entran en D-13, fuera de alcance (§7).

Índices:

- `usuario_eventos_created_idx` sobre `(created_at desc, id desc)`: la lista del Historial, de lo más nuevo a lo más viejo, con «Mostrar más».
- `usuario_eventos_objetivo_idx` sobre `(objetivo_id, created_at desc)`: el filtro por usuario.

La tabla tendrá decenas de filas al año, así que no hacen falta más índices.

#### 2.1.2 Triggers de `usuario_eventos`

- **`tg_usuario_eventos_valida()`**, `before insert`, por fila (`security invoker`, `search_path = ''`). Rechaza con `check_violation` y un mensaje que empieza por `usuario_eventos_invalido:` cuando:
  - `accion` no está en el catálogo;
  - `actor_rol` no es uno de los cuatro roles;
  - `antes` o `despues` no son nulos y o no son un objeto, o tienen alguna clave fuera de `{email, nombre, rol, activo}`. Comprobación: `(x - array['email','nombre','rol','activo']) <> '{}'::jsonb`.
- **`tg_usuario_eventos_inmutable()`**, `before update or delete` por fila y `before truncate` por sentencia. Rechaza siempre con `restrict_violation`, también para `service_role`. Copia el patrón de `tg_proveedor_eventos_inmutable` sin la excepción de las FK.
- RLS activo sin políticas. `revoke all … from public, anon, authenticated, service_role` y después `grant select, insert … to service_role`, el patrón de la `0035` y la `0039`. Las funciones de trigger se cierran igual: `revoke execute` a `public`, `anon` y `authenticated`, y `grant` a `service_role`.

#### 2.1.3 Función `guardar_perfil_usuario(p jsonb) returns jsonb`

Hace en **una transacción** el cambio del perfil y sus eventos. Así un cambio de rol o de estado nunca queda sin rastro, ni un rastro queda sin cambio. Es `security invoker` con `search_path = ''`, y `execute` solo para `service_role`.

- **Entrada:**

  ```
  { modo: 'crear' | 'editar', objetivo_id, solicitud_id,
    actor: { id, email, nombre, rol },
    cambios: { email?, nombre?, rol?, activo? } }
  ```

  En `crear` son obligatorios `email` y `rol`.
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

Las acciones que **solo tocan Auth** (`cambiar_clave`, `cerrar_sesiones`, `eliminar`, `cambiar_clave_propia`, `cerrar_otras_sesiones_propias`) no pasan por esta función. La ruta las inserta directamente en `usuario_eventos` después de que Auth respondió bien (§3.5). Auth es una llamada HTTP fuera de la transacción de la base, así que la atomicidad completa entre los dos mundos no existe. Lo que se garantiza está en §5 (R7).

#### 2.1.4 Trigger `perfiles_conserva_admin` (D-11)

```
create or replace function public.tg_perfiles_conserva_admin() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol is distinct from 'admin' or not new.activo) then
    perform pg_advisory_xact_lock(<constante bigint fija, la elige datos y la documenta>);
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

**Por qué funciona con dos admins a la vez.** El candado de aviso es de transacción. La segunda transacción espera a que la primera haga `commit`, y como la función es `volatile`, su `exists` toma una instantánea nueva y ya ve el cambio confirmado. Así, «A degrada a B» y «B degrada a A» a la vez dejan exactamente una de las dos aplicada. El candado solo se toma cuando el cambio quita a un admin activo: los demás `update` de `perfiles` no esperan nada.

**Por qué un trigger y no solo una función.** El `DELETE` de un usuario lo hace GoTrue (`auth.admin.deleteUser`), que borra `auth.users`, y el perfil cae en cascada. Esa cascada corre dentro de la transacción de GoTrue y fuera de cualquier función nuestra. El trigger es lo único que la alcanza: si el borrado dejaría el sistema sin admin, GoTrue recibe el error, deshace todo y responde con error (§3.5.4). La acción referencial de Postgres corre con el rol dueño de `perfiles` (`postgres`), igual que la cascada que ya funciona hoy. Aun así hay que verificarlo: §6.4, paso BC-G3.

**`motivoRechazo`** (`src/lib/usuarios/reglas.ts`) **se queda** como primera barrera, porque da los mensajes buenos («No puedes quitarte el rol de administrador»). El trigger es la barrera dura.

#### 2.1.5 Poscondición y humo

- **Poscondición** (`do $$` al final, como en la 278). Falla si:
  - no existen los tres triggers o la función;
  - `anon` o `authenticated` tienen algún privilegio sobre `usuario_eventos` o sobre las funciones nuevas;
  - `service_role` tiene sobre `usuario_eventos` algo distinto de `select` e `insert`.
- **`scripts/humo-0059.sql`** cubre:
  - inserción válida;
  - `accion` desconocida, clave `password` en `antes` y `antes` no objeto (rechazados);
  - `update`, `delete` y `truncate` rechazados;
  - degradar al único admin, desactivarlo y borrarlo vía `auth.users`, que es el stub local del script de validación (rechazado);
  - degradar a uno de dos admins (pasa);
  - `guardar_perfil_usuario` en `crear` y en `editar` con 0, 1 y 3 cambios.
- Se suma `usuario_eventos` a las listas de `tests/integracion/inmutabilidad.int.test.ts` y `permisos.int.test.ts`.

### 2.2 Migración `0060_borrar_prueba_conexion.sql` (marcador `SEG1b`)

```
drop table if exists public.prueba_conexion;
-- poscondición: to_regclass('public.prueba_conexion') is null
-- registro en migraciones_aplicadas
```

- **Va sola, separada de la `0059`, por la regla «Migraciones sin `DROP`» (2026-10-05).** Esa regla existe porque `execute_sql` se queda esperando una confirmación ante un `DROP`. Si queda aislada, la `0059` se aplica de una pasada. Para la `0060` se usa el precedente de la 278: se aplica con `apply_migration` y, si Supabase pide confirmar la operación destructiva, **la confirma Javier**, sin esquivarla. La alternativa es que Javier pegue la sentencia en el editor SQL del panel, como se hizo en la `0039`. Se registra como **segunda excepción** en la decisión 509 (§11), acotada a borrar una tabla residual sin dependencias que Javier verificó.
- **`if exists`.** La tabla solo existe en `vector-two`: se creó a mano y ninguna migración la define. En la base local y en la CI la sentencia no hace nada, así que la migración es idempotente.
- **No se tocan** las migraciones `0013` y `0037`, que la nombran como historia.

### 2.3 S-10: ACL por defecto de `supabase_admin`: no se cambia desde una migración

`alter default privileges for role supabase_admin in schema public revoke … from anon, authenticated` exige ser `supabase_admin` o miembro de ese rol. Las migraciones de Vector2 corren como `postgres`, y así lo prueba que los objetos creados queden con el ACL endurecido por la `0013`. El editor SQL del panel también corre como `postgres`. En Supabase, `postgres` no es superusuario ni miembro de `supabase_admin`, así que la sentencia fallaría con «permission denied». Además, la CI y la base local no tienen ese rol.

**Decisión:**

- La sentencia no va en la `0060`. Tampoco va como bloque condicional muerto.
- Se mantiene el **riesgo aceptado** de S-10. El impacto es nulo mientras nadie cree objetos en `public` como `supabase_admin`.
- **Mitigación:** la consulta de verificación de §10.1, punto 8 (ningún objeto de `public` con privilegios para `anon` o `authenticated`), entra en la revisión periódica del agente `seguridad`.
- Si Javier quiere cerrarlo del todo, es un pedido a soporte de Supabase (§10.1).

### 2.4 Tipos

- `datos` regenera los tipos con `generate_typescript_types` del MCP después de aplicar las dos migraciones. Pasa a mano a `src/lib/supabase/database.types.ts` (archivo curado) la tabla `usuario_eventos` y la función `guardar_perfil_usuario`, y quita las tres menciones a `prueba_conexion` de los comentarios.
- En `tests/integracion/deriva-tipos.int.test.ts`, `TABLAS_SOLO_EN_PRODUCCION` pasa a `new Set()`, y se actualiza el comentario de la línea 19.

### 2.5 Orden de aplicación

Las dos migraciones se aplican en Vector2 **antes** de publicar el código, y las dos son inocuas para la `0.35.5`:

- La tabla y la función son nuevas y nadie las usa.
- El trigger solo actúa en el caso que la app ya rechaza en TS. En una carrera, la `0.35.5` respondería un 400 genérico en vez del 409; nunca deja al sistema sin admin.
- Nadie lee `prueba_conexion`.

Se actualiza el registro de reservas de `docs/PLAN.md` §5 en el mismo commit de `datos`.

## 3. Contratos de API y cambios de servidor

Todas las respuestas siguen `{ data }` / `{ error, codigo? }` de `src/lib/api/respuestas.ts`. Ningún handler cambia de guard salvo los nuevos.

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
- `BotonSalir` (`auth.signOut()` en el navegador) no vería la sesión, no revocaría nada y no podría borrar la cookie. **Cerrar sesión dejaría de funcionar.**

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
- `next.config.ts`: `soloObservar: process.env.CSP_SOLO_OBSERVAR === "1"`. La variable no es `NEXT_PUBLIC_`. Se documenta en `.env.local.example` como **interruptor de emergencia**: si algo se rompe en producción, se pone `CSP_SOLO_OBSERVAR=1` en Railway. Railway redespliega y reconstruye al cambiar una variable, y las cabeceras de `next.config` se leen al construir. Así se vuelve atrás en minutos y sin commit.
- **Report-Only en la etapa 1: no.** Duplicar la misma política en Report-Only solo repite cada aviso en la consola. La cabecera Report-Only vuelve en la **etapa 2**, para observar la política con nonce antes de aplicarla. `cabecerasDeSeguridad` queda preparada para eso, pero la etapa 2 está fuera (§7).
- El comentario de cabecera de `cabeceras.ts` y el de `next.config.ts` se actualizan: «aplicada desde `0.35.6 · SEG 1`».

**Riesgos y por qué el riesgo es bajo** (análisis estático, que se confirma en §6.3):

- **Excel:** `xlsx` (`@e965/xlsx`) no usa `eval` ni `new Function` (0 coincidencias en `xlsx.mjs`). Se importa con `import("xlsx")`, un trozo de `/_next/static` (`script-src 'self'`). Descarga por `blob:` en un enlace y lectura con `arrayBuffer` sin red.
- **Fotos:** canvas, `blob:` y `data:` están en `img-src`. La foto grande es una URL firmada del origen de Supabase, también en `img-src`. La subida va a `/api` (`connect-src 'self'`). No hay `getUserMedia` (0 coincidencias).
- **Vista previa del correo:** `<iframe sandbox="" srcDoc>` hereda la política. Su `<style>` entra por `style-src 'unsafe-inline'`. Un `srcdoc` no se descarga y no pasa por `frame-src 'none'`. **Se verifica también en Safari de iPhone**: es el punto menos seguro.
- **Next y React:** los `<script>` en línea de Next entran por `'unsafe-inline'`. React no usa manejadores en atributo, así que `script-src-attr 'none'` no los afecta. Las fuentes de `next/font` vienen del mismo origen.
- **Lo que no se puede descartar estáticamente:** un `onload=` que meta alguna optimización de CSS de Next. Hoy no está activada. Se verá en la consola en el recorrido de §6.3.

### 3.3 D-08: rechazo central de peticiones cruzadas que mutan

**Archivos:**

- `src/lib/seguridad/origen.ts` (nuevo, puro, sin `server-only`);
- `src/lib/fotos/validar.ts`, que pasa a importar `origenPermitido` desde ahí y lo reexporta para no romper nada;
- `src/proxy.ts`.

**Función pura:**

```ts
export const METODOS_QUE_MUTAN = new Set(["POST", "PUT", "PATCH", "DELETE"]);
export type DatosOrigen = CabecerasOrigen & { metodo: string; secFetchSite: string | null };
/** null = pasa; "origen_no_permitido" = se rechaza. */
export function rechazoPorOrigen(d: DatosOrigen): null | "origen_no_permitido";
```

**Reglas, en este orden:**

1. Un método que no muta (GET, HEAD, OPTIONS) pasa.
2. Si llega `Sec-Fetch-Site`:
   - `same-origin` y `none` pasan;
   - `same-site`, `cross-site` o cualquier otro valor se rechazan. Se rechaza `same-site` porque no se sabe si `up.railway.app` está en la Public Suffix List (diagnóstico §5): sin verificar, otra app `*.up.railway.app` podría contar como del mismo sitio. Vector2 no tiene subdominios hermanos legítimos.
3. Sin `Sec-Fetch-Site`, se mira `Origin` con `origenPermitido`, que ya contempla `x-forwarded-host` de Railway. Un `Origin` ajeno, mal formado o la cadena `"null"` se rechazan.
4. Sin ninguna de las dos cabeceras, pasa. Así llegan los clientes que no son navegador: `curl`, scripts y Railway. No traen la cookie solos, así que no son un vector de CSRF. Los navegadores sin `Sec-Fetch-Site` (Safari anterior a 16.4) sí mandan `Origin` en todo POST, PUT, PATCH y DELETE.

**Proxy:**

- El `matcher` gana la entrada `"/api/:path*"`, junto a la expresión actual de páginas.
- Lo **primero** que hace `proxy()` es `rechazoPorOrigen(...)` con `request.method`, las cabeceras `sec-fetch-site`, `origin`, `host` y `x-forwarded-host`, y `new URL(request.url).host`. Si rechaza, responde `errorConCodigo("La petición llega desde otro sitio y no se acepta.", 403, "origen_no_permitido")`, con `no-store` y un `console.warn("[origen] 403", { metodo, ruta, sec_fetch_site, origen_host })`, sin cookies.
- Después, si la ruta empieza por `/api`, devuelve `NextResponse.next()` **sin crear el cliente de Supabase ni llamar a `getUser()`**. Las rutas de la API ya autentican en su guard. Duplicar la llamada a Auth en cada petición de la API duplicaría la latencia.
- El resto del proxy (páginas) no cambia.

**Riesgos:**

- Una llamada legítima sin esas cabeceras pasa (regla 4).
- No hay webhooks ni receptores externos: 0 coincidencias de `webhook` o `csp-report` en `src/app/api`.
- No hay Server Actions (0 `"use server"`).
- Las pruebas de integración llaman a los handlers directamente y no pasan por el proxy.
- La subida de fotos conserva su chequeo propio como segunda barrera.
- `leerCuerpo` ya exige JSON (415, S-06).

### 3.4 D-18: `X-Robots-Tag`

En `cabecerasDeSeguridad` se añade `{ key: "X-Robots-Tag", value: "noindex, nofollow" }` para `/:path*`, lo que incluye `/login` y las respuestas de `/api`. **No** hay `robots.txt` público: obligaría a sacar `robots.txt` del proxy (hoy redirige a `/login`) y a abrir la primera ruta sin sesión antes de la PWA (D-19). La cabecera basta, porque un rastreador que pide `/robots.txt` termina en `/login`, que ya dice `noindex` (pregunta 8 de la §12).

### 3.5 D-06 y D-11: rutas de usuarios

**Archivos:**

- `src/app/api/usuarios/route.ts` y `src/app/api/usuarios/[id]/route.ts`;
- `src/app/api/usuarios/eventos/route.ts` (nuevo);
- `src/lib/usuarios/eventos.ts` (nuevo, puro): catálogo `ACCIONES_USUARIO`, `eventosDeCambio(antes, despues)`, `fotoPerfil(p)` (solo `email`, `nombre`, `rol` y `activo`) y `describirEvento(e)` para la pantalla;
- `src/lib/usuarios/registro-eventos.ts` (nuevo, `server-only`): `insertarEventosUsuario(db, filas)`, que nunca lanza, devuelve `ok` y, si falla, deja `console.error("[usuarios] evento no registrado", { accion, objetivo_id })` sin correos;
- `src/lib/auth/sesion-desechable.ts` (nuevo, `server-only`, §3.6.1);
- `src/lib/api/errores-db.ts`: el texto que contiene `perfiles_conserva_admin` se traduce a **409** con `codigo: "ultimo_admin"` y el mensaje de siempre, «El sistema debe conservar al menos un administrador activo.». Hoy un `check_violation` cae en 400, así que esto es una rama propia;
- `src/lib/usuarios/esquemas.ts`.

El actor de cada evento se arma con `perfil` y `rol` del guard. Cada petición genera un `solicitud_id` con `crypto.randomUUID()`.

#### 3.5.1 `POST /api/usuarios` (crear, `requireAdmin`)

Igual que hoy hasta `createUser`. Después llama a `rpc("guardar_perfil_usuario", { modo: "crear", … })` en lugar del `insert` directo. Si falla, deshace el usuario de Auth, como hoy. Respuesta `201 { data: perfil }`, sin cambios.

#### 3.5.2 `PATCH /api/usuarios/[id]` (editar, `requireAdmin`)

**Esquema** (`editarUsuarioSchema`):

- suma `cerrar_sesiones: z.boolean().optional()`;
- `refine`: `cerrar_sesiones === true` exige `password` («Para cerrar sus sesiones hay que poner una contraseña nueva.», 400). El motivo es el mecanismo de §3.5.3, que necesita la contraseña nueva;
- `password` usa `MIN_PASSWORD`, que pasa a **12** según la pregunta 2 de la §12. Eso no afecta a las contraseñas existentes ni a las sesiones.

**Reglas nuevas, antes de tocar Auth** (en `motivoRechazo` o junto a él, puras):

- `objetivo = actor` y `password` → **409 `usar_mi_cuenta`**: «Tu propia contraseña se cambia en Mi cuenta.» (pregunta 3). Así el cambio propio siempre pide la contraseña actual, y una sesión de admin robada no puede fijar la contraseña del propio admin sin conocerla.
- `objetivo = actor` y `cerrar_sesiones` → **409 `no_cerrar_propia`**: «No puedes cerrar tus propias sesiones desde aquí.» No se alcanza desde la pantalla. Queda como invariante (R6).
- `cerrar_sesiones` con el objetivo inactivo → se ignora. Un desactivado no tiene sesión útil: el ban impide refrescar y `requireUser` lee `activo` en cada petición. La respuesta lo dice (`sesiones: "no_aplica"`).

**Orden:**

1. Auth, como hoy: contraseña y/o ban.
2. `rpc("guardar_perfil_usuario", { modo: "editar", … })` si cambian nombre, rol o activo. Si falla, se revierte el ban como hoy. Si el error es `perfiles_conserva_admin`, responde **409 `ultimo_admin`**: es la carrera de D-11.
3. Si cambió la contraseña: evento `cambiar_clave` (sin `antes` ni `despues`).
4. Si `cerrar_sesiones`: §3.5.3, y evento `cerrar_sesiones` solo si se cerraron.

**Respuesta:** `200 { data: { ...perfil, sesiones: "cerradas" | "no_cerradas" | "no_aplica" | null } }`. Vale `null` cuando no se pidió. `"no_cerradas"` significa que la contraseña sí cambió pero el cierre falló: la pantalla lo avisa (§4.2) y se puede repetir.

#### 3.5.3 Cerrar las sesiones de otro usuario (D-02, opcional)

El SDK no tiene un «cerrar las sesiones del usuario X» por id: `auth.admin.signOut(jwt, scope)` pide un JWT de ese usuario (S-03, seguimiento). Tampoco se borra `auth.sessions` por SQL, porque `service_role` no llega al esquema `auth` y haría falta una función `security definer`. Hoy hay 0 en la base, y no se abre esa puerta. Mecanismo:

1. `admin.getUserById(id)` para obtener el **correo de Auth**, que podría diferir de `perfiles.email` (S-02).
2. `cerrarTodasLasSesiones(correo, claveNueva)` de `sesion-desechable.ts`:
   - cliente desechable de `@supabase/supabase-js` con `persistSession: false`, `autoRefreshToken: false` y `detectSessionInUrl: false`, que no toca cookies;
   - `signInWithPassword` con la contraseña recién fijada;
   - `signOut({ scope: "global" })`, que revoca todas las sesiones del usuario, incluida la recién creada.
3. Las páginas del afectado vuelven a `/login` en su siguiente navegación, porque `getUser()` del proxy consulta Auth y su sesión ya no existe. La API responde 401 por el mismo motivo. Su JWT vigente no sirve contra la base (RLS sin políticas y sin privilegios).

**Efectos secundarios aceptados:**

- Queda un `login` del afectado en el registro de Auth, desde la IP de Railway, y se mueve su `last_sign_in_at`.
- Cuenta para los límites de inicio de sesión de Auth por IP.

Si Auth responde 429 o falla, el resultado es `"no_cerradas"`.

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

**Respuesta:** `200 { data: { eventos: UsuarioEventoApi[], siguiente: string | null } }`.

```ts
type UsuarioEventoApi = {
  id: string; created_at: string; solicitud_id: string; accion: AccionUsuario;
  objetivo_id: string; objetivo_email: string; objetivo_vigente: boolean; // existe hoy en perfiles
  actor_id: string; actor_email: string; actor_nombre: string | null; actor_rol: Rol;
  antes: FotoPerfilParcial | null; despues: FotoPerfilParcial | null;
};
```

**Errores:**

- 400 si la consulta es inválida;
- 401 y 403 desde el guard. El gerente de compras recibe 403 (pregunta 4);
- 404 si el cursor no existe: «Ese punto del historial ya no está; vuelve a cargar.».

Esta ruta se declara en el analizador de guards como lectura de admin.

### 3.6 D-02 parcial: `POST /api/cuenta/clave` (nuevo, `requireUser`, cualquier rol)

**Cuerpo** (zod `cambiarClavePropiaSchema`):

```
{ clave_actual: string 1..200, clave_nueva: password (MIN_PASSWORD), cerrar_otras: boolean (default false) }
```

Con `refine`: `clave_nueva !== clave_actual` («La contraseña nueva tiene que ser distinta de la actual.»).

**Pasos:**

1. Guard y después `frenoDeFrecuencia("clave_propia", perfil.id)`: **5 por 15 minutos**. Si se pasa, 429 `demasiadas_solicitudes` (§3.7). Frena que alguien con una sesión abierta adivine la contraseña actual.
2. `leerCuerpo`.
3. `verificarClave(user.email, clave_actual)` (§3.6.1):
   - si no es la contraseña, responde **400 `clave_actual_incorrecta`**: «La contraseña actual no es correcta.»;
   - si Auth limita, responde **429 `demasiadas_solicitudes`**;
   - otro fallo responde 500 genérico.
4. `supabaseAdmin().auth.admin.updateUserById(user.id, { password: clave_nueva })`. Un error pasa por `traducirErrorAuth`; la contraseña débil o filtrada da 400.
5. Evento `cambiar_clave_propia` (actor = objetivo).
6. Si `cerrar_otras`: `(await supabaseServer()).auth.signOut({ scope: "others" })`, que revoca todas las sesiones del usuario **menos la de esta petición** y no borra la cookie local (`_signOut` solo quita la sesión actual si `scope !== "others"`). Si tiene éxito, evento `cerrar_otras_sesiones_propias`.
7. **Respuesta:** `200 { data: { cambiada: true, otras_sesiones: "cerradas" | "no_cerradas" | null } }`.

**Por qué `admin.updateUserById` y no `supabase.auth.updateUser` del navegador:**

- `updateUserById` no toca las sesiones abiertas: es lo que S-03 describe como problema y aquí juega a favor del pedido de Javier.
- La vía del usuario (`PUT /auth/v1/user`) depende de ajustes del panel (contraseña actual, reautenticación por correo) y de cómo trate GoTrue las otras sesiones. No se depende de ella.
- La contraseña actual se comprueba en el servidor.

**Esto se verifica en el hito** con dos dispositivos (BC-D2). Una prueba estática impide `.auth.updateUser(` en `src/` (§6.1).

**Analizador de guards:** `POST /api/cuenta/clave` es una escritura con `requireUser`. Se añade a `ESCRITURAS_ABIERTAS_A_COMPRADOR` en `tests/api.guards.analizador.ts`, citando la decisión 509.

#### 3.6.1 `src/lib/auth/sesion-desechable.ts` (`server-only`)

- `verificarClave(email, clave): Promise<"ok" | "incorrecta" | "limitado" | "error">`. Cliente desechable (opciones de §3.5.3), `signInWithPassword` y, si entra, `signOut({ scope: "local" })`, que revoca **solo** esa sesión de prueba. Si ese `signOut` falla, `console.error` sin correo y sigue: la sesión de prueba sobrante no da acceso a nadie que no tenga ya la contraseña.
- `cerrarTodasLasSesiones(email, clave): Promise<boolean>` (§3.5.3).
- Usa `supabaseUrl()` y `supabaseAnonKey()` de `src/lib/supabase/env.ts`. Nunca escribe cookies ni toca el cliente de sesión de la petición.

### 3.7 D-09: límite de frecuencia por perfil en rutas costosas

**Archivos:**

- `src/lib/seguridad/limites-rutas.ts` (nuevo);
- las rutas de la tabla;
- opcional: `src/lib/proyeccion/limite-deshacer.ts` puede pasar a usar el ayudante sin cambiar su tope (30 por minuto).

```ts
export type GrupoLimite = "recalculo" | "calculo_agrupacion" | "importacion" | "ia" | "ia_paso" | "clave_propia";
export const LIMITES: Record<GrupoLimite, { maximo: number; ventanaMs: number }>;
/** null = pasa; si no, la respuesta 429 lista (errorConCodigo + Retry-After + console.warn con perfil_id y grupo). */
export function frenoDeFrecuencia(grupo: GrupoLimite, perfilId: string): NextResponse | null;
```

- Un limitador por grupo (`crearLimitadorFrecuencia`) con clave `perfil.id`.
- Se llama **justo después del guard y antes de leer el cuerpo o la base**, como en el Deshacer.
- **Mensaje:** «Hiciste muchas solicitudes de este tipo en poco tiempo. Espera N segundos y vuelve a intentarlo.» (`429`, `codigo: "demasiadas_solicitudes"`, `Retry-After`).

| Grupo | Rutas (todas `POST`) | Tope por perfil | Por qué no molesta |
|---|---|---|---|
| `recalculo` | `proyeccion/proyecciones/[id]/calcular`, `mesa/corridas`, `proyeccion/factores/sincronizar`, `proyeccion/cambio-de-anio` | 12 / 10 min | Un Recalcular dura minutos y ya hay `calculo_en_curso`. Doce en diez minutos es más de lo que alguien pulsa a mano |
| `calculo_agrupacion` | `curvas/agrupaciones/[id]/calcular`, `proyeccion/proyecciones/[id]/aplicar-curva` | 60 / 10 min | Se recorren agrupaciones una tras otra; seis por minuto sostenidas |
| `importacion` | `agrupaciones-estacionalidad/importar`, `arbol/importar`, `arbol/nodos/nivel/importar`, `compras/agrupadores/importar`, `compras/importar`, `estacionalidad/importar`, `marcas/conjuntos/importar`, `marcas/gml-especial/importar`, `marcas/importar`, `mesa/catalogo/previsualizar`, `mesa/importar`, `mesa/importar/previsualizar`, `precios-objetivo/importar`, `tiendas/importar`, `ventas/mapeos/importar`, `ventas/previsualizar` | 40 / 10 min (compartido) | Cada importación son dos llamadas (previsualizar y aplicar) de hasta 10 000 filas. Cuarenta son unas veinte importaciones en diez minutos |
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
- los `console.error` que imprimen `err.message` de un `PostgrestError`: `tiendas/[id]/route.ts:89`, `ventas/cargas/[id]/publicar/route.ts:57` y `src/lib/cobertura/servicio.ts:262`.

**Cambio:**

- `datosParaLogDb(err, contexto)` devuelve `{ code, hint, message: sanearMensajeDb(err.message) }` y **nunca `details`**. Para el contexto `IA:` sigue devolviendo solo `{ code, hint }`.
- `sanearMensajeDb(m)` (pura, exportada) hace cuatro cosas:
  - `Key (col)=(valor)` pasa a `Key (col)=(…)`;
  - `Failing row contains (…cualquier cosa…)` pasa a `Failing row contains (…)`;
  - `: "valor"` tras `invalid input syntax for type X` pasa a `: "…"`;
  - recorta a 300 caracteres.
  
  Los mensajes propios de nuestras funciones (`calculo_en_curso`, `UE001 …`, `perfiles_conserva_admin: …`) pasan intactos.
- Los sitios listados usan `datosParaLogDb` o `sanearMensajeDb`.

**Riesgo:** al depurar se pierde `details`. El `code` y el mensaje saneado bastan para ubicar la restricción. Los `details` que lee la lógica (DE001 `demasiado_grande`, en `deshacer-reglas.ts`) no cambian: solo se toca lo que va al log.

### 3.9 D-14: suministro de la CI

**Archivos:** `.github/workflows/ci.yml`, `.github/dependabot.yml` (nuevo), `package-lock.json`.

**Acciones por SHA.** Los cuatro `uses:` (`actions/checkout@v4` y `actions/setup-node@v4`, en los dos trabajos) pasan a `actions/checkout@<sha de 40> # v4.x.y`. El SHA se resuelve con `gh api repos/actions/checkout/git/ref/tags/v4.x.y`; si la etiqueta es anotada, se sigue a `…/git/tags/<sha>` hasta el commit. **No se copia ningún SHA de memoria.**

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

**Opcional, si hay red:** cotejar `@e965/xlsx@0.20.3` contra los sha256 del tarball oficial que lista la auditoría (S-05, «Pendiente»), con `npm pack` y `sha256sum`. Es solo lectura y se anota el resultado.

### 3.10 D-17: `.env.local.example`

El comentario de `URL_PUBLICA` dice hoy «Sin ella se usa el origen de la petición», que es lo contrario de `src/lib/correo/configuracion.ts` (hallazgo M1 de 08h). Pasa a:

```
# Base del enlace «Ver en Vector2» dentro del correo a SA (https://...). OBLIGATORIA para el envío automático:
# sin ella el servidor no envía, y la vista previa y el respaldo «Abrir en mi correo» van sin ese enlace.
# Nunca se usa el origen de la petición (la cabecera Host la controla quien llama).
URL_PUBLICA=
```

En el mismo archivo se documenta `CSP_SOLO_OBSERVAR` (§3.2).

## 4. Pantallas

### 4.1 «Mi cuenta» (`/cuenta`, nueva, los cuatro roles)

- **Acceso:** enlace «Mi cuenta» en el pie del menú lateral, junto a «Cerrar sesión» (`sidebar.tsx`), con el mismo estilo de enlace de texto. Ojo: UX 10 podría tocar `sidebar.tsx` (plegado en escritorio, diagnóstico de diseño). SEG 1 se construye encima y respeta lo que haya quedado.
- **«Tus datos»** (solo lectura): nombre, correo y rol. Debajo, la línea: «Para cambiar tu nombre o tu correo, pídeselo a un administrador.»
- **«Cambiar contraseña»**, con estos campos:
  - Contraseña actual (`autocomplete="current-password"`);
  - Contraseña nueva (`new-password`, con la pista «Mínimo N caracteres.»);
  - Repite la contraseña nueva;
  - casilla **«Cerrar mi sesión en los demás dispositivos»**, sin marcar por defecto. Su ayuda dice: «Esta sesión sigue abierta. Úsalo si dejaste la cuenta abierta en un equipo que no es tuyo.»
  - botón «Guardar contraseña».
- **Validaciones en pantalla** (pura, `validarClaveNueva`, que pasa de `src/app/(app)/usuarios/clave-nueva.ts` a `src/lib/usuarios/clave-nueva.ts` para compartirla):
  - contraseña actual obligatoria;
  - mínimo `MIN_PASSWORD`;
  - las dos copias iguales;
  - la nueva distinta de la actual.
- **Mensajes:**
  - **400 `clave_actual_incorrecta`**, bajo el campo: «La contraseña actual no es correcta.»;
  - **429**: el texto del servidor en un `Alert`;
  - **éxito**: «Listo: tu contraseña cambió. Tu sesión sigue abierta.» Con la casilla marcada se añade «Cerramos tus sesiones en los demás dispositivos.» Con `"no_cerradas"`: «… pero no pudimos cerrar las de otros dispositivos; vuelve a intentarlo.»
  
  Después del éxito, los campos se vacían. **La pantalla no navega ni cierra la sesión.**

### 4.2 Usuarios: diálogo «Cambiar contraseña» (admin)

- **En la fila de otro usuario activo**, el diálogo actual (`dialogo-clave.tsx`) suma la casilla **«Cerrar también las sesiones abiertas de este usuario»**, sin marcar por defecto. Su ayuda dice: «Tendrá que volver a entrar con la contraseña nueva. Úsalo si crees que alguien más conoce su contraseña.» En usuarios inactivos no se muestra.
- **Avisos tras guardar:**
  - `sesiones: "cerradas"`: «Contraseña cambiada y sesiones de *correo* cerradas.»;
  - `"no_cerradas"`: aviso amarillo «La contraseña cambió, pero no se pudieron cerrar sus sesiones. Vuelve a intentarlo en unos minutos.».
- **En la fila propia**, «Cambiar contraseña» pasa a ser un enlace a «Mi cuenta» (`EnlaceBoton`), según la pregunta 3.

### 4.3 Usuarios › «Historial» (nueva pestaña, solo admin)

- **Pestañas** «Usuarios» y «Historial» con `usePestanaUrl` (`?pestana=historial`). El gerente de compras no ve la pestaña (pregunta 4).
- **Filtros:** «Usuario» (los perfiles actuales más «Todos») y «Acción» (el catálogo en texto llano), con la regla del arreglo 12 de UX 3 para la barra de filtros.
- **Tabla** (`DataTable`, tarjetas en el celular según el patrón de UX 5):

| Columna | Contenido |
|---|---|
| Cuándo | `instantePantalla` en hora de Lima |
| Quién | `actor_nombre ?? actor_email`, con el rol en letra chica |
| A quién | `objetivo_email`, más «(eliminado)» si `objetivo_vigente` es falso |
| Qué | `describirEvento(e)`: «Creó el usuario (planner)», «Cambió el rol: comprador → planner», «Cambió el nombre: — → Ana», «Desactivó», «Reactivó», «Cambió la contraseña», «Cerró sus sesiones», «Eliminó el usuario», «Cambió su propia contraseña», «Cerró sus otras sesiones» |

- «Mostrar más», con el cursor `siguiente`.
- **Vacío:** «Todavía no hay cambios registrados. El historial empieza con la versión 0.35.6.». No hay relleno hacia atrás: antes no había nada que registrar.
- **Nunca se muestra** una contraseña ni un dato que no sea correo, nombre, rol o estado.

### 4.4 Errores comunes que puede ver cualquiera

- **429** en Recalcular, en los importadores o en la IA: el mensaje del servidor en el `Alert` de la pantalla. El cliente `api` ya muestra `error`.
- **403 `origen_no_permitido`**: no debería verse en el uso normal. Si se ve, sale el texto del servidor.

### 4.5 Qué ve cada rol

| | Mi cuenta | Usuarios › lista | Usuarios › Historial | Cerrar sesiones de otro |
|---|---|---|---|---|
| Admin | sí | edita | sí | sí (casilla) |
| Gerente de compras | sí | solo lectura (decisión 277) | no | no |
| Planner | sí | no | no | no |
| Comprador | sí | no | no | no |

## 5. Reglas de negocio (cada una con su prueba vitest)

| # | Regla | Prueba |
|---|---|---|
| R1 | En producción, las tres creaciones de cliente de Supabase pasan `secure: true`. Nunca `httpOnly: true`, nunca otro `maxAge` y nunca otro `sameSite` | `tests/seg1.cookies.test.ts` (pura y estática sobre los tres archivos) |
| R2 | Por defecto, la CSP completa va **aplicada**, incluye `frame-ancestors 'none'` y no hay `Report-Only`. Con `soloObservar` vuelve exactamente lo de hoy | `tests/seguridad.cabeceras.test.ts` |
| R3 | Un `POST`, `PUT`, `PATCH` o `DELETE` con `Sec-Fetch-Site` `cross-site` o `same-site`, o sin ella pero con `Origin` ajeno, mal formado o `"null"`, se rechaza con 403 **antes de llegar a Supabase o al handler**. GET y HEAD nunca se rechazan. Sin las dos cabeceras, pasa | `tests/seg1.origen.test.ts` (matriz) y `tests/seg1.proxy.test.ts` (`NextRequest` real; `@supabase/ssr` simulado que falla si se crea el cliente en `/api`) |
| R4 | El sistema conserva siempre al menos un admin activo, también con dos cambios simultáneos y al eliminar por Auth | `tests/usuarios.reglas.test.ts` (TS) y la integración de §6.2 (concurrencia real) |
| R5 | Cada creación, cambio de nombre, de rol o de estado, cambio de contraseña, cierre de sesiones y eliminación deja exactamente los eventos de su catálogo, con actor, objetivo y el mismo `solicitud_id` por petición. Un PATCH que no cambia nada no deja eventos | `tests/seg1.usuarios-eventos.test.ts` (`eventosDeCambio`) y `tests/seg1.usuarios-rutas.test.ts` |
| R6 | Nadie cierra su propia sesión en uso desde Vector2: `cerrar_sesiones` sobre uno mismo da 409, y «Mi cuenta» solo usa `scope: "others"`. Cambiar la propia contraseña no llama a `signOut` sin `scope: "others"` ni a `auth.updateUser` | `tests/seg1.cuenta-clave.test.ts`, `tests/seg1.usuarios-rutas.test.ts` y estática (sin `.auth.updateUser(` en `src/`) |
| R7 | Un cambio de perfil y sus eventos se escriben juntos (función atómica). Un evento de una acción solo de Auth se escribe solo si Auth respondió bien. Si esa inserción falla, la acción no se deshace, se registra en el log sin correos y la respuesta es de éxito | `tests/seg1.usuarios-rutas.test.ts` |
| R8 | El cambio propio de contraseña exige la actual y se frena a las 5 solicitudes en 15 minutos por perfil | `tests/seg1.cuenta-clave.test.ts` |
| R9 | `usuario_eventos.antes` y `.despues` solo llevan `email`, `nombre`, `rol` y `activo`. Ninguna ruta pone ahí `password`, `clave_*` ni tokens | `tests/seg1.usuarios-eventos.test.ts` (`fotoPerfil`) y humo e integración (el trigger lo rechaza) |
| R10 | Cada ruta de la tabla de §3.7 llama a `frenoDeFrecuencia` con su grupo justo después del guard, y antes de `leerCuerpo` y de cualquier consulta. Pasado el tope responde 429 con `Retry-After`. Los perfiles no se estorban entre sí | `tests/seg1.limites.test.ts` (puro y estático con el analizador de guards) |
| R11 | Ningún log de error de base lleva `details`, y los valores de fila del `message` salen saneados | `tests/seg1.errores-db.test.ts` y estática (sin `.details` en un `console.*` de `src/`) |
| R12 | Todo `uses:` de `.github/workflows/*.yml` está fijado a un SHA de 40 caracteres hexadecimales. `dependabot.yml` tiene `npm` y `github-actions` semanales | `tests/seg1.ci.test.ts` (lectura de texto, sin librería YAML) |
| R13 | Toda respuesta lleva `X-Robots-Tag: noindex, nofollow` | `tests/seguridad.cabeceras.test.ts` |
| R14 | `.env.local.example` no dice que se use el origen de la petición y documenta `CSP_SOLO_OBSERVAR` | `tests/seg1.env-ejemplo.test.ts` |

## 6. Criterios de aceptación · hito BC

### 6.1 Pruebas unitarias (vitest, node, `*.test.ts`)

Las de §5, más estas:

- **`tests/api.guards.analizador.ts` y `tests/api.guards.estatico.test.ts`:** `POST /api/cuenta/clave` registrada como escritura abierta a todos los roles (decisión 509) y `GET /api/usuarios/eventos` con `requireAdmin`.
- **`tests/seg1.usuarios-rutas.test.ts`**, con Supabase simulado (cliente admin, `rpc`, `auth.admin.*` y `createClient` de `@supabase/supabase-js`):
  - PATCH con `password` y `cerrar_sesiones` sobre otro: llama, en orden, a `updateUserById`, `getUserById`, `signInWithPassword` del cliente desechable y `signOut({ scope: "global" })`, e inserta `cambiar_clave` y `cerrar_sesiones`. Responde `sesiones: "cerradas"`;
  - si `signInWithPassword` falla: `200` con `"no_cerradas"`, solo el evento `cambiar_clave` y la contraseña cambiada;
  - `cerrar_sesiones` sin `password`: 400;
  - sobre uno mismo, `password`: 409 `usar_mi_cuenta`;
  - sobre uno mismo, `cerrar_sesiones`: 409 `no_cerrar_propia`;
  - si `rpc` responde `perfiles_conserva_admin`: 409 `ultimo_admin`, con el ban revertido si lo hubo;
  - DELETE con `deleteUser` fallido y estado nuevo sin otro admin: 409 con el mensaje de la regla;
  - ningún cuerpo de inserción en `usuario_eventos` contiene la contraseña (se busca el literal en el JSON enviado).
- **`tests/seg1.cuenta-clave.test.ts`:**
  - contraseña actual errónea: 400 `clave_actual_incorrecta` y `updateUserById` no se llama;
  - correcta: `updateUserById(user.id, { password })`, `signOut({ scope: "local" })` del cliente desechable y nunca `auth.updateUser`;
  - con `cerrar_otras`: `signOut({ scope: "others" })` en el cliente de sesión;
  - la sexta solicitud en 15 minutos: 429.
- **`tests/seg1.usuarios-eventos-api.test.ts`:** `GET /api/usuarios/eventos` filtra, pagina con cursor, responde 403 al gerente y 404 con un cursor inexistente.
- **Vistas puras de pantalla** (`renderToStaticMarkup`, como en UX 9):
  - `describirEvento` para las diez acciones;
  - la casilla del diálogo solo aparece en otro usuario activo;
  - la fila propia lleva el enlace a «Mi cuenta».

### 6.2 Integración (Postgres real, `tests/integracion/usuarios-auditoria.int.test.ts`)

- **Dos conexiones:** A degrada a B y B degrada a A a la vez. Exactamente una confirma, la otra recibe `check_violation` con `perfiles_conserva_admin`, y al final queda un admin activo. Lo mismo con «desactivar» y con `delete from auth.users` en el stub local, que cae en cascada.
- **`guardar_perfil_usuario`:**
  - `crear` deja el perfil y un evento;
  - `editar` con rol y activo deja dos eventos con el mismo `solicitud_id`;
  - un error del trigger no deja ni el cambio ni los eventos.
- **`usuario_eventos`:**
  - `update`, `delete` y `truncate` rechazados para `service_role`;
  - insertar con `antes` que lleva `password`, o con una acción desconocida, rechazado;
  - `anon` y `authenticated` sin privilegios; `service_role` solo con `select` e `insert`.
- **Deriva de tipos** en verde, con `TABLAS_SOLO_EN_PRODUCCION` vacío.

### 6.3 Comprobaciones antes de publicar (QA, en Chromium local)

Se hacen con `npm run build && npm start` en local, en `google-chrome` (está en `/usr/bin/google-chrome`), con DevTools abiertas. En **Console** se filtra por «Content Security Policy» y «Refused». En **Network** se buscan peticiones `(blocked:csp)`. Se entra con un **usuario de prueba**, no con la cuenta de Javier. La base es la de producción, así que no se aplica ninguna importación ni se guarda nada salvo lo que se indica.

1. Cabeceras (`curl -sI http://localhost:3000/login`): `Content-Security-Policy` completa, sin `-Report-Only`, y `X-Robots-Tag: noindex, nofollow`.
2. `/login` → Inicio → Flujo: **descargar el Excel** desde la tarjeta de totales. También en Compras › Registro, en la Mesa (Excel de cinco hojas) y en Proyección (libro).
3. **Importar Excel:** Maestros › Marcas › Importar, elegir un `.xlsx` y un `.csv` y llegar a la vista previa. **No aplicar.**
4. **Fotos:** con la emulación de iPhone de DevTools, ir a Compras › Fotos, elegir un JPEG y ver su vista previa. Solo en un borrador de prueba: subirla, abrir el visor grande (URL firmada de Supabase) y quitarla.
5. **Vista previa del correo a SA:** en una compra en «Aprobación SA», abrir el diálogo del correo. El iframe se pinta con estilos y sin avisos.
6. Abrir y cerrar un `Modal`, una confirmación, una `Ayuda` y el menú del celular.
7. **Cero violaciones** en la consola durante todo el recorrido. Si aparece alguna, no se publica: se corrige la política o se deja `CSP_SOLO_OBSERVAR=1` y se anota.
8. **Origen** (`curl` local):
   - `curl -i -X POST -H 'Origin: https://otro.example' -H 'Content-Type: application/json' localhost:3000/api/usuarios -d '{}'` → `403 origen_no_permitido`;
   - lo mismo con `-H 'Sec-Fetch-Site: cross-site'` → 403;
   - sin `Origin` → `401` del guard;
   - en la app, guardar algo cualquiera (por ejemplo, un filtro o una nota de un borrador de prueba) funciona.

### 6.4 Checklist manual (sección **BC** de `docs/pruebas/cowork-checklist.md`, en producción con `0.35.6 · SEG 1`)

**BC-A · Sesiones que no se cierran** (laptop y teléfono de Javier)

1. **Antes de publicar:** Javier tiene sesión abierta en la laptop y en el teléfono.
2. **Después de publicar:** sigue usando las dos sin volver a entrar.
3. Pasada al menos una hora de uso, en DevTools › Application › Cookies, `sb-…-auth-token` muestra ✓ en **Secure**, ✗ en **HttpOnly** y **Lax**. Las dos sesiones siguen abiertas.
4. «Cerrar sesión» y volver a entrar funciona igual que antes.

**BC-B · CSP en uso real**

1. En la laptop, repetir §6.3, pasos 2 a 6, en producción: cero violaciones.
2. En el **iPhone (Safari)**: subir una foto desde la cámara y abrir la vista previa del correo a SA.
3. En el **Android (Chrome)**: lo mismo.
4. Si algo falla, poner `CSP_SOLO_OBSERVAR=1` en Railway y avisar.

**BC-C · Origen**

1. QA repite §6.3, paso 8, contra producción con `curl`.
2. El uso normal no da ningún 403.

**BC-D · Mi cuenta** (con un usuario de prueba abierto en dos dispositivos, y después con Javier si quiere)

1. Mi cuenta → cambiar la contraseña sin marcar la casilla. Aparece el aviso de éxito y la sesión sigue abierta.
2. En el **otro dispositivo**, la sesión sigue abierta después de más de una hora (pasó un refresco).
3. En una ventana privada, entrar con la contraseña nueva funciona y con la vieja no.
4. Con una contraseña actual errónea aparece el mensaje bajo el campo. Al sexto intento seguido aparece el aviso de espera.
5. Repetir el paso 1 marcando «Cerrar mi sesión en los demás dispositivos»: el otro dispositivo vuelve a `/login` en su siguiente navegación y este sigue abierto.
6. Una cuenta de prueba con contraseña de 8 caracteres, creada antes de subir el mínimo a 12 en el panel, sigue entrando después de subirlo.

**BC-E · Resetear la contraseña de otro** (admin, sobre un usuario de prueba con sesión abierta en otro navegador)

1. Sin la casilla, el usuario de prueba sigue dentro.
2. Con la casilla, vuelve a `/login` en su siguiente navegación y entra con la contraseña nueva.
3. En la fila propia, «Cambiar contraseña» lleva a Mi cuenta.

**BC-F · Historial**

1. Usuarios › Historial muestra cada acción de BC-D y BC-E con quién, a quién y qué. Ninguna contraseña aparece.
2. Los filtros por usuario y por acción y «Mostrar más» funcionan.
3. Como gerente de compras, la pestaña no aparece.

**BC-G · Último admin**

1. Quitarse el rol de admin a uno mismo da el mensaje de siempre.
2. Con un segundo admin de prueba: degradarlo funciona y queda en el Historial. Después, devolverle el rol o eliminarlo.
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
  - cambios en «Sessions» del panel.
- **`HttpOnly` y el login por servidor** (D-04, S-04): exigen rehacer login y logout (§3.1.4).
- **CSP etapa 2 con nonce** (D-07): exige `/login` dinámica y su propia ficha. Ahí vuelve `Report-Only`.
- **Recuperación de contraseña por correo**, clave temporal de un solo uso y forzar el cambio en el primer ingreso (resto de D-02).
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
- **Cambiar «Cerrar sesión» a solo este dispositivo** (pregunta 6).

## 8. Lotes, orden y commits

| Lote | Agente | Contenido | Commit |
|---|---|---|---|
| A | `datos` (opus) | `0059` y `0060`, `humo-0059.sql`, integración de §6.2, listas de inmutabilidad y permisos, tipos y deriva. Aplica en Vector2 la `0059` y la `0060` antes de publicar; la `0060`, con la confirmación de Javier (§2.2). Actualiza el registro de §5 de `PLAN.md` | `SEG 1: migraciones 0059 (auditoría de usuarios y último admin) y 0060 (borrar prueba_conexion)` |
| B1 | `backend` (opus) | D-04, D-07, D-08, D-18, D-17. No depende de A: puede ir en paralelo | `SEG 1: cookie Secure, CSP aplicada, rechazo de origen ajeno y X-Robots-Tag` |
| B2 | `backend` | D-06, D-11 (mapeo 409), D-02 (rutas y `sesion-desechable`). Depende de A | `SEG 1: historial de usuarios, último admin atómico y cambio de contraseña propio` |
| B3 | `backend` | D-09 y D-12 | `SEG 1: límites de frecuencia en rutas costosas y logs sin valores de fila` |
| B4 | `backend` | D-14 | `SEG 1: acciones de CI por SHA, Dependabot y audit fix de desarrollo` |
| C | `frontend` (opus) | Mi cuenta, diálogo con casilla, enlace de la fila propia y pestaña Historial. Depende de B2 | `SEG 1: Mi cuenta e historial de usuarios` |
| — | `qa`, `seguridad` (sonnet), `pruebas` (haiku) | §6.3, revisión y VERDE/ÁMBAR/ROJO | — |
| — | `documentador` | Decisión 509, CHANGELOG, PLAN (fila, versiones y reservas), checklist BC, `auditoria-2026-10-total.md` §6 (S-01, S-03, S-04, S-06, S-09 y S-18) y `APP_VERSION = "0.35.6 · SEG 1"` | `SEG 1: documentación de la 0.35.6` |

**Publicación:**

1. `0059` y `0060` aplicadas.
2. Código con las cuatro puertas en verde.
3. §6.3 sin violaciones.
4. Despliegue.
5. Hito BC.

La versión vigente al terminar es la que Javier verá al pie del menú.

## 9. Riesgos y casos borde

| Punto | Riesgo | Mitigación |
|---|---|---|
| D-04 | Login local en Safari con `next start` por `http` | La prueba local es en Chromium; en desarrollo no hay `Secure` |
| D-04 | Que alguien añada `httpOnly` «por completar» | R1 lo prohíbe y §3.1.4 explica por qué |
| D-07 | Una violación que el análisis estático no ve (Safari, `srcdoc`) | §6.3, BC-B en dos teléfonos e interruptor `CSP_SOLO_OBSERVAR=1` en Railway |
| D-08 | Un cliente legítimo con `Origin` raro (extensión, vista previa de otra app) | Solo afecta a métodos que mutan. Las lecturas siguen. El 403 deja un aviso en el log |
| D-08 | Proxy en cada petición de la API | Sin I/O: no crea el cliente ni llama a Auth |
| D-06 | Acción de Auth hecha y evento no escrito (corte de red) | R7: se registra en el log con ids y sin correos. La auditoría del panel de Auth es la segunda fuente (§10.1) |
| D-06 | Correos copiados en el historial (dato personal) | Igual que `usuario_nombre` hoy; retención en D-13 |
| D-11 | La cascada de Auth corre con otro rol y el trigger falla por permisos, con lo que ningún usuario se podría eliminar | Las acciones referenciales corren como el dueño de `perfiles`. BC-G3 lo prueba en producción. Si fallara, la `0059` se enmienda para no actuar en `DELETE` y el borrado vuelve a quedar con solo la regla de TS |
| D-11 | Dos admins se desactivan a la vez y los dos quedan baneados un instante antes de que uno se revierta | Se acepta: la regla queda cumplida y el ban revertido |
| D-02 | Verificar la contraseña por inicio de sesión consume el límite de Auth por IP (todas desde Railway) | 5 por 15 minutos por perfil en la app. Pocos usuarios. El 429 de Auth se traduce |
| D-02 | Que `admin.updateUserById` llegara a revocar sesiones en una versión futura de GoTrue (cerraría la de Javier) | BC-D2 lo comprueba con dos dispositivos. Si pasara, se detiene el despliegue y se vuelve a diseñar con Javier |
| D-02 | Sesión de prueba sobrante si falla su `signOut` local | No da acceso a quien no sepa la contraseña. Se registra en el log |
| D-02 | `MIN_PASSWORD` 12 en el código y 8 en el panel, o al revés | Código y panel se suben juntos (§10.1). Las contraseñas existentes siguen entrando: Supabase aplica la política al fijar una contraseña, no al iniciar sesión (como mucho avisa con `weak_password`). Se confirma en BC-D6 |
| D-09 | Un tope que estorba un flujo real | Revisión del máximo de cada cliente al construir (§3.7) y la constante se sube sin migración |
| D-12 | Depurar sin `details` | `code`, el mensaje saneado y la restricción bastan. Los `details` usados por la lógica no cambian |
| D-14 | Dependabot abre PR que nadie revisa | Límite de 5, grupo de desarrollo y sin saltos mayores. No se fusionan solas |
| D-16 | `execute_sql` se queda esperando la confirmación del `DROP` | Migración aislada. Javier confirma o la pega en el panel (precedente de la `0039`) |

## 10. Tareas de Javier en paneles (no tocan la duración de la sesión)

### 10.1 Supabase › Authentication

1. **Attack Protection › Leaked password protection:** activar. Cierra S-01 y el advisor `auth_leaked_password_protection`. Puede exigir plan Pro: verificar.
2. **Passwords › Minimum length:** **12**, el mismo día en que se publica SEG 1 (pregunta 2). Sin exigir mezcla de caracteres. Las contraseñas existentes siguen entrando: la política se aplica al fijar una contraseña, no al iniciar sesión. Conviene comprobarlo con una cuenta de prueba antes de cambiar la tuya.
3. **Sign In / Providers:** confirmar que **«Allow new users to sign up» está apagado** (S-02), que el único proveedor es correo y contraseña y que «Secure email change» está encendido.
4. **Rate Limits:** revisar y anotar los de inicio de sesión, registro, refresco de token y verificación. Recordar que la verificación de contraseña de «Mi cuenta» sale desde la IP de Railway.
5. **Audit logs:** comprobar dónde quedan hoy los eventos de Auth (`auth.audit_log_entries` = 0 en el diagnóstico) y su retención en Logs. Decidir si se escriben también en la base.
6. **Sessions: no tocar.** Ni «Time-box user sessions», ni «Inactivity timeout», ni «Single session per user». Es decisión de Javier. La detección de reuso de tokens de refresco queda como esté.
7. **MFA:** sin cambios en la app. Recomendado, y distinto: MFA en **tu propia cuenta del panel de Supabase**, de GitHub y de Railway. Son las llaves de todo, y eso no cierra ninguna sesión de Vector2.
8. **Verificación periódica de S-10** (SQL Editor, solo lectura). Esta consulta tiene que devolver 0 filas:

   ```sql
   select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated');
   ```

   Opcional: pedir a soporte de Supabase que quite los privilegios por defecto de `supabase_admin` en `public` para `anon` y `authenticated`.

### 10.2 Railway

- Las llaves secretas (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `RESEND_API_KEY`) solo como variables del servicio. Las `NEXT_PUBLIC_*` son las de `vector-two`.
- Miembros del proyecto, solo los necesarios, con MFA en las cuentas.
- **Una sola réplica.** Los límites de frecuencia y las cachés de REND 1 son por proceso.
- Sin entornos de PR con secretos de producción.
- Conocer el interruptor `CSP_SOLO_OBSERVAR=1` (§3.2).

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

**509 · SEG 1: correcciones del diagnóstico de seguridad del 2026-12-15.**

- **Riesgo aceptado (D-05):** los agentes conservan `apply_migration` y `execute_sql` en `allow` («Mis agentes no necesitan autorización. Otros agentes no pueden escribir en la base de datos»). Mitigación opcional: MCP acotado al proyecto (§10.6).
- **Sesiones (D-01, D-03):** sin caducidad, sin tope de inactividad y sin MFA obligatorio. Ningún cambio de SEG 1 cierra una sesión vigente. Solo hay dos cierres opcionales: el admin cierra los de otro usuario y una persona cierra los suyos en otros dispositivos. Nunca se cierra la sesión en uso.
- **Cookie (D-04):** `Secure` en producción, sin `HttpOnly`, con `SameSite=Lax` y 400 días.
- **CSP (D-07):** la etapa 1 se aplica, con el interruptor `CSP_SOLO_OBSERVAR` para volver a observar. `Report-Only` vuelve con la etapa 2.
- **Origen (D-08):** el proxy rechaza los métodos que mutan cuando `Sec-Fetch-Site` es `same-site` o `cross-site`, o cuando el `Origin` es ajeno. Sin las dos cabeceras, pasa. En `/api` el proxy no llama a Auth.
- **Auditoría (D-06):** `usuario_eventos`, de solo inserción, sin FK en el actor ni en el objetivo para sobrevivir al borrado, y con claves de `antes`/`despues` en lista blanca validada por trigger. Pestaña Historial solo para el admin.
- **Último admin (D-11):** trigger `perfiles_conserva_admin` con candado de aviso, también contra la cascada de Auth.
- **Contraseña (D-02 parcial):** «Mi cuenta» con la contraseña actual y `admin.updateUserById`. La propia ya no se fija desde Usuarios. Al resetear la de otro, casilla para cerrar sus sesiones (inicio de sesión desechable y `signOut` global). `MIN_PASSWORD` sube a 12, junto con el panel.
- **Frecuencia (D-09):** topes por perfil y grupo (§3.7). La carga de venta queda fuera.
- **Logs (D-12):** sin `details` y con el `message` saneado.
- **CI (D-14):** acciones por SHA, Dependabot semanal sin saltos mayores y sin `xlsx`, y `npm audit fix` de desarrollo.
- **Segunda excepción a «Migraciones sin `DROP`»:** `0060`, `drop table if exists public.prueba_conexion`, sola en su archivo y confirmada por Javier si Supabase lo pide. Vale solo para borrar una tabla residual sin dependencias verificada por Javier.
- **S-10:** no se cambia desde una migración (corren como `postgres`); se verifica periódicamente.
- **D-17 y D-18:** comentario de `URL_PUBLICA` corregido y `X-Robots-Tag: noindex, nofollow`, sin `robots.txt`.
- **Versión** `0.35.6 · SEG 1` (o `0.36.0`, según la pregunta 1). Commits `SEG 1:`. Hito BC.
- *Descartado:* `HttpOnly` con el login de hoy; borrar `auth.sessions` con una función `security definer`; `supabase.auth.updateUser` del navegador para el cambio propio; un receptor de informes de CSP; `robots.txt` público; FK `on delete set null` en el historial de usuarios.

## 12. Preguntas abiertas para Javier

Se construye con el valor por defecto si no hay respuesta.

1. **Versión.** Por la regla de las 298 y 491 (ruta, pantalla y migración nuevas) correspondería `0.36.0 · SEG 1`; el pedido dice `0.35.6`. ¿Cuál? *Por defecto: `0.35.6`, como se pidió, anotando la excepción.*
2. **Largo mínimo de contraseña.** ¿Subirlo a 12 en la app y en el panel el mismo día? Las contraseñas actuales siguen sirviendo y no se cierra nada. *Por defecto: sí, 12.*
3. **Tu propia contraseña desde Usuarios.** ¿Obligar a cambiarla en «Mi cuenta», que pide la actual, en vez del diálogo de admin? *Por defecto: sí.*
4. **Historial para el gerente de compras.** Hoy ve Usuarios en solo lectura (decisión 277). ¿Ve también el Historial? *Por defecto: no, solo el admin.*
5. **Casillas de cierre.** «Cerrar también sus sesiones» al resetear a otro y «Cerrar mi sesión en los demás dispositivos» en Mi cuenta: ¿desmarcadas por defecto? *Por defecto: sí, desmarcadas.*
6. **«Cerrar sesión» del menú cierra hoy todas tus sesiones.** `auth.signOut()` del navegador usa `scope: "global"` por defecto (comprobado en `auth-js` 2.117.2): salir en la laptop te saca también del teléfono. ¿Lo cambiamos a «solo este dispositivo» (`scope: "local"`)? Encaja con «no quiero que mi sesión se cierre», pero un equipo compartido ya no cerraría las demás. *Por defecto: no se toca en SEG 1; si dices que sí, es un cambio de una línea en `boton-salir.tsx` con su prueba.*
7. **Topes de frecuencia** (§3.7: 12 recálculos, 60 cálculos por agrupación y 40 importaciones por cada diez minutos). ¿Algún flujo tuyo los supera? *Por defecto: esos valores.*
8. **`robots.txt`.** ¿Basta la cabecera `noindex` o quieres además el archivo público? *Por defecto: solo la cabecera.*
9. **MCP acotado al proyecto** (§10.6). ¿Lo haces? *Por defecto: queda como tarea opcional tuya.*
