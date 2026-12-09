# UX 6 · Carga y errores, Compras en el celular y pestañas en la URL (tanda 5 del informe de UX, sin Inicio)

> **Estado: construida como `0.32.2 · UX 6` (2026-12-09), sin migración ni rutas; falta el hito con Javier (sección AN de `docs/pruebas/cowork-checklist.md`).** Commits en la rama `claude/ux6`, sobre la `0.32.1 · M7 s`: `b5683c0` (esta ficha), `120993a`, `351d3f2`, `1743ef1`, `8915e3a`, `5f042e5`, `be4ffb9`, `d462315`, `d37888e`, `c1cbc2f`, `b1a1cdd`, `edb843a` y `609509a` (T1 a T12), y los arreglos `d64cfd1`, `832959a`, `50af075` y `9f8180c`. QA apta y `seguridad` (sonnet) apta sobre E2 y `guard.ts`, con sus arreglos cerrados (QA H1 a H5; seguridad M1, M2 y M4). 11 319 pruebas en verde. Decisiones 451 a 460 registradas en `docs/DECISIONES.md`. Se construyó entera con los valores por defecto de §11, que rigen hasta que Javier los confirme en el hito. Lo que se apartó de esta especificación está en «Cambios respecto a la especificación», al final.
>
> *Historia de la ficha:* especificación del `arquitecto` (opus), 2026-12-09, ajustada el mismo día con la segunda opinión del `arquitecto-revisor` (opus), cuyo veredicto fue «construible tras ajustar E1 y E2». Lo que cambió con la revisión va marcado *(rev.)*.
>
> Responde a la **tanda 5** del informe `docs/ux/informe-ux-2026-12-07.md` (§5), **sin el cambio de fondo 5 (Inicio)**, que es M16 (`docs/modulos/16-inicio-cobertura-lineas.md`) y espera las respuestas de Javier:
>
> - **Cambio de fondo 9, «Carga y errores» (M9 y la parte de M10 que quedaba):** esqueletos en el kit, `loading.tsx` por sección, `error.tsx`, `global-error.tsx` y `not-found.tsx`, y la caché de los catálogos de maestros.
> - **Cambio de fondo 10, «Compras en el celular» (M11, lo que falta):** el Registro ya se ve en tarjetas desde la `0.30.1 · UX 5` (decisión 448). Faltan la **lista del Flujo** y el **detalle de una compra** (entregas e ingresos), que son las dos pantallas que el informe nombra («Flujo, Compras y el detalle de compra, no») y que UX 5 dejó fuera (§12 de `ux4-kit-y-accesibilidad.md`).
> - **B5, pestañas en la URL:** Maestros y las otras pantallas que lista el informe (Venta y stock, Proveedores, Motor de IA).
>
> - **Nombre del archivo.** `ux6-…` sigue la etiqueta de la versión (`· UX 6`), no el número de tanda, para no repetir el desfase de `ux4-kit-y-accesibilidad.md`, cuya etiqueta es `UX 5`.
> - **Base de datos: ninguna migración. API: ninguna ruta nueva ni cambiada, ningún campo nuevo.** En el servidor solo cambian `perfilActual()` (envuelta en `cache()` de React y, *(rev.)*, que lanza si no puede leer `perfiles`, §3.2.3) y los archivos especiales de Next.
> - **Versión: `0.32.2 · UX 6`, como parche** (decisión 460 propuesta): sin migración ni rutas, sigue la regla de las 362 y 450. Si otra entrega cierra antes, toma el **parche siguiente de la vigente al cerrar**, con la misma etiqueta. Commits con prefijo `UX:`. Hito: sección **AN** de `docs/pruebas/cowork-checklist.md` (la AM es la última escrita). Reserva anotada en PLAN §5.
> - **Decisiones propuestas: 451 a 460**, provisionales (§10). La siguiente libre según `docs/DECISIONES.md` es la 451. Si otra ficha cierra antes, se corren a la siguiente libre. Ninguna cambia una decisión registrada.
> - **Seguridad:** la caché de catálogos guarda en el navegador respuestas que dependen del rol (`/api/marcas` y `/api/tiendas` recortan campos al comprador), y `perfilActual()` cambia. Por eso **E2 y la línea de `guard.ts` pasan por el agente `seguridad` (sonnet) antes de publicarse** (§9). El resto no toca datos.
> - Sin datos reales en pruebas: comprador C1, planner P, admin A; línea DENIM; agrupación VALOR; marca ALFA; proveedor «Proveedor Norte»; monedas USD y PEN.

## 0. Punto de partida (verificado en el árbol el 2026-12-09, `0.32.1 · M7 s`, rama `claude/epic-faraday-40fzee`, HEAD `2e067b9`; Next `16.4.6`)

### 0.1 Carga y errores (M9)

| Pieza | Estado real |
|---|---|
| Archivos especiales de Next | **Ninguno.** No hay `loading.tsx`, `error.tsx`, `global-error.tsx` ni `not-found.tsx` en `src/app` (`find src/app -name …`: solo `src/app/layout.tsx` y `src/app/(app)/layout.tsx`). Un fallo al pintar cae en la pantalla de error de Next, en inglés. Una URL inexistente muestra el 404 de Next |
| Navegación entre pantallas | `next.config.ts` no activa `cacheComponents`. Cada página de `(app)` llama a `perfilActual()` (p. ej. `compras/registro/page.tsx:11`, `maestros/tiendas/page.tsx:9`), que lee cookies y consulta Supabase: las 30 rutas son **dinámicas**. Según la guía (`01-app/02-guides/prefetching.md`, tabla «Prefetching static vs. dynamic routes»), una ruta dinámica **sin `loading.js` no se precarga** y el clic espera la respuesta del servidor sin ninguna señal: la página vieja queda quieta hasta que llega la nueva |
| Carpetas de sección | `(app)` tiene cinco hijos: `compras`, `planificacion`, `maestros`, `administracion` y `usuarios`, más su `page.tsx` (Inicio). Ninguna sección tiene `layout.tsx`. Rutas anidadas a más de un nivel: `maestros/arbol/catalogos`, `planificacion/proyeccion/fotos`, `planificacion/proyeccion/fotos/comparar` y `compras/registro/nueva` (esta solo redirige a `/compras/registro?nueva=1`, `compras/registro/nueva/page.tsx`) |
| `perfilActual()` | `src/lib/auth/guard.ts:80-101`: `auth.getUser()` (viaje a Supabase Auth) más una consulta a `perfiles`. **No está envuelta en `cache()` de React.** En una carga completa la llaman el layout (`(app)/layout.tsx:11`) y la página: dos `getUser` y dos consultas por petición, además del `getUser` del proxy (`src/proxy.ts`). *(rev.)* **No lanza nunca:** si la consulta a `perfiles` falla (`error`), `data` llega nula y devuelve `sin_perfil` (`:92-98`), así que un corte de Supabase se ve como «Tu usuario no está dado de alta» (`(app)/layout.tsx:15-22`) |
| `Suspense` de las páginas | 14 páginas envuelven su panel en `<Suspense fallback={<p …>Cargando…</p>}>` porque el panel usa `useSearchParams`: `compras/page.tsx:14`, `compras/registro/page.tsx:20`, `compras/flujo/page.tsx:14`, `compras/fotos/page.tsx:20`, `compras/agrupadores/page.tsx:20`, `planificacion/proyeccion/page.tsx:15`, `…/proyeccion/fotos/comparar/page.tsx:19`, `…/aprobacion-direccion/page.tsx:16`, `…/curvas-estacionalidad/page.tsx:15`, `…/marcas-barrer/page.tsx:15`, `…/mesa/page.tsx:15`, `…/seguimiento/page.tsx:15`, `maestros/intercompany/page.tsx:15`, `maestros/precios-objetivo/page.tsx:15` |
| Textos de carga | 77 «Cargando…», «Calculando…» o «Leyendo…» en `.tsx`, **ningún esqueleto**. `DataTable` pinta una fila «Cargando…» (`src/components/ui/data-table.tsx:145-151`). En Compras: «Cargando huecos…» (`compras/huecos-panel.tsx:189`), «Cargando…» y «Calculando el flujo…» (`compras/flujo/flujo-panel.tsx:380-381`), «Cargando…» del Registro (`registro-panel.tsx:324` y `lista-compras.tsx:356`), «Cargando los embarques…» (`agrupadores/lista-tarjetas.tsx:46`). Al llegar los datos, la página salta. *(rev.)* El Registro solo muestra «Cargando…» **la primera vez**: al cambiar un filtro conserva las filas anteriores y avisa con «actualizando» (`registro-panel.tsx:694` y `:729`) |
| Ruta que el rol no puede ver | `src/components/layout/app-shell.tsx:112`: `if (!permitida) return null;` y un efecto hace `router.replace("/")`. Hasta que redirige, la columna de contenido queda **en blanco** (el informe lo cita en M9) |
| Enlaces que se precargarían *(rev.)* | Con un `loading.tsx`, toda ruta de `(app)` pasa a precargarse «del layout al primer `loading`» al entrar su enlace en la vista. `<Link>` en listas o tarjetas hoy: filas del Registro (`lista-compras.tsx:148` y `:273`, hasta 60 por tanda), filas del Flujo (`lista-filas.tsx:49`, 60 por tanda), tarjetas de hueco (`tarjeta-hueco.tsx:61` y `:145`), tarjetas de embarque (`agrupadores/tarjeta-embarque.tsx:91`, `:96` y `:140`), lista de viajes (`agrupadores/lista-viajes.tsx:47`), Llegadas (`tabla-llegadas.tsx:80`, `:92` y `:96`), Conciliación (`pestana-conciliacion.tsx:159` y `:166`), detalle de compra (`detalle-compra.tsx:305`, `:399`, `:423` y `:465`) y tarjetas de Fotos (`components/fotos/tarjeta-linea-fotos.tsx:36`). Además el menú (`sidebar.tsx:76` y `:201`, unas 26 entradas para el admin). **Ningún `<Link>` de `src` fija `prefetch`** |

### 0.2 Catálogos que se piden una y otra vez (M10)

| Pieza | Estado real |
|---|---|
| Cliente HTTP | `src/lib/api-client.ts:76`: `cache: "no-store"` en todo `fetch`. Toda respuesta de la API lleva `Cache-Control: no-store` (`src/lib/api/respuestas.ts:8`). No hay ninguna caché de datos entre pantallas. *(rev.)* Hay **dos clientes con `fetch` propio** que no pasan por `api-client.ts`: el de la carga de venta (`src/lib/ventas/cliente-api.ts:43`, que llama a `POST /api/ventas/marcas-nuevas` en `:84`) y el de mapeos (`planificacion/venta-stock/api-mapeos.ts:23`) |
| Ganchos de lectura | `useColeccion` (`src/lib/use-coleccion.ts`, devuelve `datos: T[]`), `useLectura` (`src/app/(app)/planificacion/proyeccion/use-proyeccion.ts:17-57`, devuelve `datos: T \| null`, descarta respuestas fuera de orden) y `useArbol` (`src/lib/arbol/use-arbol.ts:17-59`, `GET /api/arbol` con o sin `?incluir_inactivos=1`). Los tres piden a la red **cada vez que montan** |
| Árbol sin inactivos (`useArbol(false)`) | Registro (`compras/registro/registro-panel.tsx:143`), Flujo (`compras/flujo/flujo-panel.tsx:99`), Venta y stock (`planificacion/venta-stock/contexto-mapeos.tsx:88`), Marcas al barrer (`planificacion/marcas-barrer/lista-marcas.tsx:60`), Marcas › GML (`maestros/marcas/gml-tab.tsx:75`) |
| Árbol con inactivos | `useArbol(true)` en Catálogos (`maestros/arbol/catalogos/catalogos-panel.tsx:39`) e Intercompany (`maestros/intercompany/intercompany-panel.tsx:53`); `useArbol(mostrarInactivos)` en Árbol (`maestros/arbol/arbol-panel.tsx:56`); `useLectura` directo en la captura de compras (`components/compras/use-catalogo-captura.ts:27`) |
| Uso de `cargando` del árbol *(rev.)* | Árbol muestra «Actualizando…» mientras relee (`arbol-panel.tsx:262`); Venta y stock reparte `cargando` a sus pestañas (`contexto-mapeos.tsx:88` y `:96`); Registro normaliza la URL con `!arbol.cargando && arbol.error === null` (`registro-panel.tsx:215`) y el Flujo, con el árbol leído con éxito (decisión 405, `flujo-panel.tsx:105-106`) |
| Marcas | `useMarcas` (`src/lib/compras/use-compras.ts:109-111`, `GET /api/marcas`): Registro (`registro-panel.tsx:144`) y captura (`use-catalogo-captura.ts:28`). Además `useColeccion` en Intercompany (`intercompany-panel.tsx:54`) |
| Agrupaciones de marca | `useAgrupacionesMarca` (`use-compras.ts:145-147`) en la captura; `useColeccion("/api/agrupaciones-marca")` en el Flujo (`flujo-panel.tsx:100`) |
| Tiendas destino | `useTiendasDestino` (`use-compras.ts:150-152`, `?tipo=Tienda`) en la captura |
| Proveedores, viajes y opciones de agrupadores | `useProveedores` y `useProveedoresActivos` (`use-compras.ts:104-106` y `:138-142`), `useViajes` y `useOpciones` (`src/lib/compras/agrupadores/use-agrupadores.ts:101-103` y `:124-126`) en Registro, Fotos y Viajes y embarques. Cambian en el día (altas de proveedores, embarques nuevos). *(rev.)* **Quedan fuera de la caché** (§11, pregunta 2) |
| Cuánto pide el Registro al entrar | Viajes, opciones, compras, proveedores, árbol, marcas, «mis combinaciones», la cabecera de Huecos (`useHuecos(1)`, que calcula el flujo), aprobadores y, en «Nueva compra» o en una compra editable, la captura (árbol con inactivos, marcas, agrupaciones, tiendas, proveedores activos y repartos) (`registro-panel.tsx:131-156`). Pasar del Flujo al Registro vuelve a pedir el árbol |
| Respuestas que dependen del rol | `GET /api/marcas` quita la configuración de planificación al comprador (`src/app/api/marcas/route.ts:52`, `sinConfiguracionDePlanificacion`); `GET /api/tiendas` le pone `venta_esperada_promedio: null` (`src/app/api/tiendas/route.ts:45`). **Una caché compartida entre usuarios o entre roles filtraría datos** |
| Escrituras que cambian un catálogo *(rev.)* | Además de las rutas de cada maestro: `/api/estacionalidad/asignar` e `/importar` cambian la agrupación de estacionalidad que trae cada equivalencia del árbol; `POST /api/ventas/marcas-nuevas` da de alta marcas (`src/app/api/ventas/marcas-nuevas/route.ts`, `upsert` en `:65`). La carga de venta no escribe tablas del árbol (`grep from("equivalencias")` fuera de `src/lib/ventas`). Hay 158 `route.ts` con `POST`, `PUT`, `PATCH` o `DELETE` |
| Precedente de caché en el cliente | `crearCacheMisCombinaciones` (`src/lib/responsables/mis-combinaciones.ts:41-101`, decisión 409): memoria del módulo, un hueco indexado por `perfil.id`, lectura en vuelo compartida, generación que descarta respuestas tardías, `descartar()` y `suscribir()` para `useSyncExternalStore`. Su gancho (`use-mis-combinaciones.ts`) **vuelve a pedir cuando lo guardado falta con la pantalla montada** (efecto `falta`, `:48-59` del archivo concatenado en la revisión; en el árbol, el segundo `useEffect` del gancho) |
| Cambio de sesión sin recargar | Salir es una navegación suave: `boton-salir.tsx:20-22` (`signOut`, `router.replace("/login")`, `router.refresh()`), y entrar también (`login-form.tsx:75`). **La memoria del módulo sobrevive** al cambio de usuario en la misma pestaña |

