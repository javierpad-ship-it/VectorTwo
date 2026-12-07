# 00b · Rol «Gerente de compras»

> **Estado: especificación del `arquitecto` (opus), 2026-12-07. Sin revisión independiente.** La pregunta central (qué escribe) **ya la respondió Javier** el mismo día; queda como decisión (291), no como pregunta.
>
> - Amplía [M0 · Cimientos](00-cimientos.md) (`perfiles.rol`, guards, `/usuarios`, menú) y [M1b · Responsables género-mundo](01b-responsables.md) (quién puede tener GM asignados). Toca las rutas de todos los módulos solo a través de los guards.
> - **Migración:** marcador `0M0B_rol_gerente_compras` (la siguiente libre al construir; previsiblemente la `0053`). Tres `check` de rol que ampliar (§2.2, lleva `DROP CONSTRAINT`: decisión 294) y `create or replace` de las funciones que comparan roles.
> - **Versión propuesta:** la siguiente menor libre al cerrar con la letra de la ficha, previsiblemente **`0.26.0 · M0 b`**. Se construye **antes** que [08h · Etapas de compra](08h-etapas-de-compra.md). Hito: sección **AD** de `docs/pruebas/cowork-checklist.md`.
> - Commits `M0:` (es la ficha de usuarios y roles). Sin datos reales: gerente G, comprador C1, planner P, admin A.
> - Decisiones propuestas: **291 a 298, provisionales** (§10); la 291 es de Javier.

## 0. Punto de partida (verificado el 2026-12-07, HEAD `8975def`)

**Pedido de Javier (textual).** «Hagamos un tipo de usuario gerente de compras que tenga acceso a ver todo, excepto crear usuarios, pero igual pueda tener GM asignados.»

**Respuesta de Javier a la pregunta de alcance (2026-12-07):** el gerente de compras **también escribe todo lo que escriben el planner y el comprador**; además **ve todo** y **puede tener GM asignados**; **lo único que no puede es gestionar usuarios**.

| Pieza | Estado real |
|---|---|
| `perfiles.rol` | `check (rol in ('admin', 'planner', 'comprador'))` (`0000`, constraint `perfiles_rol_check`); `default 'comprador'` desde `0013` |
| TS | `src/lib/auth/roles.ts`: `ROLES`, `ETIQUETA_ROL`, `DESCRIPCION_ROL`, `normalizarRol` (desconocido → `comprador`), `esAdmin`, `puedeEditarMaestros` (admin o planner). `src/lib/auth/guard.ts`: `requireUser`, `requirePlanner` (= `puedeEditarMaestros`), `requireAdmin` |
| Uso de los guards | 57 rutas con `requireUser`, **142 con `requirePlanner`** (lecturas y escrituras de Planificación, maestros, M14, M15, compras de planner…), 17 con `requireAdmin` (usuarios, motor de IA, decisión de dirección de M14, migración del prototipo de la mesa, limpiar fotos huérfanas) |
| Comparaciones de rol sueltas en TS | 20 con el literal `"planner"` fuera de `roles.ts`, entre ellas: `esPlanner` (`compras/permisos.ts`), `esPlannerOAdmin` (`compras/agrupadores/permisos.ts`), `puedeCerrarOCancelar` (`vista-agrupadores.ts`), `puedeCambiarIntercompany` y `puedeDesactivarProveedor` (`proveedores/reglas.ts`), `puedeEscribir` en `registro-panel.tsx` y `flujo-panel.tsx`, `TODOS` y `PLANIFICACION` en `nav.ts`. Y varias con `"comprador"` (abrir en «Mis combinaciones» o «Mis embarques», el actor `restringido` de compras) |
| **Rol que se registra «como planner»** | `src/app/api/seguimiento/revisiones/route.ts` y `src/lib/mesa/rutas.ts` arman el actor con `rol === "admin" ? "admin" : "planner"`: un rol nuevo quedaría escrito como planner en el historial. Los tipos `ActorMesa`, `RolDecision`, `ActorRevision` admiten solo `admin` y `planner` |
| `check` de rol en tablas de historial | `revisiones_seguimiento.rol in ('admin','planner')` (0043), `decisiones_lamina.rol in ('admin','planner')` (0044), `aprobaciones_direccion.rol = 'admin'` (0041, solo el admin decide, D7 de M14) |
| Funciones SQL que comparan roles | `agrupador_responsable_asignable` (0032: comprador o admin pueden ser responsables de un viaje); funciones de la mesa (0044 y 0046) que exigen `pf.rol in ('admin','planner')` y `pf.rol = 'admin'` para los poderes del admin; el actor `restringido` de compras (`pf.rol = 'comprador'`, en 0034, 0049 y 0050); `quitar_foto_linea` (foto de compra cancelada solo admin, 0039) |
| GM asignados | `responsables_genero_mundo` (M1b): **solo un comprador** puede ser responsable (`ROL_RESPONSABLE = "comprador"` en `src/lib/responsables/tipos.ts`, `motivoRechazoPerfil`, `motivoFaltante → responsable_no_comprador`). «Mis líneas» del flujo y de compras filtra por `perfil_id`, sin mirar el rol |
| Pruebas de guardas | `tests/api.guards.roles.test.ts` (guards reales, comprador → 403 en escrituras), `tests/api.guards.estatico.test.ts`, `tests/nav.test.ts`, `tests/auth.roles.test.ts`, `tests/usuarios.reglas.test.ts` |

