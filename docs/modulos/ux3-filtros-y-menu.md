# UX 3 · Filtros que viajan en Compras y menú por rol con secciones plegables

> **Estado: construida como `0.30.0 · UX 3`, 2026-12-09. Sin migración. QA apta en las dos puertas (T3 y T10), con sus arreglos corregidos (`f885885`, `dc6ab04` y `3b1aad9`); seguridad apta; pruebas integrales ÁMBAR sin bloqueantes. Decisiones 404 a 424 en `docs/DECISIONES.md`. Javier todavía no contestó la §11: se construyó con sus valores por defecto. Falta el hito con Javier, sección AJ del checklist. Lo que se apartó de la especificación está en §16.**
>
> Historia: especificación del `arquitecto` (opus), 2026-12-08; ajustada el 2026-12-09 con la revisión independiente del `arquitecto-revisor` (opus); la respuesta punto por punto está en §15. Responde a la **tanda 3** del informe `docs/ux/informe-ux-2026-12-07.md` (§5: «Filtros y menú, junto con el rol de gerente de compras»). Cubre los cambios de fondo **3** y **4** y los arreglos rápidos **11** (lo que quede) y **12** (mismo orden de «Mis… / Todos» y un solo «Quitar filtros»):
>
> - Cambio de fondo **3**: barra de filtros única para Compras, filtros que viajan entre Huecos, Flujo y Compras (**A8**) y versión compacta con «Más filtros» (**M2**).
> - Cambio de fondo **4**: menú por rol con secciones plegables y el gerente de compras incluido (**A6**, lo que falta).
>
> - **Lo que ya está hecho y no se rediseña** (bloque «Estado» del informe): el renombre del menú sin siglas (tanda 1, A6 parcial), `useConfirmar()` en Compras, Viajes y embarques, Proveedores y Usuarios (tanda 1, A7 parcial, decisión 361), el ancho amplio por entrada del menú (359), el orden y la búsqueda del Flujo en la URL (M6), «Mostrar más» y la búsqueda con espera en Compras (M10), el rol gerente de compras con su menú y sus aperturas en «Mis…» (`0.26.0 · M0 b`, ficha 00b, decisiones 275 a 282) y el contrato de URL del hueco a la compra (`0.28.1 · M8 i`, ficha 08i).
> - **Base de datos: ninguna migración.** Ni tabla, ni columna, ni función.
> - **API: una ruta nueva de solo lectura y un campo aditivo** (§3.4): `GET /api/responsables/mias` (las combinaciones género × mundo activas de quien llama) y los ids de género, mundo y línea en el catálogo de `GET /api/flujo/huecos`. Ningún guard cambia ni se abre nada a ningún rol.
> - **Versión prevista: `0.30.0 · UX 3`** (decisión 420). Es menor porque suma una ruta (regla de PLAN §5); la `0.29.0` ya la tomó M7 q. Se publica una sola vez, construida en dos bloques con una puerta de QA entre ambos (§9, decisión 419). Si Javier contesta «no» a las preguntas 3 y 4 de §11 (sin ruta nueva), sería el parche `0.29.1 · UX 3`. Commits con prefijo `UX:`. Hito: sección **AJ** de `docs/pruebas/cowork-checklist.md` (la AH y la AI son de 07k).
> - Decisiones propuestas: **404 a 420, provisionales** (§10), a continuación de la 403 (07k E3). Se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. La **414** cambia la presentación de la **194** (menú de la opción B de 07j) y queda sujeta a la pregunta 10 de §11.
> - **Seguridad:** los filtros de la URL nunca dan permisos. El servidor sigue filtrando por rol exactamente como hoy; lo que esta ficha mueve es presentación y navegación (§7).
> - Sin datos reales en pruebas: comprador C1 (responsable de HOMBRE · URBANO), comprador C3 (sin GM asignados), gerente de compras G (responsable de MUJER · CASUAL), planner P, admin A; línea DENIM; agrupación de marca VALOR; marca ALFA; proveedor «Proveedor Norte».

## 0. Punto de partida (verificado en el árbol el 2026-12-08, `0.28.1 · M8 i`; sin cambios en estas piezas hasta la `0.29.0 · M7 q`)

| Pieza | Estado real |
|---|---|
| Roles | Cuatro: `admin`, `planner`, `comprador`, `gerente_compras` (`src/lib/auth/roles.ts`). **No existe un rol «consulta».** Predicados que importan aquí: `puedeSerResponsableGm` (comprador y gerente), `veTodo`, `puedeEditarMaestros`, `esAdmin`. La regla R-8 de 00b prohíbe comparar un rol con un literal fuera de `roles.ts` y `nav.ts` |
| Menú (`src/lib/nav.ts`, `src/components/layout/sidebar.tsx`) | `NAV_SECTIONS` con siete secciones planas: General, Compras, «Planificación · Decidir», «Planificación · Proyección en detalle», «Planificación · Datos», Maestros y Administración. Es a la vez el menú y el guard de navegación (`puedeVerRuta` sale de `seccionesVisibles`, sin mirar nada más). Entradas por rol: **admin 27, gerente 25, planner 23, comprador 10**. Sin plegar ni buscador. «Migración del prototipo (una vez)» fija en Administración (solo admin). Orden de secciones fijado por Javier el 2026-11-02 (Inicio, Compras, Planificación, Maestros, Administración); los tres grupos de Planificación son la decisión **194** (07j §4.8, respuesta [D1] de Javier) y los vigilan `tests/mesa.nav-opcion-b.test.ts` y `tests/agrupadores.pantalla.estatico.test.ts:381` (lista exacta de títulos). «Crecimiento por género y mundo» (grupo Proyección) y «Curvas de estacionalidad» (grupo Datos) son la misma ruta con distinta `pestana` |
| Huecos (`huecos-panel.tsx`, `vista-huecos.ts`) | Filtros en la URL, aplicados en el navegador: `alcance=mias|todas`, `estado=falta|exceso|por_confirmar`, `meses` (3, 6, 9 o 12; por defecto `meses_tarjeta` de Parámetros, que viene en la respuesta), y `genero`, `mundo`, `linea`, `agrupacion` **por nombre**. La señal de cada tarjeta se mide a esos `meses`. Abre en «Mis líneas» si el rol puede tener GM y tiene combinaciones (`alcanceEfectivo`, decisiones 28 y 279), con `mis_combinaciones` de la propia respuesta. Chips «Mis líneas · Todas». «Quitar filtros» suelta también el alcance. El botón «Flujo mensual» abre el Flujo **sin** filtros; «Ver flujo» de cada tarjeta (`enlaceFila`) abre la fila sin los filtros de la lista. El catálogo de `GET /api/flujo/huecos` trae solo nombres de género, mundo y línea (más `gml_id` por nodo e `id` por agrupación), y **solo de lo que aparece en las tarjetas devueltas** (`tipos-api.ts:573`): no es el árbol completo |
| Flujo (`barra-filtros-flujo.tsx`, `vista-flujo.ts`, `flujo-panel.tsx`) | Filtros por **id** que viajan al servidor (los totales siguen al filtro): `genero`, `mundo`, `linea`, `agrupacion`, `solo`, `mio=1`. Las opciones salen del árbol completo (`useArbol(false)`) y de `/api/agrupaciones-marca` (solo activas), que cargan **aparte** de la lista. **Sin `meses` en la URL**: el servidor mide «Mostrar solo» a `meses_tarjeta` (`servicio.ts:637`, `pasaSolo`). **Siempre abre en «Todas»** aunque la respuesta trae `mis_combinaciones`. Chips en orden inverso: «Todas · Mis líneas». Ya dice «Quitar filtros» (resetea `mio` a falso) |
| Registro de compras (`barra-filtros-compras.tsx`, `vista-compras.ts`, `registro-panel.tsx`) | Sobre la tabla, en este orden: título con párrafo, barra del viaje activo con su explicación (`BarraViajeActiva`), aviso de llegadas, chips de etapa con conteo (08h), tres chips de seguimiento (Por confirmar, Con hitos vencidos, Sin aprobación) y **once campos** (Buscar, Proveedor, Etapa, Origen, Marca, Embarque, Entrega desde, Entrega hasta, Género, Mundo, Línea). **Sin «Mis compras»**, aunque `GET /api/compras` ya acepta `mio=1` y cada compra trae `mia` (alguna línea en mis GM, `compraEsMia`). Etapa, chips y texto se filtran en el navegador; el Excel exporta lo visible. Ya pide `useArbol(false)` y `useHuecos(1)` (`registro-panel.tsx:131-134`, para el recuadro del hueco), cuya respuesta trae `mis_combinaciones`, pero es el cálculo completo del flujo y llega tarde. «Quitar filtros» suelta también `viaje=todos` (`PARAMETROS_COMPRAS_VACIOS`) |
| Chip «Por aprobar por mí» (08h) | Sale de `c.puede.aprobar` o `aprobar_en_sustitucion` (`vista-etapas.ts:101-102`): depende de la **designación** como aprobador, no del GM. Cualquier perfil activo se puede designar. Hoy el único JPA es un admin sin GM |
| Enlaces al Registro que deben cuadrar con un conteo global | Todos llevan `viaje=todos`: `vista-etapas.ts:470-471` (Por aprobar por mí, Aprobación SA), `vista-correo-sa.ts:297`, `vista-proveedores.ts:277` («Ver sus compras»), `tarjeta-linea-fotos.tsx:36` |
| Enlaces a una compra (`?compra=<id>`) | Desde Por cerrar, llegadas, conciliación, el recuadro del hueco y el correo SA (`correo-sa.ts:243`). Ninguno lleva `mio` |
| Contexto del hueco (08i, `vista-hueco-compra.ts`) | `hrefComprar` arma `/compras/registro?nueva=1&hueco_*&volver=…`; `volver` se valida contra `RUTA_VOLVER` (solo `/compras` y `/compras/flujo`, relativas) con tope `MAX_VOLVER = 600`; si no pasa, no se escribe y «Volver al hueco» cae en `enlaceFila`. Huecos arma `volver` con `consultaHuecos` (hoy, nombres) |
| Responsables (`responsables_genero_mundo`) | Índice único `(genero_id, mundo_id)` y columna `activo`. El flujo solo cuenta las activas (`consultas.ts:182`); `contextoParaCompras` (de donde sale `mia`) usa ese mismo cálculo |
| Sesión | Cerrar sesión y entrar con otra es navegación suave, sin recargar la pestaña (`router.replace` en `boton-salir.tsx:21` y `login-form.tsx:75`): el estado de los módulos del navegador sobrevive al cambio de usuario |
| «Mis…» en el resto | Viajes y embarques: «Mis embarques · Todos» y «Mis viajes · Todos» (responsable del agrupador, `mio=1|0`), con un «Quitar filtros» que también suelta `mio` (`filtros-embarques.tsx:66`); Por cerrar: **«Todas · Mis embarques»** (orden inverso y «Todas» en femenino); Responsables: «Todas · Faltantes · Mis combinaciones» (la de «Mis» al final) |
| «Limpiar filtros» | Siete apariciones en pantalla: `aprobacion-direccion/tablero-panel.tsx:79` y `:238`, `aprobacion-direccion/filtros-tablero.tsx:205` y `:231`, `mesa/lista-laminas.tsx:75`, `seguimiento/seguimiento-panel.tsx:409`, `maestros/agrupacion-gmle/barra-filtros.tsx:107` (más comentarios en `filtros-tablero.tsx:198` y `src/lib/reportes/filtros.ts:57`). El resto dice «Quitar filtros» |
| Arreglo rápido 11 | **Hecho en su alcance** (Compras y Viajes y embarques): no queda ningún `confirm()` ni `prompt()` en código de `src/components/compras`, `src/app/(app)/compras`, `src/components/proveedores`, `src/components/fotos`, `src/app/(app)/usuarios` ni `src/app/(app)/administracion/aprobadores` (sí en un comentario: `usuarios/dialogo-clave.tsx:12` menciona «`prompt()`»). Lo que queda (unos 63 en Planificación, Maestros y `administracion/ia`) es del cambio de fondo 8, tanda 4 |
| Almacenamiento local | Un solo precedente: el correo recordado del login (`login-form.tsx`, clave `vector2.login.correo`, lectura en un efecto tras montar y `try/catch`). El viaje activo es una preferencia por navegador en una cookie leída en el servidor (`COOKIE_VIAJE_ACTIVO`, `registro/page.tsx:17`) |

## 1. Objetivo

El comprador y el gerente de compras filtran una vez y siguen trabajando. Lo que eligen en Huecos (alcance, género, mundo, línea, agrupación, estado) los acompaña al Flujo y al Registro de compras, con un mismo control en el mismo orden en las tres pantallas. Además, el Registro deja de ocupar media pantalla en filtros antes de la primera compra.

El menú, que hoy obliga a leer hasta 27 entradas, se agrupa en bloques plegables. Los bloques recuerdan su estado y abren por defecto lo que cada rol usa, sin quitar ninguna ruta ni tocar un permiso.

## 2. Alcance y fuera de alcance

**Entra:**

1. Contrato de URL común para los filtros de producto de Compras, por id, en Huecos, Flujo y Registro de compras (§3.1), con compatibilidad para los enlaces viejos de Huecos por nombre.
2. Una sola regla de inicio «Mis…» y un `mio` de tres estados en las tres pantallas; «Mis compras» nuevo en el Registro (§4.2).
3. Filtros que viajan entre las tres pantallas: botones de cabecera, «Ver flujo» de la tarjeta, «Volver al hueco» y los enlaces del menú (§3.2).
4. Piezas comunes de barra de filtros para Compras (`BarraFiltros` y sus partes) y el mismo orden en las tres pantallas (§4.1).
5. Registro de compras compacto: a la vista lo esencial, el resto en «Más filtros (n)», y etiquetas «×» con lo aplicado (§4.3).
6. Menú por bloques plegables con subtítulos, abierto por defecto según el rol. Planificación va bajo un solo título (pregunta 10), Maestros se parte en «Consulta» y «Configuración» y «Migración del prototipo» sale del menú (§5).
7. Arreglo 12 en toda la app: «Mis…» primero en todos los grupos de alcance y «Quitar filtros» como único texto (§4.5).
8. Arreglo 11: comprobar que no queda nada y blindarlo con una prueba estática (§4.6).

