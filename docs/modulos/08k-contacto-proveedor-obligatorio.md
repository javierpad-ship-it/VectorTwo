# 08k · Contacto del proveedor obligatorio para cargar compras

> **Estado: construida, publicada en `0.35.7 · Contactos` (2026-12-16). Decisión 511. Falta el hito BE con Javier.** Especificación del `arquitecto` (opus) del 2026-12-16, ajustada el mismo día con las respuestas de Javier y cerrada con la revisión independiente del `arquitecto-revisor` (opus), que dio «construible con ajustes, sin bloqueantes» (trazabilidad en «Revisión independiente (2026-12-16)»). Las preguntas de §9 se construyeron con su propuesta. Lo que la construcción cambió respecto de esta especificación está en §11, y lo que hay que avisar al equipo, en §12.
>
> - **Pedido de Javier (2026-12-16):** «Quiero que le pongas una regla, para que no se pueda cargar una compra si es que los datos de contacto de ese proveedor no están creados.»
> - **Sus respuestas del mismo día:**
>   - **Cuándo bloquea:** (a) al confirmar un borrador, que desde 08h es «Emitir OC»; (b) al importar compras desde Excel; (c) al editar compras ya confirmadas.
>   - **Qué no bloquea:** crear una compra nueva como borrador. Javier no lo marcó.
>   - **Qué cuenta como contacto creado:** un contacto del proveedor con teléfono y correo.
> - **Numeración fija (dada por el coordinador):** ficha `08k`, **decisión 511**, **hito BE** del checklist. No son de esta ficha: la 510 y la BD (UX 12, `0.35.6`), la 509 y la BC (SEG 1, `0.36.0`), ni la 512 en adelante, la BF y la ficha `08l` (Necesidades de compra por IMI).
> - **Sin migración y sin rutas nuevas.** Solo servicio, contratos aditivos (un campo opcional en el alta rápida de proveedores y otro en el cuerpo del importador) y pantallas (§2 y §3). La excepción de las compras ya creadas es una fecha de corte en el código, no una columna (§2.4).
> - **Versión: `0.35.7 · Contactos`**, publicada después de la `0.35.6 · UX 12` y antes de SEG 1, que conserva la `0.36.0`. La especificación proponía una menor (`0.36.0` o `0.37.0`, por la regla de la 491); al cerrar se publicó como parche para no renumerar SEG 1, cuyas migraciones `0059` y `0060` ya estaban aplicadas con su versión anotada (§11). Commits `M8:`.
> - **Producción a la fecha** (lectura de solo lectura del 2026-12-16; cifras aproximadas, sin nombres):
>   - unos 54 proveedores activos: unos 21 tienen un contacto que sirve para compras y unos 33 no;
>   - 3 proveedores tienen contactos incompletos y **hoy figuran como «completos»**; con esta entrega pasan a «Ficha incompleta» (§2.1);
>   - completar el contacto de unos 24 proveedores bastaría para que ninguna compra viva quede con proveedor sin contacto;
>   - 9 borradores (4 en Aprobación JPA, 5 en Negociación, ninguno en Aprobación SA) y 66 compras confirmadas, unas 34 de ellas de proveedores sin contacto;
>   - ninguno de los proveedores afectados es intercompany ni está inactivo;
>   - los teléfonos cargados hoy (23) tienen todos al menos 6 dígitos.
>
>   **Por decisión de Javier, todas las compras que existan al publicar quedan exentas** (§2.4): el día de la publicación no se bloquea ninguna compra existente. La regla muerde desde la primera compra creada después. Por eso la ficha pone tanto peso en que el bloqueo **se resuelva sin salir de donde se está** (§4).
> - **Sin datos reales en el repo.** Datos de prueba en §5.0: «Proveedor Norte», «Feria Sur», «Taller Lima Centro» y «CD Intercompany JH» de los fixtures que ya existen, más «Hilados Sin Contacto» y «Confecciones Solo Teléfono», nuevos. Usuarios: admin A, planner P, comprador C1 y gerente de compras G.

## Respuestas de Javier (2026-12-16)

Javier respondió cuatro preguntas de la primera versión el mismo día. Lo que dijo y cómo cambia el diseño:

| # | Pregunta | Respuesta de Javier | Cómo queda el diseño |
|---|---|---|---|
| 1 | El primer día quedarían 34 compras confirmadas sin poder editarse y 9 borradores sin poder emitir la OC. ¿Cuándo publicar? | «Para las compras ya creadas sería una excepción.» | **Las compras que existen al publicar quedan exentas**: se editan y emiten su OC como hoy. La regla aplica a toda compra creada después (borrador nuevo que luego emite OC, confirmadas nuevas, importaciones nuevas). Se marca con una **fecha de corte** sobre `compras.created_at`, fija en el código, sin migración ni tocar las compras (§2.4, R19) |
| 2 | Un nombre de proveedor que no existe en el Excel hoy se crea solo, sin contacto. ¿Qué hacemos? | «Primero validar que no sea un error de tipeo, que dé la capacidad de elegir un proveedor de los ya creados o que en ese mismo momento se pueda crear al proveedor y registrar datos de contacto.» | La vista previa trae, por cada nombre que no existe, **los proveedores parecidos** (`buscarParecidos` de `src/lib/proveedores/parecidos.ts`) para elegir uno, o **crear ahí mismo** el proveedor con su contacto (nombre, teléfono y correo). Lo mismo para un proveedor que existe sin contacto: **completar su contacto ahí mismo** o elegir otro. Con eso la fila entra. **El importador ya no crea proveedores en silencio** (§3.4, §4.6, R8, R20 a R22) |
| 3 | ¿Los proveedores intercompany también necesitan contacto? | «Sí, también.» | Sin excepción para intercompany (R14) |
| 4 | Sobre una compra con OC, ¿cambiar la OC, la descripción, el modelo o las fotos cuenta como «editar»? | «No, solo cabecera y líneas.» | Como estaba: la OC, la descripción, el modelo y las fotos quedan libres (§3.2) |
| 5 | Lo demás (transmitido por el coordinador) | Sin cambios respecto de las propuestas | Crear borradores a mano no se bloquea; «Proponer» y las aprobaciones solo avisan; la carga inicial también se bloquea (salvo la excepción del punto 1, que no le aplica porque crea compras nuevas); las recibidas entran en «editar compras con OC». Sobre el formato: el correo ya lo valida la base, y del teléfono se pide un mínimo de dígitos (§9, propuesta c) |

## Revisión independiente (2026-12-16)

El `arquitecto-revisor` (opus) revisó la ficha ya ajustada con las respuestas. Veredicto: construible con ajustes, sin bloqueantes. Cómo quedó cada punto:

| Punto | Qué señaló | Dónde quedó |
|---|---|---|
| I1 · Fixtures | Los nombres de prueba chocaban con fixtures existentes: «Feria Sur» tiene compras confirmadas, «Taller Lima Centro» se importa en pruebas que ya pasan, el caso 13 trata a «Feria Sur» como proveedor nuevo y el intercompany sintético es «CD Intercompany JH» | §5.0: todos los proveedores sembrados ganan un contacto válido; los negativos son dos proveedores nuevos; R14 usa «CD Intercompany JH»; el caso 13 pasa a `proveedor_no_registrado` |
| I2 · El dato no llegaba al importador | `estadoImportacion` reescribe los proveedores con los de `leerDatosCompras` (`select *`, sin contactos) | §2.3: un solo ayudante para los dos mapeos y el campo obligatorio en el tipo; R7, R9 y R23 de punta a punta por la ruta |
| I3 · Frontera exhaustiva | Faltaban rutas de escritura en la lista «fuera» | §3.2: tabla `FRONTERA_CONTACTO` con todas las rutas de escritura de `src/app/api/compras/**` y prueba que recorre el árbol (R11); `proveedor_contactos` entra en la prueba de tablas sin escritura directa |
| I4 · Logística que cambia meses | Reprogramar, cambiar fechas, mover a paquete, pasar pendientes y cerrar llegadas cambian el mes de lo que llega | Quedan **fuera**, dicho en §3.2, en §9 (propuesta a) y en la decisión 511 |
| I5 · iPhone en modo app | Un enlace a otra pestaña saca de la app instalada, y `?proveedor=<id>` abre el detalle, no el formulario | §4.1: «Completar contacto» abre el formulario completo del proveedor en un diálogo, como único camino, en todos los anchos; sin enlace a otra pestaña. Paso 13 del hito |
| I6 · El hito escribía en producción | Importar y emitir dejaban compras de prueba vivas | §6.2: datos de prueba marcados, limpieza al final, la carga inicial solo se previsualiza y el prerrequisito de Aprobación SA |
| I7 · C2 de COTV pasa por el importador | La ficha decía que C2 era una carga por función | §0, §2.2 y §7 corregidos: C2 queda bajo la regla; §9, propuesta b |
| M1 a M10 | Formato del correo ya validado en la base; contactos inactivos; `contacto_compras` siempre en la lista; descriptor puro; sin modo especial de cabecera; lectura liviana al volver; aplicar puede importar más; pruebas R7, R8, R10 y R11; cifras; tono del aviso para el comprador | §2.1, §2.3, §3.2, §4.1, §4.3, §4.5, §4.6, §5 y cabecera |

## 0. Punto de partida (verificado en el árbol el 2026-12-16)

| Pieza | Estado real |
|---|---|
| `proveedor_contactos` (`0039`) | `nombre` obligatorio (1–120); `telefono` (≤ 40) y `correo` (≤ 120) **opcionales**; `activo` (por defecto `true`); hasta 20 por proveedor, uno principal como mucho. El correo tiene formato validado **en zod y en la base** (`proveedor_contactos_correo_formato_check`, `0039:120`). Se guardan con la ficha en `guardar_proveedor`, en una transacción |
| Completitud (`src/lib/proveedores/completitud.ts`) | `camposFaltantes` marca `contacto` cuando el proveedor **no tiene ningún** contacto, aunque el que tenga no traiga teléfono ni correo. `ProveedorListadoApi.completo` y el badge «Ficha incompleta» salen de ahí |
| Quién edita proveedores | Los cuatro roles crean y editan, también contactos (08c R16, decisiones 28 y 275). `editarProveedor` no mira `activo`: un proveedor inactivo también se edita. Desactivar es de `requirePlanner`. El `PATCH` exige la ficha completa con país (`proveedorEdicionSchema`): un proveedor creado al vuelo sin país tiene que recibir uno para guardarse |
| Confirmar = «Emitir OC» | `POST /api/compras/[id]/confirmar` (`requirePlanner`), desde «Aprobación SA» (08h). Si el cuerpo trae un `numero_oc` distinto del guardado, **lo guarda antes** con `editar_oc_compra` en otra transacción (desvío c de la `0054`). `?previsualizar=1` no escribe |
| «Nueva compra» | `POST /api/compras` (`requireUser`) crea **siempre** un borrador en Negociación (`crear_compra`, R1 de 08g). **No hay camino para guardar directo como confirmada**: la regla no toca la creación |
| Editar | `PATCH /api/compras/[id]` (cabecera), `POST /api/compras/[id]/lineas`, `PATCH` y `DELETE /api/compras/[id]/lineas/[lineaId]`. Con la compra confirmada o recibida: admin, planner y gerente, siempre con motivo (decisiones 237 y 240). El comprador sobre su compra que ya tiene OC recibe `409 compra_cambio`, y sobre una ajena `403 solo_borrador_propio` (`captura.ts:345-346`). En «Propuesta», «Aprobación JPA» y «Aprobación SA», `409 en_aprobacion` (08h) |
| Importador de compras | `POST /api/compras/importar` (`requireUser`; la carga inicial, solo admin con motivo, 08h). La previsualización omite filas con motivo. Al aplicar **se vuelve a previsualizar con el estado fresco** y se llama a `importar_compra` una vez por compra, todo o nada. Un nombre de proveedor que no existe va a `proveedores_a_crear` y `importar_compra` lo crea al aplicar (con `proveedor_nombre`) |
| Carga C2 de COTV | `scripts/cotv/planilla-c2.ts` arma una planilla que **entra por el importador real** (ensayo F42 en `tests/compras.importar-oc.handlers.test.ts:395-480`). No es una carga por función: queda bajo esta regla como cualquier importación |
| Plantilla (`src/components/compras/plantilla-compras.ts`) | La hoja `PROVEEDORES` trae solo nombre y moneda habitual de los activos. INSTRUCCIONES dice «Si no está en la hoja PROVEEDORES, se crea al aplicar». Javier mantuvo esta hoja abierta a todos (UX 12 restringe al admin solo el Excel de la pantalla Proveedores) |
| Importador de agrupadores (`POST /api/compras/agrupadores/importar`) | **Solo crea** viajes, embarques y paquetes. No crea ni confirma compras ni toca su contenido: **fuera de la regla** |
| Errores de Compras | Todo conflicto de negocio responde **409** (`proveedor_inactivo`, `sin_reparto`, `en_aprobacion`…). El 422 solo se usa en `ventas/resolver.ts`. Con datos extra se usa `errorConDetalle` |
| Patrón de botón deshabilitado con explicación | `aria-disabled` en lugar de `disabled`, para que el botón siga enfocable. Ya se usa en `dialogo-correo-sa.tsx:165`, y `ResumenErrores` lo respeta (`resumen-errores.tsx:11`) |
| Clasificación exhaustiva de rutas | `INVALIDACIONES` y `RUTAS_SIN_CATALOGO` (`src/lib/catalogos/cache-catalogos.ts:300-345`), con la prueba `tests/ux6.cache-catalogos.test.ts`, que recorre `src/app/api` y falla ante una ruta de escritura sin clasificar. §3.2 copia el patrón |

## 1. Objetivo

Que ninguna compra entre al flujo con OC, ni se corrija después, sin que el proveedor tenga al menos una persona a quien llamar y escribir.

