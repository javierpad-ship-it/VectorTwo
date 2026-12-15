# Diagnóstico integral de seguridad · Vector2 `0.35.4 · UX 9` (HEAD `0b4d0c0`, 2026-12-15)

Agente `seguridad` (modelo fable, por pedido de Javier), solo lectura. 29 GET sin sesión a producción. No se encontró ningún secreto en el repo, el historial ni el bundle.

## 1. Resumen

**Postura general: buena en aplicación y base, floja en identidad y operación.** Ningún hallazgo crítico ni alto explotable por un anónimo o por un comprador. Los riesgos están en lo que el código no gobierna: contraseñas, sesiones, panel de Supabase, trazabilidad de la administración y permisos de los agentes.

Top 5:
1. Identidad débil (media): sin MFA, clave mínima de 8 sin protección de claves filtradas, el admin fija y conoce las claves, sin cambio de clave propio, resetear no cierra sesiones.
2. Sesiones casi eternas (media): sesiones vivas de 61 días sin caducidad; cookie de 400 días, legible por JavaScript y sin `Secure`.
3. Agentes con escritura en producción sin confirmación (media, operativa): `.claude/settings.json` autoriza `apply_migration` y `execute_sql`.
4. Sin auditoría de la administración (media): altas, cambios de rol, reseteos y cambios de maestros no dejan rastro; el log de auditoría de Auth está vacío.
5. CSP completa en Report-Only (baja-media): un XSS futuro robaría la sesión sin freno.

## 2. Hallazgos

V = verificado, I = inferido. Esfuerzo S/M/L.

| ID | Sev. | Área | Hallazgo | Evidencia | V/I | Esf. |
|---|---|---|---|---|---|---|
| D-01 | Media | Auth | Sin MFA; clave ≥ 8 sin complejidad; protección de claves filtradas apagada (S-01 abierto) | `auth.mfa_factors` = 0, sesiones `aal1`; `src/lib/usuarios/esquemas.ts:4-8`; advisor `auth_leaked_password_protection` | V | S/M |
| D-02 | Media | Auth | El admin fija y conoce las claves; sin cambio propio ni recuperación; resetear no revoca sesiones (S-03 abierto) | `src/app/api/usuarios/[id]/route.ts` PATCH solo `updateUserById`; sin `updateUser(` ni `resetPasswordForEmail` en `src/` | V | M |
| D-03 | Media | Sesión | Sesiones sin caducidad ni tope de inactividad | `auth.sessions`: 6 vivas de 34 a 61 días, `not_after` nulo; `maxAge` 400 días en `@supabase/ssr` 0.12.7 | V | S |
| D-04 | Baja | Sesión | Cookie de sesión sin `Secure` y sin `HttpOnly` | constantes de `@supabase/ssr`; sin `cookieOptions` en `src/lib/supabase/{server,browser}.ts` ni `src/proxy.ts` | V código / I vivo | S |
| D-05 | Media | Operación | Agentes con escritura en producción sin confirmación | `.claude/settings.json`: `allow` incluye `mcp__Supabase__apply_migration` y `execute_sql` | V archivo / I alcance del token | S |
| D-06 | Media | Auditoría | Sin rastro de altas, cambios de rol, reseteos, bajas de usuarios ni cambios de maestros | solo existen tablas de eventos de compras, agrupadores, proveedores, precios objetivo y proyección; `auth.audit_log_entries` = 0 | V | M |
| D-07 | Baja-Media | Front | CSP completa en Report-Only; `script-src` con `'unsafe-inline'` (S-04) | cabeceras de producción; `src/lib/seguridad/cabeceras.ts` | V | S (etapa 1) / M (nonce) |
| D-08 | Baja | CSRF | Cinco POST sin cuerpo dependen solo de `SameSite=Lax`; falta chequeo central de `Sec-Fetch-Site`/`Origin` (S-06) | `proyeccion/factores/sincronizar`, `proyeccion/proyecciones/[id]/calcular`, `ia/evaluaciones/[id]/cancelar`, `compras/[id]/lineas/[lineaId]/fotos/traer`, `ventas/cargas/limpiar` | V | S |
| D-09 | Baja | DoS interno | Solo «Deshacer» tiene límite de frecuencia; una sola instancia | `crearLimitadorFrecuencia(` solo en `src/lib/proyeccion/limite-deshacer.ts:15` | V | M |
| D-10 | Baja | Fuerza bruta | El login va directo a Supabase Auth; la app no frena ni alerta | `src/app/login/login-form.tsx:60` | V código / I límites | S |
| D-11 | Baja | Usuarios | «Al menos un admin activo» no es atómica | `src/app/api/usuarios/[id]/route.ts`, `src/lib/usuarios/reglas.ts` | V | S |
| D-12 | Baja | Logs | Los 500 de base registran `message`/`details` de Postgres, que pueden citar valores | `src/lib/api/errores-db.ts:541-549` | V | S |
| D-13 | Baja | Privacidad | `usuario_nombre` en 35+ tablas, cae al correo si falta el nombre, sobrevive al borrado; sin política de retención | `information_schema.columns`; correo del primer admin en `0000_base.sql` (S-14) | V | M |
| D-14 | Baja | Suministro | Acciones de CI por etiqueta, sin Dependabot; `xlsx` alias `@e965/xlsx@0.20.3` sin cotejar; 9 avisos solo de desarrollo | `.github/workflows/ci.yml`; `npm audit` | V | S |
| D-15 | Info | Roles | «Mis GM» no es frontera: el comprador recibe todas las líneas (decisiones 99 y 310); las mismas cifras le llegan por Flujo, Huecos y Compras | `src/app/api/cobertura/route.ts`; `COMPRADOR_VE_CIFRAS_PLAN = true` | V | L si se cambia |
| D-16 | Info | Base | Tabla residual `prueba_conexion` (S-09); ACL por defecto de `supabase_admin` abre a `anon`/`authenticated` (S-10) | advisor; `pg_default_acl` | V | S |
| D-17 | Info | Config | `.env.local.example` dice lo contrario del código sobre `URL_PUBLICA` | `.env.local.example` vs `src/lib/correo/configuracion.ts:16` | V | S |
| D-18 | Info | Exposición | Sin `robots.txt` ni `X-Robots-Tag` | `GET /robots.txt` → 307 a login | V | S |
| D-19 | Info | PWA futura | `/sw.js` y `/manifest.webmanifest` serán las primeras rutas sin guard | `docs/modulos/10-pwa.md` | V | — |
| D-20 | Info | Operación | Respaldos, monitoreo y alertas sin documentar ni instrumentar | sin Sentry ni equivalente | V ausencia / I respaldo | M |