**No entra** (§12 lo detalla):

- Buscador en el menú y renombrar «Huecos».
- Viajes y embarques en la barra común: solo cambia el orden de sus chips, y su «Quitar filtros» sigue soltando «Mis…».
- Filtro por agrupación de marca en el Registro y `meses` como parámetro del Flujo.
- Caché de catálogos (M10), el componente `Ayuda` del kit y el resto de los `confirm()` (tanda 4).
- Inicio como tablero (M1, tanda 5), pestañas de Maestros en la URL (B5), flechas del teclado en `Tabs` y `SelectMultiple` (B4) y tarjetas de Compras en el celular (M11).

## 3. Contratos

### 3.1 Contrato de URL de los filtros de producto (Huecos, Flujo y Registro de compras)

Un módulo puro nuevo, **`src/components/compras/filtros-compartidos.ts`**, define los parámetros que comparten las tres pantallas, cómo se leen y cómo pasan de una a otra. Cada pantalla conserva sus parámetros propios (§3.1.2); los compartidos se leen y escriben siempre con este módulo.

#### 3.1.1 Parámetros compartidos

| Parámetro | Valores válidos | Pantallas | Valor inválido o ausente |
|---|---|---|---|
| `mio` | `1` («Mis…») o `0` («Todas» elegido a mano) | Huecos, Flujo, Registro | Ausente o cualquier otro texto = **sin elegir**: rige `alcanceInicial` (§4.2). Si quien mira no tiene GM asignados (o su rol no puede tenerlos), `mio` se ignora sin aviso y se ve «Todas»; no se reescribe la URL |
| `genero` | UUID de `generos.id` | las tres | No UUID: en Huecos, compatibilidad por nombre (§3.1.3); en las demás, se ignora. UUID bien formado: **se conserva siempre**, esté o no entre las opciones cargadas (§3.1.4) |
| `mundo` | UUID de `mundos.id` | las tres | Igual que `genero`. Los mundos existen en todos los géneros (PLAN §4), así que un mundo nunca es incoherente con el género |
| `linea` | UUID de `lineas.id` | las tres | Igual que `genero`; además, en Flujo y Registro, la línea fuera de cascada se quita (§3.1.4) |
| `agrupacion` | UUID de `agrupaciones_marca.id` | Huecos y Flujo | Igual que `genero`. En el Registro **no existe** (filtra por `marca`): al ir hacia el Registro no viaja |

Notas del contrato:

- Los UUID se validan con la misma expresión que ya usan `vista-flujo.ts` y `vista-compras.ts` (se mueve al módulo común; no se duplica).
- **Ningún parámetro compartido llega a un guard.** Los que viajan al servidor (`genero_id`, `mundo_id`, `linea_id`, `agrupacion_marca_id`, `mio` del Flujo) ya los valida con zod cada ruta y solo **recortan** lo que el rol ya puede leer.
- **GM que la persona no tiene.** Un comprador puede abrir `?mio=1&genero=<HOMBRE>&mundo=<CASUAL>` aunque HOMBRE · CASUAL no sea suyo. En Huecos y el Flujo la lista queda vacía y el estado vacío dice «“Mis líneas” solo muestra los género-mundo de los que eres responsable; HOMBRE · CASUAL no es uno de ellos.», con el botón «Ver todas» (`mio=0`). En el Registro se usa el texto genérico de §4.2: una compra con líneas en ese GM y en uno propio sí aparece. Con `mio=0` o sin `mio` ve esas filas, como hoy: el comprador ve todo el flujo y todas las compras (decisiones 28 y 109). «Mis…» es un filtro, nunca un permiso.
- Orden de escritura en la URL: los compartidos primero (`mio`, `genero`, `mundo`, `linea`, `agrupacion`), después los propios de la pantalla. Solo se escriben los que se apartan del valor por defecto (`mio` solo si fue elegido a mano y la pantalla ofrece el alcance).

#### 3.1.2 Parámetros propios que se conservan

| Pantalla | Propios (sin cambios de nombre ni de forma) |
|---|---|
| Huecos (`/compras`) | `estado` (`falta`, `exceso`, `por_confirmar`), `meses` |
| Flujo (`/compras/flujo`) | `pestana`, `solo`, `gml`/`agr`/`eq` (fila abierta), `historia`, `periodo`, `llegadas`, `q`, `orden`, `dir` |
| Registro (`/compras/registro`) | `compra`, `etapa`, `grupo`, `sin_aprobacion`, `proveedor`, `origen`, `desde`, `hasta`, `marca`, `embarque`, `por_confirmar`, `hitos_vencidos`, `q`, `importar`, `nueva`, `viaje`, `orden`, `dir`, `mas_columnas`, `hueco_*`, `volver` |

`estado` de Huecos y `solo` del Flujo **no** se renombran: hay enlaces vivos con esos nombres, el Flujo usa `solo` también en Conciliación con otro catálogo y la ganancia sería solo cosmética. La traducción entre ambos vive en el módulo común (§3.2).

#### 3.1.3 Compatibilidad de Huecos (enlaces viejos por nombre)

Durante esta versión y la siguiente, `/compras` acepta todavía:

- `alcance=mias` → `mio=1`; `alcance=todas` → `mio=0`; si llegan los dos, manda `mio`.
- `genero`, `mundo`, `linea` o `agrupacion` que **no** son UUID se buscan por nombre exacto, sin distinguir mayúsculas, en el catálogo de la respuesta. Si aparecen, se cambian por su id; si no, se descartan con el aviso informativo «Un filtro del enlace no se encontró y se quitó.». Esta resolución solo corre con el catálogo leído con éxito (§3.1.4).
- Resuelto todo, la URL se reescribe una vez con `replaceState` en la forma nueva (ids y `mio`).

Sirve para marcadores, pestañas abiertas y los `volver` de 08i armados antes de esta versión. La compatibilidad se retira en la versión siguiente a la de esta ficha (entrada en «Fuera de alcance» del cierre).

#### 3.1.4 Ids que no están entre las opciones, y cuándo se normaliza

- **Un UUID bien formado nunca se borra por no estar entre las opciones de la pantalla.** Cada pantalla conoce un catálogo distinto: Huecos, solo lo que tiene tarjetas; el Flujo, el árbol completo y las agrupaciones activas; el Registro, el árbol. Que un id no esté aquí no significa que no exista.
  - El id se aplica igual: el servidor o el navegador recortan, y la lista queda vacía.
  - El selector muestra una opción provisional «(sin filas en esta pantalla)» con ese valor, para que se vea qué está puesto y se pueda cambiar. En el Registro, la etiqueta dice «Género: (sin filas aquí) ×».
  - El estado vacío dice «Ninguna tarjeta con ese filtro.» (Huecos), «Ninguna fila con ese filtro.» (Flujo) o «Ninguna compra con esos filtros.» (Registro), con «Quitar filtros».
  - Así, al volver por el menú a la pantalla de origen el filtro sigue puesto.
- **Se normaliza solo con el catálogo leído con éxito.** Nunca con el estado vacío inicial ni tras un error. Mientras carga, o si la lectura falla, los ids de la URL se usan tal cual (el servidor ya los valida con zod), no se reescribe la URL y no se avisa.
- **Qué hace la normalización** (`normalizarCascada`, con el catálogo ya leído):
  1. En Huecos, resuelve los nombres de la compatibilidad (§3.1.3).
  2. En el Flujo y el Registro, que tienen el árbol completo, quita la línea si no cuelga del género y el mundo elegidos, con el aviso «La línea del enlace no es de ese género y mundo y se quitó.». En Huecos no se quita nada por cascada: el catálogo es parcial y la lista sale vacía.
  3. Nada más: un mundo nunca se quita por el género.
- La URL se reescribe con `replaceState` una sola vez, y solo si la normalización cambió algo.
- Los nodos del catálogo de Huecos sin nombre (los `"—"` de `modelo.ts:806-812`) llevan id `null` en los arreglos paralelos (§3.4.2), y el filtro por id los ignora.

### 3.2 Qué viaja de una pantalla a otra

Una función pura por destino, `aHuecos(f)`, `aFlujo(f)` y `aRegistro(f)`, recibe los `FiltrosCompartidos` extraídos de la pantalla de origen (`deHuecos`, `deFlujo`, `deRegistro`) y devuelve la consulta del destino. Nunca copia parámetros propios del origen.

| Origen → destino | Viaja | No viaja |
|---|---|---|
| Huecos → Flujo | `mio`, `genero`, `mundo`, `linea`, `agrupacion`; `estado` → `solo` (`falta`→`falta`, `exceso`→`exceso`, `por_confirmar`→`por_confirmar`) **solo si los meses de Huecos son los de Parámetros** (§3.2.1) | `meses` |
| Flujo → Huecos | `mio`, `genero`, `mundo`, `linea`, `agrupacion`; `solo` → `estado` (`quiebre`→`falta`, porque «Falta» de Huecos incluye el quiebre; el resto igual) | todo lo demás; desde Conciliación, su `solo` no viaja (otro catálogo) |
| Huecos o Flujo → Registro | `mio`, `genero`, `mundo`, `linea` | `agrupacion` (el Registro filtra por marca), `estado`/`solo` (las etapas de compra son otra cosa) |
| Registro → Huecos o Flujo | `mio`, `genero`, `mundo`, `linea` | `marca` y el resto |
| Cualquiera → cualquiera | — | **nunca**: `compra`, `nueva`, `importar`, `hueco_*`, `volver`, `fila` (`gml`/`agr`/`eq`), `q`, `orden`, `dir`, `pestana`, `viaje`, `mas_columnas` |

#### 3.2.1 «Falta» y los meses

Huecos mide la señal de cada tarjeta a los `meses` que elige la persona (3, 6, 9 o 12). El Flujo no tiene `meses` propio y la mide a `meses_tarjeta` de Parámetros. Por eso:

- `aFlujo` lleva la señal (`estado` → `solo`) **solo si el `meses` efectivo de Huecos es igual a `meses_tarjeta`**. Los dos valores vienen en la respuesta de Huecos.
- Si son distintos y hay un estado elegido, la señal no viaja. Junto al botón «Flujo mensual» Huecos muestra el texto informativo «En el Flujo, “Falta” se mide a N meses (Parámetros); ese filtro no pasa.» (con «Exceso» o «Por confirmar» si es el caso; «Por confirmar» no depende de los meses, así que **sí** viaja siempre).
- En la otra dirección la señal viaja siempre: Huecos abre sin `meses` en la URL, es decir, con `meses_tarjeta`, el mismo n del Flujo.
- *Descartado:* llevar `meses` al Flujo como parámetro propio. La API lo acepta (`urlFlujo`), pero el Flujo no tiene ni control ni rótulo para él, y la persona vería otra cifra de saldo sin saber por qué. Queda como pregunta 12.

#### 3.2.2 Dónde se usa

1. **Huecos, botón «Flujo mensual»** de la cabecera: `aFlujo(deHuecos(p, mesesTarjeta))`.
2. **Flujo, botón nuevo «Huecos»** en la cabecera (secundario, a la izquierda de Excel): `aHuecos(deFlujo(p))`.
3. **«Ver flujo» de cada tarjeta de Huecos** (`enlaceFila`): la fila **más** `aFlujo(deHuecos(p, mesesTarjeta))`, para que «← Volver a la lista» del detalle vuelva a la lista filtrada.
4. **Enlaces del menú entre las tres pantallas** (pregunta 2). Estando en una de las tres, las entradas de las **otras dos** llevan los compartidos (`hrefConFiltros(link, pathname, get)`, puro, en `filtros-compartidos.ts`):
   - Solo los compartidos: `mio`, `genero`, `mundo`, `linea` y, entre Huecos y Flujo, `agrupacion`. Nunca la señal (`estado`/`solo`), que depende de los meses, ni nada propio.
   - Solo valores ya validados por `leerFiltrosCompartidos`, nunca el texto crudo de la URL.
   - La entrada de la **pantalla actual** da `hrefDe(link)` tal cual: pulsarla es empezar de nuevo, no un reseteo a medias.
   - Fuera de esas tres rutas, o hacia cualquier otra entrada, el `href` es el de siempre. `esActivo` y `aria-current` no cambian.
5. **Enlaces que deben cuadrar con un conteo global** (los de `viaje=todos` del §0) suman `mio=0`. Si no, el comprador o el gerente con GM abriría en «Mis compras» y el conteo no cuadraría (por ejemplo, «Ver sus compras» de un proveedor). «Por aprobar por mí» cuadra además por la regla de §4.2.
6. **`volver` de 08i.** Huecos y Flujo siguen armándolo con su consulta actual (ahora con ids). Si pasa de `MAX_VOLVER`, `acortarVolver` quita, en este orden, `q`, `llegadas`, `orden`/`dir` y `historia` hasta caber; si aun así no cabe, no se escribe (como hoy). `RUTA_VOLVER` y su validación no cambian.
7. **Cerrar el detalle de una compra.** Los enlaces `?compra=<id>` de §0 no llevan `mio`. Si al cerrar el detalle («← Volver a la lista» o la «×») se cumplen las tres condiciones siguientes, se escribe `mio=0` (`alcanceTrasCerrarDetalle`), para que la persona caiga en la lista donde está esa compra:
   - la URL no trae `mio`;
   - el alcance efectivo es «mias»;
   - la compra cerrada no es `mia`.

### 3.3 Funciones puras nuevas (contrato para `frontend` y `qa`)

