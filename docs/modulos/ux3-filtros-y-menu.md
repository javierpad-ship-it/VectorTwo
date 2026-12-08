# UX 3 · Filtros que viajan en Compras y menú por rol con secciones plegables

> **Estado: especificación del `arquitecto` (opus), 2026-12-08. Sin construir, sin revisión independiente y sin respuestas de Javier.** Responde a la **tanda 3** del informe `docs/ux/informe-ux-2026-12-07.md` (§5: «Filtros y menú, junto con el rol de gerente de compras»): cambios de fondo **3** (barra de filtros única para Compras, filtros que viajan entre Huecos, Flujo y Compras —**A8**— y versión compacta con «Más filtros» —**M2**—) y **4** (menú por rol con secciones plegables y el gerente de compras incluido —**A6**, lo que falta—), más los arreglos rápidos **11** (lo que quede) y **12** (mismo orden de «Mis… / Todos» y un solo «Quitar filtros»).
>
> - **Lo que ya está hecho y no se rediseña** (bloque «Estado» del informe): el renombre del menú sin siglas (tanda 1, A6 parcial), `useConfirmar()` en Compras, Viajes y embarques, Proveedores y Usuarios (tanda 1, A7 parcial, decisión 361), el ancho amplio por entrada del menú (359), el orden y la búsqueda del Flujo en la URL (M6), «Mostrar más» y la búsqueda con espera en Compras (M10), el rol gerente de compras con su menú y sus aperturas en «Mis…» (`0.26.0 · M0 b`, ficha 00b, decisiones 275 a 282) y el contrato de URL del hueco a la compra (`0.28.1 · M8 i`, ficha 08i).
> - **Base de datos: ninguna migración.** Ni tabla, ni columna, ni función.
> - **API: una ruta nueva de solo lectura y un campo aditivo** (§3.4): `GET /api/responsables/mias` (las combinaciones género × mundo de quien llama) y los ids de género, mundo y línea en el catálogo de `GET /api/flujo/huecos`. Ningún guard cambia ni se abre nada a ningún rol.
> - **Versión: la siguiente libre al cerrar**, con la etiqueta `· UX 3` (decisión 362). Como suma una ruta, por la regla de PLAN §5 le toca una **menor** (previsiblemente `0.29.0 · UX 3` si nada cierra antes; si Javier prefiere evitar la ruta nueva, ver §11 pregunta 4, sería un parche). Commits con prefijo `UX:`. Hito: sección **AI** de `docs/pruebas/cowork-checklist.md` (la AH es de 07k).
> - Decisiones propuestas: **392 a 405, provisionales** (§10), a continuación de la 391 (08i). Se registran en `docs/DECISIONES.md` al construir, corridas a la siguiente libre si otra ficha cierra antes. La **400** cambia la presentación de la **194** (menú de la opción B de 07j): ver §10.
> - **Seguridad:** los filtros de la URL nunca dan permisos. El servidor sigue filtrando por rol exactamente como hoy; lo que esta ficha mueve es presentación y navegación (§7).
> - Sin datos reales en pruebas: comprador C1 (responsable de HOMBRE · URBANO), comprador C3 (sin GM asignados), gerente de compras G (responsable de MUJER · CASUAL), planner P, admin A; línea DENIM; agrupación de marca VALOR; marca ALFA; proveedor «Proveedor Norte».

## 0. Punto de partida (verificado en el árbol el 2026-12-08, `0.28.1 · M8 i`)

| Pieza | Estado real |
|---|---|
| Roles | Cuatro: `admin`, `planner`, `comprador`, `gerente_compras` (`src/lib/auth/roles.ts`). **No existe un rol «consulta».** Predicados que importan aquí: `puedeSerResponsableGm` (comprador y gerente), `veTodo`, `puedeEditarMaestros`, `esAdmin`. La regla R-8 de 00b prohíbe comparar un rol con un literal fuera de `roles.ts` y `nav.ts` |
| Menú (`src/lib/nav.ts`, `src/components/layout/sidebar.tsx`) | `NAV_SECTIONS` con siete secciones planas: General, Compras, «Planificación · Decidir», «Planificación · Proyección en detalle», «Planificación · Datos», Maestros y Administración. Es a la vez el menú y el guard de navegación (`puedeVerRuta` sale de `seccionesVisibles`). Entradas por rol: **admin 27, gerente 25, planner 23, comprador 10**. Sin plegar ni buscador. «Migración del prototipo (una vez)» fija en Administración (solo admin). Orden de secciones fijado por Javier el 2026-11-02 (Inicio, Compras, Planificación, Maestros, Administración); los tres grupos de Planificación son la decisión **194** (07j §4.8) y los vigila `tests/mesa.nav-opcion-b.test.ts` |
| Huecos (`huecos-panel.tsx`, `vista-huecos.ts`) | Filtros en la URL, aplicados en el navegador: `alcance=mias|todas`, `estado=falta|exceso|por_confirmar`, `meses`, y `genero`, `mundo`, `linea`, `agrupacion` **por nombre**. Abre en «Mis líneas» si el rol puede tener GM y tiene combinaciones (`alcanceEfectivo`, decisiones 28 y 279), con `mis_combinaciones` de la propia respuesta. Chips «Mis líneas · Todas». «Quitar filtros» suelta también el alcance. El botón «Flujo mensual» abre el Flujo **sin** filtros; «Ver flujo» de cada tarjeta (`enlaceFila`) abre la fila sin los filtros de la lista. El catálogo de `GET /api/flujo/huecos` trae solo nombres de género, mundo y línea (más `gml_id` por nodo e `id` por agrupación) |
| Flujo (`barra-filtros-flujo.tsx`, `vista-flujo.ts`) | Filtros por **id** que viajan al servidor (los totales siguen al filtro): `genero`, `mundo`, `linea`, `agrupacion`, `solo`, `mio=1`. **Siempre abre en «Todas»** aunque la respuesta trae `mis_combinaciones`. Chips en orden inverso: «Todas · Mis líneas». Ya dice «Quitar filtros» (resetea `mio` a falso) |
| Registro de compras (`barra-filtros-compras.tsx`, `vista-compras.ts`, `registro-panel.tsx`) | Sobre la tabla, en este orden: título con párrafo, barra del viaje activo con su explicación (`BarraViajeActiva`), aviso de llegadas, chips de etapa con conteo (08h), tres chips de seguimiento (Por confirmar, Con hitos vencidos, Sin aprobación) y **once campos** (Buscar, Proveedor, Etapa, Origen, Marca, Embarque, Entrega desde, Entrega hasta, Género, Mundo, Línea). **Sin «Mis compras»**, aunque `GET /api/compras` ya acepta `mio=1` y cada compra trae `mia` (alguna línea en mis GM, `compraEsMia`). Etapa, chips y texto se filtran en el navegador; el Excel exporta lo visible |
| Enlaces al Registro que deben cuadrar con un conteo global | Todos llevan `viaje=todos`: `vista-etapas.ts:470-471` (Por aprobar por mí, Aprobación SA), `vista-correo-sa.ts:297`, `vista-proveedores.ts:277` («Ver sus compras»), `tarjeta-linea-fotos.tsx:36` |
| Contexto del hueco (08i, `vista-hueco-compra.ts`) | `hrefComprar` arma `/compras/registro?nueva=1&hueco_*&volver=…`; `volver` se valida contra `RUTA_VOLVER` (solo `/compras` y `/compras/flujo`, relativas) con tope `MAX_VOLVER = 600`; si no pasa, no se escribe y «Volver al hueco» cae en `enlaceFila`. Huecos arma `volver` con `consultaHuecos` (hoy, nombres) |
| «Mis…» en el resto | Viajes y embarques: «Mis embarques · Todos» y «Mis viajes · Todos» (responsable del agrupador, `mio=1|0`); Por cerrar: **«Todas · Mis embarques»** (orden inverso y «Todas» en femenino); Responsables: «Todas · Faltantes · Mis combinaciones» (la de «Mis» al final) |
| «Limpiar filtros» | Siete apariciones en pantalla: `aprobacion-direccion/tablero-panel.tsx:79` y `:238`, `aprobacion-direccion/filtros-tablero.tsx:205` y `:231`, `mesa/lista-laminas.tsx:75`, `seguimiento/seguimiento-panel.tsx:409`, `maestros/agrupacion-gmle/barra-filtros.tsx:107` (más comentarios en `filtros-tablero.tsx:198` y `src/lib/reportes/filtros.ts:57`). El resto dice «Quitar filtros» |
| Arreglo rápido 11 | **Hecho en su alcance** (Compras y Viajes y embarques): no queda ningún `confirm()` ni `prompt()` en `src/components/compras`, `src/app/(app)/compras`, `src/components/proveedores`, `src/components/fotos`, `src/app/(app)/usuarios` ni `src/app/(app)/administracion/aprobadores`. Lo que queda (unos 63 en Planificación, Maestros y `administracion/ia`) es del cambio de fondo 8, tanda 4 |
| Almacenamiento local | Un solo precedente: el correo recordado del login (`login-form.tsx`, clave `vector2.login.correo`, lectura en un efecto tras montar y `try/catch`). El viaje activo es una preferencia por navegador que viene del servidor (`useViajeActivo`) |