La regla bloquea en tres momentos: al emitir la OC de un borrador, al importar compras y al editar compras con OC. Solo vale para las compras creadas después de publicarla: las que ya existen quedan exentas. Antes de llegar al bloqueo, el sistema avisa en cada pantalla donde se elige o se ve el proveedor. Ese aviso abre la ficha del proveedor ahí mismo, en un diálogo, para completar el contacto y reintentar sin perder lo escrito. En el importador, un nombre que no existe se resuelve eligiendo un proveedor parecido o creándolo con su contacto, sin salir del importador.

## 2. Modelo de datos

**Ninguna tabla, columna, función SQL ni migración.** Las compras existentes no se tocan: sin migración de datos, sin backfill y sin borrar nada. La excepción de §2.4 se calcula al leer.

### 2.1 Qué es «contacto para compras»

Es una definición pura, en un solo lugar: `src/lib/proveedores/completitud.ts`.

```ts
type ContactoParaRegla = { nombre: string | null; telefono: string | null; correo: string | null; activo?: boolean | null };
/** Mínimo de dígitos del teléfono para que el contacto sirva (propuesta c de §9). */
export const MIN_DIGITOS_TELEFONO = 6;
/**
 * Un contacto sirve para compras si no está inactivo (`activo !== false`), su nombre y su correo no quedan vacíos tras recortar
 * espacios y su teléfono tiene al menos MIN_DIGITOS_TELEFONO dígitos (se cuentan los 0-9; espacios, «+», guiones y paréntesis no cuentan).
 */
export function contactoSirveParaCompras(c: ContactoParaRegla): boolean;
/** Algún contacto del proveedor sirve (cualquiera, no hace falta que sea el principal). */
export function tieneContactoParaCompras(contactos: readonly ContactoParaRegla[]): boolean;
```

- **No se exige que el contacto sea el principal.** Javier pidió «un contacto con teléfono y correo».
- **Contactos inactivos no cuentan.** La columna `activo` existe en `proveedor_contactos` (`0039:123`). Hoy la pantalla no desactiva contactos (los reemplaza), pero el filtro va explícito y probado para que la regla no dependa de eso.
- **El correo no se revalida.** Su formato lo garantizan zod y el `check` de la base (`0039:120`), también para lo que trajo la carga C1 de COTV. Basta con que no esté vacío.
- **El teléfono pide un mínimo de 6 dígitos** (propuesta c de §9). Evita que un «-» o un «0» desbloqueen. Los 23 teléfonos cargados a la fecha lo cumplen. No se valida prefijo ni país.
- **`camposFaltantes` cambia de sentido para `contacto`.** Pasa a significar «no hay ningún contacto que sirva para compras», con la etiqueta «contacto con teléfono y correo». Así una ficha «completa» siempre permite comprar.
  - `faltanDeListado` (`vista-proveedores.ts:223`) usa la misma función.
  - Los otros faltantes (país, RUC, dirección) siguen siendo informativos y no bloquean nada.
  - **Efecto visible al publicar:** los 3 proveedores que hoy tienen contactos incompletos y figuran «completos» pasan a «Ficha incompleta». Es lo correcto, y el `documentador` lo anota en el CHANGELOG para que nadie lo tome por un error.

### 2.2 Por qué no hay trigger ni chequeo en la base

Se evaluaron tres opciones:

| Opción | Qué sería | Veredicto |
|---|---|---|
| **A · En el servicio** (la elegida) | Una guarda en los cinco servicios de escritura «dentro» de §3.2 y una omisión por fila en el importador | **Proporcionada.** Es el único camino de escritura: los handlers usan `supabaseAdmin()` y solo `.rpc(` (prueba estática `tests/flujo.estatico.test.ts`, que con esta entrega vigila también `proveedor_contactos`); RLS sin políticas y sin privilegios para `anon` ni `authenticated` (`0013`). La tabla `FRONTERA_CONTACTO` y su prueba (R11, R17) aseguran que la guarda está en cada servicio de la lista y que ninguna ruta nueva queda sin decidir. La carga C2 de COTV entra por el importador y queda cubierta por esta opción |
| B · Dentro de las funciones plpgsql | `create or replace` de `confirmar_compra`, `editar_compra`, `guardar_linea`, `quitar_linea` e `importar_compra` con un `select … for share` sobre el proveedor y sus contactos | **Desproporcionada hoy.** Reescribe cinco funciones grandes que la `0049`, la `0050` y la `0054` reemplazaron hace dos semanas, con su humo y su ventana de aplicación, para cerrar una carrera inofensiva (abajo) |
| C · Trigger sobre `compras` o `compra_eventos` | Rechazar el paso a `confirmada` o cualquier evento de edición | **Incorrecta.** `compra_recalcular_estado` también pasa de `recibida` a `confirmada` al registrar o quitar ingresos, que son operaciones logísticas que no se bloquean. El trigger no distingue el porqué |

**La carrera que queda abierta es inofensiva.** Si alguien borra el último contacto válido justo mientras otro emite la OC, la OC puede salir con un proveedor que se quedó sin contacto un instante antes. El estado final es idéntico al de borrar el contacto un minuto **después** de emitir, y eso está permitido: lo confirmado no se toca.

La regla es de **momento** («al emitir, al editar o al importar, el proveedor tiene contacto»), no un invariante permanente. Si algún día Javier quiere la garantía dura, basta un `create or replace` de `confirmar_compra` sola, con `for share` sobre la fila del proveedor. Queda anotado en §7.

### 2.3 Lecturas que cambian (sin columnas nuevas)

- **Un solo ayudante para los proveedores del importador y de la captura.** Hoy hay dos mapeos iguales: `catalogoCaptura` (`servicio.ts:1158`) y `estadoImportacion` (`servicio.ts:1215`). El segundo **reemplaza** los proveedores del catálogo por los de `leerDatosCompras` (`consultas.ts:59`, `select *` sin contactos), así que un campo puesto solo en el primero nunca llegaría al importador.
  - Se crea un ayudante en `servicio.ts`, por ejemplo `proveedoresParaCompras(proveedores, contactos)`, que devuelve `{ id, nombre, codigo, activo, es_intercompany, contacto_compras }` calculando `contacto_compras` con `tieneContactoParaCompras`. Los dos mapeos lo usan; ninguno arma proveedores a mano.
  - Los contactos se leen una vez por petición: embebidos (`proveedor_contactos(nombre, telefono, correo, activo)`, como hace `proveedores/consultas.ts:37`) o en una sola lectura de `proveedor_contactos`. Lo elige `backend`; a la fecha hay unos 25 contactos en total.
  - **El campo es obligatorio en el tipo que recibe el importador.** Si `ProveedorRegistro` (`compras/proveedores.ts:15`) lo comparten las validaciones de nombre de proveedores, se crea `ProveedorParaCompras = ProveedorRegistro & { contacto_compras: boolean }` y el catálogo del importador y de la captura lo usan. Lo que no vale es un campo opcional: el compilador tiene que fallar si un mapeo lo olvida.
- **`leerCompra` y `listarCompras`:** `CompraApi.proveedor.contacto_compras` se calcula **siempre**, también en la lista, con una sola lectura de contactos para los proveedores de la página (nunca una por compra).
- **`leerDatosDeCompra` / `cargarParaEscribir`**: además del proveedor de la compra, traen sus contactos, o la guarda los lee aparte con la lectura de `proveedores/consultas.ts:57`, si la prueba de independencia de módulos lo permite.
- **Siempre fresco.** La guarda nunca usa una caché: ni la de maestros en proceso de REND 1 (decisión 493) ni nada del navegador. Así, completar el contacto y reintentar funciona al instante (R12).

### 2.4 Excepción de las compras ya creadas (respuesta 1 de Javier)

**Regla:** una compra está **exenta** si su `created_at` es anterior a la fecha de corte `CORTE_CONTACTO_PROVEEDOR`. A una compra exenta no se le aplica ninguno de los bloqueos de §3.2, ni siquiera si después le cambian el proveedor. La exención es de la compra y para siempre.

```ts
// src/lib/compras/contacto-proveedor.ts
/** Instante de publicación de la regla (decisión 511). Las compras creadas antes quedan exentas. ISO con zona. */
export const CORTE_CONTACTO_PROVEEDOR = "2026-12-__T__:__:__-05:00"; // lo fija el commit de publicación (abajo)
export function compraExentaDeContacto(c: { created_at: string }): boolean; // created_at < corte, comparando instantes
```

**Por qué una fecha de corte en el código y no una columna `exenta_contacto`:**

| | Fecha de corte (elegida) | Columna `compras.exenta_contacto` |
|---|---|---|
| Migración | Ninguna | Una (la que siga a las reservadas) con `alter table` y un `update` de las 75 compras existentes, con `set_updated_at` apagado (como la `0054`) |
| Toca las compras existentes | No | Sí: 75 filas reescritas |
| Verificable | Una lectura de solo lectura: `select count(*) from compras where created_at < '<corte>'` da el total de compras que había al publicar. La constante se ve en el código y en el commit | Igual de verificable, pero con un `update` en producción de por medio |
| Riesgo | La ventana entre el instante del corte y el despliegue (abajo) | La ventana entre aplicar la migración y desplegar: las compras creadas en medio nacen con `false` |
| Para ampliar la excepción a otra compra concreta | No se puede sin cambiar el código | Se podría por función |

Las dos dejan una ventana; la fecha de corte la deja sin escribir en la base. Nadie pidió eximir compras concretas más adelante. Si Javier lo pidiera, la columna sería la forma (§7).

**Cómo se fija el corte al publicar** (lo hace el agente principal con el `documentador`, en el commit de publicación):

1. El valor de `CORTE_CONTACTO_PROVEEDOR` es **el instante del push** de la versión, en hora de Lima, redondeado al minuto siguiente (propuesta d de §9). Va en el mismo commit que `APP_VERSION`.
2. Despliegue de Railway: unos minutos. Una compra creada en esa ventana, todavía con el código viejo, queda **sujeta** a la regla (es posterior al corte). No hay daño: solo puede ser un borrador, que se resuelve al emitir su OC con el diálogo de §4.1.
3. Después del despliegue, una lectura de solo lectura en `vector-two` (MCP, sin escribir): cuántas compras hay con `created_at < corte` y cuántas después. Se anota en `docs/PLAN.md`, en la fila de esta entrega.
4. Una prueba fija que la constante es un instante ISO válido con zona (`-05:00` o `Z`), que no queda en el futuro respecto del commit y que no sigue con los `__` del marcador.

**Qué ve el usuario en una compra exenta** cuyo proveedor no tiene contacto: un aviso informativo (tono `info`), sin bloquear nada: «Esta compra es anterior a la regla del contacto obligatorio y no se bloquea. Igual conviene completar el contacto de Proveedor Norte.», con el botón «Completar contacto» (§4.1).

**Importador y compras exentas:**

- Una fila `nueva` que **agrega una línea a una compra exenta** que ya existe (un borrador en Negociación con la misma referencia) entra, porque la compra es exenta.
- Una fila que **crea una compra nueva** (también en la carga inicial) queda sujeta a la regla.

## 3. Contratos de API

Sin rutas nuevas. Cada handler sigue empezando por su guard y respondiendo `{ data }`.

### 3.1 Código de error nuevo

| Código | HTTP | Cuerpo | Mensaje (`MENSAJE_ERROR_COMPRA` es el genérico; el texto con nombre lo arma la función pura) |
|---|---|---|---|
| `proveedor_sin_contacto` | **409**, la convención de `ESTADO_HTTP_ERROR_COMPRA` para reglas de negocio | `errorConDetalle(mensaje, 409, "proveedor_sin_contacto", { proveedor: { id, nombre } })` | Al emitir la OC: «Proveedor Norte no tiene un contacto con teléfono y correo. Complétalo y vuelve a emitir la OC.» Al editar: «… Mientras falte, esta compra con OC no se puede editar. Complétalo y vuelve a intentarlo.» |

- **No se usa 422.** En Compras, un dato bien formado que choca con una regla da 409. Así lo hacen `proveedor_inactivo`, `sin_reparto` y `en_aprobacion`, y así lo trata la pantalla (`AlertaErrorCompra`).
- **El cuerpo no lleva teléfonos ni correos de nadie**, solo el `id` y el nombre del proveedor. La pantalla usa el `id` para abrir el diálogo de §4.1.
- **Va en el tipo de error de Compras.** `CodigoErrorCompra`, `ESTADO_HTTP_ERROR_COMPRA` y `MENSAJE_ERROR_COMPRA` (`src/lib/compras/tipos-api.ts`) suman el código.
- **La lógica es pura y no arma respuestas.** `src/lib/compras/contacto-proveedor.ts` entra en `PUROS` de `tests/compras.independencia.test.ts:11` (no importa `next`, Supabase, `flujo` ni React). Devuelve un descriptor y `servicio.ts` arma la respuesta:

```ts
// src/lib/compras/contacto-proveedor.ts (puro)
export type RechazoContactoProveedor = {
  status: 409;
  codigo: "proveedor_sin_contacto";
  mensaje: string;                                   // mensajeProveedorSinContacto(nombre, momento)
  detalle: { proveedor: { id: string; nombre: string } };
};
export function mensajeProveedorSinContacto(nombre: string, momento: "emitir_oc" | "editar"): string;
export function exigirContactoProveedor(args: {
  operacion: OperacionContacto;                      // "emitir_oc" | "editar_cabecera" | "guardar_linea" | "quitar_linea"
  compra: { estado: EstadoCompra; created_at: string };
  proveedor: { id: string; nombre: string; contacto_compras: boolean };
}): RechazoContactoProveedor | null;
// servicio.ts:  const r = exigirContactoProveedor(...); if (r) return errorConDetalle(r.mensaje, r.status, r.codigo, r.detalle);
```

