# 08k · Contacto del proveedor obligatorio para cargar compras

> **Estado: especificación del `arquitecto` (opus) del 2026-12-16, ajustada el mismo día con las respuestas de Javier (sección «Respuestas de Javier (2026-12-16)»). Sin construir.** Falta incorporar la revisión independiente del `arquitecto-revisor`, que está en curso; después se cierra la ficha.
>
> - **Pedido de Javier (2026-12-16):** «Quiero que le pongas una regla, para que no se pueda cargar una compra si es que los datos de contacto de ese proveedor no están creados.»
> - **Sus respuestas del mismo día:**
>   - **Cuándo bloquea:** (a) al confirmar un borrador, que desde 08h es «Emitir OC»; (b) al importar compras desde Excel; (c) al editar compras ya confirmadas.
>   - **Qué no bloquea:** crear una compra nueva como borrador. Javier no lo marcó.
>   - **Qué cuenta como contacto creado:** un contacto del proveedor con teléfono y correo.
> - **Numeración fija (dada por el coordinador):** ficha `08k`, **decisión 511**, **hito BE** del checklist. No son de esta ficha: la 510 y la BD (UX 12, `0.35.6`), la 509 y la BC (SEG 1, `0.36.0`), ni la 512 en adelante, la BF y la ficha `08l` (Necesidades de compra por IMI).
> - **Sin migración y sin rutas nuevas.** Solo servicio, contratos aditivos (un campo opcional en el alta rápida de proveedores y otro en el cuerpo del importador) y pantallas (§2 y §3). La excepción de las compras ya creadas es una fecha de corte en el código, no una columna (§2.4).
> - **Versión propuesta: la siguiente menor libre al cerrar.** Se publica después de la `0.35.6 · UX 12`:
>   - si cierra después de SEG 1, toma la **`0.37.0 · M8 k`**;
>   - si cierra antes, toma la `0.36.0 · M8 k` y SEG 1 pasa a la `0.37.0` y lo anota en su cabecera.
>
>   Es menor y no parche por la regla de la decisión 491 (que matiza la 298): es una función nueva visible, con un bloqueo, avisos, un filtro y una columna nueva en la plantilla, aunque no lleve migración ni rutas. Commits `M8:`.
> - **Datos de producción (lectura del 2026-12-16):**
>   - de 54 proveedores activos, solo 21 tienen un contacto con teléfono y correo;
>   - hay 9 borradores y 66 compras confirmadas (34 de ellas de proveedores sin contacto). **Por decisión de Javier, todas las compras que existan al publicar quedan exentas** (§2.4): el día de la publicación no se bloquea ninguna compra existente.
>
>   La regla muerde desde la primera compra creada después. Por eso la ficha pone tanto peso en que el bloqueo **se resuelva sin salir de donde se está** (§4).
> - **Sin datos reales en el repo.** En las pruebas: «Proveedor Norte» (con contacto válido), «Taller Lima Centro» (sin contactos), «Feria Sur» (con un contacto sin correo) y «Textiles Delta Ltd.» (intercompany). Usuarios: admin A, planner P, comprador C1 y gerente de compras G.

## Respuestas de Javier (2026-12-16)

Javier respondió cuatro preguntas de la primera versión el mismo día. Lo que dijo y cómo cambia el diseño:

| # | Pregunta | Respuesta de Javier | Cómo queda el diseño |
|---|---|---|---|
| 1 | El primer día quedarían 34 compras confirmadas sin poder editarse y 9 borradores sin poder emitir la OC. ¿Cuándo publicar? | «Para las compras ya creadas sería una excepción.» | **Las compras que existen al publicar quedan exentas**: se editan y emiten su OC como hoy. La regla aplica a toda compra creada después (borrador nuevo que luego emite OC, confirmadas nuevas, importaciones nuevas). Se marca con una **fecha de corte** sobre `compras.created_at`, fija en el código, sin migración ni tocar las compras (§2.4, R19) |
| 2 | Un nombre de proveedor que no existe en el Excel hoy se crea solo, sin contacto. ¿Qué hacemos? | «Primero validar que no sea un error de tipeo, que dé la capacidad de elegir un proveedor de los ya creados o que en ese mismo momento se pueda crear al proveedor y registrar datos de contacto.» | La vista previa trae, por cada nombre que no existe, **los proveedores parecidos** (`buscarParecidos` de `src/lib/proveedores/parecidos.ts`) para elegir uno, o **crear ahí mismo** el proveedor con su contacto (nombre, teléfono y correo). Lo mismo para un proveedor que existe sin contacto: **completar su contacto ahí mismo** o elegir otro. Con eso la fila entra. **El importador ya no crea proveedores en silencio** (§3.4, §4.6, R8, R20 a R22) |
| 3 | ¿Los proveedores intercompany también necesitan contacto? | «Sí, también.» | Sin excepción para intercompany (R14) |
| 4 | Sobre una compra con OC, ¿cambiar la OC, la descripción, el modelo o las fotos cuenta como «editar»? | «No, solo cabecera y líneas.» | Como estaba: la OC, la descripción, el modelo y las fotos quedan libres (§3.2) |
| 5 | Lo demás (transmitido por el coordinador) | Sin cambios respecto de las propuestas | Crear borradores a mano no se bloquea; «Proponer» y las aprobaciones solo avisan; basta con que teléfono y correo estén escritos, sin validar formato; la carga inicial también se bloquea (salvo la excepción del punto 1, que no le aplica porque crea compras nuevas); las recibidas entran en «editar compras con OC» |

## 0. Punto de partida (verificado en el árbol el 2026-12-16)

| Pieza | Estado real |
|---|---|
| `proveedor_contactos` (`0039`) | `nombre` obligatorio (1–120); `telefono` (≤ 40) y `correo` (≤ 120, formato validado en zod) **opcionales**; hasta 20 por proveedor, uno principal como mucho. Se guardan con la ficha en `guardar_proveedor`, en una transacción |
| Completitud (`src/lib/proveedores/completitud.ts`) | `camposFaltantes` marca `contacto` cuando el proveedor **no tiene ningún** contacto, aunque el que tenga no traiga teléfono ni correo. `ProveedorListadoApi.completo` y el badge «Ficha incompleta» salen de ahí |
| Quién edita proveedores | Los cuatro roles crean y editan, también contactos (08c R16, decisiones 28 y 275). `editarProveedor` no mira `activo`: un proveedor inactivo también se edita. Desactivar es de `requirePlanner` |
| Confirmar = «Emitir OC» | `POST /api/compras/[id]/confirmar` (`requirePlanner`), desde «Aprobación SA» (08h). Si el cuerpo trae un `numero_oc` distinto del guardado, **lo guarda antes** con `editar_oc_compra` en otra transacción (desvío c de la `0054`). `?previsualizar=1` no escribe |
| «Nueva compra» | `POST /api/compras` (`requireUser`) crea **siempre** un borrador en Negociación (`crear_compra`, R1 de 08g). **No hay camino para guardar directo como confirmada**: la regla no toca la creación |
| Editar | `PATCH /api/compras/[id]` (cabecera), `POST /api/compras/[id]/lineas`, `PATCH` y `DELETE /api/compras/[id]/lineas/[lineaId]`. Con la compra confirmada o recibida: admin, planner y gerente, siempre con motivo (decisiones 237 y 240). En «Propuesta», «Aprobación JPA» y «Aprobación SA», `409 en_aprobacion` (08h) |
| Importador de compras | `POST /api/compras/importar` (`requireUser`; la carga inicial, solo admin con motivo, 08h). La previsualización omite filas con motivo. Al aplicar **se vuelve a previsualizar con el estado fresco** y se llama a `importar_compra` una vez por compra, todo o nada. Un nombre de proveedor que no existe va a `proveedores_a_crear` y `importar_compra` lo crea al aplicar (con `proveedor_nombre`) |
| Plantilla (`src/components/compras/plantilla-compras.ts`) | La hoja `PROVEEDORES` trae solo nombre y moneda habitual de los activos. INSTRUCCIONES dice «Si no está en la hoja PROVEEDORES, se crea al aplicar». Javier mantuvo esta hoja abierta a todos (UX 12 restringe al admin solo el Excel de la pantalla Proveedores) |
| Importador de agrupadores (`POST /api/compras/agrupadores/importar`) | **Solo crea** viajes, embarques y paquetes. No crea ni confirma compras ni toca su contenido: **fuera de la regla** |
| Errores de Compras | Todo conflicto de negocio responde **409** (`proveedor_inactivo`, `sin_reparto`, `en_aprobacion`…). El 422 solo se usa en `ventas/resolver.ts`. Con datos extra se usa `errorConDetalle` |
| Patrón de botón deshabilitado con explicación | `aria-disabled` en lugar de `disabled`, para que el botón siga enfocable. Ya se usa en `dialogo-correo-sa.tsx:165`, y `ResumenErrores` lo respeta (`resumen-errores.tsx:11`) |

## 1. Objetivo

