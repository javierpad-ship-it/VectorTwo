# 08d · Paridad con COTBV: lo que la app de compras de viaje hace y Vector2 todavía no (matriz, entregas y preguntas)

> **Estado (2026-12-02): análisis y propuesta del `arquitecto` (opus), sin revisión independiente todavía y sin respuestas de Javier.** Nace del pedido de Javier: «en COTBV tienes toda la especificación del módulo de compras y proveedores», avanzar con el diseño y el despliegue. Esta ficha **no reemplaza** a [08 · Flujo y compras](08-flujo-y-compras.md), [08b](08b-agrupadores-de-compras.md), [08b-1b](08b-fechas-logisticas.md) ni [08c](08c-proveedores-y-fotos-de-compras.md): las cita y solo especifica **lo que les falta**. La primera entrega (P1, §4) va con detalle para construir; las otras tres (§5), en resumen, y P3 necesita su propia ficha antes de construirse.
>
> **Fuentes leídas.** COTBV (`/home/user/cotbv2`, solo lectura): `docs/functional-spec.md`, `README.md`, `git log` hasta `540de75` (2026-11-25) y todo `app/`, `components/`, `lib/` y `supabase/schema.sql`. Vector2: `docs/PLAN.md` (estado al 2026-12-02, versión `0.20.0 · M7 i`), las fichas 08, 08-09, 08b, 08b-1b, 08c y 13, `docs/DECISIONES.md`, y el código real de `src/app/(app)/compras/**`, `src/app/api/compras/**`, `src/lib/{compras,flujo,fotos,proveedores}/**`, `src/components/{compras,fotos,proveedores}/**`, `src/lib/nav.ts` y `supabase/migrations/` (hasta `0043`). No se miraron datos de ninguna base.
>
> **Lo nuevo respecto de 08c §0.1** (que analizó COTBV el 2026-11-02/04): tres cambios de COTBV posteriores: **«Proforma interna: columna Proveedor»** (`ff16888`, 2026-11-13), **«Compras por viaje»**, un consolidado de todos los viajes, y **«Agrupaciones por viaje»** (los dos en `540de75`, 2026-11-25). Y una diferencia que 08c no vio: en el **Reporte Directorio** de COTBV el primer nivel es **quién registró la compra** (`purchases.buyer_id`, `lib/dir-report.ts`), no un responsable asignado (§5.1, pregunta 6).
>
> **Sin datos reales.** Proveedores «Proveedor Norte», «Textiles Delta Ltd.» y «Hilados Andinos SAC»; marcas ALFA y BETA; viajes sintéticos `269901` y `269902`; cifras inventadas. Los viajes reales se citan por código (`260801`, `261001`, ya en PLAN §7) o por mes.
>
> **Numeración.** Ninguna fija número. Migración con marcador `00E2_parametros_precio` (el mismo de 08c); `datos` le pone la **siguiente libre** al construir, por orden de cierre (decisión 48, PLAN §5). Versiones: la siguiente libre al cerrar cada entrega, con sufijo `· M8 d`, `· M8 e`… Commits con prefijo `M8:`.

## 1. Objetivo

COTBV es hoy la herramienta con la que los compradores registran en la feria lo que compran, con foto, y con la que Javier saca la proforma, el consolidado por viaje y el reporte para el Directorio. Vector2 ya hace mejor la parte de fondo: flujo, necesidad calculada, viajes, embarques, OC, proveedores y fotos. Pero le faltan las **salidas** que Javier usa cada semana: proforma, Compras por viaje, galería y Directorio. Y le falta la **captura desde el celular**, sin la cual COTBV no se puede apagar.

Esta ficha mide la distancia función por función (§2). La parte en piezas del tamaño de una versión menor, ordenadas por valor (§3). Y especifica la primera (§4).

## 2. Matriz de paridad COTBV → Vector2

Estados: **ya está** (con dónde); **parcial** (qué falta y en qué entrega); **falta** (en qué entrega); **no se trae** (por qué y qué decisión lo respalda). «P1» a «P4» son las entregas de §3.

### 2.1 Roles y acceso

| # | COTBV (archivo) | Estado | En Vector2 |
|---|---|---|---|
| 1 | Admin: campañas, usuarios, exportaciones (`docs/functional-spec.md`, roles) | **ya está** | Roles `admin` / `planner` / `comprador` con guards (`src/lib/auth/guard.ts`), usuarios en `/usuarios` (M0), PLAN §3 |
| 2 | Comprador registra compras desde el celular | **parcial** | Hoy el comprador ve todo Compras, sube fotos, edita descripción y modelo, crea proveedores, escribe viajes y embarques e importa compras **en borrador** (decisiones 92, 108; 08c E1). **No puede registrar una compra a mano ni confirmarla** → P3 |
| 3 | Viewer / Gerencia (`supabase/schema.sql`: `role in ('admin','buyer','viewer')`; en el código no se usa) | **no se trae** | Ficha 08 §4.0 («No se adopta: … rol viewer») y decisión 139 (sin rol nuevo; dirección usa admin) |
| 4 | Login con usuario corto y pestaña «Compradores» solo para un correo fijo (`app/actions.ts` `USER_EMAILS`, `lib/buyers.ts` `MAINTAINER_EMAIL`) | **no se trae** | Login por correo y permisos por rol (M0). Nada se decide por un correo escrito en el código |

### 2.2 Flujo del admin (functional-spec «Flujo admin»)

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 5 | Crear campaña (`campaigns`) | **ya está** | Viajes de 08b-1: `src/app/(app)/compras/agrupadores/`, `src/app/api/compras/viajes/**` |
| 6 | Importar el Excel OTB (`scripts/parse-otb-xlsx.mjs`, `otb_needs`, `otb_need_months`) | **no se trae** | La necesidad se calcula (M7 → M8); no hay OTB por viaje (decisiones 2 y 81; ficha 08 §4.0; 08c §7) |
| 7 | Validar totales por género | **no se trae** | No hay OTB que validar. Lo equivalente es el Flujo mensual por género (ficha 08 §4.3) |
| 8 | Asignar compradores por viaje × género × mundo (`app/compradores`, `gender_mundo_assignments`) | **ya está** (adaptado) | Responsable por género × mundo global (M1b, `/maestros/responsables`) más el responsable de cada viaje (08b §2.8, `src/lib/compras/agrupadores/responsable.ts`) |
| 9 | Revisar el dashboard y exportar | **parcial** | Ver filas 41 a 45 |

