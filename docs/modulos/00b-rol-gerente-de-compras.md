# 00b · Rol «Gerente de compras»

> **Estado: construida el 2026-12-07 como `0.26.0 · M0 b` (commits `7e31fc2` a `ec3f2f6`); migración `0053` aplicada en Vector2 el 2026-12-07; QA apto y seguridad sin bloqueantes; falta el hito con Javier (sección AD del checklist). Lo que se construyó y en qué se apartó de esta especificación está en «Lo construido», al final.**
>
> Especificación del `arquitecto` (opus), 2026-12-07, ajustada el mismo día con la revisión independiente del `arquitecto-revisor` (inventario completo de comparaciones de rol en §0.1, migración en un solo archivo con poscondición en §2.2, `/usuarios/page.tsx`, responsables de viaje, regla R-8 reescrita, «Aprobadores de compras» en solo lectura).** La pregunta central (qué escribe) **ya la respondió Javier** el mismo día; queda como decisión (275), no como pregunta.
>
> - Amplía [M0 · Cimientos](00-cimientos.md) (`perfiles.rol`, guards, `/usuarios`, menú) y [M1b · Responsables género-mundo](01b-responsables.md) (quién puede tener GM asignados). Toca las rutas de todos los módulos solo a través de los guards.
> - **Migración:** `0053_rol_gerente_compras.sql` (la siguiente libre; marcador `0M0B` si otra ficha la tomara antes), **un solo archivo versionado** aplicado con `apply_migration` en una sola pasada: tres `check` de rol que se amplían con `drop constraint if exists … , add constraint …` (§2.2, excepción registrada como decisión 278), `create or replace` de las funciones que comparan roles, poscondición en un bloque `do $$` y el registro en `migraciones_aplicadas`.
> - **Versión:** **`0.26.0 · M0 b`**. Se construye **antes** que [08h · Etapas de compra](08h-etapas-de-compra.md). Hito: sección **AD** de `docs/pruebas/cowork-checklist.md`.
> - Commits `M0:` (es la ficha de usuarios y roles). Sin datos reales: gerente G, comprador C1, planner P, admin A.
> - Decisiones: **275 a 282, vigentes** (§10, registradas en `DECISIONES.md`); la 275 es de Javier. Esta ficha se construye primero, así que toma las primeras libres después de la 274 de M15; la [08h](08h-etapas-de-compra.md) sigue desde la 283.

## 0. Punto de partida (verificado el 2026-12-07, HEAD `8975def`; inventario de roles rehecho con `grep` en HEAD `2a15634`, `0.25.1 · M8`)

**Pedido de Javier (textual).** «Hagamos un tipo de usuario gerente de compras que tenga acceso a ver todo, excepto crear usuarios, pero igual pueda tener GM asignados.»

**Respuesta de Javier a la pregunta de alcance (2026-12-07):** el gerente de compras **también escribe todo lo que escriben el planner y el comprador**; además **ve todo** y **puede tener GM asignados**; **lo único que no puede es gestionar usuarios**.

| Pieza | Estado real |
|---|---|
| `perfiles.rol` | `check (rol in ('admin', 'planner', 'comprador'))` (`0000`, constraint `perfiles_rol_check`); `default 'comprador'` desde `0013` |
| TS | `src/lib/auth/roles.ts`: `ROLES`, `ETIQUETA_ROL`, `DESCRIPCION_ROL`, `normalizarRol` (desconocido → `comprador`), `esAdmin`, `puedeEditarMaestros` (admin o planner). `src/lib/auth/guard.ts`: `requireUser`, `requirePlanner` (= `puedeEditarMaestros`), `requireAdmin` |
| Uso de los guards | 57 rutas con `requireUser`, **142 con `requirePlanner`** (lecturas y escrituras de Planificación, maestros, M14, M15, compras de planner…), 17 con `requireAdmin` (usuarios, motor de IA, decisión de dirección de M14, migración del prototipo de la mesa, limpiar fotos huérfanas) |
| Comparaciones de rol sueltas en TS y SQL | **Inventario completo en §0.1** (el «20 con `"planner"`» de la primera versión se quedaba corto: faltaban `usuarios/page.tsx`, los responsables de viaje y el importador de la mesa) |
| **Rol que se registra «como planner»** | `src/app/api/seguimiento/revisiones/route.ts:33`, `src/lib/mesa/rutas.ts:23` y `src/lib/mesa/servicio-importar.ts:184` arman el rol con `rol === "admin" ? "admin" : "planner"`: un rol nuevo quedaría escrito (o mostrado) como planner. Los tipos `ActorMesa` (`mesa/servicio.ts:153`), `RolDecision` (`mesa/tipos-api.ts:25`), `ActorRevision` (`seguimiento/servicio.ts:772`) y el `o.rol` de `traducirCodigoMesa` (`mesa/escritura.ts:859`) admiten solo `admin` y `planner` |
| `check` de rol en tablas de historial | `revisiones_seguimiento.rol in ('admin','planner')` (0043), `decisiones_lamina.rol in ('admin','planner')` (0044), `aprobaciones_direccion.rol = 'admin'` (0041, solo el admin decide, D7 de M14) |
| Funciones SQL que comparan roles | `agrupador_responsable_asignable` (0032: comprador o admin pueden ser responsables de un viaje); funciones de la mesa (0044 y 0046) que exigen `pf.rol in ('admin','planner')` y `pf.rol = 'admin'` para los poderes del admin; el actor `restringido` de compras (`pf.rol = 'comprador'`, en 0034, 0049 y 0050); `quitar_foto_linea` (foto de compra cancelada solo admin, 0039) |
| GM asignados | `responsables_genero_mundo` (M1b): **solo un comprador** puede ser responsable (`ROL_RESPONSABLE = "comprador"` en `src/lib/responsables/tipos.ts`, `motivoRechazoPerfil`, `motivoFaltante → responsable_no_comprador`). «Mis líneas» del flujo y de compras filtra por `perfil_id`, sin mirar el rol |
| Responsables de viaje, embarque y paquete (08b) | Otra lista, distinta de la de M1b: `ROLES_RESPONSABLE_ASIGNABLE = ["comprador", "admin"]` (`compras/agrupadores/tipos.ts:148`), usada por `esResponsableAsignable` (`agrupadores/responsable.ts:17`); `AsignableApi.rol` es `Extract<Rol, "comprador" \| "admin">` (`agrupadores/tipos-api.ts:256`) y `etiquetaAsignable` (`vista-agrupadores.ts:297`) solo marca al admin. En SQL, `agrupador_responsable_asignable` (0032:446) |
| Pruebas de guardas | `tests/api.guards.roles.test.ts` (guards reales, comprador → 403 en escrituras), `tests/api.guards.estatico.test.ts`, `tests/nav.test.ts`, `tests/auth.roles.test.ts`, `tests/usuarios.reglas.test.ts` |