Que ninguna compra entre al flujo con OC, ni se corrija después, sin que el proveedor tenga al menos una persona a quien llamar y escribir.

La regla bloquea en tres momentos: al emitir la OC de un borrador, al importar compras y al editar compras con OC. Solo vale para las compras creadas después de publicarla: las que ya existen quedan exentas. Antes de llegar al bloqueo, el sistema avisa en cada pantalla donde se elige o se ve el proveedor. Ese aviso deja completar el contacto ahí mismo, en un diálogo, y reintentar sin perder lo escrito. En el importador, un nombre que no existe se resuelve eligiendo un proveedor parecido o creándolo con su contacto, sin salir del importador.

## 2. Modelo de datos

**Ninguna tabla, columna, función SQL ni migración.** Las compras existentes no se tocan: sin migración de datos, sin backfill y sin borrar nada. La excepción de §2.4 se calcula al leer.

### 2.1 Qué es «contacto para compras»

Es una definición pura, en un solo lugar: `src/lib/proveedores/completitud.ts`.

```ts
/** Un contacto sirve para compras si tiene nombre, teléfono y correo, los tres no vacíos tras recortar espacios. */
export function contactoSirveParaCompras(c: { nombre: string | null; telefono: string | null; correo: string | null }): boolean;
/** Algún contacto del proveedor sirve (cualquiera, no hace falta que sea el principal). */
export function tieneContactoParaCompras(contactos: readonly { nombre: string | null; telefono: string | null; correo: string | null }[]): boolean;
```

- **No se exige que el contacto sea el principal.** Javier pidió «un contacto con teléfono y correo».
- **No se revalida el formato del correo ni del teléfono.** El formulario ya valida el correo al guardar (`contactoSchema`). Los datos que trajo la carga C1 de COTV pudieron entrar sin pasar por zod; Javier confirmó que basta con que estén escritos (respuesta 5).
- **`camposFaltantes` cambia de sentido para `contacto`.** Pasa a significar «no hay ningún contacto que sirva para compras», con la etiqueta «contacto con teléfono y correo». Así una ficha «completa» siempre permite comprar.
  - `faltanDeListado` (`vista-proveedores.ts:223`) usa la misma función.
  - Los otros faltantes (país, RUC, dirección) siguen siendo informativos y no bloquean nada.

### 2.2 Por qué no hay trigger ni chequeo en la base

Se evaluaron tres opciones:

| Opción | Qué sería | Veredicto |
|---|---|---|
| **A · En el servicio** (la elegida) | Una guarda `exigirContactoProveedor` en los cinco servicios de escritura de §3.2 y una omisión por fila en el importador | **Proporcionada.** Es el único camino de escritura: los handlers usan `supabaseAdmin()` y solo `.rpc(` (prueba estática `tests/flujo.estatico.test.ts`); RLS sin políticas y sin privilegios para `anon` ni `authenticated` (`0013`). Una prueba estática asegura que la guarda está en cada servicio de la lista |
| B · Dentro de las funciones plpgsql | `create or replace` de `confirmar_compra`, `editar_compra`, `guardar_linea`, `quitar_linea` e `importar_compra` con un `select … for share` sobre el proveedor y sus contactos | **Desproporcionada hoy.** Reescribe cinco funciones grandes que la `0049`, la `0050` y la `0054` reemplazaron hace dos semanas, con su humo y su ventana de aplicación, para cerrar una carrera inofensiva (abajo). También bloquearía las cargas que `datos` hace por función (C2 de 08c) |
| C · Trigger sobre `compras` o `compra_eventos` | Rechazar el paso a `confirmada` o cualquier evento de edición | **Incorrecta.** `compra_recalcular_estado` también pasa de `recibida` a `confirmada` al registrar o quitar ingresos, que son operaciones logísticas que no se bloquean. El trigger no distingue el porqué |

**La carrera que queda abierta es inofensiva.** Si alguien borra el último contacto válido justo mientras otro emite la OC, la OC puede salir con un proveedor que se quedó sin contacto un instante antes. El estado final es idéntico al de borrar el contacto un minuto **después** de emitir, y eso está permitido: lo confirmado no se toca (§5, R11).

La regla es de **momento** («al emitir, al editar o al importar, el proveedor tiene contacto»), no un invariante permanente. Si algún día Javier quiere la garantía dura, basta un `create or replace` de `confirmar_compra` sola, con `for share` sobre la fila del proveedor. Queda anotado en §7.

### 2.3 Lecturas que cambian (sin columnas nuevas)

- **`catalogoCaptura`** (`servicio.ts:1123`) y, por él, `estadoImportacion`: cada proveedor gana `contacto_compras: boolean`, calculado con `tieneContactoParaCompras` sobre sus contactos.
  - Hay dos formas de leerlos: embebidos en `leerProveedoresDb` (`compras/consultas.ts:156`, como hace `proveedores/consultas.ts:37`) o en una sola lectura de `proveedor_contactos (proveedor_id, nombre, telefono, correo)`. Lo elige `backend`.
  - `ProveedorRegistro` (`compras/proveedores.ts`) gana el campo.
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
| Migración | Ninguna | Una (la `0061` o la que siga a SEG 1) con `alter table` y un `update` de las 75 compras existentes, con `set_updated_at` apagado (como la `0054`) |
| Toca las compras existentes | No | Sí: 75 filas reescritas |
| Verificable | Una lectura de solo lectura: `select count(*) from compras where created_at < '<corte>'` da el total de compras que había al publicar. La constante se ve en el código y en el commit | Igual de verificable, pero con un `update` en producción de por medio |
| Riesgo | La ventana entre el instante del corte y el despliegue (abajo) | La ventana entre aplicar la migración y desplegar: las compras creadas en medio nacen con `false` |
| Para ampliar la excepción a otra compra concreta | No se puede sin cambiar el código | Se podría por función |

Las dos dejan una ventana; la fecha de corte la deja sin escribir en la base. Nadie pidió eximir compras concretas más adelante. Si Javier lo pidiera, la columna sería la forma (§7).

**Cómo se fija el corte al publicar** (lo hace el agente principal con el `documentador`, en el commit de publicación):

1. El valor de `CORTE_CONTACTO_PROVEEDOR` es **el instante del push** de la versión, en hora de Lima, redondeado al minuto siguiente. Va en el mismo commit que `APP_VERSION`.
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

| Código | HTTP | Cuerpo | Mensaje (`MENSAJE_ERROR_COMPRA` es el genérico; el servicio arma el texto con el nombre) |
|---|---|---|---|
| `proveedor_sin_contacto` | **409**, la convención de `ESTADO_HTTP_ERROR_COMPRA` para reglas de negocio | `errorConDetalle(mensaje, 409, "proveedor_sin_contacto", { proveedor: { id, nombre } })` | Al emitir la OC: «Proveedor Norte no tiene un contacto con teléfono y correo. Complétalo en Compras › Proveedores y vuelve a emitir la OC.» Al editar: «… Mientras falte, esta compra con OC no se puede editar. Complétalo en Compras › Proveedores y vuelve a intentarlo.» |

- **No se usa 422.** En Compras, un dato bien formado que choca con una regla da 409. Así lo hacen `proveedor_inactivo`, `sin_reparto` y `en_aprobacion`, y así lo trata la pantalla (`AlertaErrorCompra`).
- **El enlace no viaja.** La pantalla arma `/compras/proveedores?proveedor=<id>` con el `id`. Esa URL ya abre la ficha (UX 6, `proveedores-panel.tsx:52-58`).
- **Va en el tipo de error de Compras.** `CodigoErrorCompra`, `ESTADO_HTTP_ERROR_COMPRA` y `MENSAJE_ERROR_COMPRA` (`src/lib/compras/tipos-api.ts`) suman el código. Los textos con nombre se arman en una función pura nueva: `mensajeProveedorSinContacto(nombre, momento: "emitir_oc" | "editar")`.

### 3.2 Frontera: qué endpoints bloquean y cuáles no

La frontera la fija una función pura, `exigeContactoProveedor(operacion, estado)`, en el archivo nuevo `src/lib/compras/contacto-proveedor.ts`. Los servicios la consultan y las pantallas también: un solo lugar decide.

**Dentro (bloquean con `409 proveedor_sin_contacto`), siempre que la compra no esté exenta (§2.4):**

| # | Ruta y método | Servicio | Cuándo | Qué proveedor se mira |
|---|---|---|---|---|
| 1 | `POST /api/compras/[id]/confirmar` (sin `previsualizar`) | `confirmarCompra` → `planConfirmar` | Siempre: es el paso de borrador a OC emitida | El de la compra |
| 2 | `PATCH /api/compras/[id]` | `editarCompra` | Compra `confirmada` o `recibida` | **El que queda** después de la edición: `cuerpo.proveedor_id ?? compra.proveedor_id` (R4) |
| 3 | `POST /api/compras/[id]/lineas` | `guardarLinea` (alta) | Compra `confirmada` o `recibida` | El de la compra |
| 4 | `PATCH /api/compras/[id]/lineas/[lineaId]` | `guardarLinea` (edición) | Compra `confirmada` o `recibida` | El de la compra |
| 5 | `DELETE /api/compras/[id]/lineas/[lineaId]` | `quitarLinea` | Compra `confirmada` o `recibida` | El de la compra |
| 6 | `POST /api/compras/importar` (previsualizar y aplicar; normal y carga inicial) | `importarCompras` → `previsualizarImportacionCompras` | Cada fila `nueva` que crea una compra o agrega a una compra no exenta | El de la fila, o el que la persona eligió para ese nombre (§3.4). Un nombre sin resolver no entra |