### 0.3 Compras en el celular (M11)

| Pieza | Estado real |
|---|---|
| Ya son tarjetas en el celular | Huecos (`tarjeta-hueco.tsx`), embarques (`agrupadores/tarjeta-embarque.tsx`), Por cerrar (`agrupadores/panel-por-cerrar.tsx:221`), Llegadas (`tabla-llegadas.tsx:130-132`), Proveedores (`proveedores-panel.tsx:237-247`) y, desde UX 5, el **Registro** (`lista-compras.tsx:142` `TarjetaCompra`, `:364` tabla en `hidden md:block`, `:376` tarjetas en `md:hidden`, con «Ordenar por» e «Invertir» en `:378-405`) |
| Lista del Flujo | `src/components/compras/lista-filas.tsx:19-134`: `DataTable` de 8 columnas con la columna Fila fija y `encabezadoFijo`. En un celular de 390 px se ve la columna Fila y un trozo de Estado; el resto, desplazando. La pinta `flujo-panel.tsx:437` con la tanda de «Mostrar más» (`PAGINA = 60`, `:79`; `:449`) |
| Detalle de una compra | `src/components/compras/detalle-compra.tsx`: cada línea es un bloque (`BloqueLinea`, `:332`) con sus datos en una rejilla que ya se adapta (`:516`), pero **Entregas** (`columnasEntregas`, `:361`, hasta 8 columnas con «Confirmar ingreso» y «Asignar embarque» a la derecha, `:412` y `:428`) e **Ingresos confirmados** (`columnasIngresos`, `:436`, 7 columnas con «Quitar» a la derecha, `:473`) son `DataTable` (`:544` y `:548`). En el celular, la acción de cada entrega queda fuera de la vista. El Historial ya es una lista (`:600-626`) |
| Totales por grupo del Flujo | `totales-grupo.tsx:150`, 10 columnas con la columna Grupo fija y pie (UX 5). No se toca (§7) |

### 0.4 Pestañas que no quedan en la URL (B5)

| Pantalla | Estado real |
|---|---|
| Marcas | `useState<PestanaMarcas>(pestanaInicial)` (`maestros/marcas/marcas-panel.tsx:40`), con `pestanaInicial = "marcas"` (`:29`); la página lee `?pestana=&nodo=&marca=` **solo al entrar** (`maestros/marcas/page.tsx`) para el enlace desde el Árbol. El foco por GML (`:42`) y el conjunto elegido (`:43`) viven en memoria |
| Tiendas | `useState<Pestana>("tiendas")` (`tiendas-panel.tsx:38`) y el filtro de estado (`:40`). Al entrar en «Ignoradas» recarga la lista (`:69`) |
| Árbol | `useState<Pestana>("arbol")` (`arbol-panel.tsx:54`), pestañas solo si `puedeEditar` (`:180`); filtro de nivel (`:61`). *(rev.)* El comprador entra (sección «Consulta», `src/lib/nav.ts:165-172`), en solo lectura y sin pestañas |
| Catálogos | `useState<Pestana>("generos")` (`catalogos-panel.tsx:35`) |
| Estacionalidad | `useState(pestanaInicial)` (`estacionalidad-panel.tsx:23`, por defecto `"mapa"`, `:21`); la página lee `?pestana=` solo al entrar; la vista de Asignación (`:25`) en memoria |
| Responsables | Sin pestañas; el filtro de chips en memoria (`responsables-panel.tsx:47`, tipo `FiltroCeldas` de `src/lib/responsables/tipos.ts:146`: `"todas" \| "faltantes" \| "sin_responsable" \| { responsable }`), con el por defecto en `:72-77` («Mis» si el rol tiene GM y alguno asignado; si no, «Todas»); `?responsable=<id>` solo al entrar (`maestros/responsables/page.tsx`). *(rev.)* El comprador entra (`nav.ts:170-172`) |
| Reporte GMLE | `useState<Pestana>("resumen")` y los filtros (`agrupacion-gmle-panel.tsx:35-36`, tipo `FiltrosGmle` en `src/lib/reportes/filtros.ts:28`) |
| Venta y stock | `useState<Pestana>("cargar")` (`venta-stock-panel.tsx:25`); la pestaña Cargar queda montada con `hidden` para no perder el archivo leído (`:88`) |
| Motor de IA | `useState<Pestana>("configuracion")` (`administracion/ia/ia-panel.tsx:22`) |
| Proveedores | La vista lista o detalle (`proveedores-panel.tsx:35` y `:46`) y la pestaña Ficha · Historial del detalle (`components/proveedores/detalle-proveedor.tsx:42`), en memoria. *(rev.)* Los tres roles entran (`nav.ts:104-106`) |
| Ya resuelto (patrón a copiar) | Intercompany (`intercompany-panel.tsx:44-69`) y Precios objetivo (`precios-objetivo-panel.tsx:84-107`): `useSearchParams` para leer y `window.history.pushState` / `replaceState` para escribir, con un `irA` copiado en cada pantalla. Compras y casi toda Planificación hacen lo mismo |

### 0.5 Next 16 (guía leída en `node_modules/next/dist/docs/`, como pide `AGENTS.md`, y código del router)

| Tema | Qué dice la `16.4.6` y qué se sigue de ella |
|---|---|
| `loading.js` (`03-api-reference/03-file-conventions/loading.md`) | Envuelve `page.js` y los layouts anidados del mismo segmento en un `<Suspense>`; **no** envuelve el `layout.js` de su segmento. Con `loading.js`, la ruta dinámica se precarga parcialmente (`01-getting-started/04-linking-and-navigating.md`, «Dynamic routes without `loading.tsx`») |
| **Dónde sale el `loading`** *(rev.)* | `next/dist/client/components/layout-router.js:280-290` (comentario de `LoadingBoundaryProvider`): «loading.tsx creates a Suspense boundary around each of a layout's child slots». El `<Suspense>` se pinta por **hijo** del segmento, con `key = stateKey` del hijo activo (`:360-370` y `:455-508`). Por eso un `loading.tsx` en `(app)` solo sale cuando cambia el hijo de `(app)` (de Inicio a Compras, de Compras a Maestros): **de `/compras/registro` a `/compras/flujo` el hijo sigue siendo `compras`**, el `<Suspense>` no se vuelve a montar y la transición deja la página vieja. Hace falta un `loading.tsx` en cada sección y en los anidados que se navegan entre sí (§3.2.2) |
| Cambiar solo la búsqueda (`?…`) | Mismo archivo, comentario sobre `stateKey`: «search params do not cause state to be lost, so two segments with the same segment path but different search params should have the same state key». Abrir `?compra=` o `?fila=` no vuelve a montar el `<Suspense>` y va en transición: **no debería verse el esqueleto al abrir una compra o una fila**. Paso del hito (AN-2) |
| Precarga (`02-guides/prefetching.md`) | Sin Cache Components, una ruta dinámica **con** `loading.js` se precarga «del layout al primer `loading`» cuando el enlace entra en la vista, sin caché del cliente por defecto (`staleTimes.dynamic`). Cada precarga pasa por el proxy (un `getUser`) y pinta los layouts hasta el `loading` (el de `(app)` llama a `perfilActual()`). Con 60 filas enlazadas y 26 entradas de menú, pueden ser **cientos de peticiones por pantalla**: §3.2.4 |
| `error.js` (`03-file-conventions/error.md`) | Componente de cliente. Props `{ error: unknown, retry }` (`retry` estable desde la `16.3.0`: vuelve a pedir y a pintar el segmento; `reset` solo limpia). **No** envuelve el `layout.js` de su segmento: un error en `(app)/layout.tsx` o en `AppShell` sube al `error.js` de la raíz, y uno en el layout raíz a `global-error.js`, que trae su propio `<html>` y `<body>` y sus estilos. En producción, el `message` de un error del servidor es genérico, con `digest` para buscar en los registros |
| `not-found.js` (`03-file-conventions/not-found.md`) | El `app/not-found.js` de la raíz atiende **toda URL que no existe**; se manda con cada ruta, así que conviene un Server Component con `<Link>`, sin componentes de cliente. `global-not-found` es experimental y no hace falta (hay un solo layout raíz) |
| `useSearchParams` (`03-api-reference/04-functions/use-search-params.md`) | En una ruta prerenderizada obliga a un `<Suspense>`; las de `(app)` son dinámicas, pero el repositorio ya envuelve todo panel que lo usa (`compras/registro/page.tsx:18`). Se mantiene la costumbre |
| History API (`04-linking-and-navigating.md`, «Native History API») | `window.history.pushState` y `replaceState` se integran con el router: `useSearchParams` y `usePathname` se actualizan **sin pedir nada al servidor**. `router.push` con otra búsqueda sí hace un viaje al servidor. B5 usa la History API |
| Caché de datos (`02-guides/caching-without-cache-components.md`) | Sin Cache Components: `unstable_cache` guarda entre peticiones y usuarios; `cache()` de React deduplica **dentro de una sola pasada de pintado**. Solo esta última se usa (§3.2.3) |
| `useSyncExternalStore` (React) *(rev.)* | `getSnapshot` debe devolver el mismo valor mientras el almacén no avise de un cambio. Una instantánea que dependa del reloj cambia sin aviso: rompe esa regla y vaciaría pantallas montadas. La caché de §3.3 no usa el reloj en la instantánea |
| `useLinkStatus` | Da el estado «pendiente» de un `<Link>`. No se usa: los `loading.tsx` y la precarga por intención cubren lo mismo (§7) |

## 1. Objetivo

Que la app nunca parezca colgada ni rota: al cambiar de pantalla, también dentro de la misma sección, se ve al instante la forma de lo que viene; los datos llegan sin que la página salte; y si algo falla al pintar, el usuario lee en español qué pasó y puede reintentar sin perder el menú.

Que pasar de una pantalla a otra no vuelva a esperar el árbol, las marcas, las agrupaciones de marca ni las tiendas que se leyeron hace un momento, sin que nunca se muestre a un usuario o a un rol lo que la API le daría a otro, y sin ocultar lo que se acaba de escribir.

Que el comprador recorra en el celular la lista del Flujo y el detalle de una compra (con sus acciones) sin desplazar en horizontal, y que en Maestros y las otras pantallas con pestañas recargar o compartir un enlace abra la misma pestaña y el mismo foco.

### 1.1 Alcance

**Entra:**

1. **E1 · Carga y errores** (§3.2): esqueletos en el kit; `DataTable` con esqueleto; *(rev.)* un `loading.tsx` por sección y en los anidados; las 14 `Suspense` de página con esqueleto; esqueletos en Huecos, Flujo, Registro y Viajes y embarques; `error.tsx` en `(app)` y en la raíz; `global-error.tsx`; `not-found.tsx` en la raíz; `AppShell` sin pantalla en blanco al negar una ruta; `perfilActual()` con `cache()` y que lanza si no puede leer el perfil; política de precarga con `EnlaceFila` y `EnlaceMenu`.
2. **E2 · Caché de catálogos de maestros** (§3.3): *(rev.)* cinco catálogos (dos variantes del árbol, marcas, agrupaciones de marca y tiendas destino), clave por perfil y rol, versión por clave, invalidación al escribir en la misma pestaña, y adopción en `useArbol` y en los ganchos de Compras que los leen.
3. **E3 · Compras en el celular** (§3.4): lista del Flujo en tarjetas; entregas e ingresos del detalle de compra en tarjetas; el selector de orden de las tarjetas pasa al kit.
4. **E4 · Pestañas en la URL** (§3.5): un gancho común y su adopción en diez pantallas.

**No entra:** §7.

## 2. Modelo de datos

**Sin cambios.** Ninguna tabla, columna, función ni migración. No se reserva número de migración.