### Escenarios y corrección

- **Credenciales (D-01, D-02, D-10).** Claves comunes o filtradas contra el correo del primer admin, que está en el repo; una clave de admin da todo, sin segundo factor. Corrección: protección de claves filtradas y largo mínimo 12 en el panel; MFA TOTP para admin y gerente; «Mi cuenta» con cambio de clave propio, clave temporal de un solo uso y cierre global de sesiones al resetear.
- **Sesión (D-03, D-04, D-07).** Un equipo compartido o robado conserva la sesión meses; un XSS futuro lee la cookie. Corrección: tope de sesión de 7 a 30 días e inactividad en el panel; `cookieOptions: { secure: true }` en producción; CSP etapa 1 aplicada y después nonce.
- **Agentes (D-05).** Un agente lee contenido no confiable con instrucciones inyectadas y ejecuta `execute_sql` o una migración sin confirmación; si el token es de organización alcanza otros proyectos. Corrección: quitar `apply_migration` y `execute_sql` del `allow` o MCP de solo lectura acotado a `tzjsxzmsvvhxyiooihyq`.
- **Auditoría (D-06).** Un admin sube a otro a admin, extrae y revierte sin evidencia. Corrección: `usuario_eventos` de solo inserción y log de auditoría de Auth.
- **CSRF (D-08).** Hoy no explotable; si se relajara `SameSite`, un formulario ajeno podría disparar «Recalcular» o «limpiar cargas». Corrección: rechazo central de métodos que mutan con `Sec-Fetch-Site: cross-site` u `Origin` ajeno (`origenPermitido` ya existe en `src/lib/fotos/validar.ts`).
- **DoS (D-09).** Bucle sobre lecturas pesadas o IA degrada la única instancia. Corrección: `crearLimitadorFrecuencia` por usuario en rutas costosas; alerta de reinicios.
- **Último admin (D-11).** Dos admins se degradan a la vez. Corrección: función SQL con candado o trigger.
- **«Mis GM» (D-15).** Decisión tomada, no vulnerabilidad. Recomendación: mantenerlo mientras los compradores sean internos; decidirlo antes de sumar externos (filtrar en cobertura, flujo, huecos y compras, esfuerzo L). Incoherencia menor: `/api/flujo/llegadas` sí filtra en servidor.