### 3.2 Frontera: qué rutas bloquean y cuáles no

**Dos piezas puras en `src/lib/compras/contacto-proveedor.ts`:**

- `exigeContactoProveedor(operacion, compra)`: decide si una operación sobre una compra concreta exige el contacto (mira primero la exención de §2.4, después el estado). Los servicios la consultan y las pantallas también: un solo lugar decide.
- **`FRONTERA_CONTACTO`**: la lista de **todas** las rutas de escritura (`POST`, `PUT`, `PATCH`, `DELETE`) de `src/app/api/compras/**`, cada una con su lado y su motivo. Sigue el patrón de `INVALIDACIONES` y `RUTAS_SIN_CATALOGO` (`cache-catalogos.ts:300-345`), pero por ruta exacta, no por prefijo:

```ts
export const FRONTERA_CONTACTO: readonly {
  metodo: "POST" | "PUT" | "PATCH" | "DELETE";
  ruta: string;                 // como en el árbol: "/api/compras/[id]/confirmar"
  lado: "dentro" | "fuera";
  motivo: string;
}[];
```

La prueba R11 recorre `src/app/api/compras`, saca cada método de escritura exportado por cada `route.ts` y falla si alguno no está en la tabla, si está dos veces o si la tabla nombra una ruta que ya no existe. Una ruta de escritura nueva en Compras obliga a decidir su lado.

**Dentro (bloquean con `409 proveedor_sin_contacto`), siempre que la compra no esté exenta (§2.4):**

| # | Ruta y método | Servicio | Cuándo | Qué proveedor se mira |
|---|---|---|---|---|
| 1 | `POST /api/compras/[id]/confirmar` (sin `previsualizar`) | `confirmarCompra` → `planConfirmar` | Siempre: es el paso de borrador a OC emitida | El de la compra |
| 2 | `PATCH /api/compras/[id]` | `editarCompra` | Compra `confirmada` o `recibida` | **El que queda** después de la edición: `cuerpo.proveedor_id ?? compra.proveedor_id` (R4) |
| 3 | `POST /api/compras/[id]/lineas` | `guardarLinea` (alta) | Compra `confirmada` o `recibida` | El de la compra |
| 4 | `PATCH /api/compras/[id]/lineas/[lineaId]` | `guardarLinea` (edición) | Compra `confirmada` o `recibida` | El de la compra |
| 5 | `DELETE /api/compras/[id]/lineas/[lineaId]` | `quitarLinea` | Compra `confirmada` o `recibida` | El de la compra |
| 6 | `POST /api/compras/importar` (previsualizar y aplicar; normal y carga inicial; también la planilla C2 de COTV) | `importarCompras` → `previsualizarImportacionCompras` | Cada fila `nueva` que crea una compra o agrega a una compra no exenta | El de la fila, o el que la persona eligió para ese nombre (§3.4). Un nombre sin resolver no entra |

**Fuera (no bloquean nunca por esta regla).** Son todas las demás rutas de escritura del árbol a la fecha; la tabla del código lleva una fila por método y ruta:

| Rutas | Por qué no |
|---|---|
| `POST /api/compras` (Nueva compra, también la que abre «Comprar» desde Huecos) | Crea un borrador. Javier no marcó la creación. La respuesta suma el aviso `proveedor_sin_contacto` (§3.3) |
| Rutas 2 a 5 sobre un **borrador** en Negociación | No son otra ruta: `exigeContactoProveedor` responde «no» por el estado. Mientras no haya OC, el borrador se trabaja libre y el bloqueo llega al emitir. En las otras tres etapas previas a la OC, el contenido ya está cerrado por `en_aprobacion` (08h) |
| `POST /api/compras/[id]/etapa`, `POST /api/compras/[id]/etapa/sa-correo`, `POST /api/compras/[id]/correo-sa` y `POST /api/compras/[id]/correo-sa/enviar` | Proponer, aprobar, devolver, desestimar y el correo a SA no emiten la OC. El detalle avisa desde Negociación, para que nadie descubra el problema recién en «Aprobación SA». Javier confirmó que aquí solo se avisa (respuesta 5) |
| `POST /api/compras/[id]/cancelar` | Cancelar reduce compromiso: tiene que poderse siempre |
| `POST /api/compras/[id]/recibir` y `DELETE /api/compras/[id]/recepciones/[recepcionId]` | Operación logística diaria |
| `PUT /api/compras/[id]/oc` | Administrativo, no sube la `revision` ni cambia el contenido. Confirmado por Javier (respuesta 4) |
| `PATCH /api/compras/[id]/lineas/[lineaId]/ficha`, `POST …/lineas/[lineaId]/fotos`, `POST …/lineas/[lineaId]/fotos/traer` y `DELETE …/lineas/[lineaId]/fotos/[fotoId]` | Descripción, modelo y fotos no cambian cifras ni la `revision` (decisión 88). Confirmado por Javier (respuesta 4) |
| `POST /api/compras/fotos/limpiar` | Mantenimiento de fotos huérfanas; no toca compras |
| `POST /api/compras/viajes`, `PATCH /api/compras/viajes/[id]`, `POST /api/compras/viajes/[id]/estado`, `POST /api/compras/viajes/[id]/compras` y `PUT /api/compras/viaje-activo` | Viajes: crear, editar, cambiar estado, asignar compras y la preferencia de viaje activo. Logística |
| `POST /api/compras/embarques`, `PATCH /api/compras/embarques/[id]` y `POST /api/compras/embarques/[id]/{asignar,quitar,estado,fecha,fechas,paquete,paquetes,pasar-pendientes,validacion}`, `DELETE /api/compras/embarques/[id]/validacion` | Embarques. Logística |
| `PATCH /api/compras/paquetes/[id]` y `POST /api/compras/paquetes/[id]/{estado,ingreso,mover}` | Paquetes. Logística |
| `POST /api/compras/llegadas/cerrar`, `POST /api/compras/llegadas/reprogramar` y `POST /api/compras/llegadas/cierres/[id]/deshacer` | Cierres y reprogramaciones de ingreso (08e) |
| `POST /api/compras/agrupadores/importar` | Solo crea agrupadores. No toca compras |
| `PUT /api/compras/aprobadores`, `POST /api/compras/aprobadores/externos` y `DELETE /api/compras/aprobadores/externos/[aprobadorId]` | Configuración de aprobadores; no toca compras |
| `POST /api/compras/proveedores`, `PATCH` y `DELETE /api/compras/proveedores/[id]`, `POST /api/compras/proveedores/[id]/activo` | Es la salida del bloqueo: completar el contacto o crear el proveedor con su contacto. Desactivar o borrar un proveedor ya tiene sus propias reglas |
| Cualquier ruta sobre una compra **exenta** (§2.4) | Respuesta 1 de Javier. No es una fila de la tabla: la decide `exigeContactoProveedor` |

**Logística que cambia el mes de lo que llega: fuera, a propósito.** Reprogramar (`reprogramar_compra_suelta`, `0054`), cambiar la fecha de un embarque, mover a un paquete y pasar pendientes (`aplicar_movimiento_agrupador` con `cambiar_fecha`, `mover_a_paquete` y `pasar_pendientes`, `0038`) y cerrar llegadas (`cerrar_llegadas`, `0050`) **cambian el mes en que llega lo comprado, pero no se bloquean**: no cambian qué se compró ni a quién. Javier pidió bloquear «cabecera y líneas» (respuesta 4); esto queda como propuesta a de §9 y en la decisión 511.

### 3.3 Contratos que crecen (aditivos)

| Tipo | Campo nuevo | Quién lo llena |
|---|---|---|
| `ProveedorListadoApi` y `ProveedorFichaApi` (`src/lib/proveedores/tipos-api.ts`) | `contacto_compras: boolean` | `src/lib/proveedores/api.ts`, junto a `completo`, con `tieneContactoParaCompras` |
| `CompraApi` | `exenta_contacto: boolean` | `leerCompra` y `listarCompras`, con `compraExentaDeContacto(created_at)`. Es puro, sin lectura extra |
| `CompraApi.proveedor` (`compras/tipos-api.ts:374`) | `contacto_compras: boolean` | `leerCompra` y `listarCompras`, **siempre** (§2.3) |
| `VistaPreviaConfirmarApi` | `proveedor_sin_contacto: { id: string; nombre: string } \| null` | `planConfirmar`. La vista previa **no falla** por esto: lo informa, como `sin_aprobacion` y `oc_requerida` |
| `CodigoAvisoCaptura` | `"proveedor_sin_contacto"` | `crearCompra`, cuando el proveedor elegido no tiene contacto: «La compra quedó en borrador. Proveedor Norte no tiene un contacto con teléfono y correo: complétalo antes de emitir la OC.» |
| `MotivoOmisionCompra` | `"proveedor_sin_contacto"`, `"proveedor_no_registrado"` y `"resolucion_invalida"` | El importador (§3.4) |
| `ReporteImportacionComprasApi` | `proveedores_por_resolver: ProveedorPorResolverApi[]` | El importador: una entrada por **nombre del archivo** que no entra, con lo necesario para resolverlo en la pantalla (§3.4) |
| Catálogo del importador y de la captura | `contacto_compras: boolean`, **obligatorio** | El ayudante único de §2.3 |
| Cuerpo de `POST /api/compras/importar` (`importarComprasSchema` y `importarComprasConAgrupadoresSchema`) | `resoluciones_proveedor?: { nombre: string (1–120); proveedor_id: uuid }[]` (≤ 200, nombres sin repetir sobre `claveProveedor`) | La pantalla, con lo que eligió o creó la persona (§3.4) |
| `proveedorRapidoSchema` (`src/lib/proveedores/esquemas.ts`, alta al vuelo de `POST /api/compras/proveedores`) | `contacto?: { nombre: 1–120; telefono: 1–40 con al menos 6 dígitos; correo: email ≤ 120 }`, estricto, los tres obligatorios si viene | `crearProveedor` (`proveedores/servicio.ts:205`): hoy manda `contactos = []`; con `contacto`, manda ese contacto como principal a `guardar_proveedor`, en la misma transacción que la ficha. Así, un contacto creado por este camino siempre sirve para compras. El aviso de parecidos (`409 nombre_parecido`) no cambia |

```ts
type ProveedorPorResolverApi = {
  nombre: string;                       // tal como viene en el archivo (la primera fila con ese nombre)
  filas: number;                        // filas `nueva` que esperan esta resolución
  motivo: "no_registrado" | "sin_contacto";
  proveedor: { id: string; nombre: string } | null;   // el que existe (sin_contacto) o el elegido sin contacto; null si no existe
  parecidos: { id: string; nombre: string; similitud: number; motivo: "misma_razon_social" | "similar"; contacto_compras: boolean }[]; // hasta 3, solo activos
};
```

`proveedores_a_crear` **se conserva en el tipo y siempre viene vacío** (§3.4), para no romper clientes. La pantalla deja de mostrar ese bloque.

### 3.4 Importador: qué cambia (con la respuesta 2 de Javier)

**Principio:** el importador **nunca** crea un proveedor por su cuenta. Un nombre que no existe, o un proveedor sin contacto, se resuelve en la vista previa: eligiendo un proveedor que ya existe, creándolo con su contacto o completando su contacto. Después la fila entra.

**Paso 1 · Resolver el proveedor de cada fila** (en `procesarFila`, hoy `buscarProveedor` en la línea 1143):

1. Si el cuerpo trae una resolución para ese nombre (`resoluciones_proveedor`, comparando con `claveProveedor`), el proveedor de la fila es el elegido.
   - El elegido tiene que existir y estar activo. **Si no, la resolución se ignora y el proveedor se busca por nombre, como en el punto 2** (corregido tras QA, §11). Si el nombre del archivo existe, la fila sigue con ese proveedor (y, si no tiene contacto, sale `proveedor_sin_contacto`). Si no existe, la omisión `resolucion_invalida` («El proveedor elegido para «Proveedor Nrte» ya no existe o está inactivo: vuelve a elegirlo.») se decide en el paso 2, después de clasificar la fila y solo si es `nueva`: una fila `igual` o `cambiada` sigue su camino de siempre. El nombre vuelve a «Proveedores por resolver».
2. Si no hay resolución, se busca como hoy por nombre exacto (sin distinguir mayúsculas ni espacios en los bordes).
3. **Claves canónicas.** Cuando el proveedor sale de una resolución, la clave de la compra y la de la línea (`claveCompraImportacion` y `claveImportacion`, líneas 1150 y 1151) se arman con el **nombre del proveedor elegido**, no con el texto del archivo.
   - Así, «Proveedor Nrte» resuelto a «Proveedor Norte» produce las mismas claves que el archivo corregido.
   - Reimportar después el archivo bien escrito da `igual`, no líneas duplicadas (R22).
   - Hoy ya pasa lo mismo con el nombre exacto, porque `buscarProveedor` no distingue mayúsculas.

**Paso 2 · Decidir si la fila entra** (después de clasificarla, hoy línea 648, y solo si es `nueva`):

1. **Nombre sin proveedor** (no existe y no hay resolución válida) → se omite con `proveedor_no_registrado`, o con `resolucion_invalida` si traía una resolución que dejó de valer. El nombre entra en `proveedores_por_resolver` con `motivo: "no_registrado"` y hasta tres parecidos (`buscarParecidos(nombre, activos)` de `parecidos.ts`, umbral 0,7, cada uno con su `contacto_compras`).
2. **Proveedor sin contacto para compras**, existente o elegido, cuando la fila crea una compra o agrega a una compra **no exenta** → se omite con `proveedor_sin_contacto`. El nombre entra en `proveedores_por_resolver` con `motivo: "sin_contacto"` y `proveedor` lleno. Los parecidos se llenan igual, por si fue un error de tipeo hacia el proveedor equivocado.
3. Si no, la fila sigue como hoy.