Lo único nuevo que guarda datos es la **caché de E2, en la memoria de la pestaña del navegador**: no es una tabla, no persiste (se pierde al recargar), no usa `localStorage`, `sessionStorage`, IndexedDB ni la Cache API, y nunca existe en el servidor. Su forma está en §3.3.1.

## 3. Contratos

### 3.1 API

**Ninguna ruta nueva ni cambiada.** Los guards, los esquemas zod, las respuestas `{ data }` y los errores siguen iguales. `Cache-Control: no-store` (`respuestas.ts:8`) **no se toca**: la caché de E2 vive en la memoria de la página, no en la del navegador ni en un proxy, y la PWA (M10) tampoco debe guardar la API.

### 3.2 E1 · Carga y errores

#### 3.2.1 Esqueletos del kit: `src/components/ui/esqueleto.tsx` (nuevo, sin `"use client"`)

| Componente | Qué pinta | Notas |
|---|---|---|
| `Esqueleto({ className })` | Un bloque `rounded bg-neutro-suave animate-pulse motion-reduce:animate-none` con `aria-hidden` | La pieza base; el alto y el ancho los da `className` |
| `EsqueletoTabla({ filas = 6, columnas, etiqueta?, anunciar = true })` | Un contenedor con borde como el de `DataTable`, un renglón de encabezado y `filas` renglones de `columnas` bloques de ancho variable (patrón fijo, sin azar: el HTML del servidor y del cliente es el mismo) | *(rev.)* Con `anunciar`, el envoltorio es la región que carga: `role="status"`, `aria-busy="true"` y `<span className="sr-only">{etiqueta ?? "Cargando…"}</span>`; los renglones de relleno llevan `aria-hidden`. Con `anunciar={false}` no lleva `role` ni texto (para ir dentro de otro esqueleto que ya anuncia) |
| `EsqueletoTarjetas({ cantidad = 4, variante, etiqueta?, anunciar = true })` | `cantidad` tarjetas con borde: título, dos renglones y una rejilla de tres cifras | `variante`: `"lista"` (una columna) o `"rejilla"` (Huecos y embarques: `sm:grid-cols-2 xl:grid-cols-3`). Mismas reglas de anuncio |
| `EsqueletoPagina({ variante = "tabla" })` | Título (`h-7 w-64`), una línea de texto, una barra de filtros y, debajo, `EsqueletoTabla` o `EsqueletoTarjetas` con `anunciar={false}` | Es lo que pintan los `loading.tsx` y las `Suspense` de página. *(rev.)* **Un solo estado anunciado por pantalla:** el `role="status"` y el `aria-busy` van en el contenedor de la página, no en sus piezas |

- `animate-pulse` se apaga con `prefers-reduced-motion` (`motion-reduce:animate-none`). Solo tokens del tema, ya en AA (decisión 360).
- *(rev.)* **Los textos de carga propios se conservan como `etiqueta`** («Cargando huecos…», «Calculando el flujo…», «Cargando los embarques…», «Cargando el tablero…»): siguen en el HTML como texto oculto y las pruebas que los buscan no cambian de sentido (R-13).

**`DataTable` con `cargando`** (`data-table.tsx:145-151`): la fila «Cargando…» pasa a ser **tres renglones de bloques**, uno por columna, con el `className` de la columna (los números quedan a la derecha). *(rev.)* El `<tbody>` lleva `aria-busy="true"`; el primer renglón lleva en su primera celda el `sr-only` «Cargando…» y los otros dos, `aria-hidden`. El encabezado, la columna fija y `encabezadoFijo` no cambian. Todas las `DataTable` que reciben `cargando` ganan el esqueleto sin tocarlas.

**`ListaCompras` cargando** *(rev.)*: hoy pinta un solo bloque «Cargando…» fuera de las dos vistas (`lista-compras.tsx:356-358`, y `tests/ux5.tarjetas.test.ts:80-82` exige que salga una vez y fuera de las dos vistas). Pasa a **un solo contenedor** con `role="status"`, `aria-busy="true"` y el `sr-only` «Cargando…», que dentro lleva `EsqueletoTabla anunciar={false}` en `hidden md:block` y `EsqueletoTarjetas variante="lista" anunciar={false}` en `md:hidden`, **sin** las clases ni las marcas que `vistaTabla` y `vistaTarjetas` (`tests/registro.soporte.ts`) usan para encontrar las vistas. Lo mismo para las tarjetas del Flujo (§3.4.1).

#### 3.2.2 Archivos especiales de Next

**`loading.tsx` por sección** *(rev., B1)*. El componente vive una sola vez en `src/components/layout/carga-pantalla.tsx` (Server Component: `<EsqueletoPagina />`) y cada archivo lo reexporta (`export { default } from "@/components/layout/carga-pantalla"`):

| Archivo (nuevo) | Cubre |
|---|---|
| `src/app/(app)/loading.tsx` | Cambiar de sección o ir a Inicio y a Usuarios (el hijo de `(app)` cambia) |
| `src/app/(app)/compras/loading.tsx` | Entre Huecos, Flujo, Registro, Viajes y embarques, Fotos y Proveedores |
| `src/app/(app)/planificacion/loading.tsx` | Entre las pantallas de Planificación |
| `src/app/(app)/maestros/loading.tsx` | Entre las pantallas de Maestros |
| `src/app/(app)/administracion/loading.tsx` | Entre Aprobadores, Motor de IA e Importar mesa |
| `src/app/(app)/maestros/arbol/loading.tsx` | De Árbol a Catálogos y de vuelta (el hijo de `maestros` sigue siendo `arbol`) |
| `src/app/(app)/planificacion/proyeccion/loading.tsx` | De Proyección a Fotos |
| `src/app/(app)/planificacion/proyeccion/fotos/loading.tsx` | De Fotos a Comparar |

- **`compras/registro/nueva` no lleva**: solo redirige a `/compras/registro?nueva=1`.
- Cada `loading` sale dentro de `AppShell` (menú y cabecera siguen), en la columna de contenido. **Uno genérico** (pregunta 10); las pantallas de tarjetas muestran su esqueleto propio al montar.
- QA confirma en `next start`, **al cerrar la tarea T2**, que el esqueleto sale de Registro a Flujo, de Árbol a Catálogos y de Proyección a Fotos, y que no sale al abrir una compra o una fila (R-3 y §6.2).

| Archivo (nuevo) | Tipo | Qué hace |
|---|---|---|
| `src/app/(app)/error.tsx` | `"use client"` | Recibe `{ error, retry }`. Dentro de `AppShell`. Título «Algo falló al mostrar esta pantalla», una línea *(rev.)* «Puedes reintentar. Si vuelve a pasar, avisa al administrador con el código de abajo.», botones **«Reintentar»** e **«Ir al inicio»** (`<Link href="/">`), y, si `error` es un `Error` con `digest`, «Código: {digest}» en `font-mono text-xs` (pregunta 8). *(rev.)* «Reintentar» llama primero a `vaciarCatalogos()` (un catálogo guardado con una forma inesperada podría ser la causa) y después a `retry()`. **Nunca muestra `error.message`**. `useEffect` con `console.error(error)`. El foco pasa al título (`tabIndex={-1}`) al montar |
| `src/app/error.tsx` | `"use client"` | El mismo contenido, centrado, para lo que `(app)/error.tsx` no ve: un error en `(app)/layout.tsx` (*(rev.)* p. ej. `perfilActual()` no pudo leer `perfiles`, §3.2.3), en `AppShell` o en `/login`. Mismo «Reintentar» |
| `src/app/global-error.tsx` | `"use client"` | Reemplaza al layout raíz si este falla: trae `<html lang="es">` y `<body>`, importa `./globals.css`, y pinta el mismo mensaje con «Reintentar» (vacía catálogos y `retry()`). Sin `metadata`; el título con `<title>Algo falló · Vector Two</title>` |
| `src/app/not-found.tsx` | Server Component | Para toda URL que no existe (el proxy ya mandó a `/login` a quien no tiene sesión). Dentro del layout raíz, sin menú: logo, «No encontramos esta página», «Puede que el enlace esté mal escrito o que la pantalla ya no exista.» y `<Link href="/">Volver al inicio</Link>`. *(rev.)* **No importa ningún módulo propio con `"use client"`**. `metadata = { title: "Página no encontrada" }` |

- **Sin `(app)/not-found.tsx`**: ninguna pantalla llama a `notFound()`; las pantallas que el rol no ve redirigen a Inicio, como hoy.
- **Qué cubre `error.tsx`:** los fallos **al pintar** y, *(rev.)*, el de `perfilActual()`. Los fallos de una lectura o una acción ya se muestran en cada pantalla con `Alert` y «Reintentar» (M8): no cambian.
- **`AppShell` al negar una ruta** (`app-shell.tsx:112`): en vez de `null`, `<p role="status" className="py-10 text-center text-sm text-tinta-suave">Esta pantalla no está disponible para tu rol. Volviendo al inicio…</p>`. Sigue sin pintar `children`.

#### 3.2.3 `perfilActual()` con `cache()` de React, y error de lectura visible *(rev.)*

`src/lib/auth/guard.ts:80`: `export const perfilActual = cache(async () => { … })`, con `import { cache } from "react"`.

- En una carga completa, el layout y la página comparten **una** lectura (`getUser` y `perfiles`) en vez de dos. `cache()` vive **dentro de una sola petición**: no se comparte entre peticiones ni entre usuarios.
- *(rev.)* **La consulta a `perfiles` distingue el error del «no existe»:** si devuelve `error`, `perfilActual()` **lanza** (`throw new Error("No se pudo leer el perfil")`, sin datos del usuario en el texto), así sale la pantalla de error con «Reintentar» en vez de «Tu usuario no está dado de alta». Con `data` nula y sin error, `sin_perfil` como hoy. El caso de `getUser` sin usuario (`sin_sesion` → `/login`) no cambia.
- Los guards de las rutas de la API (`requireUser` y los demás) **no** se envuelven ni cambian.
- **No se usa** `unstable_cache`, `"use cache"`, `fetch` con `force-cache` ni `revalidate` para datos (decisión 454).

#### 3.2.4 Política de precarga (consecuencia de los `loading.tsx`) *(rev., I3)*

| Enlace | Queda |
|---|---|
| **Todo `<Link>` dentro de una lista, tabla o tarjeta**: Registro (`lista-compras.tsx:89`, `:148`, `:185`, `:273`, `:301`), Flujo (`lista-filas.tsx:49` y la tarjeta de §3.4.1), Huecos (`tarjeta-hueco.tsx:61`, `:145`), embarques (`agrupadores/tarjeta-embarque.tsx:91`, `:96`, `:140`), viajes (`agrupadores/lista-viajes.tsx:47`), Llegadas (`tabla-llegadas.tsx:80`, `:92`, `:96`), Conciliación (`pestana-conciliacion.tsx:159`, `:166`), detalle de compra (`detalle-compra.tsx:305`, `:399`, `:423`, `:465`), Fotos (`components/fotos/tarjeta-linea-fotos.tsx:36`) y las tarjetas nuevas de E3 | **`EnlaceFila`** (nuevo, `src/components/ui/enlace-fila.tsx`): un `Link` con `prefetch={false}` fijo y las demás props tal cual. Se repiten por decenas y casi siempre abren la misma ruta: la precarga no adelanta nada |
| Entradas del menú (`sidebar.tsx:201`) y el logo (`:76`) | **`EnlaceMenu`** (dentro de `sidebar.tsx`): `prefetch={false}` hasta que hay intención (puntero encima, toque con `onTouchStart` o foco) **sostenida unos 100 ms**; entonces `prefetch={null}` (automático). Un paso rápido del puntero por el menú no precarga nada. La decisión es una función pura `prefetchDeEnlace(intencion, msDesdeIntencion)` |
| El resto de los `<Link>` sueltos entre pantallas (avisos, «Ver flujo», «Comprar», «Volver al hueco», enlaces de Planificación) | Sin cambios (automático). Son pocos por pantalla |

- **Medición obligatoria en QA (R-6):** con `next build && next start`, contar en la pestaña Red las precargas al abrir el Registro con 60 compras, el Flujo con 60 filas, Huecos, Viajes y embarques › Llegadas, el detalle de una compra con entregas, e Inicio. Criterio: **ninguna petición por fila o tarjeta** y **no más de 5** precargas al cargar una pantalla sin tocar nada. Si se pasa, se pasa a `EnlaceFila` lo que la medición señale; si aun así no alcanza, se anota y se retira el `loading.tsx` del segmento que la provoque.

### 3.3 E2 · Caché de catálogos de maestros

#### 3.3.1 El módulo puro: `src/lib/catalogos/cache-catalogos.ts` (nuevo, sin React y sin importar `api-client.ts`)

**Lista cerrada** *(rev.: solo maestros, pregunta 2)*. Nada más se guarda.

| Clave | URL | Tipo de `datos` |
|---|---|---|
| `arbol` | `/api/arbol` | `ArbolRespuesta` |
| `arbol_inactivos` | `/api/arbol?incluir_inactivos=1` | `ArbolRespuesta` |
| `marcas` | `/api/marcas` | `MarcaFila[]` |
| `agrupaciones_marca` | `/api/agrupaciones-marca` | `AgrupacionMarcaFila[]` |
| `tiendas_destino` | `/api/tiendas?tipo=Tienda` | `TiendaFila[]` |

- **Frescura: 2 min** para los cinco (no se vuelve a pedir antes). **Edad máxima: 30 min**: más vieja, la pantalla que monta no la usa (la decide el gancho al montar, §3.3.2).
- `CATALOGOS` es `as const`; `ClaveCatalogo = keyof typeof CATALOGOS`; `DatosCatalogo[K]` da el tipo de cada uno.

**Dueño y clave interna:** `Dueno = { perfilId: string; rol: Rol }`, clave `${perfilId}|${rol}|${clave}`.

**Entrada** *(rev., B2 y B3)*: `{ datos, leidoEn, version, vencida }`. Cada clave interna lleva además una **versión** (entero) que sube con `invalidar` y con cada `obtener` con `forzar`.