En `src/components/compras/filtros-compartidos.ts`:

| Función | Firma (resumida) | Qué hace |
|---|---|---|
| `leerFiltrosCompartidos` | `(get, pantalla) → FiltrosCompartidos & { porNombre: string[] }` | Lee `mio`, `genero`, `mundo`, `linea`, `agrupacion` con las reglas de §3.1.1. En Huecos devuelve aparte lo que llegó por nombre o como `alcance` |
| `escribirFiltrosCompartidos` | `(q: URLSearchParams, f, { ofreceAlcance }) → void` | Escribe solo lo que se aparta del defecto; `mio` solo si fue elegido y la pantalla ofrece el alcance |
| `alcanceInicial` | `(rol, combinaciones: number, mio: boolean \| null) → { alcance: "mias" \| "todas"; ofrece: boolean }` | `ofrece` = `puedeSerResponsableGm(rol) && combinaciones > 0`. Sin `ofrece`: siempre «todas». Con `ofrece`: `mio` si fue elegido; si no, «mias» |
| `necesitaCombinaciones` | `(rol, mio: boolean \| null) → boolean` | Verdadero solo si el rol puede tener GM y la URL no trae `mio`: es cuando la pantalla debe esperar a `useMisCombinaciones` antes de pedir o mostrar datos |
| `deHuecos` | `(p, mesesTarjeta: number) → FiltrosCompartidos & { senal: … \| null }` | Extrae lo compartido; `senal` es `null` si `falta`/`exceso` y los meses no coinciden (§3.2.1) |
| `deFlujo`, `deRegistro` | `(p) → FiltrosCompartidos & { senal: "falta" \| "exceso" \| "por_confirmar" \| null }` | Extraen lo compartido (y la señal del Flujo, salvo en Conciliación) |
| `aHuecos`, `aFlujo`, `aRegistro` | `(f) → string` (consulta) | La tabla de §3.2 |
| `hrefConFiltros` | `(link: NavLink, pathname, get) → string` | §3.2.2 punto 4 |
| `normalizarCascada` | `(f, catalogo \| null, { cascada: boolean }) → { f; quitados: string[]; cambio: boolean }` | §3.1.4. Con `catalogo = null` (cargando o error) devuelve `f` sin tocar y `cambio = false`. Con `cascada` (Flujo y Registro) quita la línea fuera de cascada |
| `acortarVolver` | `(consulta: string, ruta) → string \| null` | §3.2.2 punto 6 |
| `alcanceTrasCerrarDetalle` | `(mio: boolean \| null, alcance, compraMia: boolean) → boolean \| null` | §3.2.2 punto 7 |
| `hayFiltrosAparteDelAlcance` | por pantalla | Lo que habilita «Quitar filtros» (§4.4) |

Las funciones de cada pantalla (`leerParametrosHuecos`, `leerParametrosFlujo`, `leerParametrosCompras` y sus `consulta*`) pasan a delegar en estas para los compartidos. Sus firmas públicas se conservan, con dos excepciones: `ParametrosHuecos.alcance` se reemplaza por `mio: boolean | null`, y `ParametrosFlujo.mio` pasa de `boolean` a `boolean | null`.

### 3.4 API

#### 3.4.1 `GET /api/responsables/mias` (nueva, solo lectura)

| Campo | Valor |
|---|---|
| Guard | `requireUser` (primera sentencia, como exige `tests/api.guards.analizador.ts`, que la suma a su lista) |
| Query | ninguna; cualquier parámetro se ignora (en particular, no hay `perfil_id`) |
| Cuerpo | ninguno |
| Respuesta `200` | `{ data: { combinaciones: { genero_id: string; mundo_id: string }[] } }`: las parejas de `responsables_genero_mundo` con `perfil_id` = quien llama **y `activo = true`**, sin repetir. Es la misma condición con la que el flujo arma `combinacionesDe` y `mia` (`consultas.ts:182`). Para un rol que no puede tener GM (`!puedeSerResponsableGm`), `[]` **sin consultar la base** |
| Errores | `401` sin sesión y `403` perfil inactivo o inexistente (los de `requireUser`); `500` genérico si falla la base (`traducirErrorDb`) |
| Por qué | El Flujo necesita saber si abrir en «Mis…» **antes** de pedir su lectura, que es la más pesada de Compras; ahí es imprescindible. El Registro ya recibe `mis_combinaciones` en `useHuecos(1)`, pero esa lectura es el cálculo completo del flujo y llega tarde. Usar la ruta también ahí da una sola fuente para «Mis…» y no ata la apertura del Registro al cálculo del flujo |

Cliente: hook `useMisCombinaciones(perfil)` en `src/lib/responsables/use-mis-combinaciones.ts`.

- No pide nada si el rol no puede tener GM.
- Guarda el resultado en memoria del módulo **indexado por `perfil.id`**. Si el perfil de la sesión cambia (cerrar sesión y entrar con otra en la misma pestaña, que no recarga), descarta lo guardado y vuelve a leer. Al recargar, se renueva.
- **Si la lectura falla, se comporta como «sin combinaciones»** y abre en «Todas»: es un filtro, y fallar hacia la vista amplia no expone nada que el rol no vea ya.
- Huecos sigue usando `mis_combinaciones` de su propia respuesta: ya la tiene y no espera a nadie.

#### 3.4.2 `GET /api/flujo/huecos` (aditivo)

`CatalogoHuecosApi` suma `ids: { generos: (string | null)[]; mundos: (string | null)[]; lineas: (string | null)[] }`, paralelos a `generos`, `mundos` y `lineas` (mismo índice).

- `null` corresponde a los nombres de reemplazo `"—"` de un nodo sin nombre, que no tienen id.
- La equivalencia uno a uno entre nombre e id la garantiza el índice único por `nombre` de `generos`, `mundos` y `lineas` (verificado por el revisor).
- Nada más cambia; los consumidores que no lo leen siguen igual.
- Coste: unos 40 bytes por entrada de catálogo, despreciable frente a los 0,4 MB de la respuesta.

#### 3.4.3 Sin cambios

`GET /api/flujo`, `/api/flujo/conciliacion` y `/api/flujo/llegadas` siguen recibiendo `mio=1` o nada. El `0` y el «sin elegir» son de la pantalla; al servidor solo llega `mio=1` cuando el alcance efectivo es «mias». `GET /api/compras` no recibe `mio`: «Mis compras» se filtra en el navegador con `mia` (§4.2), como la etapa, para que los chips cuenten sobre la misma lista y el Excel exporte lo que se ve.

## 4. Pantallas de Compras

### 4.1 Una barra, el mismo orden

Piezas nuevas en `src/components/compras/barra-filtros.tsx` (presentacionales, controladas desde fuera, sin estado propio salvo «Más filtros» abierto):

| Pieza | Qué es |
|---|---|
| `BarraFiltros` | El contenedor con cuatro ranuras en este orden: **1)** fila de chips (alcance y luego estado o etapa), **2)** fila de campos principales, **3)** «Más filtros» (opcional) y **4)** pie con el conteo, las etiquetas de lo aplicado y «Quitar filtros» |
| `FiltroAlcance` | Chips «Mis {cosa} · {Todas/Todos}» (siempre «Mis…» primero), etiqueta accesible «Alcance». Solo se pinta si `alcanceInicial(...).ofrece` |
| `FiltrosArbol` | Género → Mundo → Línea por id, con las opciones en cascada y el reseteo de hijos de hoy, y la opción provisional de §3.1.4 |
| `EtiquetasFiltros` | Lista de etiquetas «Nombre: valor ×» (botones), con `aria-label` «Quitar filtro Género: MUJER» |
| `BotonQuitarFiltros` | «Quitar filtros», `variante="fantasma"`, solo si hay algo que quitar (§4.4) |

Orden por pantalla (lo que no aparece no existe en esa pantalla):

| Pantalla | Fila 1 (chips) | Fila 2 (campos) | «Más filtros» | Pie |
|---|---|---|---|---|
| Huecos | Alcance «Mis líneas · Todas» · Estado (Falta, Exceso, Por confirmar, Todos, con conteo) | Próximos meses · Género · Mundo · Línea · Agrupación | — | «N tarjetas de M» · Quitar filtros |
| Flujo (pestaña Flujo) | Alcance «Mis líneas · Todas» · Mostrar solo (Todos, Falta, Exceso, Quiebre, Por confirmar) | Género · Mundo · Línea · Agrupación de marca | — | Quitar filtros |
| Flujo (Conciliación) | Alcance · Mostrar solo (su catálogo) | Género · Mundo · Línea | — | Quitar filtros |
| Registro de compras | Alcance «Mis compras · Todas» · Etapa de la compra (chips con conteo, 08h) | Buscar · Proveedor · Viaje activo · botón «Más filtros (n)» | Seguimiento (Por confirmar, Con hitos vencidos, Sin aprobación) · Etapa (selección múltiple) · Origen · Marca · Embarque · Entrega desde · Entrega hasta · Género · Mundo · Línea | «N compras de M» · etiquetas · Quitar filtros · Más columnas |

En Huecos y Flujo cambia sobre todo el orden: el alcance pasa a la primera fila y a la izquierda, y en el Flujo los chips suben por encima de los selectores.

### 4.2 «Mis…»: una sola regla de inicio

- **Regla** (`alcanceInicial`): ofrecen el alcance quienes pueden tener GM (comprador y gerente de compras) **y** tienen al menos una combinación activa.
  - Para ellos, sin `mio` en la URL, la pantalla abre en «Mis…»; con `mio`, manda la URL.
  - Para el resto (admin, planner, comprador o gerente sin combinaciones) no se pintan los chips de alcance y se ve todo.
  - Es la regla que la decisión 279 ya fijó para Huecos y para la matriz de responsables, extendida al Flujo y al Registro.
- **Huecos:** sin cambios de comportamiento salvo que admin y planner dejan de ver unos chips «Mis líneas» que siempre daban vacío.
- **Flujo:** nuevo, abre en «Mis líneas» para C1 y G (pregunta 3). Mientras `useMisCombinaciones` no responde y la URL no trae `mio`, la lista muestra «Cargando…» sin pedir el flujo (`necesitaCombinaciones`); admin y planner no esperan nada.
- **Registro de compras:** chips nuevos «Mis compras · Todas».
  - **Qué es «Mis compras».** Las compras con **alguna línea en mis género-mundo** (`mia`, que el servidor ya calcula con `compraEsMia`; pregunta 5 por si Javier quiere sumar las creadas por uno). Las líneas «al barrer» sin reparto no son `mia` (`permisos.ts:140-149`) y no salen en «Mis compras»; hoy no hay ninguna (todas son `especifica`).
  - **Orden del filtrado.** Se filtra en el navegador antes de los chips de etapa, así que estos cuentan sobre lo que se ve.
  - **Excepción: «Por aprobar por mí».** Ese chip ignora el alcance: cuenta y filtra siempre sobre la lista sin «Mis compras». Ya es personal por definición (sale de la designación como aprobador, no del GM) y tiene que cuadrar con Inicio. Mientras el alcance efectivo es «mias», su rótulo dice «Por aprobar por mí (7, de todas)» (pregunta 11).
  - **Espera.** Mientras `necesitaCombinaciones` y la ruta no responde, la tabla muestra «Cargando…» y Excel queda deshabilitado (no se exporta una lista que va a cambiar). El título, los mensajes y los botones de crear o importar no esperan.
  - **Conteo «N compras de M».** M es el total que devolvió la API (ya recortado por el viaje). Con «Mis compras» se añade «· solo mías» («12 compras de 71 · solo mías»).
  - **Estado vacío** con «Mis compras»: «Ninguna compra con líneas en tus género-mundo con estos filtros.», con «Ver todas». Es el único texto; el del GM concreto de §3.1.1 no se usa aquí.
  - Al cerrar el detalle de una compra que no es `mia`, la lista pasa a «Todas» (§3.2.2 punto 7).
- **Viajes y embarques** conserva su regla propia: abre en «Mis embarques» si la persona es responsable de alguno. Es otro concepto (responsable del agrupador, que también puede ser un admin) y no se mezcla. Solo se alinea el orden (§4.5); su «Quitar filtros» no cambia.

### 4.3 Registro de compras compacto (M2)

Lo que ve el usuario de arriba abajo:

1. Título y una línea de texto (el párrafo actual se acorta a «Compras registradas con su cronograma, ingresos confirmados e historial.»); botones Excel, Importar compras (si puede) y Nueva compra, como hoy.
2. Mensajes y errores, como hoy.
3. Aviso de llegadas vencidas (admin, planner y gerente), como hoy.
4. **La barra** (§4.1).
   - El **viaje activo** deja de ser una franja propia y pasa a ser un selector más de la fila 2, con la etiqueta «Viaje activo».
   - A su lado, un botón «?» (`aria-expanded`, `aria-controls`) despliega debajo la explicación de siempre («Las listas de Compras y de Viajes y embarques muestran solo este viaje…»).
   - `BarraViajeActiva` gana una variante `compacta`; Viajes y embarques sigue con la franja (no cambia).
   - El aviso «Mostrando las compras de todos los viajes…», con «Volver al viaje activo», se conserva, ahora dentro del pie de la barra.
5. **«Más filtros (n)»**: botón secundario con `aria-expanded` y `aria-controls`.
   - `n` = cuántos filtros de dentro están aplicados: cada chip de seguimiento cuenta uno; Etapa con algo elegido, uno; Entrega desde y hasta juntas, uno; cada selector, uno. Sin ninguno, dice «Más filtros».
   - Nace **plegado** y no se guarda abierto ni cerrado (ni en la URL ni en el navegador).
   - Desplegado, ocupa el ancho de la barra en una rejilla de 2 columnas en el celular y 4 en escritorio.
