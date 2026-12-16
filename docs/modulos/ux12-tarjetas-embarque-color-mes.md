# UX 12 · Tarjetas de embarque con color por mes de ingreso al stock (y Excel de Proveedores solo para el admin)

> **Estado: construida, QA APTO y seguridad APTO (2026-12-16), como `0.35.6 · UX 12`. Falta el hito BD con Javier.** Decisión 510 en `docs/DECISIONES.md`. Esta ficha se escribió al cerrar y describe lo construido.
>
> - **Dos pedidos de Javier del 2026-12-16**, que se publican juntos:
>   - **A.** «En la página donde vemos los embarques por tarjetas me gustaría verlos así, con diferentes colores para cada mes, que alterne entre 4 o 5 colores en secuencia para distinguir mes de ingreso.» Vino con una maqueta.
>   - **B.** «El sistema no debe permitir exportar el Excel con los proveedores.» Ante la pregunta de cuál de los dos Excel quitar, eligió «botón solo para admin» para el del directorio.
> - **Solo frontend, sin migración ni rutas, sin campos nuevos en ninguna respuesta.**
> - **Versión: `0.35.6 · UX 12`, parche** (reglas de las decisiones 467 y 491). Commits `UX 12:`. Va antes que SEG 1 (`0.36.0`).
> - **Numeración:** decisión **510** y sección **BD** del checklist. No son de esta ficha la 505 a 508 (UX 11), la 509 y la BC (SEG 1), la 511 y la BE (08k) ni la 512 en adelante y la BF (08l). UX 11 sigue sin construir; UX 12 se adelantó porque es un pedido puntual.

## 1. Objetivo

En la pestaña Embarques de Viajes y embarques, distinguir de un vistazo en qué mes entra al stock cada embarque, sin leer la cifra de cada tarjeta. Y que el directorio de proveedores con teléfonos y correos solo lo pueda descargar el admin.

## 2. Modelo de datos y API

Sin cambios. El color sale de datos que la tarjeta ya recibía (`ingreso.primer_mes`, `periodo_llegada` y `estado` de `EmbarqueApi`). `GET /api/compras/proveedores` no cambia (ver §5).

## 3. Parte A · reglas del color

- **R1 · Qué mes manda.** El de «Entra al stock»: el primer mes con pendiente (`ingreso.primer_mes`) o, si no hay, el mes de la llegada (`periodo_llegada`). Es `mesClaveEntraAlStock` en `vista-tarjetas.ts`, la misma función que escribe el texto, así que el color y el texto nunca discrepan.
- **R2 · Índice.** `(año·12 + mes − 1) mod 5`, de 1 a 5 (`colorDeMes`). La cuenta sigue de un año al otro, así que dos meses seguidos nunca comparten color, tampoco diciembre y enero. El mismo mes da siempre el mismo color, sea cual sea el filtro, el orden o la pantalla. Ejemplos: nov-2026 verde azulado, dic-2026 azul, ene-2027 verde, feb-2027 ciruela, mar-2027 violeta.
- **R3 · Neutro.** Cancelado, o sin mes válido, va en gris claro (`neutro`) con el título en tinta oscura (`colorMesEmbarque`). Sin mes, «Entra al stock» dice «—».
- **R4 · El color nunca va solo.** El mes está escrito en «Entra al stock» y una leyenda sobre la rejilla lo explica: «El color de cada tarjeta indica el mes en que entra al stock.» En «Por cerrar» dice «El color de cada embarque indica el mes en que entra al stock.», porque ahí conviven con tarjetas de compras sin embarque, que no llevan color. La muestra de los cinco colores de la leyenda es decorativa (`aria-hidden`). Sin tarjetas, o mientras carga, no hay leyenda.
- **R5 · Banda de encabezado.** Fondo del color del mes, ícono de caja y «código · nombre» en blanco (cancelado, tachado). El título sigue siendo el enlace cuyo `::after` cubre toda la tarjeta. La insignia de estado baja al cuerpo, debajo de la banda.
- **R6 · El resto de la tarjeta toma el mismo color.** «Entra al stock» y «Por ingresar» en dos recuadros tintados (el color al 10 % sobre blanco) con íconos de calendario y de cubos. El desglose «Por mes» y «Por marca o agrupación» con íconos de calendario y etiqueta, en dos columnas separadas por una raya cuando la tarjeta mide 460 px o más, y apilado si no. La mini línea de tiempo pinta en el color del mes los puntos, el halo de «Stock» y el tramo ya cumplido (raya de 3 px; el resto en gris), y «Stock» va en una pastilla tintada. La validación va al pie, en un recuadro gris con un ícono de información.
- **R7 · Se mide la tarjeta, no la pantalla.** La tarjeta es `@container`: el ícono de las cifras aparece desde 22 rem de ancho de tarjeta, la cifra crece con ella y el desglose pasa a dos columnas a 460 px. Así una tarjeta de una rejilla de tres columnas se comporta como una angosta aunque la pantalla sea ancha.
- **R8 · Toda la tarjeta abre el detalle.** Nada dentro de la tarjeta tapa el enlace: los recuadros de cifras y la mini línea, que son `relative`, llevan `pointer-events-none` (ver §8). Al pasar el mouse el borde toma el color del mes y el título se subraya; con el teclado, la tarjeta lleva un anillo del color del mes y el título un contorno en el color de su texto.
- **R9 · Dónde aplica.** En las tarjetas de Embarques y en las de embarque de «Por cerrar» (la misma `TarjetaEmbarque`, con su pie de acciones). El detalle del embarque no cambia: su bloque «Por ingresar» usa `variante="simple"`, el valor por defecto de `CifrasIngreso` y `DesgloseIngreso`. «Sin embarque» no lleva color (no tiene un mes propio): conserva el borde punteado y suma el ícono de caja en gris.
- **R10 · Íconos.** Cinco trazos SVG en línea (`iconos-tarjeta.tsx`), como los del menú: sin librería, `currentColor`, siempre `aria-hidden`, porque el texto de al lado dice lo mismo. En las cifras, el ícono va dentro del `<dt>` para que la lista de definiciones siga siendo válida.

