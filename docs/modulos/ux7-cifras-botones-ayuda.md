# UX 7 · Cifras, fechas, botones del kit y ayuda en contexto (B2, B3 y el resto de M7 del informe de UX)

> **Estado: construida como `0.32.3 · UX 7` (2026-12-10), sin migración ni rutas; falta el hito con Javier (sección AO de `docs/pruebas/cowork-checklist.md`).** Commits en la rama `claude/ux7`, sobre la `0.32.2 · UX 6` (`a87d699`): `f578ffa` y `b868f15` (esta ficha), `1c13b97` (E3), `a6aac1d` (E2), `8b2aca5` (E1) y `0257ad5` (E4), y los arreglos de QA en `3bd883d`. QA apta con arreglos y `seguridad` (sonnet) sin hallazgos. 11 409 pruebas en verde y 2 omitidas, en 517 archivos. Decisiones 461 a 467 registradas en `docs/DECISIONES.md` con el mismo número que tenían aquí. Se construyó con los valores por defecto de §11, que rigen hasta que Javier los confirme en el hito. Lo que se apartó de esta especificación está en «Cambios respecto a la especificación», al final.
>
> *Historia de la ficha:* especificación del `arquitecto` (opus), 2026-12-10, ajustada el mismo día con la segunda opinión del `arquitecto-revisor` (opus). Lo que cambió con la revisión va marcado *(rev.)* y resumido en el «Historial» del final.
>
> Responde a tres hallazgos de prioridad baja y media del informe `docs/ux/informe-ux-2026-12-07.md` que el bloque «Pendientes» deja abiertos:
>
> - **B2, «Números en monoespaciada»:** una utilidad del kit para las cifras y un único formato de fecha corta en pantalla («01-dic-26»).
> - **B3, «Botones hechos a mano fuera del kit»:** `EnlaceBoton` y `BotonVolver` en el kit, y los «← Volver…» y enlaces con aspecto de botón hechos a mano pasan a usarlos.
> - **M7, lo que falta («cambiar los `title=` por `Ayuda` y podar los párrafos fijos»), sin reescribir textos:** (a) un componente que deja visible la primera frase del párrafo bajo el título y pliega el resto tras «¿Cómo se lee esta pantalla?»; (b) las definiciones que hoy viven en `title=` pasan a la `Ayuda` del kit (`0.30.1 · UX 5`, decisión 445) con el mismo texto; (c) los importadores no cambian (pregunta 8).
> - **B6 queda fuera:** el propio informe pide comprobarlo con datos reales antes de tocar nada (§7).
>
> - **Nombre del archivo.** `ux7-…` sigue la etiqueta de la versión (`· UX 7`), como `ux6-carga-celular-maestros.md`.
> - **Base de datos: ninguna migración. API: ninguna ruta nueva ni cambiada, ningún campo nuevo.** Todo es presentación.
> - **Versión: `0.32.3 · UX 7`, como parche** (decisión 467 propuesta; regla de las 362, 450 y 460). Si otra entrega cierra antes, toma el **parche siguiente de la vigente al cerrar**, con la misma etiqueta. Commits con prefijo `UX 7:`. Hito: sección **AO** de `docs/pruebas/cowork-checklist.md` (la AN es la última escrita).
> - **Decisiones propuestas: 461 a 467**, provisionales (§10). La siguiente libre según `docs/DECISIONES.md` es la 461 (vuelto a comprobar en la revisión: la última registrada es la 460). Ninguna cambia una decisión registrada; la 466 amplía la 445 (dos props opcionales de `Ayuda`) y la 465 se aparta a propósito de la clave por perfil de la 417, con motivo.
> - **Textos visibles:** no cambia ninguno salvo el rótulo nuevo «¿Cómo se lee esta pantalla?» y la forma de escribir las fechas (que es el objeto de B2). Mover un texto de un `title` a una `Ayuda`, o partir un párrafo en dos sin tocar sus palabras, no es reescribirlo.
> - **Seguridad:** no hay superficie nueva (ni datos, ni rutas, ni guards). Lo único que se guarda es «abierta» o «cerrada» por pantalla en `localStorage` (E3). No necesita al agente `seguridad`; si el orquestador sigue la costumbre de UX 5, basta una pasada sobre E3.
> - Sin datos reales en pruebas: comprador C1, planner P, admin A; línea DENIM; agrupación VALOR; marca ALFA; proveedor «Proveedor Norte»; embarque 261101.

## 0. Punto de partida (verificado en el árbol el 2026-12-10, `0.32.2 · UX 6`, rama `claude/epic-faraday-40fzee`, HEAD `a87d699`; Next `16.4.6`, Tailwind `4.3.3`)

Los números de línea del informe son del 2026-12-07; los de esta sección son los de hoy.

### 0.1 Cifras (B2)

| Pieza | Estado real |
|---|---|
| Fuentes | `src/app/layout.tsx:5-6`: Geist y Geist Mono por `next/font/google`. `globals.css:52-53`: `--font-sans` y `--font-mono` en `@theme inline`; `globals.css:60` ya define una variante propia (`@custom-variant tactil`, decisión 357), así que el archivo admite utilidades propias |
| Uso de `font-mono` | 403 apariciones en `src`. En **Compras** (`src/components/compras`, `src/app/(app)/compras`, `src/components/proveedores`, `src/components/fotos`): **118** apariciones de `tabular-nums` en 113 líneas *(rev.: el conteo anterior solo miraba el par contiguo)*: **91** líneas con `font-mono` y `tabular-nums` (80 de ellas como par contiguo `font-mono tabular-nums`; cifras), **22** líneas con `tabular-nums` **sin** mono (cifras en la fuente normal) y **10** `font-mono` sin `tabular-nums` (9 códigos o números de fila de importador y un campo de unidades, `agrupadores/dialogo-asignar.tsx:122`). `src/components/fotos/**` no tiene ningún `tabular-nums`. Planificación 186, Maestros 53, Administración 23. Kit: `chips.tsx:49` (conteo del chip) y `tabla-agrupada.tsx:43` (conteo del grupo) |
| «Por cerrar» sin monoespaciada | `agrupadores/panel-por-cerrar.tsx:376`, `:414`, `:489` y `:574`: hoy ya son `tabular-nums` en la fuente normal. **Es justamente el estilo que este diseño adopta** para todo Compras |

### 0.2 Fechas en pantalla (B2)

El informe vio tres formatos en Compras; en el árbol hay **siete** formadores de fecha distintos *(rev.: faltaba `fechaHoraCortaLima`)* y tres sitios que pintan el valor crudo, y dos de los formadores los usa también el servidor:

| Formador | Formato | Dónde se ve | ¿Lo usa el servidor, el Excel o el correo? |
|---|---|---|---|
| Valor crudo `compra.fecha_compra` | `2026-12-01` | Registro, tabla y tarjeta (`lista-compras.tsx:178` y `:293`), detalle de compra (`detalle-compra.tsx:170`), compras sin agrupador (`agrupadores/tablas-sin-agrupador.tsx:72`), vista previa del importador (`importar-compras.tsx:265`) | No (es el valor de la API) |
| `fechaHora` (`components/compras/formato.ts:61`) | `2026-10-14 10:02` (Lima) | «Creada por», «Último cambio», historiales, etapas, Por cerrar, línea de tiempo, Proveedores (20 llamadas en 11 archivos) | No. `vista-tarjetas.ts:144` (`diaMesLima`) **reinterpreta su salida** con una expresión regular |
| `etiquetaDiaMes` (`lib/compras/agrupadores/fechas.ts:103`) | `04-abr` | Próximo hito del Registro (`vista-linea-tiempo.ts:122`), mensajes de validación (`agrupadores/vista-barrer.ts:222`), y vía `fechaCorta` de `vista-fechas.ts:43` (`15-nov`, o `15-nov-2027` si no es del año en curso) en frases del embarque, Por cerrar y diálogos | **Sí:** textos de avisos que arma el servidor (`lib/compras/agrupadores/hitos.ts:341` y `:346`, `movimiento.ts:969` y `:1150`, `fechas.ts:133`) |
| `etiquetaFecha` (`fechas.ts:115`), `textoFechaHito` (`vista-fechas.ts:57`), `fechaDeHito` (`vista-linea-tiempo.ts:50`), `textoFecha` (`agrupadores/vista-agrupadores.ts:273`) | `04/04/2027` | Hitos en la línea de tiempo del embarque y de la compra, diálogos de fechas y de ingreso del paquete, listas y detalle de viajes y embarques (10 llamadas a `textoFecha`) | **Sí:** `textoEstadoHito` (`hitos.ts:288`) arma el texto «para pantalla y Excel» de la hoja de línea de tiempo |
| `diaMes` y `diaMesLima` (`vista-tarjetas.ts:138-147`) | `4/12` | Mini línea de tiempo de la tarjeta de embarque y «Validado por … el 4/12» | No |
| `fechaLarga` (`vista-tarjetas.ts:132`) | `12-mar-2026` | Insignia «Retrasado · en CD desde 12-mar-2026» y tres frases de Por cerrar *(rev.)*: «ingreso propio …» (`agrupadores/vista-por-cerrar.ts:178`), «queda con ingreso propio el …» (`:320`) y la pista de validación «La fecha nueva debe ser del … en adelante» (`:359`) | No |
| `textoFechaLlegada` (`vista-llegadas.ts:190`) | `15 nov-26` o `nov-26` | Llegadas del Flujo (`tabla-llegadas.tsx:62`) | No |
| `fechaHoraCortaLima` (`vista-correo-sa.ts:44`) *(rev.)* | `08/12 09:41` (Lima, sin año) | Estado del correo a SA («último envío fallido (…, 08/12 09:41)», `:93`) y «Enviado … el 08/12 09:41 (rev. 8)» (`textoUltimoEnvio`, `:119`), en el detalle de la compra, el diálogo del correo y Aprobadores | No: el asunto y el cuerpo del correo usan `fechaHoraCorreo` de `lib/compras/correo-sa.ts`, que no cambia |
| Valor crudo `r.fecha_recepcion` *(rev.)* | `2026-11-20` | Tabla de recepciones del detalle de compra (`detalle-compra.tsx:446`) | No |
| `parametros.updated_at.slice(0, 10)` *(rev.)* | `2026-12-01`, **día UTC** | «Último cambio: …» de Parámetros del flujo (`dialogo-parametros.tsx:179`). Un cambio hecho después de las 19:00 de Lima sale con el día siguiente: es un error de hoy, que E1 corrige al pasar a `instantePantalla(…, false)` | No |

Fuera de Compras hay más (Dirección `07 nov 2026` en `components/direccion/formato.ts:101`, Precios objetivo `dd/mm/aaaa` en `components/precios-objetivo/vista.ts:282`, Curvas «Aprobada el …»): quedan fuera del corte (§7).

*(rev.)* **Aprobadores de compras** (Administración, `aprobadores-panel.tsx`) importa `vista-correo-sa.ts` y `vista-etapas.ts`: las fechas de esos textos cambian también ahí, y se acepta (§4). En cambio, la vista previa «Quedará: Aprobó SA: … (por correo, 08/12/2026 10:32) · registró: tú» (`vistaPreviaRespuestaSa`, `vista-correo-sa.ts:262`) usa a propósito `fechaHoraCorreo` del servidor, porque muestra el texto que se guardará: se queda como está (lista blanca de R-3). `isoALimaLocal` (`vista-correo-sa.ts`) devuelve una hora local de Lima sin zona, `2026-12-08T09:39`, para un `<input type="datetime-local">`: su salida no se pinta como texto y no cambia.

Lo que **no** es presentación y no se toca: los Excel (`components/compras/descarga.ts:26-27`, celdas de fecha reales con formato `dd/mm/yyyy`, y la hoja de línea de tiempo con `textoEstadoHito`), el correo a SA (`vista-correo-sa.ts` arma asunto y cuerpo), los `value` de los `<input type="date">` (salen de `fechaLima`, `aaaa-mm-dd`), las URL y todo cuerpo que se manda a la API. Los meses (`mesCorto`, `nov-26`) ya siguen la misma forma y no cambian.

### 0.3 Botones hechos a mano (B3)

| Pieza | Estado real |
|---|---|
| Kit | `src/components/ui/button.tsx`: `Button` y `clasesBoton()` (ya exportada; variantes `primario`, `secundario`, `peligro`, `fantasma`; tamaños `xs`, `sm`, `md`; con `focus-visible` y `tactil:min-h-11`). Los tipos `Variante` y `Tamano` **no** se exportan. `enlace-fila.tsx`: `EnlaceFila` (`prefetch={false}` fijo, decisión 453) |
| «← Volver…» hechos a mano (`<Link>` con las clases copiadas) | **6**, todos en Compras: `compras/flujo/flujo-panel.tsx:470`, `compras/registro/registro-panel.tsx:360`, `:384` y `:388` (este, «Volver al hueco», con fondo `marca-suave`), `agrupadores/panel-embarques.tsx:86`, `agrupadores/panel-viajes.tsx:77`. El informe contaba 7 contando un enlace que no es de volver (`detalle-proveedor.tsx:204`, abajo). **No llevan `focus-visible` ni `tactil:min-h-11`**: el foco con teclado casi no se ve y en el celular miden 32 px |
| «←» como `Button` del kit | **9**: Compras `nueva-compra.tsx:186` (el que cita el informe) y `components/proveedores/detalle-proveedor.tsx:77`; Planificación `mesa/lamina.tsx:133` (`h-11! lg:hidden`), `curvas-estacionalidad/detalle-agrupacion.tsx:350`, `genero-mundo/detalle-gm.tsx:95` y `:269` (`fantasma`), `marcas-barrer/detalle-marca.tsx:121` (`fantasma`, tamaño normal), `proyeccion/gm-ia-detalle.tsx:233` y `:353` |
| «← Anterior» | `curvas-estacionalidad/navegar-agrupaciones.tsx:34` y `proyeccion/linea-tab.tsx:314`: es paginación, no volver. Se quedan |
| Otros enlaces con aspecto de botón hechos a mano | **9**: `compras/flujo/flujo-panel.tsx:312` («Huecos»), `compras/huecos-panel.tsx:157` («Flujo mensual»), `maestros/arbol/arbol-panel.tsx:179`, `maestros/arbol/catalogos/catalogos-panel.tsx:57`, `planificacion/proyeccion/cabecera-viva.tsx:101`, `planificacion/aprobacion-direccion/tablero-panel.tsx:54` y `:63` (primario de 44 px), `planificacion/seguimiento/detalle-gml.tsx:101`, `components/proveedores/detalle-proveedor.tsx:204`. Además, un `span aria-hidden` que imita un botón dentro de la tarjeta de hueco (`tarjeta-hueco.tsx:141`) |
| Enlaces con aspecto de botón **en constantes de clase** *(rev.)* | **7** que una búsqueda por `className="…"` no ve: `planificacion/seguimiento/seguimiento-panel.tsx:56` (`BOTON_ENLACE`, primario de 44 px sin `focus-visible`, usado una vez en `:64`) y `planificacion/proyeccion/fotos/fotos-panel.tsx:30` (`CLASE_ENLACE`, borde de 32 px con `focus-visible` y `tactil:min-h-11`, usado en 6 `Link`: 4 dentro de las listas de fotos, `:142`, `:146`, `:169` y `:173`; «Volver a Proyección» en `:195`, con `.replace("h-8", "h-10")`; y «Comparar dos fotos» en `:266`). Fuera de `ui/` hay otros dos literales con esas clases que no son enlaces: el botón ☰ del menú (`layout/boton-menu.tsx:23`) y la etiqueta de una opción de radio (`dialogo-respuesta-sa.tsx:135`) |
| `Link` con `clasesBoton()` | 7: `components/proyeccion/barra-anio-nuevo.tsx:43`, `compras/detalle-fila.tsx:77`, `layout/pantalla-error.tsx:79`, `app/not-found.tsx:19`, `proyeccion/fotos/comparar/comparar-panel.tsx:117`, `mesa/pestana-laminas.tsx:70`, `compras/registro/registro-panel.tsx:766`. Con `clasesBoton` también un `<a mailto>` (`dialogo-correo-sa.tsx:166`) y un `EnlaceFila` en tarjeta (`tarjeta-hueco.tsx:147`), que se quedan así |
| `<button>` sueltos | 125 fuera del kit (el informe decía 113) frente a 715 `<Button>`. En las pantallas que esta tanda toca son **enlaces dentro de un texto** («Ver todas», `registro-panel.tsx:300`; «Volver al viaje activo», `:717`; «Recargar», `panel-por-cerrar.tsx:144` y `:180`, `alerta-error-compra.tsx:31`) o controles propios (etiquetas «×» de la barra de filtros, el desplegable del recuadro del hueco, la fila de Totales por grupo con `aria-pressed`). Ninguno tiene aspecto de botón del kit |