### 0.1 Inventario de comparaciones de rol (grep en HEAD `2a15634`)

Búsqueda: `rol ===/!==` con literal, `.includes(rol)`, `.in("rol", …)`, listas y uniones de literales de rol en `src/` (sin `database.types.ts`), y `rol =`, `rol in (…)`, `pf.rol`, `p_actor ->> 'rol'` en `supabase/migrations/`. Se excluye el campo `rol` de `lamina_gml` (`propio`/`mal_clasificado`: `mesa/escritura.ts`, `mesa/laminas.ts`, `mesa/servicio*.ts`, `mesa/importar-decisiones.ts`, `mesa/esquemas.ts`, `desglose-gml.tsx`, `lamina.tsx`, constraint `lamina_gml_rol_check` de 0044:138), que no es un rol de usuario.

**A. TS: pasan a un predicado de `roles.ts` y cambian de comportamiento para el gerente**

| Archivo:línea | Hoy | Queda |
|---|---|---|
| `src/lib/auth/roles.ts:39` | `puedeEditarMaestros` = admin \| planner | suma `gerente_compras` (es el cambio que abre `requirePlanner`) |
| `src/lib/compras/permisos.ts:21` (`puedeEscribirCompras`) y `:26` (`esPlanner`) | admin \| planner | delegan en `puedeEditarMaestros` |
| `src/lib/compras/agrupadores/permisos.ts:59` (`esPlannerOAdmin`) | admin \| planner | delega en `puedeEditarMaestros` |
| `src/components/compras/agrupadores/vista-agrupadores.ts:27` (`puedeCerrarOCancelar`) | admin \| planner | delega en `puedeEditarMaestros` |
| `src/lib/proveedores/reglas.ts:10` y `:13` | admin \| planner | delegan en `puedeEditarMaestros` |
| `src/app/(app)/compras/flujo/flujo-panel.tsx:70`, `src/app/(app)/compras/registro/registro-panel.tsx:90` (`puedeEscribir`) | admin \| planner | `puedeEditarMaestros(rol)` |
| `src/app/(app)/compras/huecos-panel.tsx:104` y `:115` | `rol !== "comprador"` (enlace a Proyección) | `veTodo(rol)` |
| `src/components/compras/vista-huecos.ts:71`, `src/components/compras/agrupadores/vista-agrupadores.ts:213`, `src/app/(app)/maestros/responsables/responsables-panel.tsx:74` | abre en «Mis…» si `rol === "comprador"` | `puedeSerResponsableGm(rol)` (decisión 279) |
| `src/app/(app)/maestros/responsables/responsables-panel.tsx:217` | enlace a Usuarios si `rol === "admin"` | `puedeVerUsuarios(rol)` |
| `src/app/(app)/usuarios/page.tsx:9` | `redirect("/")` si `r.rol !== "admin"` | `!puedeVerUsuarios(r.rol)`; pasa `soloLectura = !esAdmin(r.rol)` al panel |
| `src/app/(app)/usuarios/usuarios-panel.tsx:54` | aviso M1b si el rol anterior es `comprador` y el nuevo no | `puedeSerResponsableGm(anterior) && !puedeSerResponsableGm(nuevo)` |
| `src/lib/responsables/tipos.ts:13` (`ROL_RESPONSABLE`), usado en `responsables/matriz.ts:65`, `:71`, `:88` y `responsables/reglas.ts:29` | `=== "comprador"` | `puedeSerResponsableGm(rol)`; `compradoresAsignables` pasa a `asignablesGm` |
| `src/lib/compras/agrupadores/tipos.ts:148` (`ROLES_RESPONSABLE_ASIGNABLE`), usado en `agrupadores/responsable.ts:17` | comprador \| admin | predicado nuevo `puedeSerResponsableViaje(rol)` = comprador \| admin \| gerente_compras; la constante sale |
| `src/lib/compras/agrupadores/tipos-api.ts:256` (`AsignableApi.rol`) | `Extract<Rol, "comprador" \| "admin">` | `Extract<Rol, "comprador" \| "admin" \| "gerente_compras">` |
| `src/components/compras/agrupadores/vista-agrupadores.ts:297` (`etiquetaAsignable`) | marca «(administrador)» | marca también «(gerente de compras)», con `ETIQUETA_ROL` |
| `src/app/api/seguimiento/revisiones/route.ts:33`, `src/lib/mesa/rutas.ts:23` | `rol === "admin" ? "admin" : "planner"` | el rol real (`Exclude<Rol, "comprador">`) |
| `src/lib/mesa/servicio-importar.ts:184` | convierte todo rol que no sea admin en `planner` | el rol real |
| `src/lib/mesa/consultas.ts:264` (`leerPerfilesAsignables`) | `.in("rol", ["admin", "planner"])` | los roles con `puedeEditarMaestros` (lista derivada de `ROLES`) |
| `src/lib/mesa/servicio.ts:153`, `src/lib/mesa/tipos-api.ts:25`, `src/lib/seguimiento/servicio.ts:772`, `src/lib/mesa/escritura.ts:859` | uniones `"admin" \| "planner"` | `Exclude<Rol, "comprador">` |
| `src/lib/nav.ts:24`, `:25`, `:133` | `TODOS`, `PLANIFICACION`, Administración `["admin"]` | §4.1 (la única lista de roles permitida fuera de `roles.ts`) |

**B. TS: siguen siendo del admin; solo cambian el literal por `esAdmin(rol)`** (sin cambio de comportamiento): `src/app/(app)/administracion/ia/page.tsx:10`, `src/app/(app)/administracion/mesa-importar/page.tsx:10`, `src/app/(app)/compras/fotos/fotos-panel.tsx:49`, `src/app/(app)/compras/registro/registro-panel.tsx:275`, `src/app/(app)/planificacion/aprobacion-direccion/page.tsx:16`, `src/app/(app)/planificacion/proyeccion/page.tsx:16`, `src/lib/fotos/modulo.ts:66`, `src/lib/mesa/escritura.ts:882`, `src/lib/mesa/servicio-escribir.ts:163`, `:185`, `:190`, `src/lib/mesa/servicio-simular.ts:289`, `:385`, `src/lib/mesa/servicio.ts:647`, `:648`, `:673`, `:1688`, `src/lib/usuarios/reglas.ts:21`, `:25`, `:41` (al menos un admin activo: el gerente no cuenta).