### 2.3 Flujo del comprador (functional-spec «Flujo comprador»)

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 10 | Seleccionar campaña (`CampaignSwitcher`, cookie `cotbv_campaign`) | **ya está** | `BarraViajeActiva` y `useViajeActivo` (`src/components/compras/agrupadores/barra-viaje-activo.tsx`, `use-viaje-activo.ts`; decisiones 81 y 130) |
| 11 | Filtrar por género, mundo, línea o agrupación (`NeedsBoard`) | **ya está** | Huecos (`src/app/(app)/compras/huecos-panel.tsx`): «Mis líneas / Todas», estado y selectores del árbol |
| 12 | «Solo con OTB», «Solo sobre OTB», «Solo con compras», filtro por proveedor (`NeedsBoard`) | **parcial** | «Falta», «Exceso» y «Quiebre» sí (chips de Huecos). **No se trae** el filtro por proveedor dentro de Huecos: Huecos mira la necesidad; las compras de un proveedor se filtran en Compras (`?proveedor=`) |
| 13 | Ver OTB, saldo, FOB objetivo y FOB comprado (`NeedCard`) | **parcial** | Saldo, IMI, stock y en camino sí (tarjeta de hueco). El OTB por viaje y el FOB objetivo no se adoptan (ficha 08 §4.0). **Falta el costo promedio comprado** → P2 (Directorio) |
| 14 | Registrar compra: proveedor, producto, marca, marca agrupadora, modelo, unidades, FOB (`PurchaseForm`, `savePurchase`) | **falta** | Captura manual de `0.13.1` (ficha 08 §4.4) más la escritura del comprador de M9a. Hoy solo el importador normal deja borradores (decisión 108) → **P3** |
| 15 | Fotos al registrar la compra (`PhotoPicker` dentro del formulario) | **falta** | Decisión 100 (las dos vías); hoy solo después, en Compras → Fotos → **P3** |
| 16 | Proveedor al vuelo, ordenado por la compra más reciente (`SupplierField`, `resolveSupplierId`, `7f9bb29`) | **parcial** | `src/components/proveedores/selector-proveedor.tsx` está construido y probado, pero **sin montar** (08c §13, punto 5). Falta ordenar por recencia → P3 |
| 17 | Ver el avance actualizado al instante | **parcial** | Huecos y Flujo se recalculan con cada compra **confirmada** (huella y caché, ficha 08 §0.6). Un borrador no cuenta y **no existe «Confirmar compra»** → P3 |
| 18 | Editar una compra (`PurchaseHistoryItem`, `updatePurchase`) | **parcial** | Descripción, modelo y fotos sí (08c E1: `src/app/api/compras/[id]/lineas/[lineaId]/ficha/route.ts`, `…/fotos/**`). El resto es la edición completa de `0.13.1` (ficha 08 §0.4); hoy se corrige cancelando y reimportando (decisión 57) |
| 19 | Eliminar una compra (`deletePurchase`, borra la fila) | **ya está** (adaptado) | «Cancelar» con motivo (`src/app/api/compras/[id]/cancelar/route.ts`). Nunca se borra: auditoría inmutable (decisión 60) |
| 20 | «Marca agrupadora» libre por compra (`brand_group`) | **no se trae** | La agrupación es de la marca (M2, `marcas.agrupacion_marca_id` obligatoria) y la compra la lee de allí |
| 21 | Agrupaciones por viaje: cuatro antiguas hasta el viaje de octubre y cinco nuevas desde el de noviembre (`lib/agrupaciones.ts`, `540de75`) | **no se trae** | Vector2 tiene **un solo** catálogo de cinco (`agrupaciones_marca`: PREMIUM, RECONOCIDO, MID VALUE, VALOR, ULTRA LOW), que es el nuevo de COTBV. Las compras de los viajes anteriores se leen con la agrupación vigente de su marca (decisión 128). Consecuencia: un reporte de Vector2 por agrupación no cuadra con uno de COTBV de los viajes antiguos (§4.8, riesgo 4) |

### 2.4 Lo comprado y exportaciones

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 22 | «Lo comprado»: tabla con orden de tres niveles, fotos y «precio estimado» = FOB × 13,4 (`app/compras`, `ComprasTable`) | **parcial** | La lista de Compras (`src/app/(app)/compras/registro/registro-panel.tsx`, `src/components/compras/lista-compras.tsx`) tiene filtros y el detalle muestra las fotos. **Falta el precio sugerido** → P1 (PVP redondeado a X9,90 con parámetros versionados, no × 13,4 sin redondear). El orden de tres niveles no se trae: el kit ordena por columna (`DataTable`, `ordenable`) |
| 23 | Exportar «Lo comprado» a HTML (`exportHtml`) | **ya está** (adaptado) | Excel de la lista: `src/components/compras/descarga.ts` → `hojasCompras` (`src/lib/flujo/excel.ts`) |
| 24 | XLS «Compras por proveedor» | **ya está** | Hoja `POR_PROVEEDOR` (`hojaPorProveedor`, `src/lib/flujo/excel.ts`) |
| 25 | XLS «Detalle de compras» | **parcial** | Hojas `COMPRAS`, `ENTREGAS`, `COSTO` y `LINEA_DE_TIEMPO`. Faltan la columna `VIAJE` en `COMPRAS` y `DESCRIPCION`, `MODELO` y `FOTOS` en `COSTO` → P2 |
| 26 | XLS «Resumen OTB vs comprado» | **no se trae** | OTB por viaje descartado (decisión 81). Lo equivalente es la hoja `SALDO` del Flujo |
| 27 | XLS «Avance por género / mundo / línea / agrupación» | **parcial** | Las hojas `FLUJO` y `SALDO` dan el saldo por GML × agrupación. Falta lo **comprado en dinero** por árbol → P2 (Excel del Directorio) |
| 28 | XLS «FOB objetivo vs FOB promedio comprado» | **parcial** | El FOB objetivo no existe en Vector2 (ficha 08 §4.0). El costo promedio comprado por nodo → P2 |
| 29 | Botón «Exportar XLS» del Dashboard (`app/page.tsx`) | **no se trae** | En COTBV el botón no tiene acción: no exporta nada |

### 2.5 Proformas y Compras por viaje

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 30 | Proforma interna: PVP sugerido = FOB × markup redondeado a X9,90 y CV % esperado (`ProformaTable`, `lib/pricing.ts`) | **falta** | Especificada en 08c E2 (§2.6, §3.4, §4.5, R18–R23) → **P1** |
| 31 | Parámetros editables guardados en `localStorage` | **no se trae** | Parámetros versionados en base (08c §2.6; decisión reservada 89) → P1 |
| 32 | Proforma externa: oculta PVP y CV | **falta** | 08c E2: de un solo proveedor y sin PVP, CV ni parámetros en la respuesta (decisión reservada 90) → **P1** |
| 33 | PDF con fotos, para descargar o compartir (`lib/proforma-pdf.ts`, jsPDF) | **falta** | 08c §4.5 → **P1** |
| 34 | Excel de la proforma | **falta** | 08c §4.5 → **P1** |
| 35 | Columna **Proveedor** en la interna: pantalla, PDF y Excel (`ff16888`) | **falta** (no estaba en 08c) | `FilaProformaInternaApi` de 08c no trae proveedor → **P1**, §4.3 |
| 36 | **Compras por viaje**: la interna de todos los viajes a la vez, con columnas Viaje y Proveedor, filtros y Excel (`app/compras-por-viaje`, `ComprasPorViajeTable`, `getAllTripPurchases`) | **falta** (no estaba en 08c) | → **P1**: la interna con «Todos los viajes», columna Viaje y subtotales por viaje (§4.1) |

### 2.6 Fotos, galería y proveedores

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 37 | Fotos por ítem (hasta 3, cámara o galería), filtro por proveedor, «Solo sin foto», contador (`FotosModule`) | **ya está** | Compras → Fotos: `src/app/(app)/compras/fotos/fotos-panel.tsx`, `src/components/fotos/**`, `src/lib/fotos/**`, `src/app/api/compras/[id]/lineas/[lineaId]/fotos/**`, `src/app/api/compras/fotos/**` (08c E1, migración `0039`) |
| 38 | Reducción a 1 000 px en el navegador (`lib/image.ts`) | **ya está** (adaptado) | 800 px y miniatura de 320 px (`src/components/fotos/comprimir.ts`; decisión 88) |
| 39 | Bucket con políticas abiertas a `authenticated` y subida directa desde el navegador | **no se trae** | Subida por route handler con `service_role` a un bucket sin políticas (decisión 88) |
| 40 | Galería: matriz de miniaturas del viaje, filtro por proveedor, vista ampliada (`GaleriaGrid`, `e2c2ff9`) | **falta** | Especificada en 08c E2 (§3.4, §4.4) → **P2** |
| 41 | Directorio de proveedores: nombre único, país en lista, estado si es EE. UU., dirección, RUC, varios contactos (`SuppliersList`, `SupplierForm`, `CountryStateFields`, `SupplierContactsFields`) | **ya está** | `src/app/(app)/compras/proveedores/proveedores-panel.tsx`, `src/components/proveedores/**`, `src/lib/proveedores/**`, `src/app/api/compras/proveedores/**` (08c E1), con historial, puerto, incoterm, plazos y aviso de parecidos |
| 42 | Banco y cuenta del proveedor | **no se trae** | 08c §9 A3 y R17 (la API los rechaza con `400`) |

### 2.7 Dashboards, pendientes y reportes