```ts
crearCacheCatalogos({ leer, ahora, enNavegador }: {
  leer: (url: string) => Promise<unknown>;
  ahora: () => number;
  enNavegador: boolean;
}): {
  instantanea(dueno: Dueno, clave: ClaveCatalogo): Entrada | undefined;  // sin reloj, identidad estable
  obtener(dueno: Dueno, clave: ClaveCatalogo, opciones?: { forzar?: boolean }): Promise<unknown>;
  invalidar(claves: readonly ClaveCatalogo[]): void;
  borrar(dueno: Dueno, clave: ClaveCatalogo): void;   // (rev.) ante un 401 o 403
  vaciar(): void;
  suscribir(aviso: () => void): () => void;
}
```

- **`instantanea`** *(rev.)*: devuelve la entrada guardada **tal cual** (el mismo objeto mientras nadie la cambie) o `undefined` si no hay entrada para ese dueño o si `enNavegador` es falso. **No mira el reloj**: la edad la juzga el gancho al montar. Así cumple la regla de `useSyncExternalStore` y una pantalla montada no se vacía sola.
- **`obtener` y el dueño** *(rev., B2: sin `fijarDueno`)*: la caché recuerda el **último dueño** que pidió. Si llega un `obtener` con un dueño **distinto** del último (y el último no es nulo), borra todo lo guardado, sube la generación y adopta el nuevo. Del estado inicial (sin dueño) al primero **no** borra ni sube la generación: la primera respuesta de la primera pantalla siempre se guarda, aunque los efectos de los hijos corran antes que los del proveedor.
- **Cuándo pide:** si no hay entrada, si está `vencida`, si `ahora() - leidoEn` pasó la frescura, o con `forzar`. Si no hace falta, resuelve con lo guardado.
- **Lectura en vuelo** *(rev., B3)*: guarda la versión con la que empezó. Se reutiliza **solo si** esa versión es la vigente de la clave. Un `forzar` sube la versión, así que **nunca** reutiliza una lectura empezada antes; tampoco un `obtener` normal tras un `invalidar`.
- **Respuesta** *(rev., B3)*: si la generación cambió, no se guarda. Si la versión con la que empezó es menor que la vigente (hubo una escritura o un `forzar` mientras viajaba), se guarda con `vencida: true` (la próxima pantalla la vuelve a pedir). Si es la vigente, se guarda fresca. En los tres casos la promesa resuelve con los datos, que el gancho usa (§3.3.2).
- **`invalidar(claves)`**: sube la versión de esas claves para todo dueño y marca `vencida: true` las entradas (objeto nuevo, avisa). No borra datos.
- **Fallo:** no borra lo guardado; la promesa se rechaza. *(rev., menor 7)* Con un `ErrorApi` de estado 401 o 403, el gancho llama a `borrar` y muestra el error.
- **Nunca en el servidor:** con `enNavegador` falso, `obtener` llama a `leer` y devuelve su resultado **sin guardar**, e `instantanea` da `undefined`.
- *(rev., menor 13)* **Fuera de producción** (`process.env.NODE_ENV !== "production"`), los datos guardados se congelan a fondo (`Object.freeze` recursivo) al guardarse: una pantalla que los mute rompe en desarrollo y en las pruebas, no en producción.

**Invalidación al escribir** *(rev., I1)*. Función pura `catalogosInvalidadosPor(metodo, url): ClaveCatalogo[]`:

| La escritura va a (prefijo de la ruta, con límite `/`, `?` o fin) | Invalida |
|---|---|
| `/api/arbol`, `/api/generos`, `/api/mundos`, `/api/lineas`, `/api/equivalencias`, `/api/agrupaciones-estacionalidad`, `/api/estacionalidad` | `arbol`, `arbol_inactivos` |
| `/api/marcas`, `/api/agrupaciones-marca`, `/api/ventas/marcas-nuevas` | `marcas`, `agrupaciones_marca` |
| `/api/tiendas` | `tiendas_destino` |

- `GET` nunca invalida; una escritura que falla, tampoco. `/api/marcas-barrer/…` **no** coincide con `/api/marcas`.
- **Lista explícita «no toca catálogos»** (`RUTAS_SIN_CATALOGO`, en el mismo módulo): todos los prefijos de escritura restantes (`/api/compras`, `/api/proyeccion`, `/api/mesa`, `/api/curvas`, `/api/periodos-atipicos`, `/api/ventas/cargas`, `/api/ventas/mapeos`, `/api/ventas/previsualizar`, `/api/usuarios`, `/api/responsables`, `/api/intercompany`, `/api/precios-objetivo`, `/api/ia`, `/api/direccion`, `/api/seguimiento`, `/api/marcas-barrer`, `/api/agrupaciones-talla`, `/api/reportes`, `/api/auth`…), cada uno con una línea de motivo. La prueba R-9 recorre **todo** `src/app/api/**/route.ts` que exporta `POST`, `PUT`, `PATCH` o `DELETE` y falla si alguna ruta no cae en la tabla ni en esa lista: una ruta nueva obliga a decidir.

**Aviso de escrituras sin importación circular** *(rev., I1 y menor 3)*:

- `api-client.ts` gana `suscribirEscrituras(oyente: (metodo, url) => void): () => void` y `notificarEscritura(metodo, url)`. `llamar()` llama a `notificarEscritura` tras **toda** respuesta `ok` de un método distinto de `GET`. `api-client.ts` **no importa nada** de `src/lib/catalogos/`.
- Los dos clientes con `fetch` propio llaman a `notificarEscritura` tras su respuesta `ok`: `src/lib/ventas/cliente-api.ts` (en su `llamar`, `:43`, que cubre `marcasNuevas` de `:84`) y `planificacion/venta-stock/api-mapeos.ts` (en su `llamar`, `:23`).
- La instancia de la app (`src/lib/catalogos/instancia.ts`, sin React) crea `cacheCatalogos = crearCacheCatalogos({ leer: (u) => api.get(u), ahora: Date.now, enNavegador: typeof window !== "undefined" })` y, al evaluarse, `suscribirEscrituras((m, u) => cacheCatalogos.invalidar(catalogosInvalidadosPor(m, u)))`. Exporta `vaciarCatalogos()`. Las importaciones van en una sola dirección: `catalogos` → `api-client`.

#### 3.3.2 El gancho y el proveedor

**`src/lib/catalogos/use-catalogo.ts`** (`"use client"`):

```ts
useCatalogo<K extends ClaveCatalogo>(clave: K | null, opciones?: { revalidarAlMontar?: boolean }): {
  datos: DatosCatalogo[K] | null;
  cargando: boolean;       // sin datos de esta clave y con una lectura en curso, o con un recargar() en curso
  actualizando: boolean;   // con datos y releyendo
  alDia: boolean;          // (rev.) los datos salen de una lectura terminada en esta visita o están dentro de su frescura
  error: string | null;
  codigo: string | null;
  setError: (m: string | null) => void;
  recargar: () => Promise<void>;   // siempre a la red (forzar); actualiza la caché
}
```

- Misma forma que `useLectura` más `actualizando` y `alDia`. Con `clave = null` no lee nada.
- **Lectura del almacén:** `useSyncExternalStore(cache.suscribir, () => cache.instantanea(dueno, clave), () => undefined)`. En el servidor y en la hidratación no hay datos guardados, así que el primer pintado coincide con el HTML; tras una navegación suave, lo guardado sale en el primer pintado.
- **Edad máxima al montar** *(rev., B2)*: al montar (y al cambiar de clave o de dueño), el gancho decide **una vez** si usa la entrada guardada: si `ahora - leidoEn` pasa de 30 min, la ignora hasta que llegue una lectura nueva (estado local `ignorarHasta = entrada`), y pide con `forzar`. Mientras la pantalla está montada, el reloj no vuelve a decidir nada.
- **Pedir** *(rev., B2, copiado de `use-mis-combinaciones.ts`)*: un efecto al montar y al cambiar de clave o de dueño llama a `obtener(dueno, clave, { forzar: revalidarAlMontar || vieja })`. Un segundo efecto, como el `falta` de `use-mis-combinaciones.ts`, vuelve a pedir si **con la pantalla montada** la entrada desaparece (tras `vaciar` o `borrar`) o queda `vencida` (tras una escritura en otra pantalla de la misma pestaña).
- **Valor resuelto** *(rev., B2)*: el gancho guarda en su estado local lo que resuelve la promesa de su última lectura (`{ clave, dueno, datos }`, descartando respuestas fuera de orden con un contador, como `useLectura`). `datos` = la entrada del almacén si existe y no está ignorada; si no, ese valor local. Así la pantalla recibe sus datos aunque la caché no los haya guardado (generación vieja, fuera del proveedor, servidor).
- **Errores:** sin datos, el error se muestra como hoy. Con datos, una relectura **en segundo plano** que falla conserva los datos sin error visible; un `recargar()` pedido por la pantalla que falla muestra el error. *(rev., menor 7)* Un 401 o 403 borra la entrada y muestra el error siempre.
- **`alDia`** *(rev., menor 8)*: verdadero si la entrada está dentro de su frescura y no `vencida`, o si los datos vienen de una lectura que terminó con la pantalla montada. Lo usan las normalizaciones de la URL que **quitan** parámetros (§3.3.3).

**`src/lib/catalogos/contexto.tsx`** (`"use client"`): `ProveedorCatalogos({ perfil, children })` da `{ perfilId, rol }` por contexto. `AppShell` lo pone alrededor del `Sidebar` y de la columna de contenido. *(rev., B2)* **No llama a `fijarDueno`** (ya no existe): el dueño viaja en cada `obtener`. Fuera del proveedor (pruebas, `/login`), `useCatalogo` lee de la red y no guarda.

- *(rev., menor 7)* El proveedor se suscribe a `supabaseBrowser().auth.onAuthStateChange`: con `SIGNED_OUT`, o con `SIGNED_IN` de un usuario distinto de `perfil.id`, llama a `vaciarCatalogos()`.
- **Salir:** `BotonSalir` (`boton-salir.tsx:18-23`) llama a `vaciarCatalogos()` antes de `signOut()`.
- La defensa de fondo sigue siendo la clave por perfil y rol y el borrado al cambiar de dueño: lo de otro usuario nunca se entrega aunque quedara en memoria.

#### 3.3.3 Adopción: los ganchos públicos no cambian de forma

| Gancho | Archivo | Pasa a | Forma pública |
|---|---|---|---|
| `useArbol(incluirInactivos, opciones?)` | `src/lib/arbol/use-arbol.ts` | `useCatalogo(incluirInactivos ? "arbol_inactivos" : "arbol", opciones)` | Igual: `{ arbol, cargando, error, setError, recargar }`, más `actualizando` y `alDia`. *(rev., I5)* **`cargando = sinDatosDeEstaClave \|\| recargandoExplicito`**: verdadero mientras la clave pedida no tiene datos (también al cambiar el interruptor de inactivos) y mientras corre un `recargar()` de la pantalla. Una relectura en segundo plano **no** pone `cargando` (Árbol, `arbol-panel.tsx:262`, sigue mostrando «Actualizando…» solo tras sus escrituras; Venta y stock, `contexto-mapeos.tsx:88`, no parpadea) |
| `useMarcas`, `useAgrupacionesMarca`, `useTiendasDestino` | `src/lib/compras/use-compras.ts:109`, `:145`, `:150` | `useCatalogo(activo ? clave : null)` | Igual que hoy con `useLectura` |
| Árbol de la captura | `use-catalogo-captura.ts:27` | `useCatalogo(activo ? "arbol_inactivos" : null)` | Igual |
| Agrupaciones del Flujo | `flujo-panel.tsx:100` (`useColeccion`) | `useAgrupacionesMarca()` más un adaptador a `datos: []` | Igual para el panel |

- **No cambian** *(rev., pregunta 2)*: `useProveedores`, `useProveedoresActivos`, `useViajes` y `useOpciones`.
- **Pantallas dueñas** pasan `revalidarAlMontar: true`: Árbol (`arbol-panel.tsx:56`) y Catálogos (`catalogos-panel.tsx:39`). Marcas y Tiendas leen con `?incluir_inactivos=1` por `useColeccion`, que **no** está en la lista: siguen como hoy, y sus escrituras invalidan las claves de los demás.
- **Normalización de la URL con el árbol** *(rev., menor 8)*: el Registro (`registro-panel.tsx:215`) y el Flujo (`catalogoFlujoLeido`, decisión 405) **solo quitan** una línea de la URL con un árbol `alDia`. Con un árbol guardado fuera de su frescura que se está releyendo, esperan a la respuesta: así una línea creada hace un momento por otra persona no se borra de la URL por un árbol viejo.
- **Qué no cambia:** `useLectura`, `useColeccion` y las lecturas que no están en la lista. Intercompany (`useColeccion("/api/marcas")`) queda como está (§7).

### 3.4 E3 · Compras en el celular

Patrón de la decisión 448: las dos vistas en el HTML, tabla en `hidden md:block` y tarjetas en `md:hidden`, sin `matchMedia`. La carga (un solo `role="status"`, §3.2.1) y el vacío se pintan una sola vez, fuera de las dos vistas.

#### 3.4.0 `OrdenTarjetas` al kit

- `src/components/ui/orden-tarjetas.tsx` (nuevo): el selector «Ordenar por» y el botón «▲ Ascendente» / «▼ Descendente» que hoy están en `lista-compras.tsx:378-405`, sin cambiar comportamiento ni texto.
- *(rev., menor 2)* Las funciones puras `opcionesOrden` y `textoSentidoOrden` pasan de `vista-compras.ts` a **`src/components/ui/orden-tarjetas-vista.ts`** (otro nombre que el `.tsx`, para que las importaciones no choquen); `vista-compras.ts` las reexporta.