**C. TS: comparaciones con `"comprador"` que pasan a `esRestringidoEnCompras(rol)`** (sin cambio de comportamiento: el gerente no es restringido, como el planner): `src/lib/compras/captura.ts:163`, `src/lib/compras/servicio.ts:191`, `:1076`. `src/components/precios-objetivo/vista.ts:112` (abre en «Definidas») pasa a `!puedeEditarMaestros(rol)`.

**D. TS: literales legítimos que no son comparaciones** (R-8 no los prohíbe): `src/lib/responsables/matriz.ts:82` (`rolDeCelda`: un valor desconocido se muestra como `planner` para que **no** sea asignable; con el rol nuevo en `ROLES`, `esRol("gerente_compras")` es verdadero y no cae ahí), `src/app/(app)/usuarios/usuarios-panel.tsx:24` (`FORM_INICIAL.rol = "planner"`, valor por defecto del formulario), `src/app/(app)/administracion/mesa-importar/importador.tsx:379` (muestra el rol como texto), los tipos de M14 que fijan `rol: "admin"` para `aprobaciones_direccion`, y `src/lib/auth/roles.ts:8` (`ROLES`).

**E. SQL**

| Migración:línea · objeto | Hoy | Cambio en la `0053` |
|---|---|---|
| 0000:40 · `perfiles_rol_check` | admin, planner, comprador | amplía (§2.2) |
| 0043:120 · `revisiones_seguimiento_rol_check` | admin, planner | amplía |
| 0044:676 · `decisiones_lamina_rol_check` | admin, planner | amplía |
| 0041:87 · `aprobaciones_direccion_rol_check` | admin | **ninguno** (decisión 280); la poscondición comprueba que siga sin `gerente_compras` |
| 0041:1550 · `registrar_aprobacion_direccion` (lee `p ->> 'rol'`) | — | ninguno (ruta con `requireAdmin`) |
| 0032:446 · `agrupador_responsable_asignable` | comprador, admin | suma `gerente_compras` |
| 0044:1138 · `guardar_corrida_mesa` | `pf.rol in ('admin','planner')` | suma `gerente_compras` |
| 0044:1485 · `registrar_decision_lamina` | ídem | suma `gerente_compras` |
| 0046:391 · `aplicar_decision_mesa` | ídem (y `v_es_admin` en 0046:387) | suma `gerente_compras` en la lista; `v_es_admin` sin cambios |
| 0044:1775 · `importar_mesa_prototipo` | ídem | **ninguno**: sin uso desde la decisión 219 |
| 0034:62 `importar_compra`; 0049:383 `editar_compra`, 0049:929 `quitar_linea`, 0049:1079 `confirmar_compra`; 0050:929 `guardar_linea` (`restringido` si `pf.rol = 'comprador'`) | — | ninguno |
| 0039:497 y :553 · `guardar_proveedor` (`v_rol = 'comprador'`) | — | ninguno |
| 0039:921 · `quitar_foto_linea` (`v_rol is distinct from 'admin'`) | — | ninguno |

## 1. Objetivo

Dar de alta un cuarto rol, **`gerente_compras`** («Gerente de compras»), para quien dirige a los compradores: **ve todo lo que ve el admin, escribe todo lo que escriben el planner y el comprador, y puede ser responsable de combinaciones género × mundo como un comprador**. Lo único que no hace es **gestionar usuarios** (crear, cambiar rol, activar, desactivar, resetear clave, eliminar), que sigue siendo solo del admin, igual que las demás acciones reservadas al admin.

## 2. Modelo de datos (`0053_rol_gerente_compras`)

### 2.1 Sin tablas nuevas

El rol es un valor más de `perfiles.rol`. No hay tabla de permisos: Vector2 resuelve permisos en los guards y en funciones puras de TS (PLAN §3), y un cuarto valor no justifica cambiar eso.

### 2.2 `check` que se amplían (tres) y el que no

| Tabla · constraint | Hoy | Queda | Por qué |
|---|---|---|---|
| `perfiles` · `perfiles_rol_check` | `admin, planner, comprador` | `admin, planner, comprador, gerente_compras` | el rol nuevo |
| `revisiones_seguimiento` · `revisiones_seguimiento_rol_check` (07i) | `admin, planner` | `admin, planner, gerente_compras` | el gerente revisa desvíos como el planner (decisión 275) y el historial debe decir su rol real |
| `decisiones_lamina` · `decisiones_lamina_rol_check` (07j) | `admin, planner` | `admin, planner, gerente_compras` | ídem para las decisiones de la mesa |
| `aprobaciones_direccion` · `aprobaciones_direccion_rol_check` (M14) | `admin` | **sin cambios** | la decisión de dirección es del admin (decisión 280) |

Los nombres están verificados en el árbol: `perfiles_rol_check` (0000:40), `revisiones_seguimiento_rol_check` (0043:120) y `decisiones_lamina_rol_check` (0044:676). Cada uno se reemplaza con **una sola sentencia** `alter table public.<tabla> drop constraint if exists <nombre>, add constraint <nombre> check (rol in (…));`, que es atómica (no hay un instante sin restricción) e idempotente.

**Cómo se aplica (decisión 278).** Todo va en **un solo archivo versionado**, `supabase/migrations/0053_rol_gerente_compras.sql`, en este orden:

1. Las tres sentencias `alter table … drop constraint if exists X, add constraint X check (…)`, **escritas literalmente** (nunca dentro de un `execute` dinámico ni de un `format(...)`: el `DROP` tiene que verse en el archivo y en la revisión).
2. Los `create or replace function` de §2.3.
3. Un bloque `do $$ … $$` de **poscondición** que hace `raise exception` si, para cada una de las tres tablas, `pg_get_constraintdef` del constraint no contiene `gerente_compras`, o si la tabla tiene **más de un `check` sobre la columna `rol`** (`pg_constraint` con `contype = 'c'` y `conkey` igual al `attnum` de `rol` en esa tabla; la comprobación es por tabla, así que el `lamina_gml_rol_check` de otra tabla no cuenta). Comprueba además que `aprobaciones_direccion_rol_check` **siga sin** `gerente_compras`.
4. Al final, la fila en `public.migraciones_aplicadas` (convención de la `0035`).