**Orden respecto de los motivos que ya existen:**

- `proveedor_inactivo` (línea 630) va antes, porque un inactivo tampoco recibe compras. Una resolución a un inactivo es `resolucion_invalida`.
- Los de cabecera y etapa (`compra_con_oc`, `compra_en_aprobacion`, `compra_no_borrador`, `cabecera_inconsistente`) van antes, porque esas filas tampoco escribirían.
- Las dos omisiones nuevas van después de esos y antes de agregar la fila al grupo.

**Los tres caminos de resolución** (en la pantalla, §4.6; ninguno es una ruta nueva):

| Situación | Elegir otro proveedor | Crear el proveedor ahí mismo | Completar el contacto ahí mismo |
|---|---|---|---|
| Nombre que no existe | Uno de los parecidos, o cualquier activo con `SelectorProveedor` → resolución `nombre → id` | `POST /api/compras/proveedores` en modo `rapido` con `contacto` (§3.3): nombre (editable, prellenado con el del archivo), país opcional y el contacto (nombre, teléfono y correo, obligatorios). Si avisa `409 nombre_parecido`, se pregunta «¿Es alguno de estos?» como en el alta al vuelo de 08c. Lo creado → resolución `nombre → id` | — |
| Proveedor que existe sin contacto | Igual → resolución `nombre → id` del otro | — | El diálogo de §4.1: `GET /api/compras/proveedores/[id]` y el formulario completo, que guarda con `PATCH` (ficha, contactos y `revision`; `guardar_proveedor` reemplaza los contactos en una transacción). Sin resolución: el nombre ya es suyo |

Después de cada resolución, la pantalla **vuelve a previsualizar sola**, con el mismo archivo mapeado y la lista de resoluciones. Las resoluciones viven en la memoria del importador mientras dure esa importación. Entran en la firma de la previsualización (`use-importar-compras.ts:87`): cambiarlas obliga a previsualizar de nuevo antes de aplicar.

**Quién puede:** los cuatro roles crean y editan proveedores (decisiones 28 y 275), así que cualquiera que importa puede resolver. El proveedor creado desde el importador nace sin intercompany (el comprador no puede marcarlo, 08c R16); el planner lo marca después si hace falta.

**El importador deja de crear proveedores.** El plan nunca lleva `proveedor_es_nuevo = true` ni `proveedor_nombre`. `importar_compra` conserva su firma y su capacidad de crear (sin migración), pero el servicio ya no la usa. Matiza 08c §2.1 y la ficha 08 en lo de «`importar_compra` crea los suyos».

**Consecuencias, todas deseadas:**

- **Sin compras a medias.** Todas las filas de una compra comparten nombre de proveedor y, por lo tanto, resolución. Una compra entra entera o no entra.
- **Lo que cuelga de una compra omitida tampoco entra.** Su OC no llega a `aplicarOcs` (`importar.ts:1351-1352`, «una compra que este archivo iba a crear y que se quedó sin líneas nuevas no existe») y, en el importador con agrupadores, sus columnas VIAJE, EMBARQUE y PAQUETE no se asignan (`agrupadores/servicio.ts:2289`, la fila ya omitida se salta). Queda sin asignar hasta que se reimporte resuelta.
- Las filas `igual` no se omiten: no escriben nada. Tampoco las columnas OC, VIAJE, EMBARQUE y PAQUETE de filas `igual`, que están en la frontera «fuera».
- **Aplicar vuelve a evaluar, en los dos sentidos.** `modo = aplicar` repite la previsualización con el estado fresco y las mismas resoluciones (`servicio.ts:1269-1282`).
  - Si alguien borró un contacto o desactivó el proveedor elegido entre la vista previa y «Aplicar», esas filas salen omitidas en el reporte de lo aplicado, nunca a medias.
  - Si alguien **completó** un contacto entre la vista previa y «Aplicar», esas filas **entran** aunque la vista previa las mostraba fuera. La pantalla lo dice al comparar lo aplicado con lo previsto (§4.6). Es correcto: al aplicar, el proveedor cumple (R9).
- **Vale en los dos modos, para los cuatro roles y para la planilla C2 de COTV:** importador normal (borradores) y carga inicial (admin), salvo las filas que agregan a una compra exenta (§2.4). Quien prepare una carga desde COTV tiene que completar antes los contactos (propuesta b de §9).

### 3.5 Orden de las comprobaciones en cada servicio

Primero van las que ya existen. Así, quien no puede editar recibe el rechazo de siempre y no un aviso de contacto que no puede usar.

| Servicio | Orden |
|---|---|
| `planConfirmar` (emitir) | `sin_permiso` → 404 → `no_editable` → `compra_cambio` → `ya_confirmada` → `sin_aprobacion` → `oc_requerida` → `sin_lineas` → **`proveedor_sin_contacto`** (si no está exenta) → `sin_reparto` → exceso. **Antes de guardar la OC** del diálogo: si no, quedaría una OC guardada sin emitir (desvío c de la `0054`) |
| `editarCompra` | `validarAcceso` (comprador con OC propia → `409 compra_cambio`; ajena → `403 solo_borrador_propio`; 404, `no_editable`, revisión vieja → `compra_cambio`, `en_aprobacion`) → proveedor destino `proveedor_inexistente` / `proveedor_inactivo` → **`proveedor_sin_contacto`** (solo con OC, no exenta, sobre el proveedor que queda) → `cambiosDeCabecera` → `motivo_requerido` |
| `guardarLinea`, `quitarLinea` | `validarAcceso` → pertenencia y `linea_inactiva` → **`proveedor_sin_contacto`** (solo con OC y no exenta) → validaciones de la línea → `motivo_requerido` |

### 3.6 Guardas de rol

No cambian. `confirmar` sigue con `requirePlanner`; las otras cuatro, con `requireUser` y `puedeEditarCompra`; el importador, con `requireUser` y `puedeImportar`; el alta y la edición de proveedores, con `requireUser`. `tests/api.guards.*` no cambian.

## 4. Pantallas

**Principio:** el bloqueo nunca debe ser la primera noticia. Donde se ve el proveedor, se ve si le falta el contacto, con un botón para completarlo ahí mismo sin perder lo escrito.

### 4.1 Componentes comunes: diálogo de la ficha y aviso

**`DialogoContactoProveedor`** (`src/components/proveedores/dialogo-contacto-proveedor.tsx`, nuevo). Es **el único camino** para resolver el bloqueo, en todos los anchos, **sin salir de la pantalla ni de la app instalada**:

- **Por qué un diálogo y no otra pestaña.** En el iPhone con Vector2 instalado como app, un enlace con `target="_blank"` abre Safari fuera de la app, probablemente sin sesión; además, `/compras/proveedores?proveedor=<id>` abre el **detalle**, no el formulario. Por eso no hay enlace a otra pestaña.
- Un `Modal` (pantalla completa en el celular) con el título «Proveedor Norte · contacto para compras».
- Carga la ficha con `GET /api/compras/proveedores/[id]` y monta **el formulario completo que ya existe**, `FormularioProveedor` (`src/components/proveedores/formulario-proveedor.tsx`), con esa ficha. Guarda con su `PATCH` de siempre (ficha, contactos y `revision`), con sus validaciones y su patrón de errores de UX 10.
- `FormularioProveedor` gana una prop, `exigirContactoCompras`. Con ella:
  - al abrir, el foco y la vista van al bloque Contactos; si no hay contactos, abre con una fila vacía;
  - arriba del bloque, el texto de ayuda: «Al menos un contacto necesita nombre, teléfono (6 dígitos o más) y correo.», y cada contacto que no sirve marca «falta teléfono» o «falta correo»;
  - **«Guardar» va con `aria-disabled`** y `aria-describedby` a esa ayuda mientras ningún contacto sirva (`tieneContactoParaCompras`); el clic lleva el foco al primer contacto incompleto. Así el diálogo no se cierra con el problema sin resolver.
- **Si a la ficha le falta el país** (proveedores creados al vuelo), el formulario lo pide para guardar, como siempre (`proveedorEdicionSchema`). Lo marca con el resumen de errores de UX 10.
- Lo demás del formulario se comporta igual: `409 proveedor_cambio` ofrece recargar la ficha; la casilla intercompany sigue deshabilitada para el comprador. Las props que el formulario ya pide (`puedeIntercompany`, `puertosSugeridos`, `onAbrirExistente`) las resuelve `frontend` para el contexto del diálogo.
- Al guardar, devuelve la ficha nueva a quien lo abrió, que **recomprueba** con una sola petición (cada pantalla, abajo), y el foco pasa al control que estaba bloqueado.

**`AvisoContactoProveedor`** (`src/components/compras/aviso-contacto-proveedor.tsx`, nuevo, con sus textos y su tono en la función pura `src/components/compras/vista-contacto-proveedor.ts`):

- **Tono:**
  - `alerta` solo cuando **quien mira** tiene ahora mismo una acción bloqueada por esto (según `compra.puede` y `exigeContactoProveedor`);
  - `aviso` cuando no bloquea nada suyo: borradores antes de «Aprobación SA», Nueva compra, el importador antes de aplicar, y el comprador sobre una compra con OC (que de todas formas no puede editar);
  - `info` en las compras exentas (§2.4).
- El texto lleva el **nombre del proveedor** y lo que pasa mientras falte («no se podrá emitir la OC», «esta compra con OC no se puede editar», «estas filas no se importan»).
- **[Completar contacto]**: abre `DialogoContactoProveedor`.
- Lleva `id` para que los botones bloqueados lo citen con `aria-describedby`.

**Lectura liviana al volver a la pantalla.** Si la pestaña vuelve a estar visible (`visibilitychange`) con un aviso a la vista (alguien pudo completar el contacto desde otro dispositivo):

- se hace **una sola** lectura liviana del proveedor (`GET /api/compras/proveedores/[id]`), nada más;
- si `contacto_compras` no cambió, no pasa nada;
- si cambió, se recalcula **una vez**: en el detalle y en Emitir OC, se recarga la compra o la vista previa; en Nueva compra, `recargarProveedores`; en el importador, la tarjeta ofrece [Volver a previsualizar], **sin reenviar el archivo sola**.

### 4.2 Nueva compra (`nueva-compra.tsx`, `formulario-cabecera.tsx`)

| Rol | Qué ve | Bloquea |
|---|---|---|
| Los cuatro | Al elegir en `SelectorProveedor` un proveedor sin contacto (o crear uno al vuelo sin contacto), aparece bajo el selector el aviso de tono `aviso`: «Proveedor Norte no tiene un contacto con teléfono y correo. Puedes guardar el borrador, pero su OC no se podrá emitir hasta completarlo.» | **No.** «Guardar compra» sigue habilitado |

- El dato sale de `contacto_compras` de `GET /api/compras/proveedores?activos=1`, que la captura ya lee (`useProveedoresActivos`). `ProveedorCaptura` (`formulario-cabecera.tsx:29`, hoy `id`, `nombre` y `moneda`) gana `contacto_compras`, y `use-catalogo-captura.ts:45` lo copia. Al guardar en «Completar contacto» se llama a `recargarProveedores` (`use-catalogo-captura.ts:59`). Sin peticiones nuevas.
- La respuesta del alta trae el aviso `proveedor_sin_contacto` y el detalle lo muestra igual que los demás avisos.
- **Alta al vuelo con contacto.** En `SelectorProveedor`, «Crear «X»» abre ahora un diálogo corto con el nombre, el país (opcional) y **un contacto opcional** (nombre, teléfono y correo). Es el mismo diálogo que usa el importador (§4.6), pero allí el contacto es obligatorio. Si se llena, el proveedor nace listo para compras y no aparece el aviso. Si no, nace como hoy y aparece el aviso. Se manda en modo `rapido` con `contacto` (§3.3).
- En las opciones del autocompletado, un proveedor sin contacto lleva la marca «sin contacto completo» en texto pequeño, también para el lector de pantalla. Avisa antes de elegirlo, sin ocultarlo.

### 4.3 Detalle de la compra (`detalle-compra.tsx`)

**Aviso arriba del detalle** (componente de §4.1), si `compra.proveedor.contacto_compras = false`:

| Estado o etapa de la compra | Tono y texto |
|---|---|
| Borrador en Negociación, Propuesta o Aprobación JPA | `aviso`: «Proveedor Norte no tiene un contacto con teléfono y correo. Complétalo antes de llegar a "Emitir OC": sin él, la OC no se emite.» |
| Borrador en Aprobación SA | `alerta` para quien puede emitir: «… La OC no se puede emitir hasta completarlo.»; `aviso` para los demás |
| `confirmada` o `recibida` | `alerta` para admin, planner y gerente: «… Mientras falte, las líneas de esta compra no se pueden editar ni su cabecera guardarse. Sus llegadas, ingresos, embarques y cancelación siguen funcionando.»; `aviso` para el comprador, con el mismo texto |
| Compra **exenta** (§2.4), en cualquier estado salvo cancelada | `info`: «Esta compra es anterior a la regla del contacto obligatorio y no se bloquea. Igual conviene completar el contacto de Proveedor Norte.» Nada se bloquea |
| `cancelada` o desestimada | Sin aviso |

**Botones bloqueados** (solo para quien los vería según `compra.puede`; el comprador sin permiso sigue sin verlos):