## 1. Objetivo

El comprador y el gerente de compras filtran una vez y siguen trabajando: lo que eligen en Huecos (alcance, género, mundo, línea, agrupación, estado) los acompaña al Flujo y al Registro de compras, con un mismo control en el mismo orden en las tres pantallas, y el Registro deja de ocupar media pantalla en filtros antes de la primera compra. El menú, que hoy obliga a leer hasta 27 entradas, se agrupa en bloques plegables que recuerdan su estado y abren por defecto lo que cada rol usa, sin quitar ninguna ruta ni tocar un permiso.

## 2. Alcance y fuera de alcance

**Entra:**

1. Contrato de URL común para los filtros de producto de Compras, por id, en Huecos, Flujo y Registro de compras (§3.1), con compatibilidad para los enlaces viejos de Huecos por nombre.
2. Una sola regla de inicio «Mis…» y un `mio` de tres estados en las tres pantallas; «Mis compras» nuevo en el Registro (§4.2).
3. Filtros que viajan entre las tres pantallas: botones de cabecera, «Ver flujo» de la tarjeta, «Volver al hueco» y los enlaces del menú (§3.2).
4. Piezas comunes de barra de filtros para Compras (`BarraFiltros` y sus partes) y el mismo orden en las tres pantallas (§4.1).
5. Registro de compras compacto: a la vista lo esencial, el resto en «Más filtros (n)», y etiquetas «×» con lo aplicado (§4.3).
6. Menú por bloques plegables con subtítulos, abierto por defecto según el rol, Planificación bajo un solo título, Maestros en «Consulta» y «Configuración», «Migración del prototipo» fuera del menú (§5).
7. Arreglo 12 en toda la app: «Mis…» primero en todos los grupos de alcance y «Quitar filtros» como único texto (§4.5).
8. Arreglo 11: comprobar que no queda nada y blindarlo con una prueba estática (§4.6).

**No entra** (§12 lo detalla): buscador en el menú; renombrar «Huecos»; llevar Viajes y embarques a la barra común (solo cambia el orden de sus chips); filtro por agrupación de marca en el Registro; caché de catálogos (M10); el componente `Ayuda` del kit (tanda 4); el resto de los `confirm()` (tanda 4); Inicio como tablero (M1, tanda 5); pestañas de Maestros en la URL (B5); flechas del teclado en `Tabs` y `SelectMultiple` (B4); tarjetas de Compras en el celular (M11).

## 3. Contratos

### 3.1 Contrato de URL de los filtros de producto (Huecos, Flujo y Registro de compras)

Un módulo puro nuevo, **`src/components/compras/filtros-compartidos.ts`**, define los parámetros que comparten las tres pantallas, cómo se leen y cómo pasan de una a otra. Cada pantalla conserva sus parámetros propios (§3.1.2); los compartidos se leen y escriben siempre con este módulo.

#### 3.1.1 Parámetros compartidos

| Parámetro | Valores válidos | Pantallas | Valor inválido o ausente |
|---|---|---|---|
| `mio` | `1` («Mis…») o `0` («Todas» elegido a mano) | Huecos, Flujo, Registro | Ausente o cualquier otro texto = **sin elegir**: rige `alcanceInicial` (§4.2). Si quien mira no tiene GM asignados (o su rol no puede tenerlos), `mio` se ignora sin aviso y se ve «Todas»; no se reescribe la URL |
| `genero` | UUID de `generos.id` | las tres | No UUID: en Huecos, compatibilidad por nombre (§3.1.3); en las demás, se descarta. UUID que no está en el catálogo cargado: se descarta con el aviso informativo «Un filtro del enlace ya no existe y se quitó.» y la URL se reescribe con `replaceState` |
| `mundo` | UUID de `mundos.id` | las tres | Igual que `genero`. Los mundos existen en todos los géneros (PLAN §4), así que un mundo nunca es incoherente con el género |
| `linea` | UUID de `lineas.id` | las tres | Igual que `genero`; además, si ningún nodo del catálogo tiene esa línea con el género y el mundo elegidos, la línea se descarta (`normalizarCascada`), igual que hoy la resetea el selector al cambiar el padre |
| `agrupacion` | UUID de `agrupaciones_marca.id` | Huecos y Flujo | Igual que `genero`. En el Registro **no existe** (filtra por `marca`): al ir hacia el Registro no viaja |

Notas del contrato:

- Los UUID se validan con la misma expresión que ya usan `vista-flujo.ts` y `vista-compras.ts` (se mueve al módulo común; no se duplica).
- **Ningún parámetro compartido llega a un guard.** Los que viajan al servidor (`genero_id`, `mundo_id`, `linea_id`, `agrupacion_marca_id`, `mio` del Flujo) ya los valida con zod cada ruta y solo **recortan** lo que el rol ya puede leer.
- **GM que la persona no tiene.** Un comprador puede abrir `?mio=1&genero=<HOMBRE>&mundo=<CASUAL>` aunque HOMBRE · CASUAL no sea suyo: la lista queda vacía y el estado vacío dice «“Mis líneas” solo muestra los género-mundo de los que eres responsable; HOMBRE · CASUAL no es uno de ellos.» con el botón «Ver todas» (`mio=0`). Con `mio=0` o sin `mio` ve esas filas, como hoy: el comprador ve todo el flujo y todas las compras (decisiones 28 y 109); «Mis…» es un filtro, nunca un permiso.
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
- `genero`, `mundo`, `linea` o `agrupacion` que **no** son UUID: se buscan por nombre exacto (sin distinguir mayúsculas) en el catálogo de la respuesta; si aparecen, se cambian por su id; si no, se descartan con el mismo aviso informativo.
- Resuelto todo, la URL se reescribe una vez con `replaceState` en la forma nueva (ids y `mio`).

Sirve para marcadores, pestañas abiertas y los `volver` de 08i armados antes de esta versión. La compatibilidad se retira en la versión siguiente a la de esta ficha (entrada en «Fuera de alcance» del cierre).

### 3.2 Qué viaja de una pantalla a otra

Una función pura por destino, `aHuecos(f)`, `aFlujo(f)` y `aRegistro(f)`, recibe los `FiltrosCompartidos` extraídos de la pantalla de origen (`deHuecos`, `deFlujo`, `deRegistro`) y devuelve la consulta del destino. Nunca copia parámetros propios del origen.

| Origen → destino | Viaja | No viaja |
|---|---|---|
| Huecos → Flujo | `mio`, `genero`, `mundo`, `linea`, `agrupacion`; `estado` → `solo` (`falta`→`falta`, `exceso`→`exceso`, `por_confirmar`→`por_confirmar`) | `meses` |
| Flujo → Huecos | `mio`, `genero`, `mundo`, `linea`, `agrupacion`; `solo` → `estado` (`quiebre`→`falta`, porque «Falta» de Huecos incluye el quiebre; el resto igual) | todo lo demás; desde Conciliación, su `solo` no viaja (otro catálogo) |
| Huecos o Flujo → Registro | `mio`, `genero`, `mundo`, `linea` | `agrupacion` (el Registro filtra por marca), `estado`/`solo` (las etapas de compra son otra cosa) |
| Registro → Huecos o Flujo | `mio`, `genero`, `mundo`, `linea` | `marca` y el resto |
| Cualquiera → cualquiera | — | **nunca**: `compra`, `nueva`, `importar`, `hueco_*`, `volver`, `fila` (`gml`/`agr`/`eq`), `q`, `orden`, `dir`, `pestana`, `viaje`, `mas_columnas` |