## 1. Objetivo

Dar de alta un cuarto rol, **`gerente_compras`** («Gerente de compras»), para quien dirige a los compradores: **ve todo lo que ve el admin, escribe todo lo que escriben el planner y el comprador, y puede ser responsable de combinaciones género × mundo como un comprador**. Lo único que no hace es **gestionar usuarios** (crear, cambiar rol, activar, desactivar, resetear clave, eliminar), que sigue siendo solo del admin, igual que las demás acciones reservadas al admin.

## 2. Modelo de datos (`0M0B_rol_gerente_compras`)

### 2.1 Sin tablas nuevas

El rol es un valor más de `perfiles.rol`. No hay tabla de permisos: Vector2 resuelve permisos en los guards y en funciones puras de TS (PLAN §3), y un cuarto valor no justifica cambiar eso.

### 2.2 `check` que se amplían (tres) y el que no

| Tabla · constraint | Hoy | Queda | Por qué |
|---|---|---|---|
| `perfiles` · `perfiles_rol_check` | `admin, planner, comprador` | `admin, planner, comprador, gerente_compras` | el rol nuevo |
| `revisiones_seguimiento` · `revisiones_seguimiento_rol_check` (07i) | `admin, planner` | `admin, planner, gerente_compras` | el gerente revisa desvíos como el planner (decisión 291) y el historial debe decir su rol real |
| `decisiones_lamina` · `decisiones_lamina_rol_check` (07j) | `admin, planner` | `admin, planner, gerente_compras` | ídem para las decisiones de la mesa |
| `aprobaciones_direccion` · `aprobaciones_direccion_rol_check` (M14) | `admin` | **sin cambios** | la decisión de dirección es del admin (decisión 296) |

Cada uno se reemplaza con **una sola sentencia** `alter table … drop constraint if exists X, add constraint X check (…)`, que es atómica (no hay un instante sin restricción) e idempotente. Va contra la regla del 2026-10-05 («migraciones sin `DROP`») por una razón de herramienta: `execute_sql` del MCP se queda esperando una confirmación ante un `DROP`. **Decisión 294:** esas tres sentencias van en un bloque aparte de la migración, marcado, que **Javier pega en el editor SQL de Supabase** (como se hizo con partes de la `0039`), o que se aplica con `apply_migration` si el MCP pide confirmación y alguien la da en la sesión; el resto de la migración va con `execute_sql`. *Descartado:* columnas nuevas de rol (`rol_v2`) para esquivar el `DROP` (dos verdades sobre el rol de una persona); guardar `planner` en el historial cuando escribe el gerente (es lo que pasaría hoy, y falsea quién decidió).

Orden: primero el bloque de los `check` (inocuo para el código vigente: amplía lo permitido), después las funciones (§2.3), después el código. Nadie puede recibir el rol hasta que el código nuevo esté publicado (la pantalla de `/usuarios` vieja no lo ofrece).

### 2.3 Funciones SQL que se reemplazan (misma firma, `create or replace`)