### 0.4 Párrafos bajo el título (M7a)

Párrafo `<p>` inmediatamente bajo el `<h1>` de cada pantalla, medido sin el texto dinámico. Los de más de 180 caracteres (el mismo umbral que el informe usa para las descripciones de tarjeta):

| Pantalla | Archivo | Largo | Primera frase |
|---|---|---|---|
| Huecos | `compras/huecos-panel.tsx:140` | 288 | 71 |
| Flujo mensual | `compras/flujo/flujo-panel.tsx:294` | 283 | 211 |
| Proveedores | `compras/proveedores/proveedores-panel.tsx:189` | 223 | 102 |
| Viajes y embarques | `compras/agrupadores/agrupadores-panel.tsx:97` | 185 | 185 (**una sola frase**) |
| Importar compras | `compras/registro/registro-panel.tsx:365` | 222 | 92 (importador, §3.4.4) |
| Proyección de unidades | `planificacion/proyeccion/proyeccion-panel.tsx:321` | 359 | 110 |
| Seguimiento mensual | `planificacion/seguimiento/seguimiento-panel.tsx:277` | 284 | 113 |
| Aprobación de dirección | `planificacion/aprobacion-direccion/tablero-panel.tsx:175` | 247 | 137 |
| Curvas de estacionalidad | `planificacion/curvas-estacionalidad/curvas-panel.tsx:162` | 370 | 117 |
| Marcas al barrer por línea | `planificacion/marcas-barrer/marcas-barrer-panel.tsx:46` | 335 | 54 |
| Mesa de decisión anual | `planificacion/mesa/mesa-panel.tsx:447` | 260 | 195 |
| Comparar proyecciones | `planificacion/proyeccion/fotos/comparar/comparar-panel.tsx:112` | 251 | 73 |
| Fotos de la proyección | `planificacion/proyeccion/fotos/fotos-panel.tsx:190` | 278 | 194 |
| Revisión de estacionalidad por línea | `maestros/agrupacion-gmle/agrupacion-gmle-panel.tsx:79` | 298 | 206 |
| Intercompany | `maestros/intercompany/intercompany-panel.tsx:111` | 421 | 110 |
| Marcas y agrupaciones | `maestros/marcas/marcas-panel.tsx:69` | 315 | 169 |
| Precios objetivo | `maestros/precios-objetivo/precios-objetivo-panel.tsx:195` | 296 | 90 |
| Aprobadores de compras | `administracion/aprobadores/aprobadores-panel.tsx:79` | 259 | 88 |
| Motor de IA | `administracion/ia/ia-panel.tsx:28` | 247 | 70 |
| Migración del prototipo | `administracion/mesa-importar/importador.tsx:510` | 293 | 64 (importador, §3.4.4) |

El **Registro de compras**, que cita el informe (`registro-panel.tsx:409-413` de entonces), ya tiene una sola frase de 72 caracteres desde UX 3 (`registro-panel.tsx:618`): no hace falta plegar nada. Tiendas (180), Responsables (152), Carga de venta (151), Nueva compra (151), Usuarios (125) y el resto quedan por debajo del umbral.

Descripciones de tarjeta de más de 180 caracteres: **34** (el informe contaba 20), la mitad en importadores (`importar-compras.tsx:174` con 317 y `:224` con 271; `maestros/marcas/importar-conjuntos.tsx:99`, `maestros/tiendas/ubicaciones-tab.tsx:150`, `importar-marcas.tsx`, `importar-tiendas.tsx`, `importar-gml.tsx`, `importar-nivel.tsx`, `importar-mapeos.tsx`, `paso-archivo-venta.tsx`, `agrupadores/pestana-importar.tsx:68`). `Card` recibe `descripcion: string` (`ui/card.tsx:12`).

### 0.5 `title=` (M7b)

**304** atributos `title=` en `src` hoy (el informe contaba 274), uno de ellos en un comentario. Clasificados por el elemento que los lleva y su contenido (detalle por archivo en el **Anexo A**):

| Categoría | Qué es | Total | Compras | Planificación | Maestros | Kit, menú, Administración y login |
|---|---|---|---|---|---|---|
| D · Definición | Texto fijo que explica qué es una magnitud, un estado o un rótulo («Ratio de volumen ÷ control», `AYUDA_SENAL`, `AYUDA_POSIBLES`) | 86 | 14 | 58 | 12 | 2 |
| A · Aviso o dato de una fila | Texto que cambia con el dato («3 u sin registrar», motivos, notas, «Aprobada el …») o una aclaración de un caso | 83 | 16 | 53 | 13 | 1 |
| B · Acción, motivo o control | Qué hace un botón o enlace, por qué está deshabilitado, o el `title` que un control del kit pasa a su opción | 88 | 22 | 35 | 27 | 4 |
| T · Texto truncado | Nombre completo de un texto cortado (`truncate`, `line-clamp`, el correo del menú) | 15 | 2 | 6 | 6 | 1 |
| R · Accesible | `iframe title` (obligatorio) o `title` que repite el `aria-label` | 31 | 4 | 23 | 2 | 2 |
| Comentario | — | 1 | 1 | — | — | — |
| **Total** | | **304** | **59** | **175** | **60** | **10** |

B, T y R salen del elemento que lleva el `title` (un botón, un enlace, una clase `truncate`, un `aria-label` igual); el reparto entre D y A de los 169 restantes es manual: exacto en Compras y en los encabezados de Planificación (Anexo A), revisado por archivo en el resto (puede moverse alguno de D a A al construir la tanda siguiente).

Lo que UX 5 ya hizo: `Ayuda` del kit (`src/components/ui/ayuda.tsx`, decisión 445) en el viaje activo del Registro (`agrupadores/barra-viaje-activo.tsx:73`) y en los rótulos de la matriz de una fila del Flujo (`compras/tabla-matriz.tsx:63`, que se llevó las definiciones de `matriz.ts`); 07k E2a la usa en el chip «Cambió desde …» (`proyeccion/tabla-filas.tsx:90`), en Comparar (`comparar-panel.tsx:391-407`) y en el encabezado «Plan vivo» (`seguimiento/tabla-nodos.tsx:215`, como rótulo sin subrayado y no ordenable: precedente directo para los encabezados de §3.4.2).

`DataTable` (`ui/data-table.tsx`) no tiene forma de llevar una definición en un encabezado: `encabezado` (ReactNode) se ignora si la columna es `ordenable`, y el botón de ordenar ya lleva `title="Ordenar por …"` (`:130`).

### 0.6 Next 16 (guía leída en `node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md`, como pide `AGENTS.md`)

| Tema | Qué dice la `16.4.6` y qué se sigue de ella |
|---|---|
| `prefetch` | `"auto"`/`null` (por defecto): en una ruta dinámica precarga hasta el `loading.js` más cercano cuando el enlace entra en la vista; `false` nunca. `EnlaceBoton` **no fija** `prefetch`: se comporta igual que el `<Link>` que reemplaza. Dentro de una lista o tarjeta se sigue usando `EnlaceFila` con `clasesBoton()` (decisión 453) |
| `onClick` y `onNavigate` | `onNavigate` (desde la 15.3) solo corre en navegación del cliente; `onClick` corre siempre. El Registro usa `onClick={soltarVolver}` en sus «Volver»: se conserva `onClick`, que es lo que hace hoy |
| Componente de servidor | `next/link` funciona en componentes de servidor y de cliente; `not-found.tsx` es de servidor. `EnlaceBoton` y `BotonVolver` en su forma de enlace no llevan `"use client"` |

## 1. Objetivo

Que en Compras, y en Viajes y embarques, las cifras se lean alineadas y en la misma letra que el resto de la pantalla, y que una fecha se escriba siempre igual («01-dic-26»), sin que cambie nada de lo que viaja a la API, al Excel o al correo.

Que todo botón que lleva a otra pantalla, y todo «← Volver», salga del kit: el mismo aspecto, el foco visible con teclado y 44 px en el celular, sin que nadie vuelva a copiar las clases a mano.

Que quien entra todos los días vea una sola frase bajo el título y despliegue la explicación solo si la quiere, y que la definición de una magnitud se pueda leer con el dedo y con el teclado, no solo pasando el ratón; todo sin reescribir una palabra de los textos actuales.

### 1.1 Alcance

**Entra:**

1. **E1 · Cifras y fechas (B2)** (§3.1): utilidad `num` del kit y su adopción en Compras, Viajes y embarques, Proveedores, Fotos y los dos conteos del kit; formato único de fecha en pantalla (`fechaPantalla`, `fechaHoraPantalla`, `instantePantalla` en `src/lib/formato.ts`) y su adopción en las mismas pantallas.
2. **E2 · Botones del kit (B3)** (§3.2): `EnlaceBoton`, `BotonVolver` y la variante `suave` de `Button`; migración de los 15 «←» y de los **23** enlaces con aspecto de botón (9 a mano, 7 con `clasesBoton()` y 7 en constantes de clase *(rev.)*); dos pruebas estáticas que impiden que vuelvan.
3. **E3 · Explicación plegable (M7a)** (§3.3): `IntroPantalla` en el kit y su adopción en las **13** pantallas de §3.3.3 *(rev.: antes 17)*.
4. **E4 · Definiciones con `Ayuda` (M7b)** (§3.4): dos props opcionales de `Ayuda`, `ayuda` por columna en `DataTable`, y el cambio de `title` a `Ayuda` en las definiciones de Compras y en los encabezados de Planificación (corte de §3.4.3, **28** cambios *(rev.)*); el resto queda listado en el Anexo A.

**No entra:** §7.

## 2. Modelo de datos

**Sin cambios.** Ninguna tabla, columna, función ni migración. No se reserva número de migración.

Lo único nuevo que se guarda es la preferencia de E3 en el `localStorage` del navegador: clave `vector2.intro.v1.<pantalla>`, valor `"1"` (abierta) o `"0"` (cerrada). No es un dato de negocio, no identifica a nadie y nunca llega al servidor (§3.3.2).

## 3. Contratos

### 3.0 API

**Ninguna ruta nueva ni cambiada.** Guards, esquemas zod, respuestas `{ data }` y errores siguen iguales. Ningún formato de fecha de una respuesta, de un cuerpo enviado, de un parámetro de URL, de un Excel, del correo a SA ni de un `value` de `<input type="date">` cambia (regla I-1).

### 3.1 E1 · Cifras y fechas (B2)

#### 3.1.1 La utilidad `num`

En `src/app/globals.css`, junto a `@custom-variant tactil`:

```css
/* Cifras (UX 7, decisión 461): la letra normal con dígitos de ancho fijo, para que las columnas alineen sin la monoespaciada. */
@utility num {
  font-family: var(--font-sans);
  @apply tabular-nums;
}
```

- *(rev.)* **`@apply tabular-nums` y no `font-variant-numeric: tabular-nums` a mano:** así `num` se comporta exactamente como la utilidad `tabular-nums` que reemplaza (Tailwind 4 la compone con las demás utilidades `*-nums` mediante sus variables) y no las pisa si alguna vez se combinan.

- **Por qué la letra normal y no la monoespaciada, también en las tablas densas.** La queja del informe es justamente que la mono «hace las tablas más anchas y densas». Los dígitos tabulares de la letra normal alinean igual por la derecha (todos miden lo mismo) y ocupan menos: la matriz del Flujo muestra más meses sin desplazar. El cero tachado de la mono no aporta en cifras de unidades. Y como `num` es **una sola utilidad**, volver a la mono en una tabla o en toda la app es cambiar dos líneas de CSS, no 100 archivos (pregunta 1).
- **`font-family` explícita**, para que una cifra quede en la letra normal aunque un contenedor herede la mono. La `Ayuda` ya anula las cifras tabulares dentro de su recuadro (`CLASE_RECUADRO_AYUDA`: `font-sans normal-nums`), así que no la afecta.
- **Riesgo que E1 verifica antes de migrar** (§8, riesgo 1): que Geist (la letra normal) traiga los dígitos tabulares (`tnum`). Se comprueba en el navegador con `1111` y `8888` en `num`: deben medir lo mismo. Si no, `num` pasa a `font-family: var(--font-mono)` y la tanda sigue (solo se pierde el ancho ganado).
- **Adopción:** en `src/components/compras/**`, `src/app/(app)/compras/**`, `src/components/proveedores/**` y `src/components/fotos/**`, toda clase con `tabular-nums` pasa a `num` y pierde su `font-mono` si la tenía (las 113 líneas de §0.1: 91 con mono y 22 sin ella; la cifra exacta la fija R-4, que exige cero `tabular-nums` al terminar) *(rev.)*; en el kit, el conteo de `chips.tsx:49` y de `tabla-agrupada.tsx:43` pasan a `num` (son cifras; el kit es transversal, así que el conteo cambia también fuera de Compras, y se acepta). El campo de unidades de `dialogo-asignar.tsx:122` pasa a `num`. **Los códigos se quedan en `font-mono`** (filas de importador, `codigo_final`, códigos de viaje, embarque y paquete en sus campos: los 9 restantes, en lista blanca de la prueba R-4 con su motivo).
- **No entra:** Planificación, Maestros y Administración (262 `font-mono`); se adoptan en una tanda siguiente con el visto bueno de Javier sobre Compras (pregunta 4).

#### 3.1.2 El formato de fecha en pantalla

En `src/lib/formato.ts` (los helpers de presentación compartidos; hoy no tiene fechas), funciones puras sin React ni reloj:

```ts
/** Meses abreviados de la app («set», no «sep»: la misma lista que `nombreMes` de Compras). */
export const MESES_CORTOS: readonly string[];

/** Fecha de calendario `aaaa-mm-dd` (o un texto que empiece así sin zona: `2026-12-01 09:22`, o `2026-12-08T09:39`, la hora local que arma `isoALimaLocal`) → `01-dic-26`. `—` si viene `null`, `undefined` o vacía; el texto tal cual si no se entiende o si trae zona (`Z`, `±hh:mm`). Nunca convierte de zona horaria. */
export function fechaPantalla(fecha: string | null | undefined): string;

/** Fecha con hora `hh:mm` → `01-dic-26 09:22`. Si no se pasa `hora` y el texto trae una sin zona (`2026-12-08T09:39` o `2026-12-08 09:39`), la toma de ahí; sin hora, como `fechaPantalla`. Con zona, el texto tal cual. */
export function fechaHoraPantalla(fecha: string | null | undefined, hora?: string | null): string;

/** Un instante ISO con zona (`timestamptz`) en la hora de Lima, reloj de 24 horas con `hourCycle: "h23"` (la medianoche es `00:30`, nunca `24:30`) → `30-nov-26 22:00`; con `conHora = false`, solo `30-nov-26`. `—` si no hay; el texto tal cual si no se entiende. */
export function instantePantalla(iso: string | null | undefined, conHora?: boolean): string;
```