Dónde se usa:

1. **Huecos, botón «Flujo mensual»** de la cabecera: `aFlujo(deHuecos(p))`.
2. **Flujo, botón nuevo «Huecos»** en la cabecera (secundario, a la izquierda de Excel): `aHuecos(deFlujo(p))`.
3. **«Ver flujo» de cada tarjeta de Huecos** (`enlaceFila`): la fila **más** `aFlujo(deHuecos(p))`, para que «← Volver a la lista» del detalle vuelva a la lista filtrada.
4. **Enlaces del menú entre las tres pantallas** (§11 pregunta 2): estando en una de las tres, las entradas «Huecos», «Flujo mensual» y «Registro de compras» del menú llevan los filtros que viajan (`hrefConFiltros(link, pathname, search)`, puro, en `filtros-compartidos.ts`). Fuera de esas tres rutas, o hacia cualquier otra entrada, el `href` es el de siempre. `esActivo` y `aria-current` no cambian.
5. **Enlaces que deben cuadrar con un conteo global** (los de `viaje=todos` del §0) suman `mio=0`: si no, el comprador o el gerente con GM abriría en «Mis compras» y el conteo no cuadraría (p. ej. «Por aprobar por mí» de un gerente aprobador JPA, o «Ver sus compras» de un proveedor).
6. **`volver` de 08i.** Huecos y Flujo siguen armándolo con su consulta actual (ahora con ids). Si pasa de `MAX_VOLVER`, `acortarVolver` quita, en este orden, `q`, `llegadas`, `orden`/`dir` y `historia` hasta caber; si aun así no cabe, no se escribe (como hoy). `RUTA_VOLVER` y su validación no cambian.

### 3.3 Funciones puras nuevas (contrato para `frontend` y `qa`)

En `src/components/compras/filtros-compartidos.ts`:

| Función | Firma (resumida) | Qué hace |
|---|---|---|
| `leerFiltrosCompartidos` | `(get, pantalla) → FiltrosCompartidos & { avisoCompat: boolean }` | Lee `mio`, `genero`, `mundo`, `linea`, `agrupacion` con las reglas de §3.1.1 (y, en Huecos, marca lo que necesita compatibilidad) |
| `escribirFiltrosCompartidos` | `(q: URLSearchParams, f, { ofreceAlcance }) → void` | Escribe solo lo que se aparta del defecto; `mio` solo si fue elegido y la pantalla ofrece el alcance |
| `alcanceInicial` | `(rol, combinaciones: number, mio: boolean \| null) → { alcance: "mias" \| "todas"; ofrece: boolean }` | `ofrece` = `puedeSerResponsableGm(rol) && combinaciones > 0`. Sin `ofrece`: siempre «todas». Con `ofrece`: `mio` si fue elegido; si no, «mias» |
| `necesitaCombinaciones` | `(rol, mio: boolean \| null) → boolean` | Verdadero solo si el rol puede tener GM y la URL no trae `mio`: es cuando la pantalla debe esperar a `useMisCombinaciones` antes de pedir datos |
| `deHuecos`, `deFlujo`, `deRegistro` | `(p) → FiltrosCompartidos & { senal: "falta" \| "exceso" \| "por_confirmar" \| null }` | Extraen lo compartido (y la señal, para Huecos ↔ Flujo) |
| `aHuecos`, `aFlujo`, `aRegistro` | `(f) → string` (consulta) | La tabla de §3.2 |
| `hrefConFiltros` | `(link: NavLink, pathname, get) → string` | §3.2 punto 4 |
| `normalizarCascada` | `(f, nodos) → { f; quitados: string[] }` | Quita ids que no están en el catálogo y la línea fuera de cascada |
| `acortarVolver` | `(consulta: string, ruta) → string \| null` | §3.2 punto 6 |
| `hayFiltrosAparteDelAlcance` | por pantalla | Lo que habilita «Quitar filtros» (§4.4) |

Las funciones de cada pantalla (`leerParametrosHuecos`, `leerParametrosFlujo`, `leerParametrosCompras` y sus `consulta*`) pasan a delegar en estas para los compartidos; sus firmas públicas se conservan salvo `ParametrosHuecos.alcance`, que se reemplaza por `mio: boolean | null`, y `ParametrosFlujo.mio`, que pasa de `boolean` a `boolean | null`.

### 3.4 API

#### 3.4.1 `GET /api/responsables/mias` (nueva, solo lectura)

| Campo | Valor |
|---|---|
| Guard | `requireUser` (primera sentencia, como exige `tests/api.guards.analizador.ts`, que la suma a su lista) |
| Query | ninguna; cualquier parámetro se ignora |
| Cuerpo | ninguno |
| Respuesta `200` | `{ data: { combinaciones: { genero_id: string; mundo_id: string }[] } }`: las parejas de `responsables_genero_mundo` con `perfil_id` = quien llama, sin repetir. Para un rol que no puede tener GM (`!puedeSerResponsableGm`), `[]` **sin consultar la base** |
| Errores | `401` sin sesión y `403` perfil inactivo o inexistente (los de `requireUser`); `500` genérico si falla la base (`traducirErrorDb`) |
| Por qué | Flujo y Registro necesitan saber si la persona tiene GM **antes** de su primera lectura para abrir en «Mis…» sin pedir dos veces el flujo (que es la lectura más pesada de Compras). Misma fuente que `combinacionesDe` del flujo y el `contextoParaCompras` del registro: «Mis…» significa lo mismo en las tres pantallas |

Cliente: hook `useMisCombinaciones(rol)` en `src/lib/responsables/use-mis-combinaciones.ts`. No pide nada si el rol no puede tener GM. Guarda el resultado en memoria del módulo durante la vida de la pestaña (se renueva al recargar). **Si la lectura falla, se comporta como «sin combinaciones»** (abre en «Todas»): es un filtro, y fallar hacia la vista amplia no expone nada que el rol no vea ya. Huecos sigue usando `mis_combinaciones` de su propia respuesta (ya la tiene; no espera a nadie).

#### 3.4.2 `GET /api/flujo/huecos` (aditivo)

`CatalogoHuecosApi` suma `ids: { generos: string[]; mundos: string[]; lineas: string[] }`, paralelos a `generos`, `mundos` y `lineas` (mismo índice). Nada más cambia; los consumidores que no lo leen siguen igual. Coste: unos 40 bytes por entrada de catálogo, despreciable frente a los 0,4 MB de la respuesta.

#### 3.4.3 Sin cambios

`GET /api/flujo`, `/api/flujo/conciliacion` y `/api/flujo/llegadas` siguen recibiendo `mio=1` o nada (el `0` y el «sin elegir» son de la pantalla; al servidor solo llega `mio=1` cuando el alcance efectivo es «mias»). `GET /api/compras` no recibe `mio`: «Mis compras» se filtra en el navegador con `mia` (§4.2), como la etapa, para que los chips cuenten sobre la misma lista y el Excel exporte lo que se ve.

## 4. Pantallas de Compras

### 4.1 Una barra, el mismo orden

Piezas nuevas en `src/components/compras/barra-filtros.tsx` (presentacionales, controladas desde fuera, sin estado propio salvo «Más filtros» abierto):

| Pieza | Qué es |
|---|---|
| `BarraFiltros` | El contenedor con cuatro ranuras en este orden: **1)** fila de chips (alcance y luego estado o etapa), **2)** fila de campos principales, **3)** «Más filtros» (opcional) y **4)** pie con el conteo, las etiquetas de lo aplicado y «Quitar filtros» |
| `FiltroAlcance` | Chips «Mis {cosa} · {Todas/Todos}» (siempre «Mis…» primero), etiqueta accesible «Alcance». Solo se pinta si `alcanceInicial(...).ofrece` |
| `FiltrosArbol` | Género → Mundo → Línea por id, con las opciones en cascada y el reseteo de hijos de hoy |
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