```ts
OrdenTarjetas<C extends string>({ opciones, orden, onOrdenar, className }: {
  opciones: readonly { clave: C; titulo: string }[];
  orden: { clave: C; dir: "asc" | "desc" } | null;
  onOrdenar: (clave: C) => void;   // misma columna = invierte
  className?: string;
})
```

#### 3.4.1 Lista del Flujo en tarjetas (`lista-filas.tsx`)

`ListaFilas` pinta la `DataTable` de hoy en `hidden md:block` y, por debajo de 768 px, `OrdenTarjetas` (con las columnas ordenables de la tabla: Fila, Estado, IMI, Saldo, En camino, Stock) y `<ul className="space-y-2 md:hidden" aria-label="Filas del flujo">`. Recibe la misma tanda de «Mostrar más».

**`TarjetaFila`**, de arriba abajo (datos en 12 px como mínimo, rótulos en 11 px, B1):

1. **La ruta** (`f.ruta`) como `EnlaceFila` al detalle de la fila, primer elemento, `flex min-h-11 items-center`; a la derecha, el sello de estado (`SelloSenal`), que ya lleva texto.
2. La agrupación (`f.agrupacion`), en texto suave.
3. Los sellos de la proyección (`SellosProyeccion`) y los avisos de la fila (`⚠ …`), si hay.
4. Cifras en una rejilla de tres (`dl`), con rótulo y unidad: **IMI** (meses, `CifraImi`: rojo y ▼ o azul y ▲, A5), **Saldo por comprar** (u · próx. N meses) y **En camino** (u). Segunda fila: **Stock cadena** (u, y debajo «CD …»), y **Posibles** y **Por confirmar** solo si son distintos de cero (pregunta 4), con el «⚠» del posible doble conteo en texto.

- Vacío («Ninguna fila con estos filtros.») y carga una sola vez.
- **Totales por grupo** y la matriz «Total de las filas mostradas» **no cambian** (§7, pregunta 3).

#### 3.4.2 Detalle de una compra: entregas e ingresos en tarjetas (`detalle-compra.tsx`)

En cada `BloqueLinea`, las dos `DataTable` (`:544` y `:548`) quedan en `hidden md:block` y, debajo de 768 px, una lista en forma de tarjeta **armada desde las mismas columnas** (`columnasEntregas`, `columnasIngresos`): una función pura `camposTarjeta(columnas)` separa las de datos de la de acción (`clave === "accion"`).

| Tarjeta | Contenido |
|---|---|
| Entrega (`<ul aria-label="Entregas de la línea N">`) | Arriba, «Llegada esperada» (mes) y el estado; una rejilla con Unidades · Recibidas · Pendiente; temporada y embarque (si la columna está). Abajo, la acción |
| Ingreso (`<ul aria-label="Ingresos de la línea N">`) | Mes y fecha; Unidades; origen y quién; avisos; abajo, la acción («Quitar») |

- *(rev., menor 6)* **Pie de acción:** el `render` de la columna de acción va dentro de un `div` con `[&>*]:w-full [&>*]:min-h-11` (el botón ocupa el ancho y mide 44 px). Si el `render` devuelve `null` (la fila no admite acción), el pie no se pinta.
- Los rótulos de cada dato son el `titulo` de su columna (11 px).
- Los vacíos una sola vez, fuera de las dos vistas.
- **Las reglas de qué acción aparece no cambian**: la tarjeta pinta lo que devuelve el `render` de la columna, que ya decide según `puedeRecibir`, `k'` y el estado.
- Cabecera, rejilla de datos de la línea (`:516`), fotos e Historial no cambian.

### 3.5 E4 · Pestañas en la URL (B5)

#### 3.5.1 El gancho común

**Puro:** `src/lib/url/parametros-url.ts` (nuevo).

- `consultaCon(actual: string, cambios: Record<string, string | null | undefined>, porDefecto?: Record<string, string>): string`: aplica `cambios` a la búsqueda actual (sin `?`); borra la clave si el valor es `null`, `undefined`, `""` o igual a su `porDefecto`; conserva el resto **en su orden** y suma las nuevas al final.
- `normalizarOpcion<T extends string>(pedida: string | null, visibles: readonly T[], porDefecto: T): T`: la pedida si está entre las visibles; si no, `porDefecto` si es visible; si no, la primera visible.
- *(rev., menor 10)* `planCambioPestana({ actual, destino, porDefecto, propios, extra }): { consulta: string; modo: "push" | "replace" | null }`: la consulta resultante (sin la pestaña si es la por defecto, sin los `propios` de las otras pestañas, con `extra`) y el modo: `push` si la pestaña cambia, `replace` si solo cambian los `extra`, `null` si no cambia nada. El gancho solo ejecuta el plan.

**Cliente:** `src/lib/url/use-parametros-url.ts` (nuevo, `"use client"`).

```ts
useParametrosUrl(): {
  valor: (clave: string) => string | null;
  cambiar: (cambios: Record<string, string | null | undefined>, modo: "push" | "replace", porDefecto?: Record<string, string>) => void;
}

usePestanaUrl<T extends string>({ visibles, porDefecto, propios }: {
  visibles: readonly T[];
  porDefecto: T;
  propios?: Partial<Record<T, readonly string[]>>;
}): { pestana: T; cambiarPestana: (p: T, extra?: Record<string, string | null>) => void };
```

- **Lee** con `useSearchParams` y **escribe** con `window.history.pushState` / `replaceState`, como Intercompany y Precios objetivo. **Nunca con `router.push`**.
- El parámetro se llama **`pestana`**. **La pestaña por defecto no se escribe.**
- **Cambiar de pestaña es `push`** (pregunta 6) y **cambiar un filtro o un foco es `replace`**. Con la activación manual de `Tabs` (decisión 443), las flechas no escriben nada.
- **Normalización por rol:** `pestana = normalizarOpcion(valor("pestana"), visibles, porDefecto)`, sin reescribir la URL. `Tabs` y `TabPanel` reciben esa misma pestaña (regla de UX 5).
- Las funciones que hoy cambian de pestaña desde el código (`irAGml`, `irAConjunto`, «Importar archivo» del Árbol, `irAAgrupacion` de Estacionalidad) pasan a `cambiarPestana(…, extra)`.
- Cada página que adopte el gancho envuelve su panel en `<Suspense fallback={<EsqueletoPagina />}>`.

#### 3.5.2 Pantallas y parámetros

| Pantalla | Archivo | `pestana` (por defecto primero) | Otros parámetros (`replace`) | Notas |
|---|---|---|---|---|
| Marcas | `maestros/marcas/marcas-panel.tsx` | `marcas` · agrupaciones · conjuntos · gml · importar | En `gml`: `marca`, `nodo`. En `conjuntos`: `cabeza` | *(rev., I6)* **El foco va a la URL solo al llegar por enlace o por `irAGml` / `irAConjunto`**; lo que el usuario elija después dentro de la pestaña no se escribe (la URL guarda el foco con el que se entró). La página deja de leer `searchParams`; `?pestana=gml&nodo=<id>` (desde el Árbol) sigue abriendo lo mismo. `conjuntos` solo visible con `puedeEditar` |
| Tiendas | `maestros/tiendas/tiendas-panel.tsx` | `tiendas` · calendario · ignoradas · importar | En `tiendas`: `estado` (por defecto `todos`) | Entrar en `ignoradas`, también por la URL, recarga su lista (`:69`) |
| Árbol | `maestros/arbol/arbol-panel.tsx` | `arbol` · importar | `nivel` (`todos` · `gmle`) | Sin `puedeEditar` (comprador): `visibles = ["arbol"]` |
| Catálogos | `maestros/arbol/catalogos/catalogos-panel.tsx` | `generos` · mundos · lineas · tallas | — | |
| Estacionalidad | `maestros/estacionalidad/estacionalidad-panel.tsx` | `mapa` · agrupaciones · asignacion · faltantes · importar | En `asignacion`: `vista` (`arbol` · `agrupacion`) | La página deja de leer `searchParams`; `?pestana=faltantes` sigue igual. `importar` solo con `puedeEditar` |
| Responsables | `maestros/responsables/responsables-panel.tsx` | (sin pestañas) | `filtro` (`todas` · `faltantes` · `sin_responsable`) **o** `responsable=<id>` | *(rev., I6 y pregunta 3)* Elegir un chip **siempre** escribe su valor, también «Todas» (así «Todas» sobrevive a la recarga aunque el por defecto del rol sea «Mis»); «Mis» y el filtro por usuario escriben `responsable=<id>` y borran `filtro`, y un chip de `filtro` borra `responsable`. **Si llegan los dos, manda `responsable`** (es el más concreto y es el que traen los enlaces desde `/usuarios`). Sin ninguno, el por defecto de hoy (`:72-77`). La página deja de leer `searchParams` |
| Reporte GMLE | `maestros/agrupacion-gmle/agrupacion-gmle-panel.tsx` | `resumen` · detalle · anomalias | `agrupacion`, `genero`, `mundo`, `nivel`, `anomalia`, `genericas=1`, `solo_anomalias=1` | El texto del buscador no va a la URL |
| Venta y stock | `planificacion/venta-stock/venta-stock-panel.tsx` | `cargar` · cargas · mapeos | — | Cargar sigue montada con `hidden` (`:88`): cambiar de pestaña no pierde el archivo |
| Motor de IA | `administracion/ia/ia-panel.tsx` | `configuracion` · evaluaciones · uso | — | |
| Proveedores | `compras/proveedores/proveedores-panel.tsx` y `components/proveedores/detalle-proveedor.tsx` | En el detalle: `ficha` · historial | `proveedor=<id>` abre el detalle (`push`; Atrás vuelve a la lista) | Un `proveedor` que no existe o no carga: la lista con un aviso. Formularios y filtros de la lista en memoria |

**Lo que no va a la URL:** «Mostrar inactivos», textos libres de búsqueda, formularios y diálogos, y la selección dentro de una tabla (pregunta 7).

## 4. Pantallas: qué ve cada rol

Nadie gana ni pierde acceso a datos ni a acciones.

| Rol | Qué cambia |
|---|---|
| Todos | Al cambiar de pantalla, también dentro de la misma sección, la forma de la pantalla al instante; tablas y tarjetas con esqueleto en la primera carga; «Algo falló al mostrar esta pantalla» con «Reintentar» si un componente se rompe o no se pudo leer el perfil; «No encontramos esta página» en una URL que no existe; en una ruta que su rol no ve, un aviso breve en vez de blanco |
| Comprador y gerente de compras | Pasar entre Huecos, Flujo, Registro y la captura de una compra no vuelve a esperar el árbol, las marcas, las agrupaciones ni las tiendas; en el celular, la lista del Flujo y las entregas e ingresos de una compra en tarjetas, con la acción a la vista. *(rev., I6)* También el comprador gana la pestaña y el foco en la URL donde entra: **Árbol** (sin pestañas, con `nivel`), **Responsables** (filtro) y **Proveedores** (proveedor y pestaña) |
| Planner, admin y gerente | Lo anterior y, en Marcas, Tiendas, Catálogos, Estacionalidad, Reporte GMLE, Venta y stock y (admin) Motor de IA, recargar o compartir el enlace abre la misma pestaña y el mismo foco; Atrás vuelve a la pestaña anterior |

**Validaciones a la vista:** ninguna nueva.

## 5. Reglas de negocio (invariantes que el código garantiza y vitest prueba)

1. **La caché nunca entrega datos de otro usuario ni de otro rol.** `instantanea(duenoB, k)` es `undefined` aunque exista la entrada de `duenoA` para `k`, con `A ≠ B` en `perfilId` **o** en `rol`; un `obtener` con otro dueño borra lo del anterior (R-9).
2. **La caché nunca guarda en el servidor.** Con `enNavegador: false`, ningún `obtener` deja entrada y toda `instantanea` es `undefined` (R-9).
3. **Salir vacía la caché**, y una respuesta en vuelo del usuario anterior que llega después **no se guarda** (generación) (R-9). *(rev.)* La **primera** respuesta de la primera pantalla sí se guarda (del estado sin dueño al primero no hay borrado).
4. *(rev.)* **Lo escrito no queda tapado por una lectura vieja:** una respuesta que empezó antes de una escritura o de un `recargar()` se guarda vencida (o no se guarda) y `recargar()` nunca reutiliza una lectura empezada antes (R-9).
5. **Solo se guardan los cinco catálogos de la lista.** `useCatalogo` no acepta otra clave (tipo cerrado), y ninguna **lectura** (`useLectura(`, `useColeccion(`, `api.get(`) usa una de esas cinco URL exactas fuera de `src/lib/catalogos/`, salvo las excepciones listadas con motivo (R-10).
6. **Toda ruta de escritura de la API está clasificada:** en la tabla de invalidación o en `RUTAS_SIN_CATALOGO` (R-9). Una escritura correcta en la misma pestaña, también por los clientes con `fetch` propio, deja vencidos los catálogos que toca; una fallida, no.
7. **`recargar()` siempre va a la red** y deja la caché con la respuesta nueva (R-9).
8. **La instantánea no depende del reloj** y conserva su identidad mientras nadie cambie la entrada (R-9).
9. **Los ganchos públicos conservan su forma** (prueba de tipos, R-10), y `useArbol().cargando` es «sin datos de esta clave o `recargar()` en curso».
10. **`error.tsx` nunca muestra `error.message`**; muestra el `digest` si viene; «Reintentar» vacía los catálogos y llama a `retry()` (R-4).
11. **Esqueleto accesible:** un solo estado anunciado por pantalla (`role="status"` con `aria-busy` y el texto oculto), relleno `aria-hidden`; `DataTable` con `cargando` conserva «Cargando…» en el HTML (R-1).
12. **Tarjetas y tabla dicen lo mismo:** cada fila del Flujo y cada entrega o ingreso aparecen una vez en cada vista, con los mismos enlaces y acciones; las columnas de las tarjetas salen de las definiciones de la tabla (R-7, R-8).
13. **La URL manda en las pestañas, normalizada por rol**; la por defecto no se escribe; cambiar de pestaña hace `push` y borra los parámetros propios de las otras; un filtro hace `replace` (R-11, R-12).
14. **B5 no hace viajes al servidor:** ningún panel adoptado llama a `router.push` ni `router.replace` para cambiar de pestaña (R-12).
15. *(rev.)* **Un error al leer `perfiles` no se confunde con un usuario sin perfil** (R-5).