6. **Etiquetas de lo aplicado** (encima de la tabla, en el pie): una por cada filtro aplicado **de los que viven en «Más filtros»**, también con el panel plegado.
   - Textos: «Por confirmar ×», «Con hitos vencidos ×», «Sin aprobación ×», «Etapa: Propuesta, Aprobación JPA ×» (hasta dos nombres; con más, «Etapa: 3 etapas ×»), «Origen: Importación ×», «Marca: ALFA ×», «Embarque: E-12 ×», «Entrega: ene-27 a mar-27 ×» (o «desde ene-27» / «hasta mar-27»), «Género: MUJER ×», «Mundo: URBANO ×», «Línea: DENIM ×».
   - La «×» quita solo ese filtro: quitar el género no quita el mundo, y la línea solo cae si deja de estar en la cascada.
   - Al quitar, el foco va a la etiqueta siguiente o, si era la última, al botón «Más filtros».
   - Mientras el catálogo no llega, el valor se muestra como «…»; un id sin filas, como en §3.1.4.
7. El conteo «N compras de M · actualizando…» (§4.2) y «Más columnas», como hoy.

Resultado esperado en una laptop de 768 px de alto, sin filtros de «Más filtros»: la primera compra aparece en el primer tercio de la pantalla (hoy, pasada la mitad). QA lo mide en T10.

### 4.4 «Quitar filtros», igual en las tres pantallas de Compras

- Un solo texto en toda la app: **«Quitar filtros»**.
- En Huecos, Flujo y Registro suelta todos los filtros de la barra **salvo** el alcance («Mis… / Todas»), el orden, las columnas visibles, la pestaña, el viaje (el activo y también el `viaje` de la URL, sea un id o `todos`) y los meses de Huecos. Se ofrece solo cuando hay algo de eso que quitar (`hayFiltrosAparteDelAlcance`).
  - *Por qué el alcance:* el alcance es «de quién», no un recorte más, y tiene su propio control siempre a la vista. Si «Quitar filtros» lo tocara, para un comprador con GM o bien añadiría un filtro (volver a «Mis…») o bien lo cambiaría sin pedirlo.
  - *Por qué el viaje:* tiene su propio selector en la fila 2 y su propio «Volver al viaje activo».
  - Cambia el comportamiento de Huecos, que hoy sí suelta el alcance, y del Registro, que hoy suelta `viaje=todos` (pregunta 7).
- **Viajes y embarques no cambia:** su «Quitar filtros» sigue soltando también «Mis…» (`filtros-embarques.tsx:66`). No entra en la barra común (§12).
- Al quitar, el foco vuelve al primer control de la fila 2.

### 4.5 Arreglo rápido 12 en el resto de la app

| Sitio | Hoy | Queda |
|---|---|---|
| Flujo | «Todas · Mis líneas» | «Mis líneas · Todas» |
| Viajes y embarques › Por cerrar (`panel-por-cerrar.tsx:193`) | «Todas · Mis embarques» | «Mis embarques · Todos» |
| Responsables (`responsables-panel.tsx:234`) | «Todas · Faltantes · Mis combinaciones» | «Mis combinaciones · Todas · Faltantes» (la primera, solo si hay) |
| Huecos, Embarques, Viajes | ya «Mis…» primero | sin cambio |
| Registro de compras | sin alcance | «Mis compras · Todas» |
| Tablero de dirección, Mesa, Seguimiento, Revisión de estacionalidad por línea | «Limpiar filtros» (7) | «Quitar filtros», con los comentarios al día |

Ninguno de estos cambia qué se filtra; solo el orden y el texto.

### 4.6 Arreglo rápido 11

No queda trabajo en su alcance (§0). Se blinda con una prueba estática (R-14) sobre las carpetas de Compras, Viajes y embarques, Proveedores, Fotos, Usuarios y Aprobadores:

- Antes de buscar, quita los comentarios del código, como hace `tests/api.guards.analizador.ts`. Si no, falla por el comentario de `usuarios/dialogo-clave.tsx:12`.
- Patrón: `(?<![\w.])(window\.)?(confirm|prompt)\(`. Así no confunde `useConfirmar(` ni `confirmar(` ni un método `.confirm(` de otro objeto.

El `confirm()` de `administracion/ia/evaluaciones-tab.tsx:230` queda para la tanda 4 con el resto.

### 4.7 Qué ve cada rol en Compras

| Rol | Huecos | Flujo | Registro de compras |
|---|---|---|---|
| Comprador con GM (C1) | Abre en «Mis líneas»; chips de alcance | Abre en «Mis líneas» (nuevo); chips de alcance | Abre en «Mis compras» (nuevo); chips de alcance; «Por aprobar por mí» sobre todas |
| Comprador sin GM (C3) | Sin chips de alcance; ve todo | Igual | Igual |
| Gerente de compras con GM (G) | Como C1 | Como C1 | Como C1, con los botones de escritura del planner (00b) |
| Gerente sin GM | Como C3 | Como C3 | Como C3 |
| Planner, admin | Sin chips de alcance (hoy los ven y siempre dan vacío); ve todo | Igual | Igual |

Ningún rol gana ni pierde acceso a datos ni a acciones.

## 5. Menú por rol (A6, lo que falta)

### 5.1 Modelo (`src/lib/nav.ts`)

- `NAV_SECTIONS` sigue siendo la **única fuente** del menú y del guard. Cada sección conserva su `title` (identidad interna, clave de React y lo que leen las pruebas) y suma:
  - `bloque`: `"general" | "compras" | "planificacion" | "maestros" | "administracion"`;
  - `subtitulo?`: el rótulo corto del grupo dentro del bloque.
- Nueva constante `BLOQUES_MENU` con el título visible y si se pliega: General (sin título, no plegable), Compras, Planificación, Maestros y Administración (plegables).
- `NavLink` suma `enMenu?: false`: la entrada **cuenta para `puedeVerRuta`** (se puede abrir por URL o por un enlace de la pantalla) pero **no se pinta**.
- Funciones nuevas, puras:
  - `menuDe(rol)` → bloques visibles con sus grupos, sin las entradas `enMenu: false`; el subtítulo de un grupo solo se pinta si el bloque tiene dos o más grupos visibles para ese rol.
  - `bloqueDeRuta(rol, pathname, pestana, enDetalleGm)` → el bloque de la entrada activa (con la misma regla de `esActivo`), o `null` si la ruta solo corresponde a una entrada `enMenu: false` (abrir `/administracion/mesa-importar` no despliega nada ni marca nada).
  - `bloquesAbiertosPorDefecto(rol)` → §5.3.
  - `estadoMenu(rol, guardado, bloqueActivo)` → qué bloques están abiertos.
- **`seccionesVisibles` y `puedeVerRuta` no cambian de comportamiento**: autorizan exactamente las mismas rutas, a los mismos roles, que en la `0.29.0 · M7 q` (R-10 lo compara ruta por ruta).
- Secciones resultantes (en este orden, que es el de Javier del 2026-11-02 y se mantiene igual para todos los roles):

| `title` (interno) | `bloque` | `subtitulo` | Roles | Entradas (en orden) |
|---|---|---|---|---|
| General | general | — | todos | Inicio |
| Compras | compras | — | todos | Huecos · Flujo mensual · Registro de compras · Viajes y embarques · Fotos · Proveedores |
| Planificación · Decidir | planificacion | Decidir | admin, planner, gerente | Mesa de decisión anual · Seguimiento mensual · Aprobación de dirección |
| Planificación · Proyección en detalle | planificacion | Proyección | admin, planner, gerente | Proyección de unidades · Crecimiento por género y mundo · Marcas al barrer por línea |
| Planificación · Datos | planificacion | Datos | admin, planner, gerente | Carga de venta y stock · Curvas de estacionalidad |
| Maestros | maestros | Consulta | todos | Árbol de producto · Responsables género-mundo · Precios objetivo |
| Maestros · Configuración (nueva) | maestros | Configuración | admin, planner, gerente | Marcas y agrupaciones · Agrupaciones de estacionalidad · Revisión de estacionalidad por línea · Tiendas y aperturas · Intercompany |
| Administración | administracion | — | admin, gerente | Usuarios · Aprobadores de compras · Motor de IA (solo admin) · Migración del prototipo (solo admin, **`enMenu: false`**) |

Las cinco entradas de Configuración pierden su `roles: PLANIFICACION` por entrada porque ahora lo da la sección: el resultado por rol es idéntico. Ninguna etiqueta, ruta, `pestana`, `sinPestanas`, `ayuda` ni `ancho` cambia.

«Crecimiento por género y mundo» (Proyección) y «Curvas de estacionalidad» (Datos) **siguen en grupos distintos**, como fijó la 194. El informe (A6) señala como confuso que sean la misma ruta con distinta pestaña; esta ficha no lo cambia (pregunta 10).

### 5.2 Menú por rol (lo que se pinta)

«▾» = abierto por defecto la primera vez; «▸» = plegado (pregunta 1). Entre paréntesis, cuántas entradas.

| Bloque | admin (26) | planner (23) | gerente de compras (25) | comprador (10) |
|---|---|---|---|---|
| (sin título) | Inicio | Inicio | Inicio | Inicio |
| Compras | ▾ las 6 | ▸ las 6 | ▾ las 6 | ▾ las 6 |
| Planificación | ▾ Decidir (3) · Proyección (3) · Datos (2) | ▾ Decidir · Proyección · Datos | ▸ Decidir · Proyección · Datos | — |
| Maestros | ▸ Consulta (3) · Configuración (5) | ▸ Consulta · Configuración | ▸ Consulta · Configuración | ▸ las 3 de Consulta, **sin subtítulo** |
| Administración | ▸ Usuarios · Aprobadores de compras · Motor de IA | — | ▸ Usuarios · Aprobadores de compras (solo lectura, como hoy) | — |

Entradas visibles al entrar por primera vez, sin contar títulos: admin 15, planner 9, gerente 7, comprador 7 (hoy: 27, 23, 25 y 10, todas a la vez). La única entrada que sale del menú es «Migración del prototipo (una vez)»; por eso el admin pasa de 27 a 26.

> **Actualización de la `0.37.0 · Necesidades` (08l, decisión 512).** Compras suma «Necesidades de compra» después de «Flujo mensual» para los cuatro roles y pasa de 6 a 7 entradas. Los totales del menú quedan en admin 27, planner 24, gerente 26 y comprador 11, y las **entradas visibles al entrar por primera vez pasan a admin 16, planner 9, gerente 8 y comprador 8** (el planner no cambia porque entra con Compras plegado). Lo fija `tests/ux3.menu.test.ts`. La tabla de arriba se conserva como la construyó la `0.30.0`.

**«Migración del prototipo»** sigue abriendo `/administracion/mesa-importar` para el admin (guard intacto). Se llega desde un enlace «Migración del prototipo (una vez)» en la Mesa de decisión anual, pestaña Láminas, junto a «Crear láminas desde Vector2» (pregunta 6):

- visible solo para el admin (`esAdmin`);
- con la ayuda «Importa las decisiones del prototipo a la mesa. Se usa una sola vez»;
- el comentario de `nav.ts` sobre su retiro (la entrega siguiente a publicar enero de Y+1) se conserva.

### 5.3 Plegado: qué abre y cómo se recuerda

- **Primera vez** (sin nada guardado): abiertos los bloques de `bloquesAbiertosPorDefecto(rol)`: comprador y gerente → Compras; planner → Planificación; admin → Compras y Planificación. General no se pliega nunca.
- **Al navegar** (cambio de `pathname`, o de `pestana` en curvas): si el bloque de la ruta activa está plegado, se despliega y ese estado se guarda. Plegar a mano el bloque donde uno está se permite; queda plegado hasta la próxima navegación a una ruta de ese bloque. Una ruta con `bloqueDeRuta = null` no despliega nada.
- **Plegado mostrando el conteo:** el título de un bloque plegado lleva al lado, en gris, cuántas entradas tiene («Maestros · 8»), para que se sepa que hay algo dentro.
- **Persistencia: `localStorage`, por usuario y navegador**, sin servidor:
  - clave `vector2.menu.bloques.v1.<perfil.id>`; valor JSON `{ "compras": true, "planificacion": false, … }` (`true` = abierto). Con el id del perfil en la clave, dos personas que comparten navegador no se pisan, y un cambio de sesión sin recarga lee la clave del nuevo perfil;
  - lectura **en un efecto tras montar**, como el login: el primer pintado usa el estado por defecto del rol, sin desajuste de hidratación;
  - **invariante: nunca se escribe antes de haber leído.** El efecto que abre el bloque activo se aplica sobre lo leído, no sobre el defecto; si escribiera antes, pisaría lo guardado en cada carga completa;
  - parpadeo aceptado: en cada **carga completa** de la página (no en la navegación interna, que no vuelve a montar el menú), quien tenga un estado distinto del defecto ve un instante el del rol;
  - todo acceso va en `try/catch`: si `localStorage` no existe, está bloqueado (modo privado), lleno o devuelve basura, el menú funciona con el estado por defecto y no avisa;
  - lectura tolerante (`leerPlegado`): JSON roto → `{}`; claves que no son bloques plegables o valores no booleanos → se ignoran; la `v1` permite cambiar el formato sin leer uno viejo;
  - se escribe solo al plegar o desplegar (a mano o al navegar); nunca se borra;
  - no guarda datos de negocio ni nada sensible: solo qué bloques están abiertos.
- Celular: el mismo menú y el mismo estado dentro del cajón; abrir el cajón no cambia nada.

### 5.4 Accesibilidad del menú