**Fuera (no bloquean nunca por esta regla):**

| Ruta | Por qué no |
|---|---|
| `POST /api/compras` (Nueva compra, también la que abre «Comprar» desde Huecos) | Crea un borrador. Javier no marcó la creación. La respuesta suma el aviso `proveedor_sin_contacto` (§3.3) |
| Cabecera y líneas de un **borrador** en Negociación (rutas 2 a 5 con `estado = borrador`) | Mientras no haya OC, el borrador se trabaja libre. El bloqueo llega al emitir. En las otras tres etapas previas a la OC, el contenido ya está cerrado por `en_aprobacion` (08h) |
| `POST /api/compras/[id]/etapa` (proponer, aprobar JPA y SA, devolver, desestimar) y las dos rutas de `correo-sa` | No es emitir la OC. El detalle muestra el aviso desde Negociación, para que nadie descubra el problema recién en «Aprobación SA». Javier confirmó que aquí solo se avisa (respuesta 5) |
| `POST /api/compras/[id]/cancelar` | Cancelar reduce compromiso: tiene que poderse siempre |
| `POST /api/compras/[id]/recibir` y `DELETE …/recepciones/[recepcionId]` | Operación logística diaria |
| `PUT /api/compras/[id]/oc` | Administrativo, no sube la `revision` ni cambia el contenido. Confirmado por Javier (respuesta 4) |
| `PATCH …/lineas/[lineaId]/ficha` (descripción y modelo) y las rutas de fotos | No cambian cifras ni la `revision` (decisión 88). Confirmado por Javier (respuesta 4) |
| Viajes, embarques y paquetes: `viajes/[id]/compras`, `embarques/[id]/{asignar,quitar,fecha,fechas,estado,paquete,paquetes,pasar-pendientes,validacion}`, `paquetes/[id]/{estado,ingreso,mover}` | Logística: asignar, mover, reprogramar o validar no cambia lo comprado |
| `llegadas/cerrar`, `llegadas/reprogramar`, `llegadas/cierres/[id]/deshacer` | Cierres y reprogramaciones de ingreso (08e) |
| `POST /api/compras/agrupadores/importar` | Solo crea agrupadores. No toca compras |
| Rutas de `/api/compras/proveedores/**` | Es la salida del bloqueo: completar el contacto o crear el proveedor con su contacto |
| Cualquier ruta sobre una compra **exenta** (§2.4) | Respuesta 1 de Javier |

### 3.3 Contratos que crecen (aditivos)

| Tipo | Campo nuevo | Quién lo llena |
|---|---|---|
| `ProveedorListadoApi` y `ProveedorFichaApi` (`src/lib/proveedores/tipos-api.ts`) | `contacto_compras: boolean` | `src/lib/proveedores/api.ts`, junto a `completo`, con `tieneContactoParaCompras` |
| `CompraApi` | `exenta_contacto: boolean` | `leerCompra` y `listarCompras`, con `compraExentaDeContacto(created_at)`. Es puro, sin lectura extra |
| `CompraApi.proveedor` (`compras/tipos-api.ts:374`) | `contacto_compras: boolean` | `leerCompra`. En `listarCompras`, solo si sale sin una lectura extra por compra (una sola lectura de contactos para todos los proveedores de la página); si no, la lista lo manda en `false`/omitido y solo el detalle lo usa. Lo decide `backend` y lo anota |
| `VistaPreviaConfirmarApi` | `proveedor_sin_contacto: { id: string; nombre: string } \| null` | `planConfirmar`. La vista previa **no falla** por esto: lo informa, como `sin_aprobacion` y `oc_requerida` |
| `CodigoAvisoCaptura` | `"proveedor_sin_contacto"` | `crearCompra`, cuando el proveedor elegido no tiene contacto: «La compra quedó en borrador. Proveedor Norte no tiene un contacto con teléfono y correo: complétalo antes de emitir la OC.» |
| `MotivoOmisionCompra` | `"proveedor_sin_contacto"`, `"proveedor_no_registrado"` y `"resolucion_invalida"` | El importador (§3.4) |
| `ReporteImportacionComprasApi` | `proveedores_por_resolver: ProveedorPorResolverApi[]` | El importador: una entrada por **nombre del archivo** que no entra, con lo necesario para resolverlo en la pantalla (§3.4) |
| Cuerpo de `POST /api/compras/importar` (`importarComprasSchema` y `importarComprasConAgrupadoresSchema`) | `resoluciones_proveedor?: { nombre: string (1–120); proveedor_id: uuid }[]` (≤ 200, nombres sin repetir sobre `claveProveedor`) | La pantalla, con lo que eligió o creó la persona (§3.4) |
| `proveedorRapidoSchema` (`src/lib/proveedores/esquemas.ts:116`, alta al vuelo de `POST /api/compras/proveedores`) | `contacto?: { nombre: 1–120; telefono: 1–40; correo: email ≤ 120 }`, estricto, los tres obligatorios si viene | `crearProveedor` (`proveedores/servicio.ts:205`): hoy manda `contactos = []`; con `contacto`, manda ese contacto como principal a `guardar_proveedor`, en la misma transacción que la ficha. El aviso de parecidos (`409 nombre_parecido`) no cambia |

```ts
type ProveedorPorResolverApi = {
  nombre: string;                       // tal como viene en el archivo (la primera fila con ese nombre)
  filas: number;                        // filas `nueva` que esperan esta resolución
  motivo: "no_registrado" | "sin_contacto";
  proveedor: { id: string; nombre: string } | null;   // el que existe (sin_contacto) o el elegido sin contacto; null si no existe
  parecidos: { id: string; nombre: string; similitud: number; motivo: "misma_razon_social" | "similar"; contacto_compras: boolean }[]; // hasta 3, solo activos
};
```

`proveedores_a_crear` **se conserva en el tipo y siempre viene vacío** (§3.4), para no romper clientes ni fixtures. La pantalla deja de mostrar ese bloque.

### 3.4 Importador: qué cambia (con la respuesta 2 de Javier)

**Principio:** el importador **nunca** crea un proveedor por su cuenta. Un nombre que no existe, o un proveedor sin contacto, se resuelve en la vista previa: eligiendo un proveedor que ya existe, creándolo con su contacto o completando su contacto. Después la fila entra.

**Paso 1 · Resolver el proveedor de cada fila** (en `procesarFila`, hoy `buscarProveedor` en la línea 1143):

1. Si el cuerpo trae una resolución para ese nombre (`resoluciones_proveedor`, comparando con `claveProveedor`), el proveedor de la fila es el elegido.
   - El elegido tiene que existir y estar activo. Si no, la fila se omite con `resolucion_invalida` («El proveedor elegido para "Proveedor Nrte" ya no existe o está inactivo: vuelve a elegirlo.»).
2. Si no hay resolución, se busca como hoy por nombre exacto (sin distinguir mayúsculas ni espacios en los bordes).
3. **Claves canónicas.** Cuando el proveedor sale de una resolución, la clave de la compra y la de la línea (`claveCompraImportacion` y `claveImportacion`, líneas 1150 y 1151) se arman con el **nombre del proveedor elegido**, no con el texto del archivo.
   - Así, «Proveedor Nrte» resuelto a «Proveedor Norte» produce las mismas claves que el archivo corregido.
   - Reimportar después el archivo bien escrito da `igual`, no líneas duplicadas (R22).
   - Hoy ya pasa lo mismo con el nombre exacto, porque `buscarProveedor` no distingue mayúsculas.

**Paso 2 · Decidir si la fila entra** (después de clasificarla, hoy línea 648, y solo si es `nueva`):

1. **Nombre sin proveedor** (no existe y no hay resolución) → se omite con `proveedor_no_registrado`. El nombre entra en `proveedores_por_resolver` con `motivo: "no_registrado"` y hasta tres parecidos (`buscarParecidos(nombre, activos)` de `parecidos.ts`, umbral 0,7, cada uno con su `contacto_compras`).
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
| Proveedor que existe sin contacto | Igual → resolución `nombre → id` del otro | — | `GET /api/compras/proveedores/[id]` y después `PATCH` con la ficha completa, sus contactos y la `revision` (el contrato de 08c: `guardar_proveedor` reemplaza los contactos en una transacción). `409 proveedor_cambio` → «Otra persona cambió este proveedor: vuelve a abrirlo». Sin resolución: el nombre ya es suyo |