- **Regla** (`alcanceInicial`): ofrecen el alcance quienes pueden tener GM (comprador y gerente de compras) **y** tienen al menos una combinación. Para ellos, sin `mio` en la URL, la pantalla abre en «Mis…»; con `mio`, manda la URL. Para el resto (admin, planner, comprador o gerente sin combinaciones) no se pintan los chips de alcance y se ve todo. Es la regla que la decisión 279 ya fijó para Huecos y para la matriz de responsables, extendida al Flujo y al Registro.
- **Huecos:** sin cambios de comportamiento salvo que admin y planner dejan de ver unos chips «Mis líneas» que siempre daban vacío.
- **Flujo:** nuevo, abre en «Mis líneas» para C1 y G (§11 pregunta 3). Mientras `useMisCombinaciones` no responde y la URL no trae `mio`, la lista muestra «Cargando…» sin pedir el flujo (`necesitaCombinaciones`); admin y planner no esperan nada.
- **Registro de compras:** chips nuevos «Mis compras · Todas». «Mis compras» = las compras con **alguna línea en mis género-mundo** (`mia`, que el servidor ya calcula con `compraEsMia`); §11 pregunta 5 por si Javier quiere sumar las creadas por uno. Se filtra en el navegador antes de los chips de etapa, así que estos cuentan sobre lo que se ve. El estado vacío con «Mis compras» dice «Ninguna compra con líneas en tus género-mundo con estos filtros.» y ofrece «Ver todas».
- **Viajes y embarques** conserva su regla propia (abre en «Mis embarques» si la persona es responsable de alguno): es otro concepto (responsable del agrupador, que también puede ser un admin) y no se mezcla. Solo se alinea el orden (§4.5).

### 4.3 Registro de compras compacto (M2)

Lo que ve el usuario de arriba abajo:

1. Título y una línea de texto (el párrafo actual se acorta a «Compras registradas con su cronograma, ingresos confirmados e historial.»); botones Excel, Importar compras (si puede) y Nueva compra, como hoy.
2. Mensajes y errores, como hoy.
3. Aviso de llegadas vencidas (admin, planner y gerente), como hoy.
4. **La barra** (§4.1). El **viaje activo** deja de ser una franja propia y pasa a ser un selector más de la fila 2, con la etiqueta «Viaje activo» y un botón «?» (`aria-expanded`, `aria-controls`) que despliega debajo la explicación de siempre («Las listas de Compras y de Viajes y embarques muestran solo este viaje…»). `BarraViajeActiva` gana una variante `compacta`; Viajes y embarques sigue con la franja (no cambia). El aviso «Mostrando las compras de todos los viajes…» con «Volver al viaje activo» se conserva, ahora dentro del pie de la barra.
5. **«Más filtros (n)»**: botón secundario con `aria-expanded` y `aria-controls`; `n` = cuántos filtros de dentro están aplicados (cada chip de seguimiento cuenta uno; Etapa con algo elegido, uno; Entrega desde y hasta juntas, uno; cada selector, uno); sin ninguno dice «Más filtros». Nace **plegado** y no se guarda abierto ni cerrado (ni en la URL ni en el navegador). Desplegado, ocupa el ancho de la barra en una rejilla de 2 columnas en el celular y 4 en escritorio.
6. **Etiquetas de lo aplicado** (encima de la tabla, en el pie): una por cada filtro aplicado **de los que viven en «Más filtros»**, también con el panel plegado. Textos: «Por confirmar ×», «Con hitos vencidos ×», «Sin aprobación ×», «Etapa: Propuesta, Aprobación JPA ×» (hasta dos nombres; con más, «Etapa: 3 etapas ×»), «Origen: Importación ×», «Marca: ALFA ×», «Embarque: E-12 ×», «Entrega: ene-27 a mar-27 ×» (o «desde ene-27» / «hasta mar-27»), «Género: MUJER ×», «Mundo: URBANO ×», «Línea: DENIM ×». La «×» quita solo ese filtro (quitar el género no quita el mundo; la línea solo cae si deja de estar en la cascada) y lleva el foco a la etiqueta siguiente o, si era la última, al botón «Más filtros». Mientras el catálogo no llega, el valor se muestra como «…».
7. El conteo «N compras de M · actualizando…» y «Más columnas», como hoy.

Resultado esperado en una laptop de 768 px de alto, sin filtros de «Más filtros»: la primera compra aparece en el primer tercio de la pantalla (hoy, pasada la mitad).

### 4.4 «Quitar filtros», igual en todas

- Un solo texto en toda la app: **«Quitar filtros»**.
- En las tres pantallas de Compras suelta todos los filtros de la barra **salvo** el alcance («Mis… / Todas»), el orden, las columnas visibles, la pestaña, el viaje activo y los meses de Huecos. Se ofrece solo cuando hay algo de eso que quitar (`hayFiltrosAparteDelAlcance`). *Por qué:* el alcance es «de quién», no un recorte más, y tiene su propio control siempre a la vista; si «Quitar filtros» lo tocara, para un comprador con GM o bien añadiría un filtro (volver a «Mis…») o bien lo cambiaría sin pedirlo. Cambia el comportamiento de Huecos y de Viajes y embarques, que hoy sí lo sueltan (§11 pregunta 7).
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

No queda trabajo en su alcance (§0). Se blinda con una prueba estática (R-14) que falla si aparece `confirm(`, `window.confirm(` o `prompt(` en las carpetas de Compras, Viajes y embarques, Proveedores, Fotos, Usuarios y Aprobadores. El `confirm()` de `administracion/ia/evaluaciones-tab.tsx:230` queda para la tanda 4 con el resto.

### 4.7 Qué ve cada rol en Compras

| Rol | Huecos | Flujo | Registro de compras |
|---|---|---|---|
| Comprador con GM (C1) | Abre en «Mis líneas»; chips de alcance | Abre en «Mis líneas» (nuevo); chips de alcance | Abre en «Mis compras» (nuevo); chips de alcance |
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
  - `bloqueDeRuta(rol, pathname, pestana, enDetalleGm)` → el bloque de la entrada activa (con la misma regla de `esActivo`).
  - `bloquesAbiertosPorDefecto(rol)` → §5.3.
  - `estadoMenu(rol, guardado, bloqueActivo)` → qué bloque está abierto.
- **`seccionesVisibles` y `puedeVerRuta` no cambian de comportamiento**: autorizan exactamente las mismas rutas, a los mismos roles, que en la `0.28.1` (R-10 lo compara ruta por ruta).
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

### 5.2 Menú por rol (lo que se pinta)

«▾» = abierto por defecto la primera vez; «▸» = plegado (§11 pregunta 1). Entre paréntesis, cuántas entradas.

| Bloque | admin (26) | planner (23) | gerente de compras (25) | comprador (10) |
|---|---|---|---|---|
| (sin título) | Inicio | Inicio | Inicio | Inicio |
| Compras | ▾ las 6 | ▸ las 6 | ▾ las 6 | ▾ las 6 |
| Planificación | ▾ Decidir (3) · Proyección (3) · Datos (2) | ▾ Decidir · Proyección · Datos | ▸ Decidir · Proyección · Datos | — |
| Maestros | ▸ Consulta (3) · Configuración (5) | ▸ Consulta · Configuración | ▸ Consulta · Configuración | ▸ las 3 de Consulta, **sin subtítulo** |
| Administración | ▸ Usuarios · Aprobadores de compras · Motor de IA | — | ▸ Usuarios · Aprobadores de compras (solo lectura, como hoy) | — |

Entradas visibles al entrar por primera vez, sin contar títulos: admin 15, planner 9, gerente 7, comprador 7 (hoy: 27, 23, 25 y 10, todas a la vez). La única entrada que sale del menú es «Migración del prototipo (una vez)»; por eso el admin pasa de 27 a 26.