`datos` la aplica con `apply_migration` del MCP en **una sola pasada** (sin partirla ni pedirle a Javier que pegue un bloque a mano). Si Supabase pide confirmar una operación destructiva por el `DROP CONSTRAINT`, **se le pide a Javier que la confirme**, sin esquivarla (ni reescribir la sentencia para que no la detecte). Es una excepción acotada a la regla del 2026-10-05 («migraciones sin `DROP`»), que existe por la confirmación que pide la herramienta, no por el `DROP` en sí. *Descartado:* partir la migración en dos con un bloque que Javier pega en el editor SQL (la primera versión de esta ficha: deja una migración que no está entera en el repositorio y depende de un paso a mano); columnas nuevas de rol (`rol_v2`) para esquivar el `DROP` (dos verdades sobre el rol de una persona); guardar `planner` en el historial cuando escribe el gerente (es lo que pasaría hoy, y falsea quién decidió).

Orden de publicación: primero la migración (inocua para el código vigente: amplía lo permitido y las funciones siguen aceptando lo de hoy), después el código. Nadie puede recibir el rol hasta que el código nuevo esté publicado (la pantalla de `/usuarios` vieja no lo ofrece).

### 2.3 Funciones SQL que se reemplazan (misma firma, `create or replace`)

| Función (última versión) | Cambio |
|---|---|
| `agrupador_responsable_asignable` (0032:446) | `rol in ('comprador', 'admin', 'gerente_compras')`: el gerente puede ser responsable de un viaje |
| `guardar_corrida_mesa` (0044:1138), `registrar_decision_lamina` (0044:1485), `aplicar_decision_mesa` (0046:391), cada una en su última versión | `pf.rol in ('admin', 'planner', 'gerente_compras')`; las comprobaciones `pf.rol = 'admin'` (recalcular con otros parámetros, sobrescribir cifras fijadas por otro, `v_es_admin` de 0046:387) **no cambian** |
| `importar_mesa_prototipo` (0044:1775) | **ninguna**: sin uso desde la decisión 219 |
| `registrar_aprobacion_direccion` (0041) | **ninguna** (decisión 280) |
| Funciones con actor `restringido` (`importar_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`…) y `guardar_proveedor` | **ninguna**: comparan con `'comprador'`, y el gerente no es restringido, como el planner |
| `quitar_foto_linea` (0039) | **ninguna**: quitar una foto de una compra cancelada sigue siendo solo del admin (`p_actor.rol = 'admin'`) |

La migración termina con la poscondición y su fila en `public.migraciones_aplicadas`. Humo `scripts/humo-0053.sql`: insertar y leer un perfil de prueba con el rol nuevo dentro de una transacción que se revierte; `agrupador_responsable_asignable` verdadero para un gerente activo; las tres tablas aceptan `gerente_compras` y `aprobaciones_direccion` lo rechaza; cada una de las tres tablas tiene exactamente un `check` sobre `rol`; aplicar la migración dos veces no cambia nada.

## 3. Contratos de API

### 3.1 Roles y predicados (`src/lib/auth/roles.ts`)

```ts
export const ROLES = ["admin", "planner", "comprador", "gerente_compras"] as const;
ETIQUETA_ROL.gerente_compras = "Gerente de compras";
DESCRIPCION_ROL.gerente_compras = "Ve todo y escribe lo mismo que el planner y el comprador; puede tener GM asignados; no gestiona usuarios.";

esAdmin(rol)                    // sin cambios: rol === "admin"
puedeEditarMaestros(rol)        // admin | planner | gerente_compras   ← requirePlanner admite al gerente
veTodo(rol)                     // nuevo: rol !== "comprador"
puedeVerUsuarios(rol)           // nuevo: admin | gerente_compras (solo lectura para el gerente)
puedeSerResponsableGm(rol)      // nuevo: comprador | gerente_compras  (M1b)
puedeSerResponsableViaje(rol)   // nuevo: comprador | admin | gerente_compras  (08b; reemplaza ROLES_RESPONSABLE_ASIGNABLE)
esRestringidoEnCompras(rol)     // nuevo: rol === "comprador" (el actor `restringido` de 08g y 0034)
```

`normalizarRol` sigue mandando un valor desconocido a `comprador` (el más restringido). **Regla de código:** ninguna **comparación** de un rol de usuario con un literal (`rol === "…"`, `rol !== "…"`, `.includes(rol)` sobre una lista armada a mano, `.in("rol", […])`) fuera de `roles.ts` y `nav.ts`; todo el inventario de §0.1 (A, B y C) pasa a usar estos predicados. Los literales que no son comparaciones (§0.1 D) siguen permitidos. Una prueba estática lo vigila (§5, R-8).

### 3.2 Guards (`src/lib/auth/guard.ts`)

| Guard | Admite | Cambio |
|---|---|---|
| `requireUser` | sesión y perfil activo | sin cambios |
| `requirePlanner` | `puedeEditarMaestros`: admin, planner, **gerente_compras** | solo por el predicado. Así las 142 rutas que hoy usa el planner (lectura y escritura de Planificación, maestros, M14 en lectura, M15, compras de planner) quedan abiertas al gerente sin tocar cada ruta |
| `requireAdmin` | admin | sin cambios |
| `requireVerUsuarios` (nuevo) | `puedeVerUsuarios`: admin, gerente_compras | lo usa solo `GET /api/usuarios` |

Las rutas que hoy abren con `requireUser` y deciden el rol en el servicio (las escrituras abiertas al comprador: importar, OC, captura y edición de sus borradores, agrupadores, proveedores, fotos) pasan el rol a funciones puras que, con §3.1, tratan al gerente como al planner (no restringido).

### 3.3 Matriz de permisos por área

«Escribe» = lo mismo que el planner y el comprador juntos (decisión 275). «Solo admin» = sigue siendo del admin.