- El título de cada bloque plegable es un `<button type="button">` **sin envolver en un encabezado**, con `aria-expanded` y `aria-controls` apuntando a la lista del bloque (`id="menu-bloque-<bloque>"`). Así el menú no mete cinco `<h2>` antes del `<h1>` de cada página en la lista de encabezados del lector de pantalla; el `<nav aria-label="Menú principal">` ya da la referencia.
- El texto del título va en un `<span id="menu-titulo-<bloque>">`; el chevrón «▸/▾» es `aria-hidden`; el conteo del bloque plegado es texto visible dentro del botón.
- Lista plegada con el atributo `hidden`: ni el teclado ni el lector de pantalla entran en lo que no se ve.
- Teclado: Tab recorre títulos y entradas visibles; Enter y Espacio pliegan y despliegan (botón nativo); sin flechas (no es un menú de aplicación). Esc sigue cerrando el cajón en el celular (tanda 1).
- Foco visible en los títulos (`focus-visible:outline-2 … outline-marca`, como las entradas) y 44 px en táctil (`tactil:min-h-11`, decisión 357).
- Subtítulos de grupo («Decidir», «Consulta»…) como texto rotulado (`<p>` con `id`), y cada `<ul>` de grupo con `aria-labelledby` hacia él (o hacia el `<span>` del título del bloque si el bloque no tiene subtítulos).
- `aria-current="page"` en la entrada activa, como hoy; `<nav aria-label="Menú principal">` sin cambios.

### 5.5 Accesibilidad de las barras de filtros

- Chips: los de hoy (`Chips`, `aria-pressed`), con «Mis…» primero.
- «Más filtros (n)»: botón con `aria-expanded` y `aria-controls`; su nombre accesible incluye el número («Más filtros, 3 aplicados»).
- «?» del viaje activo: botón con `aria-label="Qué es el viaje activo"`, `aria-expanded` y `aria-controls`.
- Etiquetas: botones con `aria-label` «Quitar filtro …»; el foco no se pierde al quitar (§4.3).
- El conteo «N de M» sigue en `aria-live="polite"`. Los avisos de filtros quitados (§3.1.3 y §3.1.4) y el texto de los meses (§3.2.1) usan `Alert tono="info"`, que ya no es `role="alert"` (tanda 1).

## 6. Reglas de negocio (cada una con su prueba en vitest)

1. **R-1 Lectura del contrato.** `leerFiltrosCompartidos`:
   - `mio` solo acepta `1` y `0`; ids, solo UUID;
   - ida y vuelta con `escribirFiltrosCompartidos` estable;
   - con los valores por defecto no se escribe nada;
   - `mio` no se escribe si la pantalla no ofrece el alcance.
2. **R-2 Compatibilidad de Huecos.**
   - `alcance=mias|todas` se traduce a `mio`; con los dos, manda `mio`.
   - Un nombre conocido se cambia por su id; uno desconocido se descarta con aviso.
   - La consulta resultante ya no lleva nombres ni `alcance`.
   - Con el catálogo `null`, no se resuelve ni se reescribe nada.
3. **R-3 Regla de inicio.** Tabla de verdad de `alcanceInicial` y `necesitaCombinaciones` para los cuatro roles × combinaciones (0, 2) × `mio` (`1`, `0`, ausente):
   - admin y planner nunca ofrecen alcance, aunque llegue `mio=1`;
   - comprador y gerente con combinaciones abren en «mias» sin `mio`;
   - sin combinaciones, «todas».
4. **R-4 Qué viaja.**
   - Cada fila de la tabla de §3.2, incluida la traducción `estado` ↔ `solo` (`quiebre` → `falta`).
   - La agrupación no va al Registro, y Conciliación no lleva su `solo`.
   - Propiedad sobre una consulta con todos los parámetros a la vez: **ningún** parámetro de la lista «nunca» aparece en el destino.
   - §3.2.1: con `meses` de Huecos distinto de `meses_tarjeta`, `falta` y `exceso` no viajan y `por_confirmar` sí; con `meses` igual o ausente, viajan los tres.
5. **R-5 Menú que lleva filtros.** `hrefConFiltros`:
   - solo añade filtros entre `/compras`, `/compras/flujo` y `/compras/registro`, y nunca `estado`/`solo`;
   - hacia la pantalla actual, desde otra ruta o hacia otra entrada, devuelve `hrefDe(link)` tal cual;
   - con valores inválidos en la URL (un `genero` que no es UUID, `mio=2`, texto con `&` o `/`), no los copia;
   - `esActivo` da lo mismo con o sin filtros.
6. **R-6 Normalización.**
   - `normalizarCascada` con catálogo `null` devuelve lo mismo, sin quitados y con `cambio = false`.
   - Un UUID bien formado ausente del catálogo **se conserva**, en las tres pantallas.
   - Con `cascada` y el catálogo leído, una línea fuera de la cascada se quita y se informa; sin `cascada` (Huecos), no.
   - Un mundo nunca se quita por el género.
   - Los ids `null` del catálogo de Huecos nunca coinciden con un filtro.
7. **R-7 Conteos globales.** Los cinco enlaces con `viaje=todos` del §0 llevan `mio=0` (prueba sobre sus funciones constructoras) y, con un comprador con GM, abren mostrando lo mismo que sin «Mis…».
8. **R-8 «Quitar filtros».**
   - En las tres pantallas de Compras no toca el alcance, el orden, las columnas, la pestaña, el viaje (activo, un id en la URL o `viaje=todos`) ni los meses.
   - `hayFiltrosAparteDelAlcance` es falso si solo cambió el alcance.
   - El de Viajes y embarques sigue soltando `mio`: se prueba que no cambió.
9. **R-9 Registro.**
   - «Mis compras» deja solo `mia = true`, y los chips de etapa cuentan después del alcance.
   - «Por aprobar por mí» cuenta y filtra sin alcance, con el rótulo «, de todas» solo cuando el alcance efectivo es «mias».
   - El Excel recibe lo visible y está deshabilitado mientras `necesitaCombinaciones` espera.
   - `n` de «Más filtros» cuenta según §4.3 (Entrega desde y hasta, una).
   - El texto de cada etiqueta, y quitar una etiqueta quita solo ese filtro.
   - M del conteo es el total de la API.
   - `alcanceTrasCerrarDetalle` escribe `mio=0` solo si faltaba `mio`, el alcance era «mias» y la compra no es `mia`.
10. **R-10 Menú y guard.**
    - `puedeVerRuta` da exactamente lo mismo que en la `0.29.0 · M7 q` para la lista completa de rutas del menú (y una subruta de cada una) y los cuatro roles.
    - `/administracion/mesa-importar` sigue abierta al admin y cerrada al resto, **no** aparece en `menuDe` de nadie, y `bloqueDeRuta` da `null` para ella.
    - `menuDe` de cada rol coincide con la tabla de §5.2 (bloques, grupos, subtítulos y entradas en orden); el comprador no ve subtítulo en Maestros.
11. **R-11 Plegado.**
    - `bloquesAbiertosPorDefecto` por rol (§5.3).
    - `leerPlegado` con JSON roto, `null`, tipos equivocados y claves desconocidas.
    - `estadoMenu` abre el bloque activo sobre lo guardado.
    - Con un `localStorage` que lanza en `getItem` y `setItem`, el menú se pinta con el estado por defecto y plegar sigue funcionando en memoria.
    - Con un estado guardado distinto del defecto, el montaje **no llama a `setItem` antes de `getItem`** y lo guardado se conserva tras abrir el bloque activo.
12. **R-12 Render del menú.**
    - Cada bloque plegable tiene un botón con `aria-expanded` y `aria-controls` que apunta a una lista existente; plegado, la lista lleva `hidden`.
    - Los títulos de bloque no están dentro de un encabezado (`h1`–`h6`), y General no tiene botón.
    - La entrada activa lleva `aria-current`.
13. **R-13 «Mis…» primero.** Prueba de render o estática sobre los siete grupos de §4.5: la primera opción de cada grupo de alcance es la de «Mis…»; Por cerrar dice «Todos».
14. **R-14 Textos y confirmaciones.** Ningún «Limpiar filtros» en `src/`. Sobre el código sin comentarios de las carpetas de §4.6, ninguna coincidencia de `(?<![\w.])(window\.)?(confirm|prompt)\(`.
15. **R-15 API.**
    - `GET /api/responsables/mias`, con guards reales: `401` sin sesión.
    - Un comprador recibe solo sus parejas **activas** (con una fila inactiva propia en el doble, no sale), nunca las de otro, y sin duplicados.
    - Admin y planner reciben `[]` sin consulta a la base (espía sobre el cliente).
    - Figura en el analizador de guards.
    - `useMisCombinaciones` con dos perfiles seguidos en la misma pestaña: el segundo no recibe lo guardado del primero.
    - `GET /api/flujo/huecos`: `ids.generos`, `ids.mundos` e `ids.lineas` tienen el mismo largo que sus nombres, el id de cada índice es el del nombre, y `null` donde el nombre es `"—"`.
16. **R-16 Sin permisos por URL.**
    - Prueba estática: ningún parámetro compartido (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) se lee en `src/lib/auth/` ni decide un botón de escritura.
    - En `GET /api/compras` y `GET /api/flujo`, un comprador con y sin `mio=1` nunca recibe filas que el rol no lea ya sin filtro.
17. **R-17 `volver` corto.** `acortarVolver` respeta `MAX_VOLVER` quitando en el orden de §3.2.2; lo que devuelve siempre pasa `RUTA_VOLVER`; si no cabe, `null`.
18. **R-18 Nada roto de antes.** Siguen en verde, ajustadas solo donde esta ficha cambia el comportamiento a propósito:
    - `tests/nav.test.ts` (los ocho maestros ahora en dos secciones);
    - `tests/mesa.nav-opcion-b.test.ts` (los tres títulos internos no cambian);
    - `tests/agrupadores.pantalla.estatico.test.ts:381`: la lista exacta de títulos de `NAV_SECTIONS` suma «Maestros · Configuración» después de «Maestros»;
    - `tests/auth.roles.gerente.test.ts:165-194` (el gerente ve «Maestros completos»: ahora en dos secciones);
    - `tests/ux.tanda1.test.ts`, `tests/compras.pantalla.vista.test.ts`, `tests/agrupadores.pantalla.vista.test.ts` y las de 08i (`volver`);
    - QA busca con `grep` cualquier otra prueba que lea `NAV_SECTIONS`, `alcance=` o los nombres de Huecos en la URL.

## 7. Seguridad

- **Los filtros de la URL nunca dan permisos.** Ninguno de los parámetros de §3.1 llega a un guard ni a un predicado de rol. Los que van al servidor solo recortan lo que el rol ya lee, y cada ruta los revalida con zod (UUID, catálogos cerrados). Conservar un UUID que no está entre las opciones (§3.1.4) solo produce una lista vacía.
- **El servidor sigue filtrando por rol como hoy.** Esta ficha no toca ninguna de estas reglas:
  - `requireUser` / `requirePlanner` / `requireAdmin` en cada handler;
  - la regla del borrador propio del comprador;
  - las llegadas del Flujo solo de sus GM para el comprador (297, presentación);
  - el botón de decidir en M14, solo para el admin.
- **La ruta nueva** solo devuelve las combinaciones activas de quien llama: filtra por `perfil.id` de la sesión, nunca por un parámetro, con `requireUser` y `supabaseAdmin()` desde el handler, como manda CLAUDE.md. No expone nombres ni datos de otros.
- **La caché del cliente** se indexa por perfil: un cambio de sesión en la misma pestaña no hereda las combinaciones del anterior. Aun sin esto no se filtrarían datos de otro, solo se presentaría mal la lista.
- **El menú no es seguridad.** Sacar «Migración del prototipo» del menú no la abre ni la cierra a nadie: el guard de pantalla sigue saliendo de `NAV_SECTIONS` y la API sigue con `requireAdmin`.
- **Sin redirecciones abiertas.** Los enlaces que llevan filtros se arman solo hacia tres rutas internas fijas y con valores ya validados; `volver` mantiene su lista cerrada de 08i.
- **`localStorage`** guarda solo qué bloques del menú están abiertos, con el id del perfil en la clave (dato que la propia persona ya tiene); nada de negocio.
- Para el agente `seguridad` (sonnet), revisar:
  - que `mio=0` o la ausencia de `mio` no amplían nada para el comprador en ninguna API;
  - que la ruta nueva no acepta un `perfil_id` por query y filtra `activo`;
  - que ningún `href` construido con parámetros de la URL sale de las tres rutas ni copia texto sin validar.

## 8. Compatibilidad

- **08i (hueco → compra):** `hrefComprar` y el contexto `hueco_*` no cambian. «Volver al hueco» vuelve a Huecos o al Flujo con los filtros en la forma nueva (ids); los `volver` viejos por nombre siguen sirviendo gracias a §3.1.3. `acortarVolver` evita perder el `volver` cuando el Flujo trae muchos parámetros.
- **08h (etapas):** los chips de etapa, «Sin aprobación» y «Por aprobar por mí» se conservan. Los enlaces de aprobación suman `mio=0`, y «Por aprobar por mí» ignora el alcance (§4.2).
- **00b (gerente):** el gerente con GM se comporta como el comprador en «Mis…» (279) y conserva todo lo demás; Administración le muestra lo mismo que hoy.
- **07j (decisión 194):** los tres grupos de Planificación siguen, con su contenido, su orden y sus títulos internos; cambia cómo se pintan (un título «Planificación» con tres subtítulos cortos). Ver la 414 y la pregunta 10.
- **Enlaces externos guardados** a `/compras/flujo?mio=1&genero=<id>` o `/compras/registro?…` siguen funcionando igual; los de Huecos por nombre, por la compatibilidad.
- **Viajes y embarques:** solo cambia el orden de los chips de Por cerrar; su «Quitar filtros» y su regla de «Mis…» quedan como están.

## 9. Plan de construcción por tareas

Ya pasó la revisión independiente del `arquitecto-revisor` (opus), como pide CLAUDE.md para fichas grandes (§15). Sin `datos`: no hay migración.