Después de cada resolución, la pantalla **vuelve a previsualizar sola**, con el mismo archivo mapeado y la lista de resoluciones. Las resoluciones viven en la memoria del importador mientras dure esa importación. Entran en la firma de la previsualización (`use-importar-compras.ts:87`): cambiarlas obliga a previsualizar de nuevo antes de aplicar.

**Quién puede:** los cuatro roles crean y editan proveedores (decisiones 28 y 275), así que cualquiera que importa puede resolver. El proveedor creado desde el importador nace sin intercompany (el comprador no puede marcarlo, 08c R16); el planner lo marca después si hace falta.

**El importador deja de crear proveedores.** El plan nunca lleva `proveedor_es_nuevo = true` ni `proveedor_nombre`. `importar_compra` conserva su firma y su capacidad de crear (sin migración), pero el servicio ya no la usa. Matiza 08c §2.1 y la ficha 08 en lo de «`importar_compra` crea los suyos».

**Consecuencias, todas deseadas:**

- **Sin compras a medias.** Todas las filas de una compra comparten nombre de proveedor y, por lo tanto, resolución. Una compra entra entera o no entra.
- Las filas `igual` no se omiten: no escriben nada. Tampoco las columnas OC, VIAJE, EMBARQUE y PAQUETE de filas `igual`, que están en la frontera «fuera».
- **Aplicar vuelve a evaluar.** `modo = aplicar` repite la previsualización con el estado fresco y las mismas resoluciones (`servicio.ts:1269-1282`). Si alguien borró un contacto o desactivó el proveedor elegido entre la vista previa y «Aplicar», esas filas salen omitidas en el reporte de lo aplicado, nunca a medias (R9).
- **Vale en los dos modos y para los cuatro roles:** importador normal (borradores) y carga inicial (admin), salvo las filas que agregan a una compra exenta (§2.4).

### 3.5 Orden de las comprobaciones en cada servicio

Primero van las que ya existen. Así, un comprador que intenta editar una compra con OC sigue recibiendo `403 solo_borrador_propio` y no un aviso de contacto que no puede usar.

| Servicio | Orden |
|---|---|
| `planConfirmar` (emitir) | `sin_permiso` → 404 → `no_editable` → `compra_cambio` → `ya_confirmada` → `sin_aprobacion` → `oc_requerida` → `sin_lineas` → **`proveedor_sin_contacto`** (si no está exenta) → `sin_reparto` → exceso. **Antes de guardar la OC** del diálogo: si no, quedaría una OC guardada sin emitir (desvío c de la `0054`) |
| `editarCompra` | `validarAcceso` (403, 404, `no_editable`, `compra_cambio`, `en_aprobacion`) → proveedor destino `proveedor_inexistente` / `proveedor_inactivo` → **`proveedor_sin_contacto`** (solo con OC, no exenta, sobre el proveedor que queda) → `cambiosDeCabecera` → `motivo_requerido` |
| `guardarLinea`, `quitarLinea` | `validarAcceso` → pertenencia y `linea_inactiva` → **`proveedor_sin_contacto`** (solo con OC y no exenta) → validaciones de la línea → `motivo_requerido` |

### 3.6 Guardas de rol

No cambian. `confirmar` sigue con `requirePlanner`; las otras cuatro, con `requireUser` y `puedeEditarCompra`; el importador, con `requireUser` y `puedeImportar`; el alta y la edición de proveedores, con `requireUser`. `tests/api.guards.*` no cambian.

## 4. Pantallas

**Principio:** el bloqueo nunca debe ser la primera noticia. Donde se ve el proveedor, se ve si le falta el contacto, con un botón para completarlo ahí mismo sin perder lo escrito.

### 4.1 Componentes comunes: aviso y diálogo de contacto

**`DialogoContactoProveedor`** (`src/components/proveedores/dialogo-contacto-proveedor.tsx`, nuevo). Es la forma principal de resolver el bloqueo, **sin salir de la pantalla**:

- Un `Modal` (pantalla completa en el celular) con el título «Contacto de Proveedor Norte para compras».
- Carga la ficha (`GET /api/compras/proveedores/[id]`) y muestra **solo el bloque de contactos**, con el componente que ya existe (`src/components/proveedores/contactos.tsx`).
  - Si no hay contactos, abre con una fila vacía.
  - Marca «falta teléfono» y «falta correo» en los que no sirven.
- Texto de ayuda: «Al menos un contacto necesita nombre, teléfono y correo.»
- «Guardar» (patrón de errores de UX 10, decisión 498) hace el `PATCH` con la ficha tal como se leyó, más los contactos editados y la `revision`. Las validaciones son las del formulario de proveedor.
- **Solo habilita «Guardar»** si al menos un contacto queda con nombre, teléfono y correo (`tieneContactoParaCompras`). Así el diálogo no se cierra con el problema sin resolver.
- Al guardar, devuelve la ficha nueva a quien lo abrió, que reintenta o recalcula (cada pantalla, abajo).
- `409 proveedor_cambio` → «Otra persona cambió este proveedor mientras lo editabas: vuelve a abrirlo.», con [Volver a abrir].
- El resto de la ficha (país, RUC, dirección…) no se toca. Para eso, el enlace secundario del aviso.

**`AvisoContactoProveedor`** (`src/components/compras/aviso-contacto-proveedor.tsx`, nuevo, con sus textos puros en `src/components/compras/vista-contacto-proveedor.ts`):

- Un `Alert` de tono `aviso` en los momentos que no bloquean, de tono `alerta` en los que sí y de tono `info` en las compras exentas (§2.4).
- El texto lleva el **nombre del proveedor** y lo que pasa mientras falte («no se podrá emitir la OC», «esta compra con OC no se puede editar», «estas filas no se importan»).
- **[Completar contacto]**, el botón principal: abre `DialogoContactoProveedor`. Al guardar, la pantalla recarga su dato, el aviso desaparece y el foco pasa al control que estaba bloqueado.
- **[Abrir la ficha completa]**, el enlace secundario: `EnlaceBoton` variante `suave` a `/compras/proveedores?proveedor=<id>`, con `target="_blank"` y `rel="noopener"`, «(se abre en otra pestaña)» en `sr-only` y el ↗ `aria-hidden`. Si se usa, al volver el foco a la pestaña (`visibilitychange`) la pantalla recomprueba sola, con una sola petición y solo si hay un aviso visible.
- Lleva `id` para que los botones bloqueados lo citen con `aria-describedby`.

### 4.2 Nueva compra (`nueva-compra.tsx`, `formulario-cabecera.tsx`)

| Rol | Qué ve | Bloquea |
|---|---|---|
| Los cuatro | Al elegir en `SelectorProveedor` un proveedor sin contacto (o crear uno al vuelo, que nace sin contactos), aparece bajo el selector el aviso de tono `aviso`: «Proveedor Norte no tiene un contacto con teléfono y correo. Puedes guardar el borrador, pero su OC no se podrá emitir hasta completarlo.» | **No.** «Guardar compra» sigue habilitado |

- El dato sale de `contacto_compras` de `GET /api/compras/proveedores?activos=1`, que la captura ya lee (`useProveedoresActivos`). `ProveedorCaptura` (`formulario-cabecera.tsx:29`, hoy `id`, `nombre` y `moneda`) gana `contacto_compras`, y `use-catalogo-captura.ts:45` lo copia. Al guardar en «Completar contacto», o al volver de la otra pestaña, se llama a `recargarProveedores` (`use-catalogo-captura.ts:59`). Sin peticiones nuevas.
- La respuesta del alta trae el aviso `proveedor_sin_contacto` y el detalle lo muestra igual que los demás avisos.
- **Alta al vuelo con contacto.** En `SelectorProveedor`, «Crear «X»» abre ahora un diálogo corto con el nombre, el país (opcional) y **un contacto opcional** (nombre, teléfono y correo). Es el mismo diálogo que usa el importador (§4.6), pero allí el contacto es obligatorio. Si se llena, el proveedor nace listo para compras y no aparece el aviso. Si no, nace como hoy y aparece el aviso. Se manda en modo `rapido` con `contacto` (§3.3).
- En las opciones del autocompletado, un proveedor sin contacto lleva la marca «sin contacto completo» en texto pequeño, también para el lector de pantalla. Avisa antes de elegirlo, sin ocultarlo.

### 4.3 Detalle de la compra (`detalle-compra.tsx`)

**Aviso arriba del detalle** (componente de §4.1), si `compra.proveedor.contacto_compras = false`:

| Estado o etapa de la compra | Tono y texto |
|---|---|
| Borrador en Negociación, Propuesta o Aprobación JPA | `aviso`: «Proveedor Norte no tiene un contacto con teléfono y correo. Complétalo antes de llegar a "Emitir OC": sin él, la OC no se emite.» |
| Borrador en Aprobación SA | `alerta`: «… La OC no se puede emitir hasta completarlo.» |
| `confirmada` o `recibida` | `alerta`: «… Mientras falte, esta compra no se puede editar. Sus llegadas, ingresos, embarques y cancelación siguen funcionando.» |
| Compra **exenta** (§2.4), en cualquier estado salvo cancelada | `info`: «Esta compra es anterior a la regla del contacto obligatorio y no se bloquea. Igual conviene completar el contacto de Proveedor Norte.» Nada se bloquea |
| `cancelada` o desestimada | Sin aviso |