| Función (última versión) | Cambio |
|---|---|
| `agrupador_responsable_asignable` (0032) | `rol in ('comprador', 'admin', 'gerente_compras')`: el gerente puede ser responsable de un viaje |
| Funciones de la mesa que exigen autor `admin` o `planner` (`registrar_decision_lamina` y las que la `0044` y la `0046` validan con `pf.rol in ('admin','planner')`; `datos` toma la última versión de cada una) | admiten `gerente_compras`; las comprobaciones `pf.rol = 'admin'` (recalcular con otros parámetros, sobrescribir cifras fijadas por otro) **no cambian** |
| Funciones con actor `restringido` (`importar_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`, `cerrar_llegadas`…) | **ninguna**: comparan con `'comprador'`, y el gerente no es restringido, como el planner |
| `quitar_foto_linea` (0039) | **ninguna**: quitar una foto de una compra cancelada sigue siendo solo del admin (`p_actor.rol = 'admin'`) |

La migración termina con su fila en `public.migraciones_aplicadas`. Humo `scripts/humo-0M0B.sql`: insertar y leer un perfil de prueba con el rol nuevo dentro de una transacción que se revierte; `agrupador_responsable_asignable` verdadero para un gerente activo; las tres tablas aceptan `gerente_compras` y `aprobaciones_direccion` lo rechaza.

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
esRestringidoEnCompras(rol)     // nuevo: rol === "comprador" (el actor `restringido` de 08g y 0034)
```

`normalizarRol` sigue mandando un valor desconocido a `comprador` (el más restringido). **Regla de código:** ninguna comparación con el literal `"planner"` o `"admin"` fuera de `roles.ts` y `nav.ts`; las 20 de §0 pasan a usar estos predicados (`esPlanner`, `esPlannerOAdmin`, `puedeCerrarOCancelar`, `puedeCambiarIntercompany`, `puedeDesactivarProveedor` y los `puedeEscribir` de los paneles delegan en `puedeEditarMaestros`). Una prueba estática lo vigila (§5, R-8).

### 3.2 Guards (`src/lib/auth/guard.ts`)

| Guard | Admite | Cambio |
|---|---|---|
| `requireUser` | sesión y perfil activo | sin cambios |
| `requirePlanner` | `puedeEditarMaestros`: admin, planner, **gerente_compras** | solo por el predicado. Así las 142 rutas que hoy usa el planner (lectura y escritura de Planificación, maestros, M14 en lectura, M15, compras de planner) quedan abiertas al gerente sin tocar cada ruta |
| `requireAdmin` | admin | sin cambios |
| `requireVerUsuarios` (nuevo) | `puedeVerUsuarios`: admin, gerente_compras | lo usa solo `GET /api/usuarios` |

Las rutas que hoy abren con `requireUser` y deciden el rol en el servicio (las escrituras abiertas al comprador: importar, OC, captura y edición de sus borradores, agrupadores, proveedores, fotos) pasan el rol a funciones puras que, con §3.1, tratan al gerente como al planner (no restringido).

### 3.3 Matriz de permisos por área

«Escribe» = lo mismo que el planner y el comprador juntos (decisión 291). «Solo admin» = sigue siendo del admin.

| Área · ruta | Lee | Escribe | Solo admin (el gerente no) |
|---|---|---|---|
| Inicio `/` | sí, con los avisos de admin y planner (llegadas vencidas de 08e, seguimiento de 07i, mesa) | — | — |
| Compras: Huecos, Flujo (`/api/flujo/*`) | sí | parámetros del flujo y conciliación como el planner | — |
| Compras: registro (`/api/compras/*`) | sí | todo lo del planner: confirmar (emitir OC en 08h), editar cualquier compra con motivo, cancelar, carga inicial, aplicar reparto; y lo del comprador | — |
| Viajes y embarques (`/api/compras/agrupadores`, `viajes`, `embarques`, `paquetes`, `llegadas`) | sí | todo, incluidos cerrar, reabrir y cancelar agrupadores, validar embarques (08f) y cerrar o deshacer llegadas (08e) | — |
| Proveedores, Fotos | sí | todo, incluidos desactivar, eliminar y marcar intercompany | limpiar fotos huérfanas (`requireAdmin`); quitar una foto de una compra cancelada |
| Planificación: mesa, seguimiento, proyección, crecimientos, marcas al barrer, venta y stock, curvas (`/api/mesa`, `seguimiento`, `proyeccion`, `curvas`, `ventas`, `marcas-barrer`…) | sí, incluida la venta (la decisión 113 limita al comprador, no al gerente) | todo lo del planner (cargar venta y stock, aprobar y cerrar proyecciones, revisar desvíos, decidir en la mesa) | en la mesa: recalcular con otros parámetros y sobrescribir cifras fijadas a mano por otra persona; importar el catálogo y la migración del prototipo |
| Aprobación de dirección (M14, `/api/direccion/*`) | sí (las lecturas son `requirePlanner`) | — | **registrar la decisión de dirección** (`POST /api/direccion/aprobaciones`, decisión 296) |
| Maestros (árbol, responsables, marcas, precios objetivo, estacionalidad, tiendas, intercompany, reporte GMLE) | sí | todo lo del planner, incluido asignar responsables de GM | — |
| Administración → Usuarios (`/api/usuarios`) | **sí, en solo lectura** (`GET` con `requireVerUsuarios`, decisión 293) | **no**: crear, cambiar rol, activar o desactivar, resetear clave y eliminar siguen con `requireAdmin` | todo lo que escribe |
| Administración → Motor de IA, Migración del prototipo | no | no | todo |
| Administración → Aprobadores de compras (08h) | sí, como todos los roles | no | designar |

### 3.4 Cambios en rutas concretas

| Ruta | Cambio |
|---|---|
| `GET /api/usuarios` | `requireAdmin` → `requireVerUsuarios`. Misma respuesta (incluye `responsabilidades`) |
| `POST /api/usuarios`, `PATCH`/`DELETE /api/usuarios/[id]` | sin cambios (`requireAdmin`). Con el gerente: `403` «Requiere permisos de administrador.» |
| `GET /api/responsables` | `compradores` pasa a llamarse en el tipo `asignables` (se conserva `compradores` como alias un tiempo) y trae compradores **y gerentes** activos, con su rol; sigue vacío para el comprador |
| `PUT /api/responsables`, `POST /api/responsables/asignar` | `motivoRechazoPerfil` acepta `comprador` y `gerente_compras`; el `409` dice «… no es comprador ni gerente de compras: no puede tener GM asignados.» |
| `POST /api/seguimiento/revisiones`, rutas de escritura de la mesa | el actor lleva el rol real (`admin`, `planner` o `gerente_compras`); `ActorMesa`, `RolDecision` y `ActorRevision` admiten `gerente_compras`; `src/lib/mesa/consultas.ts` (perfiles asignables de la mesa) suma el rol |
| `GET/POST` de viajes (responsable) | el selector de responsable de un viaje lista también gerentes (`agrupador_responsable_asignable`) |
| `POST /api/usuarios` (zod) | `z.enum(ROLES)` ya toma el rol nuevo; solo el admin lo asigna |

Errores: los de siempre (`401` sin sesión · `403` sin perfil, inactivo o rol insuficiente · `400` zod · `404` · `409` regla). Respuestas `{ data }` con `ok()`.

## 4. Pantallas

### 4.1 Menú (`src/lib/nav.ts`)

`TODOS` = los cuatro roles; `PLANIFICACION` = admin, planner y gerente de compras (las tres secciones de Planificación y los maestros restringidos); **Administración** pasa a `roles: ["admin", "gerente_compras"]` con `Usuarios` visible para ambos y `Motor de IA` y `Migración del prototipo` con `roles: ["admin"]`. `puedeVerRuta` sale de esa lista, así que `/usuarios` deja entrar al gerente y `/administracion/ia` lo devuelve a Inicio.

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
- Si el gerente tiene combinaciones, la matriz abre en «Mis combinaciones», como para el comprador (decisión 295).

### 4.5 «Mis…» en el resto de las pantallas

Huecos («Mis líneas»), Viajes y embarques («Mis embarques»), Flujo y Compras usan las combinaciones de `responsables_genero_mundo` por `perfil_id`, así que el gerente con GM asignados las tiene sin cambios de datos. Donde hoy la pantalla abre filtrada solo si `rol === "comprador"` (`vista-huecos.ts`, `vista-agrupadores.ts`, `responsables-panel.tsx`), pasa a `puedeSerResponsableGm(rol)`. Precios objetivo (`vista.ts` de M15) sigue abriendo en «Definidas» solo para el comprador: el gerente define precios, como el planner.

### 4.6 Botones y avisos por rol

Toda pantalla que hoy oculta un botón con «admin o planner» lo muestra al gerente (vía `puedeEditarMaestros`). Lo que se oculta con «solo admin» sigue oculto: decisión de dirección en M14, recalcular y sobrescribir en la mesa, limpiar fotos huérfanas, motor de IA, gestión de usuarios. El pie del menú muestra «Entraste como Gerente de compras».

## 5. Reglas de negocio (vitest)

1. **R-1 Catálogo.** `ROLES` tiene cuatro valores; `esRol("gerente_compras")` es verdadero; `normalizarRol` de un valor desconocido sigue dando `comprador`; `ETIQUETA_ROL` y `DESCRIPCION_ROL` cubren los cuatro.
2. **R-2 Predicados.** Tabla de verdad de `esAdmin`, `puedeEditarMaestros`, `veTodo`, `puedeVerUsuarios`, `puedeSerResponsableGm` y `esRestringidoEnCompras` para los cuatro roles (16 + 8 casos).
3. **R-3 Guardas reales** (`tests/api.guards.roles.test.ts`, sin mockear `guard.ts`): con el gerente, **toda** ruta con `requirePlanner` pasa el guard; toda ruta con `requireAdmin` responde `403` sin tocar tablas, **salvo** `GET /api/usuarios` (pasa); las escrituras abiertas al comprador pasan y el servicio **no** aplica la regla del borrador propio al gerente.
4. **R-4 Usuarios.** Con el gerente: `GET /api/usuarios` 200; `POST`, `PATCH`, `DELETE` 403. Las reglas de M0 no cambian: siempre queda al menos un admin activo; un gerente nunca cuenta como admin para esa regla; nadie se desactiva ni se elimina a sí mismo.
5. **R-5 Responsables.** `motivoRechazoPerfil` acepta comprador y gerente activos y rechaza planner y admin; `motivoFaltante` da `responsable_no_comprador` para planner o admin y `null` para un gerente activo; cambiar el rol de comprador a gerente no vuelve faltante ninguna celda; `avisoResponsabilidades("cambiar_rol", …)` solo se emite si el rol nuevo no es asignable.
6. **R-6 Historial con el rol real.** Una revisión de seguimiento y una decisión de la mesa escritas por el gerente guardan `rol = 'gerente_compras'` (nunca `planner`); la decisión de dirección rechaza al gerente en la API (`403`) y en la base (`check`).
7. **R-7 Menú.** `seccionesVisibles("gerente_compras")` = General, Compras, las tres de Planificación, Maestros completos y Administración solo con Usuarios; `puedeVerRuta("gerente_compras", "/administracion/ia")` es falso y `"/usuarios"` verdadero; los demás roles ven exactamente lo de hoy (las pruebas de `nav.test.ts` existentes no cambian para admin, planner y comprador).
8. **R-8 Sin roles a mano.** Prueba estática: fuera de `src/lib/auth/roles.ts` y `src/lib/nav.ts`, ningún archivo de `src/` compara un rol con el literal `"planner"` ni arma una lista de roles a mano; los tipos de actor de la mesa y del seguimiento se derivan de `Rol`.
9. **R-9 Comprador intacto.** Todas las pruebas de permisos del comprador siguen pasando sin cambios (no se abre nada nuevo al comprador).

## 6. Criterios de aceptación / hito de prueba (sección AD del checklist)

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`; humo `scripts/humo-0M0B.sql` en dos pasadas.

Con Javier:

- [ ] Javier (admin) aplica el bloque de los tres `check` en el editor SQL y el resto de la migración queda aplicado; `migraciones_aplicadas` la lista.
- [ ] En `/usuarios`, crea un usuario de prueba con rol «Gerente de compras».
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
- **Que el gerente decida en M14** (dirección), use el motor de IA o los poderes de admin de la mesa: siguen del admin (decisiones 296 y 297). Abrirlos es cambiar el `check` de M14 y las comprobaciones `pf.rol = 'admin'`.
- **Aprobar compras como JPA o SA**: es una designación de 08h, no un permiso del rol.
- **Auditoría de quién cambió el rol de quién**: pendiente desde M0.
- **Varios roles por persona.**

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Alguna pantalla o servicio compara con `"planner"` a mano y deja al gerente sin un botón, o lo trata como comprador | R-8 (prueba estática) y el recorrido de R-3 sobre todas las rutas; QA recorre los paneles con el rol nuevo |
| Un `requirePlanner` protegía algo que en realidad debía ser solo del planner | Javier lo decidió así (291): el gerente escribe todo lo del planner. Si aparece una excepción, se agrega un predicado nuevo, no se toca `requirePlanner` |
| El `DROP CONSTRAINT` se queda colgado en el MCP | Decisión 294: ese bloque lo pega Javier en el editor SQL; es atómico e idempotente |
| El historial de la mesa o del seguimiento queda con `planner` si el código viejo corre con un gerente | Nadie recibe el rol hasta que el código nuevo está publicado (§2.2) |
| Se pierde la regla «siempre un admin activo» | R-4: el gerente no cuenta como admin |
| Ver usuarios expone correos al gerente | Aceptado: es lo que pidió Javier («ver todo»); ya ve nombres y correos de responsables en M1b |

## 9. Orden de construcción por tandas

1. **T1 · `datos`**: `0M0B` (bloque de `check` marcado para el editor SQL; funciones de §2.3; registro), humo, validación local en dos pasadas detrás de la `0052`; `database.types.ts`.
2. **T2 · `backend`**: `roles.ts`, `guard.ts` (`requireVerUsuarios`), los 20 literales de §0 y las comparaciones con `"comprador"`, actores de la mesa y del seguimiento, responsables (M1b), usuarios; pruebas R-1 a R-9.
3. **T3 · `frontend`**: `nav.ts`, `/usuarios` en solo lectura y el selector con el rol nuevo, matriz de responsables con gerentes, aperturas en «Mis…», textos.
4. **T4 · `qa` → `seguridad` (sonnet: escalada de privilegios, que el gerente no llegue a `/api/usuarios` en escritura ni a M14) → `pruebas` (haiku)**.
5. **T5 · publicación**: Javier aplica el bloque de los `check`; `datos` aplica el resto; se publica el código; recién entonces se crea el primer gerente. `documentador`: PLAN §3 (fila nueva en Roles), M0 y M1b, DECISIONES (291 a 298), checklist AD. Después, 08h.

## 10. Decisiones propuestas (provisionales; la 291 es de Javier)

- **291 · El gerente de compras ve todo, escribe todo lo que escriben el planner y el comprador, y puede tener GM asignados; lo único que no puede es gestionar usuarios** (Javier, 2026-12-07). En código: `puedeEditarMaestros` lo admite, así que `requirePlanner` lo deja pasar en todas sus rutas, y las reglas del comprador (borrador propio, `restringido`) no se le aplican.
- **292 · Un rol nuevo, `gerente_compras`, en `perfiles.rol`**, con etiqueta «Gerente de compras». *Descartado:* un indicador `es_gerente` sobre el rol planner o comprador (dos campos para un mismo concepto; los guards tendrían que mirar los dos).
- **293 · El gerente ve `/usuarios` en solo lectura** (guard nuevo `requireVerUsuarios` solo para `GET /api/usuarios`). *Por qué:* «ver todo, excepto crear usuarios». *Descartado:* ocultarle la pantalla (no es «ver todo»).
- **294 · Los tres `check` de rol se amplían con `drop constraint if exists … , add constraint …` en una sola sentencia cada uno, en un bloque que Javier aplica en el editor SQL.** Excepción acotada a la regla «migraciones sin `DROP`» del 2026-10-05, que existe por la confirmación que pide el MCP, no por el `DROP` en sí. *Descartado:* columna de rol paralela; registrar `planner` cuando escribe el gerente.
- **295 · El gerente puede ser responsable de GM (M1b) y de viajes (08b)**: asignable = comprador o gerente; con combinaciones, sus pantallas abren en «Mis…» como las del comprador. Matiza la respuesta 1 de M1b («los responsables son compradores»).
- **296 · M14: el gerente ve el tablero de dirección y no registra la decisión**; `aprobaciones_direccion.rol` sigue siendo `admin`.
- **297 · Las demás acciones reservadas al admin siguen siendo del admin**: motor de IA, migración del prototipo y catálogo de la mesa, recalcular y sobrescribir en la mesa, limpiar fotos huérfanas, quitar fotos de compras canceladas, designar aprobadores de compras (08h).
- **298 · Migración `0M0B` y versión menor siguiente con `· M0 b`**, antes que 08h.

## 11. Preguntas abiertas para Javier (no bloquean: se construye con el valor por defecto)

1. **¿El gerente decide en el tablero de dirección (M14)?** *Por defecto: no, solo lo ve; decide el admin.*
2. **¿El gerente ve el motor de IA (configuración, evaluaciones y gasto)?** *Por defecto: no; es una herramienta técnica del admin.*
3. **En la mesa de decisión, ¿el gerente tiene los poderes del admin (recalcular con otros parámetros, sobrescribir cifras fijadas por otro)?** *Por defecto: no, tiene los del planner.*
4. **Si el gerente tiene GM asignados, ¿sus pantallas abren en «Mis…» como las del comprador?** *Por defecto: sí, con «Todas» a un clic.*