- **Forma única:** día con dos cifras, mes abreviado de `MESES_CORTOS`, año con dos cifras, separados por guiones: `01-dic-26`. Con hora, un espacio y `hh:mm` en 24 horas. Es la forma del mes que la app ya usa (`mesCorto`: `dic-26`) con el día delante.
- **Siempre con año**, también en frases y en la mini línea de tiempo (pregunta 2). Así la función no depende de «hoy» y el servidor y el cliente pintan lo mismo (sin desajuste de hidratación ni reloj en el render).
- **Fecha frente a instante.** `fechaPantalla` es para columnas `date` (fecha de compra, hitos, ingresos): nunca convierte de zona. `instantePantalla` es para `timestamptz` (`created_at`, `confirmada_por.at`, `validado_at`): convierte a Lima con `Intl.DateTimeFormat`, como `fechaHora` de hoy. Cortar un instante a sus diez primeros caracteres daría el día UTC (`2026-12-01T03:00:00Z` es el 30 de noviembre a las 22:00 en Lima): por eso `fechaPantalla` devuelve **tal cual** un texto con `T` y zona, para que el error se vea en pantalla y en R-1 en vez de pintar un día equivocado. *(rev.)* Un texto con `T` **sin** zona (`2026-12-08T09:39`) es una hora de Lima ya convertida (la forma de `isoALimaLocal`, la de un `datetime-local`): se trata como fecha con hora, sin convertir.
- **Nombre con `Pantalla`:** dice que es presentación, y evita chocar con los tres `fechaCorta` y el `textoFecha` que ya existen con otros formatos.
- **Quién no las puede importar:** `src/app/api/**` ni ningún archivo de `src/lib/**` salvo `formato.ts` (prueba R-3). Así nada de lo que viaja cambia por accidente.

**Adopción en Compras, Viajes y embarques y Proveedores (tabla de §0.2):**

| Hoy | Pasa a | Sitios |
|---|---|---|
| `compra.fecha_compra` crudo | `fechaPantalla` | `lista-compras.tsx:178` y `:293`, `detalle-compra.tsx:170`, `tablas-sin-agrupador.tsx:72`. **No** en la vista previa del importador (`importar-compras.tsx:265`): muestra el valor tal como se leyó del archivo, que es lo que hay que revisar (lista blanca de R-3) |
| `fechaHora` (`components/compras/formato.ts`) en pantalla | `instantePantalla` | las 20 llamadas de Compras, Viajes y embarques y Proveedores. `diaMesLima` deja de reinterpretar la salida de `fechaHora` y pasa a `instantePantalla(iso, false)`. Los mensajes de validación de la fecha del OK de SA (`vista-correo-sa.ts:240`, `:257`, `:258`) también; el asunto y el cuerpo del correo no |
| `etiquetaDiaMes`, `fechaCorta` y `fechaHoraCorta` de `vista-fechas.ts` | `fechaPantalla` / `fechaHoraPantalla` | Próximo hito (`vista-linea-tiempo.ts:122`), frases de embarque, Por cerrar, diálogos y `vista-barrer.ts:222`. Los dos de `vista-fechas.ts` conservan su firma (`hoy` queda sin uso y marcado así) o se reemplazan sus llamadas: lo decide quien construye; R-1 fija la salida |
| `etiquetaFecha` vía `textoFechaHito`, `fechaDeHito`, `notasDeHito` («Era …»), `vista-fechas.ts:295` y `textoFecha` de `vista-agrupadores.ts` | `fechaPantalla` / `fechaHoraPantalla` | Línea de tiempo del embarque y de la compra, diálogos de fechas y de ingreso del paquete, viajes y embarques |
| `diaMes`, `fechaLarga` | `fechaPantalla` | Mini línea de la tarjeta y su `descripcion` para el lector, «Validado por … el …», «en CD desde …» y las tres frases de Por cerrar (`vista-por-cerrar.ts:178`, `:320` y `:359`) *(rev.)* |
| `textoFechaLlegada` con día | `fechaPantalla` del día | Llegadas del Flujo: `15-nov-26`; sin día sigue `nov-26` (es un mes) |
| `fechaHoraCortaLima` *(rev.)* | `instantePantalla` | `vista-correo-sa.ts:93` y `:119` (estado del correo a SA y «Enviado … el …»). La función se borra; su caso «no es fecha» pasa a R-1 con `instantePantalla` |
| `r.fecha_recepcion` crudo *(rev.)* | `fechaPantalla` | `detalle-compra.tsx:446` (tabla de recepciones) |
| `parametros.updated_at.slice(0, 10)` *(rev.)* | `instantePantalla(…, false)` | `dialogo-parametros.tsx:179`; corrige además el día UTC (§0.2) |

- **Las funciones de `src/lib/compras/agrupadores/fechas.ts` y `hitos.ts` no cambian** (`etiquetaFecha`, `etiquetaDiaMes`, `textoEstadoHito`): las usan el servidor y el Excel. Los avisos que arma el servidor seguirán diciendo «el 04-dic», sin año, junto a fechas «04-dic-26» de la pantalla; se acepta y queda como pregunta 3.
- *(rev.)* **Mini línea de la tarjeta a 320 px:** «04-dic-26» a 11 px mide unos 52 px y cada columna de la mini línea (`mini-linea-tiempo.tsx:13`, `grid-cols-5`) unos 51 px. Se fija desde ya: la fecha de cada punto (`mini-linea-tiempo.tsx:29`) pasa a `num text-[10px] min-[360px]:text-[11px]` (10 px por debajo de 360 px de ancho, 11 px como hoy desde ahí). Nunca se acorta el formato (pregunta 2).
- **Consecuencia en un `title`:** en el próximo hito del Registro, el `title={p.fechaCompleta}` (`lista-compras.tsx:43`) daba la fecha completa que la celda no mostraba. Con la fecha completa a la vista sobra y se quita (es el único `title` que toca E1).
- **Pruebas existentes que fijan formatos viejos** se actualizan en E1 con la salida nueva; la lista por etapa y la regla para tocarlas están en §6.1.1 *(rev.)*. Las que fijan el formato del servidor o del Excel **no se tocan**: si alguna falla, E1 cambió algo que viaja.

### 3.2 E2 · Botones del kit (B3)

#### 3.2.1 `Button`: tipos exportados y variante `suave`

- `button.tsx` exporta `type Variante` y `type Tamano` (los necesitan `EnlaceBoton` y `BotonVolver`).
- Variante nueva **`suave`**: `border border-marca/40 bg-marca-suave text-marca-oscura hover:bg-marca-suave/70`, las clases exactas de «← Volver al hueco» (`registro-panel.tsx:388`), que hoy no tiene equivalente en el kit. Es el aspecto de la acción de regreso destacada del recorrido hueco → compra (08i); el contraste es el que ya tiene en producción.

#### 3.2.2 `EnlaceBoton` (`src/components/ui/enlace-boton.tsx`, nuevo, sin `"use client"`)

```ts
EnlaceBoton({ variante = "primario", tamano = "md", className = "", ...props }: ComponentProps<typeof Link> & { variante?: Variante; tamano?: Tamano })
// → <Link {...props} className={clasesBoton({ variante, tamano, className })} />
```

- Mismos valores por defecto que `Button` (`primario`, `md`), para que cambiar uno por otro no cambie el aspecto.
- No toca `prefetch` (§0.6). **No se usa dentro de listas, tablas ni tarjetas:** ahí sigue `EnlaceFila` con `clasesBoton()` (decisión 453), como `tarjeta-hueco.tsx:147`.
- Un `<a>` que no es navegación interna (el `mailto` de `dialogo-correo-sa.tsx:166`) sigue con `clasesBoton()`.

#### 3.2.3 `BotonVolver` (`src/components/ui/boton-volver.tsx`, nuevo, sin `"use client"`)

```ts
type PropsVolver = {
  children: ReactNode;                         // el texto SIN la flecha: «Volver a la lista»
  variante?: "secundario" | "suave" | "fantasma"; // por defecto "secundario"
  tamano?: Tamano;                             // por defecto "sm"
  className?: string;
} & (
  | { href: ComponentProps<typeof Link>["href"]; onClick?: MouseEventHandler<HTMLAnchorElement> } // enlace (EnlaceBoton)
  | { href?: undefined; onClick: () => void; disabled?: boolean }                                    // acción (Button)
);
```

- Pinta `<span aria-hidden="true">←</span>` seguido del texto: lo visible sigue siendo «← Volver a la lista»; el nombre accesible pasa a ser «Volver a la lista» (hoy un lector dice «flecha izquierda, Volver a la lista»).
- Forma de enlace cuando volver es cambiar la URL (los 6 de Compras); forma de botón cuando volver es una acción con lógica (Nueva compra, que pregunta antes de salir sin guardar; el detalle de proveedor; los detalles de Planificación que llaman a `onVolver`).
- Por defecto `secundario` y `sm` (32 px, 44 en táctil), el aspecto de los 6 de Compras.

#### 3.2.4 Migración

| Sitio | Hoy | Pasa a |
|---|---|---|
| `flujo-panel.tsx:470`, `panel-embarques.tsx:86`, `panel-viajes.tsx:77` | `<Link>` a mano, h-8 | `BotonVolver href` |
| `registro-panel.tsx:360` y `:384` | `<Link>` a mano con `onClick={soltarVolver}` | `BotonVolver href onClick={soltarVolver}` |
| `registro-panel.tsx:388` | `<Link>` a mano, `marca-suave` | `BotonVolver href variante="suave"` |
| `nueva-compra.tsx:186` | `Button` con texto en ternaria | `BotonVolver onClick disabled` con `{hueco ? "Volver al hueco" : "Volver a Compras"}` |
| `detalle-proveedor.tsx:77`, `detalle-agrupacion.tsx:350`, `gm-ia-detalle.tsx:233` y `:353` | `Button secundario sm` | `BotonVolver onClick` |
| `detalle-gm.tsx:95` y `:269` | `Button fantasma sm` | `BotonVolver onClick variante="fantasma"` |
| `detalle-marca.tsx:121` | `Button fantasma` (md) | `BotonVolver onClick variante="fantasma" tamano="md"` |
| `lamina.tsx:133` | `Button secundario` con `h-11! lg:hidden` | `BotonVolver onClick tamano="md" className="h-11! lg:hidden"` |
| `flujo-panel.tsx:312`, `huecos-panel.tsx:157`, `arbol-panel.tsx:179`, `catalogos-panel.tsx:57`, `cabecera-viva.tsx:101` | `<Link>` a mano, h-10 | `EnlaceBoton variante="secundario"` |
| `tablero-panel.tsx:54` y `:63` | `<Link>` a mano, primario h-11 | `EnlaceBoton className="h-11!"` (como `pestana-laminas.tsx:70`) |
| `detalle-gml.tsx:101` | `<Link>` a mano, h-11 | `EnlaceBoton variante="secundario" className="h-11!"` |
| `detalle-proveedor.tsx:204` | `<Link>` a mano, h-8 | `EnlaceBoton variante="secundario" tamano="sm"` |
| Los 7 `Link` con `clasesBoton()` de §0.3 | `<Link className={clasesBoton(…)}>` | `EnlaceBoton` con las mismas opciones |
| `tarjeta-hueco.tsx:141` | `span aria-hidden` con clases copiadas | `span aria-hidden` con `clasesBoton({ variante: "secundario", tamano: "sm" })` |
| `seguimiento-panel.tsx:64` (`BOTON_ENLACE` de `:56`) *(rev.)* | `<Link>` con constante, primario h-11 | `EnlaceBoton className="h-11!"`; se borra la constante |
| `fotos-panel.tsx:195` («Volver a Proyección», `CLASE_ENLACE` con `h-10`) *(rev.)* | `<Link>` con constante | `EnlaceBoton variante="secundario"` (md, 40 px) |
| `fotos-panel.tsx:266` («Comparar dos fotos») *(rev.)* | `<Link>` con constante | `EnlaceBoton variante="secundario" tamano="sm"` |
| `fotos-panel.tsx:142`, `:146`, `:169` y `:173` (dentro de las listas de fotos) *(rev.)* | `<Link>` con constante | `EnlaceFila className={clasesBoton({ variante: "secundario", tamano: "sm" })}` (decisión 453: dentro de una lista, sin precarga; dejan de precargar y se acepta). Se borra `CLASE_ENLACE` |

- **Cuenta *(rev.)*:** 19 enlaces pasan a `EnlaceBoton` (9 a mano, 7 con `clasesBoton()`, el de Seguimiento y 2 de Fotos) y 4 a `EnlaceFila` con `clasesBoton()`; más los 15 «←» a `BotonVolver`.
- *(rev.)* **«Volver…» sin flecha** (`comparar-panel.tsx:117` «Volver a Fotos», `fotos-panel.tsx:195` «Volver a Proyección», `registro-panel.tsx:766` «Volver al hueco»): pasan a `EnlaceBoton`, no a `BotonVolver`, porque hoy no llevan flecha y ponérsela cambiaría el texto visible. Se aceptan así.
- **Los de Planificación conservan su variante y su tamaño**: esta tanda los pasa al kit, no los rediseña (pregunta 5).
- **Cambio visible aceptado:** los enlaces que eran a mano ganan el `focus-visible` y los 44 px en táctil del kit (decisión 357). En escritorio con ratón se ven igual (salvo `gap-2` y `transition-colors`, imperceptibles).
- **Criterio para los `<button>` sueltos:** se migran a `Button` solo si tienen **aspecto de botón del kit** (borde o fondo, esquinas redondeadas y alto fijo) **y** están en una pantalla que esta tanda ya toca. En las pantallas tocadas no hay ninguno así (§0.3): son enlaces dentro de un texto, que deben seguir pareciendo enlaces, o controles propios con su `aria`. **No se migra ningún `<button>` en esta tanda.** Un componente del kit para «botón con aspecto de enlace» (los «Recargar», «Ver todas») queda para otra tanda (§7).

#### 3.2.5 Pruebas estáticas que impiden que vuelvan (con el analizador de TypeScript, como la 424)

- **«←» a mano:** en `src/**/*.tsx`, fuera de `src/components/ui/boton-volver.tsx`, ningún `JsxText` ni literal de texto (incluidas las plantillas y `{"←"}`) que empiece por `←` seguido de espacio, ni la entidad `&larr;` ni el escape `\u2190` *(rev.)*, salvo «← Anterior» en `navegar-agrupaciones.tsx` y `linea-tab.tsx` (lista blanca con motivo: paginación). Los comentarios no cuentan.
- **Enlace con clases de botón a mano** *(rev.: ampliada)*: fuera de `src/components/ui/`, ningún literal de texto (cadena o plantilla, esté en un `className`, en una constante o donde sea) que tenga a la vez `inline-flex`, `rounded-md` y (`border` o `bg-marca`). Así caen también las constantes como `BOTON_ENLACE` y `CLASE_ENLACE`. Lista blanca con motivo: `layout/boton-menu.tsx` (el botón ☰ del menú, un `<button>` propio con su `aria`) y `dialogo-respuesta-sa.tsx` (la etiqueta de una opción de radio, que no es enlace ni botón). Usar `clasesBoton()` no lo dispara.