**«Migración del prototipo»** sigue abriendo `/administracion/mesa-importar` para el admin (guard intacto) y se llega desde un enlace «Migración del prototipo (una vez)» en la Mesa de decisión anual, pestaña Láminas, junto a «Crear láminas desde Vector2», visible solo para el admin (`esAdmin`), con la ayuda «Importa las decisiones del prototipo a la mesa. Se usa una sola vez» (§11 pregunta 6). El comentario de `nav.ts` sobre su retiro (la entrega siguiente a publicar enero de Y+1) se conserva.

### 5.3 Plegado: qué abre y cómo se recuerda

- **Primera vez** (sin nada guardado): abiertos los bloques de `bloquesAbiertosPorDefecto(rol)`: comprador y gerente → Compras; planner → Planificación; admin → Compras y Planificación. General no se pliega nunca.
- **Al navegar** (cambio de `pathname`, o de `pestana` en curvas): si el bloque de la ruta activa está plegado, se despliega y ese estado se guarda. Plegar a mano el bloque donde uno está se permite; queda plegado hasta la próxima navegación a una ruta de ese bloque.
- **Plegado mostrando el conteo:** el título de un bloque plegado lleva al lado, en gris, cuántas entradas tiene («Maestros · 8»), para que se sepa que hay algo dentro.
- **Persistencia: `localStorage`, por usuario y navegador**, sin servidor:
  - clave `vector2.menu.bloques.v1.<perfil.id>`; valor JSON `{ "compras": true, "planificacion": false, … }` (`true` = abierto);
  - lectura **en un efecto tras montar**, como el login: el primer pintado usa el estado por defecto del rol (sin desajuste de hidratación; a lo sumo, un parpadeo la primera vez que alguien cambió su menú);
  - todo acceso va en `try/catch`: si `localStorage` no existe, está bloqueado (modo privado), lleno o devuelve basura, el menú funciona con el estado por defecto y no avisa;
  - lectura tolerante (`leerPlegado`): JSON roto → `{}`; claves que no son bloques plegables o valores no booleanos → se ignoran; la `v1` permite cambiar el formato sin leer uno viejo;
  - se escribe solo al plegar o desplegar (a mano o al navegar); nunca se borra;
  - no guarda datos de negocio ni nada sensible: solo qué bloques están abiertos.
- Celular: el mismo menú y el mismo estado dentro del cajón; abrir el cajón no cambia nada.

### 5.4 Accesibilidad del menú

- El título de cada bloque plegable es un `<button type="button">` dentro de un `<h2>` (patrón *disclosure*), con `aria-expanded` y `aria-controls` apuntando a la lista del bloque (`id="menu-bloque-<bloque>"`). El chevrón «▸/▾» es `aria-hidden`; el conteo del bloque plegado es texto visible.
- Lista plegada con el atributo `hidden`: ni el teclado ni el lector de pantalla entran en lo que no se ve.
- Teclado: Tab recorre títulos y entradas visibles; Enter y Espacio pliegan y despliegan (botón nativo); sin flechas (no es un menú de aplicación). Esc sigue cerrando el cajón en el celular (tanda 1).
- Foco visible en los títulos (`focus-visible:outline-2 … outline-marca`, como las entradas) y 44 px en táctil (`tactil:min-h-11`, decisión 357).
- Subtítulos de grupo («Decidir», «Consulta»…) como texto rotulado (`<p>` con `id`), y cada `<ul>` de grupo con `aria-labelledby` hacia él.
- `aria-current="page"` en la entrada activa, como hoy; `<nav aria-label="Menú principal">` sin cambios.

### 5.5 Accesibilidad de las barras de filtros

- Chips: los de hoy (`Chips`, `aria-pressed`), con «Mis…» primero.
- «Más filtros (n)»: botón con `aria-expanded` y `aria-controls`; su nombre accesible incluye el número («Más filtros, 3 aplicados»).
- «?» del viaje activo: botón con `aria-label="Qué es el viaje activo"`, `aria-expanded` y `aria-controls`.
- Etiquetas: botones con `aria-label` «Quitar filtro …»; el foco no se pierde al quitar (§4.3).
- El conteo «N de M» sigue en `aria-live="polite"`; el aviso de filtros descartados usa `Alert tono="info"` (que ya no es `role="alert"`, tanda 1).

## 6. Reglas de negocio (cada una con su prueba en vitest)

1. **R-1 Lectura del contrato.** `leerFiltrosCompartidos`: `mio` solo acepta `1` y `0`; ids solo UUID; ida y vuelta con `escribirFiltrosCompartidos` estable; nada se escribe con los valores por defecto; `mio` no se escribe si la pantalla no ofrece el alcance.
2. **R-2 Compatibilidad de Huecos.** `alcance=mias|todas` se traduce a `mio`; con los dos, manda `mio`; un nombre conocido se cambia por su id; uno desconocido se descarta con aviso; la consulta resultante ya no lleva nombres ni `alcance`.
3. **R-3 Regla de inicio.** Tabla de verdad de `alcanceInicial` y `necesitaCombinaciones` para los cuatro roles × combinaciones (0, 2) × `mio` (`1`, `0`, ausente): admin y planner nunca ofrecen alcance (aunque llegue `mio=1`); comprador y gerente con combinaciones abren en «mias» sin `mio`; sin combinaciones, «todas».
4. **R-4 Qué viaja.** Cada fila de la tabla de §3.2, incluida la traducción `estado` ↔ `solo` (`quiebre` → `falta`), que la agrupación no va al Registro, que Conciliación no lleva su `solo` y que **ningún** parámetro de la lista «nunca» aparece en el destino (propiedad sobre una consulta con todos los parámetros a la vez).
5. **R-5 Menú que lleva filtros.** `hrefConFiltros` solo añade filtros entre `/compras`, `/compras/flujo` y `/compras/registro`; desde otra ruta, o hacia otra entrada, devuelve `hrefDe(link)` tal cual; `esActivo` da lo mismo con o sin filtros.
6. **R-6 Normalización.** Un id ausente del catálogo se quita y se informa; una línea fuera de la cascada se quita; un mundo nunca se quita por el género.
7. **R-7 Conteos globales.** Los cinco enlaces con `viaje=todos` del §0 llevan `mio=0` (prueba sobre sus funciones constructoras) y, con un comprador con GM, abren mostrando lo mismo que sin «Mis…».
8. **R-8 «Quitar filtros».** En las tres pantallas no toca el alcance, el orden, las columnas, la pestaña, el viaje activo ni los meses; `hayFiltrosAparteDelAlcance` es falso si solo cambió el alcance.
9. **R-9 Registro.** «Mis compras» deja solo `mia = true`; los chips de etapa cuentan después del alcance; el Excel recibe lo visible; `n` de «Más filtros» cuenta según §4.3 (Entrega desde y hasta, uno); el texto de cada etiqueta; quitar una etiqueta quita solo ese filtro.
10. **R-10 Menú y guard.** `puedeVerRuta` da exactamente lo mismo que en la `0.28.1` para la lista completa de rutas del menú (y una subruta de cada una) y los cuatro roles; `/administracion/mesa-importar` sigue abierta al admin y cerrada al resto, y **no** aparece en `menuDe` de nadie; `menuDe` de cada rol coincide con la tabla de §5.2 (bloques, grupos, subtítulos y entradas en orden); el comprador no ve subtítulo en Maestros.
11. **R-11 Plegado.** `bloquesAbiertosPorDefecto` por rol (§5.3); `leerPlegado` con JSON roto, `null`, tipos equivocados y claves desconocidas; `estadoMenu` abre el bloque activo; con un `localStorage` que lanza en `getItem` y `setItem`, el menú se pinta con el estado por defecto y plegar sigue funcionando en memoria.
12. **R-12 Render del menú.** Cada bloque plegable tiene un botón con `aria-expanded` y `aria-controls` que apunta a una lista existente; plegado, la lista lleva `hidden`; General no tiene botón; la entrada activa lleva `aria-current`.
13. **R-13 «Mis…» primero.** Prueba de render o estática sobre los siete grupos de §4.5: la primera opción de cada grupo de alcance es la de «Mis…»; Por cerrar dice «Todos».
14. **R-14 Textos y confirmaciones.** Ningún «Limpiar filtros» en `src/`; ningún `confirm(`, `window.confirm(` ni `prompt(` en las carpetas de §4.6.
15. **R-15 API.** `GET /api/responsables/mias`: con guards reales, `401` sin sesión; un comprador recibe solo sus parejas (nunca las de otro), sin duplicados; admin y planner reciben `[]` sin consulta a la base (espía sobre el cliente); figura en el analizador de guards. `GET /api/flujo/huecos`: `ids.generos`, `ids.mundos` e `ids.lineas` tienen el mismo largo que sus nombres y el id de cada índice es el del nombre.
16. **R-16 Sin permisos por URL.** Prueba estática: ningún parámetro compartido (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) se lee en `src/lib/auth/` ni decide un botón de escritura; en `GET /api/compras` y `GET /api/flujo`, un comprador con y sin `mio=1` nunca recibe filas que el rol no lea ya sin filtro.
17. **R-17 `volver` corto.** `acortarVolver` respeta `MAX_VOLVER` quitando en el orden de §3.2; lo que devuelve siempre pasa `RUTA_VOLVER`; si no cabe, `null`.
18. **R-18 Nada roto de antes.** Siguen en verde, ajustadas solo donde esta ficha cambia el comportamiento a propósito: `tests/nav.test.ts` (los ocho maestros ahora en dos secciones), `tests/mesa.nav-opcion-b.test.ts` (los tres títulos internos no cambian), `tests/ux.tanda1.test.ts`, `tests/auth.roles.gerente.test.ts`, `tests/compras.pantalla.vista.test.ts`, `tests/agrupadores.pantalla.vista.test.ts` y las de 08i (`volver`).