**Botones bloqueados** (solo para quien los vería según `compra.puede`; el comprador sin permiso sigue sin verlos):

- En una compra con OC: «Editar cabecera», «Editar» y «Quitar» de cada línea, y «+ Agregar línea».
- En Aprobación SA: «Emitir OC».
- Cómo se bloquean:
  - van con `aria-disabled="true"` (no con `disabled`, para que sigan enfocables), con el aspecto de deshabilitado del kit y con `aria-describedby` al texto del aviso;
  - el clic no abre el diálogo: lleva el foco al aviso y lo trae a la vista (`traerALaVista`);
  - en escritorio, además, `title` con el mismo texto.

  Es el patrón de `dialogo-correo-sa.tsx:165`, ya reconocido por `ResumenErrores` (UX 10, §4.11).
- **Cómo se calcula:** `compra.puede` **no cambia** (sigue diciendo lo que el rol y el estado permiten). La pantalla combina `puede` con `proveedor.contacto_compras` y `exigeContactoProveedor` (§3.2). Así, completar el contacto desbloquea sin otra regla de permisos.
- Después de «Completar contacto» (o al volver de la otra pestaña), la pantalla recarga la compra (`useCompra().recargar`).
- `compra.exenta_contacto = true` → nada se bloquea (la función pura lo mira primero).

### 4.4 Emitir OC (`dialogo-confirmar-compra.tsx`)

- Si la vista previa trae `proveedor_sin_contacto`:
  - el diálogo muestra el aviso de tono `alerta` arriba;
  - «Emitir OC» queda con `aria-disabled` y `aria-describedby` al aviso;
  - el campo de OC y la justificación del exceso siguen editables.
- **[Completar contacto]** abre `DialogoContactoProveedor` encima. Al guardar, se vuelve a pedir la vista previa **sin cerrar el diálogo de Emitir OC**: la OC escrita y la justificación se conservan (viven en el estado del diálogo).
- Si de todas formas llega `409 proveedor_sin_contacto` (carrera), el diálogo pasa a ese mismo estado con el `proveedor` del cuerpo. Es igual que hoy con `sin_reparto` (`vistaConRechazo`, línea 106).

### 4.5 Editar cabecera, línea y quitar línea (diálogos sobre una compra con OC)

- No se abren mientras falte el contacto (§4.3).
- Si el `409` llega igual (carrera: el contacto se borró con el diálogo abierto), el diálogo **no se cierra**:
  - muestra el aviso dentro, encima de la barra de botones (UX 10: un solo lugar de errores);
  - conserva todo lo escrito, incluido el motivo;
  - «Guardar» se reintenta tras «Completar contacto».
- **Editar cabecera, cambio de proveedor:**
  - un proveedor destino sin contacto muestra el aviso bajo el selector y bloquea «Guardar» con `aria-disabled`;
  - si el proveedor actual no tiene contacto, pero se elige uno que sí, el diálogo **sí se abre** desde el aviso del detalle con el enlace «Cambiar de proveedor». Solo esa edición pasa (R4). Detalle de construcción: en una compra con OC bloqueada, «Editar cabecera» se habilita solo para cambiar el proveedor.

### 4.6 Importador (`importar-compras.tsx`, `use-importar-compras.ts`, `vista-importar.ts`, y el nuevo `resolver-proveedores-importacion.tsx`)

En el paso de previsualización, antes de la tabla de omitidas, un bloque **«Proveedores por resolver»** (tono `alerta`; «Hay 3 proveedores por resolver: sus 18 filas no se importan todavía»). Va una tarjeta por cada entrada de `proveedores_por_resolver`.

**Nombre que no existe** («"Proveedor Nrte" no existe en Proveedores · 12 filas»):

- **«¿Quisiste decir…?»**: los parecidos como opciones (radio), con «sin contacto» marcado en los que no sirven para compras: «Proveedor Norte (mismo nombre sin la razón social)», «Proveedor Norte SAC (0,83)». [Usar este].
  - Si el elegido no tiene contacto, la tarjeta pasa al caso «sin contacto» de abajo, para completarlo.
- **«Elegir otro proveedor…»**: `SelectorProveedor` sin la opción «Crear», sobre los activos.
- **«Crear "Proveedor Nrte"»**: el diálogo corto de alta con el nombre (prellenado y editable, para corregir el tipeo), el país (opcional) y el **contacto obligatorio** (nombre, teléfono y correo). Si la API avisa de parecidos, pregunta «¿Es alguno de estos?» antes de crear, como el alta al vuelo de 08c.

**Proveedor que existe sin contacto** («Feria Sur no tiene un contacto con teléfono y correo · 4 filas»):

- **[Completar contacto]**: `DialogoContactoProveedor` (§4.1).
- **«Usar otro proveedor…»**: con los parecidos y `SelectorProveedor`, como arriba.

**Después de cada resolución:**

- La tarjeta dice «Se usará Proveedor Norte», con [Cambiar].
- El importador **vuelve a previsualizar solo** con el archivo que ya está cargado y mapeado (`archivo` y `mapeo` siguen en el estado del hook) y con la lista de resoluciones. Sin volver a elegir el archivo.
- El conteo baja. Cuando no queda nada por resolver, el bloque dice «Todos los proveedores están resueltos».

**«Aplicar»** sigue habilitado aunque queden proveedores por resolver: esas filas simplemente no entran, como cualquier otra omisión de hoy. El botón dice cuántas filas quedan fuera por esto («Aplicar · 18 filas quedan fuera por proveedores sin resolver»).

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

### 4.8 Proveedores (`proveedores-panel.tsx`, `vista-proveedores.ts`, `detalle-proveedor.tsx`, `contactos.tsx`, `formulario-proveedor.tsx`)

- **Lista:**
  - nuevo badge **«Sin contacto para compras»** (tono `alerta`), aparte de «Ficha incompleta» (tono `aviso` o el actual). Con el cambio de §2.1, un proveedor sin contacto válido tiene los dos;
  - en el celular, el badge va en la tarjeta.
- **Filtro nuevo «Sin contacto para compras (N)»:** chip junto a «Intercompany» en `FiltrosProveedores`, en memoria como los demás filtros de la lista (UX 6). Cuenta los proveedores **del estado elegido** (activos por defecto).
  - Con él, Javier ve de un vistazo los 33 activos que faltan, y la columna «Compras» dice cuántas compras vivas tiene cada uno.
  - Lo ven los cuatro roles. El botón Excel sigue siendo solo del admin (UX 12).
- **Detalle:** junto a «Ficha incompleta», el badge y una línea «Para cargar compras falta un contacto con teléfono y correo.» con [Editar].
- **Formulario, bloque Contactos:**
  - texto de ayuda fijo: «Para emitir OC, importar o editar compras de este proveedor, al menos un contacto necesita teléfono y correo.»;
  - si al guardar no queda ningún contacto válido y el proveedor tiene compras vivas (`compras > 0`), un `Alert` de tono `aviso` **antes** de guardar: «Este proveedor tiene 4 compras vivas: sin un contacto con teléfono y correo, las creadas desde la regla no se podrán editar si tienen OC ni emitir si no la tienen.»
  - **No bloquea guardar.** Teléfono y correo siguen opcionales en el esquema: un proveedor puede existir sin ellos y solo no sirve para compras.
- **Al guardar con éxito desde la pestaña abierta por el enlace secundario,** el mensaje dice «Contacto completo: ya puedes volver a la otra pestaña», si `contacto_compras` pasó de falso a verdadero.

### 4.9 Celular

Todos los avisos caben a 390 px. Los dos botones del aviso van uno debajo del otro, con 44 px. El chip del filtro entra en la fila de chips con desplazamiento, como los demás.

## 5. Reglas de negocio (cada una con su prueba en vitest)

Archivos de prueba previstos: `tests/proveedores.contacto-compras.test.ts` (puras), `tests/compras.contacto-proveedor.test.ts` (frontera y mensajes), `tests/compras.contacto-proveedor.handlers.test.ts` (handlers con `tests/compras.fake-db.ts`), `tests/compras.importar.contacto.test.ts`, `tests/compras.plantilla.test.ts` (ampliada), `tests/compras.contacto-proveedor.estatico.test.ts` y las pruebas de pantalla de §8.

1. **R1 · Contacto para compras.**
   - `contactoSirveParaCompras` es verdadero solo con nombre, teléfono y correo no vacíos tras `trim`.
   - Casos falsos: `telefono: "  "`, `correo: null`, `correo: ""`.
   - `tieneContactoParaCompras` es verdadero si **alguno** sirve, sea principal o no; es falso con lista vacía.
   - «Feria Sur», con un contacto sin correo, es falso.