**Dos bloques, una publicación** (decisión 419). Primero el **bloque A** (menú y textos), que no depende del contrato de filtros. Después de una puerta de QA, el **bloque B** (filtros que viajan, ruta nueva y Registro compacto). Se publica una sola vez, como `0.30.0 · UX 3`, con el hito AJ en dos partes (AJ-A menú, AJ-B filtros). Si Javier quiere el menú antes, el bloque A se puede publicar solo como parche al cerrar T3 (pregunta 13). La ficha no cambia; solo cambian la versión y el corte del hito.

T5 es puro y no toca los archivos del bloque A, así que puede empezar en paralelo con T1. Sus commits se integran cuando T3 dé el visto bueno.

| Tarea | Bloque | Agente | Qué entra | Prueba | Depende de |
|---|---|---|---|---|---|
| **T1** | A | `frontend` | Menú: modelo de §5.1 en `nav.ts` (`bloque`, `subtitulo`, `enMenu`, `BLOQUES_MENU`, «Maestros · Configuración»), `menuDe`, `bloqueDeRuta`, `bloquesAbiertosPorDefecto`, `estadoMenu`, `leerPlegado`. Sidebar con plegado y `localStorage` (§5.3), accesibilidad (§5.4) y enlace a la migración en la Mesa › Láminas. Ajuste de `tests/nav.test.ts`, `tests/agrupadores.pantalla.estatico.test.ts`, `tests/auth.roles.gerente.test.ts` y de las que cuentan entradas | R-10, R-11, R-12 y la parte de menú de R-18 | — |
| **T2** | A | `frontend` | Arreglo 12 fuera de las tres pantallas: Por cerrar «Mis embarques · Todos», Responsables «Mis combinaciones» primero y los siete «Limpiar filtros» → «Quitar filtros» con sus comentarios. Prueba estática del arreglo 11 | R-13 (Huecos, Embarques, Viajes, Por cerrar, Responsables) y R-14 | — |
| **T3** | A | `qa` | Puerta del bloque A: los cuatro roles con A, P, G, C1 y C3 contra §5.2 y los pasos 1 a 6 de AJ; R-10 contra la `0.29.0` | Informe de QA apto | T1, T2 |
| **T4** | B | `backend` | `GET /api/responsables/mias` (`activo = true`, `[]` sin consulta para quien no puede tener GM) con su prueba de guard y su entrada en `tests/api.guards.analizador.ts`. `ids` aditivos (con `null`) en el catálogo de `GET /api/flujo/huecos` (`tipos-api.ts` y servicio). Hook `useMisCombinaciones` con caché por perfil | R-15 y la parte de servidor de R-16 | T3 |
| **T5** | B | `frontend` | `src/components/compras/filtros-compartidos.ts` completo (§3.3) con sus pruebas puras. `vista-huecos.ts`, `vista-flujo.ts` y `vista-compras.ts` delegan en él (`ParametrosHuecos.mio`, `ParametrosFlujo.mio` de tres estados), sin cambiar todavía ninguna pantalla | R-1 a R-6, R-8 (funciones), R-17 y la parte estática de R-16 | — (se integra tras T3) |
| **T6** | B | `frontend` | Piezas de `barra-filtros.tsx` (§4.1), con la opción provisional de §3.1.4 | Render de las piezas (chips con «Mis…» primero, etiquetas con `aria-label`, «Quitar filtros» solo si hay algo) | T5 |
| **T7** | B | `frontend` | Huecos: ids y compatibilidad, catálogo con ids, normalización solo con catálogo leído, alcance solo si se ofrece, orden, «Flujo mensual» y «Ver flujo» con filtros y la regla de los meses (§3.2.1), `volver` corto. Flujo: `mio` de tres estados, espera a `useMisCombinaciones`, normalización con el árbol leído, orden «Mis líneas · Todas», botón «Huecos» | R-2, R-4 y R-6 integradas en las vistas; R-13 (Flujo) | T4, T6 |
| **T8** | B | `frontend` | Registro compacto (§4.3): «Mis compras» con su espera, «Por aprobar por mí» sin alcance, fila 2 con viaje activo compacto y «?», «Más filtros (n)», etiquetas, estado vacío, conteo, `alcanceTrasCerrarDetalle`, «Quitar filtros» que conserva el viaje. `mio=0` en los cinco enlaces globales | R-7, R-8 (Registro), R-9 y R-13 (Registro) | T4, T6 |
| **T9** | B | `frontend` | `hrefConFiltros` en el sidebar (solo compartidos, pantalla actual tal cual) | R-5 | T1, T5 |
| **T10** | — | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) | QA recorre los cuatro roles con C1, C3, G, P y A, los pasos 6 a 16 de AJ y la medida de 768 px; seguridad, los puntos de §7; pruebas integrales | Informes apto / sin críticos ni altos / VERDE | T7, T8, T9 |
| **T11** | — | `documentador` | PLAN (cabecera de versión), bloque «Estado» del informe de UX (A6, A8, M2 y el 12 resueltos), DECISIONES (404 a 420, o la siguiente libre), CHANGELOG, sección AJ del checklist (y la versión de AJ en la regla 5 de Cowork), `APP_VERSION = "0.30.0 · UX 3"` | — | T10 |

`npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` antes de cada commit.

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **404 · Un contrato de URL común para los filtros de producto de Compras: `mio`, `genero`, `mundo`, `linea` y `agrupacion`, por id, leídos y escritos con un solo módulo (`filtros-compartidos.ts`).** Huecos pasa de nombres a ids y conserva por una versión la lectura de los nombres y de `alcance`. *Por qué:* con nombres e ids mezclados los filtros no podían viajar, y un nombre no es una clave (puede cambiar o repetirse). *Descartado:* renombrar también `estado` y `solo` a un solo nombre (rompe enlaces vivos y el `solo` de Conciliación, sin ganancia para la persona).
- **405 · Un UUID bien formado nunca se borra por no estar entre las opciones de la pantalla, y la normalización corre solo con el catálogo leído con éxito.** El id se aplica, la lista sale vacía y el selector lo muestra como «(sin filas en esta pantalla)». Solo se quita la línea fuera de cascada en Flujo y Registro, que tienen el árbol completo. *Por qué:* cada pantalla conoce un catálogo distinto (Huecos solo lo que tiene tarjetas), así que «no está aquí» no es «no existe». Normalizar con el catálogo vacío inicial, o tras un error, borraría todos los filtros en cada carga lenta. *Descartado:* descartar con aviso «ya no existe» (mensaje falso y filtro perdido al volver) y pedir el árbol completo en Huecos.
- **406 · `mio` de tres estados (`1`, `0`, ausente) y una regla de inicio única, `alcanceInicial`: «Mis…» para comprador o gerente con GM asignados, en Huecos, Flujo (nuevo) y Registro (nuevo).** A quien no puede tener GM, o no tiene, no se le pintan los chips de alcance. Viajes y embarques conserva su regla propia (responsable del agrupador). *Por qué:* es la 279 llevada a las tres pantallas, y unos chips que para admin y planner siempre dan vacío solo confunden. *Descartado:* abrir siempre en «Todas» (contradice la 279) y mezclar «mis GM» con «mis embarques».
- **407 · «Mis compras» = compras con alguna línea en mis género-mundo (`mia`), filtrado en el navegador; al cerrar el detalle de una compra que no es mía, la lista pasa a «Todas».** *Por qué:* `mia` es lo que ya calcula el servidor y lo que significa «Mis líneas» en Huecos y el Flujo. En el navegador, los chips de etapa cuentan sobre lo que se ve y el Excel exporta lo mismo. Pasar a «Todas» al cerrar evita que quien llegó por un `?compra=` de un correo caiga en una lista sin esa compra. *Descartado:* `mio=1` al servidor (otra lectura por cada clic y chips que no cuadran con la lista cacheada), sumar las creadas por uno (necesita el id del creador en la API; queda como pregunta) y añadir `mio=0` a todos los enlaces `?compra=` (muchos constructores para el mismo efecto).
- **408 · El chip «Por aprobar por mí» ignora el alcance: cuenta y filtra siempre sobre todas las compras, con «, de todas» en el rótulo mientras el alcance efectivo es «Mis compras».** *Por qué:* sale de la designación como aprobador, no del GM. Un gerente con GM designado JPA vería menos de las que le esperan, y no cuadraría con Inicio. *Descartado:* contar sobre la lista con alcance (cuenta de menos sin aviso) y quitar «Mis compras» al elegir el chip (cambia el alcance sin pedirlo).
- **409 · Ruta nueva de solo lectura `GET /api/responsables/mias`** (`requireUser`, solo las propias y activas, `[]` sin consulta para quien no puede tener GM), con un hook que la guarda en memoria indexada por perfil y que, si falla, abre en «Todas». *Por qué:* el Flujo debe saber si abrir en «Mis…» antes de pedir su lectura más pesada. El Registro la usa también para no depender del cálculo del flujo, y así «Mis…» tiene una sola fuente, con la misma condición `activo` que el flujo. *Descartado:* leer la matriz completa de `GET /api/responsables` (pesada y con datos que no hacen falta), un `mio=auto` en cuatro APIs (cuatro contratos tocados para lo mismo), leer en el layout del servidor (los datos van por route handlers, CLAUDE.md) y una caché por pestaña sin perfil (un cambio de sesión sin recarga heredaba lo del anterior).
- **410 · El catálogo de `GET /api/flujo/huecos` suma los ids de género, mundo y línea, en arreglos paralelos, con `null` para los nodos sin nombre.** *Por qué:* Huecos filtra en el navegador y necesita los ids para el contrato común sin pedir el árbol entero. *Descartado:* cargar el árbol en Huecos (una lectura más en la pantalla pensada para el celular).
- **411 · Los filtros viajan entre Huecos, Flujo y Registro por los botones de cabecera, «Ver flujo» de la tarjeta, «Volver al hueco» y los enlaces del menú**, según la tabla de §3.2. Agrupación y señal (`estado`/`solo`) solo entre Huecos y Flujo, y la señal solo por los botones de la pantalla y solo si Huecos mide con los meses de Parámetros. El menú lleva solo los compartidos ya validados, y la entrada de la pantalla actual va sin filtros. Los enlaces que deben cuadrar con un conteo global llevan `mio=0`. *Por qué:* el paso más común entre pantallas es el menú; sin él, el arreglo cubriría la mitad del recorrido. «Falta» a 12 meses en Huecos no es «Falta» en el Flujo, que mide a `meses_tarjeta`. *Descartado:* recordar los últimos filtros en el navegador (invisible y sorprendente al volver días después), llevar cualquier parámetro (el detalle abierto o el texto buscado no tienen sentido en otra pantalla) y llevar `meses` al Flujo (sin control ni rótulo allí; pregunta 12).
- **412 · «Quitar filtros» es el único texto y, en Huecos, Flujo y Registro, no toca el alcance, el orden, las columnas, la pestaña, el viaje (también `viaje=todos`) ni los meses.** Viajes y embarques conserva su comportamiento (suelta también «Mis…»). *Por qué:* el alcance tiene su control siempre visible y es «de quién», no un recorte; tocarlo con «Quitar» añadía o cambiaba un filtro sin pedirlo. El viaje tiene su propio selector y su «Volver al viaje activo». Viajes y embarques no entra en la barra común en esta tanda. *Descartado:* que vuelva al alcance por defecto (para el comprador, «Quitar» agregaría «Mis…») y cambiar ahora también Viajes y embarques (amplía el alcance sin pedido).
- **413 · Registro de compras compacto:** a la vista, alcance, chips de etapa, Buscar, Proveedor y Viaje activo (con su explicación en un «?»); el resto en «Más filtros (n)», plegado y sin recordar, con etiquetas «×» de lo aplicado encima de la tabla. *Por qué:* M2; las etiquetas explican por qué la lista muestra menos compras que el total. *Descartado:* recordar «Más filtros» abierto (las etiquetas ya muestran lo aplicado) y un componente `Ayuda` del kit ahora (es de la tanda 4; el «?» local se reemplaza entonces).
- **414 · Menú en bloques plegables con subtítulos, con el mismo orden de bloques para todos los roles (Inicio, Compras, Planificación, Maestros, Administración, el de Javier del 2026-11-02); por rol cambia solo qué abre por defecto.** **Modifica la presentación de la 194, sujeta a la pregunta 10:** los tres grupos de la opción B siguen con el mismo contenido, orden, rol y título interno, pero se pintan bajo un solo título «Planificación» con los subtítulos «Decidir», «Proyección» y «Datos». «Crecimiento por género y mundo» y «Curvas de estacionalidad» siguen en grupos distintos. Los títulos de bloque son botones sin encabezado. *Por qué:* el informe (A6) pedía títulos más cortos y menos lectura; reordenar los bloques por rol rompería el orden fijado por Javier y la memoria de dónde está cada cosa. *Descartado:* menús distintos por rol con otro orden, un buscador (fuera de alcance) y títulos de bloque como `<h2>` (cinco encabezados antes del `<h1>` de cada página).
- **415 · Maestros se parte en «Consulta» (Árbol, Responsables, Precios objetivo; todos los roles) y «Configuración» (las cinco de admin, planner y gerente); Proveedores queda en Compras.** *Por qué:* separa lo que se mira a diario de lo que se configura de vez en cuando; Proveedores lo usa el comprador al registrar, junto a sus pantallas. *Descartado:* mover Proveedores a Maestros (aleja al comprador de una pantalla de su recorrido diario).
- **416 · «Migración del prototipo» sale del menú pero no del guard (`enMenu: false`), se abre desde la Mesa, pestaña Láminas, solo para el admin, y abrirla no despliega ningún bloque (`bloqueDeRuta = null`).** *Por qué:* es de una sola vez y su sitio natural es el recorrido «crear láminas → importar decisiones» de la mesa; sacarla de `NAV_SECTIONS` la cerraría también por URL. *Descartado:* un enlace en Motor de IA (no tiene relación) y una lista de rutas aparte del menú (dos fuentes de verdad del guard).
- **417 · El plegado se guarda en `localStorage` por usuario y navegador (`vector2.menu.bloques.v1.<perfil.id>`), leído tras montar, nunca escrito antes de leer y siempre en `try/catch`; el bloque de la ruta actual se abre al navegar.** *Por qué:* «recuerdan su estado por usuario» sin tabla ni ruta nueva. Si el navegador no deja guardar, el menú funciona igual con el defecto del rol. El parpadeo solo ocurre en cargas completas y solo para quien cambió su menú. *Descartado:* guardarlo en la base (una tabla y una ruta para una preferencia de pantalla), no recordarlo (obliga a plegar en cada visita) y una cookie leída en el layout del servidor, como `COOKIE_VIAJE_ACTIVO`. La cookie evitaría el parpadeo, pero viaja en cada petición, incluidas las de la API, y obliga a escribirla desde el cliente con su propio formato por perfil, para una preferencia que solo afecta al menú.
- **418 · «Mis…» va primero en todos los grupos de alcance de la app** (Huecos, Flujo, Registro, Embarques, Viajes, Por cerrar y Responsables), con «Todos» o «Todas» según lo que se cuente. *Por qué:* arreglo 12; el mismo control en el mismo sitio.
- **419 · La tanda se construye en dos bloques con una puerta de QA entre ambos (A: menú y textos; B: filtros, ruta y Registro) y se publica una sola vez.** *Por qué:* el bloque A no depende del contrato de filtros, y validarlo antes aísla el riesgo del bloque B. Se publica una vez para no pagar dos ciclos de seguridad, pruebas integrales y documentación por una misma tanda. *Descartado:* una sola tanda sin corte (mezcla el riesgo bajo del menú con el de los filtros) y dos publicaciones por defecto (queda como pregunta 13: si Javier quiere el menú antes, el bloque A sale solo como parche).
- **420 · La tanda toma la versión `0.30.0 · UX 3`** (etiqueta de la 362). Es menor porque suma una ruta (PLAN §5); la `0.29.0` la tomó M7 q. Si se publica antes otra versión, toma la siguiente menor libre con la misma etiqueta; sin ruta nueva (preguntas 3 y 4 en «no»), sería el parche `0.29.1 · UX 3`. Commits `UX:`. Hito en la sección AJ del checklist.