## 4. Parte A · paleta

Cinco colores en este orden de ciclo. Los valores viven en `:root` de `src/app/globals.css` (`--mes-1` a `--mes-5`, con sus `-suave`) y cada tarjeta elige el suyo con `data-color-mes`.

| Posición | Color | Hex | Blanco encima | Tinte (`-suave`) |
|---|---|---|---|---|
| 1 | Ciruela | `#953274` | 7,03:1 | `#f4ebf1` |
| 2 | Violeta | `#6d28d9` | 7,10:1 | `#f0eafb` |
| 3 | Verde azulado | `#0f766e` | 5,47:1 | `#e7f1f0` |
| 4 | Azul de la marca | `#0069c2` | 5,53:1 | `#e6f0f9` |
| 5 | Verde | `#3f7a1f` | 5,23:1 | `#ecf2e9` |
| Neutro | Gris claro | `#dde1e7` | título en tinta, 12,62:1 | el `neutro-suave` de la app |

- **Contraste.** El blanco del título pasa 5,2:1 con los cinco (WCAG AA pide 4,5:1). Sobre los tintes, la tinta se lee a 14,1–14,5:1, la tinta suave a 5,09–5,25:1 y el propio color de los íconos a 4,59–6,04:1.
- **Sin rojo ni amarillo.** El rojo es quiebre y error; el amarillo y el naranja, avisos como «Retrasado». El color del mes es identidad, no estado, y no debe leerse como una alarma.
- **Daltonismo.** El orden del ciclo pone juntos los colores más distintos también con deuteranopía y protanopía (distancias entre meses seguidos medidas con la simulación de Machado 2009; el detalle está en el comentario de la paleta). El neutro es claro a propósito, para no confundirse con ningún color de mes.
- **Diciembre de 2026 cae en el azul de la marca**, como en la maqueta de Javier.

## 5. Parte B · Excel de Proveedores solo para el admin

- **R11 · Permiso.** `puedeExportarProveedores(rol)` en `src/lib/proveedores/reglas.ts`: verdadero solo para `admin`. `proveedores-panel.tsx` no pinta el botón «Excel» sin el permiso y `exportar()` lo vuelve a comprobar antes de descargar.
- **R12 · La API no cambia.** `GET /api/compras/proveedores` sigue entregando los contactos (nombre, teléfono, correo) a los cuatro roles, porque la lista y la ficha los muestran, y el Excel se arma en el navegador con esos mismos datos. Es un control de pantalla: quien no es admin ya no tiene el botón, pero los datos siguen a la vista. Cerrarlo de verdad exige recortar campos de la respuesta según el rol, lo que cambia lo que ven el planner, el comprador y el gerente; queda como decisión de producto pendiente.
- **R13 · La plantilla de importar compras no cambia.** Su hoja `PROVEEDORES` trae solo el nombre y la moneda de cada proveedor activo, para escribirlos bien, y sigue para todos, como lo permitió Javier.

## 6. Criterios de aceptación · hito BD