| # | COTBV | Estado | En Vector2 |
|---|---|---|---|
| 43 | Dashboard del viaje: OTB, comprado, avance, FOB promedio y una tarjeta por comprador (`app/page.tsx`) | **parcial** | El detalle del viaje ya trae compras, unidades y costo por moneda (`ViajeApi.totales`, `src/components/compras/agrupadores/detalle-viaje.tsx`). OTB y avance no se adoptan (decisión 81). **Faltan el FOB promedio y el desglose por comprador** → P2 («Resumen del viaje») |
| 44 | Pendientes: comprador, género, línea, unidades pendientes y barra de cobertura (`PendientesList`) | **falta** | Pendientes de `0.13.1` (ficha 08 §4.5) más la columna de cobertura (08c §9 D4) → **P4** |
| 45 | Dashboard comprador: OTB contra comprado por comprador, por género × mundo o por agrupación (`CompradorDashboard`) | **no se trae** | Es OTB por viaje (decisión 81; ficha 08 §4.0). Lo comprado por comprador sale en el primer nivel del Directorio (P2) y lo pendiente, en Huecos con «Mis líneas» |
| 46 | Reporte Directorio: árbol comprador › género › agrupación › marca › mundo › línea con unidades, FOB y «PVP aprox.» (`lib/dir-report.ts`, `ReporteDirectorioTree`) | **falta** | Especificado en 08c E3 (§3.5, §4.6, R24, R28) → **P2**, con un ajuste del primer nivel (§5.1, pregunta 6) |
| 47 | Intercompany: espacio fuera del OTB contra el que se compra (`app/intercompany`, `lib/campaigns.ts`) | **no se trae** | M13, origen `intercompany_cd`, proveedor `es_intercompany` y el filtro «Origen» (08c §0.1; decisión reservada 91) |
| 48 | «Nueva línea»: necesidad escrita a mano, con compra opcional, y borrado múltiple (`NewLineForm`, `ManageNeedsList`, `createNeed`, `deleteNeeds`) | **no se trae** | La necesidad se calcula (ficha 08 §4.0; 08c §0.1). La compra fuera de un hueco se registra igual con la captura de P3, sobre cualquier GML |
| 49 | Uso desde el celular (todo COTBV es web móvil) | **parcial** | Todas las pantallas de Compras se usan a 390 px. La PWA está especificada y sin construir (`10-pwa.md`) |

### 2.8 Conteo

| Estado | Filas | Cuáles |
|---|---|---|
| **ya está** | 11 | 1, 5, 8, 10, 11, 19, 23, 24, 37, 38, 41 |
| **parcial** | 13 | 2, 9, 12, 13, 16, 17, 18, 22, 25, 27, 28, 43, 49 |
| **falta** | 11 | 14, 15, 30, 32, 33, 34, 35, 36, 40, 44, 46 |
| **no se trae** | 14 | 3, 4, 6, 7, 20, 21, 26, 29, 31, 39, 42, 45, 47, 48 |
| **Total** | 49 | |

De las 11 que faltan, **8 ya están especificadas** y solo hay que construirlas: seis en 08c (30, 32, 33, 34, 40 y 46) y dos en la ficha 08 (14 y 44). **Dos son nuevas** y esta ficha las especifica: 35 y 36. La 15 se decidió con la decisión 100 y solo falta construirla. Las parciales se cierran con P1 (22), P2 (13, 25, 27, 28, 43), P3 (2, 16, 17) o quedan como están por decisión (12, 18 y 49 dependen de `0.13.1` y de la PWA).

## 3. Entregas propuestas, en orden de valor

| Orden | Entrega | Qué cierra de la matriz | Migración | Por qué en este lugar |
|---|---|---|---|---|
| 1 | **P1 · Proformas y Compras por viaje** (§4; ficha vigente: [08q](08q-proformas-y-compras-por-viaje.md)) | 22, 30–36 | `00E2_parametros_precio` (la de 08c) | Es lo que Javier usa cada semana en COTBV y lo que más se modificó allí después de 08c. Solo lee lo ya cargado (las compras de «Por recibir 261201»): **no toca el flujo** ni la escritura de compras |
| 2 | **P2 · Galería, Reporte Directorio y Resumen del viaje** (§5.1) | 13, 25, 27, 28, 40, 43, 46 | ninguna | Completa las salidas de COTBV: galería, árbol para el Directorio y totales del viaje. Usa los precios de P1 |
| 3 | **P3 · Registrar compras desde el celular** (§5.2) | 2, 14, 15, 16, 17 | sí (funciones de captura, de la reserva de `0.13.1`) | Es lo que permite **apagar COTBV** antes del próximo viaje. Es la más grande, cambia el flujo y necesita respuestas de Javier (preguntas 3 a 5) y su propia ficha |
| 4 | **P4 · Pendientes con cobertura y «Comprar»** (§5.3) | 44 | ninguna | Cierra la última pantalla de COTBV. Solo tiene sentido con P3 («Comprar» abre la captura) |

**Relación con el camino de compras de PLAN §5** (08b-2 → E2 → E3 → `0.13.1` → M9a):

- P1 más P2 son E2 y E3 de 08c, con los ajustes de esta ficha.
- P3 y P4 son una parte de `0.13.1` (captura y Pendientes) que se adelanta, con la escritura del comprador que la ficha 08 dejaba para M9a.
- Se propone **adelantar P1 y P2 a 08b-2** («Recibir embarque»): 08b-2 no es una función de COTBV, y lo que resuelve (confirmar la llegada de un embarque entero) ya se puede hacer hoy compra por compra con «Confirmar ingreso» (M8). Pregunta 1.
- **Nunca dos en paralelo**: P1, P2, 08b-2 y P3 tocan `nav.ts`, `src/lib/compras/consultas.ts` y `src/lib/compras/tipos-api.ts` (08c §0.3).

## 4. Entrega P1 · Proformas y Compras por viaje (detalle para construir)

> **Reemplazada el 2026-12-23 por la ficha [08q · Proformas y Compras por viaje](08q-proformas-y-compras-por-viaje.md)**, que es la vigente. Lo de abajo queda como historial (versión `0.20.0`). **Estado:** la E1 de 08q está construida como `0.41.0 · Proformas`, sin publicar hasta que Javier la vea. De la matriz de §2 cubre la fila 36 y, sin PVP ni CV, las filas 30, 34 y 35; siguen faltando la 22, la 32 y la 33 (E2 y E3 de 08q), y la 31 ya no aplica. Cambios principales: sin migración ni tabla `parametros_precio` (M15 ya guarda factor, TC e IGV), dos rutas en lugar de una, y PVP, CV y margen en espera de saber qué incluye el costo en soles. De las preguntas de §8, la 2 se resolvió con su defecto (decisión 591, vetable), la 7 sigue en 08q §15 (pregunta 5) y la 8 ya no se hace: no hay parámetros de precio propios (decisión 592), y de dónde sale el PVP es la pregunta 6 de 08q.

### 4.1 Alcance

**Entra** todo lo de **08c E2** que no es la Galería, tal como está especificado:

- `parametros_precio` versionada (§2.6) con `guardar_parametros_precio` (§2.7);
- rutas `GET /api/compras/proformas` y `GET|POST /api/compras/parametros-precio` (§3.4);
- pantalla Proformas interna y externa con simulación, PDF con fotos, Excel y Compartir (§4.5);
- reglas R18–R23, R25 y R26 (§5).

A eso se le suman **cinco ajustes** (D1 a D5), por lo que COTBV cambió después de 08c y por lo que ya existe en Vector2:

- **D1 · Proveedor en la interna** (COTBV `ff16888`): cada fila interna trae `proveedor { id, nombre }`, que se muestra en pantalla, en el PDF y en el Excel. La externa no lo necesita: es de un solo proveedor y lo lleva en el encabezado.
- **D2 · Viaje en la interna y «Compras por viaje»** (COTBV `540de75`): cada fila interna trae `viaje { id, codigo, nombre } | null`. Con la barra del viaje activo en **«Todos»**, la interna es el consolidado de COTBV: columna **Viaje** primero, orden viaje → proveedor y **subtotales por viaje**. No hay pantalla ni entrada de menú aparte: el enlace «Compras de todos los viajes» abre `/compras/proformas?viaje=todos`, que ignora la preferencia del navegador solo en esa URL, igual que `?viaje=todos` en Compras (`vista-compras.ts`, `todosLosViajes`). Pregunta 2.
- **D3 · Número de OC** (08b-1b, decisión 121): `compra.numero_oc` en las filas de las dos proformas y en sus exportes. Es el número que el proveedor reconoce.
- **D4 · Subtotales por viaje y por proveedor** en la interna, calculados con la misma función pura que los totales, en el servidor (cifras vigentes) y en el navegador (simulación).
- **D5 · Las columnas `DESCRIPCION` y `MODELO` del importador salen de esta entrega** y pasan a P3. 08c E2 las traía «si `0.13.1` aún no rehízo `importar_compra`». Como P3 reescribe las funciones de compras, sumarlas aquí obligaría a reemplazar `importar_compra` dos veces (ya lo reemplazaron `0034` y `0038`). Mientras tanto, la descripción y el modelo se escriben en Compras → Fotos.

**No entra**:

- la Galería (P2);
- el Directorio (P2);
- la columna de agrupación «por viaje» de COTBV (fila 21);
- proformas numeradas y guardadas, enviarlas por correo, PVP decidido por línea y tipo de cambio automático (08c §7).

### 4.2 Modelo de datos

> **Nota de M15 (2026-12-07, decisión 267).** Esta tabla queda superada en parte por `parametros_teoricos` de M15 (migración `0052`, `0.25.0 · M15`), que es la única fuente del factor de importación (uno por origen: Perú 1, Panamá 1,25, USA 1,35, Europa 1,30, Asia 1,30), del tipo de cambio (USD 3,5 para USA, Panamá y Asia; EUR 4,1 solo para Europa) y del IGV en Vector2. Al construir P1, `parametros_precio` lleva **solo el markup** (`markup`, `markup_local`); las filas `factor_importacion`, `tipo_cambio`, `igv_pct` y `factor_local` de la tabla de abajo no se crean, y el CV de la Proforma usa el factor y el TC del **origen del proveedor** (país del proveedor, Europa y Asia como bloques; sin origen, sin CV). P1 va después de la E2 de M15, que trae el mapa país → origen. Ver 08c §2.6 y R19 y la ficha `15-precios-objetivo.md` §2.6.

