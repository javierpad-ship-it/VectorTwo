# Plan de pruebas integrales de Vector2 (agente `pruebas`, modelo haiku)

Versión del plan: 2 (2026-12-02; la 1 se ajustó tras su primera corrida: 1.4, 3.1, 6.3 y 6.4). Las pruebas estáticas que fijan `APP_VERSION` (`tests/curvas.estatico.test.ts`, `tests/proyeccion.pantalla.estatico.test.ts`) se actualizan en cada cambio de versión: si N1.3 falla solo por ellas, es un olvido del documentador, hallazgo **importante**. Lo ejecuta el agente `pruebas` (`.claude/agents/pruebas.md`, modelo `haiku`) y lo coordina la sesión principal. Es complementario de `qa` (que revisa el diff de cada módulo con criterio) y de `seguridad` (que audita): `pruebas` corre **la aplicación entera de punta a punta**, siempre con los mismos pasos, y reporta qué pasó. No escribe código, no corrige nada y no toca datos reales.

## 0. Cuándo se corre

| Momento | Qué niveles | Quién lo pide |
|---|---|---|
| Antes de cada publicación (después de `qa` y `seguridad`, antes del commit) | N1, N2, N3, N6 | el coordinador |
| Después de cada push a `claude/epic-faraday-40fzee` (Railway redespliega) | N4 | el coordinador |
| Una vez por semana o cuando Javier lo pida | todos los disponibles | el coordinador |
| Cuando existan usuarios de prueba (ver §5) | N5 | Javier lo habilita |

## 1. Reglas que el agente no rompe

1. **Nunca** usa herramientas MCP de Supabase ni se conecta a un proyecto Supabase. Toda base de datos es el Postgres local del contenedor (`scripts/lib-pg.sh` se niega a correr contra un host remoto; no se salta ese candado).
2. **Nunca** escribe en producción: contra la URL de Railway solo `GET` y `HEAD`, sin sesión, con una pausa de al menos 200 ms entre pedidos y como máximo 400 pedidos por corrida.
3. **Nunca** modifica archivos del repositorio, hace commit ni push. Si una prueba deja archivos (`.next/`, bases locales), no los commitea; los temporales y los logs van al scratchpad de la sesión, nunca a `/tmp` suelto.
4. Nada de credenciales: ni las pide, ni las imprime, ni las guarda. Las variables de entorno del build local son las ficticias de `.github/workflows/ci.yml`.
5. Sin datos reales en el informe: si un error trae cifras o nombres de marcas, los resume ("trae 3 marcas") sin copiarlos.
6. Si un paso falla, **no lo repite más de una vez** ni lo "arregla": lo anota con el comando, el código de salida y las últimas 40 líneas, y sigue con el paso siguiente que no dependa de él.
7. Un fallo intermitente se anota como fallo; "flake" no es un veredicto.

## 2. Preparación (N0)

```bash
cd /home/user/VectorTwo
git status --short            # anotar si el árbol tiene cambios sin commit (no es un fallo)
node -v && npm -v
npm ci                        # solo si node_modules no existe o package-lock.json cambió
sudo -n pg_ctlcluster 16 main start 2>/dev/null || pg_ctlcluster 16 main start   # Postgres local
pg_lsclusters                 # debe decir "online"
```

Variables ficticias para build y servidor local (las mismas de la CI):

```bash
export NEXT_PUBLIC_SUPABASE_URL=https://ci-ficticio.supabase.invalid
export NEXT_PUBLIC_SUPABASE_ANON_KEY=ci-anon-key-ficticia
export SUPABASE_SERVICE_ROLE_KEY=ci-service-role-key-ficticia
export NEXT_TELEMETRY_DISABLED=1
```

## 3. Niveles

### N1 · Estático y unitarias (sin base)

| # | Comando | Pasa si |
|---|---|---|
| 1.1 | `npm run lint` | sale 0, sin errores (avisos se cuentan) |
| 1.2 | `npx tsc --noEmit` | sale 0 |
| 1.3 | `npx vitest run` | sale 0; anotar archivos y pruebas totales y la duración |
| 1.4 | `npm run build` | sale 0; anotar cuántas rutas genera |