### 6.1 Pruebas (node, `renderToStaticMarkup`)

- `tests/ux12.color-mes.test.ts`: R1 a R3 (índice, meses seguidos durante siete años, dic → ene, neutro, «—»), la paleta (cinco colores distintos, contraste del blanco y de la tinta sobre los tintes, ni rojo ni ámbar, tokens expuestos a Tailwind), R5 y R6 (banda, ícono, insignia bajo la banda, recuadros, desglose, pie, íconos decorativos), la mini línea (tramo, pastilla, cinco textos para lectores), R4 y R9 (leyenda solo con tarjetas, detalle sin el estilo nuevo, «Por cerrar» con la misma tarjeta, «Sin embarque» sin color) y los arreglos de QA (`pointer-events-none`, `<h2>` oculto en «Por cerrar»).
- `tests/proveedores.exportar-admin.test.ts`: R11 (solo `admin` entre los cuatro roles; el botón condicionado y la segunda comprobación en `exportar()`).

### 6.2 Checklist manual

Sección **BD** de `docs/pruebas/cowork-checklist.md`, solo lectura.

## 7. Fuera de alcance

- Recortar los contactos de la API de proveedores según el rol (R12).
- `landmark-unique` de axe en las tablas de paquetes del detalle del embarque a 375 px: venía de antes y no lo toca esta entrega.
- Color de mes en otras vistas (la tabla de viajes, el detalle, el Flujo).
- Para UX 11: si el exceso pasa a azul en toda la app (reserva 505), revisar que no se confunda con el azul de la marca del mes 4. Las tarjetas de embarque no muestran bandas de IMI, así que hoy no conviven.

## 8. Arreglos tras QA (2026-12-16)

QA dio primero **NO APTO** por un bloqueante y después **APTO**.

- **Bloqueante, el clic en las cifras no abría el detalle.** Los recuadros de cifras son `relative` (para ubicar el ícono) y quedaban encima del `::after` del título, que hace de enlace de toda la tarjeta. La mini línea tenía el mismo problema desde antes de UX 12. Los dos llevan ahora `pointer-events-none`; no tienen nada interactivo. Verificado en Chromium a 1440 y 375 px: las cifras, el desglose, la mini línea, el pie y el subtítulo abren el detalle.
- **`heading-order` en «Por cerrar».** Las tarjetas tienen títulos `<h3>` y no había un `<h2>` antes. Se agregó un `<h2>` oculto, «Llegadas por cerrar», como el que ya tenía la lista de Embarques («Tarjetas de embarques»).
- **Comentario del panel de proveedores**, que seguía diciendo que el Excel era para todos.

Seguridad: **APTO**, sin superficie nueva. Anotó R12 como límite conocido.

## 9. Inventario

| Archivo | Qué cambia |
|---|---|
| `src/app/globals.css` | Paleta `--mes-*` con su comentario de contraste, tokens de Tailwind y las reglas `[data-color-mes]` |
| `src/components/compras/agrupadores/vista-tarjetas.ts` | `mesClaveEntraAlStock`, `colorDeMes`, `colorMesEmbarque`, `TEXTO_LEYENDA_COLOR_MES`; `mesEntraAlStock` tolera la falta de mes |
| `src/components/compras/agrupadores/tarjeta-embarque.tsx` | Banda, recuadros, desglose y pie nuevos; variante `tarjeta` de `CifrasIngreso` y `DesgloseIngreso`; `LeyendaColorMes`; «Sin embarque» con ícono |
| `src/components/compras/agrupadores/iconos-tarjeta.tsx` | Nuevo: caja, calendario, cubos, etiqueta e información |
| `src/components/compras/agrupadores/mini-linea-tiempo.tsx` | Color del mes, tramo cumplido, pastilla de «Stock», `pointer-events-none` |
| `src/components/compras/agrupadores/lista-tarjetas.tsx` | `<h2>` oculto y leyenda sobre la rejilla |
| `src/components/compras/agrupadores/panel-por-cerrar.tsx` | `<h2>` oculto y leyenda propia |
| `src/lib/proveedores/reglas.ts` | `puedeExportarProveedores` |
| `src/app/(app)/compras/proveedores/proveedores-panel.tsx` | Botón «Excel» solo con el permiso, comprobación en `exportar()` y comentario |
| `src/lib/version.ts` | `0.35.6 · UX 12` |
| `tests/ux12.color-mes.test.ts`, `tests/proveedores.exportar-admin.test.ts` | Nuevas |
| `tests/curvas.estatico.test.ts`, `tests/proyeccion.pantalla.estatico.test.ts` | Versión vigente |