## 7. Seguridad

- **Los filtros de la URL nunca dan permisos.** Ninguno de los parámetros de §3.1 llega a un guard ni a un predicado de rol; los que van al servidor solo recortan lo que el rol ya lee, y cada ruta los revalida con zod (UUID, catálogos cerrados).
- **El servidor sigue filtrando por rol como hoy**: `requireUser` / `requirePlanner` / `requireAdmin` en cada handler, la regla del borrador propio del comprador, las llegadas del Flujo solo de sus GM para el comprador (297, presentación), el botón de decidir en M14 solo para el admin. Esta ficha no toca ninguno.
- **La ruta nueva** solo devuelve las combinaciones de quien llama (filtro por `perfil.id` de la sesión, nunca por un parámetro), con `requireUser` y `supabaseAdmin()` desde el handler, como manda CLAUDE.md. No expone nombres ni datos de otros.
- **El menú no es seguridad.** Sacar «Migración del prototipo» del menú no la abre ni la cierra a nadie: el guard de pantalla sigue saliendo de `NAV_SECTIONS` y la API sigue con `requireAdmin`.
- **Sin redirecciones abiertas.** Los enlaces que llevan filtros se arman solo hacia tres rutas internas fijas; `volver` mantiene su lista cerrada de 08i.
- **`localStorage`** guarda solo qué bloques del menú están abiertos, con el id del perfil en la clave (dato que la propia persona ya tiene); nada de negocio.
- Para el agente `seguridad` (sonnet): revisar que `mio=0` o la ausencia de `mio` no amplían nada para el comprador en ninguna API; que la ruta nueva no acepta un `perfil_id` por query; que ningún `href` construido con parámetros de la URL sale de las tres rutas.

## 8. Compatibilidad

- **08i (hueco → compra):** `hrefComprar` y el contexto `hueco_*` no cambian. «Volver al hueco» vuelve a Huecos o al Flujo con los filtros en la forma nueva (ids); los `volver` viejos por nombre siguen sirviendo gracias a §3.1.3. `acortarVolver` evita perder el `volver` cuando el Flujo trae muchos parámetros.
- **08h (etapas):** los chips de etapa, «Sin aprobación» y «Por aprobar por mí» se conservan; los enlaces de aprobación suman `mio=0`.
- **00b (gerente):** el gerente con GM se comporta como el comprador en «Mis…» (279) y conserva todo lo demás; Administración le muestra lo mismo que hoy.
- **07j (decisión 194):** los tres grupos de Planificación siguen, con su contenido, su orden y sus títulos internos; cambia cómo se pintan (un título «Planificación» con tres subtítulos cortos). Ver la 400.
- **Enlaces externos guardados** a `/compras/flujo?mio=1&genero=<id>` o `/compras/registro?…` siguen funcionando igual; los de Huecos por nombre, por la compatibilidad.

## 9. Plan de construcción por tareas

Antes de construir: revisión independiente del `arquitecto-revisor` (opus), como pide CLAUDE.md para fichas grandes. Sin `datos` (no hay migración).

| Tarea | Agente | Qué entra | Depende de |
|---|---|---|---|
| **T1** | `backend` | `GET /api/responsables/mias` con su prueba de guard y su entrada en `tests/api.guards.analizador.ts`; `ids` aditivos en el catálogo de `GET /api/flujo/huecos` (`tipos-api.ts` y servicio); hook `useMisCombinaciones`; R-15 | — |
| **T2** | `frontend` | `src/components/compras/filtros-compartidos.ts` completo (§3.3) y sus pruebas puras R-1 a R-8 y R-17; `vista-huecos.ts`, `vista-flujo.ts` y `vista-compras.ts` delegan en él (`ParametrosHuecos.mio`, `ParametrosFlujo.mio` de tres estados) | — |
| **T3** | `frontend` | Piezas de `barra-filtros.tsx` (§4.1) | T2 |
| **T4** | `frontend` | Huecos: ids y compatibilidad, catálogo con ids, alcance solo si se ofrece, orden, «Flujo mensual» y «Ver flujo» con filtros, `volver` corto. Flujo: `mio` de tres estados, espera a `useMisCombinaciones`, orden «Mis líneas · Todas», botón «Huecos» | T1, T3 |
| **T5** | `frontend` | Registro compacto (§4.3): «Mis compras», fila 2 con viaje activo compacto y «?», «Más filtros (n)», etiquetas, estado vacío; `mio=0` en los cinco enlaces globales; R-7 y R-9 | T1, T3 |
| **T6** | `frontend` | Menú: modelo de §5.1 en `nav.ts`, `menuDe`, plegado con `localStorage` (§5.3), accesibilidad (§5.4), `hrefConFiltros` en el sidebar, enlace a la migración en la Mesa; ajuste de `tests/nav.test.ts` y de las pruebas que cuentan entradas; R-10 a R-12 | T2 (por `hrefConFiltros`) |
| **T7** | `frontend` | Arreglo 12 fuera de Compras (§4.5) y prueba estática del arreglo 11; R-13, R-14, R-16 | — |
| **T8** | `qa` → `seguridad` (sonnet) → `pruebas` (haiku) | QA recorre los cuatro roles con C1, C3, G, P y A; seguridad, el punto de §7; pruebas integrales | T1 a T7 |
| **T9** | `documentador` | PLAN (cabecera de versión), bloque «Estado» del informe de UX (A6, A8, M2 y el 12 resueltos), DECISIONES (392 a 405 con el número que toque), CHANGELOG, sección AI del checklist, `APP_VERSION` con la siguiente libre `· UX 3` | T8 |

`npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` antes de cada commit.

## 10. Decisiones propuestas (provisionales; se registran al construir)