| Área · ruta | Lee | Escribe | Solo admin (el gerente no) |
|---|---|---|---|
| Inicio `/` | sí, con los avisos de admin y planner (llegadas vencidas de 08e, seguimiento de 07i, mesa) | — | — |
| Compras: Huecos, Flujo (`/api/flujo/*`) | sí | parámetros del flujo y conciliación como el planner | — |
| Compras: registro (`/api/compras/*`) | sí | todo lo del planner: confirmar (emitir OC en 08h), editar cualquier compra con motivo, cancelar, carga inicial (hasta 08h; desde 08h la carga inicial queda solo para el admin, decisión 293 de esa ficha), aplicar reparto; y lo del comprador | — |
| Viajes y embarques (`/api/compras/agrupadores`, `viajes`, `embarques`, `paquetes`, `llegadas`) | sí | todo, incluidos cerrar, reabrir y cancelar agrupadores, validar embarques (08f) y cerrar o deshacer llegadas (08e) | — |
| Proveedores, Fotos | sí | todo, incluidos desactivar, eliminar y marcar intercompany | limpiar fotos huérfanas (`requireAdmin`); quitar una foto de una compra cancelada |
| Planificación: mesa, seguimiento, proyección, crecimientos, marcas al barrer, venta y stock, curvas (`/api/mesa`, `seguimiento`, `proyeccion`, `curvas`, `ventas`, `marcas-barrer`…) | sí, incluida la venta (la decisión 113 limita al comprador, no al gerente) | todo lo del planner (cargar venta y stock, aprobar y cerrar proyecciones, revisar desvíos, decidir en la mesa) | en la mesa: recalcular con otros parámetros y sobrescribir cifras fijadas a mano por otra persona; importar el catálogo y la migración del prototipo |
| Aprobación de dirección (M14, `/api/direccion/*`) | sí (las lecturas son `requirePlanner`) | — | **registrar la decisión de dirección** (`POST /api/direccion/aprobaciones`, decisión 280) |
| Maestros (árbol, responsables, marcas, precios objetivo, estacionalidad, tiendas, intercompany, reporte GMLE) | sí | todo lo del planner, incluido asignar responsables de GM | — |
| Administración → Usuarios (`/api/usuarios`) | **sí, en solo lectura** (`GET` con `requireVerUsuarios`, decisión 277) | **no**: crear, cambiar rol, activar o desactivar, resetear clave y eliminar siguen con `requireAdmin` | todo lo que escribe |
| Administración → Motor de IA, Migración del prototipo | no | no | todo |
| Administración → Aprobadores de compras (llega con 08h) | **sí, la pantalla en solo lectura** (como Usuarios; los demás roles ven quién aprueba en el detalle de cada compra) | no | designar |

### 3.4 Cambios en rutas concretas

| Ruta | Cambio |
|---|---|
| `GET /api/usuarios` | `requireAdmin` → `requireVerUsuarios`. Misma respuesta (incluye `responsabilidades`) |
| Página `src/app/(app)/usuarios/page.tsx` | hoy tiene su propio `r.rol !== "admin"` (línea 9) que devolvería al gerente a Inicio aunque la API lo deje pasar: pasa a `puedeVerUsuarios(r.rol)` y le pasa `soloLectura = !esAdmin(r.rol)` a `UsuariosPanel` |
| `POST /api/usuarios`, `PATCH`/`DELETE /api/usuarios/[id]` | sin cambios (`requireAdmin`). Con el gerente: `403` «Requiere permisos de administrador.» |
| `GET /api/responsables` | `compradores` pasa a llamarse en el tipo `asignables` (se conserva `compradores` como alias un tiempo) y trae compradores **y gerentes** activos, con su rol; sigue vacío para el comprador |
| `PUT /api/responsables`, `POST /api/responsables/asignar` | `motivoRechazoPerfil` acepta `comprador` y `gerente_compras`; el `409` dice «… no es comprador ni gerente de compras: no puede tener GM asignados.» |
| `POST /api/seguimiento/revisiones`, rutas de escritura de la mesa | el actor lleva el rol real (`admin`, `planner` o `gerente_compras`); `ActorMesa`, `RolDecision` y `ActorRevision` admiten `gerente_compras`; `src/lib/mesa/consultas.ts` (perfiles asignables de la mesa) suma el rol |
| `GET/POST` de viajes, embarques y paquetes (responsable) | el selector de responsable lista también gerentes: `puedeSerResponsableViaje` en TS, `agrupador_responsable_asignable` en SQL; `AsignableApi.rol` admite `gerente_compras` y `etiquetaAsignable` lo marca |
| `POST /api/mesa/importar` y su vista previa (`requireAdmin`) | `leerPerfilesAsignables` incluye gerentes y `servicio-importar.ts` conserva el rol real (hoy lo convierte en `planner`) |
| `POST /api/usuarios` (zod) | `z.enum(ROLES)` ya toma el rol nuevo; solo el admin lo asigna |

Errores: los de siempre (`401` sin sesión · `403` sin perfil, inactivo o rol insuficiente · `400` zod · `404` · `409` regla). Respuestas `{ data }` con `ok()`.

## 4. Pantallas

### 4.1 Menú (`src/lib/nav.ts`)

`TODOS` = los cuatro roles; `PLANIFICACION` = admin, planner y gerente de compras (las tres secciones de Planificación y los maestros restringidos); **Administración** pasa a `roles: ["admin", "gerente_compras"]` con `Usuarios` visible para ambos y `Motor de IA` y `Migración del prototipo` con `roles: ["admin"]`. Con 08h se suma «Aprobadores de compras», visible para ambos (el gerente en solo lectura). `puedeVerRuta` sale de esa lista, así que `/usuarios` deja entrar al gerente y `/administracion/ia` lo devuelve a Inicio.

| Sección | admin | planner | gerente de compras | comprador |
|---|---|---|---|---|
| General, Compras, Maestros (los de todos) | sí | sí | sí | sí |
| Planificación (Decidir, Proyección en detalle, Datos) y maestros de planificación | sí | sí | **sí** | no |
| Administración → Usuarios | sí | no | **sí (solo lectura)** | no |
| Administración → Motor de IA, Migración del prototipo | sí | no | no | no |

### 4.2 `/usuarios` para el gerente

- La tabla completa (nombre, correo, rol, activo, «Responsable de N combinaciones» con su enlace), con un `Alert` «Vista de solo lectura: solo un administrador gestiona usuarios».
- Sin formulario de alta ni controles de rol, activo, clave o eliminar (no se renderizan; la API los rechaza igual).

### 4.3 `/usuarios` para el admin