### CSP: pasar a aplicada

La etapa 1 con `'unsafe-inline'` es de bajo riesgo por análisis estático (sin workers ni `eval`, descargas por `blob:` en enlace, Supabase cubierto en `img-src`/`connect-src`). Mirar en consola antes: Excel, subida de fotos desde el teléfono y vista previa del correo. La etapa 2 (nonce) obliga a que `/login` sea dinámica.

## 3. Verificado y en buen estado

- **Guards:** 238 `route.ts`, 301 handlers; 280 con guard en las primeras líneas, el resto delegado o envuelto; 484 pruebas de guards y seguridad pasan.
- **Escalada de rol:** escrituras de `/api/usuarios` con `requireAdmin`; sin auto-degradarse, auto-desactivarse ni dejar sin admin.
- **Desactivados:** baneados en Auth y `perfiles.activo` leído en cada petición.
- **IDOR:** ids UUID; el comprador solo edita sus borradores (muestreo).
- **Cachés REND 1:** sin fuga entre roles.
- **Base:** 82 tablas con RLS y 0 políticas; 0 privilegios efectivos de `anon`/`authenticated`; 126 funciones sin `security definer` y con `search_path=""`; vistas `security_invoker`; bucket de fotos privado (400 KB, solo JPEG); eventos solo `select, insert`; sin `pg_graphql`.
- **Entradas:** JSON obligatorio, tope 6 MB, zod; sin `.ilike()` con texto de usuario; CSV escapa fórmulas; Excel solo en el navegador; fotos con `Origin`, tope y sin metadatos.
- **Front:** 0 `dangerouslySetInnerHTML`; `?next=` saneado.
- **Cabeceras:** HSTS 2 años, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP; API 401 con `no-store`; `http` → `https`.
- **Secretos:** ninguno en árbol, historial ni bundle; solo URL y llave publicable como `NEXT_PUBLIC_*`.
- **Errores:** texto crudo de Postgres/Auth no llega al cliente; login no distingue usuario inexistente de clave errónea.
- **Dependencias:** `npm audit --omit=dev` = 0; lockfile con `integrity`; CI con `contents: read`.

## 4. Hoja de ruta

**Tanda 1 · rápidas:** panel de Supabase Auth (claves filtradas, largo 12, tope e inactividad de sesión, signups cerrados, límites, log de auditoría); `secure: true` en cookies; quitar escrituras del `allow` de agentes; CSP etapa 1 aplicada; chequeo central de `Sec-Fetch-Site`/`Origin`; menores (comentario de `.env.local.example`, `X-Robots-Tag: noindex`, borrar `prueba_conexion`, acciones por SHA, Dependabot, cotejar `xlsx`).

**Tanda 2 · estructurales:** «Mi cuenta y sesiones» con MFA para admin y gerente; auditoría de administración; límite de frecuencia en rutas costosas y último admin atómico; CSP con nonce; decisión sobre «Mis GM».

**Tanda 3 · madurez:** respaldo y restauración ensayada (RPO/RTO, fotos incluidas); monitoreo y alertas; logs sin valores y retención de datos personales; plan multi-instancia; PWA; prueba de intrusión con sesión por rol.

## 5. No comprobado

Panel de Supabase Auth (signup, JWT, límites, SMTP; `*.supabase.co` no alcanzable desde la sesión); `Set-Cookie` real y pruebas con sesión; Railway (variables, accesos, logs, réplicas); GitHub (protección de rama, secret scanning); respaldos y PITR; Resend (SPF, DKIM, DMARC); alcance del token del MCP de Supabase; si `up.railway.app` está en la Public Suffix List; las 28 escrituras abiertas al comprador una por una; la CSP en navegador real.