- En una compra con OC: «Editar» y «Quitar» de cada línea, y «+ Agregar línea».
- **«Emitir OC» (Aprobación SA) no se bloquea en el detalle**: abre su diálogo, y el bloqueo está **dentro del diálogo** (§4.4): el aviso arriba y el botón «Emitir OC» del diálogo con `aria-disabled` y `aria-describedby` al aviso. Así se puede escribir la OC, completar el contacto ahí mismo y emitir sin perder la OC escrita (R18 y paso 5 de §6.2). En el detalle, mientras falte el contacto, el botón «Emitir OC» solo cita el aviso con `aria-describedby` (sin `aria-disabled`), para que el lector de pantalla lo diga antes de abrir. (Corregido el 2026-12-16 tras QA: la versión anterior lo listaba entre los bloqueados del detalle.)
- **«Editar cabecera» no se bloquea**: abre su diálogo y la regla se aplica dentro (§4.5). Es el camino para corregir una compra cargada con el proveedor equivocado.
- Cómo se bloquean:
  - van con `aria-disabled="true"` (no con `disabled`, para que sigan enfocables), con el aspecto de deshabilitado del kit y con `aria-describedby` al texto del aviso;
  - el clic no abre el diálogo: lleva el foco al aviso y lo trae a la vista (`traerALaVista`);
  - en escritorio, además, `title` con el mismo texto.

  Es el patrón de `dialogo-correo-sa.tsx:165`, ya reconocido por `ResumenErrores` (UX 10, §4.11).
- **Cómo se calcula:** `compra.puede` **no cambia** (sigue diciendo lo que el rol y el estado permiten). La pantalla combina `puede` con `proveedor.contacto_compras` y `exigeContactoProveedor` (§3.2). Así, completar el contacto desbloquea sin otra regla de permisos.
- Después de «Completar contacto», la pantalla recarga la compra (`useCompra().recargar`).
- `compra.exenta_contacto = true` → nada se bloquea (la función pura lo mira primero).

### 4.4 Emitir OC (`dialogo-confirmar-compra.tsx`)

- Si la vista previa trae `proveedor_sin_contacto`:
  - el diálogo muestra el aviso de tono `alerta` arriba;
  - «Emitir OC» queda con `aria-disabled` y `aria-describedby` al aviso;
  - el campo de OC y la justificación del exceso siguen editables.
- **[Completar contacto]** abre `DialogoContactoProveedor` encima. Al guardar, se vuelve a pedir la vista previa **sin cerrar el diálogo de Emitir OC**: la OC escrita y la justificación se conservan (viven en el estado del diálogo).
- Si de todas formas llega `409 proveedor_sin_contacto` (carrera), el diálogo pasa a ese mismo estado con el `proveedor` del cuerpo. Es igual que hoy con `sin_reparto` (`vistaConRechazo`, línea 106).

### 4.5 Editar cabecera, línea y quitar línea (diálogos sobre una compra con OC)

- **Editar cabecera** (se abre siempre que `puede` lo permita, sin modo especial):
  - mientras el proveedor **seleccionado en el diálogo** (al abrir, el actual) no tenga contacto, aparece el aviso bajo el selector, con [Completar contacto], y «Guardar» va con `aria-disabled` y `aria-describedby` a ese aviso;
  - si se elige otro proveedor con contacto, el aviso desaparece y «Guardar» se habilita; si se elige uno sin contacto, vuelve el aviso;
  - el servidor decide igual por el proveedor que queda (R4): el bloqueo de la pantalla es solo una ayuda.
- **Editar línea, agregar línea y quitar línea** no se abren mientras falte el contacto (§4.3).
- Si el `409` llega igual (carrera: el contacto se borró con el diálogo abierto), el diálogo **no se cierra**:
  - muestra el aviso dentro, encima de la barra de botones (UX 10: un solo lugar de errores);
  - conserva todo lo escrito, incluido el motivo;
  - «Guardar» se reintenta tras «Completar contacto».

### 4.6 Importador (`importar-compras.tsx`, `use-importar-compras.ts`, `vista-importar.ts`, y el nuevo `resolver-proveedores-importacion.tsx`)

En el paso de previsualización, antes de la tabla de omitidas, un bloque **«Proveedores por resolver»** (tono `aviso`: todavía no se perdió nada; «Hay 3 proveedores por resolver: sus 18 filas no se importan todavía»). Va una tarjeta por cada entrada de `proveedores_por_resolver`.

**Nombre que no existe** («"Proveedor Nrte" no existe en Proveedores · 12 filas»):

- **«¿Quisiste decir…?»**: los parecidos como opciones (radio), con «sin contacto» marcado en los que no sirven para compras: «Proveedor Norte (mismo nombre sin la razón social)», «Proveedor Norte SAC (0,83)». [Usar este].
  - Si el elegido no tiene contacto, la tarjeta pasa al caso «sin contacto» de abajo, para completarlo.
- **«Elegir otro proveedor…»**: `SelectorProveedor` sin la opción «Crear», sobre los activos.
- **«Crear "Proveedor Nrte"»**: el diálogo corto de alta con el nombre (prellenado y editable, para corregir el tipeo), el país (opcional) y el **contacto obligatorio** (nombre, teléfono y correo). Si la API avisa de parecidos, pregunta «¿Es alguno de estos?» antes de crear, como el alta al vuelo de 08c.

**Proveedor que existe sin contacto** («Hilados Sin Contacto no tiene un contacto con teléfono y correo · 4 filas»):

- **[Completar contacto]**: `DialogoContactoProveedor` (§4.1).
- **«Usar otro proveedor…»**: con los parecidos y `SelectorProveedor`, como arriba.

**Después de cada resolución:**

- La tarjeta dice «Se usará Proveedor Norte», con [Cambiar].
- El importador **vuelve a previsualizar solo** con el archivo que ya está cargado y mapeado (`archivo` y `mapeo` siguen en el estado del hook) y con la lista de resoluciones. Sin volver a elegir el archivo.
- El conteo baja. Cuando no queda nada por resolver, el bloque dice «Todos los proveedores están resueltos».

**«Aplicar»** sigue habilitado aunque queden proveedores por resolver: esas filas simplemente no entran, como cualquier otra omisión de hoy. El botón dice cuántas filas quedan fuera por esto («Aplicar · 18 filas quedan fuera por proveedores sin resolver»).

**Después de aplicar:** una función pura de `vista-importar.ts` compara lo aplicado con lo previsto. Si entraron filas que la vista previa dejaba fuera (alguien completó un contacto mientras tanto), el reporte lo dice: «Se importaron 4 filas más de las que mostraba la vista previa: el proveedor completó su contacto entretanto.» Si quedaron fuera filas que entraban, lo dice al revés, con su motivo.

- El resumen superior deja de decir «y N proveedores» (`importar-compras.tsx:68`, `:281` y `:296`).
- En la tabla, las filas omitidas muestran su motivo con el texto de §3.4.
- Todo lo de esta sección cabe a 390 px: las tarjetas apilan sus opciones y los diálogos van a pantalla completa.

### 4.7 Plantilla Excel de compras (`plantilla-compras.ts`)

- **Hoja `PROVEEDORES`:** suma la columna **`CONTACTO PARA COMPRAS`**, con «Sí» o «No», sacada de `contacto_compras`.
  - **No suma teléfono ni correo.** Respeta la decisión 510 de UX 12, que dejó el directorio con contactos solo para el admin. La plantilla dice si el proveedor sirve, no cómo contactarlo.
  - Siguen todos los activos, para que quien arma el archivo vea por qué un nombre no sirve, ordenados por nombre.
  - `hojaProveedores` pasa a recibir `Pick<ProveedorListadoApi, "nombre" | "moneda" | "activo" | "contacto_compras">`.
- **INSTRUCCIONES:**
  - el texto de la columna PROVEEDOR pasa a: «Nombre de un proveedor de la hoja PROVEEDORES. Para importar, el proveedor necesita un contacto con teléfono y correo (columna CONTACTO PARA COMPRAS = Sí). Si el nombre no está o le falta el contacto, al previsualizar podrás elegir el proveedor correcto, crearlo o completar su contacto sin salir del importador.»;
  - `comoFuncionaPlantilla` suma una línea: «Solo se importan compras de proveedores con un contacto con teléfono y correo. El importador ya no crea proveedores solo: un nombre que no existe se resuelve en la previsualización.»;
  - el comentario de `hojaProveedores` (línea 186) se corrige.
- La planilla C2 de COTV (`scripts/cotv/planilla-c2.ts`) no cambia de formato: sus filas pasan por la misma regla al importarse.

### 4.8 Proveedores (`proveedores-panel.tsx`, `vista-proveedores.ts`, `detalle-proveedor.tsx`, `contactos.tsx`, `formulario-proveedor.tsx`)

- **Lista:**
  - nuevo badge **«Sin contacto para compras»** (tono `alerta`), aparte de «Ficha incompleta» (tono `aviso` o el actual). Con el cambio de §2.1, un proveedor sin contacto válido tiene los dos;
  - en el celular, el badge va en la tarjeta.
- **Filtro nuevo «Sin contacto para compras (N)»:** chip junto a «Intercompany» en `FiltrosProveedores`, en memoria como los demás filtros de la lista (UX 6). Cuenta los proveedores **del estado elegido** (activos por defecto).
  - **Con el chip activo, la lista se ordena por la columna «Compras», de mayor a menor.** A la fecha, unos 24 proveedores concentran todas las compras vivas afectadas: Javier ve primero los que más desbloquean.
  - Lo ven los cuatro roles. El botón Excel sigue siendo solo del admin (UX 12).
- **Detalle:** junto a «Ficha incompleta», el badge y una línea «Para cargar compras falta un contacto con teléfono y correo.» con [Editar].
- **Formulario, bloque Contactos:**
  - texto de ayuda fijo: «Para emitir OC, importar o editar compras de este proveedor, al menos un contacto necesita teléfono (6 dígitos o más) y correo.»;
  - si al guardar no queda ningún contacto válido y el proveedor tiene compras vivas (`compras > 0`), un `Alert` de tono `aviso` **antes** de guardar: «Este proveedor tiene 4 compras vivas: sin un contacto con teléfono y correo, las creadas desde la regla no se podrán editar si tienen OC ni emitir si no la tienen.»
  - **No bloquea guardar** (salvo dentro de `DialogoContactoProveedor`, §4.1). Teléfono y correo siguen opcionales en el esquema: un proveedor puede existir sin ellos y solo no sirve para compras.

### 4.9 Celular

- Todos los avisos caben a 390 px. El botón del aviso mide 44 px. El chip del filtro entra en la fila de chips con desplazamiento, como los demás.
- `DialogoContactoProveedor` va a pantalla completa, con la barra de botones fija abajo, y funciona igual en el iPhone con la app instalada (sin abrir Safari).

## 5. Reglas de negocio (cada una con su prueba en vitest)

### 5.0 Datos de prueba

| Proveedor | Dónde | Contacto | Para qué |
|---|---|---|---|
| «Proveedor Norte» | `tests/compras.fake-db.ts:279`, `tests/compras.fixture.ts` (`proveedoresEjemplo`) y `tests/e1.fake-db.ts:99` | **Gana uno válido** en `compras.fake-db.ts` y en `proveedoresEjemplo`. En `e1.fake-db.ts` ya tiene a «Ana Prueba», pero con teléfono `"111"`: pasa a un teléfono de 6 dígitos o más (por ejemplo `"999 111 222"`) | Caso positivo; las pruebas que ya pasan siguen igual |
| «Feria Sur» | `tests/compras.fake-db.ts:280` y `proveedoresEjemplo` | **Gana uno válido.** Tiene compras confirmadas (C-000009 y C-000020, `compras.fixture.ts:107-111, 163, 207`) que las pruebas de hoy editan | Que nada de lo existente se rompa |
| «Taller Lima Centro» | `tests/agrupadores.fake-db.ts:91` | **Gana uno válido.** Se importa en `compras.importar-oc.handlers.test.ts:325-338, 423-473` y en el ensayo F42 de la planilla C2 | Igual |
| «CD Intercompany JH» | `PROVEEDOR.cdJh` (`compras.fixture.ts:65, 77`) | Sin contactos. La prueba lo siembra en el fake DB, que hoy no lo tiene | R14 |
| «Hilados Sin Contacto» (nuevo) | Lo siembra un ayudante de las pruebas nuevas (`sembrarProveedoresSinContacto()`), no la siembra base, para que no cambien los conteos de las pruebas que ya existen | Ninguno | Negativo: sin contactos |
| «Confecciones Solo Teléfono» (nuevo) | El mismo ayudante | Uno con nombre y teléfono, sin correo | Negativo: contacto incompleto |

- `tests/compras.captura.fake-db.ts` usa la tabla de proveedores de `compras.fake-db.ts`: no siembra los suyos y hereda los contactos. Los fake DB de aprobación (`aprobacion.fake-db.ts`, `aprobacion.devolver.fake-db.ts`) no siembran proveedores: sin cambios.
- **El caso 13** (`reporteImportacionEjemplo`, `compras.fixture.ts:567-579`) deja de tratar a «Feria Sur» como proveedor nuevo: su fila FS-001 pasa a un nombre mal escrito («Feria Surr»), omitida con `proveedor_no_registrado`, con `proveedores_por_resolver = [{ nombre: "Feria Surr", filas: 1, motivo: "no_registrado", proveedor: null, parecidos: [Feria Sur…] }]` y `proveedores_a_crear = []`. Los totales se ajustan en consecuencia.

Archivos de prueba previstos: `tests/proveedores.contacto-compras.test.ts` (puras), `tests/compras.contacto-proveedor.test.ts` (frontera, descriptor y mensajes), `tests/compras.contacto-proveedor.handlers.test.ts` (handlers con `tests/compras.fake-db.ts`), `tests/compras.importar.contacto.handlers.test.ts` (importador por la ruta), `tests/compras.importar.resolver.test.ts`, `tests/proveedores.rapido-contacto.handlers.test.ts`, `tests/compras.plantilla.test.ts` (ampliada), `tests/compras.contacto-proveedor.estatico.test.ts` y las pruebas de pantalla de §8.

### 5.1 Reglas