- El selector de rol ofrece «Gerente de compras» con su descripción.
- Los avisos de responsabilidades de M1b se ajustan: cambiar el rol de un **comprador a gerente** (o al revés) **no avisa** (sigue siendo asignable); de comprador o gerente a planner o admin avisa como hoy («ya no puede tener GM asignados: seguirán asignadas pero aparecerán como Faltantes»).

### 4.4 Responsables género-mundo (`/maestros/responsables`)

- El gerente **edita** la matriz (como el planner) y **puede ser asignado** en ella: el `Select` de cada celda lista compradores y gerentes activos, con el rol al lado del nombre del gerente («MARÍA PÉREZ · gerente»).
- Faltante por rol: el motivo `responsable_no_comprador` se muestra como «ya no puede tener GM» (el código conserva el nombre del motivo para no romper el CSV ni las pruebas; el texto del CSV cambia a «Responsable sin rol asignable»).
- Si el gerente tiene combinaciones, la matriz abre en «Mis combinaciones», como para el comprador (decisión 279).

### 4.5 «Mis…» en el resto de las pantallas

Huecos («Mis líneas»), Viajes y embarques («Mis embarques»), Flujo y Compras usan las combinaciones de `responsables_genero_mundo` por `perfil_id`, así que el gerente con GM asignados las tiene sin cambios de datos. Donde hoy la pantalla abre filtrada solo si `rol === "comprador"` (`vista-huecos.ts`, `vista-agrupadores.ts`, `responsables-panel.tsx`), pasa a `puedeSerResponsableGm(rol)`. Precios objetivo (`vista.ts` de M15) sigue abriendo en «Definidas» solo para el comprador: el gerente define precios, como el planner.

### 4.6 Botones y avisos por rol

Toda pantalla que hoy oculta un botón con «admin o planner» lo muestra al gerente (vía `puedeEditarMaestros`). Lo que se oculta con «solo admin» sigue oculto: decisión de dirección en M14, recalcular y sobrescribir en la mesa, limpiar fotos huérfanas, motor de IA, gestión de usuarios. El pie del menú muestra «Entraste como Gerente de compras».

## 5. Reglas de negocio (vitest)

1. **R-1 Catálogo.** `ROLES` tiene cuatro valores; `esRol("gerente_compras")` es verdadero; `normalizarRol` de un valor desconocido sigue dando `comprador`; `ETIQUETA_ROL` y `DESCRIPCION_ROL` cubren los cuatro.
2. **R-2 Predicados.** Tabla de verdad de `esAdmin`, `puedeEditarMaestros`, `veTodo`, `puedeVerUsuarios`, `puedeSerResponsableGm`, `puedeSerResponsableViaje` y `esRestringidoEnCompras` para los cuatro roles (28 casos); `esResponsableAsignable` de 08b da verdadero para un gerente activo y falso para un planner.
3. **R-3 Guardas reales** (`tests/api.guards.roles.test.ts`, sin mockear `guard.ts`): con el gerente, **toda** ruta con `requirePlanner` pasa el guard; toda ruta con `requireAdmin` responde `403` sin tocar tablas, **salvo** `GET /api/usuarios` (pasa); las escrituras abiertas al comprador pasan y el servicio **no** aplica la regla del borrador propio al gerente.
4. **R-4 Usuarios.** Con el gerente: `GET /api/usuarios` 200; `POST`, `PATCH`, `DELETE` 403. Las reglas de M0 no cambian: siempre queda al menos un admin activo; un gerente nunca cuenta como admin para esa regla; nadie se desactiva ni se elimina a sí mismo.
5. **R-5 Responsables.** `motivoRechazoPerfil` acepta comprador y gerente activos y rechaza planner y admin; `motivoFaltante` da `responsable_no_comprador` para planner o admin y `null` para un gerente activo; cambiar el rol de comprador a gerente no vuelve faltante ninguna celda; `avisoResponsabilidades("cambiar_rol", …)` solo se emite si el rol nuevo no es asignable.
6. **R-6 Historial con el rol real.** Una revisión de seguimiento y una decisión de la mesa escritas por el gerente guardan `rol = 'gerente_compras'` (nunca `planner`); la decisión de dirección rechaza al gerente en la API (`403`) y en la base (`check`).
7. **R-7 Menú.** `seccionesVisibles("gerente_compras")` = General, Compras, las tres de Planificación, Maestros completos y Administración solo con Usuarios; `puedeVerRuta("gerente_compras", "/administracion/ia")` es falso y `"/usuarios"` verdadero; los demás roles ven exactamente lo de hoy (las pruebas de `nav.test.ts` existentes no cambian para admin, planner y comprador).
8. **R-8 Sin comparaciones de rol a mano.** Prueba estática sobre `src/` (sin `database.types.ts`), fuera de `src/lib/auth/roles.ts` y `src/lib/nav.ts`: ninguna **comparación** de un rol de usuario con un literal de `ROLES` (`rol ===`/`!==` con `"admin"`, `"planner"`, `"comprador"` o `"gerente_compras"`, `.includes(rol)` sobre una lista literal, `.in("rol", [...])`), ni una conversión del tipo `rol === "admin" ? "admin" : "planner"`. **No** prohíbe los literales en sí: los usos de §0.1 D (`matriz.ts:82`, `usuarios-panel.tsx:24`, los tipos de M14) y el campo `rol` de `lamina_gml` (`propio`/`mal_clasificado`) quedan fuera, con una lista de excepciones explícita en la prueba. Los tipos de actor de la mesa y del seguimiento se derivan de `Rol`.
9. **R-9 Comprador intacto.** Todas las pruebas de permisos del comprador siguen pasando sin cambios (no se abre nada nuevo al comprador).