### N2 · Base de datos local (Postgres real)

| # | Comando | Pasa si |
|---|---|---|
| 2.1 | `bash scripts/validar-migraciones-local.sh` | aplica todas las migraciones dos veces (idempotencia) y sale 0; anotar el `DATABASE_URL` que imprime |
| 2.2 | `export DATABASE_URL=<el de 2.1>` y `bash scripts/correr-humos.sh` | sale 0 y ningún caso queda en falso; anotar casos por humo |
| 2.3 | `VT_INTEGRACION_OBLIGATORIA=1 npm run test:integracion` | sale 0 (incluye permisos, inmutabilidad, concurrencia y deriva de `database.types.ts`) |
| 2.4 | `ls supabase/migrations` contra la tabla «Reservas de migraciones» de `docs/PLAN.md` §5 | cada archivo `00NN_*.sql` aparece en la tabla con el mismo número |

### N3 · Aplicación local de punta a punta, sin sesión (Chromium + Playwright)

Levanta el build de N1.4 con `npm start -- -p 3100` en segundo plano (esperar a que `curl -s -o /dev/null -w '%{http_code}' localhost:3100/login` dé 200; máximo 60 s). Playwright ya está instalado (`require('playwright')`, `chromium.launch()` sin opciones). Pasos:

| # | Prueba | Pasa si |
|---|---|---|
| 3.1 | Abrir `/login` en Chromium | carga sin errores de consola propios, muestra el formulario (correo, contraseña, botón) y el logo. Los `ERR_TUNNEL_CONNECTION_FAILED` hacia el Supabase ficticio (`*.supabase.invalid`) o hacia hosts que el proxy del contenedor bloquea son esperados: anotar el host y no contarlos como fallo |
| 3.2 | Cada página de `src/app/(app)/**/page.tsx` (convertir la ruta del archivo en URL; los segmentos `[x]` se omiten) | sin sesión redirige a `/login` (URL final contiene `/login`), nunca muestra datos ni un 500 |
| 3.3 | Cada `src/app/api/**/route.ts`: por cada método exportado (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) un pedido sin cookie (`POST/PUT/PATCH` con cuerpo `{}` y `content-type: application/json`) | responde **401** con JSON; nunca 200, nunca 500, nunca HTML de error de Next. Las excepciones públicas deben estar listadas en el guard estático (`tests/api.guards.estatico.test.ts`); si una ruta no está ahí y no da 401, es hallazgo **bloqueante** |
| 3.4 | Login con credenciales inventadas (`prueba@ejemplo.invalid` / `x`) | muestra un mensaje de error legible, sin traza ni texto en inglés del proveedor |
| 3.5 | Viewport de teléfono (`devices['iPhone 13']`) en `/login` | sin desborde horizontal (`document.documentElement.scrollWidth <= innerWidth`) |
| 3.6 | Cabeceras de seguridad en `/login` y en un `/api` | anotar `content-security-policy`, `x-frame-options` o `frame-ancestors`, `x-content-type-options`, `referrer-policy`; la ausencia es hallazgo **menor** |

Al terminar, detener el servidor (`kill` del proceso) y verificar que el puerto quedó libre.

### N4 · Producción sin sesión (Railway, solo lectura)

Solo si el coordinador pasa la URL en `VT_URL_PRODUCCION` (no es secreta; la da Javier). La de producción es `https://vectortwo.up.railway.app` (permitida por el proxy de la sesión; `vector2.up.railway.app` no es el host). Las cabeceras de seguridad (3.6) las manda tanto el build local de N3 como producción (comprobado el 2026-12-12). Solo `GET`/`HEAD`, sin cookie.

| # | Prueba | Pasa si |
|---|---|---|
| 4.1 | `GET $VT_URL_PRODUCCION/login` | 200 en menos de 3 s |
| 4.2 | Las mismas rutas de 3.2 | redirigen a `/login` |
| 4.3 | Solo los `GET` de 3.3 | 401 JSON |
| 4.4 | Versión desplegada | si una ruta pública expone `APP_VERSION`, coincide con `src/lib/version.ts` del commit empujado; si no hay ruta pública que la exponga, anotarlo como "no verificable sin sesión" (lo confirma Javier al pie del menú) |
| 4.5 | Tiempo de respuesta | anotar mediana y máximo de 4.2 y 4.3; un máximo sobre 5 s es hallazgo **menor** |