1. **R1 · Contacto para compras** (puras, `completitud.ts`).
   - `contactoSirveParaCompras` es verdadero solo con nombre y correo no vacíos tras `trim`, teléfono con 6 dígitos o más y `activo !== false`.
   - Casos falsos: `telefono: "  "`, `telefono: "111"`, `telefono: "-"`, `correo: null`, `correo: ""`, `nombre: " "`, `activo: false` con todo lo demás lleno.
   - Casos verdaderos: `telefono: "999 111 222"`, `"+51 (1) 234-5678"`, `"123456"`; `activo` ausente o `null` cuenta como activo.
   - `tieneContactoParaCompras` es verdadero si **alguno** sirve, sea principal o no; es falso con lista vacía.
   - «Hilados Sin Contacto» y «Confecciones Solo Teléfono» dan falso; «Proveedor Norte» da verdadero.
2. **R2 · Emitir la OC bloquea** (handler).
   - Con «Hilados Sin Contacto» y la compra creada después del corte, `POST …/confirmar` → `409 proveedor_sin_contacto` con `proveedor { id, nombre }`. La compra sigue en borrador, con la misma `revision` y sin evento nuevo.
   - **Sin OC guardada:** con un `numero_oc` nuevo en el cuerpo, `editar_oc_compra` **no se llama** (fake DB).
   - `?previsualizar=1` responde `200` con `proveedor_sin_contacto` lleno. Con contacto válido, viene `null` y la emisión sigue como hoy.
3. **R3 · Editar una compra con OC bloquea** (handler).
   - Con la compra `confirmada` (y otra `recibida`) de «Confecciones Solo Teléfono», creadas después del corte, las rutas 2 a 5 de §3.2 → `409 proveedor_sin_contacto`, sin llamar a la función.
   - Las mismas rutas sobre un **borrador en Negociación** del mismo proveedor pasan.
4. **R4 · Se mira el proveedor que queda** (handler).
   - Compra confirmada de «Proveedor Norte»: cambiarla a «Hilados Sin Contacto» → `409`.
   - Compra confirmada de «Hilados Sin Contacto»: cambiarla a «Proveedor Norte» con motivo → `200`. Es la salida para una compra cargada con el proveedor equivocado.
   - En el mismo cambio hacia un proveedor inactivo, manda `proveedor_inactivo`.
5. **R5 · La logística no se frena** (handler, una prueba por familia).
   - Con una compra confirmada de «Hilados Sin Contacto», creada después del corte, pasan: recibir, quitar recepción, cancelar, cambiar la OC, editar descripción y modelo, subir una foto, asignar a viaje, asignar y quitar de un embarque, validar el embarque, **cambiar la fecha del embarque, mover a paquete, pasar pendientes, reprogramar y cerrar llegadas**.
   - Ninguna responde `proveedor_sin_contacto`.
6. **R6 · Crear un borrador no se frena** (handler).
   - `POST /api/compras` con «Hilados Sin Contacto» → `201`, borrador, con el aviso `proveedor_sin_contacto` en `avisos`.
   - Las etapas `proponer`, `aprobar_jpa` y `aprobar_sa` también pasan.
7. **R7 · Importar omite por compra entera** (de punta a punta: `POST /api/compras/importar` con el fake DB).
   - Archivo con tres compras: «Proveedor Norte» (3 filas), «Hilados Sin Contacto» (2 filas) y «Confecciones Solo Teléfono» (1 fila).
   - En la previsualización, las 3 filas de los dos últimos salen omitidas con `proveedor_sin_contacto`, y `proveedores_por_resolver` trae las dos entradas con `motivo: "sin_contacto"` y su `proveedor`.
   - **Las 3 filas de «Proveedor Norte» entran** (prueba de que `contacto_compras` llega al importador por `estadoImportacion`, I2).
   - Vale igual con `carga_inicial = true` (admin) y para el comprador.
   - Una fila `igual` de un proveedor sin contacto no se omite.
   - Con el importador con agrupadores, una fila omitida que trae VIAJE y EMBARQUE queda **sin asignar** (no se crea la asignación, `agrupadores/servicio.ts:2289`).
8. **R8 · El importador no crea proveedores por su cuenta.**
   - Un nombre desconocido sin resolución → omitido con `proveedor_no_registrado`, y en `proveedores_por_resolver` con `motivo: "no_registrado"`.
   - «Proveedor Nrte» trae entre sus `parecidos` a «Proveedor Norte», con `contacto_compras: true`; «Hilados Sur» no trae a «Proveedor Norte».
   - `proveedores_a_crear` es siempre `[]`. Ningún `PlanCompraImportar` lleva `proveedor_es_nuevo = true`, y `argsImportarCompra` nunca manda `proveedor_nombre`.
   - Una compra omitida con OC en el archivo: **`aplicarOcs` no la recibe** (`importar.ts:1351-1352`).
   - Al aplicar, la tabla de proveedores no gana filas (fake DB).
   - El caso 13 reescrito (§5.0) da su reporte esperado.
9. **R9 · Aplicar vuelve a evaluar, en los dos sentidos** (de punta a punta por la ruta).
   - Previsualizar con el contacto válido; borrar el contacto en el fake DB; aplicar → la compra de ese proveedor sale omitida en el reporte aplicado, `importar_compra` no se llama para ella y las otras compras se aplican.
   - Previsualizar con «Hilados Sin Contacto»; completar su contacto en el fake DB; aplicar → su compra **entra** (`importar_compra` se llama), aunque la vista previa la mostraba fuera.
   - Pantalla (`vista-importar.ts`): la comparación entre lo previsto y lo aplicado produce el texto «Se importaron N filas más…» en el segundo caso y el inverso en el primero.
10. **R10 · Contrato y orden del error.**
    - Siempre 409, código `proveedor_sin_contacto`, mensaje con el nombre del proveedor, cuerpo con `proveedor.id` y `proveedor.nombre`, sin teléfonos ni correos de nadie.
    - Orden de §3.5, cada caso con «Hilados Sin Contacto» y la compra no exenta:
      - el comprador sobre **su propia** compra con OC → `409 compra_cambio` (con `MENSAJE_YA_NO_ES_BORRADOR`, `captura.ts:345`);
      - el comprador sobre una compra **ajena** con OC → `403 solo_borrador_propio`;
      - una revisión vieja → `409 compra_cambio`;
      - un borrador en Aprobación JPA → `409 en_aprobacion`.
    - Ninguno recibe `proveedor_sin_contacto`.
11. **R11 · Frontera exhaustiva** (estática, sobre `FRONTERA_CONTACTO`).
    - La prueba recorre `src/app/api/compras/**/route.ts`, saca cada método de escritura exportado (`POST`, `PUT`, `PATCH`, `DELETE`) y exige que cada par método y ruta esté **exactamente una vez** en `FRONTERA_CONTACTO`.
    - Falla si la tabla nombra una ruta o un método que ya no existe.
    - El lado `dentro` lo tienen exactamente las seis filas de §3.2.
    - Cada entrada trae un `motivo` no vacío.
    - `tests/flujo.estatico.test.ts:227` suma `proveedor_contactos` a `TABLAS`: nadie la escribe fuera de `guardar_proveedor`.
12. **R12 · Siempre fresco.**
    - Completar el contacto (fake DB) y reintentar la misma emisión, en el mismo proceso, pasa sin esperar a ninguna caché.
    - Prueba de que la guarda no lee de la caché de maestros de REND 1.
13. **R13 · Proveedor inactivo.**
    - La regla no depende de `activo` del proveedor: una compra confirmada de un proveedor inactivo sin contacto no se edita, y con contacto sí (como hoy).
    - Se puede agregar un contacto a un proveedor inactivo (`PATCH /api/compras/proveedores/[id]` sobre un inactivo → `200`).
14. **R14 · Intercompany sin excepción** (respuesta 3 de Javier).
    - «CD Intercompany JH», intercompany y sin contactos, bloquea igual que cualquier otro en las seis rutas «dentro» de §3.2.
15. **R15 · Una sola definición.**
    - `contacto_compras` de `ProveedorListadoApi`, de `ProveedorFichaApi`, de `CompraApi.proveedor` y del catálogo del importador, el `faltan: "contacto"` de la ficha y la guarda del servidor dan lo mismo para los seis proveedores de §5.0.
    - Prueba estática: fuera de `completitud.ts`, nadie compara `telefono` y `correo` para decidir esto.
16. **R16 · Plantilla.**
    - `PROVEEDORES` trae `PROVEEDOR`, `MONEDA HABITUAL` y `CONTACTO PARA COMPRAS` (Sí/No), y **ninguna** columna de teléfono o correo.
    - INSTRUCCIONES contiene el texto nuevo de PROVEEDOR y ya no dice «se crea al aplicar».
17. **R17 · Guarda en cada servicio de dentro** (estática y pura).
    - `confirmarCompra` (vía `planConfirmar`), `editarCompra`, `guardarLinea`, `quitarLinea` y `previsualizarImportacionCompras` llaman a `exigirContactoProveedor` o a `exigeContactoProveedor`, y esta consulta `compraExentaDeContacto` antes que nada.
    - Ningún servicio de las rutas `fuera` de `FRONTERA_CONTACTO` la llama.
    - `exigeContactoProveedor` tiene su tabla de verdad probada: operación × estado × etapa × exenta.
    - `contacto-proveedor.ts` está en `PUROS` (`tests/compras.independencia.test.ts:11`) y `exigirContactoProveedor` devuelve el descriptor `{ status, codigo, mensaje, detalle }`, no una respuesta HTTP.
18. **R18 · Pantalla.**
    - `DialogoContactoProveedor` monta `FormularioProveedor` con la ficha del `GET`; con `exigirContactoCompras`, «Guardar» lleva `aria-disabled` (no `disabled`) mientras ningún contacto sirva, y al guardar manda la ficha con los contactos y la `revision`.
    - Ningún componente de esta entrega lleva `target="_blank"` ni enlaza a `/compras/proveedores?proveedor=` para resolver el bloqueo.
    - Detalle de compra confirmada sin contacto: «Editar», «Quitar» y «+ Agregar línea» llevan `aria-disabled="true"` y `aria-describedby` al aviso, no llevan `disabled`, y el clic no abre el diálogo. «Editar cabecera» sí abre.
    - Editar cabecera: con el proveedor actual sin contacto, «Guardar» va con `aria-disabled`; al elegir «Proveedor Norte», se habilita.
    - Emitir OC: en el detalle el botón abre el diálogo (sin `aria-disabled`, con `aria-describedby` al aviso); dentro del diálogo, «Emitir OC» lleva `aria-disabled`; tras «Completar contacto», la OC escrita se conserva.
    - Nueva compra: con proveedor sin contacto, «Guardar compra» sigue habilitado.
    - Tono del aviso: `alerta` para el admin sobre una compra con OC; `aviso` para el comprador sobre la misma compra; `info` en una exenta, sin ningún `aria-disabled` por esta regla.
    - Al volver a la pestaña con un aviso visible, se hace una sola lectura del proveedor; si `contacto_compras` no cambió, no hay otra petición, y en el importador nunca se reenvía el archivo solo.
19. **R19 · Compras exentas** (respuesta 1 de Javier).
    - `compraExentaDeContacto` es verdadero con `created_at` un milisegundo antes del corte y falso en el corte y después, comparando instantes (un `created_at` en `Z` y el corte en `-05:00`).
    - Sobre una compra exenta con proveedor sin contacto, las rutas 1 a 5 de §3.2 pasan: emitir la OC, editar la cabecera (también cambiar a otro proveedor sin contacto) y agregar, editar o quitar líneas.
    - En el importador, una fila `nueva` que agrega a un borrador exento entra; una que crea una compra nueva del mismo proveedor se omite.
    - La constante es un ISO válido con zona y sin el marcador `__`.
    - `CompraApi.exenta_contacto` coincide con la función en las dos rutas de lectura.
20. **R20 · Resolver eligiendo.**
    - Con `resoluciones_proveedor = [{ nombre: "Proveedor Nrte", proveedor_id: <Proveedor Norte> }]`, las filas de «Proveedor Nrte» entran con ese proveedor.
    - Una resolución hacia un proveedor inactivo o que no existe → `resolucion_invalida`.
    - Una resolución hacia «Hilados Sin Contacto» → `proveedor_sin_contacto`.
    - Dos resoluciones para el mismo nombre (sin distinguir mayúsculas) → `400` del esquema.
21. **R21 · Crear con contacto.**
    - `POST /api/compras/proveedores` en modo `rapido` con `contacto` crea el proveedor y su contacto principal en una llamada a `guardar_proveedor`, y la ficha devuelta trae `contacto_compras: true`.
    - Un `contacto` con el teléfono vacío o de menos de 6 dígitos, o un correo sin formato → `400`, y no se crea nada.
    - Sin `contacto`, todo como hoy (08c R12).
    - Con un parecido y sin `confirmar_parecido` → `409 nombre_parecido`, también con `contacto`.
22. **R22 · Claves canónicas.**
    - Importar «Proveedor Nrte · PO-1 · 1» resuelto a «Proveedor Norte» y después el archivo corregido («Proveedor Norte · PO-1 · 1») da `igual`, no una línea nueva.
    - Las claves guardadas usan el nombre del proveedor elegido.
23. **R23 · El catálogo lleva el dato por un solo camino.**
    - `catalogoCaptura` y `estadoImportacion` devuelven el mismo `contacto_compras` para los seis proveedores de §5.0, los dos armados con el ayudante único de §2.3.
    - Prueba estática: en `servicio.ts` no queda otro `proveedores: … .map(` que arme proveedores del catálogo a mano.
    - El campo es obligatorio en el tipo (lo comprueba `npx tsc --noEmit`).

## 6. Criterios de aceptación / hito de prueba