## 6. Criterios de aceptación / hito de prueba (sección AD del checklist)

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`; humo `scripts/humo-0053.sql` en dos pasadas.

Con Javier:

- [ ] `datos` aplica la `0053` con `apply_migration` en una sola pasada (si Supabase pide confirmar la operación destructiva, la confirma Javier); la poscondición no levantó error y `migraciones_aplicadas` la lista.
- [ ] En `/usuarios`, crea un usuario de prueba con rol «Gerente de compras».
- [ ] Como G, la URL `/usuarios` abre la lista (no lo devuelve a Inicio).
- [ ] Como G, el selector de responsable de un viaje lo lista con «(gerente de compras)» y puede asignarse un viaje.
- [ ] Como gerente G: ve Inicio, Compras, las tres secciones de Planificación, todos los maestros y Administración → Usuarios. No ve Motor de IA; la URL `/administracion/ia` lo devuelve a Inicio.
- [ ] En `/usuarios` ve la lista con el aviso de solo lectura y sin botones; un `POST /api/usuarios` responde 403.
- [ ] Como planner P, en Responsables género-mundo, asigna a G dos combinaciones; G las ve en «Mis combinaciones» y en «Mis líneas» de Huecos.
- [ ] Como G: confirma una compra de prueba, edita una confirmada con motivo, cancela otra; crea un viaje y lo cierra; valida un embarque; edita un precio objetivo; revisa un desvío del seguimiento y el historial dice «Gerente de compras».
- [ ] Como G: abre Aprobación de dirección, ve el tablero y no tiene el botón de decidir.
- [ ] Como A: cambia el rol de G a comprador: sus combinaciones siguen válidas, sin aviso. Lo cambia a planner: el aviso de M1b sale y sus celdas quedan Faltantes.
- [ ] El comprador C1 ve exactamente lo de antes.

## 7. Fuera de alcance

- **Permisos configurables por persona o por pantalla** (tabla de permisos): el rol fija todo.
- **Que el gerente gestione usuarios**, aunque fuera solo compradores: es lo único que Javier excluyó.
- **Que el gerente decida en M14** (dirección), use el motor de IA o los poderes de admin de la mesa: siguen del admin (decisiones 280 y 281). Abrirlos es cambiar el `check` de M14 y las comprobaciones `pf.rol = 'admin'`.
- **Aprobar compras como JPA o SA**: es una designación de 08h, no un permiso del rol.
- **Auditoría de quién cambió el rol de quién**: pendiente desde M0.
- **Varios roles por persona.**

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Alguna pantalla o servicio compara con `"planner"` a mano y deja al gerente sin un botón, o lo trata como comprador | R-8 (prueba estática) y el recorrido de R-3 sobre todas las rutas; QA recorre los paneles con el rol nuevo |
| Un `requirePlanner` protegía algo que en realidad debía ser solo del planner | Javier lo decidió así (275): el gerente escribe todo lo del planner. Si aparece una excepción, se agrega un predicado nuevo, no se toca `requirePlanner` |
| El `DROP CONSTRAINT` se queda esperando confirmación en el MCP | Decisión 278: `apply_migration` en una pasada; si pide confirmar, la da Javier. Las sentencias son atómicas e idempotentes y la poscondición falla en voz alta si algo no quedó |
| El historial de la mesa o del seguimiento queda con `planner` si el código viejo corre con un gerente | Nadie recibe el rol hasta que el código nuevo está publicado (§2.2) |
| Se pierde la regla «siempre un admin activo» | R-4: el gerente no cuenta como admin |
| Ver usuarios expone correos al gerente | Aceptado: es lo que pidió Javier («ver todo»); ya ve nombres y correos de responsables en M1b |

## 9. Orden de construcción por tandas

1. **T1 · `datos`**: `0053` en un solo archivo (los tres `check`, funciones de §2.3, poscondición, registro), humo, validación local en dos pasadas detrás de la `0052`; `database.types.ts`.
2. **T2 · `backend`**: `roles.ts`, `guard.ts` (`requireVerUsuarios`), todo el inventario de §0.1 (A, B y C), actores de la mesa y del seguimiento, responsables (M1b y de viaje), importador de la mesa, usuarios; pruebas R-1 a R-9.
3. **T3 · `frontend`**: `nav.ts`, `/usuarios` en solo lectura y el selector con el rol nuevo, matriz de responsables con gerentes, aperturas en «Mis…», textos.
4. **T4 · `qa` → `seguridad` (sonnet: escalada de privilegios, que el gerente no llegue a `/api/usuarios` en escritura ni a M14) → `pruebas` (haiku)**.
5. **T5 · publicación**: `datos` aplica la `0053` con `apply_migration` en una pasada (Javier confirma si Supabase lo pide); se publica el código; recién entonces se crea el primer gerente. `documentador`: PLAN §3 (fila nueva en Roles), M0 y M1b, DECISIONES (275 a 282), checklist AD. Después, 08h.

## 10. Decisiones (vigentes desde la `0.26.0 · M0 b`; la 275 es de Javier)

- **275 · El gerente de compras ve todo, escribe todo lo que escriben el planner y el comprador, y puede tener GM asignados; lo único que no puede es gestionar usuarios** (Javier, 2026-12-07). En código: `puedeEditarMaestros` lo admite, así que `requirePlanner` lo deja pasar en todas sus rutas, y las reglas del comprador (borrador propio, `restringido`) no se le aplican.
- **276 · Un rol nuevo, `gerente_compras`, en `perfiles.rol`**, con etiqueta «Gerente de compras». *Descartado:* un indicador `es_gerente` sobre el rol planner o comprador (dos campos para un mismo concepto; los guards tendrían que mirar los dos).
- **277 · El gerente ve `/usuarios` en solo lectura** (guard nuevo `requireVerUsuarios` solo para `GET /api/usuarios`). *Por qué:* «ver todo, excepto crear usuarios». *Descartado:* ocultarle la pantalla (no es «ver todo»).
- **278 · Excepción a «migraciones sin `DROP`» (2026-10-05) para ampliar un `check`.** Los tres `check` de rol se amplían con `alter table … drop constraint if exists X, add constraint X check (…)`, una sentencia por tabla, escrita literalmente en el archivo versionado `0053` (nunca en un `execute` dinámico), seguida de una poscondición `do $$` que falla si el constraint no contiene `gerente_compras` o si queda más de un `check` sobre `rol`, y del registro en `migraciones_aplicadas`. Se aplica con `apply_migration` en una sola pasada; si Supabase pide confirmar la operación destructiva, la confirma Javier, sin esquivarla. La excepción vale solo para reemplazar un `check` por otro más amplio con el mismo nombre; todo lo demás sigue sin `DROP`. *Descartado:* partir la migración y que Javier pegue un bloque a mano; columna de rol paralela; registrar `planner` cuando escribe el gerente.
- **279 · El gerente puede ser responsable de GM (M1b) y de viajes, embarques y paquetes (08b)**: en M1b asignable = comprador o gerente (`puedeSerResponsableGm`); en 08b, comprador, admin o gerente (`puedeSerResponsableViaje`, reemplaza `ROLES_RESPONSABLE_ASIGNABLE`). Con combinaciones, sus pantallas abren en «Mis…» como las del comprador. Matiza la respuesta 1 de M1b («los responsables son compradores»).
- **280 · M14: el gerente ve el tablero de dirección y no registra la decisión**; `aprobaciones_direccion.rol` sigue siendo `admin`.
- **281 · Las demás acciones reservadas al admin siguen siendo del admin**: motor de IA, migración del prototipo y catálogo de la mesa, recalcular y sobrescribir en la mesa, limpiar fotos huérfanas, quitar fotos de compras canceladas, designar aprobadores de compras (08h; el gerente ve esa pantalla en solo lectura).
- **282 · Migración `0053` y versión menor siguiente con `· M0 b`** (previsiblemente `0.26.0 · M0 b`), antes que 08h.

## 11. Preguntas que quedaban abiertas

Javier las cerró el 2026-12-07 con el valor por defecto en las cuatro: el gerente ve el tablero de dirección sin decidir, no ve el motor de IA, tiene en la mesa los poderes del planner (no los del admin) y, con GM asignados, sus pantallas abren en «Mis…».

1. **¿El gerente decide en el tablero de dirección (M14)?** *Por defecto: no, solo lo ve; decide el admin.*
2. **¿El gerente ve el motor de IA (configuración, evaluaciones y gasto)?** *Por defecto: no; es una herramienta técnica del admin.*
3. **En la mesa de decisión, ¿el gerente tiene los poderes del admin (recalcular con otros parámetros, sobrescribir cifras fijadas por otro)?** *Por defecto: no, tiene los del planner.*
4. **Si el gerente tiene GM asignados, ¿sus pantallas abren en «Mis…» como las del comprador?** *Por defecto: sí, con «Todas» a un clic.*

## Lo construido (`0.26.0 · M0 b`, 2026-12-07)

| Commit | Tanda | Qué entró |
|---|---|---|
| `7e31fc2` | T1 · `datos` | `0053_rol_gerente_compras.sql` (tres `check` ampliados, cuatro funciones con la misma firma y el cuerpo copiado de su última versión salvo la lista de roles, poscondición y registro), humo `scripts/humo-0053.sql` con 69 comprobaciones y `database.types.ts` revisado (sin cambios de estructura, nota en la cabecera) |
| `46d1015` | T3 · `frontend` | Menú, `/usuarios` en solo lectura y selector de rol, selectores de responsable de GM y de viaje con la etiqueta del gerente, tablero de dirección sin decidir, aperturas en «Mis…» |
| `2a513dd` | T2 · `backend` | `roles.ts` con el cuarto rol y los predicados, guards, inventario de §0.1 (A, B y C) pasado a predicados, actor con el rol real en la mesa y el seguimiento, responsables, usuarios y pruebas R-1 a R-9 |
| `9b8008e` | textos | Ayudas e importador de agrupadores: «compradores, gerentes de compras y administradores activos» |
| `916566e` | seguridad | `GET /api/usuarios` con columnas explícitas y mensaje propio de `requireVerUsuarios` |
| `ec3f2f6` | QA | Comentarios de responsables al día |

La migración se aplicó en Vector2 el 2026-12-07, antes de publicar el código. QA: apto. Seguridad: 0 bloqueantes, 0 importantes y 3 menores; dos se corrigieron en `916566e` y el tercero se documenta abajo. Pruebas: 9 758 en verde y 2 omitidas, con los archivos nuevos `tests/auth.roles.gerente.test.ts`, `tests/auth.roles.estatico.test.ts` (R-8), `tests/api.guards.gerente.test.ts`, `tests/api.gerente.actor.test.ts`, `tests/gerente.pantallas.estatico.test.ts`, `tests/gerente.pantallas.render.test.ts` y la integración `tests/integracion/gerente-compras.int.test.ts`.

### Cambios respecto a la especificación

- **Etiqueta del gerente en la matriz de responsables: «NOMBRE · gerente de compras»**, no «NOMBRE · gerente» como decía §4.4. Sale de `ETIQUETA_ROL` en minúsculas (`etiquetaAsignableGm` en `maestros/responsables/vista-asignables.ts`), la misma fuente que el selector de viajes («(gerente de compras)»), para no tener dos nombres del mismo rol.
- **`requirePlanner` devuelve el rol estrechado a `RolPlanificacion`** (`Exclude<Rol, "comprador">`, nuevo en `roles.ts`) y `requireAdmin` a `"admin"`; `Contexto` y `Resultado` del guard pasan a ser genéricos. La ficha solo pedía ampliar el predicado; así el actor de la mesa y del seguimiento toma el rol real del guard sin conversiones, y TypeScript impide que un comprador llegue ahí.
- **Predicado adicional `puedeGestionarUsuarios`** (solo admin) y constante `ROLES_EDITAN_MAESTROS` (para el `.in("rol", …)` de `leerPerfilesAsignables`). La página `/usuarios` pasa `soloLectura = !puedeGestionarUsuarios(rol)`.
- **Textos de responsables.** Además de «ya no puede tener GM» (celda, resumen, motivo) y «Responsable sin rol asignable» (CSV), que ya pedía §4.4, la asignación en bloque cambió «Elige un comprador…» por **«Elige un responsable…»**, y su validación dice «Elige un responsable o “Quitar responsable”.». El aviso de `/usuarios` al cambiar el rol de alguien con GM dice que solo compradores y gerentes de compras pueden serlo.
- **`GET /api/usuarios` lista columnas explícitas** (`id, email, nombre, rol, activo, created_at, updated_at`) en lugar de `*`, y `requireVerUsuarios` rechaza con «Tu rol no puede ver usuarios.» en vez de reutilizar el mensaje de administrador (hallazgos menores de seguridad).

### Límite conocido: `importar_mesa_prototipo`

La función SQL `importar_mesa_prototipo` (0044) no se tocó, como decía §2.3, porque está sin uso desde la decisión 219. Sigue admitiendo solo admin y planner como autores de las decisiones que importa. En TS, `leerPerfilesAsignables` ya incluye a los gerentes y `servicio-importar.ts` conserva el rol real, así que un archivo del prototipo cuyo autor sea un gerente llega a la función y esta lo rechaza con `usuarios_sin_perfil`. Falla cerrado (no importa nada a medias) y la ruta es solo del admin. Si algún día hiciera falta, basta un `create or replace` que sume `gerente_compras` a la lista.

### Hito

Sección **AD** de `docs/pruebas/cowork-checklist.md`, pendiente de Javier.