## 11. Preguntas para Javier (con el valor por defecto con que se construye mientras no conteste)

Las marcadas **[cambia el diseño]** obligan a rehacer parte de la ficha o de las tareas si la respuesta es distinta del defecto. Las demás cambian un valor, un texto o una regla acotada, y se ajustan sin rediseñar.

1. **¿Qué bloques del menú abren por defecto la primera vez?** *Por defecto:* comprador y gerente de compras, Compras; planner, Planificación; admin, Compras y Planificación. Después, cada uno queda como lo dejó, y el bloque de la pantalla en que estás siempre se abre. *(Solo cambia `bloquesAbiertosPorDefecto` y R-11.)*
2. **Estando en Huecos, Flujo o Registro de compras, ¿los enlaces del menú hacia las otras dos pantallas llevan los filtros puestos (género, mundo, línea, agrupación entre Huecos y Flujo, «Mis…»)?** *Por defecto: sí* (la entrada de la pantalla donde estás abre limpia). **[cambia el diseño]** Si prefieres que el menú abra siempre limpio, desaparece T9, los filtros viajan solo con los botones de cada pantalla («Flujo mensual», «Huecos», «Ver flujo») y se suma un botón «Compras de estos filtros» en Huecos y en el Flujo.
3. **¿El Flujo mensual abre en «Mis líneas» para el comprador y el gerente con GM asignados, como ya hace Huecos?** *Por defecto: sí*, con «Todas» a un clic (es lo que respondiste para el gerente en 00b, pregunta 4). **[cambia el diseño]** Si no, el Flujo abre en «Todas», no espera a nadie y, junto con la 4, la ruta nueva deja de ser necesaria (el Registro usaría el `mis_combinaciones` de `useHuecos(1)`) y la versión sería un parche.
4. **Para abrir el Flujo en «Mis líneas» sin calcularlo dos veces hace falta una ruta nueva pequeña (solo lee tus propias combinaciones). ¿Te parece bien, aunque eso suba la versión menor en vez de un parche?** *Por defecto: sí.* **[cambia el diseño]** Si no, el Flujo seguiría abriendo en «Todas», T4 se reduce a los ids del catálogo y la tanda iría como parche `0.29.1 · UX 3`.
5. **«Mis compras» en el Registro, ¿son las compras con alguna línea en tus género-mundo, o también las que registraste tú aunque sean de otro género-mundo?** *Por defecto: solo las de tus género-mundo*, igual que «Mis líneas». **[cambia el diseño]** Sumar las tuyas pide un dato más en la API de compras (el creador); lo haríamos en otra entrega.
6. **¿Dónde dejamos «Migración del prototipo (una vez)» al sacarla del menú?** *Por defecto:* un enlace en la Mesa de decisión anual, pestaña Láminas, al lado de «Crear láminas desde Vector2», solo para el admin. *(Solo cambia dónde va el enlace.)*
7. **«Quitar filtros», ¿deja como está la elección «Mis… / Todas» y el viaje?** *Por defecto: sí*: quita género, mundo, línea, estado y demás, pero no cambia de quién son las filas que ves ni el viaje. Hoy, en Huecos también suelta «Mis…», y en el Registro suelta «todos los viajes». Viajes y embarques no cambia. *(Cambia una regla acotada, R-8.)*
8. **En el Registro de compras compacto, ¿qué queda a la vista sin abrir «Más filtros»?** *Por defecto:* «Mis compras / Todas», los chips de etapa, Buscar, Proveedor y Viaje activo. «Por confirmar», «Con hitos vencidos» y «Sin aprobación» pasan a «Más filtros» y, si están puestos, se ven como etiquetas encima de la tabla. *(Solo cambia qué campo va en qué fila.)*
9. **¿Partimos Maestros en «Consulta» (Árbol, Responsables, Precios objetivo) y «Configuración» (marcas, estacionalidad, revisión, tiendas, intercompany), con Proveedores en Compras?** *Por defecto: sí.* *(Si no, Maestros queda en una sección y se quita «Maestros · Configuración»; se ajustan R-10 y R-18, sin rediseño.)*
10. **Planificación: ¿la mostramos bajo un solo título «Planificación» con los subtítulos «Decidir», «Proyección» y «Datos»?** Toca la presentación de tu respuesta [D1] de 07j (decisión 194): los tres grupos siguen iguales por dentro. «Crecimiento por género y mundo» (en Proyección) y «Curvas de estacionalidad» (en Datos) siguen separados aunque sean la misma pantalla con distinta pestaña. *Por defecto: sí, un título con tres subtítulos, y Crecimiento y Curvas separados como están.* *(Si no, Planificación queda como tres bloques plegables con sus títulos largos; cambia la tabla de §5.2 y la 414, no el modelo. Juntar Crecimiento y Curvas sería otra entrega.)*
11. **En el Registro, ¿«Por aprobar por mí» muestra todas las que esperan tu aprobación aunque tengas «Mis compras» puesto?** *Por defecto: sí*, con «, de todas» en el rótulo, para que cuadre con Inicio. *(Cambia una regla acotada, R-9.)*
12. **Si en Huecos miras otro número de meses que el de Parámetros (por ejemplo 12 en vez de 6), al pasar al Flujo ¿avisamos y no llevamos «Falta» y «Exceso», o hacemos que el Flujo mida con esos mismos meses?** *Por defecto: avisar y no llevarlos.* **[cambia el diseño]** Medir con los mismos meses suma `meses` como parámetro del Flujo, con un control o rótulo visible y su efecto en el saldo de la lista.
13. **¿Publicamos el menú antes, como parche, y los filtros después?** *Por defecto: no*: se construye en dos bloques con una revisión de QA en medio, pero se publica una sola vez como `0.30.0 · UX 3`. *(Si sí, el bloque A sale como `0.29.1 · UX 3a` al cerrar T3 y el hito AJ se parte en dos visitas; la ficha no cambia.)*

## 12. Fuera de alcance

- **Buscador en el menú** y menús con otro orden por rol.
- **Renombrar «Huecos»** a «Huecos por comprar» (la tanda 1 ya eligió qué renombrar; «huecos» es como lo dice el equipo).
- **Viajes y embarques en la barra común**: solo se alinea el orden de sus chips, y su «Quitar filtros» sigue soltando «Mis…».
- **Filtro por agrupación de marca en el Registro.**
- **`meses` como parámetro del Flujo** (pregunta 12).
- **Juntar «Crecimiento por género y mundo» y «Curvas de estacionalidad»** en el menú (pregunta 10).
- **Recordar filtros entre visitas** fuera de la URL.
- **Caché de catálogos** (M10), **componente `Ayuda`** del kit, **resto de los `confirm()`** y **flechas del teclado en `Tabs` y `SelectMultiple`** (tanda 4).
- **Inicio como tablero por rol** (M1), **pestañas de Maestros en la URL** (B5) y **tarjetas de Compras en el celular** (M11) (tanda 5).
- **Unificar las barras de filtros de Planificación** (Mesa, Seguimiento, Dirección, Proyección): solo cambia el texto a «Quitar filtros».
- **«Mis compras» que sume las creadas por uno** (pregunta 5).
- **Retirar la compatibilidad de Huecos por nombre**: en la versión siguiente a esta.

## 13. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un enlace que debe cuadrar con un conteo global abre en «Mis compras» y muestra menos | R-7 sobre los cinco constructores con `viaje=todos`; «Por aprobar por mí» sin alcance (R-9); QA busca otros enlaces al Registro con `grep` antes de cerrar |
| La normalización borra los filtros en una carga lenta o tras un error | Solo corre con el catálogo leído con éxito (§3.1.4, R-6 con catálogo `null`) |
| Un filtro válido que viene de otra pantalla se pierde porque Huecos no lo tiene en su catálogo | Los UUID bien formados se conservan siempre (§3.1.4, R-6) |
| «Falta» cambia de significado al pasar de Huecos al Flujo | La señal no viaja si los meses no coinciden, con aviso (§3.2.1, R-4) |
| El Flujo tarda más en abrir para el comprador por esperar sus combinaciones | La ruta nueva lee una tabla pequeña por `perfil_id`; el resultado queda en memoria; admin y planner no esperan nada |
| Un cambio de sesión sin recarga hereda las combinaciones del usuario anterior | Caché indexada por `perfil.id` (R-15) |
| Ajustar `nav.ts` cambia sin querer qué ruta puede abrir un rol | R-10 compara `puedeVerRuta` ruta por ruta con la `0.29.0` para los cuatro roles |
| La lectura de `localStorage` provoca un desajuste de hidratación o pisa lo guardado | Se lee en un efecto tras montar y nunca se escribe antes de leer (R-11) |
| `volver` de 08i se pierde con URLs largas del Flujo | `acortarVolver` (R-17) |
| Enlaces viejos de Huecos por nombre dejan de filtrar | Compatibilidad de §3.1.3 durante esta versión y la siguiente (R-2) |
| Muchas pruebas leen el menú y fallan por el cambio de secciones | Los `title` internos se conservan; solo cambia la sección de los cinco maestros de configuración, y T1 ajusta a propósito las pruebas listadas en R-18 |
| El alcance de la tanda es grande | Dos bloques con puerta de QA (419); el bloque A no depende del B |

## 14. Criterios de aceptación / hito de prueba

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (R-1 a R-18) y `npm run build` en verde; QA apto en T3 y en T10; seguridad sin críticos ni altos; `pruebas` en VERDE.

Con Javier, la sección siguiente.

### Sección AJ del checklist (para `docs/pruebas/cowork-checklist.md`)