### 3.3 E3 · Explicación plegable (M7a)

#### 3.3.1 El componente: `src/components/ui/intro-pantalla.tsx` (nuevo, `"use client"`)

```ts
IntroPantalla({ pantalla, resumen, children, className }: {
  pantalla: string;      // id estable y único de la pantalla: "compras.huecos", "planificacion.proyeccion"…; arma la clave de localStorage
  resumen: ReactNode;    // la primera frase del párrafo de hoy, TAL CUAL (con su punto final)
  children: ReactNode;   // el resto del párrafo, TAL CUAL
  className?: string;
})
```

Marcado (sin envoltorio extra; va donde hoy está el `<p>`, dentro del bloque del `<h1>`):

```
<p class="mt-1 text-sm text-tinta-suave">
  {resumen}{" "}
  <button type="button" aria-expanded="false|true" aria-controls="{id}" class="…">¿Cómo se lee esta pantalla?<span aria-hidden> ▸|▾</span></button>
</p>
<div id="{id}" hidden={!abierta} class="mt-1 text-sm text-tinta-suave">{children}</div>
```

| Pieza | Diseño |
|---|---|
| Rótulo | «¿Cómo se lee esta pantalla?», **el mismo abierto y cerrado** (es el único texto nuevo de la tanda); el estado lo dicen `aria-expanded` y el triángulo (▸ cerrado, ▾ abierto), que es `aria-hidden` |
| Botón | En línea, al final de la primera frase: `font-medium text-marca-oscura underline underline-offset-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:py-3`. En táctil, el relleno vertical de un elemento en línea agranda el área de toque sin cambiar el alto de la línea (WCAG 2.5.8 exime además a los controles dentro de un texto) |
| El resto | En un `div` aparte, no dentro del `<p>`: así acepta cualquier contenido (negritas, enlaces) y el botón **no se mueve** al abrir. Va siempre en el DOM con `hidden`: `aria-controls` apunta a algo que existe y el texto no se pierde. El `id` sale de `useId` |
| Por defecto | **Cerrada** para todos (pregunta 6). Quien entra todos los días es quien más pierde con el párrafo entero; quien entra por primera vez ve la primera frase y el rótulo que lo invita a leer más |
| Teclado y lector | Un `<button>` nativo: Tab llega, Enter o Espacio abren y cierran, el foco se queda en el botón. El lector anuncia «contraído» o «expandido» |
| `className` *(rev.)* | Se suma a las clases de **los dos** elementos, el `<p>` y el `<div>`: un ancho máximo que hoy lleva el `<p>` (como el `max-w-3xl` de algunas pantallas) limita también el resto del texto |
| Dónde no va | Dentro de otro `<p>` ni de un botón (pinta un `<p>` y un `<div>`). Si el párrafo de hoy es una sola frase, no se usa (Registro, Viajes y embarques) |

#### 3.3.2 Recordar el estado sin desajuste de hidratación

- **Almacén:** `crearAlmacenMenu` (`components/layout/menu-plegado.ts:32-62`, decisión 417) ya resuelve leer y escribir `localStorage` en `try/catch`, con memoria de respaldo y aviso a suscriptores, pero está atado al tipo del menú. E3 lo **extrae** a `src/lib/almacen-local.ts` como `crearAlmacenLocal(obtener)` con `leer(clave): string` y `escribir(clave, texto: string)` (mismas garantías: nunca lanza, `""` si no puede leer); `crearAlmacenMenu` queda como envoltorio que serializa su estado, con la misma firma, y las pruebas del menú (`tests/ux3.menu.test.ts`) pasan **sin cambios**.
- **Lectura tras montar:** `useSyncExternalStore(almacen.suscribir, () => almacen.leer(clave), () => null)`. En el servidor y en la hidratación la foto es `null` → cerrada: el HTML del servidor y el primer pintado del cliente son idénticos. Justo después React vuelve a pintar con lo guardado. Ningún `window` ni `localStorage` en el cuerpo del render.
- **Lectura tolerante:** `leerIntro(texto): boolean | null` (pura): `"1"` → abierta, `"0"` → cerrada, cualquier otra cosa → `null` (el defecto, cerrada).
- **Escritura:** al pulsar, se guarda lo contrario de lo que se ve. Antes de hidratar el botón no responde, así que no hay escritura antes de leer.
- **Clave por pantalla y navegador, no por perfil:** `vector2.intro.v1.<pantalla>`. Es una preferencia de lectura sin efecto en lo que cada rol ve (a diferencia del menú, cuyos bloques cambian por rol, 417), y los paneles no reciben el `perfil.id` (habría que pasarlo por 13 pantallas para casi nada). Dos personas que comparten navegador comparten también si leen la explicación (pregunta 6).
- **Parpadeo aceptado:** en una carga completa, quien dejó una explicación abierta la ve cerrada un instante. Es el mismo trato que el menú (417). Navegar entre pantallas no recarga y no parpadea.

#### 3.3.3 Pantallas

**Criterio:** párrafo bajo el `<h1>` de **más de 180 caracteres y de más de una frase**, que no sea de un importador **y cuya primera frase no pase del 60 % del párrafo** *(rev.)*. Salen **13** (tabla de §0.4 sin Viajes y embarques, que es una sola frase; sin Importar compras ni Migración del prototipo, que son importadores; y sin las cuatro de abajo):

| Compras (2) | Planificación (6) | Maestros (3) | Administración (2) |
|---|---|---|---|
| `compras.huecos`, `compras.proveedores` | `planificacion.proyeccion`, `planificacion.seguimiento`, `planificacion.aprobacion-direccion`, `planificacion.curvas`, `planificacion.marcas-barrer`, `planificacion.comparar` | `maestros.intercompany`, `maestros.marcas`, `maestros.precios-objetivo` | `administracion.aprobadores`, `administracion.ia` |

*(rev.)* **Esperan cuatro pantallas** cuya primera frase es casi todo el párrafo: Flujo mensual (211 de 283 caracteres, 75 %), Mesa de decisión anual (195 de 260, 75 %), Fotos de la proyección (194 de 278, 70 %) y Revisión de estacionalidad por línea (206 de 298, 69 %). Plegarlas escondería menos de un tercio del texto a cambio de un botón más; se adoptan sin tocar el componente cuando Javier acorte su primera frase (preguntas 7 y 14). De las 13 que entran, la proporción más alta es la de Aprobación de dirección (137 de 247, 55 %).

- **Partición literal, a mano:** `resumen` es el texto de hoy hasta el primer punto que cierra una oración (incluido); `children`, todo lo que sigue, carácter por carácter. Si la primera frase tiene texto dinámico o un elemento (un `<strong>`, un `{rol}`), va entero en `resumen`. Las líneas dinámicas que hoy siguen al párrafo (origen de la proyección en Huecos y Flujo, avisos) **no** entran en el plegado: siguen a la vista.
- **Lo que se gana depende del texto, que no se poda en esta tanda.** En Huecos queda a la vista una frase de 71 caracteres de 288; la primera frase más larga de las 13 es la de Marcas y agrupaciones (169 de 315). Acortar primeras frases es reescribir y se hace con Javier (pregunta 7).

### 3.4 E4 · Definiciones con `Ayuda` (M7b)

#### 3.4.1 La regla

| Categoría (§0.5) | Qué se hace |
|---|---|
| **D1 · Definición en un encabezado, una leyenda o el rótulo de una fila** | → `Ayuda`, **con el mismo texto** que el `title` (mismas constantes: `AYUDA_SENAL`, `AYUDA_POSIBLES`, `titulos.var`…). El elemento convertido pierde su `title` (decisión 445: un solo globo) |
| **D2 · Definición en el detalle de un registro** (una compra, una fila del flujo, un hueco en Nueva compra) | → `Ayuda`, igual que D1 |
| **D3 · Definición repetida en cada fila o tarjeta de una lista** (Registro, Flujo, Huecos, Llegadas, Embarques), **o en cada ítem de un grupo dentro de un registro** *(rev.)* (la tarjeta de cada factor en Factores, `factores-tab.tsx:135-143`, repetida por factor en `:216`; el estado de cada hito en la línea de tiempo de la compra, `linea-tiempo-compra.tsx:113`, hasta unos 18 por compra) | **Se queda el `title`**. Una `Ayuda` por fila serían decenas de paradas más del tabulador en una lista de 60, y la definición ya está en la `Ayuda` del encabezado o de la leyenda cuando existe. Anotado como pregunta 9 |
| **A · Aviso o dato de una fila o celda** | Se queda `title` (su texto cambia con el dato; no es una definición) |
| **C · Dentro de un control** (chip, botón, enlace, opción) **o dentro de un `<summary>`** *(rev.)* | Se queda `title`: un botón no puede ir dentro de otro (los chips de etapa del Registro, `barra-filtros-compras.tsx:167-168`; los chips de salud, `proyeccion/chips-salud.tsx`), y un `<summary>` ya es el control que abre su `<details>` (el sello de señal de `detalle-fila.tsx:145`). Si la definición hace falta en táctil, se agrega **al lado, como hermano y nunca dentro**, el «?» de una `Ayuda` con el mismo texto, y el control conserva su `title` (en esta tanda, solo el chip «fuera del horizonte» de las Llegadas, `tabla-llegadas.tsx:253`; pregunta 13) |
| **B · Acción o motivo de un botón deshabilitado** | Se queda `title` (pregunta 10: en táctil no se ve; mostrarlo como texto es otra tanda) |
| **T · Texto truncado** y **R · accesible** | Se quedan: es su uso correcto |

**No se escribe ninguna definición nueva.** Donde una magnitud no tiene `title` hoy (p. ej. «IMI» o «Saldo 6 m» en la lista del Flujo), no se le agrega `Ayuda` aunque el texto exista en otro sitio: sumar ayuda donde no la había queda como candidato (§7).

#### 3.4.2 Cambios del kit

**`Ayuda`** (`ui/ayuda.tsx`) gana dos props opcionales; sin ellas pinta exactamente lo de hoy (las pruebas de `tests/ux5.ayuda.test.ts` pasan sin cambios):

| Prop | Valores | Para qué |
|---|---|---|
| `forma` | `"bloque"` (por defecto: `block w-full`, como hoy) · `"linea"` (`inline-flex w-auto items-center gap-1.5`) | Disparadores que van en una fila: los ítems de la leyenda de señal, un sello o un `Badge`. Reemplaza el `inline-flex! w-auto!` que hoy pone a mano `ChipCambio` (`tabla-filas.tsx:92`), que puede pasar a `forma="linea"` |
| `alineacion` | `"izquierda"` (por defecto: `text-left`, como hoy) · `"heredada"` (`[text-align:inherit]`) | Un rótulo de encabezado numérico alineado a la derecha: el `<button>` no hereda la alineación de su celda. Reemplaza el `text-right!` de `CLASE_ROTULO_PLAN_VIVO` |

*(rev.)* **La clase del disparador se arma por partes, no se le agregan clases al final.** Hoy `CLASE_DISPARADOR_AYUDA` es una cadena fija (`block w-full cursor-help text-left underline decoration-dotted …`, `ayuda.tsx:156`). Agregar `inline-flex` o `[text-align:inherit]` detrás no sirve: en Tailwind 4 dos utilidades de la misma propiedad no se resuelven por su orden en el atributo, sino por el de la hoja. Con las props, la cadena se compone: `forma` aporta `block w-full` o `inline-flex w-auto items-center gap-1.5`; `alineacion` aporta `text-left` o `[text-align:inherit]`; el resto (`cursor-help underline decoration-dotted underline-offset-2`, el foco y `tactil:min-h-11`) es común. Con los valores por defecto la cadena es **idéntica, carácter por carácter, a la de hoy** (se conserva la constante exportada y R-13 compara contra ella); con `alineacion="heredada"` no aparece `text-left` y con `forma="linea"` no aparecen `block` ni `w-full` (R-13).

**`DataTable`** (`ui/data-table.tsx`): `Columna<T>` gana `ayuda?: string`.

- Columna **no ordenable** con `ayuda`: el contenido del encabezado (`encabezado ?? titulo`) se vuelve el `disparador` de una `Ayuda` con `titulo = c.titulo`, `alineacion="heredada"` y las clases que hacen que se vea como sus vecinos (`uppercase tracking-wide`: un `<button>` no hereda el `text-transform` del `<thead>`), **con** el subrayado punteado (445: es lo que dice «esto se toca»).
- Columna **ordenable** con `ayuda`: **no se admite en esta tanda** *(rev.)*, porque ningún sitio del corte la necesita. El tipo lo impide (una unión discriminada: `ayuda` solo si `ordenable` no es `true`) y R-14 lo comprueba. Si un día hace falta, el diseño es un «?» hermano del botón de ordenar, nunca dentro.
- La `unidad` sigue debajo, fuera del botón.
- *(rev.)* **«Posibles»** (lista del Flujo, `lista-filas.tsx:96`, y Totales por grupo, `totales-grupo.tsx:124`; las dos columnas son no ordenables, `text-right` y con `unidad: "u"`) pasa a `ayuda: AYUDA_POSIBLES` de la columna, con `encabezado: <span className="text-tinta-suave">Posibles</span>` para conservar el gris. Se **borra `EncabezadoPosibles`** de `posibles.tsx`, y con él su `sr-only` y su `span relative`: el recuadro de la `Ayuda` ya está en el DOM. `AYUDA_POSIBLES` se queda donde está.
- «Plan vivo» (`seguimiento/tabla-nodos.tsx:209-218`) pasa a usar `ayuda` de la columna: gana el subrayado punteado y se borra `CLASE_ROTULO_PLAN_VIVO` (pregunta 11).

Las tablas hechas a mano (la Matriz y Por línea de Proyección, decisión 441; Años del Niño, Candidatas, Composición) usan `Ayuda` directamente en su `th` con `disparador`, `alineacion="heredada"` y las clases de sus encabezados vecinos.

#### 3.4.3 Corte de esta tanda

**Entra (28 cambios *(rev.: antes 33)*: 26 `title` que pasan a `Ayuda`, el chip de las Llegadas que conserva su `title` y gana un «?» al lado, y un `title` que se quita sin más):**

*Compras (6 sitios):*

| Sitio | Qué es | Cómo queda |
|---|---|---|
| `tabla-matriz.tsx:83` (leyenda de la señal, 3 ítems) | `AYUDA_SENAL` de falta, quiebre y exceso (D1) | Cada ítem (franja + palabra) es el disparador de una `Ayuda forma="linea"` con `titulo = ETIQUETA_SENAL[s]`. La leyenda pasa de `<p>` a `<div>` con las mismas clases (la `Ayuda` no puede ir dentro de un `<p>`) |
| `posibles.tsx:10` (`EncabezadoPosibles`, en la lista del Flujo y en Totales por grupo) | `AYUDA_POSIBLES` (D1); hoy ya **parece** tocable (subrayado punteado) pero solo responde al ratón | *(rev.)* `ayuda` de la columna de `DataTable` en `lista-filas.tsx:96` y `totales-grupo.tsx:124`; se borra `EncabezadoPosibles` con su `sr-only` (§3.4.2) |
| `tabla-llegadas.tsx:253` *(rev.)* | Explicación del chip «fuera del horizonte»: el `span` con `title` envuelve un `ChipFiltro` (regla C) | El `span` con `title` **se queda**. Al lado del chip, como hermano y nunca dentro, una `Ayuda` con el disparador «?» de siempre, `titulo={fuera.etiqueta}` y el mismo texto («Ingresan después del final del horizonte: no entran en el cuadre»). Pregunta 13 |
| `detalle-compra.tsx:177` | Sello «Sin aprobación», `AYUDA_SIN_APROBACION` (D2) | `Ayuda forma="linea"` con el `Badge` como disparador |
| `detalle-fila.tsx:81` y `recuadro-hueco.tsx:72` | Sello de señal en el detalle de una fila y en el recuadro del hueco de Nueva compra, `AYUDA_SENAL` (D2) | `SelloSenal` gana `conAyuda?: boolean`: con él, el sello es el disparador; sin él sigue con `title`: en las listas (`lista-filas.tsx:75` y `:216`, `tarjeta-hueco.tsx:87`; D3) y en el sello que va **dentro del `<summary>`** de `detalle-fila.tsx:145` (regla C) *(rev.)* |