**Una tabla nueva, exactamente la de 08c §2.6**: `parametros_precio`, versionada y de solo inserción (sin `activo` ni `updated_at`, como `compra_eventos`; trigger que la hace inmutable también para `service_role` y contra `TRUNCATE`, salvo poner `perfil_id` en nulo al borrar un usuario, decisión 60).

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid pk default gen_random_uuid()` | |
| `version` | `integer not null`, **único** | La asigna `guardar_parametros_precio` bajo `pg_advisory_xact_lock` |
| `markup` | `numeric(6,3) not null check (> 0)` | Por defecto (sin filas) 13,4 |
| `factor_importacion` | `numeric(6,3) not null check (> 0)` | 1,3 |
| `tipo_cambio` | `numeric(8,4) not null check (> 0)` | 3,4 |
| `igv_pct` | `numeric(5,2) not null check (between 0 and 100)` | 18 (porcentaje, no fracción) |
| `markup_local` | `numeric(6,3) null check (> 0)` | Compras en soles; por defecto 3,94 (08c §9 C3) |
| `factor_local` | `numeric(6,3) not null default 1 check (> 0)` | |
| `nota` | `text null` (≤ 200) | |
| `perfil_id` → `perfiles` `on delete set null`, `usuario_nombre` | | Quién guardó |
| `created_at` | `timestamptz not null default now()` | |

- Vigente = la de `version` máxima. Sin seed: sin filas, la API responde los valores por defecto con `origen: "por_defecto"`.
- RLS activo sin políticas. `revoke all` a `public`, `anon` y `authenticated`; a `service_role`, solo `select` e `insert` (el mismo patrón que la `0035` aplicó a las tablas de solo inserción).
- Humo `scripts/humo-00E2.sql`: aplicar dos veces; `UPDATE` y `DELETE` rechazados también con `service_role`; dos `guardar_parametros_precio` con la misma base dan una sola versión nueva y el segundo `parametros_cambiaron`.

**D1 a D4 no cambian el modelo**: proveedor, viaje y `numero_oc` ya están en `compras` (`0025`, `0032`, `0038`). Se leen con las consultas que ya existen en `src/lib/compras/consultas.ts`, ampliadas solo con lo que falte, y la primera foto activa de cada línea con `src/lib/fotos/consultas.ts`. **No se escribe SQL nuevo de lectura** salvo que la medición de T3b lo pida.

### 4.3 Contratos de API

Convenciones de siempre: el guard es la primera sentencia; los datos se leen con `supabaseAdmin()`; `leerCuerpo` y `ok`/`errorConCodigo` de `src/lib/api/respuestas.ts`; la escritura de `parametros_precio` solo por `.rpc(` desde `src/lib/proformas/consultas.ts` (se suma a la prueba estática de `tests/flujo.estatico.test.ts`).

**Esquemas** (`src/lib/proformas/esquemas.ts`):

```ts
proformaQuery = z.strictObject({
  tipo: z.enum(["interna", "externa"]),
  viaje_id: z.union([z.uuid(), z.literal("todos"), z.literal("sin_viaje")]).optional(), // sin él, sin filtro por viaje; la API nunca lee la cookie (decisión 130)
  proveedor_id: z.uuid().optional(),               // obligatorio con tipo = "externa"
  compra_id: z.array(z.uuid()).max(50).optional(),
  origen: z.enum(ORIGENES_COMPRA).optional(),
  desde: fechaIso.optional(), hasta: fechaIso.optional(), // sobre compras.fecha_compra, inclusive
  incluir_borradores: z.literal("1").optional(),
});
parametrosPrecioSchema = z.strictObject({
  markup, factor_importacion, tipo_cambio, igv_pct,        // rangos iguales a los check
  markup_local: z.number().positive().nullable().optional(),
  factor_local: z.number().positive().optional(),
  nota: z.string().trim().max(200).optional(),
  base_version: z.number().int().min(0).nullable(),         // null = no había ninguna
});
```

**Rutas**:

| Ruta | Método | Guard | Entrada | Respuesta `{ data }` | Errores |
|---|---|---|---|---|---|
| `/api/compras/proformas` | GET | `requireUser` | `proformaQuery` (query string) | `ProformaInternaApi` o `ProformaExternaApi` | `400 proveedor_requerido` (externa sin proveedor) · `400 filtros_invalidos` · `404 no_encontrado` (proveedor o viaje inexistente) |
| `/api/compras/parametros-precio` | GET | `requireUser` | — | `{ vigente: ParametrosPrecioApi \| null, por_defecto: ParametrosPrecioApi, historial: ParametrosPrecioApi[] }` | — |
| `/api/compras/parametros-precio` | POST | `requirePlanner` | `parametrosPrecioSchema` | `201` `ParametrosPrecioApi` | `400` validación · `409 parametros_cambiaron` |

**Tipos** (`src/lib/proformas/tipos-api.ts`). Los cambios respecto de 08c §3.4 van marcados con **[D1]** a **[D4]**:

```ts
type ParametrosPrecioApi = { version: number | null; markup; factor_importacion; tipo_cambio; igv_pct; markup_local: number | null;
  factor_local; nota: string | null; guardado_por: PersonaFechaApi | null; origen: "version" | "por_defecto" };

type FilaProformaInternaApi = {
  linea_id: string;
  compra: { id; numero; numero_oc: string | null /* [D3] */; referencia: string | null; fecha_compra: string; estado: EstadoCompra };
  proveedor: { id: string; nombre: string };                    // [D1]
  viaje: { id: string; codigo: string; nombre: string } | null; // [D2]
  foto_miniatura_url: string | null;    // ruta interna /api/compras/fotos/[id]/miniatura de la principal (la activa más antigua)
  genero: string | null; mundo: string | null; linea: string | null; equivalencia: string | null;
  tipo: TipoLinea;                      // un lote al barrer sale con el árbol nulo y «Lote al barrer · BETA»
  agrupacion_marca: string | null; marca: string | null; tallas: TallasCompra;
  descripcion: string | null; modelo: string | null;
  moneda: Moneda; costo_unitario: number | null;
  unidades: number;                     // unidades − unidades_canceladas (R22)
  total: number | null; pvp_sugerido: number | null; cv_pct: number | null;
  entregas: string;                     // «nov-26 300 · dic-26 200»
};
type SubtotalProformaApi = { clave: { id: string | null; etiqueta: string }; lineas: number; unidades: number;
  costo: { USD: number; PEN: number }; venta_potencial: number; cv_pct: number | null };
type ProformaInternaApi = { tipo: "interna"; filtros; parametros: ParametrosPrecioApi; filas: FilaProformaInternaApi[];
  totales: SubtotalProformaApi;
  subtotales: { por_viaje: SubtotalProformaApi[]; por_proveedor: SubtotalProformaApi[] }; // [D4]
  truncada: boolean; total_filas: number };

type FilaProformaExternaApi = { compra: { numero; numero_oc /* [D3] */; referencia }; foto_miniatura_url; marca; modelo; descripcion;
  tallas; unidades; moneda; precio_unitario: number | null; total: number | null; entregas: string };
type ProformaExternaApi = { tipo: "externa"; proveedor: { nombre: string }; filtros; filas: FilaProformaExternaApi[];
  totales_por_moneda: { USD: number; PEN: number }; truncada: boolean; total_filas: number };
```

- **Un tipo distinto para la externa, no un campo oculto** (R21 de 08c). Su serializador no conoce `pvp_sugerido`, `cv_pct`, `parametros`, `agrupacion_marca`, `genero`, `mundo`, `linea`, `viaje`, `subtotales` ni el `id` del proveedor. Las columnas exactas dependen de la pregunta 7.
- **Orden de las filas** (las dos): código de viaje (sin viaje al final) → nombre del proveedor → género → línea → marca → número de compra → línea. Es el orden de COTBV con el viaje delante.
- **Tope**: 2 000 filas (R25 de 08c). **Los totales y subtotales se calculan sobre todas las filas**, aunque la respuesta venga truncada.
- **Cálculo**: `precioSugerido` y `cvEsperado` en `src/lib/proformas/precios.ts` (R18 y R19 de 08c), y `totalizar(filas, parametros, agrupar?)` en `src/lib/proformas/totales.ts`. Las dos son lógica pura compartida entre el servidor y el navegador, que recalcula filas, totales y subtotales al simular.

### 4.4 Pantallas

**Menú** (`src/lib/nav.ts`, sección Compras, sin `roles`, igual que Fotos): «Proformas» → `/compras/proformas`, después de «Fotos». La Galería y el Directorio se insertan con P2 en el orden de 08c §4.1.

**`/compras/proformas`** (kit: `Tabs`, `DataTable` con columnas `ordenable`, `Modal`, `Alert`, `Badge`, `EmptyState`, `Switch`; `es-PE`; tarjetas por debajo de 768 px; 390 px sin desborde).

| Elemento | Qué ve y qué hace | Roles |
|---|---|---|
| Barra de viaje activo | `BarraViajeActiva` importada, con «Todos» y «Sin viaje». La pantalla manda el `viaje_id` | todos |
| Interruptor Interna / Externa | Externa: sin proveedor, la tabla dice «Elige un proveedor: la proforma externa es para un solo proveedor» | todos (pregunta 7 para las columnas) |
| Filtros | Proveedor (el selector de filtro, no el de alta), origen, fechas, «Incluir borradores» y compras (hasta 50) | todos |
| Enlace «Compras de todos los viajes» | Abre `?viaje=todos`; aviso «Viendo todos los viajes (no cambia tu viaje activo)» con [Volver a mi viaje] | todos |
| Tabla interna | Viaje (solo con «Todos»), Proveedor, Foto, OC, Género, Mundo, Línea, Agrupación de marca, Marca, Descripción, Modelo, Tallas, Precio de compra (moneda), Cantidad, Total, **PVP sugerido (S/)**, **CV % esperado**. Al pie: totales por moneda, venta potencial y CV total. Con «Todos», una fila de subtotal por viaje. Una línea sin costo: «sin costo», sin PVP ni CV, y no suma al CV | todos (08c §9 C1) |
| Tabla externa | Foto, compra y OC, marca, modelo, descripción, tallas, cantidad, precio, total y entregas (08c §9 C4, pregunta 7) | todos |
| Panel «Parámetros de precio» | La versión vigente o «valores por defecto, sin versión guardada», quién y cuándo, y el historial. [Simular]: campos editables, recálculo al vuelo y banda «Simulación: no se guarda». [Guardar como versión N+1] con nota opcional; con `409`, «Alguien guardó otra versión: recarga» | Simular: todos. Guardar: admin y planner (el botón se oculta al comprador; la API exige `requirePlanner`) |
| Botones | [Excel], [PDF con fotos], [Compartir] (solo si `navigator.canShare` admite archivos). Con más de 300 filas, el PDF sale sin fotos y el botón lo dice. Con más de 2 000, «Hay N filas: filtra por proveedor, compra o viaje» | todos |

- **PDF** (A4 horizontal; `jspdf` y `jspdf-autotable` con `import()` dinámico; decisión 35):
  - encabezado con «Proforma interna» o «Proforma», el proveedor (o «Todos los proveedores» en la interna), el viaje (o «Todos los viajes»), la fecha de Lima y, en la interna, la línea de parámetros («Parámetros v1 (13,4 · 1,30 · 3,40 · 18 %)» o «Simulación (no guardada)»);
  - miniaturas de 320 px en una caja de 14 mm, descargadas de a 6 desde la ruta interna; la que falla sale vacía;
  - con «Todos los viajes», el viaje como columna y su subtotal tras sus filas;
  - «Página n de m»; nombre del archivo saneado según R26.
- **Excel** (SheetJS en el navegador, todo texto de usuario como celda de tipo `s`, R26):
  - interna: hojas `PROFORMA` (las columnas de la tabla, sin foto), `POR_VIAJE`, `POR_PROVEEDOR` y `PARAMETROS`;
  - externa: solo `PROFORMA`.
- **Mensajes**: `proveedor_requerido` → el texto de arriba; `parametros_cambiaron` → recargar; sin compras → `EmptyState` «No hay compras con estos filtros».

### 4.5 Reglas de negocio (cada una con su prueba en vitest)

Rigen **R18, R19, R20, R21, R22, R23, R25 y R26 de 08c §5**, sin cambios. Se suman:

- **RP1 · Proveedor y viaje en la interna.** Cada fila interna trae el proveedor de su compra y su viaje (nulo = «Sin viaje»). Una compra con `viaje_id` nulo nunca sale con `viaje_id = <uuid>` y siempre sale con `sin_viaje` y con `todos`.
- **RP2 · Filtro de viaje.** Con `todos` no se filtra; con `sin_viaje`, solo compras sin viaje; con un `uuid`, solo ese viaje. Sin el parámetro, sin filtro. La API nunca lee la cookie (prueba estática, como R22 de 08b).
- **RP3 · Orden.** El de §4.3, estable ante empates (desempata `linea_id`).
- **RP4 · Los subtotales cuadran.** `Σ por_viaje` = `Σ por_proveedor` = `totales` en líneas, unidades, costo por moneda y venta potencial. El CV de cada subtotal y del total es el de sus sumas (`Σ u·costo·factor·tc·(1+igv/100) ÷ Σ u·pvp`, sin las filas sin costo), nunca el promedio de los CV.
- **RP5 · Totales completos aunque se trunque.** Con 2 001 filas, `filas.length = 2 000`, `truncada = true`, `total_filas = 2 001` y `totales` suma las 2 001.
- **RP6 · La externa no filtra datos internos.** Además de lo de R21, la respuesta no contiene a ninguna profundidad las claves `viaje`, `subtotales` ni `proveedor.id`, y todas sus filas son del proveedor pedido.
- **RP7 · OC.** `numero_oc` sale tal como está en la compra (nulo si no tiene) en las dos proformas.
- **RP8 · Lotes al barrer.** Una línea `barrer_marca` sale con el árbol nulo, la etiqueta «Lote al barrer · {marca}» y su PVP y CV calculados igual, desde su costo.
- **RP9 · Simulación igual al servidor.** Con los parámetros vigentes, `totalizar` en el navegador da exactamente los `totales` y `subtotales` del servidor, comparados con las cifras ya redondeadas como se muestran.
- **RP10 · Solo lectura sobre compras.** Ninguna ruta de P1 escribe en `compras`, `compra_lineas`, `compra_eventos` ni mueve `flujo_huella_base()`. Guardar parámetros no cambia la huella del flujo (prueba de handler).

**Casos numéricos sintéticos** (parámetros por defecto: 13,4 · 1,30 · 3,40 · 18 % y, para soles, `markup_local` 3,94 y `factor_local` 1):

| Viaje | Proveedor | Línea | Moneda | Costo u. | Unid. | Total | PVP | CV |
|---|---|---|---|---|---|---|---|---|
| `269901` | Proveedor Norte | HOMBRE · URBANO · DENIM · ALFA | USD | 3,15 | 100 | 315,00 | 39,90 | 41,2 % |
| `269902` | Textiles Delta Ltd. | MUJER · CASUAL · POLO · BETA | USD | 3,25 | 200 | 650,00 | 49,90 | 34,0 % |
| Sin viaje | Hilados Andinos SAC | HOMBRE · CASUAL · POLO · ALFA | PEN | 20,00 | 50 | 1 000,00 | 79,90 | 29,5 % |

- Subtotal `269901`: 100 u, 315,00 USD, venta potencial 3 990,00, CV 41,2 %. Subtotal `269902`: 200 u, 650,00 USD, 9 980,00, CV 34,0 %. «Sin viaje»: 50 u, 1 000,00 PEN, 3 995,00, CV 29,5 %.
- **Total**: 350 u, 965,00 USD y 1 000,00 PEN, venta potencial 17 965,00 y **CV 34,6 %**, que es (1 642,91 + 3 390,14 + 1 180,00) ÷ 17 965,00 y no el promedio de los tres CV.
- **Simulación** con TC 3,8: el CV de `269901` pasa a 46,0 %; el de soles no cambia.
- La **externa** de Textiles Delta Ltd. trae una sola fila: 200 u a 3,25 USD, total 650,00 USD, sin PVP ni CV.

### 4.6 Criterios de aceptación / hito de prueba

**QA en local, con datos sintéticos** (los de 08c §6 E2 que no son de la Galería, más estos):

- [ ] Los casos de §4.5 salen tal cual en pantalla, PDF y Excel, interna y externa.
- [ ] Con la barra en un viaje, la interna no muestra la columna Viaje y el pie cuadra con la suma de las filas. Con «Compras de todos los viajes», aparece la columna, los subtotales por viaje cuadran con el total (RP4) y la preferencia del navegador no cambia (al volver a Compras sigue el viaje que estaba).
- [ ] El comprador ve la interna, simula y no ve [Guardar]; un `POST` directo a `parametros-precio` con su sesión da `403`.
- [ ] El planner guarda la v1; otra pestaña con base `null` recibe `409 parametros_cambiaron`. El PDF dice «Parámetros v1». Guardar no mueve la huella del flujo (RP10).
- [ ] Externa sin proveedor bloqueada. Con proveedor, la respuesta de red no contiene PVP, CV, viaje ni subtotales (DevTools, RP6). El PDF se comparte desde un celular real por WhatsApp o correo.
- [ ] 2 001 filas sintéticas: aviso de truncado, totales completos (RP5), PDF sin fotos. Un modelo «=1+1» sale en el Excel como texto.
- [ ] A 390 px, interna y externa se ven como tarjetas y nada se sale de la pantalla.
- [ ] `seguridad` (sonnet) revisa que la externa no filtre campos internos, el `requirePlanner` del `POST` y la inmutabilidad de `parametros_precio`.

**Javier en `vector-two`, con las compras de «Por recibir 261201»** (sección nueva del checklist):

- [ ] Proforma interna del viaje `260801` contra la proforma interna de COTBV del mismo viaje. Para la misma línea con el mismo FOB, el PVP y el CV coinciden (*nota de M15, decisión 267:* el CV solo coincide con un proveedor cuyo origen tenga el mismo factor y TC que COTBV, 1,3 y 3,4; con los parámetros v1 de M15 se compara con un proveedor de Europa o Asia y el TC fijado igual, o se acepta la diferencia): la fórmula y el redondeo X9,90 son los de `lib/pricing.ts`. Las unidades y el costo por proveedor coinciden, salvo lo que el archivo agrupó en «VARIOS» y lo cancelado: anotar las diferencias.
- [ ] «Compras de todos los viajes»: los subtotales de `260801` y `261001` contra «Compras por viaje» de COTBV, con la misma salvedad.
- [ ] Guardar la v1 de parámetros (los de COTBV o los que Javier decida, pregunta 8).
- [ ] Sacar el PDF de la proforma externa de un proveedor real y mandarlo desde el celular.

### 4.7 Plan de construcción (dueño único por archivo; reglas de la ficha 08 §0.8)

| Tanda | Agente (`opus`) | Archivos | Se da por buena cuando |
|---|---|---|---|
| T0 · Contratos | `backend` | `src/lib/proformas/{tipos-api,esquemas}.ts`, `tests/proformas.fixture.ts`, `tests/proformas.esquemas.test.ts` | `tsc` limpio; esquemas probados (externa sin proveedor, `viaje_id` raro, `compra_id` > 50) |
| T1 · Datos | `datos` | `supabase/migrations/00E2_parametros_precio.sql` (con la siguiente libre), `scripts/humo-00E2.sql`, `src/lib/supabase/database.types.ts`, PLAN §5 | Aplica dos veces en local; humo verde; se registra en `migraciones_aplicadas`. Se aplica en `vector-two` (nunca en `lukers-compras`) antes del código |
| T2 · Lógica pura | `backend` | `src/lib/proformas/{precios,totales,armar}.ts`, `tests/proformas.precios.test.ts`, `tests/proformas.armar.test.ts` | R18–R20, R22, RP1, RP3–RP5, RP7–RP9 y los casos de §4.5 verdes |
| T3a · Pantalla con fixtures | `frontend` | `src/app/(app)/compras/proformas/**`, `src/components/proformas/{tabla-interna,tabla-externa,tarjetas,panel-parametros,pdf,excel,nombre-archivo}.ts(x)`, `src/lib/proformas/use-proformas.ts`, `src/lib/nav.ts`, `package.json` y `package-lock.json` (`jspdf`, `jspdf-autotable`), `tests/proformas.pantalla.estatico.test.ts` | Build y `tsc` limpios; 390 px sin desborde; el comprador no ve [Guardar] |
| T3b · Servicio y API | `backend` | `src/lib/proformas/{consultas,servicio}.ts`, `src/app/api/compras/proformas/route.ts`, `src/app/api/compras/parametros-precio/route.ts`, `tests/proformas.handlers.test.ts`; **aditivos**: `src/lib/compras/consultas.ts` (si falta algún campo), `tests/flujo.estatico.test.ts` (`parametros_precio` y su función en la lista), `tests/api.guards.roles.test.ts` | R20, R21, R23, RP2, RP6 y RP10 verdes; guards y roles verdes; medición con 2 000 filas por debajo de 1 s en local |
| T4 · Integración | `frontend` | Los de T3a | Contra la API real en local; PDF compartido desde Chrome Android y Safari iOS |
| T5 · Cierre | `qa`, `seguridad` (`sonnet`), `documentador` | `qa` y `seguridad` solo leen; `documentador`: `docs/**`, `src/lib/version.ts` | §4.6 en local; decisiones registradas (§7) |

Antes de T3a se comprueba que la red deja instalar `jspdf` y `jspdf-autotable`. Si no, se aplica el plan B de §4.8, riesgo 1, sin cambiar los contratos.

### 4.8 Riesgos

1. **Dependencias nuevas del PDF** (08c §8, riesgo 6). Si la red bloquea `jspdf`, la salida es una vista de impresión con `window.print()`: «Guardar como PDF» del navegador, sin el botón Compartir.
2. **Tráfico de miniaturas por Railway** (08c §8, riesgo 8). Un PDF de 300 filas baja hasta 300 miniaturas de unos 20 KB (unos 6 MB). Se acepta.
3. **Compras en soles sin `markup_local`.** Con los valores por defecto el PVP sale (3,94). Si alguien guarda una versión con `markup_local` nulo, esas filas salen sin PVP, con el aviso `sin_markup_local` (R19).
4. **No cuadrar con COTBV por agrupación.** Los viajes antiguos de COTBV usaban las cuatro agrupaciones viejas; Vector2 muestra la agrupación vigente de la marca (fila 21, decisión 128). Las cifras por línea y por proveedor sí deben cuadrar; por agrupación, no.
5. **Proveedor «VARIOS»** (el de las diferencias menores del archivo «Por recibir»). Su proforma externa no tiene destinatario real; no se bloquea, pero el hito lo menciona para que nadie la mande.
6. **Choque de archivos** con 08b-2, P2 y P3 (`nav.ts`, `compras/consultas.ts`). Se construye en serie.

### 4.9 Fuera de alcance de P1

La Galería y el Directorio (P2); `DESCRIPCION` y `MODELO` en el importador (P3, D5); proformas numeradas, guardadas o enviadas desde el sistema; PVP por línea; tipo de cambio automático; monedas distintas de USD y PEN; incoterm por compra y costo puesto en almacén (08c §7).

## 5. Entregas siguientes (resumen)

### 5.1 P2 · Galería, Reporte Directorio y Resumen del viaje (sin migración)

- **Alcance.**
  - (a) **Galería** tal como 08c §3.4 y §4.4, con «viaje» en la leyenda y en los filtros, y el viaje activo por defecto.
  - (b) **Reporte Directorio** tal como 08c §3.5, §4.6, R24 y R28, con dos ajustes. Cada nodo suma un **costo unitario promedio por moneda** (costo ÷ unidades), que es el «FOB promedio comprado» de COTBV (filas 13 y 28). Y el **primer nivel** cambia según la pregunta 6: COTBV agrupa por quien registró la compra; en Vector2 casi todas las compras las importa el admin, y con R28 de 08c todo un viaje cuelga de un solo responsable, que hoy ni siquiera está puesto en los viajes reales (PLAN §7). Defecto: el responsable del género × mundo de **cada línea** (M1b); si no hay, el del viaje; si tampoco, «Sin responsable». Una línea nunca se cuenta dos veces, porque se agrupa por línea, no por embarque. Esto **reemplaza la R28 de 08c** si Javier lo acepta.
  - (c) **Resumen del viaje**, como cabecera del Directorio y del detalle del viaje: compras, líneas, unidades, costo por moneda, costo unitario promedio, venta potencial y CV, en total y por comprador del primer nivel. Es el Dashboard de COTBV sin OTB ni avance (fila 43).
  - (d) **Excel de Compras**: columna `VIAJE` en `COMPRAS`, y `DESCRIPCION`, `MODELO` y `FOTOS` (cuántas activas) en `COSTO` (fila 25).
- **Modelo de datos.** Ninguno. Usa `parametros_precio` de P1, `responsables_genero_mundo` (M1b) y `compra_viajes.responsable_id` (08b).
- **API.**
  - `GET /api/compras/galeria` (`requireUser`; contrato de 08c §3.4, con `viaje` en la leyenda).
  - `GET /api/compras/directorio` (`requireUser`; 08c §3.5, más `costo_unitario_promedio { USD, PEN }` por nodo y `resumen { total, por_comprador[] }`).
  - Error: `400 filtros_invalidos`.
- **Pantallas.**
  - `/compras/galeria`: 3 columnas a 390 px y 6 en PC, «Cargar más» por cursor, vista ampliada con [Ver compra].
  - `/compras/directorio`: tarjetas del resumen, árbol de seis niveles, [Expandir todo], [Contraer] y [Excel].
  - Menú en el orden de 08c §4.1.
  - Todo de solo lectura, para los tres roles.
- **Criterios.**
  - Los de 08c §6 E2 (Galería) y E3.
  - La raíz del Directorio de un viaje es igual al total de la proforma interna del mismo viaje (P1) en unidades, costo y venta potencial.
  - Dos líneas de una misma compra con géneros de responsables distintos cuelgan cada una de su responsable, y la suma no cambia.
  - El costo unitario promedio de un nodo es su costo ÷ sus unidades, por moneda.
- **Riesgos.**
  - La venta potencial no coincidirá con el «PVP aprox.» de COTBV, que es × 13,4 sin redondear (08c §4.6).
  - Con `responsables_genero_mundo` incompleto, mucho cae en «Sin responsable»: el resumen lo muestra como fila propia.
  - Tráfico de la Galería (08c §8, riesgo 8).

### 5.2 P3 · Registrar compras desde el celular (necesita ficha propia, `08e`, antes de construir)

- **Alcance (propuesto).** Es la parte de captura de `0.13.1` (ficha 08 §4.4), recortada a lo que COTBV hace, más la escritura del comprador que la ficha 08 dejaba para M9a:
  - **[Nueva compra]** desde Compras y **[Comprar]** desde una tarjeta de Huecos, que prellena el GML × agrupación.
  - Cabecera: proveedor con el selector al vuelo ya construido, ordenado primero por los de mis compras recientes y después de la A a la Z (fila 16); viaje (el activo por defecto); fecha de compra (hoy en Lima); moneda (la habitual del proveedor); referencia opcional.
  - Línea **específica** o **lote de una marca** (el de varias marcas sigue en M9a), con marca (la agrupación se deriva, solo lectura), tallas, unidades, costo, **mes de llegada** (pregunta 4), destino (CD por defecto), descripción, modelo, nota y **fotos en el mismo formulario** (decisión 100).
  - Cada línea se guarda al instante, como en COTBV, en una compra **borrador**. **[Confirmar compra]** la pasa a confirmada y entonces cuenta en el flujo (pregunta 3).
  - Además: `DESCRIPCION` y `MODELO` como columnas opcionales del importador (D5).
- **Modelo de datos.** Sin tablas nuevas. Funciones `crear_compra`, `agregar_linea_compra`, `quitar_linea_borrador` y `confirmar_compra`, más `importar_compra` ampliada, en la migración que PLAN §5 reserva a `0.13.1` (`0026`) si Javier acepta partirla (pregunta 5), o en la siguiente libre. Validaciones compartidas con el importador (`src/lib/compras/reglas.ts`).
- **API (propuesta).**

  | Ruta | Método | Guard | Qué hace |
  |---|---|---|---|
  | `/api/compras` | POST | `requireUser` | Crea el borrador |
  | `/api/compras/[id]/lineas` | POST | `requireUser` | Agrega una línea |
  | `/api/compras/[id]/lineas/[lineaId]` | DELETE | `requireUser` | Quita una línea, solo en borrador |
  | `/api/compras/[id]/confirmar` | POST | `requireUser` + regla de quién confirma | Confirma la compra |

  Errores: `409 compra_cambio`, `403 no_es_propia` (un borrador ajeno, decisión 109), `409 no_editable`, `409 exceso_requiere_justificacion` (ficha 08) y las omisiones del importador como `400` con su código. Las fotos usan las rutas de 08c E1 una vez creada la línea.
- **Pantallas.**
  - Formulario a pantalla completa en el celular, con el saldo y el IMI del hueco elegido a la vista (los mismos de la tarjeta de Huecos).
  - El impacto mes a mes completo sigue en `0.13.1`.
  - [Guardar línea] y [Guardar y otra]; [Confirmar compra] con su resumen.
- **Criterios.**
  - Un comprador registra en un celular real una compra de dos líneas con foto en menos de 2 minutos.
  - Al confirmar, la tarjeta del hueco baja su saldo en esas unidades en el mes de llegada.
  - Un borrador no mueve el flujo.
  - Un comprador no edita el borrador de otro.
  - Todo queda en `compra_eventos`.
- **Riesgos.**
  - Primera escritura de compras del comprador antes de M9a: lista blanca en `tests/api.guards.roles.test.ts` y auditoría de `seguridad`.
  - **Doble conteo** con las cargas por archivo «Por recibir»: si una compra se registra en la captura y después llega en el archivo, entraría dos veces (pregunta 9).
  - Choque con `0.13.1` y M9a, que tocan las mismas funciones.

### 5.3 P4 · Pendientes con cobertura y «Comprar» (sin migración)

- **Alcance.** La pantalla Pendientes de la ficha 08 §4.5: filas con falta o quiebre en los próximos `N` meses, con comprador (M1b), género, mundo, línea, agrupación, primer mes con falta, saldo acumulado, en camino e IMI hoy, más «Mis líneas», Excel y **[Comprar]**, que abre P3 prellenado. Se suma la columna **cobertura del saldo**: en camino ÷ (en camino + saldo), con barra, como la de COTBV (08c §9 D4).
- **Modelo de datos.** Ninguno.
- **API.** Reutiliza `GET /api/flujo/huecos` (`useHuecos`) si su respuesta trae todo. Si no, `GET /api/flujo/pendientes` (`requireUser`, mismos filtros que Huecos), armado con la misma lógica de `src/lib/flujo/`.
- **Pantallas.** `/compras/pendientes` en el lugar que le da 08c §4.1, con tabla en PC y tarjetas en el celular.
- **Criterios.** Las unidades pendientes de una fila son iguales al saldo de su tarjeta de Huecos con el mismo `N`. La cobertura de una fila sin saldo es 100 %. [Comprar] abre la captura con el hueco puesto.
- **Riesgos.** Duplicar en Pendientes lo que ya dice Huecos. Por eso se lee de la misma respuesta y no se recalcula aparte.

## 6. Fuera de alcance de esta ficha (no se trae de COTBV)

Las 14 filas «no se trae» de §2, con su respaldo: rol viewer y login corto (filas 3 y 4); OTB por viaje, su importador, su validación y sus exportes (6, 7, 26; decisiones 2 y 81); la marca agrupadora libre y las agrupaciones por viaje (20, 21; M2 y decisión 128); el botón de exportar del Dashboard, que no hace nada (29); los parámetros en `localStorage` (31; decisión reservada 89); el bucket abierto (39; decisión 88); los datos bancarios (42; 08c §9 A3); el Dashboard comprador contra OTB (45); el espacio intercompany (47; M13); y «Nueva línea» de necesidades (48). Tampoco entran aquí 08b-2, el resto de `0.13.1` (edición completa, aplicar reparto, impacto) ni M9a, que siguen en sus fichas.

## 7. Cambios propuestos a otras fichas y decisiones propuestas (para el `documentador`; esta ficha no los aplica)

- **08c**:
  - §0.3 y §3.4: E2 se parte en P1 (Proformas) y P2 (Galería, junto con E3). `FilaProformaInternaApi` gana `proveedor`, `viaje`, `compra.numero_oc` y `compra.estado`; la interna gana `subtotales`. Las columnas `DESCRIPCION` y `MODELO` del importador pasan a P3.
  - R28 se reemplaza según la pregunta 6.
  - §0.1 suma las filas 35, 36 y 21 de esta matriz.
- **PLAN §5**: el orden del camino de compras pasa a **P1 → P2 → 08b-2 → P3 → P4**, después el resto de `0.13.1` y M9a (si Javier responde que sí a las preguntas 1 y 5).
- **Decisiones** (número: el siguiente libre al registrarlas; **89, 90 y 91 ya están reservadas** para 08c y se registran con P1, la 91 con «agrupaciones por viaje» añadida a su lista):
  - **«Compras por viaje» es la proforma interna con «Todos los viajes»**, no una pantalla aparte: una sola fórmula y un solo exporte (pregunta 2).
  - **La proforma interna lleva proveedor, viaje y OC; la externa, OC y nunca viaje.**
  - **El primer nivel del Directorio es el responsable del género × mundo de cada línea**, con el del viaje como respaldo (pregunta 6; cambia R28).
  - **`0.13.1` se parte**: captura (P3) y Pendientes (P4) se adelantan; edición completa, aplicar reparto e impacto siguen en `0.13.1` (pregunta 5).

## 8. Preguntas para Javier (cada una con el DEFECTO que se toma si no responde)

1. **¿Adelantamos Proformas (P1) y Galería con Directorio (P2) antes de «Recibir embarque» (08b-2)?** Las llegadas de diciembre se pueden confirmar hoy compra por compra; 08b-2 solo lo hace por embarque entero. **DEFECTO: sí**, el orden es P1 → P2 → 08b-2 → P3 → P4.
2. **«Compras por viaje»: ¿te basta como modo de Proformas («Compras de todos los viajes») o la quieres como entrada propia del menú, como en COTBV?** **DEFECTO: modo de Proformas**, con el enlace a la vista y sin entrada de menú aparte.
3. **Al registrar una compra desde el celular (P3), ¿quién la confirma para que cuente en el flujo?** En COTBV contaba al instante. **DEFECTO: la confirma quien la registró, o un admin o planner**, sin paso de aprobación. Hasta confirmar es borrador y no cuenta.
4. **En la feria no se sabe el mes de llegada, y Vector2 lo necesita para el flujo.** ¿Cómo lo llenamos al registrar? **DEFECTO: campo obligatorio, sugerido con la fecha de compra más los plazos de producción y tránsito del proveedor si están en su ficha**; si no, vacío y el comprador lo elige. Después se ajusta al asignar la compra a un embarque (08b).
5. **¿Partimos `0.13.1`?** La captura (P3) y Pendientes (P4) saldrían antes; la edición completa, aplicar reparto e impacto, después. **DEFECTO: sí.**
6. **Reporte Directorio: ¿bajo qué comprador cuelga cada compra?** COTBV usa quien la registró. En Vector2 las compras cargadas las registró el admin, y la ficha 08c decía «el responsable del viaje», que deja todo un viaje bajo una sola persona. **DEFECTO: el responsable del género × mundo de cada línea** (Maestros → Responsables); si falta, el del viaje; si tampoco, «Sin responsable».
7. **Proforma externa: ¿qué columnas ve el proveedor?** COTBV le mostraba género, mundo, línea y agrupación de marca. **DEFECTO (08c §9 C4): foto, compra y OC, marca, modelo, descripción, tallas, cantidad, precio, total y meses de entrega**, sin género, mundo, línea ni agrupación (clasificación interna).
8. **Parámetros de precio para la versión 1: ¿los de COTBV?** **DEFECTO: sí**, markup 13,4, factor 1,30, TC 3,40, IGV 18 %, y para compras en soles markup 3,94 con factor 1. Los guardas tú o un planner en la pantalla (no se siembran).
9. **Cuando exista la captura (P3), ¿qué manda: lo registrado en Vector2 o el archivo «Por recibir»?** Si una compra se registra a mano y después llega en el archivo, se contaría dos veces. **DEFECTO: desde el primer viaje registrado con P3, las compras de viaje se registran solo en Vector2.** El archivo «Por recibir» se usa para las compras que no pasaron por la captura, y la ficha de P3 define un aviso de posible duplicado: mismo proveedor y OC, o mismo proveedor, viaje, marca y unidades.
10. **Las compras del tercer viaje de COTBV (noviembre de 2026), que no venían en «Por recibir 261201»: ¿entran a Vector2 ahora?** **DEFECTO: entran con tu próximo archivo «Por recibir»** (el mismo camino que las otras 70), no con una carga aparte desde COTBV, y COTBV sigue siendo la herramienta de captura hasta que P3 esté validada.