2. **R2 · Emitir la OC bloquea.**
   - Con el proveedor sin contacto y la compra creada después del corte, `POST …/confirmar` → `409 proveedor_sin_contacto` con `proveedor { id, nombre }`. La compra sigue en borrador, con la misma `revision` y sin evento nuevo.
   - **Sin OC guardada:** con un `numero_oc` nuevo en el cuerpo, `editar_oc_compra` **no se llama** (fake DB).
   - `?previsualizar=1` responde `200` con `proveedor_sin_contacto` lleno. Con contacto válido, viene `null` y la emisión sigue como hoy.
3. **R3 · Editar una compra con OC bloquea.**
   - Con la compra `confirmada` (y otra `recibida`), creadas después del corte, y el proveedor sin contacto, las rutas 2 a 5 de §3.2 → `409 proveedor_sin_contacto`, sin llamar a la función.
   - Las mismas rutas sobre un **borrador en Negociación** del mismo proveedor pasan.
4. **R4 · Se mira el proveedor que queda.**
   - Compra confirmada de «Proveedor Norte» (con contacto): cambiarla a «Taller Lima Centro» (sin contacto) → `409`.
   - Compra confirmada de «Taller Lima Centro»: cambiarla a «Proveedor Norte» con motivo → `200`. Es la salida para una compra cargada con el proveedor equivocado.
   - En el mismo cambio hacia un proveedor inactivo, manda `proveedor_inactivo`.
5. **R5 · La logística no se frena.**
   - Con una compra confirmada de proveedor sin contacto pasan: recibir, quitar recepción, cancelar, cambiar la OC, editar descripción y modelo, subir una foto, asignar a viaje, asignar a embarque, mover a paquete, cerrar llegadas, reprogramar y validar el embarque.
   - Prueba de handler por familia, con el fake DB: ninguna responde `proveedor_sin_contacto`.
6. **R6 · Crear un borrador no se frena.**
   - `POST /api/compras` con «Taller Lima Centro» → `201`, borrador, con el aviso `proveedor_sin_contacto` en `avisos`.
   - Las etapas `proponer`, `aprobar_jpa` y `aprobar_sa` también pasan.
7. **R7 · Importar omite por fila y por compra entera.**
   - Archivo con dos compras: una de «Proveedor Norte» (3 filas) y otra de «Taller Lima Centro» (2 filas).
   - En la previsualización, las 2 filas salen omitidas con `proveedor_sin_contacto`, y `proveedores_por_resolver` trae `{ nombre: "Taller Lima Centro", filas: 2, motivo: "sin_contacto", proveedor: { id, nombre } }`.
   - El plan lleva solo la compra de «Proveedor Norte».
   - Vale igual con `carga_inicial = true` (admin) y para el comprador.
   - Una fila `igual` de un proveedor sin contacto no se omite.
8. **R8 · El importador no crea proveedores por su cuenta.**
   - Un nombre desconocido sin resolución → omitido con `proveedor_no_registrado`, y en `proveedores_por_resolver` con `motivo: "no_registrado"`.
   - «Proveedor Nrte» trae entre sus `parecidos` a «Proveedor Norte», con `contacto_compras: true`; «Hilados Sur» no trae a «Proveedor Norte».
   - `proveedores_a_crear` es siempre `[]`. Ningún `PlanCompraImportar` lleva `proveedor_es_nuevo = true`, y `argsImportarCompra` nunca manda `proveedor_nombre`.
   - Al aplicar, la tabla de proveedores no gana filas (fake DB).
9. **R9 · Aplicar vuelve a evaluar.**
   - Previsualizar con el contacto válido; borrar el contacto en el fake DB; aplicar.
   - La compra de ese proveedor sale omitida en el reporte aplicado, `importar_compra` no se llama para ella y las otras compras se aplican.
10. **R10 · Contrato y orden del error.**
    - Siempre 409, código `proveedor_sin_contacto`, mensaje con el nombre del proveedor, cuerpo con `proveedor.id` y `proveedor.nombre`, sin teléfonos ni correos de nadie.
    - Orden de §3.5: un comprador sobre una compra con OC recibe `403 solo_borrador_propio`; una revisión vieja recibe `409 compra_cambio`; un borrador en Aprobación JPA, `409 en_aprobacion`. Ninguno recibe `proveedor_sin_contacto`.
11. **R11 · Lo ya confirmado no se toca** (además de la exención de R19).
    - Una compra confirmada de un proveedor que pierde su contacto sigue sumando igual en el flujo: misma `flujo_huella_base()` antes y después de quitar el contacto, porque quitar un contacto no toca compras.
    - Ninguna escritura sobre `compras` por esta regla. Sin migración.
12. **R12 · Siempre fresco.**
    - Completar el contacto (fake DB) y reintentar la misma emisión, en el mismo proceso, pasa sin esperar a ninguna caché.
    - Prueba de que la guarda no lee de la caché de maestros de REND 1.
13. **R13 · Proveedor inactivo.**
    - La regla no depende de `activo`: una compra confirmada de un proveedor inactivo sin contacto no se edita, y con contacto sí (como hoy).
    - Se puede agregar un contacto a un proveedor inactivo (`PATCH /api/compras/proveedores/[id]` sobre un inactivo → `200`).
14. **R14 · Intercompany sin excepción** (respuesta 3 de Javier).
    - «Textiles Delta Ltd.», intercompany y sin contacto, bloquea igual que cualquier otro en las seis rutas de §3.2.
15. **R15 · Una sola definición.**
    - `contacto_compras` de `ProveedorListadoApi`, de `ProveedorFichaApi` y de `CompraApi.proveedor`, el `faltan: "contacto"` de la ficha y la guarda del servidor dan lo mismo para los cuatro proveedores sintéticos.
    - Prueba estática: fuera de `completitud.ts`, nadie compara `telefono` y `correo` para decidir esto.
16. **R16 · Plantilla.**
    - `PROVEEDORES` trae `PROVEEDOR`, `MONEDA HABITUAL` y `CONTACTO PARA COMPRAS` (Sí/No), y **ninguna** columna de teléfono o correo.
    - INSTRUCCIONES contiene el texto nuevo de PROVEEDOR y ya no dice «se crea al aplicar».
17. **R17 · Frontera vigilada.**
    - Prueba estática: `confirmarCompra` (vía `planConfirmar`), `editarCompra`, `guardarLinea`, `quitarLinea` y `previsualizarImportacionCompras` llaman a `exigirContactoProveedor` o a `exigeContactoProveedor`, y esta consulta `compraExentaDeContacto` antes que nada.
    - Ningún servicio de la lista «fuera» de §3.2 la llama.
    - `exigeContactoProveedor` tiene su tabla de verdad probada: operación × estado × etapa.
18. **R18 · Pantalla.**
    - `DialogoContactoProveedor` no habilita «Guardar» mientras ningún contacto tenga nombre, teléfono y correo. Al guardar, manda la ficha leída con los contactos y la `revision`.
    - Detalle de compra confirmada sin contacto: los cuatro botones de edición llevan `aria-disabled="true"` y `aria-describedby` al aviso, y no llevan `disabled`. El clic no abre el diálogo.
    - Emitir OC: el botón lleva `aria-disabled`; tras «Completar contacto», la OC escrita se conserva.
    - Nueva compra: con proveedor sin contacto, «Guardar compra» sigue habilitado.
    - El enlace secundario lleva `target="_blank"` y `rel="noopener"`, con el texto `sr-only`.
    - Una compra exenta con proveedor sin contacto muestra el aviso `info` y ningún botón lleva `aria-disabled` por esta regla.
19. **R19 · Compras exentas** (respuesta 1 de Javier).
    - `compraExentaDeContacto` es verdadero con `created_at` un milisegundo antes del corte y falso en el corte y después, comparando instantes (un `created_at` en `Z` y el corte en `-05:00`).
    - Sobre una compra exenta con proveedor sin contacto, las rutas 1 a 5 de §3.2 pasan: emitir la OC, editar la cabecera (también cambiar a otro proveedor sin contacto) y agregar, editar o quitar líneas.
    - En el importador, una fila `nueva` que agrega a un borrador exento entra; una que crea una compra nueva del mismo proveedor se omite.
    - La constante es un ISO válido con zona y sin el marcador `__`.
    - `CompraApi.exenta_contacto` coincide con la función en las dos rutas de lectura.
20. **R20 · Resolver eligiendo.**
    - Con `resoluciones_proveedor = [{ nombre: "Proveedor Nrte", proveedor_id: <Proveedor Norte> }]`, las filas de «Proveedor Nrte» entran con ese proveedor.
    - Una resolución hacia un proveedor inactivo o que no existe → `resolucion_invalida`.
    - Una resolución hacia «Taller Lima Centro» (sin contacto) → `proveedor_sin_contacto`.
    - Dos resoluciones para el mismo nombre (sin distinguir mayúsculas) → `400` del esquema.