*(rev.)* Salen del corte: `linea-tiempo-compra.tsx:113` (estado de cada hito, repetido por hito: D3) y el sello de `detalle-fila.tsx:145` (dentro de un `<summary>`: C).

*Planificación, encabezados y rótulos de tabla (22: 21 pasan a `Ayuda` y 1 solo pierde su `title`):*

| Archivo | Sitios (con el rótulo visible de hoy) |
|---|---|
| `proyeccion/matriz-tab.tsx` | `th` de `:331` («Venta a la fecha»), `:352` («Var.», `titulos.var`), `:355` («Crec. sobre {y} corregido», `titulos.crec`), `:358` («Crec. sobre {y} real», `titulos.real`), `:363` («Meta {y+1}») y `:366` («Desvío frente a la meta», `TITULO_DESVIO_META`) |
| `proyeccion/tabla-filas.tsx` | `th` de `:258` («Crec.») *(rev.)* |
| `proyeccion/columnas-ia.tsx` | `th` de `:186` («Natural IA»), `:189` («IA con meta»), `:192` («Absorbido») y `:195` («Brecha») |
| `aprobacion-direccion/puente.tsx` | Rótulo de cada paso (`:30`), sello «diferencia» (`:34`, `AYUDA_DIFERENCIA`) y encabezados por género × mundo (`:67`, que pasan a `ayuda: c.ayuda` de la columna). Marcado: abajo *(rev.)* |
| `curvas-estacionalidad/anios-nino-tab.tsx` | `th` de `:62` a `:65` |
| `curvas-estacionalidad/candidatas-tabla.tsx` | `th` de `:77` y `:83` |
| `curvas-estacionalidad/composicion-card.tsx` | `th` de `:369` |
| `aprobacion-direccion/tabla-desglose.tsx` *(rev.)* | Rótulo de fila de `:58`: **solo se quita el `title`**. Su definición ya está escrita a la vista debajo del nombre (`:63`), así que una `Ayuda` la repetiría |

*(rev.)* Salen del corte los tres rótulos de `proyeccion/factores-tab.tsx` (`:135`, `:139` y `:143`): están en `TarjetaFactor`, que se repite por factor (`:216`), así que son D3 y se quedan.

**Marcado del puente** *(rev.)*. Hoy (`puente.tsx:30-38`) el rótulo del paso va en un `span relative` con `title` y un `sr-only` con la misma ayuda, y el sello «diferencia» va **dentro** de ese span, con su propio `span relative`, `title` y `sr-only`. Queda como dos `Ayuda` **hermanas**, sin `span relative` ni `sr-only` (el recuadro de cada una ya está en el DOM). Ilustrativo, no es código para copiar:

```tsx
<>
  <Ayuda forma="linea" titulo={f.etiqueta} disparador={f.etiqueta}>{f.ayuda}</Ayuda>
  {f.diferencia && (
    <Ayuda forma="linea" titulo="diferencia" className="ml-2" disparador={<Badge tono="alerta">diferencia</Badge>}>{AYUDA_DIFERENCIA}</Ayuda>
  )}
</>
```

(`className` de `Ayuda` ya existe y va al botón, `ayuda.tsx:26`.) El encabezado de `:67` deja su `<span title>` y la columna pasa a `ayuda: c.ayuda` (§3.4.2; las columnas del puente no son ordenables).

**Queda listado para después (Anexo A):** todo lo de categoría A, B, C, D3 (con Factores y los estados de hito de la compra *(rev.)*), T y R; las definiciones D1 y D2 de Planificación que no son encabezados (Curvas género × mundo, venta por tienda, crecimientos, tabla mensual de Dirección, Marcas al barrer…), las de Maestros (agrupación GMLE, intercompany, tiendas, marcas) y las del menú (`sidebar.tsx:192` y `:205`). **Por qué el corte aquí:** Compras es lo que usa el comprador en el celular, que es donde el `title` no existe; los encabezados de Proyección son las definiciones que más se consultan en Planificación y no repiten por fila. El resto de D1 son pocos por pantalla y se pueden hacer en una tanda corta cuando Javier vea cómo queda esto.

#### 3.4.4 Importadores (M7c)

**No se tocan en esta tanda.** Convertir su descripción en «una lista de 3 pasos» (lo que propone el informe) es reescribirla, y plegarla esconde instrucciones que se necesitan justo en el momento de importar (una vez al mes, con la plantilla delante). Quedan igual las descripciones de tarjeta de los 11 importadores de §0.4 y los párrafos de «Importar compras» y «Migración del prototipo». Si Javier quiere plegarlas, `IntroPantalla` sirve tal cual para los párrafos bajo el título; para las descripciones de `Card` habría que darle a `Card` una forma de recibirla (pregunta 8).

## 4. Pantallas: qué ve cada rol

Nada cambia según el rol: cada persona ve los cambios en las pantallas que ya ve.

| Rol | Dónde lo nota |
|---|---|
| Comprador | Registro, detalle de compra, Nueva compra, Flujo, Huecos, Viajes y embarques, Proveedores, Fotos: fechas «01-dic-26», cifras en la letra normal, «Volver» del kit, explicación plegada en Huecos y Proveedores (el Flujo espera, §3.3.3 *(rev.)*), y definiciones con «toque» en la leyenda de señal, «Posibles», el sello de señal del detalle, «Sin aprobación» y el «?» junto al chip «fuera del horizonte» de las Llegadas *(rev.)* |
| Planner y gerente de compras | Lo del comprador, más: explicación plegada en seis pantallas de Planificación y tres de Maestros *(rev.)*; definiciones con toque en los encabezados de la Matriz, Por línea, columnas de IA, el puente de Dirección, Años del Niño, Candidatas y Composición; botones-enlace del kit en Proyección, Fotos, Dirección, Seguimiento y Árbol |
| Admin | Lo del planner, más la explicación plegada en Aprobadores de compras y Motor de IA, y las fechas nuevas en los textos del correo a SA y de las etapas que muestra Aprobadores (importa `vista-correo-sa.ts` y `vista-etapas.ts`) *(rev.)* |

**Validaciones que se muestran:** ninguna nueva. Los mensajes de validación con fecha (la fecha del OK de SA, el orden de las fechas de un embarque, el ingreso de un paquete antes de la llegada) dicen la fecha con el formato nuevo cuando los arma la pantalla, y con el de siempre cuando los arma el servidor.

## 5. Reglas de negocio (invariantes que el código garantiza y vitest prueba)

| # | Invariante | Prueba |
|---|---|---|
| I-1 | Ningún formato de fecha que sale de la pantalla cambia: respuestas y cuerpos de la API, URL, `value` de `<input type="date">`, Excel (celdas y la hoja de línea de tiempo), asunto y cuerpo del correo a SA, portapapeles. `etiquetaFecha`, `etiquetaDiaMes`, `textoEstadoHito` y `FORMATO_FECHA_EXCEL` dan lo mismo que hoy | R-2, R-3 |
| I-2 | Toda fecha pintada en Compras, Viajes y embarques y Proveedores sale de `fechaPantalla`, `fechaHoraPantalla` o `instantePantalla`, con las excepciones de la lista blanca de R-3 (vista previa del importador y vista previa de la respuesta de SA, que muestran lo leído o lo que se guardará) *(rev.)* | R-1, R-3 |
| I-3 | `fechaPantalla` nunca convierte de zona; `instantePantalla` siempre convierte a Lima | R-1 |
| I-4 | En Compras y en los conteos del kit, toda cifra lleva `num` y ninguna `font-mono`; `font-mono` queda solo para los códigos de la lista blanca | R-4, R-5 |
| I-5 | Fuera del kit no hay «←» escrito a mano (salvo «← Anterior»), y la flecha de `BotonVolver` no se lee | R-7, R-8 |
| I-6 | Fuera del kit no hay enlaces con clases de botón copiadas | R-9 |
| I-7 | `IntroPantalla` conserva el texto entero en el DOM; el render del servidor y la hidratación pintan cerrada; nunca lanza si `localStorage` falla; solo guarda `"1"` o `"0"` | R-10, R-11 |
| I-8 | Cada `Ayuda` nueva muestra el mismo texto que el `title` que reemplaza, el elemento convertido ya no lleva `title` (salvo el control de la regla C, que lo conserva y gana un «?» hermano *(rev.)*), y ningún botón queda dentro de otro ni dentro de un `<summary>` | R-14, R-15, R-16 |
| I-9 | No cambia ningún texto visible salvo el rótulo «¿Cómo se lee esta pantalla?» y la forma de las fechas | Revisión de QA con `git diff --word-diff` (§6.2) |

## 6. Criterios de aceptación / hito de prueba

### 6.1 Plan de pruebas (vitest en `node`, sin DOM: `renderToStaticMarkup` y funciones puras; sin dependencias nuevas)

Archivos sugeridos: `tests/ux7.fechas.test.ts`, `tests/ux7.cifras.test.ts`, `tests/ux7.botones.test.ts`, `tests/ux7.intro.test.ts`, `tests/ux7.ayuda.test.ts`.

| # | Prueba |
|---|---|
| R-1 | `fechaPantalla`: `2026-12-01` → `01-dic-26`; `2026-09-05` → `05-set-26`; `2027-01-31` → `31-ene-27`; `2026-12-01 09:22` → `01-dic-26`; `2026-12-01T03:00:00Z` → tal cual; `null`, `undefined` y `""` → `—`; `abc` → `abc`. `fechaHoraPantalla("2026-11-05", "09:22")` → `05-nov-26 09:22` y con hora `null` → `05-nov-26`. `instantePantalla("2026-12-01T03:00:00Z")` → `30-nov-26 22:00` y con `false` → `30-nov-26`; `instantePantalla("2026-10-14T15:02:00.000Z")` → `14-oct-26 10:02`. *(rev.)* Medianoche: `instantePantalla("2026-12-01T05:30:00Z")` → `01-dic-26 00:30` (nunca `24:30`). Hora local sin zona: `fechaPantalla("2026-12-08T09:39")` → `08-dic-26` y `fechaHoraPantalla("2026-12-08T09:39")` → `08-dic-26 09:39`; con zona, `fechaHoraPantalla("2026-12-01T03:00:00Z")` → tal cual. Día UTC de Parámetros: `instantePantalla("2026-12-02T01:30:00Z", false)` → `01-dic-26`. `instantePantalla("no es fecha")` → tal cual. La salida de los formadores de Compras que se reimplementan (`textoFechaHito`, `fechaDeHito`, `notasDeHito`, `textoProximoHito`, `puntosMiniLinea`, `textoFecha` de agrupadores, `textoFechaLlegada` con día) |
| R-2 | Lo que viaja no cambia: `etiquetaFecha("2027-04-04") === "04/04/2027"`, `etiquetaDiaMes("2027-04-04") === "04-abr"`, `textoEstadoHito` de un hito real da «02/11/2026 · Ocurrió ✓», `FORMATO_FECHA_EXCEL === "dd/mm/yyyy"`, `fechaLima` da `aaaa-mm-dd`. Las pruebas existentes del Excel y de los avisos del servidor pasan sin tocarlas |
| R-3 | Estática (analizador de TypeScript) *(rev.: generalizada)*. (a) Ningún archivo de `src/app/api/**` ni de `src/lib/**` (salvo `src/lib/formato.ts`) importa `fechaPantalla`, `fechaHoraPantalla` ni `instantePantalla`. (b) En `src/components/compras/**`, `src/app/(app)/compras/**` y `src/components/proveedores/**` nadie importa `etiquetaFecha`, `etiquetaDiaMes`, `fechaHoraCorreo` ni el `fechaHora` de `components/compras/formato.ts`, y `fechaHoraCortaLima` ya no existe. (c) En esas carpetas, ningún hijo JSX (`{…}`) ni valor que devuelve el `render` de una columna es, sin pasar por una función, un acceso a una propiedad `fecha_*`, `*_at` o `at`, una llamada `.slice(0, 10)`, o una plantilla que contenga alguno de ellos. Lista blanca con motivo: `importar-compras.tsx` (vista previa: muestra lo leído del archivo) y `vistaPreviaRespuestaSa` de `vista-correo-sa.ts` (muestra el texto que guardará el servidor). Casos sintéticos positivos (`{c.fecha_compra}`, `render: (r) => r.fecha_recepcion`, `{p.updated_at.slice(0, 10)}`, una plantilla con `${x.at}`) y negativos (`{fechaPantalla(c.fecha_compra)}`, `value={c.fecha_compra}` de un `<input>`) |
| R-4 | `globals.css` define `@utility num` con `font-family: var(--font-sans)` y `@apply tabular-nums` *(rev.)*. En las carpetas de Compras de R-3, `src/components/fotos/**`, `ui/chips.tsx` y `ui/tabla-agrupada.tsx`, ningún literal de clase contiene `tabular-nums`, y `font-mono` aparece solo en los sitios de la lista blanca de códigos (cada uno con su motivo) |
| R-5 | Render: una celda de `TablaMatriz`, una fila de la lista del Flujo, una del Registro (tabla y tarjeta) y una de «Por cerrar» llevan `num` y no `font-mono` |
| R-6 | `EnlaceBoton`: pinta `<a href>` con las clases de `clasesBoton` (por defecto primario y md; con `variante` y `tamano`); pasa `prefetch`, `onClick` y `aria-*` tal cual; el archivo no tiene `"use client"`. `Button variante="suave"` lleva las clases de §3.2.1 |
| R-7 | `BotonVolver`: con `href`, un `<a>` con `secundario sm` por defecto y `<span aria-hidden="true">←</span>` antes del texto; con `onClick`, un `<button type="button">` que respeta `disabled`; `variante`, `tamano` y `className` llegan a las clases. El nombre accesible (texto sin lo `aria-hidden`) es el texto sin flecha |
| R-8 | Estática «←» de §3.2.5, con casos sintéticos positivos (`<span>← Volver</span>`, una ternaria con `"← Volver al hueco"`, `&larr; Volver`, `"\u2190 Volver"` y `{"←"} Volver` *(rev.)*) y negativos (un comentario, «← Anterior» en su archivo) |
| R-9 | Estática de clases de botón copiadas de §3.2.5, sobre todo literal de texto *(rev.)*, con casos sintéticos positivos (un `className` literal, una constante `const BOTON = "inline-flex … rounded-md … bg-marca …"`, una plantilla) y negativos (`clasesBoton(…)`, los dos sitios de la lista blanca) |
| R-10 | `IntroPantalla` en servidor: `resumen` visible dentro del `<p>`; botón con el rótulo exacto, `aria-expanded="false"` y `aria-controls` igual al `id` del `div`, que lleva `hidden` y contiene `children`; ningún `div` dentro del `<p>`. `leerIntro` con `"1"`, `"0"`, `""`, `null`, `"true"` y basura |
| R-11 | `crearAlmacenLocal`: lee y escribe; con un `Storage` que lanza en `getItem` o `setItem`, no lanza y sirve desde la memoria; avisa a los suscriptores. Las pruebas del menú pasan sin cambios |
| R-12 | Estática de adopción: los 13 archivos de §3.3.3 usan `IntroPantalla` con un `pantalla` literal, único en todo `src` y con la forma `seccion.nombre`; `agrupadores-panel.tsx`, el importador del Registro, `mesa-importar/importador.tsx` y los cuatro que esperan (`flujo-panel.tsx`, `mesa-panel.tsx`, `fotos-panel.tsx`, `agrupacion-gmle-panel.tsx`) no la usan, hasta que Javier diga otra cosa *(rev.)* |
| R-13 | `Ayuda` sin `forma` ni `alineacion`: la clase del disparador es idéntica a `CLASE_DISPARADOR_AYUDA` de hoy y las pruebas de UX 5 pasan sin cambios. Con `forma="linea"`: `inline-flex w-auto items-center gap-1.5` y ni `block` ni `w-full`. Con `alineacion="heredada"`: `[text-align:inherit]` y **ningún `text-left`** *(rev.)* |
| R-14 | `DataTable` con `ayuda` en una columna no ordenable: el encabezado es el disparador, con el subrayado punteado y `uppercase`, sin `title`, y la `unidad` fuera del botón. `ayuda` junto con `ordenable: true` no compila (un `// @ts-expect-error` en la prueba) *(rev.)* |
| R-15 | Render de cada conversión de §3.4.3: el recuadro de la `Ayuda` contiene exactamente la constante o el texto del `title` de hoy, y el elemento ya no lleva `title`. *(rev.)* Además: el puente sin `sr-only` ni `span relative` en el paso y con dos `Ayuda` hermanas; «Posibles» con la `ayuda` de la columna y sin `EncabezadoPosibles`; el chip de las Llegadas conserva su `title` y su «?» es hermano del chip, no descendiente; el `<summary>` de `detalle-fila` conserva el `title` del sello y no contiene ningún `<button>`; `tabla-desglose` sin `title` en la fila y con la definición a la vista. `SelloSenal` sin `conAyuda` conserva su `title` |
| R-16 | Estática con el analizador de TypeScript, sobre el código y no sobre un render *(rev.)*: ningún `<th>` de `src` lleva `title=` (hoy son los 18 del corte), y ninguna propiedad `encabezado:` de un objeto de columna lleva un atributo `title=` en su JSX literal. Lo que esta prueba no ve dentro de un componente (el caso de «Posibles») lo cubre R-15 por render |