## 6. Criterios de aceptación / hito de prueba

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (R-1 a R-13) y `npm run build` en verde; QA apto, con los `loading` por sección comprobados en `next start` y la medición de precarga (R-6) dentro de su criterio; `seguridad` apto sobre E2 y `guard.ts`; `pruebas` (haiku) en VERDE.

### 6.1 Plan de pruebas (vitest en `node`, sin DOM: `renderToStaticMarkup` y funciones puras; sin dependencias nuevas)

Un archivo por tarea: `tests/ux6.esqueletos.test.ts` (R-1, R-2), `tests/ux6.next-archivos.test.ts` (R-3 a R-5), `tests/ux6.precarga.test.ts` (R-6), `tests/ux6.cache-catalogos.test.ts` (R-9), `tests/ux6.catalogos-adopcion.test.ts` (R-10), `tests/ux6.tarjetas-flujo.test.ts` (R-7), `tests/ux6.tarjetas-detalle.test.ts` (R-8), `tests/ux6.parametros-url.test.ts` (R-11) y `tests/ux6.pestanas-url.test.ts` (R-12).

1. **R-1 Esqueletos.** Las cuatro piezas: con `anunciar`, `role="status"`, `aria-busy="true"`, `sr-only` con la etiqueta; con `anunciar={false}`, ni `role` ni texto; bloques y relleno `aria-hidden`; `motion-reduce:animate-none`; HTML idéntico en dos pintados. `EsqueletoPagina`: **un** `role="status"` en todo su HTML. `DataTable` con `cargando`: tres renglones con el `className` de cada columna, «Cargando…» una vez, `aria-busy` en el `<tbody>`, los renglones 2 y 3 `aria-hidden`, sin `<tfoot>`; sin `cargando`, el HTML de hoy.
2. **R-2 Esqueletos en Compras.** Huecos, Flujo, Registro y la lista de embarques en carga pintan su esqueleto con su texto propio como etiqueta oculta («Cargando huecos…», «Calculando el flujo…», «Cargando los embarques…»). `ListaCompras` cargando: «Cargando…» **una vez**, un solo `role="status"`, y `vistaTabla` y `vistaTarjetas` vacías (`tests/ux5.tarjetas.test.ts:80-82` sin cambios). Las 14 páginas con `Suspense` usan `EsqueletoPagina` (estática).
3. **R-3 `loading.tsx` y `not-found.tsx`.** *(rev.)* Existen los ocho `loading.tsx` de §3.2.2, sin `"use client"`, y todos reexportan `@/components/layout/carga-pantalla`; no existe `compras/registro/nueva/loading.tsx`. `not-found` lleva el enlace a `/`, `metadata.title` «Página no encontrada», y **ninguno de los módulos propios que importa (directa o indirectamente, dentro de `src/`) tiene `"use client"`**. No existe `src/app/(app)/not-found.tsx`.
4. **R-4 `error.tsx` y `global-error.tsx`.** Los tres con `"use client"` y `{ error, retry }`. Con un `Error` con `digest`: título, «Reintentar», «Ir al inicio» (menos en `global-error`), «Código: …» y «avisa al administrador»; con `message` «secreto-123», ese texto **no** aparece; con un valor que no es `Error`, sin código y sin romper. `global-error` con `<html lang="es">` y `<body>`. Estática: ninguno usa `dangerouslySetInnerHTML` ni lee `error.message`; el manejador de «Reintentar» llama a `vaciarCatalogos()` antes que a `retry()`.
5. **R-5 `perfilActual` y `AppShell`.** Estática: `guard.ts` importa `cache` de `react` y `perfilActual` está envuelta; `requireUser` no. *(rev.)* Con un cliente de Supabase falso: consulta con `error` → lanza (y el texto no lleva el correo ni el id); `data` nula sin error → `sin_perfil`; usuario nulo → `sin_sesion`. `AppShell` con una ruta no permitida pinta el aviso con `role="status"` y no los `children`.
6. **R-6 Precarga.** Estática: todos los `<Link>` de los archivos de la tabla de §3.2.4 pasan a `EnlaceFila`; `EnlaceFila` pinta `Link` con `prefetch={false}` aunque le pasen otro valor. `prefetchDeEnlace`: sin intención → `false`; intención de menos de 100 ms → `false`; de 100 ms o más → `null`. **QA en `next start`:** el criterio de §3.2.4 en las seis pantallas.
7. **R-7 Tarjetas del Flujo.** `ListaFilas` con tres filas: tabla en `hidden md:block`; `<ul aria-label="Filas del flujo">` en `md:hidden` con un `<li>` por fila; el enlace primero, con `min-h-11` y sin precarga; sello de estado en texto; IMI con su flecha, saldo, en camino y stock con CD; Posibles y Por confirmar solo si ≠ 0; vacío y carga una sola vez; `OrdenTarjetas` con las claves ordenables de la tabla. El Registro con `OrdenTarjetas`: `tests/ux5.tarjetas.test.ts` sigue en verde.
8. **R-8 Tarjetas del detalle de compra.** `camposTarjeta` separa `accion`; con dos entregas (una con «Confirmar ingreso») y un ingreso (con «Quitar»): cada vista tiene dos entregas y un ingreso; la acción una vez por vista, en la tarjeta dentro de `[&>*]:w-full [&>*]:min-h-11`; la entrega sin acción no pinta el pie; vacíos una sola vez; un rol sin permiso de recibir no ve la acción en ninguna vista.
9. **R-9 Caché pura** (`crearCacheCatalogos` con `leer`, `ahora` y `enNavegador` falsos):
   - Dueños A y B (otro `perfilId`; mismo `perfilId` con otro `rol`) nunca se ven; `obtener` con B tras A borra lo de A.
   - *(rev., B2)* Del estado sin dueño a A, la primera respuesta **se guarda** (caso «efectos del hijo antes que los del padre»); `instantanea` devuelve el **mismo objeto** en dos llamadas sin cambios y **no cambia al avanzar el reloj** (30 min o más); `vaciar` con la pantalla montada → `instantanea` `undefined` y aviso a los suscriptores.
   - *(rev., B3)* Lectura empezada, `invalidar` mientras viaja → la respuesta se guarda `vencida` y el siguiente `obtener` pide de nuevo; `obtener` con `forzar` mientras otra viaja → **dos** llamadas a `leer` y queda guardada la del `forzar`; un `obtener` normal tras `invalidar` no reutiliza la lectura en vuelo previa; dos `obtener` normales seguidos sin cambios → **una** llamada.
   - `enNavegador: false` no guarda; frescura 2 min; `vaciar` y cambio de dueño descartan respuestas tardías; un fallo no borra lo guardado; `borrar` quita la entrada; fuera de producción, los datos guardados están congelados.
   - `catalogosInvalidadosPor`: la tabla de §3.3.1 entera; `GET` no invalida; `/api/marcas-barrer/x` no toca `marcas`; `/api/marcas/123` y `/api/estacionalidad/asignar` sí; `/api/ventas/marcas-nuevas` toca marcas y agrupaciones.
   - *(rev., I1)* **Exhaustiva:** recorre `src/app/api/**/route.ts`; toda ruta que exporta `POST`, `PUT`, `PATCH` o `DELETE` cae en la tabla o en `RUTAS_SIN_CATALOGO` (y cada entrada de esa lista tiene motivo).
10. **R-10 Adopción.** *(rev., I2)* Estáticas: ninguna **lectura** (`useLectura(`, `useColeccion(`, `api.get(`) con una de las cinco URL **exactas** de la lista fuera de `src/lib/catalogos/`, salvo las excepciones listadas con motivo en la prueba (p. ej. Intercompany, `useColeccion("/api/marcas")`, §7); `api-client.ts` no importa nada de `src/lib/catalogos/` y llama a `notificarEscritura` solo tras `ok` y método distinto de `GET`; `cliente-api.ts` y `api-mapeos.ts` llaman a `notificarEscritura` tras `ok`; `BotonSalir` llama a `vaciarCatalogos()` antes de `signOut()`; `AppShell` envuelve con `ProveedorCatalogos`, que se suscribe a `onAuthStateChange`; Árbol y Catálogos pasan `revalidarAlMontar: true`; Registro y Flujo condicionan el quitar línea a `alDia`. Tipos (`// @ts-expect-error`): `useCatalogo("proveedores")` no compila; `useCatalogo("marcas").datos` es `MarcaFila[] | null`; los ganchos públicos adoptados conservan su tipo de retorno; *(rev., I5)* `useArbol` sigue devolviendo `arbol`, `cargando`, `error`, `setError` y `recargar` con sus tipos.
11. **R-11 URL pura.** `consultaCon` (nulos, vacíos y por defecto fuera; orden; nuevas al final; vacía). `normalizarOpcion` (visible, no visible, inventada, nula, por defecto no visible). *(rev.)* `planCambioPestana`: otra pestaña → `push` y sin los `propios` ajenos; misma pestaña con `extra` → `replace`; nada que cambiar → `null`; destino por defecto → sin `pestana`.
12. **R-12 Pestañas adoptadas.** Estática por cada uno de los diez paneles: usa el gancho; ya no tiene `useState` de pestaña; no llama a `router.push` ni `router.replace`; su página envuelve el panel en `Suspense` con `EsqueletoPagina`; Marcas, Estacionalidad y Responsables ya no leen `searchParams` en la página. Pintado con búsquedas de prueba: Marcas `?pestana=gml&nodo=n1` abre GML con ese nodo; `?pestana=conjuntos` sin `puedeEditar` abre la por defecto; Estacionalidad `?pestana=faltantes`; Responsables `?filtro=todas` para un rol con GM abre «Todas», y `?filtro=faltantes&responsable=u1` abre el filtro por `u1`.
13. **R-13 Nada roto.** Siguen en verde, ajustadas solo donde esta ficha cambia el marcado a propósito: `tests/ui.kit-ux.test.ts`, `tests/ux5.*.test.ts`, `tests/ux3.registro.test.ts`, `tests/ux3.huecos-flujo.pantalla.test.ts`, `tests/ux.tanda1.test.ts`, `tests/agrupadores.pantalla.render.test.ts`, *(rev.)* `tests/agrupadores.tarjetas.pantalla.test.ts` (`:235` busca «Cargando los embarques…», que se conserva como etiqueta), `tests/direccion.render.test.ts` (`:232`, «Cargando el tablero…»), `tests/curvas.render-trabajo.test.ts` (`:415`, `:463`), `tests/crecimientos.pantalla-render.test.ts` (`:157`, `:572-574`), `tests/registro.soporte.ts` y las de Compras, Maestros y Proyección que lean `DataTable`, `ListaFilas`, `DetalleCompra` o las pestañas. QA busca con `grep` cualquier otra.

### 6.2 Recorrido de QA (además de R-1 a R-13)

A 390, 768 y 1366 px, con sesión y los tres roles, en Chromium y, si se puede, WebKit, sobre `next build && next start`:

- **Al cerrar T2:** el esqueleto sale de Inicio a Compras, de Registro a Flujo, de Huecos a Viajes y embarques, de Árbol a Catálogos, de Proyección a Fotos y de Fotos a Comparar; **no** sale al abrir una compra, una fila o una pestaña.
- Un error forzado en desarrollo muestra `(app)/error.tsx` con el menú y «Reintentar» lo recupera; un error de lectura de `perfiles` simulado muestra `src/app/error.tsx`; `/no-existe` muestra «No encontramos esta página».
- La medición de precarga de §3.2.4 en las seis pantallas.
- *(rev., menor 9; antes AN-8 y AN-9)* **Caché, en la pestaña Red:** Registro → Flujo → Registro sin pedir `/api/arbol` ni `/api/marcas` dentro de los 2 min; tras guardar algo en Maestros › Árbol, volver al Registro relee el árbol; salir como P y entrar como C1 en la misma pestaña: la primera lectura de `/api/marcas` de C1 sale a la red y sus marcas llegan sin la configuración de planificación.
- Las diez pantallas de B5 con recarga, Atrás y enlace copiado; consola sin avisos de la CSP.

### 6.3 Sección AN para `docs/pruebas/cowork-checklist.md` (borrador; la pasa el `documentador` al cerrar)