### 6.1 Automático (antes de cada commit)

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- R1 a R23 en verde.
- **Las pruebas de Compras que ya existen siguen verdes** con los contactos de §5.0, sin cambiar lo que prueba cada una. Las únicas que cambian su expectativa son las que esperaban que el importador creara proveedores (§8).
- Sin cambios en `tests/api.guards.*`.
- Sin migración: `scripts/validar-migraciones-local.sh` no cambia.
- QA recorre §6.2 en local con datos sintéticos. `seguridad` (sonnet) revisa que el cuerpo del 409 y la hoja `PROVEEDORES` no saquen datos de contacto, y que `FRONTERA_CONTACTO` esté completa y bien clasificada. `pruebas` (haiku) entrega su informe.

### 6.2 Hito con Javier: sección **BE** de `docs/pruebas/cowork-checklist.md`

**El hito escribe en producción: todo lo que se crea va marcado y se limpia al final (paso 14).**

**Prerrequisitos.**

- La versión de esta ficha publicada, el admin A y el comprador C1.
- Un proveedor real sin contacto válido (el filtro del paso 2 sirve para encontrarlo).
- Una compra confirmada **anterior** a la publicación, de un proveedor sin contacto (para el paso 6b).
- **Aprobación SA:** a la fecha no hay ningún borrador en esa etapa. El paso 5 lleva el borrador **de prueba** del paso 4 hasta ahí. Los 4 borradores reales en Aprobación JPA son anteriores al corte y están exentos: sirven para ver la exención, no el bloqueo.
- Todo lo que se cree lleva **«PRUEBA 08K»** en la referencia (o en la nota de la compra, si no tiene referencia) y, el proveedor nuevo del paso 9, en su nombre.

1. **Versión.** El pie del menú dice `0.35.7 · Contactos`.
2. **Proveedores.** En Compras › Proveedores, el chip «Sin contacto para compras» cuenta los activos sin un contacto con teléfono y correo (unos 33 a la fecha). Con el chip activo, la lista se ordena por «Compras», de más a menos. Cada uno lleva el badge «Sin contacto para compras». Uno con contacto pero sin correo también aparece. Los que tenían contactos incompletos y figuraban «completos» ahora dicen «Ficha incompleta» (unos 3).
3. **Plantilla.** En Nueva compra › «Descargar plantilla», la hoja PROVEEDORES trae la columna CONTACTO PARA COMPRAS con Sí y No, sin teléfonos ni correos. INSTRUCCIONES dice que solo se importan proveedores con contacto y que el importador ya no crea proveedores.
4. **Nueva compra (C1).** Creo una compra «PRUEBA 08K» y elijo un proveedor sin contacto:
   - en la lista ya se ve «sin contacto completo»;
   - al elegirlo aparece el aviso bajo el selector;
   - guardo el borrador sin problema;
   - el detalle repite el aviso, en tono de aviso.
5. **Emitir OC (A).** Llevo ese borrador hasta «Aprobación SA» (proponer y aprobar solo avisan) y abro «Emitir OC»:
   - veo el aviso con el nombre del proveedor y el botón no emite;
   - escribo el número de OC;
   - pulso «Completar contacto»: se abre encima la ficha del proveedor, con el foco en Contactos; agrego un contacto real con teléfono y correo (y el país, si me lo pide) y guardo;
   - el aviso desaparece, **la OC que escribí sigue ahí** y emito.
6. **Editar con OC (A).** Le quito el teléfono a ese contacto (en Proveedores). En la compra que acabo de emitir:
   - «Editar», «Quitar» y «+ Agregar línea» se ven apagados y, al tocarlos, me llevan al aviso, que explica por qué;
   - «Editar cabecera» abre, pero su «Guardar» está apagado mientras el proveedor siga sin contacto;
   - completo el contacto desde el aviso (vuelvo a poner el teléfono) y edito una línea con motivo.
6b. **Compras de antes (A).** En la compra anterior a la publicación, de un proveedor sin contacto: veo un aviso informativo («anterior a la regla»), edito la cabecera con motivo y una línea sin que nada me frene. Deshago el cambio después.
7. **Cambiar el proveedor (A).** En la compra «PRUEBA 08K», con su proveedor otra vez sin teléfono, abro «Editar cabecera»: con el proveedor actual no puedo guardar; elijo uno que sí tiene contacto y guardo con motivo. Al revés, hacia uno sin contacto, «Guardar» se apaga y me dice por qué. Al final restauro el teléfono del contacto.
8. **La operación sigue (A y C1).** En la compra «PRUEBA 08K», con su proveedor sin contacto otra vez, puedo:
   - registrar un ingreso (y lo quito al final del paso);
   - asignarla a un embarque y cambiar la fecha de ese embarque;
   - reprogramar su llegada en Viajes y embarques;
   - cambiar su OC;
   - subirle una foto.
9. **Importar (C1 y A), en modo normal.** Importo un archivo con cuatro compras, todas con referencias «PRUEBA-08K-1» a «PRUEBA-08K-4»: una de un proveedor con contacto, una de un proveedor sin contacto, una con el nombre de un proveedor existente **mal escrito** y una con un proveedor que de verdad no existe («PRUEBA 08K Proveedor»):
   - la previsualización muestra «Proveedores por resolver» con tres tarjetas;
   - en el mal escrito, «¿Quisiste decir…?» me ofrece el correcto; lo elijo;
   - en el que no existe, «Crear» me pide nombre y un contacto con teléfono y correo; lo creo;
   - en el que no tiene contacto, «Completar contacto» me abre su ficha; completo un contacto real;
   - después de cada paso la previsualización se rehace sola **sin volver a elegir el archivo**, hasta que no queda nada por resolver;
   - aplico: entran las cuatro compras enteras **como borradores**, y en Proveedores solo aparece el que creé, con su contacto.
9b. **Sin duplicados.** Corrijo en el Excel el nombre mal escrito y lo **previsualizo**: esas líneas salen «iguales», no nuevas. No aplico.
10. **Carga inicial (A), solo previsualizar.** El mismo archivo con la casilla de carga inicial y un proveedor sin contacto: en la **vista previa**, sus filas salen omitidas por falta de contacto. **No aplico** (la carga inicial crea compras confirmadas).
11. **Formulario de proveedor.** Al dejar sin teléfono el único contacto válido de un proveedor con compras, el formulario me avisa antes de guardar, pero me deja guardar. Después, sus compras con OC creadas desde la publicación aparecen bloqueadas para editar. Restauro el teléfono.
12. **Lo de antes sigue igual.** Las compras con OC de proveedores sin contacto siguen en Compras › Flujo y en Huecos con las mismas cifras que antes de publicar.
13. **Celular, con la app instalada en el iPhone.** Pasos 4, 5 y 9:
    - los avisos, las tarjetas del importador y los diálogos caben y se tocan bien;
    - «Completar contacto» abre la ficha **dentro de la app**, a pantalla completa, sin saltar a Safari; al guardar, vuelvo a la misma pantalla y el aviso se recalcula solo.
14. **Limpieza (A).**
    - Cancelo la compra «PRUEBA 08K» de los pasos 4 a 8.
    - Desestimo los cuatro borradores «PRUEBA-08K-n» del paso 9.
    - Desactivo el proveedor «PRUEBA 08K Proveedor».
    - Compruebo que los contactos reales tocados en los pasos 6, 7 y 11 quedaron completos.

## 7. Fuera de alcance

| Queda fuera | Por qué | Cuándo |
|---|---|---|
| Trigger o chequeo en la base (§2.2, opciones B y C) | Desproporcionado: un solo camino de escritura y una carrera inofensiva | Si Javier pide garantía dura: `create or replace` de `confirmar_compra` con `for share` sobre el proveedor, con migración propia |
| Columna `compras.exenta_contacto` en lugar de la fecha de corte (§2.4) | Toca 75 compras en producción para lo mismo que la fecha de corte resuelve al leer | Si Javier quiere eximir compras concretas después de publicar |
| Bloquear la logística que cambia el mes de llegada (reprogramar, cambiar fechas de embarque, mover a paquete, pasar pendientes, cerrar llegadas) | No cambia qué se compró ni a quién; Javier pidió «cabecera y líneas» (§3.2, propuesta a de §9) | Si Javier lo pide |
| Exigir teléfono y correo al **crear** un proveedor o un contacto en general | El esquema los deja opcionales a propósito. El proveedor existe antes que su contacto, y el alta al vuelo solo pide el nombre | No previsto |
| Validar el teléfono más allá de 6 dígitos (prefijo, país, longitud máxima por país) | Basta con que esté escrito y no sea un relleno | Si lo pide |
| Recordar las resoluciones de nombres del importador entre importaciones (un «alias» de proveedor) | Javier pidió validar el tipeo, no aprender alias; la clave canónica (R22) evita duplicados | Si el mismo error se repite mucho |
| Filtro «proveedor sin contacto» en el Registro de compras y un pendiente en Inicio | El filtro de Proveedores, ordenado por «Compras», ya lleva a cada caso | Mejora menor si hace falta |
| Bloquear o avisar con correo a alguien | No pedido | — |
| Cargas por SQL directo en la base, fuera del servicio | No hay ninguna prevista. La planilla C2 de COTV **sí** pasa por el importador y queda bajo la regla (§0) | Si alguna vez hiciera falta, la carga se especifica con esta regla como requisito |
| Escritura del comprador sobre compras con OC | Sigue en M9a (decisión 237) | M9a |
| El Excel de la pantalla Proveedores | Ya es solo del admin (UX 12, decisión 510); esta ficha no lo toca | — |

## 8. Inventario de archivos

**`backend` (opus):**

- `src/lib/proveedores/completitud.ts`: `MIN_DIGITOS_TELEFONO`, `contactoSirveParaCompras` y `tieneContactoParaCompras`; `camposFaltantes` con el sentido nuevo de `contacto`.
- `src/lib/proveedores/{api,tipos-api}.ts`: `contacto_compras`.
- `src/lib/compras/contacto-proveedor.ts` (nuevo, puro, en `PUROS`): `CORTE_CONTACTO_PROVEEDOR`, `compraExentaDeContacto`, `exigeContactoProveedor`, `FRONTERA_CONTACTO`, `mensajeProveedorSinContacto`, `RechazoContactoProveedor` y `exigirContactoProveedor` (devuelve el descriptor).
- `src/lib/proveedores/{esquemas,servicio}.ts`: `contacto` opcional en `proveedorRapidoSchema` (teléfono con 6 dígitos o más) y su paso a `guardar_proveedor`.
- `src/lib/compras/agrupadores/esquemas.ts` y `src/lib/compras/esquemas.ts`: `resoluciones_proveedor` en los dos esquemas del importador.
- `src/lib/compras/tipos-api.ts`: código y textos; `CompraApi.proveedor.contacto_compras`; `VistaPreviaConfirmarApi.proveedor_sin_contacto`; `CodigoAvisoCaptura`, `MotivoOmisionCompra`, `ReporteImportacionComprasApi.proveedores_por_resolver` (`ProveedorPorResolverApi`) y `CompraApi.exenta_contacto`.
- `src/lib/compras/proveedores.ts`: `contacto_compras` obligatorio en el tipo del catálogo (`ProveedorParaCompras` si hace falta, §2.3).
- `src/lib/compras/consultas.ts`: contactos de los proveedores, embebidos o en una lectura.
- `src/lib/compras/servicio.ts`: el ayudante único de proveedores (`catalogoCaptura` y `estadoImportacion`), `leerCompra`, `listarCompras`, `crearCompra` (aviso), `editarCompra`, `guardarLinea`, `quitarLinea` y `planConfirmar`; arma el 409 desde el descriptor.
- `src/lib/compras/importar.ts`: resoluciones, claves canónicas, las tres omisiones, `proveedores_por_resolver` con `buscarParecidos`, exención por compra existente, y dejar de crear proveedores.
- Pruebas nuevas: las de §5.0.
- **Fixtures (§5.0):** contactos válidos en `tests/compras.fake-db.ts` (Norte y Feria Sur), `tests/agrupadores.fake-db.ts` (Taller Lima Centro), `tests/compras.fixture.ts` (`proveedoresEjemplo` y el caso 13 reescrito) y el teléfono de «Ana Prueba» en `tests/e1.fake-db.ts`; el ayudante `sembrarProveedoresSinContacto()`.
- **Pruebas que cambian su expectativa** (esperaban que el importador creara proveedores): `tests/compras.handlers.test.ts:1351`, `tests/compras.importar.test.ts:81, 89, 675-716` («Taller Nuevo») y `tests/m8.fixtures.test.ts:231`. Pasan a esperar `proveedores_a_crear = []` y la omisión `proveedor_no_registrado` con su entrada en `proveedores_por_resolver`, o se resuelven con `resoluciones_proveedor`.
- `tests/flujo.estatico.test.ts:227`: `proveedor_contactos` en `TABLAS`. `tests/compras.independencia.test.ts:11`: `contacto-proveedor` en `PUROS`.

**`frontend` (opus):**

- `src/components/compras/aviso-contacto-proveedor.tsx`, `vista-contacto-proveedor.ts` y `resolver-proveedores-importacion.tsx` (nuevos).
- `src/components/proveedores/dialogo-contacto-proveedor.tsx` y `dialogo-alta-proveedor.tsx` (nuevos; el primero monta `FormularioProveedor`; el segundo es el alta corta con contacto, opcional en Nueva compra y obligatorio en el importador).
- `src/components/proveedores/formulario-proveedor.tsx`: prop `exigirContactoCompras`.
- `src/components/compras/{nueva-compra,formulario-cabecera,detalle-compra,dialogo-confirmar-compra,dialogos-linea-compra,importar-compras,use-importar-compras,vista-importar,plantilla-compras}.ts(x)`.
- `src/components/proveedores/{selector-proveedor,contactos,detalle-proveedor,vista-proveedores}.ts(x)`.
- `src/app/(app)/compras/proveedores/proveedores-panel.tsx`: chip, orden por «Compras» con el chip y badge. **Encima de lo que UX 12 deja en este archivo.**
- Pruebas de pantalla: `tests/compras.pantalla.captura.test.ts`, `tests/compras.plantilla.test.ts` y `tests/proveedores.pantalla.render.test.ts` (ampliadas), con R9 (parte de pantalla), R16 y R18.