### N5 · Con sesión, por rol (pendiente de habilitar)

No se corre hasta que Javier cree un entorno de pruebas aparte de producción (proyecto Supabase de pruebas o rama de base) con tres usuarios ficticios (`admin`, `planner`, `comprador`) y entregue sus credenciales como secretos del entorno (nunca por chat). Mientras tanto, el recorrido con sesión lo hace Cowork con `docs/pruebas/cowork-checklist.md`. Cuando se habilite:

- **5.1 Menú por rol.** Cada rol ve exactamente lo que dice `src/lib/nav.ts`. El comprador no ve Planificación ni Administración, y si abre una de esas URL a mano, la página lo redirige a `/`.
- **5.2 Lecturas.** Cada pantalla del menú carga sin error y sin aviso de lectura lenta en menos de 10 s.
- **5.3 Escrituras ficticias.** Solo en el entorno de pruebas, el ciclo completo de un módulo: crear una marca inventada, una compra en borrador con un proveedor inventado y una revisión del seguimiento. Después se comprueba que el comprador no puede hacer las escrituras de planner (403).
- **5.4 Excel.** Cada botón de exportar descarga un `.xlsx` que abre con `xlsx` y trae las hojas esperadas.

### N6 · Coherencia del repositorio

| # | Prueba | Pasa si |
|---|---|---|
| 6.1 | `APP_VERSION` de `src/lib/version.ts` | aparece como entrada más reciente de `docs/CHANGELOG.md` y como «Vigente» en `docs/PLAN.md` §5 |
| 6.2 | Cada ruta de `src/lib/nav.ts` | tiene su `page.tsx` |
| 6.3 | Cada pantalla que `docs/PLAN.md` §5 da por construida (tabla de estado) | su ruta existe. Las rutas que una ficha nombra para entregas futuras (E2, E3, `0.13.1`…) no cuentan |
| 6.4 | `git ls-files` | no hay `.env*` (salvo `.env.local.example`), nada bajo `datos/` salvo `datos/LEEME.md` (explicativo), ningún `.xlsx` o `.csv` fuera de `tests/` y `public/` |
| 6.5 | `grep -rnE "(sk-|sb_secret_|eyJhbGciOi)[A-Za-z0-9_-]{20,}" --exclude-dir=node_modules --exclude-dir=.next .` | sin coincidencias |

## 4. Informe

El agente devuelve un solo informe en este formato (el coordinador lo guarda en `docs/pruebas/informes/AAAA-MM-DD-<versión>.md` si hay algo que conservar):

- **Veredicto:** VERDE (todo pasa), ÁMBAR (solo menores) o ROJO (algún bloqueante o importante).
- **Contexto:** commit (`git rev-parse --short HEAD`), `APP_VERSION`, niveles corridos y los saltados, con el motivo.
- **Tabla de resultados:** id de la prueba, resultado (✅, ❌ o ⏭), duración y una línea de evidencia.
- **Hallazgos numerados:** severidad (bloqueante, importante o menor), id de la prueba, comando exacto, salida recortada a 40 líneas y qué se esperaba.
- **No probado:** lista honesta de lo que quedó fuera.

Severidad: un 200 o un 500 sin sesión en una ruta de datos es **bloqueante**. Que falle N1 o N2, o que una página sin sesión muestre contenido, es **importante**. Las cabeceras, los tiempos y los avisos de lint son **menores**.

## 5. Pendientes para ampliar el plan

- Entorno de pruebas con sesión (N5). Necesita una decisión de Javier: proyecto Supabase aparte o rama de base, y usuarios ficticios.
- Que `APP_VERSION` se pueda leer sin sesión (por ejemplo en el pie de `/login`), para que N4.4 deje de depender de Javier.
- Llevar N3 a la CI (`.github/workflows/ci.yml`) cuando se estabilice.