### 6.1.1 Pruebas existentes que fallarán, por etapa *(rev.)*

**Regla:** solo se ajustan aserciones de **texto visible o de marcado** que esta tanda cambia a propósito (la forma de una fecha, la flecha que pasa a un `span aria-hidden`, la estructura `title` + `sr-only` que pasa a `Ayuda`). **Nunca** una aserción de lógica (cuentas, estados, filtros, permisos, lo que se manda a la API, lo que sale en el Excel o el correo). Una aserción negativa (`not.toContain`) que quedaría vacía con el marcado nuevo se **reescribe** para que niegue lo mismo, nunca se borra. Si falla una prueba que no está aquí, o una del servidor o del Excel, se para y se revisa: algo que viaja cambió.

| Etapa | Pruebas | Qué cambia en la aserción |
|---|---|---|
| E1 | `agrupadores.pantalla.barrer.test.ts:149` | «(05-mar)» → «(05-mar-27)» (mensaje que arma la pantalla, `vista-barrer.ts:222`) |
| E1 | `compras.correo-sa.pantalla.test.ts:175` y `:186` | «· 2026-12-08 10:32» → «· 08-dic-26 10:32» |
| E1 | `compras.correo-sa.pantalla.test.ts:237` y `:246` a `:249` | «08/12 09:41» → «08-dic-26 09:41», «31/12 22:05» → «31-dic-26 22:05»; `fechaHoraCortaLima` → `instantePantalla`. **No** `:346` (vista previa con el formato del servidor, lista blanca de R-3) |
| E1 | `llegadas.pantalla.test.ts:371` | `cuando: "2026-12-04 10:00"` → `"04-dic-26 10:00"` |
| E1 | `compras.pantalla.vista`, `agrupadores.pantalla.fechas`, `compras.pantalla.oc-linea-tiempo`, `agrupadores.tarjetas.pantalla` y las demás que fijen la salida de un formador de §0.2 | La fecha con la forma nueva; las líneas exactas las da la primera corrida de `npx vitest run` |
| E2 | `compras.pantalla.captura.test.ts:367`, `mesa.render.test.ts:267` (`<button[^>]*lg:hidden[^>]*>← Volver<\/button>`), `curvas.render-trabajo.test.ts:436`, `crecimientos.pantalla-render.test.ts:490` y `:571`, `compras.pantalla.render.test.ts:586` y `:603` | Buscan «← Volver…» seguido; pasan a buscar `<span aria-hidden="true">←</span>` seguido del texto |
| E2 | `compras.pantalla.render.test.ts:588` (`not.toContain("← Volver a Compras")`) | Quedaría vacía: se reescribe para negar lo mismo con el marcado nuevo (que no haya un «Volver a Compras» en ese caso) |
| E2 | No cambian | «← Anterior», `ux5.teclado-tabs`, `marcas.conjuntos` y las descripciones de `direccion.seguimiento` |
| E3 | Ninguna conocida | Ninguna prueba fija el texto de los 13 párrafos (buscado frase por frase); las del menú pasan sin cambios (R-11) |
| E4 | `flujo.llegadas.pantalla.test.ts:387` (`<span class="relative …">Posibles<span class="sr-only">`) | Pasa a comprobar la `Ayuda` del encabezado (disparador «Posibles» y recuadro con `AYUDA_POSIBLES`); las demás aserciones del mismo `it` siguen igual |
| E4 | `direccion.render.test.ts:690-698` (todo `sr-only` va dentro de un `relative`) | El invariante sigue valiendo y debería pasar sin cambios; si el umbral `toBeGreaterThan(20)` deja de cumplirse por los `sr-only` que se quitan del puente, se baja exactamente en esa cantidad, con un comentario |
| E4 | `ux5.ayuda.test.ts` | Pasa sin cambios (R-13) |

### 6.2 Recorrido de QA (además de R-1 a R-16)

1. **Textos intactos:** `git diff --word-diff` sobre los 13 archivos de E3 y los de E4 no muestra ninguna palabra cambiada, solo texto movido (I-9).
2. **Cifras:** en Chrome y Safari, `1111` y `8888` en `num` miden lo mismo (si no, avisar antes de seguir: §3.1.1). La matriz del Flujo, Totales por grupo y el Registro alinean por la derecha; los códigos siguen en mono.
3. **Fechas:** Registro, detalle de compra, Viajes y embarques (tarjeta, detalle, diálogos, Por cerrar), Proveedores e Historiales en «01-dic-26». El Excel de Compras, de embarques y de viajes, sin cambios (abrir y comparar con uno de la `0.32.2`). Los campos de fecha guardan bien.
4. **Mini línea de tiempo** con «04-dic-26» en una tarjeta de embarque a 320 px (10 px) y a 390 px (11 px): ninguna fecha cortada ni montada sobre la vecina *(rev.)*.
5. **Botones:** Tab por los «Volver» y los botones-enlace de §3.2.4: anillo de foco visible; en el emulador táctil, 44 px. «Volver» de Nueva compra con cambios sin guardar sigue preguntando.
6. **Explicación plegada:** en Huecos, abrir, recargar (sigue abierta), ir a Proveedores (cerrada, independiente; *rev.:* el Flujo ya no se pliega), volver (abierta). Con `localStorage` bloqueado (modo privado de Safari) funciona sin recordar. Sin aviso de hidratación en la consola.
7. **Ayuda:** tocar y Esc en la leyenda de señal, «Posibles» (dentro del encabezado fijo de la lista del Flujo, con la tabla desplazada), el «?» junto al chip «fuera del horizonte» (el chip sigue filtrando), el sello «Sin aprobación» y los encabezados de la Matriz de Proyección (encabezado fijo). El recuadro no queda recortado por la tabla y se cierra al desplazar.
8. **Lector de pantalla** (VoiceOver): «Volver a la lista, enlace» sin «flecha»; «¿Cómo se lee esta pantalla?, botón, contraído»; un encabezado con `Ayuda` se anuncia como botón con su rótulo. *(rev.)* Las fechas que solo oye el lector salen con la forma nueva: «Hoy es 10-dic-26» en la línea de tiempo del embarque (`linea-tiempo.tsx:125`) y la descripción de cada punto de la mini línea (`descripcion`, `vista-tarjetas.ts:244`).

### 6.3 Sección AO para `docs/pruebas/cowork-checklist.md` (borrador; la pasa el `documentador` al cerrar)

**AO. UX 7: cifras, fechas, botones del kit y ayuda en contexto** (hito de `0.32.3 · UX 7`, ficha `docs/modulos/ux7-cifras-botones-ayuda.md`).

Contexto: en Compras las cifras van en la letra normal con dígitos alineados y las fechas se escriben siempre «01-dic-26»; los «Volver» y los botones que llevan a otra pantalla son del kit; las pantallas con párrafo largo muestran una frase y «¿Cómo se lee esta pantalla?»; varias definiciones que solo salían pasando el ratón ahora se abren con un toque.

**Prerrequisitos.** La `0.32.3 · UX 7` publicada; C1 (con GM asignados), P y tu admin A. Una laptop con Chrome (y Safari si se puede) y un iPhone. Un Excel de compras bajado con la versión anterior, para comparar.

*AO-A. Cifras y fechas (laptop, pasos 1 a 5)*

1. **Registro de compras.** La columna Fecha dice «01-dic-26» (antes «2026-12-01»); el próximo hito, «18-nov-26 · …» con el año. Ya no aparece un globo con la fecha al pasar el ratón.
2. **Detalle de una compra.** «Creada por … · 14-oct-26 10:02», la línea de tiempo y el historial, todo con la misma forma.
3. **Viajes y embarques.** Una tarjeta (la mini línea con «04-dic-26» debajo de cada punto), el detalle de un embarque, «Fechas del embarque» y «Por cerrar»: misma forma. Los avisos que escribe el sistema pueden decir «el 04-dic» sin año: es lo esperado (pregunta 3).
4. **Excel.** Baja el Excel de Compras y el de embarques: las fechas siguen siendo fechas de Excel como antes. Compáralo con el de la versión anterior.
5. **Cifras.** En el Flujo (matriz de totales y lista), Totales por grupo y el Registro: los números alinean por la derecha y las columnas se ven algo más angostas; los códigos (compra, OC, embarque) siguen como antes. Di si prefieres la letra de antes en la matriz del Flujo (pregunta 1).

*AO-B. Botones (laptop y celular, pasos 6 y 7)*

6. **«Volver».** En el Flujo (abre una fila), el Registro (una compra, Importar y, desde un hueco, «Volver al hueco»), un embarque, un viaje, Nueva compra, un proveedor, el detalle de una curva, Marcas al barrer, un GM de la propuesta con IA y una lámina de la Mesa en el celular: el mismo texto de siempre; con Tab, un anillo azul alrededor; en el celular, un poco más alto (44 px).
7. **Botones que llevan a otra pantalla.** «Huecos» y «Flujo mensual» en sus cabeceras, Árbol → Catálogos, la cabecera de Proyección, los dos de Aprobación de dirección, «Ajustar» en Seguimiento, «Ir a Proyección» en Seguimiento cuando no hay plan cerrado, y «Comparar dos fotos» y «Volver a Proyección» en Fotos *(rev.)*: se ven como los demás botones y tienen el anillo de foco. Los enlaces de cada foto en las listas de Fotos se ven igual que antes.

*AO-C. Explicación plegada (pasos 8 y 9)*

8. **Huecos.** Bajo el título, una sola frase y «¿Cómo se lee esta pantalla? ▸». Tócalo: aparece el resto del texto de siempre. Recarga: sigue abierto. Ve a Proveedores: ahí está cerrado (cada pantalla recuerda lo suyo). En el celular también.
9. **Las demás:** Proveedores; Proyección, Seguimiento, Aprobación de dirección, Curvas, Marcas al barrer y Comparar proyecciones; Intercompany, Marcas y agrupaciones y Precios objetivo; Aprobadores y Motor de IA. Recorre al menos Proyección, Seguimiento, Marcas y Motor de IA. Ningún texto cambió de palabras, solo se pliega. El Flujo, la Mesa, las Fotos y la Revisión por línea **no** se pliegan todavía: su primera frase es casi todo el párrafo (pregunta 14). Anota en cuáles la primera frase te parece demasiado larga para quedar sola (pregunta 7).

*AO-D. Definiciones con un toque (celular y laptop, pasos 10 a 12)*

10. **Flujo.** Toca «falta», «quiebre» y «exceso» en la leyenda sobre la tabla, y el encabezado «Posibles»: se abre un recuadro con su definición; tocar fuera o Esc lo cierra. En el detalle de una fila, toca el sello de señal.
11. **Compra y llegadas.** En el detalle de una compra con «Sin aprobación», toca el sello. En las llegadas del Flujo, junto al chip de lo que llega fuera del horizonte hay un «?»: tócalo y se abre la misma explicación que el chip da al pasar el ratón; el chip sigue filtrando como antes.
12. **Planificación.** En la Matriz de Proyección, toca los encabezados («Venta a la fecha», «Var.», «Crec. sobre … corregido», «Crec. sobre … real», «Meta …», «Desvío frente a la meta»); en Por línea, «Crec.»; las columnas de la IA si se ven; en el puente de Aprobación de dirección, un paso y, si aparece, el sello «diferencia». Con el ratón ya **no** salen globos en esos sitios: se abren con clic.

*AO-E. Lo que no cambió (paso 13)*

13. En las filas de la lista del Flujo y del Registro, los avisos siguen mostrando su explicación al pasar el ratón, y un botón deshabilitado sigue diciendo por qué en su globo. También siguen con globo los estados de los hitos en la línea de tiempo de una compra y las tarjetas de Factores (se repiten por hito o por factor). En el desglose de Dirección, la fila que ya tiene su definición escrita debajo deja de repetirla en un globo. Es lo esperado (preguntas 9 y 10).

**Para cerrar el hito:** responde las preguntas de §11 de la ficha (al menos 1, 2, 6, 8, 13 y 14).

## 7. Fuera de alcance