> ## AN. UX 6: carga y errores, Compras en el celular y pestañas en la URL (hito de `0.32.2 · UX 6`, ficha `docs/modulos/ux6-carga-celular-maestros.md`, §6 y su cierre)
>
> Contexto: al cambiar de pantalla se ve al instante la forma de lo que viene, también dentro de la misma sección; tablas y tarjetas cargan con esqueleto; si algo falla al pintar hay una pantalla propia con «Reintentar»; una URL que no existe tiene su página; las pantallas no vuelven a esperar el árbol, las marcas ni las tiendas que acaban de leer; en el celular, la lista del Flujo y las entregas de una compra se ven en tarjetas; en Maestros y otras pantallas, la pestaña queda en la URL. Sin migración ni rutas. **Solo lectura.** La sección AM es la de la E2b de 07k.
>
> **Prerrequisitos.** La `0.32.2 · UX 6` publicada; usuarios de prueba: comprador C1, planner P y tu admin A. Dispositivos: una laptop con Chrome (y Safari si se puede) y un iPhone. Datos de ejemplo: línea DENIM, agrupación VALOR, marca ALFA, proveedor «Proveedor Norte».
>
> ### AN-A. Carga y errores (laptop)
>
> 1. **Cambiar de pantalla.** Como P, desde el menú ir de Inicio a Registro de compras, y **dentro de Compras** del Registro al Flujo mensual y a Viajes y embarques; después a Proyección y, dentro de Maestros, de Árbol de producto a Catálogos: al hacer clic, la pantalla muestra al instante su forma en gris (título, barra y tabla) y luego los datos, sin que la página salte. Anotar si alguna se queda en gris más de 3 s o si en algún cambio la pantalla vieja se queda quieta sin señal.
> 2. **Misma pantalla, otro elemento.** En el Registro, abrir una compra y volver; en el Flujo, abrir una fila y volver; en Tiendas, cambiar de pestaña: **no** aparece la forma en gris de toda la pantalla.
> 3. **Primera carga de una tabla.** Al entrar por primera vez al Registro, la tabla muestra renglones grises mientras llegan las compras (al filtrar después, conserva las filas y avisa «actualizando», como antes).
> 4. **Página que no existe.** Abrir `/compras/no-existe`: «No encontramos esta página» con «Volver al inicio», que lleva a Inicio.
> 5. **Pantalla de otro rol.** Como C1, abrir a mano `/maestros/agrupacion-gmle`: un aviso breve («Esta pantalla no está disponible para tu rol…») y luego Inicio; nunca una pantalla en blanco.
> 6. **Pantalla de error.** No se puede forzar en producción: QA la probó. Si durante el hito aparece «Algo falló al mostrar esta pantalla», anotar el «Código», pulsar «Reintentar» y decir si se recuperó.
>
> ### AN-B. Catálogos sin esperar (laptop)
>
> 7. **Ida y vuelta.** Como C1, abrir el Registro, pasar al Flujo y volver al Registro en menos de dos minutos: los filtros de género, mundo, línea y marca están listos al instante, sin «…».
> 8. **Cambio de usuario.** Como P, abrir el Registro; cerrar sesión; entrar como C1 en la misma pestaña y abrir el Registro: todo funciona y C1 no ve nada que no viera antes. (QA comprobó en la pestaña Red que no se reutiliza nada de P.)
>
> ### AN-C. Celular (iPhone)
>
> 9. **Flujo en tarjetas.** Como C1, Compras › Flujo mensual: la lista se ve en tarjetas con la fila (enlace), el estado en texto, IMI con su flecha, saldo por comprar, en camino y stock; «Ordenar por» y «▲ Ascendente» / «▼ Descendente» cambian el orden; «Mostrar más» sigue; tocar la fila abre su detalle.
> 10. **Entregas de una compra.** Abrir una compra con entregas: cada entrega es una tarjeta con mes, unidades, recibidas, pendiente y estado; si C1 puede asignar embarque o confirmar ingreso, el botón ocupa el ancho abajo de la tarjeta, sin desplazar en horizontal. **No pulsarlo.** Los ingresos confirmados, también en tarjetas.
> 11. **Registro.** Las tarjetas del Registro siguen como en la AL (paso 9).
>
> ### AN-D. Pestañas en la URL (laptop)
>
> 12. **Recargar.** Como P, en Maestros › Marcas abrir «Marcas relevantes por GML»; recargar: sigue en esa pestaña. Lo mismo en Tiendas («Calendario»), Árbol › Catálogos («Mundos»), Agrupaciones de estacionalidad («Faltantes»), Reporte agrupación GMLE («Anomalías», con una agrupación elegida: sigue elegida), Carga de venta y stock («Cargas») y, como A, Motor de IA («Uso»).
> 13. **Responsables.** Como C1 (con GM asignados), en Responsables elegir «Todas» y recargar: sigue en «Todas», no vuelve a «Mis».
> 14. **Atrás.** En Tiendas, pasar de «Tiendas» a «Calendario» y a «Importar»; Atrás vuelve a «Calendario» y luego a «Tiendas».
> 15. **Compartir.** Copiar el enlace de Proveedores › «Proveedor Norte» › «Historial» y abrirlo en otra pestaña (también como C1): abre ese proveedor en «Historial».
> 16. **Enlaces de siempre.** Desde el Árbol, el enlace a las marcas relevantes de un nodo y el de «faltantes» de estacionalidad abren lo mismo que antes; desde Usuarios, «ver sus responsables» abre la matriz filtrada por ese usuario.
>
> **Con los tres roles.** Repetir 1, 7 y 9 como A: nada nuevo que no viera ya.
>
> Además, en cada paso: la versión del pie del menú es **0.32.2 · UX 6** o posterior y no hay errores en la consola. **Validación de negocio (Javier):** que la app ya no parece colgada al cambiar de pantalla, que el Flujo y una compra se pueden usar en el celular, y que en Maestros el enlace abre la misma pestaña.

## 7. Fuera de alcance

- **Inicio como tablero (cambio de fondo 5, M1):** M16. El `(app)/loading.tsx` cubre también Inicio.
- *(rev.)* **Proveedores, viajes y opciones de agrupadores en la caché** (pregunta 2): cambian en el día; se siguen pidiendo al montar.
- **Totales por grupo y la matriz de totales del Flujo en el celular** (pregunta 3).
- **«Nueva compra» y el formulario de líneas en el celular**, la cabecera de la compra, Conciliación, la lista de viajes y la tabla de asignaciones del embarque.
- **Caché de otras lecturas:** el flujo, Huecos (también la cabecera `useHuecos(1)` que el Registro pide al entrar y que calcula el flujo: candidata a una ruta ligera aparte, con su ficha), las compras, la proyección, «mis combinaciones» (ya tiene la suya) y las colecciones de Maestros con `?incluir_inactivos=1`. Intercompany sigue con su `useColeccion("/api/marcas")`.
- **Caché compartida en el servidor** (decisión 454).
- **Recargas tras cada acción en una compra** (M10, tercer punto).
- **`useLinkStatus` y barras de progreso.**
- **Textos libres, interruptores y diálogos en la URL** (pregunta 7).
- **El resto de M7, B2, B3 y B6. Paginar en el servidor.**

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| **La caché muestra a un usuario o a un rol lo que la API le daría a otro** | Clave `perfilId \| rol \| catálogo`; `obtener` con otro dueño borra lo anterior; `vaciarCatalogos()` al salir y con `onAuthStateChange`; generación; sin dueño no se guarda. Reglas 1 a 3, R-9, R-10, QA en la pestaña Red. **Revisión de `seguridad` antes de publicar E2** |
| **Un catálogo se guarda en la memoria del servidor** | `enNavegador` falso no guarda; `getServerSnapshot` sin datos; regla 2 y R-9 |
| *(rev., B2)* **La primera respuesta se descarta y la pantalla se queda esperando**, o una pantalla montada se vacía por el reloj | Sin `fijarDueno`; del estado sin dueño al primero no hay borrado; el gancho usa el valor resuelto de la promesa y vuelve a pedir si lo guardado falta (efecto `falta`); instantánea sin reloj. Regla 8 y R-9 |
| *(rev., B3)* **Una lectura vieja tapa lo recién escrito** | Versión por clave; respuesta de versión vieja guardada vencida; `forzar` nunca reutiliza. Regla 4 y R-9 |
| Una escritura que cambia un catálogo no lo invalida (ruta nueva, `fetch` propio) | Prueba exhaustiva sobre todas las rutas de escritura (R-9); `notificarEscritura` en los dos clientes propios (R-10); frescura corta (2 min) como red de seguridad |
| Catálogos viejos entre sesiones distintas | Hasta 2 min (pregunta 1); el servidor valida igual cualquier id; las normalizaciones que quitan parámetros esperan a un árbol `alDia` |
| Una pantalla muta los datos compartidos | Congelado a fondo en desarrollo y pruebas (rompe allí, no en producción) |
| *(rev., B1)* **El esqueleto no sale dentro de una sección** | Un `loading.tsx` por sección y en los anidados que se navegan entre sí (§3.2.2); QA en `next start` al cerrar T2 |
| **La precarga multiplica las peticiones al servidor** | `EnlaceFila` en toda lista o tarjeta, precarga por intención sostenida en el menú, medición en seis pantallas (R-6) y recurso escrito |
| El esqueleto sale al abrir una compra o una fila | Según `layout-router.js`, la búsqueda no cambia el `stateKey` (§0.5); QA y AN-2. Si saliera, esos enlaces pasan a `window.history.pushState` |
| *(rev.)* Que `perfilActual()` lance cambia el comportamiento ante un corte de Supabase | Es lo buscado (antes se veía «Tu usuario no está dado de alta», que es falso); el texto del error no lleva datos; `seguridad` lo revisa; R-5 |
| `error.tsx` deja ver un dato | Nunca muestra `message`; solo el `digest` (regla 10, R-4) |
| Las dos vistas duplican enlaces, conteos y anuncios | Carga y vacío una sola vez con un solo `role="status"`; vista oculta con `display: none`; pruebas por vista (`tests/registro.soporte.ts`) |
| B5 llena el historial | Solo pestaña y apertura de proveedor hacen `push`; el resto `replace`; las flechas de `Tabs` no activan |
| Choques de archivos con otras entregas en curso | E2 toca pocos paneles (Flujo, Registro y Árbol: una línea cada uno); E3 toca `lista-filas.tsx`, `detalle-compra.tsx` y `lista-compras.tsx`; quien cierre segundo rebasa. M16 no toca estos archivos |

## 9. Entregas divisibles y orden recomendado

Sin `datos` ni `backend`. El `frontend` (opus) construye todo; `guard.ts` y la caché los revisa `seguridad`.

| Entrega | Tareas | Archivos principales | Pruebas | Depende de |
|---|---|---|---|---|
| **E1 · Carga y errores** | **T1** kit (`esqueleto.tsx`, `DataTable`, `EnlaceFila`). **T2** los ocho `loading.tsx` y `carga-pantalla.tsx`, `error.tsx` ×2, `global-error.tsx`, `not-found.tsx`, `AppShell`, `perfilActual` (con QA de los `loading` en `next start` al cerrar). **T3** esqueletos en Compras, `ListaCompras` cargando y las 14 `Suspense`. **T4** precarga: `EnlaceMenu` y `EnlaceFila` en los archivos de §3.2.4 | `src/components/ui/esqueleto.tsx`, `enlace-fila.tsx`, `src/components/layout/carga-pantalla.tsx` (nuevos), `data-table.tsx`, los `loading.tsx`, `error.tsx`, `global-error.tsx`, `not-found.tsx`, `app-shell.tsx`, `guard.ts`, `sidebar.tsx`, las 14 páginas, `huecos-panel.tsx`, `flujo-panel.tsx`, `lista-compras.tsx`, `agrupadores/lista-tarjetas.tsx`, y los de la tabla de precarga | R-1 a R-6 | — (T2 a T4 tras T1; T3 y T4 en serie: comparten `lista-compras.tsx`) |
| **E4 · Pestañas en la URL** | **T5** gancho y puros. **T6** adopción en los diez paneles y sus páginas | `src/lib/url/*` (nuevos), los diez paneles de §3.5.2 y sus `page.tsx` | R-11, R-12 | T5 sin dependencias; T6 tras T1 y T5 |
| **E3 · Compras en el celular** | **T7** `OrdenTarjetas` y su uso en el Registro. **T8** tarjetas del Flujo. **T9** tarjetas de entregas e ingresos | `src/components/ui/orden-tarjetas.tsx` y `orden-tarjetas-vista.ts` (nuevos), `lista-compras.tsx`, `vista-compras.ts`, `lista-filas.tsx`, `detalle-compra.tsx` | R-7, R-8 | T3 y T4 (mismos archivos, en serie) |
| **E2 · Caché de catálogos de maestros** | **T10** módulo puro e instancia. **T11** `suscribirEscrituras` / `notificarEscritura` en `api-client.ts`, los dos clientes propios, `vaciarCatalogos()` en `BotonSalir` y en los `error.tsx`. **T12** gancho, proveedor (con `onAuthStateChange`) y adopción | `src/lib/catalogos/*` (nuevos), `api-client.ts`, `ventas/cliente-api.ts`, `venta-stock/api-mapeos.ts`, `boton-salir.tsx`, `app-shell.tsx`, los `error.tsx`, `use-arbol.ts`, `use-compras.ts`, `use-catalogo-captura.ts`, `flujo-panel.tsx`, `registro-panel.tsx` (solo `alDia`), `arbol-panel.tsx`, `catalogos-panel.tsx` | R-9, R-10 | T10 sin dependencias; T11 y T12 tras T2 (mismos `app-shell.tsx` y `error.tsx`) y tras T3/T4 y T8 en `flujo-panel.tsx` |
| **Cierre** | **T13** QA (R-1 a R-13 y §6.2). **T14** `seguridad` (sonnet) sobre E2 y `guard.ts`. **T15** `pruebas` (haiku). **T16** `documentador`: PLAN, bloque «Estado» del informe de UX (M9, M10, M11 y B5 resueltos), DECISIONES 451 a 460, CHANGELOG, sección AN y `APP_VERSION` | — | — | E1 a E4 |

**Orden recomendado.**

- **Ola 1:** T1, T5 y T10 en paralelo (kit, gancho de URL, caché pura: no comparten archivos).
- **Ola 2:** T2 (con la comprobación de los `loading` en `next start` antes de seguir); T3 → T4 en serie; T6 en paralelo (tras T1 y T5).
- **Ola 3:** T7 → T8 → T9 (tras T4); T11 y T12 (tras T2 y T8).
- **Cierre:** T13, T14, T15 y T16.
- **E2 va al final** por ser la única con riesgo de seguridad. Si su revisión se alarga, **E1, E3 y E4 se publican antes como `0.32.2 · UX 6`** y E2 sale después con el parche siguiente, misma etiqueta (pregunta 9). En ese caso los `error.tsx` salen sin `vaciarCatalogos()` y T11 se lo suma.
- Cada tarea hace su commit al terminar (`UX: …`); `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` pasan antes de cada uno.

