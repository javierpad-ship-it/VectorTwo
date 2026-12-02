# Auditoría de seguridad · 07j E1a «Mesa de decisión» (0.22.0 · M7 k) · 2026-12-02

Alcance: `src/lib/mesa/**`, `src/app/api/mesa/**`, `src/app/(app)/planificacion/mesa/**`, `src/app/(app)/administracion/mesa-importar/**`, `src/lib/nav.ts`, migración 0045. Solo lectura. La base no se consultó (hechos dados por quien pidió la auditoría; no verificados por mí). El cuerpo de las funciones SQL (0044) no se releyó.

## Resultado: sin bloqueantes. 0 importantes. 3 menores.

### Guards y roles (verificado leyendo los 11 `route.ts`)
- 9 handlers con `requirePlanner` como primera línea: `/api/mesa`, `corridas`, `opciones`, `estado`, `laminas/[id]` (GET y PATCH), `ajustes`, `aprobar`, `retirar`, `versiones`.
- `importar` y `importar/previsualizar` empiezan con `requireAdmin`.
- Ningún handler lee cuerpo o query antes del guard. El comprador no llega a ningún handler (el guard devuelve 403).
- Retirar o reactivar una lámina (PATCH `activo`) es solo admin (`403 solo_admin`). Cambiar parámetros del motor es solo admin (`parametros_solo_admin`, servicio.ts ~577).
- `nav.ts:71` (planificación) y `nav.ts:116` (importar, admin) son solo visibilidad; la defensa real está en el servidor.

### Entradas
- Todos los cuerpos y queries pasan por zod con `strictObject` y el `error` de `estricto` (esquemas.ts:25). Un campo no esperado devuelve 400.
- Foto, autor, rol y perfil no están en ningún esquema. `actorDe` (rutas.ts:19) los toma de la sesión; el rol se normaliza a `admin` o `planner`. En el importador, `usuarios[].perfil_id` lo elige el admin. Es el único autor que viene del cliente, y solo para el rol admin.
- `leerCuerpo` (respuestas.ts) exige `application/json` (415), limita a 6 MB con `content-length` y con el tamaño real, y lo hace antes de parsear.
- Topes por elemento: 400 láminas, 400 decisiones, 200 GML por lámina, 40 tiendas, `max()` en cada cadena y `acotado()` en los records. El servidor corta con 413 `demasiado_grande` si hay más de 20 000 valores (servicio-importar.ts, `MAX_VALORES_IMPORTAR`).
- `slugLamina` valida el `[id]` por regex antes de leer nada (rutas.ts:10).
- La importación exige `huella_previa` igual a la recalculada por el servidor (`vista_previa_distinta`). Un cliente no puede saltarse la previsualización con datos distintos.

### Corrida de otro año o prototipo (`corrida_guardado` y `sin_corrida`)
- `decidir` (servicio.ts ~1170) acepta `cuerpo.corrida_id` solo si está en `corridasPermitidas`: la vigente del año o la corrida de la última versión o de la aprobación, filtradas por `ctx.corridas` (las del año) y `origen === "motor"`.
- Una corrida de otro año o del prototipo da 409 `sin_corrida` (o `corrida_distinta`). Con `ctx.vigente` nulo da `sin_corrida`.
- `corridaGuardado` (servicio.ts:887) usa la misma regla, así que lo que muestra la pantalla coincide con lo que acepta el servidor.
- `anio_solo_lectura` se comprueba antes. La proyección se valida contra `ctx.proyecciones` (`proyeccionMirada`).
- El `409 sin_corrida` devuelve `corrida_id` de la vigente. Es un uuid de dato no sensible, visible para un planner.

### XSS
- No hay `dangerouslySetInnerHTML`, `innerHTML` ni `href` con datos del archivo (grep en mesa y mesa-importar). Los títulos, notas y nombres de grupo del prototipo se pintan como texto de React.
- No hay `localStorage` en esas carpetas.

### Errores
- `fallaBase` usa `traducirErrorDb`: el mensaje al cliente es genérico y el detalle va a `console.error`. `fallaInterna` devuelve texto fijo.
- `mapearCodigoRegistro` (servicio.ts ~1148) reenvía a la respuesta `detalle` de `decision_invalida`, y solo en la rama `decision_invalida`. El valor lo fija la función SQL. Es dato interno de validación sin información de la base.

### Recursos (0045 y candado)
- `crearCorrida` revisa `enCurso.has(anio)` y hace `enCurso.add` sin `await` entre medias (servicio.ts:585-586). No hay carrera dentro del proceso. `finally` lo libera siempre.
- La lectura pasa además por `semaforoVenta` (máximo 2 a la vez, cola de 5 s, luego 503). Una corrida pesada (work_mem 64 MB) no puede ser más de 1 por año. Como solo se calcula el año en curso, en la práctica es 1, y como mucho 2 con el semáforo.
- Como work_mem se aplica por nodo y no por llamada, 64 MB × varios nodos de agregación y orden puede pasar de 64 MB en una sola llamada. Con una única corrida a la vez es aceptable.
- `enable_nestloop=off` solo afecta a esa función. La 0045 es idempotente, no cambia el cuerpo ni los grants (`ALTER FUNCTION ... SET` conserva los privilegios).

## Hallazgos menores

| ID | Sev. | Dónde | Descripción | Corrección |
|----|------|-------|-------------|-----------|
| M-1 | Menor | servicio.ts:139 (`enCurso`) | El candado es por proceso. Si Railway escalara a más de una instancia, o durante un despliegue con solape, dos corridas simultáneas pasarían (cada una con 64 MB × nodos). El comentario del semáforo da por hecha una sola instancia. | Documentarlo como supuesto en el hito. Si se escala, usar un candado en base (`pg_try_advisory_lock` dentro de una función solo `service_role`). |
| M-2 | Menor | importador.tsx:43 (`f.text()`) | No hay tope de tamaño en el navegador antes de leer y parsear el archivo; un JSON enorme puede colgar la pestaña del admin. El servidor sí corta a 6 MB, así que no es explotable contra el servidor. | Rechazar `f.size` mayor que ~5 MB antes de `f.text()` con un mensaje claro (además ahorra el envío). |
| M-3 | Menor (no verificado) | esquemas.ts, `z.record(z.string()...)` con claves del archivo | Un JSON con la clave `"__proto__"` en `st`, `ag`, `rows` o `det` podría comportarse distinto según la versión de zod. No lo probé. El impacto se limita al admin y al propio payload. | Añadir un test: `JSON.parse('{"__proto__":...}')` pasado por `laminaPrototipo` no debe alterar `Object.prototype`. |

## Resumen

| Área | Estado |
|------|--------|
| Guards en 11 handlers | OK |
| Comprador sin acceso | OK |
| Zod estricto en cuerpos y queries | OK |
| Autor, foto y rol fijados por el servidor | OK |
| Límites del importador antes de parsear | OK (6 MB, 400 elementos, 20 000 valores); M-2 en cliente |
| Corrida de otro año o prototipo | OK (lista permitida en servidor) |
| XSS | OK |
| Errores sin detalles de la base | OK |
| Recursos y candado | OK con M-1 (por proceso) |
| Migración 0045 | OK |

## No comprobado
- Estado real de la base (RLS, grants, md5 de las funciones): lo di por cierto según lo recibido.
- Que las funciones SQL de la 0044 vuelvan a validar que `corrida_id` pertenece al año y que `perfil_id` es válido. La capa de aplicación ya lo filtra. La 0044 ya está auditada.
- Pruebas en ejecución: lectura estática, sin lanzar vitest.