- **B6** (tarjetas de Viajes y embarques: resumir lo vencido una vez, «sin responsable» como filtro): el informe pide comprobarlo con datos reales antes de decidir. Se ve con Javier en el hito AO o aparte.
- **Reescribir o podar textos**: primeras frases largas (Flujo, Mesa, Fotos, agrupación GMLE), descripciones de tarjeta de más de 180 caracteres, y los importadores en «3 pasos» (preguntas 7 y 8).
- **`num` y el formato de fecha en Planificación, Maestros y Administración** (262 `font-mono`; formatos de Dirección, Precios objetivo y Curvas): tanda siguiente, con el visto bueno sobre Compras (pregunta 4).
- **Cambiar el formato de las fechas que arma el servidor** (avisos «el 04-dic»): viajan en la API (pregunta 3).
- **El resto de los `title=`** (Anexo A): D3 por fila, avisos, motivos de botón deshabilitado, chips, truncados, accesibles, y las definiciones de Planificación y Maestros fuera de los encabezados.
- **Agregar ayuda donde hoy no hay** (p. ej. «IMI» y «Saldo 6 m» en la lista del Flujo, aunque el texto exista en la matriz).
- **Un componente para «botón con aspecto de enlace»** (los «Recargar», «Ver todas» y «Volver al viaje activo» dentro de avisos) y el resto de los 125 `<button>` sueltos.
- **Unificar el aspecto de los «Volver» de Planificación** con los de Compras (pregunta 5).
- **Descripciones de `Card` plegables** (necesitan cambiar el tipo de `descripcion`).
- *(rev.)* **Plegar el Flujo, la Mesa, las Fotos y la Revisión por línea**: cuando su primera frase sea más corta (preguntas 7 y 14).
- *(rev.)* **`ayuda` en columnas ordenables de `DataTable`** (nadie la necesita hoy) y **las definiciones repetidas por ítem dentro de un registro** (tarjetas de Factores, estados de hito de la compra; D3, pregunta 9).

## 8. Riesgos

| # | Riesgo | Mitigación |
|---|---|---|
| 1 | Geist sin dígitos tabulares: las columnas dejarían de alinear | Verificación al empezar E1 (§3.1.1) y en QA (§6.2-2). Si falla, `num` usa la mono: una línea; la tanda sigue |
| 2 | «04-dic-26» no cabe en la mini línea de una tarjeta angosta | *(rev.)* Medido: a 320 px y 11 px el texto (unos 52 px) supera la columna (unos 51 px). Se fija desde ya 10 px por debajo de 360 px (§3.1.2); QA mide a 320 y 390 px. Si aún no cabe, rompe en dos renglones; nunca se vuelve a otro formato |
| 3 | Una fecha del servidor o del Excel cambia por reutilizar una función de pantalla | Las nuevas viven solo para la pantalla y R-3 prohíbe importarlas desde `src/lib` y `src/app/api`; R-2 fija las del servidor |
| 4 | Las pruebas que fijan formatos viejos fallan en masa | Esperado; la lista por etapa y la regla (solo aserciones de texto visible, nunca de lógica) están en §6.1.1 *(rev.)* |
| 5 | La explicación plegada gana poco donde la primera frase es larga (Flujo) | Asumido: la poda es con Javier (pregunta 7). El componente queda listo para cuando se acorte |
| 6 | Parpadeo de la explicación abierta en cargas completas | Aceptado como en el menú (417); solo para quien la dejó abierta |
| 7 | Los rótulos con `Ayuda` en encabezados fijos ensanchan columnas o rompen la alineación | Con `disparador` no se suma ningún «?»; `alineacion="heredada"` respeta la del `th`. QA revisa la Matriz con el encabezado fijo |
| 8 | Choques entre etapas que tocan los mismos archivos | Orden de integración de §9 y lista de solapes |
| 9 | Extraer el almacén del menú rompe el plegado del menú | Envoltorio con la misma firma y las pruebas del menú sin cambios (R-11) |
| 10 | Clases de botón escondidas en constantes escapan a la prueba *(rev.)* | R-9 mira todo literal de texto, no solo los `className` |

## 9. Etapas de construcción

Cada etapa es independiente, con sus pruebas, y puede ir en su propio worktree. Cada una deja `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` en verde.

| Etapa | Contenido | Archivos principales | Depende de |
|---|---|---|---|
| **E1 · Cifras y fechas** (`datos` no interviene; `frontend`) | §3.1: verificar `tnum`; `@utility num`; `fechaPantalla`, `fechaHoraPantalla`, `instantePantalla` y `MESES_CORTOS` en `src/lib/formato.ts`; adopción en Compras, Viajes y embarques, Proveedores, Fotos y los dos conteos del kit; quitar el `title` de `lista-compras.tsx:43`; actualizar las pruebas de E1 de §6.1.1; R-1 a R-5 | `globals.css`, `src/lib/formato.ts`, `src/components/compras/**` (incluidos `vista-correo-sa.ts`, `agrupadores/vista-por-cerrar.ts`, `agrupadores/mini-linea-tiempo.tsx`, `detalle-compra.tsx` y `dialogo-parametros.tsx` *(rev.)*), `src/app/(app)/compras/**` *(rev.)*, `src/components/proveedores/**`, `src/components/fotos/**`, `ui/chips.tsx`, `ui/tabla-agrupada.tsx` | — |
| **E2 · Botones del kit** (`frontend`) | §3.2: tipos y variante `suave`; `EnlaceBoton`; `BotonVolver`; migración de §3.2.4; R-6 a R-9 | `ui/button.tsx`, `ui/enlace-boton.tsx`, `ui/boton-volver.tsx` y unos 25 archivos de pantalla (incluidos `seguimiento-panel.tsx` y `fotos-panel.tsx` *(rev.)*) | — |
| **E3 · Explicación plegable** (`frontend`) | §3.3: `crearAlmacenLocal` y el envoltorio del menú; `IntroPantalla`; adopción en las 13 pantallas; R-10 a R-12 | `src/lib/almacen-local.ts`, `layout/menu-plegado.ts`, `ui/intro-pantalla.tsx`, los 13 paneles | — |
| **E4 · Definiciones con `Ayuda`** (`frontend`) | §3.4: props `forma` y `alineacion`; `ayuda` en `DataTable`; «Plan vivo» y `ChipCambio` al kit; los 28 cambios de §3.4.3; R-13 a R-16 | `ui/ayuda.tsx`, `ui/data-table.tsx`; 9 de Compras (`tabla-matriz`, `posibles`, `lista-filas`, `totales-grupo`, `tabla-llegadas`, `detalle-compra`, `senal`, `detalle-fila`, `recuadro-hueco`) y 9 de Planificación (`matriz-tab`, `tabla-filas`, `columnas-ia`, `puente`, `tabla-desglose`, `anios-nino-tab`, `candidatas-tabla`, `composicion-card`, `tabla-nodos`) *(rev.)* | Mejor después de E1 (solapes abajo) |
| **E5 · Cierre** (`qa`, después `pruebas` y `documentador`) | QA de §6.2; `APP_VERSION = "0.32.3 · UX 7"`; DECISIONES 461 a 467 con lo que cambie al construir; CHANGELOG; PLAN; sección AO del checklist; estado del informe de UX (B2, B3 y M7 resueltos; B6 pendiente) | `src/lib/version.ts`, `docs/**` | E1 a E4 |

**Paralelo:** E1, E2 y E3 en tres worktrees a la vez. E4 puede arrancar en paralelo, pero conviene integrarla después de E1. **Orden de integración recomendado:** E2 → E1 → E3 → E4, cada una rebasada sobre la anterior.

**Solapes conocidos** (conflictos de una línea, en clases o imports):

- E1 y E4: `tabla-matriz.tsx`, `tabla-llegadas.tsx`, `detalle-compra.tsx`, `lista-filas.tsx`, `totales-grupo.tsx`, `senal.tsx`, `detalle-fila.tsx`, `recuadro-hueco.tsx`, `posibles.tsx` (ya no `linea-tiempo-compra.tsx`, que sale del corte de E4) *(rev.)*.
- E1 y E2: `detalle-proveedor.tsx`, `tarjeta-hueco.tsx`, `detalle-fila.tsx`, y los paneles de `src/app/(app)/compras/**` que E2 toca (`flujo-panel.tsx`, `huecos-panel.tsx`, `registro-panel.tsx`) si tienen cifras o fechas *(rev.)*.
- E1 y E3: `proveedores-panel.tsx` y `huecos-panel.tsx` *(rev.)*.
- E2 y E3: `huecos-panel.tsx`, `comparar-panel.tsx`, `tablero-panel.tsx`, `seguimiento-panel.tsx` *(rev.: sale `flujo-panel.tsx`, que E3 ya no toca; entra `seguimiento-panel.tsx`)*.
- E2 y E4: `detalle-fila.tsx` (`:77` enlace con `clasesBoton`, `:81` sello) *(rev.)*.
- E3 y E4: ninguno.
- Pruebas compartidas *(rev.)*: `compras.pantalla.render.test.ts` (E1 por fechas, E2 por «←») y `compras.pantalla.captura.test.ts` (E2, y E1 si fija alguna fecha). Quien integra después resuelve el choque en la prueba con la misma regla de §6.1.1.

## 10. Decisiones propuestas (a registrar en `docs/DECISIONES.md` al construir, con el número que toque)

- **461 · Las cifras usan la utilidad `num` del kit (letra normal con dígitos tabulares), también en las tablas densas; `font-mono` queda para los códigos.** Adoptada en Compras, Viajes y embarques, Proveedores, Fotos y los conteos del kit; Planificación, Maestros y Administración después. Se escribe con `@apply tabular-nums` *(rev.)*. *Por qué:* B2; alinea igual y ocupa menos, y una sola utilidad permite volver a la mono en una línea. *Descartado:* mantener la mono en las tablas densas y unificar solo el nombre (no resolvía el ancho que señala el informe) y migrar toda la app en esta tanda (262 sitios más sin que Javier haya visto el cambio).
- **462 · Un solo formato de fecha en pantalla, «01-dic-26» (con hora, «01-dic-26 09:22»), siempre con año, con `fechaPantalla`, `fechaHoraPantalla` e `instantePantalla` en `src/lib/formato.ts`; nunca para lo que viaja.** Las funciones compartidas con el servidor y el Excel (`etiquetaFecha`, `etiquetaDiaMes`, `textoEstadoHito`) no cambian; los avisos del servidor conservan «04-dic». Las dos vistas previas que muestran lo leído o lo que se guardará (importador de compras, respuesta de SA) quedan en lista blanca; una prueba estática prohíbe pintar en Compras un `fecha_*`, `*_at`, `at` o `.slice(0, 10)` sin formatear *(rev.)*. *Por qué:* B2; siete formatos convivían en Compras, uno de ellos con el día UTC. Con el año siempre, la función no depende del reloj ni de «hoy». *Descartado:* cambiar `etiquetaFecha` y `etiquetaDiaMes` (cambiaría el Excel y los textos de la API), omitir el año del año en curso (dos formatos y una dependencia del reloj) y `dd/mm/aaaa` (ambiguo para quien lee fechas de otro país y más ancho).
- **463 · `EnlaceBoton` (un `Link` con las clases de `clasesBoton`, sin tocar `prefetch`) y la variante `suave` de `Button`; prohibidas las clases de botón copiadas en cualquier literal de texto (también en constantes), con una prueba estática.** Dentro de listas y tarjetas sigue `EnlaceFila` con `clasesBoton` (453). De los 23 enlaces con aspecto de botón, 19 pasan a `EnlaceBoton` y 4 (los de las listas de Fotos) a `EnlaceFila` *(rev.)*. *Por qué:* B3; los hechos a mano no tenían foco visible ni 44 px en táctil. *Descartado:* un `Button` con `as="a"` (mezcla dos elementos con props distintas en un mismo tipo).
- **464 · `BotonVolver` con la flecha `aria-hidden`, en forma de enlace o de acción; los 15 «←» de la app pasan a usarlo conservando su variante, y una prueba con el analizador de TypeScript impide escribir «←» a mano (salvo «← Anterior»).** Los `<button>` sueltos solo se migran si parecen un botón del kit y están en una pantalla tocada; en esta tanda, ninguno. *Por qué:* B3. *Descartado:* rediseñar los «Volver» de Planificación (pregunta 5) y migrar en bloque los 125 `<button>` (casi todos son enlaces dentro de un texto o controles propios).
- **465 · `IntroPantalla`: primera frase visible, el resto plegado tras «¿Cómo se lee esta pantalla?», cerrado por defecto, recordado por pantalla y navegador en `localStorage` (sin perfil), leído tras montar, con el almacén del menú extraído a `src/lib/almacen-local.ts`; en las 13 pantallas con párrafo de más de 180 caracteres, más de una frase y primera frase de no más del 60 % del párrafo *(rev.)*, partido a mano sin cambiar una palabra.** *Por qué:* M7; quien entra a diario relee el mismo párrafo. La clave sin perfil se aparta de la 417 porque no hay nada por rol y evita pasar el perfil a 13 paneles. *Descartado:* reescribir o acortar los textos (con Javier), partir la frase con una función automática (abreviaturas, siglas y texto con elementos), abrir por defecto, y un enlace que mueva el botón al final del texto al abrir.
- **466 · Las definiciones que hoy están en `title=` pasan a `Ayuda` con el mismo texto cuando están en un encabezado, una leyenda, el rótulo de una fila o el detalle de un registro; se quedan en `title` las repetidas por fila de una lista, los avisos por dato, las de dentro de un control, los motivos de botón deshabilitado, los truncados y los accesibles. Corte: Compras y los encabezados de Planificación (28 cambios).** Dentro de un control o de un `<summary>` se queda el `title` y, si hace falta en táctil, se agrega un «?» hermano *(rev.)*. `Ayuda` gana `forma` y `alineacion` (opcionales, con la clase armada por partes y la de hoy intacta por defecto) y `DataTable` gana `ayuda` solo para columnas no ordenables *(rev.)*; los encabezados con `Ayuda` llevan subrayado punteado («Plan vivo» incluido). *Por qué:* M7; el globo no existe en táctil, y una `Ayuda` por fila llenaría el tabulador. Amplía la 445 sin contradecirla. *Descartado:* convertir los 304 de una vez, `Ayuda` en cada fila, y escribir definiciones donde hoy no hay.
- **467 · La tanda se publica como `0.32.3 · UX 7`, parche, con hito AO.** Sin rutas ni migración (PLAN §5; regla de las 362, 450 y 460). Commits `UX 7:`. *Descartado:* publicar cada etapa por separado (cuatro ciclos de QA y pruebas para cambios de presentación).

## 11. Preguntas abiertas para Javier (con el valor por defecto que se usa mientras tanto)