**`documentador`:**

- `docs/PLAN.md`: estado, versión y el conteo de compras antes y después del corte (§2.4, paso 3).
- `docs/CHANGELOG.md`, con el aviso de que unos 3 proveedores pasan a «Ficha incompleta».
- `docs/DECISIONES.md`: decisión 511.
- `docs/pruebas/cowork-checklist.md`: sección BE.
- `src/lib/version.ts`.

**Solapes (de mezcla, no de diseño):**

- UX 12 toca `proveedores-panel.tsx` y `src/lib/proveedores/reglas.ts`. Esta entrega se construye cuando UX 12 ya está en la rama principal.
- SEG 1 toca los guards. Esta entrega no cambia ninguno.
- `08l` (Necesidades de compra por IMI) va después y puede tocar Compras: se construye en serie, nunca en paralelo. Si suma rutas de escritura en `src/app/api/compras/**`, R11 la obliga a clasificarlas en `FRONTERA_CONTACTO`.

**Plan por tandas:**

- T1 `backend`: lo puro, `FRONTERA_CONTACTO` y los contratos primero, para que `frontend` arranque.
- T2 `frontend`.
- T3 `qa`.
- T4 `seguridad`.
- T5 `pruebas`.
- T6 `documentador`.

No hay tanda de `datos`: no hay migración.

## 9. Preguntas para Javier

Ninguna bloquea: si no hay respuesta, se construye con la propuesta. Lo ya respondido no se reabre (contacto = nombre, teléfono y correo; bloquear emitir, importar y editar cabecera y líneas; borrador libre; intercompany también; compras existentes exentas; en el importador, validar el tipeo y elegir o crear ahí mismo).

**Propuestas que se adoptan salvo que Javier diga otra cosa:**

- **a · La logística no cuenta como editar.** Reprogramar, cambiar la fecha de un embarque, mover a un paquete, pasar pendientes y cerrar llegadas cambian el mes de lo que llega, pero no se bloquean (§3.2). Su respuesta 4 («solo cabecera y líneas») ya apunta ahí; se deja escrito porque mueven cifras del flujo.
- **b · La carga inicial y las cargas futuras desde COTV también exigen contacto.** La planilla C2 entra por el importador (§0). Quien prepare una carga tiene que completar antes los contactos de esos proveedores, o resolverlos en la vista previa. Se avisa a quien la prepare antes de la próxima carga.
- **c · Teléfono con 6 dígitos o más.** Evita que un relleno («-», «0») desbloquee. Los 23 teléfonos cargados a la fecha lo cumplen. El correo ya lo valida la base.
- **d · Se publica con la excepción y el corte es el instante del push.** Una compra creada en los pocos minutos entre ese instante y el fin del despliegue queda sujeta a la regla aunque la hayan creado con la versión anterior. Solo puede ser un borrador y se resuelve al emitir su OC. La alternativa es correr el corte unas horas, a costa de eximir también algunas compras creadas ya con la regla.

**Abiertas, con su propuesta:**

1. **Alta de un proveedor desde el importador: ¿basta con el nombre y el contacto, o pedimos también el país?** El formulario completo pide el país; el alta rápida no. *Propuesta: nombre y contacto obligatorios, país opcional.* El proveedor queda con «Ficha incompleta» por el país, pero ya sirve para compras. La primera vez que alguien lo edite con el formulario completo (también desde «Completar contacto») tendrá que elegir el país.
2. **En Nueva compra, ¿ofrecemos el contacto opcional al crear un proveedor al vuelo?** No bloquea nada: solo evita el aviso más adelante. *Propuesta: sí, opcional.*

## 10. Decisión propuesta (se registra en `docs/DECISIONES.md` al construir)

**511 · Un proveedor sin un contacto con teléfono y correo no permite emitir la OC, importar ni editar compras con OC creadas desde la publicación** (pedido y respuestas de Javier del 2026-12-16; ficha cerrada con la revisión independiente del mismo día).

- **Compras exentas:** las que existían al publicar (`created_at` anterior a `CORTE_CONTACTO_PROVEEDOR`, el instante del push fijado en `src/lib/compras/contacto-proveedor.ts` y anotado en el commit de publicación). Se editan y emiten su OC como siempre. Sin migración ni escritura sobre las compras.
- **Qué cuenta:** un contacto activo de `proveedor_contactos` con nombre y correo no vacíos tras recortar espacios y un teléfono con 6 dígitos o más. Cualquiera, no hace falta que sea el principal. Una sola definición en `src/lib/proveedores/completitud.ts`.
- **Dónde bloquea** (409 `proveedor_sin_contacto`, con el `id` y el nombre del proveedor, sin datos de contacto):
  - `POST /api/compras/[id]/confirmar`, antes de guardar la OC del diálogo;
  - cabecera y líneas de una compra `confirmada` o `recibida`, mirando el proveedor que queda tras la edición;
  - en el importador, cada fila `nueva` (en los dos modos, en la carga inicial y en las planillas de COTV), que se omite en la previsualización y se vuelve a evaluar al aplicar.
- **Dónde no:** compras exentas, crear borradores, trabajar borradores en Negociación, etapas previas a la OC y correo a SA (solo avisan), cancelar, ingresos, OC, descripción, modelo, fotos, viajes, embarques, paquetes, aprobadores y proveedores. **Reprogramar, cambiar fecha de embarque, mover a paquete, pasar pendientes y cerrar llegadas cambian el mes de lo que llega, pero no se bloquean.**
- **Frontera exhaustiva:** `FRONTERA_CONTACTO` clasifica cada ruta de escritura de `src/app/api/compras/**` como dentro o fuera, con su motivo; una prueba recorre el árbol y falla ante una ruta sin clasificar.
- **Sin excepción para intercompany.**
- **El importador deja de crear proveedores por su cuenta.** Un nombre que no existe, o un proveedor sin contacto, se resuelve en la vista previa:
  - eligiendo uno de los parecidos (`buscarParecidos`) u otro activo;
  - creándolo ahí mismo con su contacto (alta rápida con `contacto`);
  - completando su contacto ahí mismo.

  Las claves se arman con el nombre del proveedor elegido. Matiza 08c §2.1 y la ficha 08 en lo de «`importar_compra` crea los suyos», y deja `proveedores_a_crear` siempre vacío.
- **`faltan: "contacto"`** pasa a significar «sin contacto con teléfono y correo»: una ficha completa siempre permite comprar.
- **Sin trigger ni migración:** el único camino de escritura es el servicio, y la carrera entre borrar un contacto y emitir deja el mismo estado que borrarlo después, que está permitido. Lo ya confirmado no se toca.
- **Avisos antes del bloqueo:** en Nueva compra, en el detalle, en Emitir OC, en el importador y en Proveedores (badge y filtro «Sin contacto para compras», ordenado por compras). Cada aviso tiene «Completar contacto», que abre el formulario completo del proveedor **en un diálogo sobre la misma pantalla**, en todos los anchos, sin perder lo escrito y sin salir de la app instalada. No hay enlace a otra pestaña.
- El alta rápida de proveedores (`POST /api/compras/proveedores`, modo `rapido`) acepta un `contacto` opcional; es obligatorio solo cuando se crea desde el importador.
- La hoja `PROVEEDORES` de la plantilla dice «CONTACTO PARA COMPRAS: Sí/No», sin teléfonos ni correos (respeta la 510).
- **Versión `0.35.7 · Contactos`**, con el hito BE. La ficha proponía una menor por la regla de la 491; se publicó como parche antes de SEG 1 (`0.36.0`), ver §11.
- *Descartado:*
  - bloquear al crear el borrador (no pedido);
  - aplicar la regla a las compras existentes (Javier las exime);
  - una columna `exenta_contacto` (toca 75 compras para lo mismo que resuelve la fecha de corte);
  - que el importador siga creando proveedores, o que solo rechace sin ofrecer resolver (Javier pidió validar el tipeo y poder crear o elegir ahí mismo);
  - un trigger o un chequeo en las funciones plpgsql (§2.2);
  - exigir teléfono y correo en el esquema del contacto (el proveedor existe antes que su contacto);
  - ocultar los botones en lugar de deshabilitarlos con explicación (el usuario no sabría por qué faltan);
  - poner teléfono y correo en la plantilla (choca con la 510);
  - abrir la ficha del proveedor en otra pestaña (saca de la app instalada en el iPhone);
  - bloquear la logística que cambia el mes de llegada.

## 11. Cambios respecto a la especificación (construcción, 2026-12-16)

Lo construido sigue la ficha salvo en estos puntos. Los de fondo están también en la decisión 511.

| Punto | Qué decía la ficha | Qué se construyó | Por qué |
|---|---|---|---|
| Versión | La siguiente menor libre (`0.36.0` o `0.37.0 · M8 k`) | **`0.35.7 · Contactos`**, parche, antes de SEG 1 | SEG 1 ya tenía la `0.36.0` anotada en sus migraciones `0059` y `0060`, aplicadas en producción. Publicar antes sin renumerarla obliga a un parche. Es una excepción consciente a la regla de la 491 |
| «Emitir OC» en el detalle (§4.3) | Bloqueado en el detalle, con `aria-disabled` | **Abre su diálogo y el bloqueo está dentro** (§4.4): aviso arriba y «Emitir OC» del diálogo con `aria-disabled`. En el detalle el botón solo cita el aviso con `aria-describedby` | Con el botón bloqueado afuera no se podía escribir la OC, completar el contacto y emitir sin perder lo escrito, que es justo el paso 5 del hito. Corregido tras QA |
| Resolución inválida en el importador (§3.4, paso 1) | La fila se omitía directamente con `resolucion_invalida` | La resolución se ignora y se busca el proveedor por nombre; `resolucion_invalida` solo si el nombre tampoco existe y la fila es `nueva` | Omitir de entrada dejaba fuera filas `igual` (que no escriben) y filas cuyo nombre ya existía con contacto. Corregido tras QA |
| `Modal` del kit (`src/components/ui/modal.tsx`) | «Un `Modal` (pantalla completa en el celular)», sin decir cómo | El `Modal` gana dos props: **`pantallaCompleta`** (pantalla completa en el celular, barra de botones fija abajo) y **`enPortal`** (se monta en `<body>`) | `enPortal` permite abrir la ficha del proveedor, que tiene su propio `<form>`, desde dentro de otro formulario (Emitir OC, Editar cabecera, el importador) sin anidar formularios. Los dos son opcionales y apagados por defecto: los demás diálogos no cambian |
| Badge «Ficha incompleta» (§4.8) | «Tono `aviso` o el actual» | Pasa de `alerta` a **`aviso`** en la lista, en la tarjeta del celular y en el detalle | El rojo queda para «Sin contacto para compras», que es lo que bloquea. Los demás faltantes (país, RUC, dirección) son informativos |
| Alta al vuelo en `SelectorProveedor` (§4.2) | «Crear «X»» abre un diálogo corto con contacto opcional | **El alta corta (`DialogoAltaProveedor`) reemplaza del todo al «Crear «X»» directo**: el selector ya no llama a la API; abre el diálogo con el nombre escrito (editable), el país opcional y el contacto. Los avisos de nombre repetido y de nombres parecidos («¿Es alguno de estos?») viven ahora en ese diálogo | Un solo camino de alta para Nueva compra, Editar cabecera y el importador (en este, con el contacto obligatorio) |
| Foco en el importador (§4.6) | No lo detallaba | Tras cada resolución el foco espera en un contenedor estable de la vista previa y pasa a la tarjeta siguiente o al resumen | Cada resolución rehace la vista previa y desmontaba el botón que tenía el foco. Corregido tras QA |
| Detalles menores | — | `Button` del kit se ve deshabilitado también con `aria-disabled="true"`. `BotonesImportar` acepta un rótulo para «Aplicar» («Aplicar · N filas quedan fuera por proveedores sin resolver»). La lectura al volver a la pestaña vive en `useRecomprobarContacto` | Piezas de apoyo, sin cambio de comportamiento fuera de esta entrega |

**Corte de la excepción (§2.4).** En el árbol construido, `CORTE_CONTACTO_PROVEEDOR` lleva un valor provisional. El valor definitivo es el instante del push de la `0.35.7`, en hora de Lima, y lo fija el agente principal en el commit de publicación junto con `APP_VERSION`. Después del despliegue, el conteo de compras anteriores y posteriores al corte se anota en `docs/PLAN.md` (§2.4, paso 3).

## 12. Para avisar al equipo

Javier avisa al planner, al comprador y al gerente de compras, y a quien prepare cargas desde COTV:

1. **El Excel de la pantalla Proveedores ya es solo del admin** (desde la `0.35.6 · UX 12`, decisión 510). Quien lo necesite se lo pide al admin. La lista y la ficha siguen mostrando los contactos a todos, y la plantilla de importar compras sigue trayendo la hoja `PROVEEDORES` (que ahora suma la columna `CONTACTO PARA COMPRAS`, sin teléfonos ni correos).
2. **Desde la `0.35.7 · Contactos`, el proveedor necesita un contacto completo (nombre, teléfono de 6 dígitos o más y correo) antes de emitir la OC, importar compras o editar la cabecera y las líneas de una compra con OC.** Crear un borrador sigue libre, y las compras que ya existían al publicar quedan exentas. Si falta, la pantalla lo avisa y «Completar contacto» abre la ficha del proveedor ahí mismo, sin perder lo escrito. Para ver a quién le falta: Compras › Proveedores › chip «Sin contacto para compras», ordenado por compras. Además, unos pocos proveedores que figuraban completos pasan a «Ficha incompleta»: no es un error, les falta teléfono o correo en sus contactos.