## 10. Decisiones propuestas (a registrar en `docs/DECISIONES.md` al construir, con el número que toque)

- **451 · Esqueletos en el kit** (`Esqueleto`, `EsqueletoTabla`, `EsqueletoTarjetas`, `EsqueletoPagina`), con un solo estado anunciado por pantalla (`role="status"`, `aria-busy`, texto oculto con la etiqueta propia de cada pantalla), relleno `aria-hidden`, sin animación con movimiento reducido y sin azar; `DataTable` con `cargando` pinta tres renglones y conserva «Cargando…» oculto. *Por qué:* M9; el texto suelto hace saltar la página. *Descartado:* indicador giratorio y esqueletos distintos por pantalla.
- **452 · Archivos especiales de Next:** *(rev.)* un `loading.tsx` en `(app)`, uno por sección (Compras, Planificación, Maestros, Administración) y en los anidados que se navegan entre sí (`maestros/arbol`, `planificacion/proyeccion`, `planificacion/proyeccion/fotos`), todos reexportando un mismo componente; `error.tsx` en `(app)` y en la raíz con «Reintentar» (vacía catálogos y `retry`), «Ir al inicio» y el `digest`, nunca el `message`; `global-error.tsx`; `not-found.tsx` en la raíz sin módulos propios de cliente. Sin `(app)/not-found.tsx`. `AppShell` con aviso en vez de blanco. *Por qué:* el router de Next 16.4.6 pinta el `Suspense` del `loading` por hijo del segmento con su `stateKey`, así que uno solo en `(app)` no sale al cambiar de pantalla dentro de una sección; `error.js` no envuelve el layout de su segmento. *Descartado:* un único `loading.tsx` en `(app)`, mostrar el `message` y `global-not-found`.
- **453 · Precarga:** todo `<Link>` dentro de una lista, tabla o tarjeta es `EnlaceFila` (`prefetch={false}`); el menú precarga tras unos 100 ms de intención; QA mide en `next start` seis pantallas. *Por qué:* con `loading.js`, Next precarga toda ruta dinámica cuyo enlace entra en la vista, y cada precarga pasa por el proxy y por `perfilActual()`. *Descartado:* apagar toda precarga y dejarla automática en todo.
- **454 · `perfilActual()` con `cache()` de React, que lanza si no puede leer `perfiles`; ninguna caché de datos compartida en el servidor.** *Por qué:* deduplica la lectura entre layout y página sin cruzar usuarios; un corte de Supabase no debe verse como «usuario no dado de alta»; las respuestas de catálogos cambian con el rol y Cache Components no está activado. *Descartado:* `unstable_cache` o `"use cache"` por catálogo y envolver los guards de la API.
- **455 · Caché de los catálogos de maestros en la memoria del navegador** *(rev.: cinco, sin proveedores ni viajes)*, con clave por perfil y rol, borrado al cambiar de dueño **en el propio `obtener`** (sin `fijarDueno`, que descartaba la primera respuesta), vaciado al salir y con `onAuthStateChange`, generación contra respuestas tardías, instantánea sin reloj y nunca en el servidor. *Por qué:* M10; dos de esas rutas recortan campos según el rol; sigue el patrón de la 409, incluido su efecto `falta`. *Descartado:* `localStorage` o la Cache API y una clave solo por URL.
- **456 · Política de la caché:** frescura de 2 min, edad máxima de 30 min juzgada por el gancho al montar, versión por clave que sube con cada escritura y cada `forzar` (una lectura vieja se guarda vencida y no se reutiliza), invalidación de la misma pestaña por una tabla de prefijos con lista exhaustiva de rutas que no tocan catálogos, aviso de escrituras desde `api-client.ts` y los dos clientes con `fetch` propio sin importación circular, `recargar()` siempre a la red, 401 y 403 borran la entrada, congelado en desarrollo. Los ganchos públicos conservan su forma; `useArbol().cargando` = sin datos o `recargar()` en curso; las normalizaciones que quitan parámetros esperan a un árbol al día. *Por qué:* lo que se gana es no esperar; lo que no se puede perder es ver lo recién escrito. *Descartado:* invalidar a mano en cada pantalla.
- **457 · Lista del Flujo en tarjetas en el celular, y el selector de orden de las tarjetas pasa al kit (`OrdenTarjetas`, con sus puros en `orden-tarjetas-vista.ts`).** *Por qué:* cambio de fondo 10. *Descartado:* tarjetas para Totales por grupo (pregunta 3).
- **458 · Detalle de compra en el celular: entregas e ingresos en tarjetas armadas desde las mismas columnas, con la acción a todo el ancho y 44 px, y sin pie si la fila no tiene acción.** *Por qué:* hoy la acción queda fuera de la pantalla. *Descartado:* una tarjeta escrita aparte.
- **459 · Pestañas y focos en la URL con un gancho común sobre la History API**, parámetro `pestana`, la por defecto sin escribir, `push` al cambiar de pestaña o abrir un proveedor y `replace` en filtros y focos (decidido por la función pura `planCambioPestana`), normalización por rol sin reescribir, y la lista de diez pantallas de §3.5.2. *(rev.)* En Marcas el foco va a la URL solo al llegar por enlace o por los atajos; en Responsables cada chip se escribe, también «Todas», y `responsable` manda sobre `filtro`. *Por qué:* B5; `router.push` haría un viaje al servidor por pestaña. *Descartado:* `router.push` y llevar textos libres e interruptores a la URL.
- **460 · La tanda se publica como `0.32.2 · UX 6`, parche, con hito AN; si la revisión de seguridad de E2 se alarga, E1, E3 y E4 salen antes y E2 toma el parche siguiente con la misma etiqueta.**

## 11. Preguntas abiertas para Javier (con el valor por defecto que se usa mientras tanto)

*(rev.)* Las preguntas 2, 12, 13 y 14 recogen los valores que tomó el coordinador para las preguntas del `arquitecto-revisor`, con Javier de feriado.

| # | Pregunta | Por defecto tomado | Dónde se nota |
|---|---|---|---|
| 1 | ¿Cuánto puede tardar en verse, en otra sesión, una línea, marca, agrupación o tienda nueva de Maestros? | **Hasta 2 minutos** (en la misma pestaña, al instante: lo escrito invalida) | §3.3.1, 456 |
| 2 | ¿Qué catálogos entran en la caché? | *(rev.)* **Solo los de maestros**: árbol (con y sin inactivos), marcas, agrupaciones de marca y tiendas. Proveedores, viajes y opciones de embarques **no**: cambian en el día y se siguen pidiendo al entrar | §3.3.1, §7, 455 |
| 3 | En el celular, ¿«Totales por género, mundo y línea» y la matriz de totales del Flujo también en tarjetas? | **No** | §3.4.1, §7 |
| 4 | ¿Qué cifras lleva la tarjeta de una fila del Flujo? | Estado, IMI, saldo por comprar, en camino y stock (con CD); **posibles y por confirmar solo si no son cero** | §3.4.1 |
| 5 | En el celular, ¿también «Nueva compra» y la edición de líneas? | **No en esta tanda** | §3.4.2, §7 |
| 6 | Al cambiar de pestaña, ¿Atrás vuelve a la pestaña anterior? | **Sí** | §3.5.1 |
| 7 | ¿Qué más va a la URL además de la pestaña? | Solo lo de la tabla de §3.5.2 | §3.5.2 |
| 8 | ¿La pantalla de error muestra un código para soporte? | **Sí**, el `digest` de Next | §3.2.2 |
| 9 | ¿Una sola publicación o por partes? | **Una**, `0.32.2 · UX 6`; si la revisión de seguridad de la caché se demora, primero E1, E3 y E4 | §9, 460 |
| 10 | ¿Una pantalla de carga genérica o una por pantalla? | **Genérica**, repetida por sección; las pantallas con tarjetas usan su esqueleto de tarjetas al montar | §3.2.2 |
| 11 | ¿Venta y stock, Motor de IA y Proveedores entran en «pestañas en la URL»? | **Sí** | §3.5.2 |
| 12 | *(rev.)* ¿Un `loading` por sección para que la señal salga también al cambiar de pantalla dentro de Compras, Planificación o Maestros? | **Sí** | §3.2.2, 452 |
| 13 | *(rev.)* En Responsables, ¿«Todas» se conserva al recargar aunque el rol abra por defecto en «Mis»? | **Sí** | §3.5.2 |
| 14 | *(rev.)* ¿A quién manda avisar la pantalla de error? | **«al administrador»** | §3.2.2 |

Ninguna bloquea la construcción.

## Cambios respecto a la especificación

Todo lo de §1.1 se construyó. Estas son las diferencias con lo escrito arriba, cada una con su motivo; las que un lector futuro podría cuestionar están también en la entrada de UX 6 de `docs/DECISIONES.md`.

**E1 · Carga y errores.**
- **Aviso de ruta no permitida dentro del shell.** §3.2.2 pedía sustituir el `return null` de `AppShell`. El aviso (`AvisoRutaNoPermitida`) se pinta en la columna de contenido, con el menú y la cabecera a la vista, en lugar de la página; el efecto que lleva a Inicio no cambia. Así el usuario no ve desaparecer todo mientras se redirige.
- **La lista de módulos de Inicio también usa `EnlaceFila`.** No estaba en la tabla de §3.2.4, pero la medición en `next start` mostró siete rutas precargadas al abrir Inicio, y §3.2.4 manda pasar a `EnlaceFila` lo que la medición señale. Resultado: 0 precargas al abrir el Registro, Viajes y embarques o Inicio, y 2 rutas en Huecos y Flujo. **M16 rehace el Inicio y tiene que conservarlo.**
- **Pantalla de error sin código (QA H4).** Sin `digest`, la línea es «Puedes reintentar. Si vuelve a pasar, avisa al administrador.», sin mencionar un código que no se muestra; con `digest`, la de §3.2.2 y «Código: …». El `console.error(error)` solo corre fuera de producción (seguridad M4). La pantalla es un componente común, `PantallaError`, que usan los tres archivos.

**E2 · Caché de catálogos.**
- **`forzar` reutiliza la lectura vigente (QA H2).** §3.3.1 decía que un `forzar` nunca reutiliza una lectura en vuelo. Construido: reutiliza la que empezó después de la última invalidación y del último `forzar` (su versión es la vigente); una empezada antes de una invalidación, nunca. Así la relectura de fondo y el `recargar()` que sigue a una escritura comparten una sola petición, en cualquier orden, sin perder la garantía de la regla 4.
- **Salir cierra la caché (seguridad M1).** Además de vaciar, `cerrarCatalogos()` (que llama `BotonSalir` antes de `signOut()`) deja la caché cerrada: mientras tanto se lee sin guardar, y la reabre un dueño distinto o el siguiente `SIGNED_IN`. Con `SIGNED_OUT` la vigilancia también cierra.
- **La vigilancia de la sesión la engancha la instancia, no el proveedor.** §3.3.2 ponía la suscripción a `onAuthStateChange` en `ProveedorCatalogos`. Vive en `src/lib/catalogos/sesion.ts` y la engancha `instancia.ts` con la primera lectura en el navegador, para no tener una suscripción por cada montaje del proveedor.
- **Un 401 o 403 de cualquier ruta vacía la caché entera (seguridad M2).** §3.3.2 solo borraba la entrada del catálogo que recibía el rechazo. `api-client.ts` suma `suscribirRechazos`, que avisa de cada 401 o 403 de cualquier ruta y método, y la instancia vacía todo: un rechazo indica que la sesión o el rol cambiaron. Y el efecto «falta» no relee una llave cuya última lectura terminó en 401 o 403 (QA H3), para no entrar en un bucle de peticiones rechazadas.
- **`useArbol` conserva el último árbol al cambiar de clave (QA H1).** Al pasar de «sin inactivos» a «con inactivos» (o al revés), mientras la clave nueva no tiene datos, devuelve el último árbol recibido del mismo dueño con `cargando: true`: el Árbol pinta «Actualizando…» sin perder el desplazamiento. Nunca el de otro dueño ni tras un error.
- **`useArbol().setError` cambia de tipo.** Antes era el `setState` de React (aceptaba una función); ahora es `(m: string | null) => void`, el de `useCatalogo`. Ninguna pantalla le pasaba una función. La prueba de tipos de R-10 lo fija.
- **La Proyección queda fuera de la caché.** Lee `/api/agrupaciones-marca` por su cuenta; figura con motivo en la lista de excepciones de la prueba de adopción (R-10), junto a Intercompany. Candidata a adoptar en otra tanda.

**E3 · Compras en el celular.** La tarjeta del detalle de compra es un componente del kit, `TarjetasDeColumnas` en `src/components/ui/tarjetas-columnas.tsx`, con `camposTarjeta` y `ordenarCampos`. `vista-flujo.ts` exporta `CLAVES_ORDEN` para que la tabla y las tarjetas ordenen por las mismas columnas. Sin desvíos de comportamiento.

**E4 · Pestañas en la URL.** `usePestanaUrl` y `useParametrosUrl` devuelven funciones estables (el Reporte GMLE pasa `verEnDetalle` a un componente con `memo`) y toleran la falta de contexto del router. Funciones puras nuevas fuera de `src/lib/url/`: `filtroDesdeUrl` y `cambiosUrlFiltro` (Responsables), `filtrosGmleDeUrl` y `cambiosUrlGmle` (`src/lib/reportes/filtros-url.ts`) y `proveedorDeUrl`. Venta y stock relee los mapeos al entrar en esa pestaña por cualquier camino, también con Atrás y Adelante (QA H5), con el patrón `pestanaAnterior` de Tiendas.

**Versión y entrega (decisión 460).** Se publica entera como `0.32.2 · UX 6`: la revisión de seguridad de E2 no se alargó, así que no hizo falta partirla. Los commits llevan el prefijo `UX 6:` en vez de `UX:`.