1. **Cifras en la matriz del Flujo.** ¿Letra normal con dígitos alineados (más angosta) también en la matriz densa, o prefieres la monoespaciada de antes ahí? *Por defecto:* letra normal en todo Compras.
2. **Año en las fechas.** ¿Siempre «01-dic-26», o sin año cuando es del año en curso («01-dic»)? Con año, en la mini línea de la tarjeta de embarque la letra baja de 11 a 10 px en celulares de menos de 360 px de ancho *(rev.)*. *Por defecto:* siempre con año.
3. **Avisos que escribe el sistema** («Debía ocurrir el 04-dic…»). Viajan en la API y no cambian en esta tanda. ¿Quieres que sigan el mismo formato más adelante? *Por defecto:* se quedan como están.
4. **Planificación y Maestros.** ¿Llevamos la letra de cifras y el formato de fecha al resto de la app después de que veas Compras? *Por defecto:* sí, en una tanda corta tras el hito AO.
5. **Aspecto de los «Volver» de Planificación.** Hoy unos son con borde y otros sin borde (Curvas, Marcas al barrer). ¿Los unificamos todos al de Compras (con borde, pequeño)? *Por defecto:* cada uno conserva su aspecto; solo pasan al kit.
6. **Explicación plegada.** ¿Cerrada para todos de entrada, recordando lo que cada uno abra por pantalla y por navegador (si dos personas comparten computadora, comparten esto)? ¿O abierta la primera vez? *Por defecto:* cerrada, por pantalla y navegador.
7. **Poda de textos.** En el Flujo, la Mesa, las Fotos de la proyección y la Revisión por línea, la primera frase sola ya es larga (casi 200 caracteres). ¿Hacemos una sesión corta para acortar primeras frases? *Por defecto:* no se toca ningún texto (y esas cuatro no se pliegan, pregunta 14).
8. **Importadores.** ¿Dejamos sus descripciones como están, las plegamos con el mismo componente, o las reescribimos como 3 pasos (eso sí cambia el texto)? *Por defecto:* como están.
9. **Definiciones repetidas en cada fila** («Sin aprobación», «Sin decidir», «Posible», los avisos de la lista). En el celular no se ven. ¿Basta con la definición del encabezado o la leyenda, o quieres el toque en cada fila (más botones al recorrer con el teclado)? *Por defecto:* se quedan como globo del ratón.
10. **Por qué un botón está deshabilitado.** Hoy solo lo dice el globo del ratón, que en el celular no existe. ¿Lo mostramos como texto bajo el botón en una tanda aparte? *Por defecto:* sin cambios en esta.
11. **«Plan vivo» en Seguimiento.** Para que todos los encabezados que se tocan se vean igual, gana el subrayado punteado. ¿De acuerdo? *Por defecto:* sí.
12. **B6.** ¿Cuándo revisamos contigo, con datos reales, las tarjetas de Viajes y embarques (lo vencido repetido en cada hito y «sin responsable»)? *Por defecto:* durante el hito AO, si hay tiempo; si no, aparte.
13. **Chip «fuera del horizonte» en las Llegadas** *(rev.)*. El chip filtra, y su explicación hoy solo sale pasando el ratón. Como un botón no puede ir dentro de otro, el chip conserva su globo y al lado se agrega un «?» que abre la misma explicación con un toque. ¿Te sirve así, o prefieres dejarlo solo con el globo? *Por defecto:* globo más «?» al lado.
14. **Las cuatro pantallas con primera frase larga** *(rev.)* (Flujo mensual, Mesa de decisión anual, Fotos de la proyección y Revisión de estacionalidad por línea). Plegarlas hoy escondería menos de un tercio del texto. ¿Esperan a que acortemos su primera frase contigo (pregunta 7) y entonces se pliegan? *Por defecto:* sí, esperan.

## Anexo A · Inventario de `title=` (2026-12-10, 304 en `src`)

Categorías de §0.5 y §3.4.1. «→ Ayuda» es lo que entra en esta tanda; todo lo demás se queda como está.

### A.1 Compras, Viajes y embarques, Proveedores y Fotos (59)

| Sitio | Categoría | Destino |
|---|---|---|
| `tabla-matriz.tsx:83` (leyenda, 3 ítems) | D1 | → Ayuda |
| `posibles.tsx:10` | D1 | → `ayuda` de la columna; se borra `EncabezadoPosibles` *(rev.)* |
| `tabla-llegadas.tsx:253` | D1 dentro de un control (regla C) *(rev.)* | Se queda el `title`; gana un «?» de `Ayuda` hermano del chip |
| `detalle-compra.tsx:177` | D2 | → Ayuda |
| `linea-tiempo-compra.tsx:113` | D3: repetida por hito *(rev.)* | Se queda |
| `senal.tsx:20` (sello) | D2 en el detalle de fila (`detalle-fila.tsx:81`) y el recuadro del hueco; C dentro del `<summary>` de `detalle-fila.tsx:145` *(rev.)*; D3 en listas | → Ayuda con `conAyuda` en los dos primeros; se queda en el `<summary>` y en listas |
| `tabla-matriz.tsx:110` (franja por mes) | D3 (repite la leyenda en cada celda) | Se queda |
| `lista-compras.tsx:69`, `lista-filas.tsx:285`, `tarjeta-hueco.tsx:79`, `tabla-llegadas.tsx:43` y `:51` | D3 | Se quedan |
| `barra-filtros-compras.tsx:167` y `:168` | C (dentro del chip) | Se quedan |
| `lista-compras.tsx:107`, `lista-filas.tsx:66`, `:121`, `:223` y `:280`, `tarjeta-hueco.tsx:74` y `:103`, `tabla-llegadas.tsx:64`, `tabla-matriz.tsx:117`, `senal.tsx:66`, `agrupadores/insignias.tsx:59` y `:109`, `agrupadores/tabla-asignaciones.tsx:79` y `:84`, `compras/proveedores/proveedores-panel.tsx:107` | A | Se quedan |
| `lista-compras.tsx:43` | Fecha completa que la celda no mostraba | **Se quita** en E1 (la celda ya muestra la fecha completa) |
| `lista-compras.tsx:88`, `:184` y `:300`; `totales-grupo.tsx:73`; `linea-tiempo-compra.tsx:59` y `:104`; `agrupadores/tarjeta-embarque.tsx:96`; los cuatro «Descarga…» de Registro, Flujo, Embarques, Viajes y Proveedores; «Más columnas» del Registro; «Vuelve a leer…» de Fotos; `fotos-linea.tsx:150`; los motivos de deshabilitado de `dialogo-mover-llegada.tsx:91`, `agrupadores/dialogo-deshacer-cierre.tsx:57`, `dialogo-reprogramar-llegada.tsx:93`, `dialogo-programar-barrer.tsx:313`, `dialogo-movimiento.tsx:168`, `detalle-compra.tsx:510` y `:515` | B | Se quedan |
| `fotos-linea.tsx:114` y `:119` | T | Se quedan |
| `dialogo-correo-sa.tsx:250` (`iframe`), `agrupadores/insignias.tsx:77` y `:82`, `formulario-linea.tsx:350` | R | Se quedan |
| `tabla-matriz.tsx:40` | Comentario | — |

### A.2 Planificación (175)

- **En esta tanda (22) *(rev.)*:** 21 D1 → Ayuda y un `title` que se quita (`tabla-desglose.tsx:58`, con la definición ya a la vista); los de §3.4.3.
- **D3, se quedan *(rev.)*:** `proyeccion/factores-tab.tsx:135`, `:139` y `:143` (rótulos de `TarjetaFactor`, repetida por factor).
- **D1 o D2 para una tanda siguiente:** `curvas-estacionalidad/genero-mundo/lista-gm.tsx` (11 candidatos; definiciones en `:64`, `:69`, `:221`, `:234`, `:274`, `:287`, `:291`, `:319`), `genero-mundo/referencias-gm.tsx:150` y `:155`, `curvas-estacionalidad/red-comparable.tsx:54` y `:59`, `candidatas-tabla.tsx:141`, `curvas-tab.tsx:320`, `tabla-anio-mes.tsx:133`, `proyeccion/crecimientos-tab.tsx:395` y `:416`, `proyeccion/mensual-tab.tsx:65`, `proyeccion/tabla-filas.tsx:292` y `:342`, `proyeccion/fotos/fotos-panel.tsx:125`, `proyeccion/propuesta-ia-tab.tsx:206`, `aprobacion-direccion/tabla-mensual.tsx:25`, `marcas-barrer/lista-marcas.tsx:128`, `seguimiento/tabla-nodos.tsx:63`, `venta-stock/mapeos-tab.tsx:43`, `proyeccion/venta-por-tienda.tsx` (6, por revisar uno a uno).
- **A (avisos y datos por fila o celda):** el resto de `lista-gm.tsx`, `curvas-tab.tsx` (6), `celda-decision.tsx`, `columnas-ia.tsx:222` a `:238`, `matriz-tab.tsx:111`, `:120`, `:126`, `:498`, `:501`, `:509`, `tabla-filas.tsx:119`, `:312`, `:497`, `mensual-tab.tsx:55` y `:62`, `factores-tab.tsx:66` y `:128`, `historial-lotes.tsx`, `gm-ia-detalle.tsx`, `tabla-aprobacion.tsx`, `comunes.tsx:80`, `detalle-fila.tsx:233`, `devolver-cola-larga-modal.tsx:55`, `aprobacion-direccion/tabla-mensual.tsx:18` y `:47`, `filtros-tablero.tsx:82`, «Aprobada el …» de Curvas, `composicion-card.tsx:101` y `:108`, `efecto-nino-detalle.tsx:30`, `tabla-gm.tsx`, `parametros-agrupacion.tsx:86`, `navegar-agrupaciones.tsx:39`, `marcas-barrer/lista-marcas.tsx:141` y `:154`.
- **B (35), T (6) y R (23)**, estos últimos sobre todo en `celda-decision.tsx` (9) y `components/proyeccion/chips-salud.tsx` (4): se quedan.

### A.3 Maestros (60)

- **D1 o D2 para una tanda siguiente** (unos 12): `agrupacion-gmle/agrupacion-detalle.tsx` (2), `agrupacion-gmle/comunes.tsx`, `agrupacion-gmle/histograma-unidades.tsx`, `intercompany/comunes.tsx` (3), `tiendas/calendario-tab.tsx` (2), `estacionalidad/mapa-tab.tsx` (parte de sus 4), `marcas/gml-por-gml.tsx`, `marcas/gml-sugerencias.tsx`, `marcas/conjunto-detalle.tsx` (parte de sus 3); también `components/catalogo/catalogo-plano.tsx:303` (`TITLE_SIN_GENERO`).
- **A (13), B (27), T (6) y R (2):** se quedan.

### A.4 Kit, menú, Administración, Usuarios y login (10)

- `layout/sidebar.tsx:192` («Se construye en el módulo …») y `:205` (`l.ayuda`): D, pero dentro de un enlace del menú (C): se quedan; llevar definiciones al menú es otro diseño.
- `administracion/aprobadores/aprobadores-panel.tsx:158` (por qué un usuario desactivado no aprueba): A, se queda.
- `ui/data-table.tsx:130` («Ordenar por …»), `ui/chips-multiples.tsx:44` y `ui/select-multiple.tsx:110` (el `title` que pasa quien los usa), `usuarios/usuarios-panel.tsx:163` (qué hace el enlace): B, se quedan.
- `layout/sidebar.tsx:139` (correo truncado): T. `ui/orden-tarjetas.tsx:40` y `login/login-form.tsx:105` (repiten su `aria-label`): R. Se quedan.

## Historial

- **2026-12-10, primera versión** (`arquitecto`, opus).
- **2026-12-10, ajuste con la revisión del `arquitecto-revisor`** (opus). Lo cambiado va marcado *(rev.)*:
  - **B1:** el chip «fuera del horizonte» pasa a la regla C (conserva su `title` y gana un «?» hermano).
  - **B2:** el sello de `detalle-fila.tsx:145` está dentro de un `<summary>`: sin `conAyuda`, y la regla C lo nombra.
  - **I1:** el puente pasa a dos `Ayuda` hermanas, sin `sr-only` ni `span relative`.
  - **I2:** se suman los formadores que faltaban (`fechaHoraCortaLima`, `r.fecha_recepcion`, el día UTC de `dialogo-parametros.tsx`, `fechaLarga` en Por cerrar), y R-3 se generaliza con lista blanca.
  - **I3:** los enlaces con clases de botón en constantes (Seguimiento, Fotos) entran en E2, y R-9 mira todo literal.
  - **I4:** la clase del disparador de `Ayuda` se arma por partes, con la de hoy intacta por defecto.
  - **I5:** «Posibles» pasa a `ayuda` de la columna y se borra `EncabezadoPosibles`.
  - **I6:** lista de pruebas existentes que fallarán por etapa (§6.1.1).
  - **Menores:** Factores y los estados de hito a D3; `tabla-desglose` solo pierde el `title`; sin `ayuda` en columnas ordenables; rótulos visibles reales en el corte y en AO; solapes completos; R-8 y R-16 precisadas; mini línea a 10 px bajo 360 px; casos de medianoche y de hora sin zona; `@apply tabular-nums` y conteos corregidos; Aprobadores en §4; `className` de `IntroPantalla` en los dos elementos; E3 baja a 13 pantallas; «Volver…» sin flecha con `EnlaceBoton`.
  - **Preguntas nuevas:** 13 y 14.
  - **Decisiones:** la 461 sigue siendo la primera libre.

## Cambios respecto a la especificación

Todo lo de §1.1 se construyó, con las cuentas previstas: 15 «←» a `BotonVolver`, 19 enlaces a `EnlaceBoton` y 4 a `EnlaceFila`, 13 pantallas con `IntroPantalla` y 28 cambios de `title` a `Ayuda`. Estas son las diferencias con lo escrito arriba, cada una con su motivo; están también en la entrada de UX 7 de `docs/DECISIONES.md`.

**E1 · Cifras y fechas.**
- **`num` se quedó en la letra normal.** La verificación de §3.1.1 salió bien: con la Geist que sirve el build, «1111111111» y «8888888888» miden lo mismo con `tabular-nums` (96,02 px; sin él, 55,7 y 96,6). Pasaron a `num` 114 líneas (una más que las 113 de §0.1, el campo de unidades de «Asignar»); nueve códigos siguen en mono.
- **`fechaCorta` y `fechaHoraCorta` conservan su firma.** §3.1.2 dejaba elegir entre conservarla o reemplazar las llamadas. Se conservó: el parámetro `hoy` queda sin uso, marcado con un comentario y una excepción de lint, y las dos devuelven `fechaPantalla` y `fechaHoraPantalla`. Así no se tocó a quien las llama.
- **Formadores borrados:** `fechaLarga`, `diaMes`, `diaMesLima` y `fechaHoraCortaLima`. Con el `title` del próximo hito quitado, el campo `fechaCompleta` de `textoProximoHito` quedó sin uso y también se borró (arreglo de QA).
- **Mini línea de la tarjeta de embarque.** §3.1.2 fijaba solo 10 px por debajo de 360 px. Construido: rejilla sin `gap`, `whitespace-nowrap` y `tracking-tighter` en **todos** los anchos, más los 10 px bajo 360 px. El caso que lo exigió fue el escritorio `xl` con tres tarjetas por fila, donde a 11 px la columna mide 55,6 px y «28-may-27» en seminegrita 53,6 px. Medido en Chromium con el CSS del build de 320 a 1440 px: ninguna fecha en dos renglones ni fuera de su columna. Sin `gap`, los centros de las columnas caen justo donde empieza y acaba la raya.

**E3 · Explicación plegable.** §3.3.2 y R-11 pedían que `tests/ux3.menu.test.ts` pasara sin cambios. Pasa, salvo una aserción estática que buscaba el `try/catch` de `localStorage` en `menu-plegado.ts`: ahora lo busca en `src/lib/almacen-local.ts`, donde vive el código tras la extracción. El invariante (nunca lanza si `localStorage` falla) es el mismo, y las pruebas de comportamiento del menú no cambiaron.

**E4 · Definiciones con `Ayuda`.**
- **`CLASE_ENCABEZADO_AYUDA`** (`uppercase tracking-wide hover:text-tinta`) es la constante del kit para que un rótulo-botón de `<thead>` se vea como sus vecinos; §3.4.2 la describía sin nombrarla.
- **Composición:** «EAT vs resto» usa `className="hover:text-tinta"` y no `CLASE_ENCABEZADO_AYUDA`, porque su `<thead>` no va en mayúsculas y la clase común lo ponía en mayúsculas, distinto de «Nivel», «Equiv.» y «Curva» (arreglo de QA). Una prueba fija que `CLASE_ENCABEZADO_AYUDA` solo se use en encabezados con `uppercase`.

**Versión y entrega (decisión 467).** Se publica entera como `0.32.3 · UX 7`, como preveía la ficha: ninguna otra entrega cerró antes.