21. **R21 · Crear con contacto.**
    - `POST /api/compras/proveedores` en modo `rapido` con `contacto` crea el proveedor y su contacto principal en una llamada a `guardar_proveedor`, y la ficha devuelta trae `contacto_compras: true`.
    - Un `contacto` con el teléfono vacío o un correo sin formato → `400`, y no se crea nada.
    - Sin `contacto`, todo como hoy (08c R12).
    - Con un parecido y sin `confirmar_parecido` → `409 nombre_parecido`, también con `contacto`.
22. **R22 · Claves canónicas.**
    - Importar «Proveedor Nrte · PO-1 · 1» resuelto a «Proveedor Norte» y después el archivo corregido («Proveedor Norte · PO-1 · 1») da `igual`, no una línea nueva.
    - Las claves guardadas usan el nombre del proveedor elegido.

## 6. Criterios de aceptación / hito de prueba

### 6.1 Automático (antes de cada commit)

- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.
- R1 a R18 en verde.
- **Las pruebas de Compras que ya existen siguen verdes.** Para eso, el proveedor base de los fixtures (`tests/compras.fixture.ts`, `tests/compras.fake-db.ts`: «Proveedor Norte») gana un contacto válido, sin cambiar lo que prueba cada una. Se suma «Taller Lima Centro» sin contactos para las pruebas nuevas.
- Sin cambios en `tests/api.guards.*`.
- Sin migración: `scripts/validar-migraciones-local.sh` no cambia.
- QA recorre §6.2 en local con datos sintéticos. `seguridad` (sonnet) revisa que el cuerpo del 409 y la hoja `PROVEEDORES` no saquen datos de contacto, y que la frontera de §3.2 esté completa. `pruebas` (haiku) entrega su informe.

### 6.2 Hito con Javier: sección **BE** de `docs/pruebas/cowork-checklist.md`

**Prerrequisitos.** La versión de esta ficha publicada, el admin A y el comprador C1. Un proveedor real sin contacto válido (el filtro del paso 2 sirve para encontrarlos). Una compra **anterior** a la publicación de ese proveedor, confirmada. Para los pasos 5 a 7 hacen falta compras **nuevas**: se crean en los pasos 4 y 5.

1. **Versión.** El pie del menú dice la versión de esta entrega (`0.37.0 · M8 k` o la que tome al cerrar).
2. **Proveedores.** En Compras › Proveedores, el chip «Sin contacto para compras» cuenta los activos sin un contacto con teléfono y correo (el 16-dic eran 33). Cada uno lleva el badge «Sin contacto para compras». Uno con contacto pero sin correo también aparece.
3. **Plantilla.** En Nueva compra › «Descargar plantilla», la hoja PROVEEDORES trae la columna CONTACTO PARA COMPRAS con Sí y No, sin teléfonos ni correos. INSTRUCCIONES dice que solo se importan proveedores con contacto y que el importador ya no crea proveedores.
4. **Nueva compra (C1).** Elijo un proveedor sin contacto:
   - en la lista ya se ve «sin contacto completo»;
   - al elegirlo aparece el aviso bajo el selector;
   - guardo el borrador sin problema;
   - el detalle repite el aviso.
5. **Emitir OC (A).** Llevo el borrador del paso 4 hasta «Aprobación SA» (proponer y aprobar solo avisan) y abro «Emitir OC»:
   - veo el aviso con el nombre del proveedor y el botón no emite;
   - escribo el número de OC;
   - pulso «Completar contacto»: se abre un diálogo encima con sus contactos; agrego teléfono y correo a uno y guardo;
   - el aviso desaparece, **la OC que escribí sigue ahí** y emito.
6. **Editar con OC (A).** Le quito el teléfono al contacto de ese proveedor (en Proveedores). En la compra que acabo de emitir:
   - «Editar cabecera», «Editar», «Quitar» y «+ Agregar línea» se ven apagados;
   - al tocarlos me llevan al aviso, que explica por qué;
   - completo el contacto desde el aviso y edito con motivo.
6b. **Compras de antes (A).** En la compra anterior a la publicación, de un proveedor sin contacto: veo un aviso informativo («anterior a la regla»), edito la cabecera con motivo y una línea sin que nada me frene.
7. **Cambiar el proveedor (A).** En una compra con OC cargada con un proveedor sin contacto, cambio el proveedor por uno que sí tiene contacto: me deja. Al revés, de uno con contacto a uno sin contacto, no me deja y me dice por qué.
8. **La operación sigue (A y C1).** En una compra con OC de un proveedor sin contacto puedo:
   - registrar un ingreso;
   - asignarla a un embarque;
   - cerrar o reprogramar su llegada vencida en Viajes y embarques;
   - cambiar su OC;
   - subirle una foto;
   - cancelarla (en otra compra de prueba, si hay).
9. **Importar (C1 y A).** Importo un archivo con cuatro compras: una de un proveedor con contacto, una de un proveedor sin contacto, una con el nombre de un proveedor existente **mal escrito** y una con un proveedor que de verdad no existe:
   - la previsualización muestra «Proveedores por resolver» con tres tarjetas;
   - en el mal escrito, «¿Quisiste decir…?» me ofrece el correcto; lo elijo;
   - en el que no existe, «Crear» me pide nombre y un contacto con teléfono y correo; lo creo;
   - en el que no tiene contacto, «Completar contacto» me abre sus contactos; lo completo;
   - después de cada paso la previsualización se rehace sola **sin volver a elegir el archivo**, hasta que no queda nada por resolver;
   - aplico: entran las cuatro compras enteras, y en Proveedores solo aparece el que creé, con su contacto.
9b. **Sin duplicados.** Corrijo en el Excel el nombre mal escrito y lo reimporto: esas líneas salen «iguales», no nuevas.
10. **Carga inicial (A).** La misma prueba con la casilla de carga inicial: las filas de proveedores sin contacto tampoco entran.
11. **Formulario de proveedor.** Al dejar sin teléfono el único contacto válido de un proveedor con compras, el formulario me avisa antes de guardar, pero me deja guardar. Después, sus compras con OC aparecen bloqueadas para editar.
12. **Lo de antes sigue igual.** Las compras con OC de proveedores sin contacto siguen en Compras › Flujo y en Huecos con las mismas cifras que antes de publicar.
13. **Celular.** Pasos 4, 5 y 9 en el iPhone: los avisos, las tarjetas del importador y los diálogos caben y se tocan bien.

## 7. Fuera de alcance

| Queda fuera | Por qué | Cuándo |
|---|---|---|
| Trigger o chequeo en la base (§2.2, opciones B y C) | Desproporcionado: un solo camino de escritura y una carrera inofensiva | Si Javier pide garantía dura: `create or replace` de `confirmar_compra` con `for share` sobre el proveedor, con migración propia |
| Columna `compras.exenta_contacto` en lugar de la fecha de corte (§2.4) | Toca 75 compras en producción para lo mismo que la fecha de corte resuelve al leer | Si Javier quiere eximir compras concretas después de publicar |
| Exigir teléfono y correo al **crear** un proveedor o un contacto en general | El esquema los deja opcionales a propósito. El proveedor existe antes que su contacto, y el alta al vuelo solo pide el nombre | No previsto |
| Validar el formato del teléfono, o revalidar el del correo al bloquear | Javier: basta con que estén escritos | Si lo pide |
| Recordar las resoluciones de nombres del importador entre importaciones (un «alias» de proveedor) | Javier pidió validar el tipeo, no aprender alias; la clave canónica (R22) evita duplicados | Si el mismo error se repite mucho |
| Filtro «proveedor sin contacto» en el Registro de compras y un pendiente en Inicio | El filtro de Proveedores con su columna «Compras» ya lleva a cada caso | Mejora menor si hace falta |
| Bloquear o avisar con correo a alguien | No pedido | — |
| Cargas por función desde fuera de la app (C2 de 08c u otras de `datos`) | No pasan por el servicio. Es una regla de procedimiento para quien cargue: solo proveedores con contacto | Al especificar una carga |
| Escritura del comprador sobre compras con OC | Sigue en M9a (decisión 237) | M9a |
| El Excel de la pantalla Proveedores | Ya es solo del admin (UX 12, decisión 510); esta ficha no lo toca | — |

## 8. Inventario de archivos

**`backend` (opus):**