- **392 · Un contrato de URL común para los filtros de producto de Compras: `mio`, `genero`, `mundo`, `linea` y `agrupacion`, por id, leídos y escritos con un solo módulo (`filtros-compartidos.ts`).** Huecos pasa de nombres a ids y conserva por una versión la lectura de los nombres y de `alcance`. *Por qué:* con nombres e ids mezclados los filtros no podían viajar, y un nombre no es una clave (puede cambiar o repetirse). *Descartado:* renombrar también `estado` y `solo` a un solo nombre (rompe enlaces vivos y el `solo` de Conciliación, sin ganancia para la persona).
- **393 · `mio` de tres estados (`1`, `0`, ausente) y una regla de inicio única, `alcanceInicial`: «Mis…» para comprador o gerente con GM asignados, en Huecos, Flujo (nuevo) y Registro (nuevo).** A quien no puede tener GM, o no tiene, no se le pintan los chips de alcance. Viajes y embarques conserva su regla propia (responsable del agrupador). *Por qué:* es la 279 llevada a las tres pantallas, y unos chips que para admin y planner siempre dan vacío solo confunden. *Descartado:* abrir siempre en «Todas» (contradice la 279) y mezclar «mis GM» con «mis embarques».
- **394 · «Mis compras» = compras con alguna línea en mis género-mundo (`mia`), filtrado en el navegador.** *Por qué:* es lo que ya calcula el servidor y lo que significa «Mis líneas» en Huecos y el Flujo; en el navegador, los chips de etapa cuentan sobre lo que se ve y el Excel exporta lo mismo. *Descartado:* `mio=1` al servidor (otra lectura por cada clic y chips que no cuadran con la lista cacheada) y sumar las creadas por uno (necesita el id del creador en la API; queda como pregunta).
- **395 · Ruta nueva de solo lectura `GET /api/responsables/mias`** (`requireUser`, solo las propias, `[]` sin consulta para quien no puede tener GM), con un hook que la guarda en memoria de la pestaña y que, si falla, abre en «Todas». *Por qué:* el Flujo debe saber si abrir en «Mis…» antes de pedir su lectura más pesada. *Descartado:* leer la matriz completa de `GET /api/responsables` (pesada y con datos que no hacen falta), un `mio=auto` en cuatro APIs (cuatro contratos tocados para lo mismo) y leer en el layout del servidor (los datos van por route handlers, CLAUDE.md).
- **396 · El catálogo de `GET /api/flujo/huecos` suma los ids de género, mundo y línea, en arreglos paralelos.** *Por qué:* Huecos filtra en el navegador y necesita los ids para el contrato común sin pedir el árbol entero. *Descartado:* cargar el árbol en Huecos (una lectura más en la pantalla pensada para el celular).
- **397 · Los filtros viajan entre Huecos, Flujo y Registro por los botones de cabecera, «Ver flujo» de la tarjeta, «Volver al hueco» y los enlaces del menú**, según la tabla de §3.2; agrupación y estado solo entre Huecos y Flujo. Los enlaces que deben cuadrar con un conteo global llevan `mio=0`. *Por qué:* el paso más común entre pantallas es el menú; sin él, el arreglo cubriría la mitad del recorrido. *Descartado:* recordar los últimos filtros en el navegador (invisible y sorprendente al volver días después) y llevar cualquier parámetro (el detalle abierto o el texto buscado no tienen sentido en otra pantalla).
- **398 · «Quitar filtros» es el único texto y no toca el alcance, el orden, las columnas, la pestaña, el viaje activo ni los meses.** *Por qué:* el alcance tiene su control siempre visible y es «de quién», no un recorte; tocarlo con «Quitar» añadía o cambiaba un filtro sin pedirlo. Cambia el comportamiento de Huecos y de Viajes y embarques. *Descartado:* que vuelva al alcance por defecto (para el comprador, «Quitar» agregaría «Mis…»).
- **399 · Registro de compras compacto:** a la vista, alcance, chips de etapa, Buscar, Proveedor y Viaje activo (con su explicación en un «?»); el resto en «Más filtros (n)», plegado y sin recordar, con etiquetas «×» de lo aplicado encima de la tabla. *Por qué:* M2; las etiquetas explican por qué la lista muestra menos compras que el total. *Descartado:* recordar «Más filtros» abierto (las etiquetas ya muestran lo aplicado) y un componente `Ayuda` del kit ahora (es de la tanda 4; el «?» local se reemplaza entonces).
- **400 · Menú en bloques plegables con subtítulos, con el mismo orden de bloques para todos los roles (Inicio, Compras, Planificación, Maestros, Administración, el de Javier del 2026-11-02); por rol cambia solo qué abre por defecto.** **Modifica la presentación de la 194:** los tres grupos de la opción B siguen con el mismo contenido, orden, rol y título interno, pero se pintan bajo un solo título «Planificación» con los subtítulos «Decidir», «Proyección» y «Datos». *Por qué:* el informe (A6) pedía títulos más cortos y menos lectura; reordenar los bloques por rol rompería el orden fijado por Javier y la memoria de dónde está cada cosa. *Descartado:* menús distintos por rol con otro orden y un buscador (fuera de alcance).
- **401 · Maestros se parte en «Consulta» (Árbol, Responsables, Precios objetivo; todos los roles) y «Configuración» (las cinco de admin, planner y gerente); Proveedores queda en Compras.** *Por qué:* separa lo que se mira a diario de lo que se configura de vez en cuando; Proveedores lo usa el comprador al registrar, junto a sus pantallas. *Descartado:* mover Proveedores a Maestros (aleja al comprador de una pantalla de su recorrido diario).
- **402 · «Migración del prototipo» sale del menú pero no del guard (`enMenu: false`) y se abre desde la Mesa, pestaña Láminas, solo para el admin.** *Por qué:* es de una sola vez y su sitio natural es el recorrido «crear láminas → importar decisiones» de la mesa; sacarla de `NAV_SECTIONS` la cerraría también por URL. *Descartado:* un enlace en Motor de IA (no tiene relación) y una lista de rutas aparte del menú (dos fuentes de verdad del guard).
- **403 · El plegado se guarda en `localStorage` por usuario y navegador (`vector2.menu.bloques.v1.<perfil.id>`), leído tras montar y siempre en `try/catch`; la sección de la ruta actual se abre al navegar.** *Por qué:* «recuerdan su estado por usuario» sin tabla ni ruta nueva; si el navegador no deja guardar, el menú funciona igual con el defecto del rol. *Descartado:* guardarlo en la base (una tabla y una ruta para una preferencia de pantalla) y no recordarlo (obliga a plegar en cada visita).
- **404 · «Mis…» va primero en todos los grupos de alcance de la app** (Huecos, Flujo, Registro, Embarques, Viajes, Por cerrar y Responsables), con «Todos» o «Todas» según lo que se cuente. *Por qué:* arreglo 12; el mismo control en el mismo sitio.
- **405 · La tanda toma la siguiente versión libre al cerrar con la etiqueta `· UX 3`** (362); como suma una ruta, menor por la regla de PLAN §5. Commits `UX:`. Hito en la sección AI del checklist.

## 11. Preguntas para Javier (con la respuesta por defecto con que se construiría)

1. **¿Qué bloques del menú abren por defecto la primera vez?** *Por defecto:* comprador y gerente de compras, Compras; planner, Planificación; admin, Compras y Planificación. Después, cada uno queda como lo dejó, y el bloque de la pantalla en que estás siempre se abre.
2. **Estando en Huecos, Flujo o Registro de compras, ¿los enlaces del menú hacia esas mismas tres pantallas llevan los filtros puestos (género, mundo, línea, «Mis…»)?** *Por defecto: sí.* Si prefieres que el menú abra siempre «limpio», los filtros viajan solo con los botones de cada pantalla («Flujo mensual», «Huecos», «Ver flujo») y se suma un botón «Compras de estos filtros» en el Flujo.
3. **¿El Flujo mensual abre en «Mis líneas» para el comprador y el gerente con GM asignados, como ya hace Huecos?** *Por defecto: sí*, con «Todas» a un clic (es lo que respondiste para el gerente en 00b, pregunta 4).
4. **Para abrir el Flujo en «Mis líneas» sin calcularlo dos veces hace falta una ruta nueva pequeña (solo lee tus propias combinaciones). ¿Te parece bien, aunque eso suba la versión menor en vez de un parche?** *Por defecto: sí.* Si no, el Flujo seguiría abriendo en «Todas» y la tanda iría como parche.
5. **«Mis compras» en el Registro, ¿son las compras con alguna línea en tus género-mundo, o también las que registraste tú aunque sean de otro género-mundo?** *Por defecto: solo las de tus género-mundo*, igual que «Mis líneas». Sumar las tuyas pide un dato más en la API (lo haríamos en otra entrega).
6. **¿Dónde dejamos «Migración del prototipo (una vez)» al sacarla del menú?** *Por defecto:* un enlace en la Mesa de decisión anual, pestaña Láminas, al lado de «Crear láminas desde Vector2», solo para el admin.
7. **«Quitar filtros», ¿deja como está la elección «Mis… / Todas»?** *Por defecto: sí*: quita género, mundo, línea, estado y demás, pero no cambia de quién son las filas que ves. Hoy, en Huecos y en Viajes y embarques, también la suelta.
8. **En el Registro de compras compacto, ¿qué queda a la vista sin abrir «Más filtros»?** *Por defecto:* «Mis compras / Todas», los chips de etapa, Buscar, Proveedor y Viaje activo. «Por confirmar», «Con hitos vencidos» y «Sin aprobación» pasan a «Más filtros» y, si están puestos, se ven como etiquetas encima de la tabla.
9. **¿Partimos Maestros en «Consulta» (Árbol, Responsables, Precios objetivo) y «Configuración» (marcas, estacionalidad, revisión, tiendas, intercompany), con Proveedores en Compras?** *Por defecto: sí.*