> **AJ. Tanda 3 de UX: filtros que viajan en Compras y menú por rol** (hito de `0.30.0 · UX 3`, ficha `docs/modulos/ux3-filtros-y-menu.md`, §14)
>
> Contexto: los filtros de Huecos, Flujo y Registro de compras son los mismos y te acompañan de una pantalla a otra. El Registro muestra lo esencial y guarda el resto en «Más filtros». El menú se pliega por bloques. Sin migración. **Solo lectura.**
>
> **Prerrequisitos.** La versión publicada; usuarios de prueba: comprador C1 responsable de una combinación género × mundo, comprador C3 sin combinaciones, gerente G con una combinación, planner P y tu admin A.
>
> **AJ-A. Menú**
>
> 1. **Menú del admin.** Entrando como A por primera vez en este navegador:
>    - Inicio sin título; Compras y Planificación abiertas; Maestros y Administración plegadas, con su número al lado.
>    - Planificación tiene los subtítulos «Decidir», «Proyección» y «Datos».
>    - No está «Migración del prototipo».
>    - Plegar Compras y recargar: sigue plegada.
> 2. **Menú del resto.**
>    - Como P: Planificación abierta, Compras plegada, sin Administración.
>    - Como G: Compras abierta, Planificación y Maestros plegadas, Administración con Usuarios y Aprobadores de compras.
>    - Como C1: Inicio, Compras abierta y Maestros plegado con Árbol, Responsables y Precios objetivo, sin subtítulo.
>    - Cerrar sesión como C1 y entrar como P en la misma pestaña: P ve su propio menú, no el de C1.
> 3. **Se abre donde estás.** Como A, con Maestros plegado, abrir por URL `/maestros/tiendas`: Maestros se despliega y «Tiendas y aperturas» queda marcada.
> 4. **Teclado.** Con Tab se llega a los títulos de bloque; Enter y Espacio los pliegan y despliegan; plegado, Tab salta sus entradas.
> 5. **Migración del prototipo.** Como A, en Mesa de decisión anual › Láminas está el enlace «Migración del prototipo (una vez)» y abre la pantalla de siempre, sin desplegar ningún bloque del menú. Como G o P, el enlace no está y la URL `/administracion/mesa-importar` los devuelve a Inicio.
> 6. **Mismo orden y mismo texto.** «Mis…» va primero en Huecos, Flujo, Registro, Viajes, Embarques, Por cerrar y Responsables. En Aprobación de dirección, Mesa, Seguimiento y Revisión de estacionalidad por línea el botón dice «Quitar filtros».
>
> **AJ-B. Filtros**
>
> 7. **Huecos → Flujo con filtros.** Como C1, Huecos abre en «Mis líneas» (primero a la izquierda). Elegir un género, un mundo y «Falta», sin tocar «Próximos meses». Pulsar «Flujo mensual»: el Flujo abre con «Mis líneas», ese género, ese mundo y «Mostrar solo: Falta». Volver con «Huecos»: los mismos filtros.
> 8. **Otros meses.** En Huecos, poner «Próximos meses» en un valor distinto del de Parámetros y «Falta»: junto a «Flujo mensual» aparece el aviso de que en el Flujo «Falta» se mide a N meses. Pulsarlo: el Flujo abre con género y mundo, pero sin «Mostrar solo: Falta».
> 9. **Por el menú.** Con filtros en el Flujo, pulsar «Registro de compras» en el menú: abre con «Mis compras», el género y el mundo (como etiquetas encima de la tabla). Pulsar «Viajes y embarques»: abre sin esos filtros. Pulsar «Flujo mensual» estando en el Flujo: abre limpio.
> 10. **Un filtro sin filas no se pierde.** En el Registro, elegir una línea que no tenga tarjetas en Huecos y pulsar «Huecos» en el menú: Huecos dice «Ninguna tarjeta con ese filtro» y el selector muestra «(sin filas en esta pantalla)», sin decir que el filtro no existe. Volver por el menú al Registro: la línea sigue puesta.
> 11. **Ver flujo y volver.** En Huecos filtrado, «Ver flujo» de una tarjeta abre la fila; «← Volver a la lista» vuelve a la lista del Flujo con los mismos filtros.
> 12. **Registro compacto.** Como A, en Registro de compras:
>     - Sobre la tabla solo hay los chips de etapa, Buscar, Proveedor, Viaje activo (con «?» que explica qué es) y «Más filtros».
>     - Abrir «Más filtros», elegir una marca y «Por confirmar», y plegar: el botón dice «Más filtros (2)» y encima de la tabla están «Marca: … ×» y «Por confirmar ×».
>     - La «×» de la marca la quita sola.
>     - La primera compra se ve sin bajar en una laptop.
> 13. **Mis compras.**
>     - Como C1, el Registro abre en «Mis compras» y solo muestra compras con líneas de su combinación; el conteo dice «… · solo mías». «Todas» muestra el resto.
>     - Como C3 y como A no aparecen esos chips.
>     - Como C1, abrir desde Viajes y embarques › Por cerrar una compra que no sea de su combinación y cerrar el detalle: la lista queda en «Todas» y la compra está.
>     - En la misma pestaña, cerrar sesión como C1 y entrar como C3: el Flujo y el Registro abren sin chips de alcance y muestran todo.
> 14. **Quitar filtros.** En cualquiera de las tres pantallas, con filtros puestos y «Mis…» elegido, «Quitar filtros» suelta todo menos «Mis…». En el Registro, además, conserva el orden de la tabla y el viaje, también si estaba «todos los viajes». En Viajes y embarques «Quitar filtros» funciona como antes.
> 15. **Enlace viejo.** Abrir un enlace guardado de Huecos con el género por nombre (p. ej. `/compras?genero=MUJER&alcance=todas`): abre filtrado y la URL pasa a la forma nueva.
> 16. **Por aprobar por mí** (solo si hay un aprobador designado con GM; hoy no lo hay, se anota «no aplica»). Con ese usuario, el chip del Registro muestra el mismo número que Inicio, con «, de todas».
>
> Además: el pie del menú muestra `0.30.0 · UX 3` y no hay errores en la consola. **Validación de negocio (Javier):** que el menú de cada rol abre lo que esa persona usa, y que pasar de Huecos al Flujo y al Registro ya no obliga a volver a filtrar.

## 15. Respuesta a la revisión (arquitecto-revisor, 2026-12-09)

La revisión no encontró nada bloqueante. Se incorporaron sus 8 puntos importantes y sus 14 menores. Ninguno se rechaza del todo; cinco se ajustan con otra forma de resolverlos, explicada abajo.

| Punto | Resultado | Dónde quedó | Nota |
|---|---|---|---|
| I-1 «Falta» con otros meses | Aceptado | §3.2.1, R-4, 411, pregunta 12, AJ paso 8 | Su propuesta mínima, con un ajuste: el aviso va en Huecos, junto a «Flujo mensual», porque el Flujo no sabe qué meses tenía Huecos. «Por confirmar» sí viaja, porque no depende de los meses. Además, el menú nunca lleva la señal: no conoce los meses |
| I-2 Catálogo parcial de Huecos | Aceptado y ampliado | §3.1.4, R-6, 405, AJ paso 10 | La regla vale para las tres pantallas, no solo para Huecos: un UUID bien formado no se borra nunca por no estar entre las opciones. La cascada solo se aplica donde hay árbol completo (Flujo y Registro) |
| I-3 Normalizar sin catálogo | Aceptado | §3.1.4, `normalizarCascada(f, null)`, R-2, R-6, 405 | — |
| I-4 `activo` y caché entre usuarios | Aceptado | §3.4.1, §7, R-15, 409, AJ paso 13 | — |
| I-5 «Por aprobar por mí» con «Mis compras» | Aceptado | §4.2, R-9, 408, pregunta 11 | Se elige que el chip ignore el alcance en conteo y filtro, con «, de todas» en el rótulo |
| I-6 Contradicción sobre Viajes y embarques | Aceptado (su primera opción) | §4.4, §8, §12, R-8, 412 | Viajes y embarques conserva su «Quitar filtros» |
| I-7 La 194 sin preguntar | Aceptado | Pregunta 10, §5.1, 414 | Con el defecto de un título con tres subtítulos, y Crecimiento y Curvas separados como están |
| I-8 Partir la tanda | **Ajustado** | §9, 419, pregunta 13 | Ver abajo |
| M-1 Espera en el Registro | Aceptado | §4.2, R-9, «Por qué» de §3.4.1 | Se corrige el «Por qué». El Registro sigue usando la ruta (una sola fuente, sin atarse al cálculo del flujo), aunque no le sea imprescindible |
| M-2 Plegado | Aceptado en el invariante y el parpadeo; **la cookie, descartada** | §5.3, R-11, 417 | Ver abajo |
| M-3 R-14 y el comentario | Aceptado | §4.6, R-14 | — |
| M-4 Pruebas que se rompen | Aceptado | R-18, T1 | — |
| M-5 Ids de nodos sin nombre | Aceptado | §3.1.4, §3.4.2, R-6, R-15, 410 | Se usa `null`, no `""` |
| M-6 `viaje=todos` | Aceptado | §4.4, R-8, 412, AJ paso 14 | Se conserva |
| M-7 Menú hacia la misma pantalla | Aceptado | §3.2.2 punto 4, R-5 | — |
| M-8 Vacío del Registro | Aceptado | §3.1.1, §4.2 | — |
| M-9 Conteo «N de M» | Aceptado | §4.2, R-9 | El texto es «· solo mías» |
| M-10 Enlaces `?compra=` | **Ajustado** | §3.2.2 punto 7, `alcanceTrasCerrarDetalle`, R-9, 407 | Ver abajo |
| M-11 Líneas al barrer | Aceptado (documentado) | §4.2 | — |
| M-12 Solo valores validados | Aceptado | §3.2.2 punto 4, R-5, §7 | — |
| M-13 `bloqueDeRuta` y la migración | Aceptado | §5.1, §5.3, R-10, 416 | Devuelve `null` |
| M-14 `<h2>` antes del `<h1>` | **Ajustado** | §5.4, R-12, 414 | Ver abajo |

**I-8, dos bloques y una publicación.** El orden que pide el revisor se adopta tal cual, con la puerta de QA que propone. Lo que no se adopta por defecto es publicar dos veces:

- La versión prevista de la tanda es `0.30.0 · UX 3`.
- Dos publicaciones duplicarían seguridad, pruebas integrales y documentación por una misma tanda.
- Lo que el revisor quería conseguir (aislar el riesgo de los filtros y que el menú se valide antes) ya lo da la puerta T3.
- Si Javier quiere ver el menú publicado antes, la pregunta 13 lo permite sin tocar la ficha.

**M-2, cookie para el plegado.** Se descarta porque la cookie viajaría en cada petición, incluidas las de la API, y habría que escribirla desde el cliente con un formato por perfil. Todo eso, para evitar un parpadeo que solo ocurre en cargas completas y solo a quien cambió su menú. Queda escrito en «Descartado» de la 417.

**M-10, enlaces `?compra=`.** El revisor lo daba por aceptable si se anotaba. Se resuelve en un solo sitio, al cerrar el detalle: la lista pasa a «Todas» si la compra no es mía. Así no hay que tocar todos los constructores de `?compra=`.

**M-14, títulos de bloque.** El revisor lo veía aceptable de las dos formas. Se eligen botones sin encabezado, para no poner cinco encabezados antes del `<h1>` de cada página. R-12 lo prueba.

**Lo que el revisor no pudo comprobar** queda a cargo de QA en T10:

- la medida de 768 px;
- `useSearchParams` del menú tras `replaceState` (el código actual ya depende de él);
- el caso del gerente, con un perfil `gerente_compras` de prueba, porque hoy no hay ninguno en la base.

## 16. Cambios respecto a la especificación (construcción, 2026-12-09)

Lo construido sigue la ficha salvo en estos puntos, sacados de los commits y de los informes de QA. Ninguno cambia un permiso ni una ruta.

- **Plegado del menú con `useSyncExternalStore`** (`src/components/layout/menu-plegado.ts`) en lugar de un efecto tras montar. La foto del servidor es `null`, así que el primer pintado y la hidratación usan el defecto del rol, como pedía §5.3, y el invariante «nunca se escribe antes de leer» se mantiene. En la puerta T3 se corrigió además la clave de navegación (`navegacionDelMenu`): la pestaña solo cuenta en las curvas; antes, plegar Planificación en la Mesa y pasar a Láminas la volvía a abrir.
- **`porNombre` es un registro por campo** (`Partial<Record<campo, string>>`) y no una lista, y la lectura suma `alcanceViejo`. Para resolver un nombre contra el catálogo hay que saber si era un género, un mundo o una línea.
- **Piezas extra en `barra-filtros.tsx`:** `SelectFiltroId` (selector por id con la opción provisional de §3.1.4), `ConteoFiltros` («N compras de M · solo mías») y `AvisosFiltros` (avisos con `Alert tono="info"`). `resolverUrlHuecos` y `resolverUrlFlujo` reciben `ofreceAlcance`: un planner que abre `?alcance=mias` ya no termina con `?mio=1` en la URL.
- **El Flujo también espera con `mio=1` en la URL**, no solo sin `mio`. Al servidor solo llega `mio=1` si la pantalla ofrece el alcance, y eso no se sabe hasta tener las combinaciones. `necesitaCombinaciones` quedó como dice §3.3; la condición extra vive en el panel del Flujo.
- **«, de todas» va dentro de la píldora del conteo** del chip «Por aprobar por mí» («7, de todas»). El rótulo completo de §4.2, «Por aprobar por mí (7, de todas)», queda en la ayuda del chip.
- **Foco y estados vacíos.** El «Quitar filtros» de los estados vacíos de Huecos, Flujo y Registro lleva el foco al primer control de la barra (`BotonQuitarFiltros` con `idBarra`). El vacío del Registro dice «Ninguna compra con esos filtros.» (o «… en el viaje activo.») y ofrece «Quitar filtros» si hay filtros aparte del alcance. En el Flujo, el valor «…» de un selector solo se ve mientras cargan el árbol o las agrupaciones; tras un error se muestra «(sin filas en esta pantalla)».
- **Compactación para 768 px de alto.** 12 px entre bloques, 8 px entre las filas de la barra y «Más columnas» con el tamaño nuevo **`xs`** del kit (24 px con ratón, el mínimo de WCAG 2.5.8; en táctil sigue en 44). El «?» y el error del viaje activo compacto salen de su celda, así «Más filtros» queda a la altura de los selectores y no salta al abrir el «?». La primera compra queda a 255 px en una pantalla de 1366 × 768 (tercio: 256), sin filtros; con `viaje=todos` o con el aviso de llegadas vencidas queda más abajo, aceptado (decisión 423).
- **Un sexto enlace con `mio=0`:** el enlace a cada compra en Viajes y embarques › Por cerrar (`hrefCompra`) lleva `mio=0` y `viaje=todos`, además de los cinco enlaces de §0, para que la compra abierta esté en la lista.
- **«Quitar filtros» del Registro** no cierra el detalle, el importador, «Nueva compra» ni el contexto del hueco (decisión 422).
- **Tamaño del catálogo de Huecos:** el tope de 0,4 MB se mide sin los ids, que se miden aparte (decisión 421).
- **R-16 estática** con el analizador de TypeScript (decisión 424).

**Pendientes fuera de alcance** (se suman a §12):

- Al pasar por `/login` (sesión vencida o un enlace abierto sin sesión) se pierden los filtros y el `?compra=` del enlace: `next` guarda solo la ruta, no la consulta.
- Revisar con Javier el tamaño del catálogo de Huecos en el peor caso sintético, que pasa el tope en unos 31 KB (decisión 421).
- Retirar la compatibilidad de Huecos por nombre y por `alcance=` en la versión siguiente a esta (§3.1.3).