- `src/lib/proveedores/completitud.ts`: `contactoSirveParaCompras` y `tieneContactoParaCompras`; `camposFaltantes` con el sentido nuevo de `contacto`.
- `src/lib/proveedores/{api,tipos-api}.ts`: `contacto_compras`.
- `src/lib/compras/contacto-proveedor.ts` (nuevo, puro): `CORTE_CONTACTO_PROVEEDOR`, `compraExentaDeContacto`, `exigeContactoProveedor`, `mensajeProveedorSinContacto` y `exigirContactoProveedor`, que es la envoltura que arma el 409.
- `src/lib/proveedores/{esquemas,servicio}.ts`: `contacto` opcional en `proveedorRapidoSchema` y su paso a `guardar_proveedor`.
- `src/lib/compras/agrupadores/esquemas.ts` y `src/lib/compras/esquemas.ts`: `resoluciones_proveedor` en los dos esquemas del importador.
- `src/lib/compras/tipos-api.ts`: código y textos; `CompraApi.proveedor.contacto_compras`; `VistaPreviaConfirmarApi.proveedor_sin_contacto`; `CodigoAvisoCaptura`, `MotivoOmisionCompra`, `ReporteImportacionComprasApi.proveedores_por_resolver` (`ProveedorPorResolverApi`) y `CompraApi.exenta_contacto`.
- `src/lib/compras/proveedores.ts`: `ProveedorRegistro.contacto_compras`.
- `src/lib/compras/consultas.ts`: contactos de los proveedores, embebidos o en una lectura.
- `src/lib/compras/servicio.ts`: `catalogoCaptura`, `leerCompra`, `listarCompras`, `crearCompra` (aviso), `editarCompra`, `guardarLinea`, `quitarLinea` y `planConfirmar`.
- `src/lib/compras/importar.ts`: resoluciones, claves canónicas, las tres omisiones, `proveedores_por_resolver` con `buscarParecidos`, exención por compra existente, y dejar de crear proveedores.
- Pruebas: `tests/proveedores.rapido-contacto.handlers.test.ts`, `tests/compras.importar.resolver.test.ts`, `tests/proveedores.contacto-compras.test.ts`, `tests/compras.contacto-proveedor.test.ts`, `tests/compras.contacto-proveedor.handlers.test.ts`, `tests/compras.importar.contacto.test.ts` y `tests/compras.contacto-proveedor.estatico.test.ts`; ajustes en `tests/compras.fixture.ts` y `tests/compras.fake-db.ts` (contacto del proveedor base) y en las pruebas del importador que esperaban `proveedores_a_crear` con elementos.

**`frontend` (opus):**

- `src/components/compras/aviso-contacto-proveedor.tsx`, `vista-contacto-proveedor.ts` y `resolver-proveedores-importacion.tsx` (nuevos).
- `src/components/proveedores/dialogo-contacto-proveedor.tsx` y `dialogo-alta-proveedor.tsx` (nuevos; el segundo es el alta corta con contacto, opcional en Nueva compra y obligatorio en el importador).
- `src/components/compras/{nueva-compra,formulario-cabecera,detalle-compra,dialogo-confirmar-compra,dialogos-linea-compra,importar-compras,use-importar-compras,vista-importar,plantilla-compras}.ts(x)`.
- `src/components/proveedores/{selector-proveedor,contactos,formulario-proveedor,detalle-proveedor,vista-proveedores}.ts(x)`.
- `src/app/(app)/compras/proveedores/proveedores-panel.tsx`: chip y badge. **Encima de lo que UX 12 deja en este archivo.**
- Pruebas de pantalla: `tests/compras.pantalla.captura.test.ts`, `tests/compras.plantilla.test.ts` y `tests/proveedores.pantalla.render.test.ts` (ampliadas), con R18.

**`documentador`:**

- `docs/PLAN.md`: estado y versión.
- `docs/CHANGELOG.md`.
- `docs/DECISIONES.md`: decisión 511.
- `docs/pruebas/cowork-checklist.md`: sección BE.
- `src/lib/version.ts`.

**Solapes (de mezcla, no de diseño):**

- UX 12 toca `proveedores-panel.tsx` y `src/lib/proveedores/reglas.ts`. Esta entrega se construye cuando UX 12 ya está en la rama principal.
- SEG 1 toca los guards. Esta entrega no cambia ninguno.
- `08l` (Necesidades de compra por IMI) va después y puede tocar Compras: se construye en serie, nunca en paralelo.

**Plan por tandas:**

- T1 `backend`: lo puro y los contratos primero, para que `frontend` arranque.
- T2 `frontend`.
- T3 `qa`.
- T4 `seguridad`.
- T5 `pruebas`.
- T6 `documentador`.

No hay tanda de `datos`: no hay migración.

## 9. Preguntas abiertas para Javier

Las nueve preguntas de la primera versión quedaron respondidas o se mantienen con su propuesta (sección «Respuestas de Javier (2026-12-16)»). Quedan estas, que nacieron de las respuestas. Ninguna bloquea: si no hay respuesta, se construye con la propuesta.

1. **Alta de un proveedor desde el importador: ¿basta con el nombre y el contacto, o pedimos también el país?** El formulario completo de Proveedores pide el país; el alta rápida no. *Propuesta: nombre y contacto obligatorios, país opcional.* El proveedor queda con «Ficha incompleta» por el país, pero ya sirve para compras.
2. **El corte de la excepción es el instante de publicar.** Una compra que alguien cree en los pocos minutos entre ese instante y el fin del despliegue queda sujeta a la regla, aunque la haya creado con la versión anterior. Solo puede ser un borrador y se resuelve al emitir su OC. *Propuesta: aceptarlo.* La alternativa es correr el corte unas horas, a costa de eximir también algunas compras creadas ya con la regla.
3. **En Nueva compra, ¿ofrecemos el contacto opcional al crear un proveedor al vuelo?** No bloquea nada: solo evita el aviso más adelante. *Propuesta: sí, opcional.*

## 10. Decisión propuesta (se registra en `docs/DECISIONES.md` al construir)

**511 · Un proveedor sin un contacto con teléfono y correo no permite emitir la OC, importar ni editar compras con OC creadas desde la publicación** (pedido y respuestas de Javier del 2026-12-16).

- **Compras exentas:** las que existían al publicar (`created_at` anterior a `CORTE_CONTACTO_PROVEEDOR`, una fecha de corte fija en `src/lib/compras/contacto-proveedor.ts` y anotada en el commit de publicación). Se editan y emiten su OC como siempre. Sin migración ni escritura sobre las compras.

- **Qué cuenta:** un contacto de `proveedor_contactos` con nombre, teléfono y correo, los tres no vacíos tras recortar espacios. Cualquiera, no hace falta que sea el principal. Una sola definición en `src/lib/proveedores/completitud.ts`.
- **Dónde bloquea** (409 `proveedor_sin_contacto`, con el `id` y el nombre del proveedor):
  - `POST /api/compras/[id]/confirmar`, antes de guardar la OC del diálogo;
  - cabecera y líneas de una compra `confirmada` o `recibida`, mirando el proveedor que queda tras la edición;
  - en el importador, cada fila `nueva` (en los dos modos y en la carga inicial), que se omite en la previsualización y se vuelve a evaluar al aplicar.
- **Dónde no:** compras exentas, crear borradores, trabajar borradores en Negociación, etapas previas a la OC (solo avisan), cancelar, ingresos, OC, descripción, modelo, fotos, viajes, embarques, paquetes, cierres y reprogramaciones de llegadas.
- **Sin excepción para intercompany.**
- **El importador deja de crear proveedores por su cuenta.** Un nombre que no existe, o un proveedor sin contacto, se resuelve en la vista previa:
  - eligiendo uno de los parecidos (`buscarParecidos`) u otro activo;
  - creándolo ahí mismo con su contacto (alta rápida con `contacto`);
  - completando su contacto ahí mismo.

  Las claves se arman con el nombre del proveedor elegido. Matiza 08c §2.1 y la ficha 08 en lo de «`importar_compra` crea los suyos», y deja `proveedores_a_crear` siempre vacío.
- **`faltan: "contacto"`** pasa a significar «sin contacto con teléfono y correo»: una ficha completa siempre permite comprar.
- **Sin trigger ni migración:** el único camino de escritura es el servicio, y la carrera entre borrar un contacto y emitir deja el mismo estado que borrarlo después, que está permitido. Lo ya confirmado no se toca.
- **Avisos antes del bloqueo:** en Nueva compra, en el detalle, en Emitir OC, en el importador y en Proveedores (badge y filtro «Sin contacto para compras»). Cada aviso tiene «Completar contacto», un diálogo sobre la misma pantalla que no pierde lo escrito, y un enlace secundario a la ficha completa.
- El alta rápida de proveedores (`POST /api/compras/proveedores`, modo `rapido`) acepta un `contacto` opcional; es obligatorio solo cuando se crea desde el importador.
- La hoja `PROVEEDORES` de la plantilla dice «CONTACTO PARA COMPRAS: Sí/No», sin teléfonos ni correos (respeta la 510).
- **Versión menor** por la regla de la 491: la siguiente libre al cerrar (`0.37.0 · M8 k` si cierra después de SEG 1), con el hito BE.
- *Descartado:*
  - bloquear al crear el borrador (no pedido);
  - aplicar la regla a las compras existentes (Javier las exime);
  - una columna `exenta_contacto` (toca 75 compras para lo mismo que resuelve la fecha de corte);
  - que el importador siga creando proveedores, o que solo rechace sin ofrecer resolver (Javier pidió validar el tipeo y poder crear o elegir ahí mismo);
  - un trigger o un chequeo en las funciones plpgsql (§2.2);
  - exigir teléfono y correo en el esquema del contacto (el proveedor existe antes que su contacto);
  - ocultar los botones en lugar de deshabilitarlos con explicación (el usuario no sabría por qué faltan);
  - poner teléfono y correo en la plantilla (choca con la 510).