## 12. Fuera de alcance

- **Buscador en el menú** y menús con otro orden por rol.
- **Renombrar «Huecos»** a «Huecos por comprar» (la tanda 1 ya eligió qué renombrar; «huecos» es como lo dice el equipo).
- **Viajes y embarques en la barra común** (solo se alinea el orden de sus chips) y **filtro por agrupación de marca en el Registro**.
- **Recordar filtros entre visitas** fuera de la URL.
- **Caché de catálogos** (M10), **componente `Ayuda`** del kit, **resto de los `confirm()`** y **flechas del teclado en `Tabs` y `SelectMultiple`** (tanda 4).
- **Inicio como tablero por rol** (M1), **pestañas de Maestros en la URL** (B5) y **tarjetas de Compras en el celular** (M11) (tanda 5).
- **Unificar las barras de filtros de Planificación** (Mesa, Seguimiento, Dirección, Proyección): solo cambia el texto a «Quitar filtros».
- **Retirar la compatibilidad de Huecos por nombre**: en la versión siguiente a esta.

## 13. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un enlace que debe cuadrar con un conteo global abre en «Mis compras» y muestra menos | R-7 sobre los cinco constructores con `viaje=todos`; QA busca otros enlaces al Registro con `grep` antes de cerrar |
| El Flujo tarda más en abrir para el comprador por esperar sus combinaciones | La ruta nueva lee una tabla pequeña por `perfil_id`; el resultado queda en memoria de la pestaña; admin y planner no esperan nada |
| Ajustar `nav.ts` cambia sin querer qué ruta puede abrir un rol | R-10 compara `puedeVerRuta` ruta por ruta con la `0.28.1` para los cuatro roles |
| La lectura de `localStorage` provoca un desajuste de hidratación | Se lee en un efecto tras montar; el primer pintado usa el defecto del rol (R-11 con un `localStorage` que lanza) |
| `volver` de 08i se pierde con URLs largas del Flujo | `acortarVolver` (R-17) |
| Enlaces viejos de Huecos por nombre dejan de filtrar | Compatibilidad de §3.1.3 durante esta versión y la siguiente (R-2) |
| Muchas pruebas leen el menú y fallan por el cambio de secciones | Los `title` internos se conservan; solo cambia la sección de los cinco maestros de configuración, y T6 ajusta esas pruebas a propósito |

## 14. Criterios de aceptación / hito de prueba

Automáticos: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (R-1 a R-18) y `npm run build` en verde; QA apto; seguridad sin críticos ni altos; `pruebas` en VERDE.

Con Javier, la sección siguiente.

### Sección AI del checklist (para `docs/pruebas/cowork-checklist.md`)

> **AI. Tanda 3 de UX: filtros que viajan en Compras y menú por rol** (hito de la versión `· UX 3` que toque, ficha `docs/modulos/ux3-filtros-y-menu.md`, §14)
>
> Contexto: los filtros de Huecos, Flujo y Registro de compras son los mismos y te acompañan de una pantalla a otra; el Registro muestra lo esencial y guarda el resto en «Más filtros»; el menú se pliega por bloques. Sin migración. **Solo lectura.**
>
> **Prerrequisitos.** La versión publicada; usuarios de prueba: comprador C1 responsable de una combinación género × mundo, comprador C3 sin combinaciones, gerente G con una combinación, planner P y tu admin A.
>
> 1. **Menú del admin.** Entrando como A por primera vez en este navegador: Inicio sin título; Compras y Planificación abiertas; Maestros y Administración plegadas, con su número al lado. Planificación tiene los subtítulos «Decidir», «Proyección» y «Datos». No está «Migración del prototipo». Plegar Compras, recargar: sigue plegada.
> 2. **Menú del resto.** Como P: Planificación abierta, Compras plegada, sin Administración. Como G: Compras abierta, Planificación y Maestros plegadas, Administración con Usuarios y Aprobadores de compras. Como C1: Inicio, Compras abierta y Maestros plegado con Árbol, Responsables y Precios objetivo, sin subtítulo.
> 3. **Se abre donde estás.** Como A, con Maestros plegado, abrir por URL `/maestros/tiendas`: Maestros se despliega y «Tiendas y aperturas» queda marcada.
> 4. **Teclado.** Con Tab se llega a los títulos de bloque; Enter y Espacio los pliegan y despliegan; plegado, Tab salta sus entradas.
> 5. **Migración del prototipo.** Como A, en Mesa de decisión anual › Láminas está el enlace «Migración del prototipo (una vez)» y abre la pantalla de siempre. Como G o P, el enlace no está y la URL `/administracion/mesa-importar` los devuelve a Inicio.
> 6. **Huecos → Flujo con filtros.** Como C1, Huecos abre en «Mis líneas» (primero a la izquierda). Elegir un género, un mundo y «Falta»; pulsar «Flujo mensual»: el Flujo abre con «Mis líneas», ese género, ese mundo y «Mostrar solo: Falta». Volver con «Huecos»: los mismos filtros.
> 7. **Por el menú.** Con esos filtros en el Flujo, pulsar «Registro de compras» en el menú: abre con «Mis compras», el género y el mundo (como etiquetas encima de la tabla). Pulsar «Viajes y embarques»: abre sin esos filtros.
> 8. **Ver flujo y volver.** En Huecos filtrado, «Ver flujo» de una tarjeta abre la fila; «← Volver a la lista» vuelve a la lista del Flujo con los mismos filtros.
> 9. **Registro compacto.** Como A, en Registro de compras, sobre la tabla solo hay los chips de etapa, Buscar, Proveedor, Viaje activo (con «?» que explica qué es) y «Más filtros». Abrir «Más filtros», elegir una marca y «Por confirmar», plegar: el botón dice «Más filtros (2)» y encima de la tabla están «Marca: … ×» y «Por confirmar ×». La «×» de la marca la quita sola. La primera compra se ve sin bajar en una laptop.
> 10. **Mis compras.** Como C1, el Registro abre en «Mis compras» y solo muestra compras con líneas de su combinación; «Todas» muestra el resto. Como C3 y como A no aparecen esos chips.
> 11. **Quitar filtros.** En cualquiera de las tres pantallas, con filtros puestos y «Mis…» elegido, «Quitar filtros» suelta todo menos «Mis…» (y en el Registro, el orden de la tabla y el viaje activo).
> 12. **Mismo orden y mismo texto.** «Mis…» va primero en Huecos, Flujo, Registro, Viajes, Embarques, Por cerrar y Responsables. En Aprobación de dirección, Mesa, Seguimiento y Revisión de estacionalidad por línea el botón dice «Quitar filtros».
> 13. **Enlace viejo.** Abrir un enlace guardado de Huecos con el género por nombre (p. ej. `/compras?genero=MUJER&alcance=todas`): abre filtrado y la URL pasa a la forma nueva.
>
> Además: el pie del menú muestra la versión `· UX 3` publicada y no hay errores en la consola. **Validación de negocio (Javier):** que el menú de cada rol abre lo que esa persona usa y que pasar de Huecos al Flujo y al Registro ya no obliga a volver a filtrar.
