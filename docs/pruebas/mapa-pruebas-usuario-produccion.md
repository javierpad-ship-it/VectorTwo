# Mapa de pruebas de usuario · Vector 2 en producción

- **URL:** https://vectortwo.up.railway.app
- **Antes de empezar: la `0.41.0 · Proformas` está construida y sin publicar.** Hasta que Javier la publique, en producción se lee `v0.40.1 · Pagos`: esa es la versión esperada en GEN-01, GEN-02 y §7, Compras tiene 8 entradas (sin «Proformas»), y PRF-01 a PRF-05 y XLS-20 van como **⏭ no ejecutada (sin publicar)**.
- **Versión esperada:** al pie del menú se lee **`v0.41.0 · Proformas`** (desde su publicación; antes `v0.40.1 · Pagos`, `v0.40.0 · Pagos`, `v0.39.2 · Sin OC`, `v0.39.1 · Sin OC`, `v0.39.0 · Importador`, `v0.38.1 · Temporada`, `v0.38.0 · Embarques`, `v0.37.2 · Fechas`, `v0.37.1 · Selección`, `v0.37.0 · Necesidades`, `v0.36.0 · SEG 1`, `v0.35.9 · Arreglos`, `v0.35.8 · Búsqueda`, `v0.35.7 · Contactos`, `v0.35.6 · UX 12`, `v0.35.5 · UX 10`, `v0.35.4 · UX 9`, `v0.35.3 · REND 1`, `v0.35.2 · UX 8`, `v0.35.1 · M7`, que solo cambió comas decimales por puntos en cifras visibles, `v0.35.0 · M7`, `v0.34.1 · M16` y `v0.34.0 · M16`).
- **Qué cambió en la 0.41.0 · Proformas** (una pantalla nueva y dos detalles de Viajes y embarques; ninguna cifra de las demás pantallas cambia):
  - **Menú:** Compras suma «Proformas» (`/compras/proformas`) después de «Viajes y embarques», para los cuatro roles (§3.1: Compras pasa de 8 a 9 entradas).
  - **Pantalla nueva `/compras/proformas`**, solo lectura: pestañas «Compras por viaje» y «Proforma interna», filtros en la URL y «Descargar Excel». No tiene ningún botón que escriba. Pruebas nuevas **PRF-01 a PRF-05** y **XLS-20**.
  - **Viajes y embarques:** el detalle de un viaje no cancelado trae «Proforma del viaje» y, si hay unidades canceladas, una frase que explica por qué las dos pantallas no suman igual.
  - **Viaje activo:** la opción «Sin viaje» ya no lleva «locales» entre paréntesis, y la ayuda nombra la Proforma interna.
  - **El hito con Javier**, comparando con COTBV y con el Registro, es la sección BL de `docs/pruebas/cowork-checklist.md`.
  - **Pruebas automáticas nuevas** (vitest, no las corre este mapa): `tests/proformas.reglas.test.ts`, `proformas.handlers.test.ts`, `proformas.estatico.test.ts`, `proformas.excel.test.ts` y `proformas.pantalla.test.ts`.
  - **Cambiadas:** GEN-01, GEN-02, GEN-03 (totales de §3.1), VYE-02, VYE-05 y la versión de §7. **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.40.1`, repetir esas y hacer PRF-01 a PRF-05 y XLS-20.
- **Qué cambió en la 0.40.1 · Pagos** (el importador de compras, Registro, el detalle, Pagos comprometidos y el correo a SA; ninguna cifra de unidades cambia):
  - **Importador:** la plantilla trae la hoja `PAGOS` y la guía «Cómo llenar la forma de pago (hoja PAGOS)»; un archivo solo con `PAGOS` completa la forma de pago de compras que ya existen. Este mapa no sube archivos.
  - **Pagos comprometidos:** Moneda suma «Todo en soles (referencial)» y «Todas» pasa a «Todas, por separado»; interruptor «Mostrar pagados», con la columna gris «Pagado (últimos 12 meses)»; el Excel trae tres hojas: `PAGOS`, `POR_MES` y `SIN_FORMA_DE_PAGO`. El aviso de compras sin forma de pago baja a medida que se completan.
  - **Registro:** columna «Forma de pago» y dos chips con su filtro, «Pagos no cuadran» (`forma_pago=no_cuadra`) y «Revisar fechas de pago» (`forma_pago=con_avisos`).
  - **Detalle y Nueva compra:** avisos de la fecha de pago contra la fecha de la compra y las llegadas, bajo cada parte. No bloquean.
  - **Correo a SA:** la vista previa lleva la forma de pago o «Sin forma de pago». El envío automático sigue apagado; este mapa no abre ese diálogo.
  - **El recorrido que escribe** es la sección BK, segunda parte, de `docs/pruebas/cowork-checklist.md`, con registros «PRUEBA-08P2-n».
  - **Pruebas automáticas** (vitest, no las corre este mapa): nueva `tests/compras.pagos.archivo.test.ts` y ampliadas las de `compras.pagos.*`, `pagos.hoja*`, `compras.correo-sa` y `compras.plantilla`.
  - **Cambiadas:** GEN-01, GEN-02, REG-01, REG-02, REG-04, PAG-02, PAG-03, XLS-04, XLS-19 y la versión de §7. **Nueva:** PAG-05. **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.40.0`, repetir esas y hacer PAG-05.
- **Qué cambió en la 0.40.0 · Pagos** (Registro de compras, Nueva compra, el detalle de una compra, el importador y una pantalla nueva; ninguna cifra de unidades cambia):
  - **Menú:** Compras suma «Pagos comprometidos» (`/compras/pagos`) después de «Registro de compras», para los cuatro roles (§3.1: Compras pasa de 7 a 8 entradas).
  - **Pantalla nueva `/compras/pagos`:** lo que falta pagar a los proveedores, en un bloque por moneda (soles y luego dólares), con KPIs, el cuadro «Por mes» por tipo de pago (Vencido, meses, Más adelante y Total), el detalle proveedor › compra › parte y «Descargar Excel». Al publicar **abre sin cuadros**, porque ninguna de las 76 compras tiene forma de pago todavía, y con el aviso «76 compras no tienen forma de pago…» y [Ver en Registro]. Pruebas nuevas **PAG-01 a PAG-04** y **XLS-19**.
  - **Nueva compra:** tarjeta «Forma de pago» obligatoria (cinco modalidades, partes con fecha probable y monto, casilla «Pagos con IGV» y un pie con el cuadre que solo avisa). Este mapa no guarda compras salvo en ESC-04, que ahora pide llenar la forma de pago.
  - **Registro:** chip ámbar «Sin forma de pago» y filtro «Forma de pago» en «Más filtros» (`forma_pago=sin`). En el detalle, la tarjeta «Forma de pago» (o el aviso «Esta compra no tiene forma de pago…» con «Completar forma de pago»), [Marcar pagado] en las compras con OC emitida y [Desmarcar] para A, P y G. **Este mapa no pulsa ninguno**: escribirían en compras reales. Proponer y emitir la OC piden la forma de pago (`409 sin_forma_de_pago`).
  - **El recorrido que escribe** (crear compras con forma de pago, proponer, emitir, marcar, desmarcar, importar y cancelar) es la sección BK de `docs/pruebas/cowork-checklist.md`, con Javier y registros «PRUEBA-08P-n».
  - **Pruebas automáticas nuevas** (vitest, no las corre este mapa): `tests/compras.pagos.reglas.test.ts`, `compras.pagos.handlers.test.ts`, `compras.pagos.importar.test.ts`, `compras.pagos.pantalla.test.ts`, `compras.pagos.correcciones-qa.test.ts`, `pagos.hoja.test.ts` y `pagos.hoja.pantalla.test.ts`.
  - **Cambiadas:** GEN-01, GEN-02, GEN-03 (totales de §3.1), REG-01, REG-02, REG-03, REG-05, ESC-04 y la versión de §7. **Nuevas:** PAG-01 a PAG-04 y XLS-19. **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.39.2`, repetir GEN-01 a GEN-03 y REG-01 a REG-03 y hacer PAG-01 a PAG-04 y XLS-19.
- **Qué cambió en la 0.39.2 · Sin OC**: en el detalle de un embarque, el número de cada compra del bloque «Por ingresar» es un enlace a su ficha en Registro. Ninguna prueba cambia.
- **Qué cambió en la 0.39.1 · Sin OC** (Viajes y embarques e Inicio; el Flujo, la Mesa y el Excel de embarques no cambian ninguna cifra):
  - **Embarques:** los embarques con compras sin OC emitida (en borrador) entran en «Con pendiente» con su cifra y su mes: el chip pasa de 23 a 42 y 3 embarques locales pasan a «Retrasado». Lo sin OC emitida va en un tono más claro del color del mes; una tarjeta con todo sin OC emitida lleva la insignia «Sin OC emitida» y dice «Ingreso pendiente» a secas, y la leyenda suma «Tono claro = sin OC emitida.». Las cifras dicen «de ellas N sin OC emitida» y el desglose, «mar-2027 · 400 u (100 sin OC emitida)». En el detalle de un embarque sin nada con OC emitida no aparece [Validar].
  - **Por cerrar e Inicio:** un embarque con algo sin OC emitida vencido entraría en «Por cerrar» sin [Cerrar] (se reprograma) y en Inicio en un aviso propio con «Reprogramar en «Por cerrar»». Hoy no hay ninguno: este mapa no lo ve; lo probaron QA con datos inventados y el hito BJ del checklist.
  - **Pruebas automáticas nuevas** (vitest, no las corre este mapa): `tests/agrupadores.sin-oc.test.ts` (reglas: qué cuenta, retrasos, «Por cerrar», bloqueo del cierre, reprogramar, fechas, Flujo, validación, Inicio y Mover o partir) y `tests/agrupadores.sin-oc.pantalla.test.ts` (textos y vista de las tarjetas, el detalle, «Por cerrar» e Inicio).
  - **Cambiadas:** GEN-01, GEN-02, VYE-01 y la versión de §7. **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.39.0`, repetir GEN-01, GEN-02 y VYE-01.
- **Qué cambió en la 0.39.0 · Importador** (el importador de compras y Maestros › Marcas; ninguna cifra cambia):
  - **Importar compras:** la vista previa corrige en pantalla, sin volver a subir el archivo, la marca, el género, mundo y línea, la llegada, las entregas, el viaje y el embarque («Por corregir», columna «Corregir» y chip «Se corrigen aquí» en «Filas con errores»), y crea ahí mismo la marca, el viaje o el embarque que no existen. Plegable «¿Cómo lleno el archivo?» bajo el título y «Descargar archivo corregido». Este mapa no sube archivos ni crea maestros (escribiría en producción): el recorrido completo es la sección BH del checklist, con registros «PRUEBA 08N».
  - **Plantilla:** sin la columna `AGRUPACION_MARCA` ni la hoja `AGRUPACIONES`; INSTRUCCIONES empieza con «CÓMO LLENAR EL ARCHIVO»; LLEGADA y ENTREGAS en formato Texto.
  - **Maestros › Marcas:** chip «Creadas al importar» (con 0 hasta que alguien cree una marca desde el importador).
  - **Cambiadas:** GEN-01, GEN-02, REG-04, MAE-04, XLS-04 y la versión de §7. **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.38.1`, repetir GEN-01, GEN-02, REG-04, MAE-04 y XLS-04.
- **Qué cambió en la 0.38.1 · Temporada** (solo Necesidades de compra; las demás pantallas no cambian ninguna cifra):
  - **Líneas de temporada.** Las de verano e invierno (según la marca de su agrupación de estacionalidad) ya no piden en el último tramo de la temporada más de lo que falta para agotarse al fin (verano en abril, invierno en septiembre): los meses dicen «hasta abr» o «cubre hasta abr». Fuera de temporada se reponen a IMI 5 de su venta baja, con «fuera de temp.». Las de todo el año dan lo mismo que en la 0.37.0.
  - **Pantalla:** bloque plegado «Líneas de temporada» en la barra (interruptor «Agotar las líneas de temporada», fines de verano e invierno e IMI objetivo fuera de temporada), línea gris que explica el diente de sierra, columna y chip «Temporada», filtro y «Agrupar por › Temporada», línea «Sin agotar… serían N u» en el KPI «Total sugerido», «Tratar como» en el panel y parámetros de temporada en el Excel.
  - **Pruebas nuevas NEC-08 a NEC-12**; **cambiadas** GEN-01, GEN-02, XLS-18 y la versión de §7. El hito con Javier es la sección BI del checklist; «Guardar como predeterminados» sigue sin probarse en producción (NEC-06).
- **Qué cambió en la 0.38.0 · Embarques** (Viajes y embarques; ninguna cifra cambia sin que alguien mueva o parta): botón «Mover o partir…» en cada tarjeta de embarque con algo por ingresar, en la cabecera del detalle y al marcar filas de sus asignaciones, para los cuatro roles. «Mover OC a otro embarque» lleva la OC entera (todas sus líneas, de todos los paquetes) a otro embarque planificado o en tránsito; «Partir ingreso» pasa una parte a otra tanda del mismo contenedor, con su propia fecha de ingreso al stock, o a un embarque nuevo que nace planificado. Los dos piden causa y motivo y no se aplican sin vista previa. Su recorrido completo es la sección BG del checklist (escribe datos: solo con nombres «PRUEBA BG»).
- **Qué cambió en la 0.37.2 · Fechas**: en el detalle de un embarque, la tarjeta «Programación de fechas» (los cinco hitos, con «Cambiar fechas») es la segunda, justo debajo de la cabecera.
- **Qué cambió en la 0.37.1 · Selección**: en «Viajes y embarques › Sin agrupador» y en el detalle de un viaje, la casilla del encabezado de cada tabla marca de una vez todo lo filtrado; «Asignar a embarque… (n)» cuenta solo lo marcado que se ve.
- **Qué cambió en la 0.37.0 · Necesidades** (pantalla nueva; ninguna cifra de las demás pantallas cambia):
  - **Menú:** Compras suma «Necesidades de compra» después de «Flujo mensual», para los cuatro roles (§3.1: Compras pasa de 6 a 7 entradas).
  - **Pantalla nueva `/compras/necesidades`:** qué conviene comprar por línea × agrupación de marca y mes para no bajar del punto de reposición y volver al IMI objetivo (IMI a 3 meses). Barra de parámetros, cinco KPIs, gráfico «Sugerido por mes», tabla agrupada, panel del flujo de cada línea con ajustes de sesión y «Descargar Excel». Sus sugeridas no tienen por qué coincidir con las de Huecos. Pruebas nuevas **NEC-01 a NEC-07** y **XLS-18**. «Guardar como predeterminados» escribe y no se deshace (NEC-06, **SALTAR EN PRODUCCIÓN**); el hito con Javier está en la sección BF de `docs/pruebas/cowork-checklist.md`.
  - **Cambiadas**: GEN-01/GEN-02 (versión), GEN-03 (totales de §3.1) y la versión de §7.
  - **Ya no aplica** ninguna prueba. Si una corrida empezó en una versión anterior, repetir GEN-01 a GEN-03, NEC-01 a NEC-07 y XLS-18.
- **Qué cambió en la 0.36.0 · SEG 1** (seguridad; ninguna cifra ni permiso de pantalla cambia, y publicar no cierra ninguna sesión):
  - **Pie del menú:** junto a «Cerrar sesión» aparece «Mi cuenta» (con ícono), que abre `/cuenta` con los datos de la persona en solo lectura y el cambio de la propia contraseña. Este mapa no cambia contraseñas (escribiría en cuentas reales): eso va en la sección BC de `docs/pruebas/cowork-checklist.md`, con Javier y usuarios «PRUEBA SEG1».
  - **«Cerrar sesión»** cierra solo el dispositivo donde se pulsa.
  - **Usuarios (A):** pestañas «Usuarios» e «Historial»; el Historial dice quién creó, cambió o eliminó a quién y cuándo. En la fila propia, «Mi cuenta» en lugar de «Clave». El diálogo «Clave» de otra persona avisa «Se cerrarán sus sesiones abiertas.». Con G no aparece la pestaña «Historial».
  - **Si se repite muy seguido** un Recalcular, una importación o un cálculo, puede salir «Hiciste muchas solicitudes de este tipo en poco tiempo. Espera … y vuelve a intentarlo.». En una corrida normal no debería verse; si se ve, es un hallazgo con la pantalla y la hora.
  - **La CSP ahora frena:** cualquier «Refused» o «Content Security Policy» en la consola es un hallazgo importante.
  - **Cambiadas**: GEN-01/GEN-02 (versión y «Mi cuenta»), GEN-05 (solo este dispositivo), ADM-01 (pestaña «Historial» y «Mi cuenta» en la fila propia), ADM-02 (sin «Historial»), ADM-03 (aviso de sesiones) y la versión de §7. **Nueva:** GEN-06 («Mi cuenta», solo lectura).
  - **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.35.7`, repetir GEN-01, GEN-02, ADM-01 y ADM-02 y hacer GEN-06.
- **Qué cambió en la 0.35.8 · Búsqueda** (arreglo urgente): los buscadores que esperan a que se termine de escribir (Flujo, Inicio › Cobertura y la barra de filtros de Compras) volvieron a filtrar en Chrome, Edge y Android; desde el 8-dic no confirmaban nada. Si una corrida empezó en la `0.35.7`, repetir FLU-06, INI-06 y REG-01 en Chrome.
- **Qué cambió en la 0.35.7 · Contactos** (contacto del proveedor obligatorio para cargar compras; ninguna cifra cambia):
  - **Regla nueva:** sin un contacto con nombre, teléfono (6 dígitos o más) y correo, no se emite la OC, no se importa y no se editan la cabecera ni las líneas de una compra con OC. Crear borradores sigue libre y las compras creadas antes de publicar quedan exentas. Este mapa no ejercita el bloqueo (escribiría en compras reales): eso va en la sección BE de `docs/pruebas/cowork-checklist.md`, con Javier y registros «PRUEBA 08K».
  - **Proveedores:** chip «Sin contacto para compras (N)», que ordena la lista por «Compras», y badge rojo «Sin contacto para compras»; «Ficha incompleta» pasa a ámbar y unos pocos proveedores que figuraban completos ahora la llevan.
  - **Registro:** el detalle de una compra cuyo proveedor no tiene contacto muestra un aviso con «Completar contacto» (informativo en las compras anteriores a la publicación); en Nueva compra, el selector marca «sin contacto completo» y «Crear «X»» abre un alta corta con contacto opcional. La plantilla suma la columna `CONTACTO PARA COMPRAS` en la hoja `PROVEEDORES`.
  - **Cambiadas**: GEN-01/GEN-02 (versión), REG-02 (aviso de contacto), REG-03 (marca en el selector), PRV-01 (chip y badges), XLS-04 (columna nueva) y la versión de §7.
  - **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.35.6`, repetir GEN-01, GEN-02, REG-02, REG-03, PRV-01 y XLS-04.
- **Qué cambió en la 0.35.6 · UX 12** (tarjetas de embarque y un permiso de Proveedores; ninguna cifra cambia):
  - **Viajes y embarques:** en «Embarques» y en «Por cerrar», cada tarjeta de embarque lleva arriba una banda del color del mes en que entra al stock (cinco colores en secuencia: dos meses seguidos nunca coinciden; cancelados y sin mes en gris), con una leyenda sobre la rejilla. Las cifras van en recuadros con íconos y la insignia de estado pasa debajo de la banda. El detalle del embarque no cambia.
  - **Proveedores:** el botón «Excel» solo aparece con A. Con P, C y G ya no está; la lista y la ficha no cambian.
  - **Cambiadas**: GEN-01/GEN-02 (versión), VYE-01 (banda de color y leyenda), VYE-03 (leyenda de «Por cerrar»), PRV-01 («Excel» solo con A), XLS-12 (solo A) y la versión de §7.
  - **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.35.5`, repetir GEN-01, GEN-02, VYE-01, VYE-03, PRV-01 y XLS-12.
- **Qué cambió en la 0.35.5 · UX 10** (accesibilidad y textos; ninguna cifra ni permiso cambia):
  - **Textos:** «Claudio» pasa a «motor por tienda» («Motor», «Recalcular el motor») y «Luis» a «Plan comercial» en la Mesa, Inicio, avisos y Excel; ya no salen códigos «M3»–«M8» fuera de «Acerca de»; «Carga de venta, costo y stock» pasa a «Carga de venta y stock»; «escrito por Javier» pasa a «escrito a mano». Las columnas del Excel de la Mesa «Cierre … Claudio con ajustes», «Cierre … Luis», «… tiendas Claudio con ajustes» y «… tiendas Luis» pasan a «motor con ajustes» y «plan comercial».
  - **Inicio:** cada celda de IMI lleva un glifo (▼▼ Quiebre, ▼ Bajo, nada en Sano, ▲ Exceso); «Nueva compra» va a la derecha del título «Pendientes» y, sin pendientes, se lee «Sin pendientes».
  - **Formularios de Compras:** al guardar con datos que faltan aparece «Hay *n* datos por corregir» junto al botón y los campos se marcan en rojo; los rótulos obligatorios llevan un «*» aparte y la leyenda «Los campos con * son obligatorios.».
  - **Todas las pantallas:** el primer Tab muestra «Saltar al contenido»; los bordes de los campos son más oscuros.
  - **Cambiadas**: GEN-01/GEN-02 (versión), INI-10 («Nueva compra» junto al título y «Sin pendientes»), MES-01, MES-02, MES-03 y MES-05 (nombres nuevos), VST-01 (título), ESC-04 (rótulos sin «*» pegado) y la versión de §7.
  - **Ya no aplica** ninguna prueba. Si una corrida empezó en la `0.35.4`, repetir GEN-01, GEN-02, INI-10, MES-01 a MES-03 y VST-01.
- **Qué cambió en la 0.35.4 · UX 9** (solo Inicio; el resto de la app no cambia):
  - **Inicio › «Cobertura por línea»**: en la fila de filtros aparece «Banda al cierre de *mes*» con cuatro casillas (Quiebre, Bajo, Sano y Exceso), cada una con su conteo; se pueden marcar varias y van en la URL (`banda=`). La banda es la del primer mes de la grilla, no la del mes del indicador. Con alguna marcada, todos los subtotales abren y sale una nota bajo los filtros. «Quitar filtros» también las limpia. El Excel no cambia. Prueba nueva **INI-16**.
  - **«Ver cobertura»** (bajo el saludo) ya no solo baja a la sección: abre la grilla con Quiebre y Exceso marcadas; «Atrás» vuelve sin filtro.
  - **Cambiadas**: GEN-01/GEN-02 (versión), INI-06 («Quitar filtros» también limpia las bandas), INI-15 («Ver cobertura» filtra), XLS-01 (aclara que la banda tampoco filtra el Excel) y la versión de §7.
  - **Ya no aplica** ninguna prueba: no se quitó nada.
  - Si una corrida empezó en la `0.35.3`, lo ya probado fuera de Inicio sigue valiendo; repetir GEN-01, INI-06, INI-15, INI-16 y XLS-01.
- **Qué cambió en la 0.35.3 · REND 1** (solo rendimiento; no cambia nada de lo que se ve):
  - **Proyección, Seguimiento, Dirección y Maestros** deberían abrir más rápido, sobre todo la segunda vez. Las cifras, los textos y lo que ve cada rol son los de la `0.35.2`.
  - **Cambiadas**: GEN-01/GEN-02 (versión) y la versión de §7. Ninguna prueba nueva: la medición de tiempos y el renombrado de un maestro van en la sección AX de `docs/pruebas/cowork-checklist.md`, con Javier.
  - **Ya no aplica** ninguna prueba: no se quitó nada.
  - Si una corrida empezó en la `0.35.2`, lo ya probado sigue valiendo; repetir GEN-01, PRO-01 e INI-01 y anotar el tiempo de carga de Proyección y Dirección. Si alguna cifra difiere de la corrida anterior, es **bloqueante**.
- **Qué cambió en la 0.35.2 · UX 8** (cabecera de Inicio y un arreglo del celular; el resto de la app no cambia):
  - **Inicio**: el título ya no es «Hola, *nombre completo*», sino una frase según la hora de Lima con solo el nombre de pila («Buenos días, *nombre*», «¿Qué tal, *nombre*?»…); «Entraste como …» sigue, en letra chica. Debajo, la línea nueva «Tienes el X% de tus líneas fuera de rangos aceptables», con su desglose y «Ver cobertura». Prueba nueva **INI-15**.
  - **«¿Cómo se lee esta pantalla?»**: en el celular ya no abre un hueco entre renglones (todas las pantallas que lo tienen). Se mira en INI-11.
  - **Cambiadas**: GEN-01/GEN-02 (versión), ACC-01 (Inicio ya no siempre dice «Hola»), INI-01 (cabecera), INI-11 (celular) y la versión de §7.
  - **Ya no aplica** ninguna prueba: no se quitó nada.
  - Si una corrida empezó en la `0.35.1`, lo ya probado fuera de Inicio sigue valiendo; repetir GEN-01, INI-01, INI-11 e INI-15.
- **Qué cambió en la 0.35.0 · M7** (Proyección y Flujo; el resto de la app no cambia):
  - **Proyección › «Recalcular»**: lee la venta en tandas más chicas y reintenta una vez la que se corta por tiempo (el recálculo del 12-dic falló en la décima tanda). Mientras calcula, la cabecera muestra una **barra de avance** por etapas («Preparando…», «Leyendo la venta: *n* de *N*», «Calculando», «Guardando: *n* de *M*»), con porcentaje y «Empezó hace …». Si se apaga la pantalla del teléfono o se corta la red, al volver la barra sigue con la nota «… el cálculo sigue en el servidor». Prueba nueva **PRO-09** (escribe: **solo con el «sí» de Javier**).
  - **Flujo › «Buscar fila»**: el campo trae un botón «×» («Borrar búsqueda») y **«Quitar filtros» vuelve a conservar la búsqueda** (en la 0.34.1 la borraba). Prueba nueva **FLU-06**.
  - **Cambiadas**: GEN-01/GEN-02 (versión), PRO-08 («Recalcular» se prueba aparte, en PRO-09) y la severidad de §7.
  - **Ya no aplica** ninguna prueba: no se quitó nada. Lo que la 0.34.1 decía de «Quitar filtros» y la búsqueda del Flujo queda reemplazado por FLU-06.
  - Si una corrida empezó en la `0.34.1`, lo ya probado sigue valiendo; repetir GEN-01, FLU-06, PRO-01 y, si Javier lo autoriza, PRO-09.
- **Qué cambió en la 0.34.1 · M16** (solo arreglos): Excel de la Mesa con la hoja `cobertura` (XLS-08), historial de la Mesa con nombres, filtros de Marcas al barrer que se conservan, «Quitar filtros» del Flujo que borra la búsqueda, decimales con punto en Conjuntos y pestañas sin barra ▲▼. Lo probado en la 0.34.0 sigue valiendo; repetir GEN-01, XLS-08, MBA-01 y FLU (filtros). *(El arreglo de «Quitar filtros» con la búsqueda se revirtió en la 0.35.0.)*
- **Qué cambió en la 0.34.0 · M16** (solo Inicio; el resto de la app no cambia):
  - **Nueva tarjeta** «Desempeño por agrupación de marca», debajo de «Desempeño por género», con la fila «Todas las agrupaciones», el «% de la venta» de cada agrupación y el selector «Cruzar con» (— / Género / Comprador). Pruebas nuevas: **INI-12, INI-13 e INI-14**.
  - **Excel de Inicio**: suma la hoja `por_agrupacion` (XLS-01, cambiada).
  - **Cambiadas**: GEN-01/GEN-02 (versión), INI-03 (ahora son tres tarjetas debajo del resumen), INI-05 (la tarjeta nueva también sigue «Mis GM»), INI-11 (celular), HUE-01 (aclaración de los chips con el Planner) y la severidad de §7.
  - **Ya no aplica** ninguna prueba: no se quitó nada.
  - Si una corrida empezó en la `0.33.6`, lo ya probado fuera de Inicio sigue valiendo; repetir solo GEN-01 e Inicio (INI-01 a INI-14) y XLS-01.
- **Para quién es:** una sesión con navegador y sesión iniciada, sin acceso al código. Lo que se pulsa o se lee va entre «comillas», tal como sale en pantalla; si un texto no es seguro, se describe («el botón de guardar del formulario»).

---

## 1. Reglas de seguridad (obligatorias; leer antes de empezar)

1. **Producción tiene datos reales de Lukers.** Ninguna prueba cambia un dato real.
2. Las `ESCRIBE` permitidas usan **registros de prueba** cuyo nombre empieza con **«PRUEBA»** y la fecha (`PRUEBA-2026-12-12`), y se deshacen al terminar desde la pantalla, como dice cada prueba.
3. **Nunca:**
   - cerrar ni archivar una proyección;
   - aprobar láminas reales ni escribirlas a la proyección;
   - cambiar decisiones de proyección reales;
   - borrar montos, aprobaciones, ajustes ni retiros de la Mesa;
   - importar archivos reales (en un importador, como mucho se previsualiza; **nunca** se pulsa «Aplicar»);
   - cambiar el rol, desactivar ni cambiar la contraseña de usuarios reales;
   - enviar correos a usuarios reales (aprobación SA por correo, SA externos).
   Esas pruebas van marcadas **SALTAR EN PRODUCCIÓN**: no se pulsa el botón; solo se comprueba si está según el rol y se anota lo que se vería.
4. Ningún botón que guarde, apruebe, recalcule, cierre, cancele, elimine o desactive se pulsa fuera de una prueba `ESCRIBE` permitida (§6). Las pruebas SALTAR de cada área nombran los botones prohibidos de esa pantalla.
5. **Contraseñas:** nunca en el informe, el chat ni una captura (se tapan). Tampoco se copian correos de personas reales.
6. **Cifras y nombres reales:** se resumen («trae 14 filas»); no se copian cifras de venta o costo ni marcas.
7. **Si un paso falla:** captura, texto exacto del error (y de la consola, si se ve) y URL; se reintenta como mucho una vez, no se «arregla» y se sigue con la **prueba siguiente**.
8. **Ante un diálogo que el mapa no menciona**, se elige la opción que no guarda («Volver», «Cancelar» o «Salir sin guardar») y se anota.
9. Antes de cada `ESCRIBE` permitida, se confirma que el registro que se va a tocar empieza con «PRUEBA». Si no es así, la prueba se salta.

## 2. Preparación

| Paso | Qué hacer |
|---|---|
| P-1 | Abrir la URL. Si sale la pantalla de ingreso (campos «Correo» y «Contraseña», botón «Ingresar»), no hay sesión: detenerse y avisar. |
| P-2 | Al pie del menú leer el nombre, el rol («Administrador», «Planner», «Comprador» o «Gerente de compras») y la versión. **El rol decide qué pruebas aplican.** |
| P-3 | Otros roles: con usuarios de prueba que Javier entrega por fuera del chat («Cerrar sesión» e ingresar). Sin el rol, la prueba es **⏭ no ejecutada (rol no disponible)**. |
| P-4 | En celular (o a 375 px), el menú se abre con ☰ («Abrir menú») y se cierra con «Cerrar menú». |

**Abreviaturas de rol:** **A** = admin («Administrador»), **P** = planner («Planner»), **C** = comprador («Comprador»), **G** = gerente_compras («Gerente de compras»).

---

## 3. Matriz de menú por rol

Inicio va fijo arriba; debajo, los bloques plegables «Compras», «Planificación», «Maestros» y «Administración» (plegados muestran su número de entradas). Los subtítulos («Decidir», «Proyección», «Datos»; «Consulta», «Configuración») solo salen si el bloque tiene dos o más grupos para el rol.

### 3.1 Entradas visibles

| Bloque · grupo | Entrada (texto del menú) | Ruta | A | P | C | G |
|---|---|---|:-:|:-:|:-:|:-:|
| (fijo) | Inicio | `/` | ✔ | ✔ | ✔ | ✔ |
| Compras | Huecos | `/compras` | ✔ | ✔ | ✔ | ✔ |
| Compras | Flujo mensual | `/compras/flujo` | ✔ | ✔ | ✔ | ✔ |
| Compras | Necesidades de compra | `/compras/necesidades` | ✔ | ✔ | ✔ | ✔ |
| Compras | Registro de compras | `/compras/registro` | ✔ | ✔ | ✔ | ✔ |
| Compras | Pagos comprometidos | `/compras/pagos` | ✔ | ✔ | ✔ | ✔ |
| Compras | Viajes y embarques | `/compras/agrupadores` | ✔ | ✔ | ✔ | ✔ |
| Compras | Proformas | `/compras/proformas` | ✔ | ✔ | ✔ | ✔ |
| Compras | Fotos | `/compras/fotos` | ✔ | ✔ | ✔ | ✔ |
| Compras | Proveedores | `/compras/proveedores` | ✔ | ✔ | ✔ | ✔ |
| Planificación · Decidir | Mesa de decisión anual | `/planificacion/mesa` | ✔ | ✔ | — | ✔ |
| Planificación · Decidir | Seguimiento mensual | `/planificacion/seguimiento` | ✔ | ✔ | — | ✔ |
| Planificación · Decidir | Aprobación de dirección | `/planificacion/aprobacion-direccion` | ✔ | ✔ | — | ✔ |
| Planificación · Proyección | Proyección de unidades | `/planificacion/proyeccion` | ✔ | ✔ | — | ✔ |
| Planificación · Proyección | Crecimiento por género y mundo | `/planificacion/curvas-estacionalidad?pestana=genero-mundo` | ✔ | ✔ | — | ✔ |
| Planificación · Proyección | Marcas al barrer por línea | `/planificacion/marcas-barrer` | ✔ | ✔ | — | ✔ |
| Planificación · Datos | Carga de venta y stock | `/planificacion/venta-stock` | ✔ | ✔ | — | ✔ |
| Planificación · Datos | Curvas de estacionalidad | `/planificacion/curvas-estacionalidad` | ✔ | ✔ | — | ✔ |
| Maestros · Consulta | Árbol de producto | `/maestros/arbol` | ✔ | ✔ | ✔ | ✔ |
| Maestros · Consulta | Responsables género-mundo | `/maestros/responsables` | ✔ | ✔ | ✔ | ✔ |
| Maestros · Consulta | Precios objetivo | `/maestros/precios-objetivo` | ✔ | ✔ | ✔ | ✔ |
| Maestros · Configuración | Marcas y agrupaciones | `/maestros/marcas` | ✔ | ✔ | — | ✔ |
| Maestros · Configuración | Agrupaciones de estacionalidad | `/maestros/estacionalidad` | ✔ | ✔ | — | ✔ |
| Maestros · Configuración | Revisión de estacionalidad por línea | `/maestros/agrupacion-gmle` | ✔ | ✔ | — | ✔ |
| Maestros · Configuración | Tiendas y aperturas | `/maestros/tiendas` | ✔ | ✔ | — | ✔ |
| Maestros · Configuración | Intercompany | `/maestros/intercompany` | ✔ | ✔ | — | ✔ |
| Administración | Usuarios | `/usuarios` | ✔ | — | — | ✔ (solo lectura) |
| Administración | Aprobadores de compras | `/administracion/aprobadores` | ✔ | — | — | ✔ (solo lectura) |
| Administración | Motor de IA | `/administracion/ia` | ✔ | — | — | — |

**Totales por bloque.**

| Rol | Bloques y entradas | Bloques del menú desplegados la primera vez (todos los roles entran en Inicio, `/`) |
|---|---|---|
| A | Compras 9, Planificación 8, Maestros 8 y Administración 3 | Compras y Planificación |
| P | Compras 9, Planificación 8 y Maestros 8 | Planificación |
| C | Compras 9 y Maestros 3 (sin subtítulo) | Compras |
| G | Compras 9, Planificación 8, Maestros 8 y Administración 2 | Compras |

**Rutas que no están en el menú pero se pueden abrir:**
- `/acerca` (los cuatro roles, desde la versión del pie);
- `/administracion/mesa-importar` (solo A, desde Mesa › Láminas);
- `/planificacion/proyeccion/fotos` (y `/comparar`) y `/maestros/arbol/catalogos` (A, P y G).

### 3.2 Rutas que deben negarse al escribir la URL a mano

**Qué se ve:** vuelve a **Inicio**; puede verse un instante «Esta pantalla no está disponible para tu rol. Volviendo al inicio…», nunca datos de la pantalla negada.

| Rol | Rutas negadas (deben llevar a Inicio) |
|---|---|
| C | `/planificacion/mesa`, `/planificacion/seguimiento`, `/planificacion/aprobacion-direccion`, `/planificacion/proyeccion`, `/planificacion/proyeccion/fotos`, `/planificacion/curvas-estacionalidad`, `/planificacion/marcas-barrer`, `/planificacion/venta-stock`, `/maestros/marcas`, `/maestros/estacionalidad`, `/maestros/agrupacion-gmle`, `/maestros/tiendas`, `/maestros/intercompany`, `/maestros/arbol/catalogos`, `/usuarios`, `/administracion/aprobadores`, `/administracion/ia`, `/administracion/mesa-importar` |
| P | `/usuarios`, `/administracion/aprobadores`, `/administracion/ia`, `/administracion/mesa-importar` |
| G | `/administracion/ia`, `/administracion/mesa-importar` |
| A | ninguna |

**Las API también niegan** (JSON con `"error"`, sin datos):
- `/api/proyeccion` o `/api/seguimiento` con C: «Tu rol es de solo lectura.»;
- `/api/usuarios` con P o C: «Tu rol no puede ver usuarios.»;
- `/api/ia/configuracion` con P, C o G: «Requiere permisos de administrador.»

Solo con roles rechazados: con uno permitido trae datos reales y **no se abre**.

---

## 4. Orden de ejecución recomendado

1. **Preparación** (§2) y **GEN** (menú, versión y sesión).
2. **ACC** con cada rol disponible.
3. **Lectura por módulo**, en este orden: INI → HUE → FLU → NEC → REG → PAG → VYE → PRF → FOT → PRV → PRO → MES → SEG → DIR → CUR → MBA → VST → MAE → ADM.
4. **XLS** (descargas; solo lectura).
5. **SALTAR EN PRODUCCIÓN**: solo mirar si el botón está, sin pulsarlo.
6. **ESC** (§6), de ESC-01 a ESC-04, deshaciendo cada una antes de la siguiente.
   Al final, y solo con el «sí» de Javier en ese momento, **PRO-09** («Recalcular» con su barra de avance).
7. **Informe final** (§7).

Si falta tiempo, se recorta por el final; nunca ACC ni INI.

---

## 5. Pruebas por área

### GEN · Menú, versión y sesión

#### GEN-01 · Versión al pie del menú
- **Rol:** cualquiera (repetir con cada rol disponible)
- **Pantalla:** menú lateral (cualquier ruta)
- **Pasos:** 1) Abrir Inicio. 2) Mirar el pie del menú lateral.
- **Resultado esperado:** se lee `v0.41.0 · Proformas` (o la anterior, si todavía no se publicó: ver el inicio). Junto a la versión aparecen el nombre del usuario, la etiqueta del rol, «Mi cuenta» (con ícono) y «Cerrar sesión», cada uno en una sola línea. Si la versión es otra, **detener todo** y avisar.
- **Tipo:** SOLO LECTURA

#### GEN-02 · «Acerca de Vector2» desde la versión
- **Rol:** cualquiera
- **Pantalla:** pie del menú → `/acerca`
- **Pasos:** 1) Pulsar la versión del pie. 2) Leer el título y la primera línea.
- **Resultado esperado:**
  - abre «Acerca de Vector2», con el texto «Versión 0.41.0 · Proformas. Vector2 se está construyendo módulo por módulo; este es el estado de los módulos.» y la tarjeta «Fase 1 · Cimientos y maestros»;
  - con A, P o G aparece además «Fase 2 · Datos de venta y planificación»; con C no aparece;
  - ninguna entrada del menú queda marcada.
- **Tipo:** SOLO LECTURA

#### GEN-03 · Entradas del menú por rol
- **Rol:** cada rol disponible
- **Pantalla:** menú lateral
- **Pasos:** 1) Desplegar todos los bloques. 2) Anotar las entradas de cada bloque y sus subtítulos.
- **Resultado esperado:** coincide exactamente con §3.1, en entradas, orden, subtítulos y totales. Con C, Maestros no tiene subtítulo «Consulta».
- **Tipo:** SOLO LECTURA

#### GEN-04 · Plegado de bloques y menú en celular
- **Rol:** cualquiera
- **Pantalla:** menú lateral (laptop y 375 px)
- **Pasos:** 1) Plegar «Maestros» pulsando su título. 2) Recargar. 3) Abrir «Árbol de producto». 4) A 375 px, abrir ☰, elegir «Flujo mensual», volver a abrir ☰ y pulsar fuera.
- **Resultado esperado:**
  - plegado, el título muestra el total (8 con A, P y G; 3 con C) y sigue plegado tras recargar;
  - al abrir una entrada de Maestros, el bloque se despliega y la entrada queda marcada;
  - en el celular, el menú se cierra al elegir una entrada y al pulsar fuera, sin desplazamiento horizontal.
- **Tipo:** SOLO LECTURA (el plegado es una preferencia del navegador)

#### GEN-05 · Cerrar sesión (al final de la corrida)
- **Rol:** cualquiera
- **Pantalla:** pie del menú
- **Pasos:** 1) Pulsar «Cerrar sesión». 2) Escribir a mano `/compras`.
- **Resultado esperado:**
  - el botón dice «Saliendo…» y lleva a la pantalla de ingreso;
  - la URL `/compras` también lleva a la pantalla de ingreso, sin mostrar datos;
  - desde la 0.36.0 cierra **solo este dispositivo**: si el mismo usuario tiene otra sesión abierta (otro navegador o el teléfono), esa sigue dentro.
  - **Hacerla solo al final**, o si hay credenciales para volver a entrar.
- **Tipo:** SOLO LECTURA

#### GEN-06 · Mi cuenta (solo lectura)
- **Rol:** cada rol disponible
- **Pantalla:** pie del menú → `/cuenta` · «Mi cuenta»
- **Pasos:** 1) Pulsar «Mi cuenta» en el pie del menú. 2) Leer «Tus datos» y el bloque «Cambiar contraseña». **No guardar.**
- **Resultado esperado:**
  - «Tus datos» muestra nombre, correo y rol, sin campos editables, y la línea «Para cambiar tu nombre o tu correo, pídeselo a un administrador.»;
  - «Cambiar contraseña» tiene «Contraseña actual», «Contraseña nueva» (con la pista «Mínimo 8 caracteres.») y la repetición, y el aviso «Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.»;
  - **no se copian correos** al informe.
- **Tipo:** SOLO LECTURA (cambiar la contraseña se prueba en la sección BC del checklist, con Javier)

### ACC · Acceso por rol

#### ACC-01 · Comprador: rutas negadas
- **Rol:** C
- **Pantalla:** barra de direcciones
- **Pasos:** 1) Escribir una por una las rutas de la fila C de §3.2. 2) Esperar 3 s en cada una.
- **Resultado esperado:** cada una termina en Inicio (el saludo con el nombre de pila y «Entraste como **Comprador**.»), como dice §3.2; nunca una tabla, el título de la pantalla negada ni un error 500.
- **Tipo:** SOLO LECTURA

#### ACC-02 · Planner: rutas negadas
- **Rol:** P
- **Pantalla:** barra de direcciones
- **Pasos:** las 4 rutas de la fila P de §3.2.
- **Resultado esperado:** como ACC-01.
- **Tipo:** SOLO LECTURA

#### ACC-03 · Gerente: rutas negadas y permitidas
- **Rol:** G
- **Pantalla:** barra de direcciones
- **Pasos:** 1) Abrir `/administracion/ia` y `/administracion/mesa-importar`. 2) Abrir `/usuarios` y `/administracion/aprobadores`.
- **Resultado esperado:**
  - las rutas del paso 1 llevan a Inicio;
  - `/usuarios` abre «Usuarios» con «Vista de solo lectura: solo un administrador gestiona usuarios.» y sin el formulario «Nuevo usuario»;
  - `/administracion/aprobadores` abre «Aprobadores de compras» con «Solo un administrador designa aprobadores.»
- **Tipo:** SOLO LECTURA

#### ACC-04 · Rutas abiertas a todos por prefijo
- **Rol:** C
- **Pantalla:** barra de direcciones
- **Pasos:** abrir `/acerca`, `/compras/registro/nueva` y `/maestros/precios-objetivo`.
- **Resultado esperado:**
  - `/acerca` abre;
  - `/compras/registro/nueva` redirige a «Registro de compras» con el formulario «Nueva compra» abierto: **no guardar**, salir con «Volver a Compras» → «Salir sin guardar»;
  - `/maestros/precios-objetivo` abre «Precios objetivo».
- **Tipo:** SOLO LECTURA

#### ACC-05 · API niega por rol
- **Rol:** C (y P para `/api/usuarios`)
- **Pantalla:** barra de direcciones
- **Pasos:** abrir las rutas `/api/...` de §3.2 del rol.
- **Resultado esperado:** JSON `{"error":"…"}` con el texto de §3.2, sin datos.
- **Tipo:** SOLO LECTURA

#### ACC-06 · Botones de escritura ocultos al comprador
- **Rol:** C
- **Pantalla:** varias
- **Pasos:** 1) Abrir «Árbol de producto». 2) Abrir «Responsables género-mundo». 3) Abrir «Precios objetivo». 4) Abrir «Flujo mensual». 5) Abrir un proveedor desde «Proveedores» con «Ver más».
- **Resultado esperado:**
  - en Árbol no están «Catálogos», «Importar archivo» ni las pestañas «Árbol» / «Importar archivo»;
  - en Responsables se lee «Vista de solo lectura. Ves a quién le toca cada combinación; el reparto lo hace planeamiento.»;
  - en Precios objetivo está «Descargar Excel», pero no el botón de importar;
  - en el Flujo no está «Parámetros»;
  - en la ficha del proveedor no están «Desactivar» ni «Eliminar».
- **Tipo:** SOLO LECTURA

### INI · Inicio (pendientes, cobertura e indicador)

#### INI-01 · Cabecera y orden
- **Rol:** P (repetir con C y G)
- **Pantalla:** `/` · «Inicio»
- **Pasos:** 1) Abrir Inicio. 2) Anotar el orden de los bloques y cuánto tarda la cobertura en aparecer.
- **Resultado esperado:**
  - en orden: el saludo del día con solo el nombre de pila, sin apellido ni correo (por ejemplo «Buenas tardes, *nombre*»), con «Entraste como **Planner**.» en letra chica y la línea «Tienes el X% de tus líneas fuera de rangos aceptables» (ver INI-15); «Salud de la proyección viva» (solo A, P y G); «Pendientes» con «Nueva compra»; y «Cobertura de líneas · IMI a 3 meses»;
  - con C no aparecen la salud de la viva ni «Mesa de decisión: *n* pendientes»;
  - la cobertura muestra «Cargando la cobertura de líneas…» mientras carga; más de 4 s se anota.
- **Tipo:** SOLO LECTURA

#### INI-02 · Explicación y datos del cálculo
- **Rol:** P
- **Pantalla:** Inicio › Cobertura
- **Pasos:** 1) Leer la frase bajo el título. 2) Abrir la explicación plegada. 3) Leer la línea de datos del cálculo.
- **Resultado esperado:**
  - la frase dice «Cuántos meses de venta cubre el stock proyectado de cada línea al cierre de cada mes.»;
  - la línea de datos trae «Corte: …», «Mesa de decisión 2026 (venta de 2026 y 2027)», «Proyección del Flujo: …», «Sano: 4 a 8 meses» y «Promedio de 3 meses», y en Infantil una nota con el objetivo;
  - la proyección nombrada es la misma que nombra «Flujo mensual» en su línea de origen.
- **Tipo:** SOLO LECTURA

#### INI-03 · Indicador rediseñado (hito AU)
- **Rol:** P
- **Pantalla:** Inicio › Cobertura
- **Pasos:** 1) Mirar «Salud general del inventario». 2) Mirar las tres tarjetas de debajo. 3) Pasar el mouse por una fila.
- **Resultado esperado:**
  - cuatro tarjetas (Quiebre, Bajo, Sano, Exceso) con el % de líneas en grande y el % de la venta debajo; arriba a la derecha, las «líneas activas»;
  - una barra de colores proporcional con el pie «+N sin stock ni venta»;
  - las tarjetas «Desempeño por comprador» (chip «N compradores»), «Desempeño por género» (chip «3 géneros») y, desde la 0.34.0, «Desempeño por agrupación de marca» (chip «N agrupaciones»; ver INI-12), con encabezados «Cobertura · % líneas» y «Cobertura · % venta» y cifras en pastillas;
  - la fila bajo el mouse se pinta de azul suave; los compradores van por nombre, nunca por correo.
- **Tipo:** SOLO LECTURA

#### INI-04 · Filtros del indicador
- **Rol:** P
- **Pantalla:** Inicio › Cobertura
- **Pasos:** 1) Cambiar «Indicador de IMI al cierre de» a otro mes. 2) Apagar «Incluir compras sin OC». 3) Volver a encenderlo.
- **Resultado esperado:**
  - al cambiar el mes, las cifras cambian y la URL lleva `mes=`;
  - al apagar o encender el interruptor, las tarjetas, las tablas y la grilla se recalculan sin recargar la página;
  - el interruptor viene encendido.
- **Tipo:** SOLO LECTURA

#### INI-05 · «Mis GM» y «Todas»
- **Rol:** C (con GM asignados) y G
- **Pantalla:** Inicio › Cobertura
- **Pasos:** 1) Abrir Inicio. 2) Pulsar «Todas». 3) Volver a «Mis GM».
- **Resultado esperado:**
  - Inicio abre en «Mis GM» y el subtítulo del indicador dice «Mis GM · …»;
  - en «Mis GM», «Desempeño por comprador» muestra la fila del propio usuario y no aparece «Sin responsable»;
  - con «Todas» aparecen todos los compradores;
  - la tarjeta «Desempeño por agrupación de marca» también cambia con «Mis GM» / «Todas»: en «Mis GM» solo salen las agrupaciones con algo en sus líneas; si ninguna tiene nada, sale el aviso «Ninguna línea tiene stock, llegadas ni venta por agrupación de marca.» en lugar de la tabla;
  - con un rol sin GM asignados (A, P, o C/G sin combinaciones), los chips no aparecen.
- **Tipo:** SOLO LECTURA

#### INI-06 · Grilla «Cobertura por línea»
- **Rol:** P
- **Pantalla:** Inicio › Cobertura por línea
- **Pasos:**
  1. Sin filtros, mirar la grilla.
  2. Elegir «Género» = Hombre y desplegar un subtotal (▸ / ▾).
  3. Elegir «Género» = Infantil.
  4. Escribir algo en «Buscar línea».
  5. Copiar la URL con filtros y abrirla en otra pestaña.
  6. Pulsar «Quitar filtros».
- **Resultado esperado:**
  - **Sin filtros:** se ven el Total, los géneros y sus mundos plegados. El filtro «Mundo» dice «Elige un género» y está desactivado.
  - **Hombre:** al desplegar un mundo aparecen sus líneas.
  - **Infantil:** el filtro pasa a llamarse «Subgénero · mundo».
  - **Columnas:** «Línea», «Stock cierre …», «Llega …», «Venta Mesa» y 13 columnas de IMI, de dic-26 a dic-27.
  - **URL copiada:** abre con los mismos filtros.
  - **«Quitar filtros»:** vuelve a mostrar todo; desde la 0.35.4 limpia también las casillas de banda (ver INI-16).
- **Tipo:** SOLO LECTURA

#### INI-07 · Colores y leyenda
- **Rol:** P
- **Pantalla:** Inicio › grilla
- **Pasos:** 1) Leer la leyenda «Colores del IMI». 2) Pasar el puntero por una celda.
- **Resultado esperado:**
  - **Leyenda:** cuatro bandas, Quiebre (< 2, rojo), Bajo (2 a < 4, naranja), Sano (4 a 8, verde) y Exceso (> 8 o sin venta, rojo **rayado**, distinto del rojo liso).
  - **Celdas:** muestran «99+» si el valor llega a 99 y «—» si no hay dato.
  - **Al pasar el puntero:** se lee «*mes*: stock fin de mes … u · venta prom. 3 meses siguientes … u».
  - **Decimales:** van con punto.
- **Tipo:** SOLO LECTURA

#### INI-08 · Enlaces de la grilla
- **Rol:** P y C
- **Pantalla:** Inicio › grilla
- **Pasos:**
  1. Como P, pulsar el título de una línea con el chip «Aprobada».
  2. Volver a Inicio y pulsar «Llegadas» bajo una línea de un solo GML.
  3. Como C, en «Todas», pulsar una línea de otro responsable.
- **Resultado esperado:**
  - **Como P:** el título abre la Mesa de decisión en su lámina, y «Llegadas» abre el Flujo en esa línea con su sección de llegadas.
  - **Como C:** el título abre el Flujo en «Todas». Bajo esa línea, en Inicio, se lee «Las llegadas las ve su responsable.»
- **Tipo:** SOLO LECTURA

#### INI-09 · Avisos de la cobertura
- **Rol:** P y C
- **Pantalla:** Inicio
- **Pasos:** 1) Si aparece «*n* avisos de la cobertura», abrirlo. 2) Pulsar un enlace del aviso y volver.
- **Resultado esperado:**
  - **Enlaces:** las vencidas con OC llevan «Revisar en «Por cerrar»» (solo A, P y G; con C no aparece). Las sin OC llevan «Ir a Registro de compras».
  - **Sin avisos:** si no hay avisos, anotar «sin avisos».
- **Tipo:** SOLO LECTURA

#### INI-10 · Pendientes
- **Rol:** cada rol
- **Pantalla:** Inicio › Pendientes
- **Pasos:** 1) Leer los avisos. 2) Pulsar «Nueva compra». 3) Salir sin guardar con «Volver a Compras».
- **Resultado esperado:**
  - aparecen solo los avisos del rol (con C, sin el aviso del Seguimiento, sin el de la Mesa y sin el de llegadas vencidas);
  - «Nueva compra» está a la derecha del título «Pendientes» (desde la 0.35.5) y abre el formulario en Registro de compras;
  - sin ningún aviso se lee «Sin pendientes», pero nunca mientras los avisos cargan;
  - al salir no se crea nada.
- **Tipo:** SOLO LECTURA

#### INI-11 · Celular
- **Rol:** C
- **Pantalla:** Inicio, a 375 px
- **Pasos:** 1) Mirar el indicador. 2) Desplazar la grilla.
- **Resultado esperado:**
  - las cuatro tarjetas van en 2×2;
  - cada comprador y cada género es una tarjeta con su tabla corta;
  - cada agrupación de marca también es una tarjeta; con «Cruzar con» elegido, ver INI-14;
  - la grilla se desplaza a lo ancho dentro de su recuadro, con la columna Línea fija;
  - desde la 0.35.2, el párrafo bajo el título con «¿Cómo se lee esta pantalla?» no tiene un hueco entre renglones y el botón se toca sin errar; en la cabecera, «Ver cobertura» no se parte en dos renglones;
  - la página no se sale de la pantalla.
- **Tipo:** SOLO LECTURA

#### INI-12 · Tarjeta «Desempeño por agrupación de marca» (nueva en 0.34.0)
- **Rol:** P (repetir con C y G)
- **Pantalla:** Inicio › Cobertura, debajo de «Desempeño por género»
- **Pasos:** 1) Mirar la tarjeta. 2) Abrir su «?». 3) Cambiar el mes del indicador y apagar/encender «Incluir compras sin OC».
- **Resultado esperado:**
  - título «Desempeño por agrupación de marca», subtítulo «Cada línea, partida en sus agrupaciones de marca» y chip «N agrupaciones»;
  - primera fila «Todas las agrupaciones», en negrita y con una línea doble debajo; después una fila por agrupación de marca (las de la empresa son 5: PREMIUM, RECONOCIDO, VALOR, MID VALUE y ULTRA LOW, en ese orden), cada una con «x% de la venta» en gris bajo el nombre;
  - las filas de las agrupaciones suman «Todas las agrupaciones» en líneas; «Todas las agrupaciones» puede tener **más** líneas que el Total del resumen (una línea con varias agrupaciones cuenta una vez por cada una) y el «?» lo explica;
  - es normal que PREMIUM pese menos del 1 % de la venta y salga casi entera en Quiebre: anotarlo, no es fallo;
  - si aparece la nota «N líneas no tienen venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género…», anotar N (no es fallo);
  - con el mes y con el interruptor, la tarjeta se recalcula junto con las otras, sin recargar la página;
  - no hay correos ni códigos internos: los compradores, por nombre.
- **Tipo:** SOLO LECTURA

#### INI-13 · «Cruzar con» Género y Comprador (nueva en 0.34.0)
- **Rol:** P (repetir con C)
- **Pantalla:** Inicio › «Desempeño por agrupación de marca»
- **Pasos:** 1) En «Cruzar con», elegir «Género». 2) Elegir «Comprador». 3) Copiar la URL, abrirla en otra pestaña. 4) Volver a «—». 5) Cambiar a mano en la URL `cruce=` por un valor inventado (p. ej. `cruce=xyz`) y recargar.
- **Resultado esperado:**
  - con «Género», bajo cada agrupación salen subfilas con sangría (Hombre, Mujer, Infantil; solo las que tengan algo), el encabezado dice «Agrupación › Género» y el chip «N agrupaciones · 3 géneros»;
  - con «Comprador», subfilas por comprador (y «Sin responsable» si hay líneas sin dueño), encabezado «Agrupación › Comprador»; «Comprador» solo se ofrece si hay compradores en el alcance;
  - con «Género», las subfilas de una agrupación suman su fila; con «Comprador», pueden sumar **más** líneas que su agrupación, porque una línea con dos compradores cuenta en cada uno (igual que en «Desempeño por comprador»; el «?» lo explica). No es fallo;
  - una subfila puede salir con 0 líneas y el pie «+1 sin stock ni venta»: es una línea de esa agrupación sin stock ni venta en el mes. No es fallo;
  - la URL lleva `cruce=genero` o `cruce=comprador`; la otra pestaña abre igual; con «—» el parámetro desaparece;
  - con `cruce=xyz` la tarjeta abre en «—», sin error;
  - el cambio de cruce no recarga la página ni vuelve a pedir datos (el resto de Inicio no parpadea).
- **Tipo:** SOLO LECTURA

#### INI-14 · Tarjeta por agrupación en el celular (nueva en 0.34.0)
- **Rol:** C (o P)
- **Pantalla:** Inicio a 375 px, con `cruce=genero` y luego `cruce=comprador`
- **Pasos:** 1) Mirar la tarjeta por agrupación. 2) Desplazar hacia abajo.
- **Resultado esperado:**
  - una tarjeta por agrupación con su tabla corta; con cruce, bajo ella el rótulo «Por género» o «Por comprador», los nombres de las bandas una sola vez y cada subfila en dos renglones: arriba «nombre · N líneas», abajo las cuatro pastillas con el % de venta debajo;
  - el chip va en dos renglones («N agrupaciones» / «3 géneros»);
  - nada se sale de la pantalla a lo ancho, aunque el nombre del comprador sea largo.
- **Tipo:** SOLO LECTURA

#### INI-15 · Saludo y línea «fuera de rangos aceptables» (nueva en 0.35.2)
- **Rol:** A o P (repetir con C y, si hay, G)
- **Pantalla:** `/` · «Inicio», cabecera
- **Pasos:** 1) Leer el título y anotar la frase. 2) Recargar dos veces. 3) Leer la línea bajo el saludo. 4) Sin tocar filtros, comparar con «Salud general» de la cobertura. 5) Cambiar el mes y «Mis GM» / «Todas» de la cobertura. 6) Pulsar «Ver cobertura».
- **Resultado esperado:**
  - el título lleva solo el nombre de pila (nunca apellido ni correo) y no cambia al recargar;
  - mientras carga se ven dos renglones grises, nunca «0%»; después, «Tienes el X% de tus líneas fuera de rangos aceptables» (o «Ninguna de tus líneas está fuera de rangos aceptables») y, más chico, «N con poco stock (IMI < 2) · M con exceso (IMI > 8), de T con IMI al cierre de *mes* · Ver cobertura»;
  - con A o P, X coincide con Quiebre + Exceso de la fila Total de «Salud general» en su estado inicial (un punto de diferencia como mucho, por redondeo);
  - al cambiar los filtros de la cobertura, la línea de la cabecera no cambia;
  - con C, T es menor (solo sus líneas); con G, el mismo T que A o P;
  - «Ver cobertura» baja al título «Cobertura de líneas»; desde la 0.35.4, además, deja la grilla filtrada en Quiebre y Exceso (el cuadre con el Total se mira en INI-16).
- **Tipo:** SOLO LECTURA

#### INI-16 · Filtro por banda en la grilla y «Ver cobertura» filtrado (nueva en 0.35.4)
- **Rol:** A o P (repetir «Ver cobertura» con C y, si hay, G)
- **Pantalla:** Inicio › «Cobertura por línea» y la cabecera
- **Pasos:**
  1. Mirar el grupo «Banda al cierre de *mes*».
  2. Marcar solo «Quiebre»; recargar.
  3. Marcar también «Exceso»; luego desmarcar las dos.
  4. Con una banda marcada, elegir un género y escribir en «Buscar línea»; pulsar «Quitar filtros».
  5. Cambiar «Indicador de IMI al cierre de» a otro mes.
  6. Recargar Inicio sin tocar «Incluir compras sin OC» y pulsar «Ver cobertura»; después, «Atrás» del navegador.
  7. Con una banda marcada, pulsar «Descargar Excel».
  8. A 375 px, mirar las casillas.
- **Resultado esperado:**
  - cuatro casillas (Quiebre, Bajo, Sano, Exceso) con color, nombre, rango y conteo («Quiebre (< 2) · *n*»); el mes del rótulo es el primero de la grilla;
  - con «Quiebre», todas las celdas del primer mes de las líneas visibles son rojas y menores que 2; la URL lleva `banda=quiebre` y sigue filtrada al recargar; los subtotales están abiertos y bajo los filtros se lee la nota sobre las «—» y los totales;
  - con «Quiebre» y «Exceso» aparecen también las rojas rayadas, incluidas las «sin venta»; las líneas con «—» no se ven; sin casillas marcadas vuelve todo y desaparece la nota;
  - banda, género y búsqueda se combinan; los conteos de las casillas cambian con el género; «Quitar filtros» limpia los tres;
  - al cambiar el mes del indicador, la tarjeta cambia y el filtro y su rótulo no;
  - «Ver cobertura» baja a la cobertura con Quiebre y Exceso marcadas y «Total (*n*)», con *n* = N + M del desglose del saludo; con C queda en «Mis GM» y con G en «Todas», y en los dos casos *n* cuadra con su N + M; «Atrás» deja la grilla sin filtro sin recargar la página;
  - el Excel trae todas las líneas, igual que sin filtro;
  - a 375 px las casillas bajan de renglón sin scroll horizontal y se marcan tocando el nombre.
- **Tipo:** SOLO LECTURA

### HUE · Compras › Huecos

#### HUE-01 · Lista de huecos
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras` · «Huecos»
- **Pasos:** 1) Abrir Huecos. 2) Cambiar los chips «Mis líneas» / «Todas», «Estado» y «Agrupación». 3) Cambiar «Próximos meses». 4) Pulsar una tarjeta (no «Comprar») y volver.
- **Resultado esperado:**
  - **Pantalla:** título «Huecos» y tarjetas por fila.
  - **Filtros:** cambian las tarjetas sin recargar. Sin resultados se lee «Ninguna tarjeta con ese filtro» (con algún filtro elegido) o «Ninguna tarjeta con estos filtros» (sin filtros).
  - **Interruptor:** «Incluir compras sin OC» está junto a «Próximos meses».
  - **Chips «Mis líneas» / «Todas»:** solo aparecen para C y G **con** género × mundo asignados; C y G abren en «Mis líneas». Con **P o A nunca aparecen** (es así por diseño, decisión 406: esos roles siempre ven todas las líneas), ni con un C o G sin combinaciones. Con P, el paso 2 se hace solo con «Estado» y «Agrupación».
  - **Tarjeta:** abre el Flujo mensual en esa fila y, al volver, los filtros siguen.
- **Tipo:** SOLO LECTURA

#### HUE-02 · «Comprar» sin guardar
- **Rol:** P y C
- **Pantalla:** Huecos
- **Pasos:** 1) Pulsar «Comprar» en una tarjeta con falta o quiebre. 2) Leer el recuadro del hueco y la línea propuesta. 3) Pulsar «Volver al hueco» y, si lo pide, «Salir sin guardar».
- **Resultado esperado:**
  - se abre «Nueva compra» con el contexto del hueco;
  - con el interruptor encendido, el recuadro dice que «ya descuenta lo con OC en camino y las compras sin OC»;
  - al volver no queda ninguna compra creada.
- **Tipo:** SOLO LECTURA (no se pulsa «Guardar compra»)

### FLU · Compras › Flujo mensual

#### FLU-01 · Cabecera y lista
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/flujo` · «Flujo mensual»
- **Pasos:** 1) Abrir. 2) Leer la línea de origen bajo el título. 3) Mirar las pestañas «Flujo» y «Conciliación».
- **Resultado esperado:**
  - **Botones:** «Huecos», «Excel» y, solo con A, P y G, «Parámetros».
  - **Línea de origen:** nombra la proyección, el stock de qué mes, el horizonte y el «IMI objetivo».
  - **Tarjeta de totales:** se titula «Total de las filas mostradas».
  - **Búsqueda:** sin resultados se lee «Ninguna fila con estos filtros».
- **Tipo:** SOLO LECTURA

#### FLU-02 · Interruptor «Incluir compras sin OC»
- **Rol:** P
- **Pantalla:** Flujo
- **Pasos:** 1) Abrir el «?» del interruptor. 2) Apagarlo. 3) Pulsar «Quitar filtros». 4) Volver a encenderlo.
- **Resultado esperado:**
  - **Apagado:** la URL lleva `sin_oc=0` y la fila de posibles pasa a gris con «Llegadas posibles (sin OC) · no suman al stock ni al IMI».
  - **«Quitar filtros»:** no lo vuelve a encender.
  - **Encendido:** la fila dice «Posibles (sin OC) · suman al stock y al IMI».
- **Tipo:** SOLO LECTURA

#### FLU-03 · Detalle de una fila
- **Rol:** P y C
- **Pantalla:** Flujo
- **Pasos:** 1) Abrir una fila. 2) Mirar la matriz y «Llegadas de esta fila». 3) Pulsar «Volver a la lista».
- **Resultado esperado:**
  - la matriz cuadra con la lista;
  - las compras sin OC llevan el sello «posible»;
  - «Volver a la lista» conserva los filtros;
  - con C, las tablas de llegadas solo salen en filas de sus GM (anotar lo que se ve en una ajena).
- **Tipo:** SOLO LECTURA

#### FLU-04 · Conciliación
- **Rol:** P
- **Pantalla:** Flujo › «Conciliación»
- **Pasos:** abrir la pestaña.
- **Resultado esperado:** carga sin error y la URL cambia de pestaña.
- **Tipo:** SOLO LECTURA

#### FLU-05 · Parámetros del flujo
- **Rol:** P
- **Pantalla:** Flujo › «Parámetros»
- **Pasos:** comprobar que el botón está. **No pulsar «Guardar parámetros».**
- **Resultado esperado:**
  - el diálogo «Parámetros del flujo» trae «IMI mínimo (meses)», «IMI máximo (meses)», «Meses de la tarjeta», las temporadas y el «Umbral de la conciliación (unidades)»;
  - guardar recalcularía el flujo de todos («Parámetros guardados. El flujo se recalculó con los valores nuevos.»).
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** los parámetros globales del Flujo.
  - **Cómo se deshace:** reponiendo los valores a mano.
  - **Riesgo:** alto. Se puede abrir el diálogo y cerrarlo con su botón de cancelar o la ×, pero nunca guardar.

#### FLU-06 · Búsqueda con «×» y «Quitar filtros» que la conserva (nueva en 0.35.0)
- **Rol:** P
- **Pantalla:** Flujo, pestaña «Flujo»
- **Pasos:**
  1. En «Buscar fila», escribir parte del nombre de una línea conocida y esperar a que la lista se filtre.
  2. Elegir además un «Género».
  3. Pulsar «Quitar filtros».
  4. Pulsar la «×» que aparece dentro del campo, a la derecha.
  5. Con el campo vacío, mirar si queda la «×».
  6. En el celular (o una ventana de 375 px), repetir los pasos 1 y 4.
- **Resultado esperado:**
  - **Paso 1:** la URL lleva `q=` con lo escrito y el campo muestra la «×» (al pasar el mouse o con lector de pantalla se llama «Borrar búsqueda»).
  - **Paso 3:** se quita el género, pero **la búsqueda sigue** en el campo, en la URL y en la lista. Si solo queda la búsqueda, el botón «Quitar filtros» no aparece: la búsqueda no cuenta como filtro.
  - **Paso 4:** el campo se vacía al instante, `q=` sale de la URL, la lista vuelve a mostrar todas las filas y el cursor queda en el campo, listo para escribir.
  - **Paso 5:** sin texto no hay «×», y el navegador no pinta una segunda «×» propia.
  - **Paso 6:** la «×» es fácil de tocar con el dedo (del alto del campo) y no tapa el texto.
- **Tipo:** SOLO LECTURA

### NEC · Compras › Necesidades de compra (nueva en 0.37.0; líneas de temporada desde la 0.38.1)

#### NEC-01 · Cabecera y valores por defecto
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/necesidades` · «Necesidades de compra»
- **Pasos:** 1) Abrir desde el menú. 2) Leer la introducción y la línea de origen bajo el título. 3) Mirar la barra de parámetros y los cinco KPIs.
- **Resultado esperado:**
  - **Introducción:** «Qué hay que comprar para mantener cada línea entre el punto de reposición y el IMI objetivo.», y al desplegarla, que Huecos y el Flujo sugieren con otra regla.
  - **Línea de origen:** nombra la proyección, el stock de qué mes y el horizonte.
  - **Parámetros por defecto:** objetivo 6.0, reposición 3.0, «Desde» y «Hasta» de enero a julio del año siguiente (o la ventana que diga la versión vigente de los predeterminados), primer mes dos meses después del actual, base «Decidido, o si no hay, propuesto» e «Incluir compras sin OC» encendido. Debajo, en gris, «Predeterminados: versión N…».
  - **KPIs:** «Total sugerido», «Llegadas sugeridas», «Líneas que piden», «En quiebre sin solución» y «Sugerido en pendientes *año*».
  - **Botones:** «Descargar Excel» y «Volver a los predeterminados»; con P, A y G además «Guardar como predeterminados»; con C no.
- **Tipo:** SOLO LECTURA

#### NEC-02 · Recálculo y validación
- **Rol:** P
- **Pantalla:** Necesidades de compra
- **Pasos:** 1) Pulsar objetivo «8». 2) Pulsar reposición «4». 3) Apagar «Incluir compras sin OC». 4) En «Otro» del objetivo escribir 4 y en el de reposición 5. 5) Pulsar «Volver a los predeterminados».
- **Resultado esperado:**
  - **Pasos 1 a 3:** la tabla y los KPIs cambian al instante, sin «Recalculando…»; la URL lleva los valores (`objetivo=`, `reposicion=`, `sin_oc=0`).
  - **Paso 4:** el campo queda en rojo con «El objetivo no puede ser menor que el punto de reposición», aparece un resumen de errores arriba y la tabla no cambia, con «Mostrando el último cálculo válido (…)». Objetivo 6 con reposición 6 no da error.
  - **Paso 5:** todo vuelve a los valores de NEC-01.
- **Tipo:** SOLO LECTURA (no se guarda nada)

#### NEC-03 · Tabla, filtros y agrupación
- **Rol:** P
- **Pantalla:** Necesidades de compra
- **Pasos:** 1) Mirar la tabla con la agrupación por defecto. 2) Escribir parte del nombre de una línea en la búsqueda. 3) Apagar «Solo las que piden». 4) En «Filtros», poner un valor en «Mínimo por llegada». 5) En «Agrupar por», elegir ninguna. 6) Desplegar «Avisos del cálculo».
- **Resultado esperado:**
  - **Paso 1:** grupos Grupo › Mundo con subtotales arriba, ordenados por «Total sugerido»; la columna principal se llama «Línea · agrupación»; cada mes muestra el IMI con su glifo (▼▼, ▼, nada o ▲) y, si repone, «IMI base → cierre» y la sugerida en negrita.
  - **Paso 2:** la lista y los KPIs se filtran.
  - **Paso 3:** aparecen líneas sin sugerida; los KPIs **no** cambian.
  - **Paso 4:** las sugeridas menores se ven en gris; ninguna cifra cambia.
  - **Paso 5:** sin grupos, a lo sumo 300 líneas y «Mostrar más (N restantes)»; el total de arriba no cambia al pulsarlo.
  - **Paso 6:** se despliega la lista de avisos, si los hay.
- **Tipo:** SOLO LECTURA

#### NEC-04 · Panel del flujo de una línea y ajustes
- **Rol:** P
- **Pantalla:** Necesidades de compra › nombre de una línea
- **Pasos:** 1) Pulsar el nombre de una línea con sugerida. 2) Desplegar «Llegadas registradas». 3) Escribir un ajuste en un mes. 4) Recargar la página. 5) Pulsar «Quitar ajustes» y confirmar. 6) Pulsar «atrás» del navegador.
- **Resultado esperado:**
  - **Paso 1:** se abre un panel a la derecha con la decisión, «Venta *año*», la tabla del flujo con las cabeceras «antes de la ventana» y «después», el gráfico y la nota de cálculo; la URL lleva `nl=`. Hay «Abrir en Flujo» y, con P, «Abrir lámina en Mesa» si la línea tiene lámina.
  - **Paso 2:** aparece «Compras que llegan» con las compras por mes y enlace a cada una.
  - **Paso 3:** la fila, los KPIs y el gráfico recalculan al instante y la fila de la tabla dice «con ajustes».
  - **Paso 4:** el ajuste sigue (vive en la pestaña, no en el servidor).
  - **Paso 5:** el ajuste desaparece.
  - **Paso 6:** el panel se cierra y la lista queda como estaba.
- **Tipo:** SOLO LECTURA (los ajustes no salen del navegador)

#### NEC-05 · Lo que ve el comprador
- **Rol:** C
- **Pantalla:** Necesidades de compra
- **Pasos:** 1) Abrir la pantalla. 2) Abrir el panel de una línea de sus GM y de una ajena, y desplegar «Llegadas registradas» en las dos.
- **Resultado esperado:**
  - entra con «Mis…» encendido, como en el Flujo;
  - no hay «Guardar como predeterminados»; bajo la barra se lee la versión de los predeterminados sin «de *nombre*»;
  - la decisión dice solo «Decidida», «Pendiente» o «Sin proyección», sin autor ni fecha, en la tabla y en el panel;
  - no hay «Abrir lámina en Mesa»;
  - en la línea ajena, las compras se resumen como «N u de otras líneas».
- **Tipo:** SOLO LECTURA

#### NEC-06 · Guardar como predeterminados
- **Rol:** P, A o G
- **Pantalla:** Necesidades de compra › «Guardar como predeterminados»
- **Pasos:** comprobar que el botón está y abrir el diálogo. **No pulsar el botón de guardar del diálogo.**
- **Resultado esperado:** el diálogo dice «Así abrirá la pantalla para todos.», muestra los valores, una «Nota (opcional)» y el historial de versiones. Se cierra con su botón de cancelar o la ×.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** cómo abre la pantalla para todos los usuarios.
  - **Cómo se deshace:** no se deshace: cada guardado crea una versión permanente (la tabla es de solo inserción). Solo se corrige guardando otra versión con los valores de antes.
  - **Riesgo:** medio. Se prueba solo en la sección BF del checklist, con Javier.

#### NEC-07 · Celular
- **Rol:** C (o P)
- **Pantalla:** Necesidades de compra, a 375 px
- **Pasos:** 1) Abrir. 2) Desplegar los parámetros. 3) Abrir el panel de una tarjeta.
- **Resultado esperado:** los parámetros vienen plegados con un resumen («objetivo 6.0 · reposición 3.0 · …»); los KPIs van de dos en dos; cada línea es una tarjeta con su total y sus meses de llegada; el panel ocupa toda la pantalla y su tabla se desplaza sin desbordar la página.
- **Tipo:** SOLO LECTURA

#### NEC-08 · Bloque «Líneas de temporada» y el diente de sierra (desde 0.38.1)
- **Rol:** P (repetir con C)
- **Pantalla:** Necesidades de compra › barra de parámetros
- **Pasos:** 1) Mirar la línea gris bajo la barra. 2) Desplegar «Líneas de temporada». 3) Cambiar «El verano se agota en» a marzo. 4) Escribir 2 en «IMI objetivo fuera de temporada». 5) Apagar «Agotar las líneas de temporada». 6) Pulsar «Volver a los predeterminados».
- **Resultado esperado:**
  - **Paso 1:** con 6.0 y 3.0, «Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6».
  - **Paso 2:** el bloque viene plegado con el resumen «Líneas de temporada: se agotan (verano en abr, invierno en set); fuera de temporada, IMI 5.0»; dentro, el interruptor encendido, abril, septiembre, 5.0 y el texto gris que explica de dónde sale la temporada (si el horizonte tiene menos de 12 meses, el resumen dice «no se agotan» y aparece el aviso).
  - **Pasos 3 y 4:** la tabla y los KPIs recalculan al instante; la URL lleva `fin_ver=` y `obj_fuera=`.
  - **Paso 5:** los tres controles se deshabilitan con «Las líneas de temporada se calculan como las de todo el año.»; la URL lleva `agotar=0`.
  - **Paso 6:** todo vuelve a como abrió, interruptor encendido.
- **Tipo:** SOLO LECTURA (no se guarda nada)

#### NEC-09 · Columna, filtro y agrupación por temporada (desde 0.38.1)
- **Rol:** P
- **Pantalla:** Necesidades de compra
- **Pasos:** 1) Mirar la columna «Temporada». 2) En «Filtros», marcar solo «Verano». 3) En «Agrupar por», elegir «Temporada». 4) Mirar la leyenda de bandas.
- **Resultado esperado:**
  - **Paso 1:** cada línea dice Verano (ámbar), Invierno (azul) o Todo el año (gris); el lector de pantalla lee el motivo («Verano por la marca de su agrupación de estacionalidad; se agota en abr»).
  - **Paso 2:** quedan solo las de verano; la URL lleva `temp=`.
  - **Paso 3:** grupos en el orden Verano, Invierno, Todo el año.
  - **Paso 4:** con alguna línea de temporada visible, la leyenda suma «fuera de temp.» y «◆ cubre hasta el fin».
- **Tipo:** SOLO LECTURA

#### NEC-10 · Una línea de verano se agota en abril (desde 0.38.1)
- **Rol:** P
- **Pantalla:** Necesidades de compra › panel de una línea de verano (por ejemplo, camisas manga corta)
- **Pasos:** 1) Con la ventana de enero a julio, filtrar «Verano» y abrir el panel de una línea que pida. 2) Mirar marzo y abril. 3) Mirar de mayo a julio. 4) Mirar el KPI «Total sugerido».
- **Resultado esperado:**
  - **Paso 1:** el encabezado del panel dice «Temporada: Verano (marca de su agrupación de estacionalidad). Se agota en abr; fuera de temporada (may a set) se repone hasta IMI 5.0 de su venta baja; vuelve a la regla de temporada en oct.»
  - **Paso 2:** en marzo no hay una recompra a IMI 6: a lo sumo lo que falta hasta abril, con «hasta abr»; o, si el stock alcanza, «◆ cubre hasta abr» sin color de alerta. El stock de cierre de abril queda cerca de 0. Nunca salen «cubre» y «Quiebre» en el mismo mes.
  - **Paso 3:** los meses dicen «fuera de temp.»; la tabla del flujo trae «Venta baja prom. 3 m» y, en temporada, «Falta hasta el fin»; el gráfico dibuja la banda de fuera de temporada.
  - **Paso 4:** debajo del total, «Sin agotar las líneas de temporada serían N u más» (o «menos»). Una línea de todo el año da las mismas sugeridas que en la 0.37.0.
- **Tipo:** SOLO LECTURA

#### NEC-11 · «Tratar como» (desde 0.38.1)
- **Rol:** P
- **Pantalla:** Necesidades de compra › panel de una línea
- **Pasos:** 1) En «Tratar como», elegir otra temporada. 2) Recargar la página. 3) Elegir «Según la marca».
- **Resultado esperado:**
  - **Paso 1:** la fila recalcula y la tabla dice «cambiada» junto al chip; el encabezado del panel dice «(corrección de esta sesión; la marca dice …)».
  - **Paso 2:** la corrección sigue (vive en la pestaña, no en el servidor; no se ve en otra sesión).
  - **Paso 3:** vuelve a la marca y desaparece «cambiada». «Quitar ajustes» también la borra.
- **Tipo:** SOLO LECTURA (la corrección no sale del navegador)

#### NEC-12 · Temporada en el celular (desde 0.38.1)
- **Rol:** C (o P)
- **Pantalla:** Necesidades de compra, a 375 px
- **Pasos:** 1) Abrir. 2) Desplegar los parámetros. 3) Mirar una tarjeta de una línea de verano.
- **Resultado esperado:** el bloque «Líneas de temporada» va dentro de los parámetros plegados; la tarjeta trae el chip de temporada, «se agota en abr» y los meses con «(hasta abr)» o «(fuera de temp.)»; su «Peor IMI» no toma un mes «cubre hasta el fin».
- **Tipo:** SOLO LECTURA

### REG · Compras › Registro de compras

#### REG-01 · Lista y filtros
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/registro` · «Registro de compras»
- **Pasos:** 1) Abrir. 2) Usar «Buscar», «Etapa», «Origen», «Entrega desde» y «Entrega hasta». 3) Pulsar un encabezado para ordenar. 4) Pulsar «Menos columnas» y volver a pulsarlo.
- **Resultado esperado:**
  - el subtítulo dice «Compras registradas con su cronograma, ingresos confirmados e historial.»;
  - los botones son «Excel», «Importar compras» y «Nueva compra»;
  - el conteo de compras cambia con los filtros;
  - al pulsar el encabezado, la lista se ordena;
  - desde la 0.40.0, las compras sin forma de pago llevan el chip ámbar «Sin forma de pago» (al publicar, todas), y en «Más filtros» el campo «Forma de pago» filtra y deja `forma_pago=sin` en la URL. Desde la 0.40.1, el campo suma «Pagos no cuadran» y «Revisar fechas de pago», cada uno con su chip en la fila, y la lista tiene la columna «Forma de pago» («Crédito 3», «Adel. + créd. 1+2» o un guion).
- **Tipo:** SOLO LECTURA

#### REG-02 · Detalle de una compra
- **Rol:** P
- **Pantalla:** Registro › una compra
- **Pasos:** 1) Abrir una compra cualquiera. 2) Mirar sus secciones: línea de tiempo, etapas, líneas, entregas, «Ingresos confirmados» e historial. 3) Volver.
- **Resultado esperado:**
  - la compra carga sin error, con etapa, viaje y embarques;
  - desde la 0.35.7, si el proveedor no tiene un contacto con teléfono y correo, arriba del detalle hay un aviso con su nombre y el botón «Completar contacto»; en una compra creada antes de la publicación, el aviso es informativo («Esta compra es anterior a la regla del contacto obligatorio y no se bloquea…»). Si el proveedor tiene contacto, no hay aviso. **No se pulsa** «Completar contacto»;
  - desde la 0.40.0, debajo de la cabecera hay una tarjeta «Forma de pago»: con partes, la modalidad («Crédito en 3 cuotas»), «Pagos con IGV: sí/no», cada parte con su estado (Por pagar, Vencido o Pagado el …), los avisos de fecha bajo su parte (desde la 0.40.1) y la línea del cuadre; sin partes, el aviso «Esta compra no tiene forma de pago. Complétala para que cuente en Pagos comprometidos.» y, según el rol, «Completar forma de pago». **No se pulsan** «Completar forma de pago», «Editar forma de pago», [Marcar pagado] ni [Desmarcar];
  - **no se pulsa** ningún botón del detalle (etapa, OC, ingreso, cancelar, editar).
- **Tipo:** SOLO LECTURA

#### REG-03 · Nueva compra sin guardar
- **Rol:** P y C
- **Pantalla:** Registro › «Nueva compra»
- **Pasos:**
  1. Pulsar «Nueva compra».
  2. Escribir algo en la «Cabecera» («Referencia»).
  3. Pulsar «Subir desde Excel» → en «¿Subir desde Excel?» elegir la opción de no ir al importador.
  4. Pulsar «Volver a Compras» → «Salir sin guardar».
- **Resultado esperado:**
  - bajo el título se lee «¿Tienes la compra en Excel?», con «Subir desde Excel» y «Descargar plantilla»;
  - «Subir desde Excel» pide confirmación porque se pierde lo escrito;
  - desde la 0.35.7, al escribir en «Proveedor», los proveedores sin contacto completo llevan «sin contacto completo» en letra pequeña; si se elige uno, aparece un aviso bajo el selector y «Guardar compra» sigue habilitado (no se pulsa). No se pulsa «Crear «…»»;
  - desde la 0.40.0, después de las líneas aparece la tarjeta «Forma de pago»: la casilla «Pagos con IGV» (marcada si la moneda es PEN, desmarcada si es USD) y las cinco modalidades (Adelanto, Contado, Crédito, Adelanto + contado, Adelanto + crédito). Elegir una crea sus filas con fecha probable, monto y el selector «monto / %»; el pie muestra el cuadre. **No se guarda**;
  - al salir aparece «¿Salir sin guardar?» y no se crea nada.
- **Tipo:** SOLO LECTURA

#### REG-04 · Importar compras (solo previsualizar)
- **Rol:** P
- **Pantalla:** Registro › «Importar compras»
- **Pasos:** 1) Abrir. 2) Leer la tarjeta «Plantilla y modo». 3) No subir archivos reales.
- **Resultado esperado:**
  - aparecen «Descargar plantilla (Excel)» y la casilla «Carga inicial de compras ya hechas» (no marcarla);
  - bajo el título, el plegable «¿Cómo lleno el archivo?» (desde la 0.39.0) se abre y explica cómo llenar cada columna, con «La agrupación sale de la marca: no la escribas» y LLEGADA y ENTREGAS con `2026-12`;
  - desde la 0.40.1, el mismo plegable sigue con «Cómo llenar la forma de pago (hoja PAGOS)» y la tabla de las cinco modalidades;
  - **no se pulsa «Aplicar» nunca**.
- **Tipo:** SOLO LECTURA

#### REG-05 · Acciones de escritura de una compra real
- **Rol:** P
- **Pantalla:** detalle de una compra
- **Pasos:** solo comprobar si están los botones de etapa (por ejemplo «Desestimar»), de OC, de ingreso, «Cancelar compra» y, desde la 0.40.0, «Completar forma de pago» o «Editar forma de pago», [Marcar pagado] y [Desmarcar]. **No pulsar ninguno.**
- **Resultado esperado:** cada acción abre un diálogo con «Motivo» y botones como «Volver». Confirmar cambiaría la etapa, el stock o el historial de una compra real.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** la compra real.
  - **Cómo se deshace:** varias acciones son irreversibles; «Desestimar» avisa que no se puede deshacer, y una forma de pago guardada no se puede quitar (solo cambiar).
  - **Riesgo:** alto.

### PAG · Compras › Pagos comprometidos (nueva en 0.40.0)

#### PAG-01 · Cabecera, aviso y estado al publicar
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/pagos` · «Pagos comprometidos»
- **Pasos:** 1) Abrir desde el menú. 2) Leer la cabecera, el plegable de explicación y el aviso amarillo. 3) Pulsar [Ver en Registro] y volver.
- **Resultado esperado:**
  - el título es «Pagos comprometidos», con «Lo que falta pagar a los proveedores, mes a mes, según la forma de pago de cada compra.» y el botón «Descargar Excel»;
  - mientras ninguna compra tenga forma de pago, no hay cuadros: «No hay pagos comprometidos con estos filtros.» · «Ninguna compra tiene partes sin pagar.»;
  - el aviso dice «N compras no tienen forma de pago y no están en este cuadro: X con OC emitida (S/ …, costo sin IGV) y Y sin OC emitida.» (al publicar, 76: 66 y 10). Se resume la cantidad, sin copiar el monto;
  - [Ver en Registro] abre Registro con `forma_pago=sin` y todas las filas con el chip «Sin forma de pago».
- **Tipo:** SOLO LECTURA

#### PAG-02 · Filtros
- **Rol:** P
- **Pantalla:** Pagos comprometidos
- **Pasos:** 1) Apagar y encender «Incluir compras sin OC emitida» e «Incluir intercompany». 2) Cambiar «Moneda», «Ventana» (6, 12 o 18 meses) y los chips de «Tipo» (Adelanto, Contado, Crédito). 3) Escribir en «Buscar». 4) Recargar la página. 5) Pulsar «Quitar filtros».
- **Resultado esperado:**
  - cada cambio queda en la URL y sigue al recargar; «Quitar filtros» vuelve a los valores por defecto y conserva la búsqueda;
  - si ya hay compras con forma de pago: un bloque por moneda, siempre «Soles (S/)» antes que «Dólares (US$)», cada uno con cuatro KPIs («Vencido sin marcar como pagado», «Este mes», «Próximos 3 meses», «Total comprometido»), el cuadro «Por mes» (Vencido en ámbar, los meses, «Más adelante» y «Total», que queda fija a la derecha al desplazar) y el detalle por proveedor; lo sin OC emitida va en un tono más claro con «(N sin OC emitida)» y desaparece al apagar el interruptor;
  - desde la 0.40.1, «Moneda» ofrece «Todas, por separado», PEN, USD y «Todo en soles (referencial)»;
  - si todavía no hay ninguna, los filtros funcionan igual y la hoja sigue vacía; anotarlo.
- **Tipo:** SOLO LECTURA

#### PAG-03 · Celular
- **Rol:** C
- **Pantalla:** Pagos comprometidos, a 375 px o en el celular
- **Pasos:** 1) Abrir. 2) Si hay compras con forma de pago, tocar un proveedor de una tarjeta de mes y cerrar su detalle.
- **Resultado esperado:** los filtros y el aviso caben sin scroll horizontal; los KPIs se apilan; en vez del cuadro hay una tarjeta por mes, con «Vencido» primero (y, desde la 0.40.1, «Pagado (últimos 12 meses)» al final, en gris, si se enciende «Mostrar pagados»); el detalle del proveedor se abre a pantalla completa y se cierra sin guardar nada.
- **Tipo:** SOLO LECTURA

#### PAG-04 · Marcar y desmarcar pagado
- **Rol:** P y C
- **Pantalla:** Pagos comprometidos (detalle por proveedor) y el detalle de una compra con OC emitida y forma de pago
- **Pasos:** solo comprobar si están los botones. **No pulsar ninguno.**
- **Resultado esperado:** con P, [Marcar pagado] en las partes por pagar de las compras con OC emitida (dentro de la columna «Total») y [Desmarcar] en las pagadas; con C, [Marcar pagado] sí y [Desmarcar] nunca. En las compras sin OC emitida no hay [Marcar pagado].
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** la marca de pagado de una compra real (y su historial).
  - **Cómo se deshace:** desmarcar, con motivo y solo A, P o G; el historial conserva los dos eventos.
  - **Riesgo:** medio. El recorrido con compras «PRUEBA-08P-n» está en la sección BK del checklist.

#### PAG-05 · Todo en soles y Mostrar pagados (nueva en 0.40.1)
- **Rol:** P
- **Pantalla:** Pagos comprometidos
- **Pasos:** 1) Elegir Moneda › «Todo en soles (referencial)». 2) Volver a «Todas, por separado». 3) Encender «Mostrar pagados» y comparar los KPIs con los de antes. 4) Recargar. 5) «Quitar filtros».
- **Resultado esperado:**
  - en soles, un solo bloque con la frase «Los pagos en dólares van convertidos al TC teórico S/ … por US$ (versión …), referencial. Se siguen pagando en dólares.»; cada parte en dólares conserva debajo su monto original;
  - con «Mostrar pagados», la columna «Pagado (últimos 12 meses)» en gris, a la izquierda de «Vencido»; **los KPIs y el «Total» no cambian**;
  - los dos quedan en la URL (`moneda=soles`, `pagados=1`), siguen al recargar y salen con «Quitar filtros»;
  - si no hay pagos en dólares o ninguno pagado, anotarlo y seguir.
- **Tipo:** SOLO LECTURA

### VYE · Compras › Viajes y embarques

#### VYE-01 · Pestañas
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/agrupadores` · «Viajes y embarques»
- **Pasos:** recorrer «Embarques», «Por cerrar (n)», «Viajes», «Sin agrupador» e «Importar».
- **Resultado esperado:**
  - cada pestaña carga y aparece la barra «Viaje activo»;
  - en «Embarques» se lee «Cuánto falta entrar al stock en cada contenedor y en qué mes, según «Por recibir».», con «Excel» y «Nuevo embarque»;
  - desde la 0.35.6, sobre las tarjetas de «Embarques» se lee «El color de cada tarjeta indica el mes en que entra al stock.» y cada tarjeta lleva arriba una banda de color con el código y nombre en blanco; dos tarjetas con el mismo «Entra al stock» tienen el mismo color, meses seguidos tienen colores distintos y las canceladas van en gris; pulsar cualquier parte de la tarjeta (cifras, mini línea, pie) abre su detalle;
  - desde la 0.39.1, «Con pendiente» incluye los embarques con solo compras sin OC emitida: van en un tono más claro del color de su mes, con la insignia «Sin OC emitida», «Ingreso pendiente» a secas (o «Retrasado») y «todas sin OC emitida» bajo «Por ingresar»; la leyenda suma «Tono claro = sin OC emitida.» y la cabecera, «(de ellas N sin OC emitida)»; ya no aparece «+ N u sin OC emitida (no cuentan)»;
  - en «Viajes» aparecen los chips «Mis viajes» / «Todos», «Buscar», «Excel» y «Nuevo viaje».
- **Tipo:** SOLO LECTURA

#### VYE-02 · Detalle de un embarque y de un viaje
- **Rol:** P
- **Pantalla:** Viajes y embarques
- **Pasos:** 1) Abrir un embarque y volver con «Volver a los embarques». 2) Abrir un viaje y volver con «Volver a los viajes».
- **Resultado esperado:** los dos cargan sin error. **No se pulsan** «Editar», «Cerrar viaje», «Cancelar viaje» ni la acción de fechas. Desde la 0.41.0, en el detalle de un viaje no cancelado aparece «Proforma del viaje» y, si tiene unidades canceladas, la frase «Este viaje tiene … canceladas…» debajo de los botones.
- **Tipo:** SOLO LECTURA

#### VYE-03 · Por cerrar
- **Rol:** P (y C)
- **Pantalla:** «Por cerrar»
- **Pasos:** 1) Abrir la pestaña. 2) Leer «Qué hace cada acción». 3) Abrir «Ver paquetes» en una fila. 4) Mirar «Cerradas recientemente».
- **Resultado esperado:**
  - aparecen los chips «Mis embarques» / «Todos» y el filtro «Tipo de llegada»;
  - desde la 0.35.6, si hay tarjetas de embarque, sobre ellas se lee «El color de cada embarque indica el mes en que entra al stock.»; las tarjetas de compras sin embarque no llevan color;
  - **no se pulsan** «Cerrar», «Cerrar paquete», «Reprogramar» ni «Deshacer»;
  - con C, los botones de cerrar no deben aparecer.
- **Tipo:** SOLO LECTURA

#### VYE-04 · Cerrar o reprogramar llegadas, fechas e importar
- **Rol:** P
- **Pantalla:** Por cerrar, detalle de embarque e Importar
- **Pasos:** solo comprobar que los botones existen.
- **Resultado esperado:** cerrar una llegada la saca de «Por cerrar» y la deja en «Cerradas recientemente» con «Deshacer».
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** las llegadas y fechas reales.
  - **Cómo se deshace:** con «Deshacer», pero mueve datos que leen todos.
  - **Riesgo:** alto.

#### VYE-05 · Viaje activo
- **Rol:** C o P
- **Pantalla:** barra «Viaje activo»
- **Pasos:** 1) Anotar el viaje activo. 2) Elegir otro. 3) Volver al original.
- **Resultado esperado:** el filtro de la lista cambia. Es una preferencia de este navegador. Desde la 0.41.0, la opción para lo que no tiene viaje dice «Sin viaje», a secas.
- **Tipo:** SOLO LECTURA. No cambia datos compartidos; **dejarlo como estaba**.

### PRF · Compras › Proformas (nueva en 0.41.0)

Toda el área es de lectura: la pantalla no tiene botones que escriban. En el informe no se copian importes, proveedores ni marcas.

#### PRF-01 · Compras por viaje
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/proformas` · «Proformas»
- **Pasos:** 1) Abrir. 2) Leer los bloques «En viajes» y «Sin viaje». 3) Abrir un viaje del cuadro. 4) Cambiar «Agrupar por» a «Proveedor» y abrir uno.
- **Resultado esperado:**
  - abre en la pestaña «Compras por viaje», sin aplicar el viaje activo;
  - cada bloque dice compras, líneas, unidades, «Total US$», «Total S/» y «De ello, sin OC»; una moneda sin líneas dice «—» y ningún total junta las dos;
  - un viaje se abre en sus proveedores y un proveedor, en sus viajes; el pie «Total» es el mismo con las dos agrupaciones; «Sin viaje» va al final;
  - si hay compras de la carga inicial, una nota lo dice; si hay costos en soles, un aviso dice «El costo en soles se muestra como se registró; falta confirmar qué incluye.».
- **Tipo:** SOLO LECTURA

#### PRF-02 · Proforma interna
- **Rol:** P (repetir con C)
- **Pantalla:** Proformas › «Proforma interna»
- **Pasos:** 1) Desde el cuadro, pulsar «Ver líneas» de una fila. 2) Volver con «Atrás». 3) Abrir la pestaña «Proforma interna» y, si aparece, pulsar «Ver todos los viajes». 4) Pulsar «Ver 100 más». 5) Desplazar la tabla de lado.
- **Resultado esperado:**
  - «Ver líneas» abre la interna con ese viaje o proveedor, y «Atrás» vuelve al cuadro con lo que estaba abierto;
  - arriba dice «N de M líneas»; cada fila lleva a la derecha su total y, debajo, las unidades por el costo registrado o «Sin costo»;
  - «Ver 100 más» agrega filas sin cambiar los totales del pie;
  - ninguna cifra se ve cortada; no hay columnas de PVP, CV ni margen.
- **Tipo:** SOLO LECTURA. En la barra «Viaje activo» **no elegir otro viaje**: cambia la preferencia (eso es VYE-05).

#### PRF-03 · Filtros y enlace
- **Rol:** P
- **Pantalla:** Proformas, las dos pestañas
- **Pasos:** 1) Elegir un proveedor. 2) Escribir en «Buscar». 3) En «Más filtros», poner «Comprado desde» posterior a «Comprado hasta» y luego corregirlo. 4) Apagar «Incluir compras sin OC». 5) Recargar. 6) «Quitar filtros».
- **Resultado esperado:** con las fechas al revés bajo el campo se lee que «Hasta» es anterior a «Desde»; cada filtro queda en la URL y sigue al recargar; con el interruptor apagado, «De ello, sin OC» dice «—»; «Quitar filtros» los limpia y conserva la búsqueda.
- **Tipo:** SOLO LECTURA

#### PRF-04 · Desde el detalle de un viaje
- **Rol:** P o C
- **Pantalla:** Viajes y embarques › un viaje › «Proforma del viaje»
- **Pasos:** 1) Abrir un viaje que no sea el activo. 2) Pulsar «Proforma del viaje». 3) Pulsar «Volver al viaje activo».
- **Resultado esperado:** abre la proforma interna de ese viaje con «Tu viaje activo no cambió.»; al volver, la lista usa el viaje activo de siempre.
- **Tipo:** SOLO LECTURA

#### PRF-05 · Celular
- **Rol:** C
- **Pantalla:** Proformas, a 375 px o en el celular
- **Pasos:** 1) Recorrer las dos pestañas. 2) Abrir «Por proveedor» en una tarjeta de viaje y «Ver más» en una de línea.
- **Resultado esperado:** todo son tarjetas, sin scroll horizontal; los dos totales van en renglones separados; el título de cada línea es género y línea, o «Lote al barrer».
- **Tipo:** SOLO LECTURA

### FOT · Compras › Fotos

#### FOT-01 · Fotos de las compras
- **Rol:** P (repetir con C)
- **Pantalla:** `/compras/fotos` · «Fotos»
- **Pasos:** 1) Abrir. 2) Usar «Origen», «Estado de la compra», «Proveedor» y «Buscar». 3) Pasar de página.
- **Resultado esperado:** el título es «Fotos de las compras» y la lista de líneas se filtra.
- **Tipo:** SOLO LECTURA

#### FOT-02 · Subir, quitar o limpiar fotos
- **Rol:** A y P
- **Pantalla:** Fotos y el menú «Más acciones»
- **Pasos:** comprobar que «Más acciones» existe. **No subir, quitar ni limpiar.**
- **Resultado esperado:** con A, «Más acciones» ofrece limpiar las fotos huérfanas; con los demás roles, no.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** las fotos de líneas reales.
  - **Cómo se deshace:** una foto quitada no vuelve.

### PRV · Compras › Proveedores

#### PRV-01 · Lista y ficha
- **Rol:** P (repetir con C y, si se dispone, con A)
- **Pantalla:** `/compras/proveedores` · «Proveedores»
- **Pasos:** 1) Usar «Buscar», «País», los chips «Activos» / «Inactivos» / «Todos» y la casilla «Solo intercompany». 2) Abrir un proveedor con «Ver más». 3) Recorrer las pestañas «Ficha» e «Historial». 4) Pulsar «Volver a la lista».
- **Resultado esperado:**
  - con P y C aparece «Nuevo proveedor» y **no** aparece «Excel» (desde la 0.35.6 es solo del admin); con A aparecen los dos;
  - desde la 0.35.7, junto a «Solo intercompany» está el chip «Sin contacto para compras (N)»: al activarlo, la lista muestra solo esos proveedores, ordenados por «Compras» de más a menos, cada uno con el badge rojo «Sin contacto para compras»; «Ficha incompleta» se ve en ámbar. En la ficha de uno de ellos se lee «Para cargar compras falta un contacto con teléfono y correo.» (no se pulsa «Editar»);
  - la ficha muestra «Empresa», «Importación» y «Contactos»;
  - con P aparecen «Editar», «Desactivar» y quizá «Eliminar»; con C, solo «Editar».
  - **No se pulsa nada.**
- **Tipo:** SOLO LECTURA

### PRO · Planificación › Proyección de unidades

#### PRO-01 · Cabecera de la viva
- **Rol:** P (repetir con G)
- **Pantalla:** `/planificacion/proyeccion` · «Proyección de unidades»
- **Pasos:** 1) Abrir. 2) Leer la tarjeta de la proyección viva. 3) Mirar los chips de salud.
- **Resultado esperado:**
  - **Tarjeta de la viva:** lleva la insignia «Viva» y el texto «Compras, Huecos y la Mesa leen esta proyección.». Trae «Último cambio: …», los botones «Guardar foto», «Historial» y «Fotos» y, si toca, «Actualizar con la venta hasta …».
  - **Sin «Nueva proyección»:** como existe la viva, no aparece ese botón.
- **Tipo:** SOLO LECTURA

#### PRO-02 · Pestañas
- **Rol:** P
- **Pantalla:** Proyección
- **Pasos:** recorrer «Factores del Niño», «Tiendas nuevas y cierres», «Crecimientos», «Por línea», «Aprobación», «Matriz» y «Mensual».
- **Resultado esperado:**
  - son 7 pestañas y no está «Propuesta IA»;
  - cada una carga sin error y la URL lleva `pestana=`;
  - sin elegir pestaña, se abre «Por línea».
- **Tipo:** SOLO LECTURA

#### PRO-03 · Por línea (solo mirar)
- **Rol:** P
- **Pantalla:** Proyección › «Por línea»
- **Pasos:** 1) Filtrar por género y mundo. 2) Abrir una fila. 3) Mirar su detalle y su gráfico mensual. 4) Cerrar.
- **Resultado esperado:** el detalle carga. **No se toca** ninguna celda de decisión ni ningún botón de aprobar.
- **Tipo:** SOLO LECTURA

#### PRO-04 · Matriz y Mensual
- **Rol:** P
- **Pantalla:** «Matriz» y «Mensual»
- **Pasos:**
  1. En «Matriz», desplegar o plegar un grupo («Desplegar» / «Plegar»).
  2. Pulsar una línea («Abrir esta línea en Por línea») y volver.
  3. En «Mensual», cambiar «Bloque de tiendas» y la casilla «Mostrar por agrupación de marca».
- **Resultado esperado:** las vistas se actualizan («Actualizando…»). Los encabezados y la primera columna quedan fijos al desplazar.
- **Tipo:** SOLO LECTURA

#### PRO-05 · Crecimientos y «Ver por tienda»
- **Rol:** P
- **Pantalla:** «Crecimientos»
- **Pasos:** 1) Pulsar «Ver por tienda» en un género · mundo. 2) Cerrar.
- **Resultado esperado:** se abre la venta por tienda, con «Descargar Excel» (lo prueba XLS-05).
- **Tipo:** SOLO LECTURA

#### PRO-06 · Historial
- **Rol:** P
- **Pantalla:** cabecera de la viva › «Historial»
- **Pasos:** 1) Abrir. 2) Usar «Filtrar el historial». 3) Pulsar «Mostrar más». 4) Cerrar.
- **Resultado esperado:** se ven los «Eventos de la proyección». **No se pulsa** «Deshacer» en ningún evento.
- **Tipo:** SOLO LECTURA

#### PRO-07 · Fotos y Comparar
- **Rol:** P
- **Pantalla:** «Fotos» → `/planificacion/proyeccion/fotos`
- **Pasos:**
  1. Abrir.
  2. Filtrar por tipo («Mensual», «Guardada a mano», «Aprobación de dirección», «Cierre de año»).
  3. Pulsar «Abrir» en una foto.
  4. Pulsar «Volver a la viva».
  5. Pulsar «Comparar con la viva».
  6. Marcar dos fotos y pulsar «Comparar dos fotos».
- **Resultado esperado:**
  - el título es «Fotos de la proyección» y abajo va «Archivo anterior»;
  - una foto abierta muestra la banda «… · solo lectura» con «Volver a la viva»;
  - «Comparar proyecciones» muestra A (antes), B (después) y «B − A».
- **Tipo:** SOLO LECTURA

#### PRO-08 · Escrituras de la proyección
- **Rol:** P
- **Pantalla:** Proyección
- **Pasos:** solo comprobar que los botones existen. **No pulsar:**
  - «Recalcular» (se prueba aparte en PRO-09, solo con el «sí» de Javier);
  - «Actualizar con la venta hasta …»;
  - «Guardar foto» (crea una foto que no se puede borrar);
  - las decisiones de «Por línea»;
  - aprobar o reaprobar en «Aprobación»;
  - «Deshacer» del Historial;
  - «Cerrar», «Archivar» y «Eliminar» (con la viva no deberían aparecer).
- **Resultado esperado:** con la viva no se ven «Cerrar» ni «Archivar».
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** decisiones reales que leen Compras, Huecos, la Mesa e Inicio.
  - **Cómo se deshace:** parcialmente, con «Deshacer».
  - **Riesgo:** muy alto.

#### PRO-09 · Barra de avance durante «Recalcular» (nueva en 0.35.0; **decisión de Javier**)
- **Rol:** P (la barra también la ven A y G; C no entra a la pantalla)
- **Pantalla:** Proyección, cabecera de la viva
- **Antes de empezar:** pedir el «sí» de Javier **en ese momento**. Sin él, la prueba se salta (⏭ saltada) y solo se comprueba que «Recalcular» está. Si Javier prefiere pulsarlo él, se observa desde otra sesión (paso 6).
- **Pasos:**
  1. Anotar la hora.
  2. Pulsar «Recalcular».
  3. Mirar la cabecera durante el cálculo (de 30 a 60 s): leer las etapas, el porcentaje y «Empezó hace …».
  4. En el teléfono, a mitad del cálculo, apagar la pantalla 10 a 20 s y volver a encenderla.
  5. Esperar a que termine.
  6. (Opcional) Con una segunda sesión (otro rol o navegador) abierta en la misma pantalla mientras se recalcula, mirar la barra ahí.
- **Resultado esperado:**
  - **Paso 3:** en lugar del aviso azul de antes, una barra con el texto «La proyección se está calculando. Mientras tanto no se puede editar; esta pantalla se actualiza sola al terminar.». Al principio dice «Preparando…» (la barra puede moverse de lado a lado sin porcentaje); después avanza por «Leyendo la venta: *n* de *N*» (*N* ronda 20), «Calculando» y «Guardando: *n* de *M*», con un porcentaje que **nunca retrocede**, y «Empezó hace … s» que corre cada segundo. Mientras tanto no se puede editar.
  - **Paso 4:** al volver, la barra sigue avanzando (o ya terminó). Si el pedido se cortó, aparece la nota «Se perdió la conexión con esta pantalla, pero el cálculo sigue en el servidor. La barra se actualiza sola.» y **no** sale un error.
  - **Paso 5:** la barra desaparece y sale «Proyección recalculada. Tus decisiones se conservaron; las que cambiaron de propuesta o de curva quedaron marcadas.». Si el cálculo se detuvo sin guardar, sale un aviso que lo dice y pide volver a recalcular: anotarlo como hallazgo, con la hora.
  - **Paso 6:** la otra sesión ve la misma barra, que se actualiza más despacio (cada ~5 s).
  - Anotar el tiempo total del cálculo.
- **Tipo:** ESCRIBE · **solo con el «sí» de Javier; si no, SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** las propuestas, curvas y totales calculados de la viva (los leen Compras, Huecos, la Mesa e Inicio). **No cambia ninguna decisión**: «Recalcular» conserva lo decidido y marca lo que cambió de propuesta o de curva.
  - **Cómo se deshace:** no tiene deshacer; si algo sale mal, se corrige volviendo a pulsar «Recalcular».
  - **Riesgo:** medio. Si falla a mitad, la viva queda «incompleta» y el Flujo lee la foto de referencia hasta el próximo recálculo bueno.

### MES · Planificación › Mesa de decisión anual

#### MES-01 · Barra superior y pestañas
- **Rol:** P (repetir con G)
- **Pantalla:** `/planificacion/mesa` · «Mesa de decisión anual»
- **Pasos:** 1) Abrir. 2) Cambiar el chip «Grupo» (Hombre, Mujer, Infantil). 3) Recorrer las pestañas «Mesa», «Láminas» y «Corridas».
- **Resultado esperado:**
  - aparecen los botones «Descargar Excel» y «Recalcular el motor» (este último no se pulsa) y las cifras clave del grupo;
  - si hay más de una proyección, el selector «Proyección de Vector2»;
  - cada pestaña carga.
- **Tipo:** SOLO LECTURA

#### MES-02 · Lista de láminas y una lámina
- **Rol:** P
- **Pantalla:** Mesa › «Mesa»
- **Pasos:**
  1. Filtrar por estado (Todas, Pendientes, Aprobadas, Con plan comercial), «Mundo» y «Buscar».
  2. Abrir una lámina.
  3. Mirar «Decisión», «Por tienda», «Desglose por GML», «Por agrupación de marca» y «Por grupo de GMLE».
  4. Abrir «Versiones» si está.
- **Resultado esperado:**
  - la lámina carga con los radios Motor · Vector2 · Plan comercial · Otra cifra (la tarjeta «Por tienda» dice «Motor con venta hasta …» y su columna «Motor vigente»), la «Nota» y «Aprobar lámina»;
  - **no se cambia** ningún radio, ajuste ni nota;
  - si se tocó algo por error, al salir aparece «Hay cambios sin guardar»: elegir «Salir sin guardar».
- **Tipo:** SOLO LECTURA

#### MES-03 · Láminas y Corridas
- **Rol:** P y A
- **Pantalla:** «Láminas» y «Corridas»
- **Pasos:** 1) Mirar el «Catálogo de láminas» y «GML con venta sin lámina». 2) Mirar «Corridas del motor».
- **Resultado esperado:**
  - con A aparece el enlace «Migración del prototipo (una vez)»; con P y G, no;
  - en «Corridas», con P se lee «Solo un admin puede recalcular el motor con otros parámetros…».
- **Tipo:** SOLO LECTURA

#### MES-04 · Escritura en Vector2 (solo mirar)
- **Rol:** P
- **Pantalla:** Mesa › tarjeta «Escritura en Vector2»
- **Pasos:** 1) Pulsar «Historial de escrituras». 2) Cerrar. **No pulsar «Escribir todas las aprobadas pendientes».**
- **Resultado esperado:** el historial abre y lista las escrituras, o dice «Todavía no se escribió nada de la mesa en esta proyección.»
- **Tipo:** SOLO LECTURA

#### MES-05 · Escrituras de la Mesa
- **Rol:** P y A
- **Pantalla:** Mesa
- **Pasos:** solo comprobar que existen estos botones, sin pulsarlos:
  - «Guardar ajustes», «Aprobar lámina», «Guardar y volver a aprobar»;
  - «Retirar aprobación», que pide «Nota (obligatoria)»;
  - «Escribir todas las aprobadas pendientes», «Adoptar» y «Deshacer» una escritura;
  - «Recalcular el motor».
- **Resultado esperado:**
  - aprobar mostraría «Lámina aprobada.»;
  - retirar mostraría «Aprobación retirada. Los ajustes guardados se conservan.»;
  - escribir cambiaría la proyección viva.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** decisiones anuales reales.
  - **Cómo se deshace:** a veces, con versiones o «Deshacer».
  - **Riesgo:** muy alto.

### SEG · Planificación › Seguimiento mensual

#### SEG-01 · Tabla y filtros
- **Rol:** P (repetir con G)
- **Pantalla:** `/planificacion/seguimiento` · «Seguimiento mensual»
- **Pasos:**
  1. Abrir.
  2. Elegir el «Plan de referencia» («La que usa Compras»).
  3. Cambiar «Segmento», «Vista de la tabla» («Grupos» / «Líneas») y «Filtrar por diagnóstico».
  4. Usar «Género», «Mundo» y «Buscar».
- **Resultado esperado:** la tabla se filtra. Sin resultados se lee «Ninguna línea o grupo cumple los filtros.»
- **Tipo:** SOLO LECTURA

#### SEG-02 · Detalle de un desvío
- **Rol:** P
- **Pantalla:** Seguimiento › una línea con desvío
- **Pasos:** abrir el detalle. **No pulsar «Revisar».**
- **Resultado esperado:** el detalle trae el diagnóstico y, si hay desvío sin revisar, el botón «Revisar».
- **Tipo:** SOLO LECTURA

#### SEG-03 · Revisar un desvío
- **Rol:** P
- **Pantalla:** «Revisar»
- **Pasos:** no se ejecuta.
- **Resultado esperado:** el diálogo mostraría las columnas Plan, Real, Ritmo, Δ vs plan, Δ vs ritmo y vs año anterior, una «Nota» y los botones «Confirmar el plan» y «Ajustar en Proyección».
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** registra una revisión real de un desvío y quita el pendiente de Inicio.
  - **Cómo se deshace:** no hay forma visible.

### DIR · Planificación › Aprobación de dirección

#### DIR-01 · Tablero
- **Rol:** P (repetir con G y A)
- **Pantalla:** `/planificacion/aprobacion-direccion` · «Aprobación de dirección»
- **Pasos:** 1) Abrir. 2) Elegir «Proyección» y «Comparar con» (proyecciones o fotos). 3) Mirar «Para decidir», «Explorar», «Mes a mes» y «Desglose».
- **Resultado esperado:**
  - «Para decidir» dice «Siempre la proyección entera, sin filtros: es lo que se aprueba.»;
  - con la viva se lee «Proyección viva: es la que usa Compras…»;
  - con P y G **no** aparece «Decidir»; con A sí aparece (en pantalla mediana o grande).
- **Tipo:** SOLO LECTURA

#### DIR-02 · Decidir
- **Rol:** A
- **Pantalla:** «Decidir»
- **Pasos:** no pulsar.
- **Resultado esperado:** abriría «Decisión de dirección», con «Decisión», «Motivo», «Comentario» y «Registrar decisión». Aprobar guarda una foto «Aprobación de dirección».
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** la aprobación oficial.
  - **Cómo se deshace:** no se deshace.

### CUR · Planificación › Curvas y crecimiento

#### CUR-01 · Curvas de estacionalidad
- **Rol:** P
- **Pantalla:** `/planificacion/curvas-estacionalidad` · «Curvas de estacionalidad»
- **Pasos:** 1) Recorrer «Agrupaciones», «Años Niño», «Periodos atípicos» y «Crecimiento por género × mundo». 2) En «Agrupaciones», filtrar por temporada (Todas, Invierno, Verano, Toda temporada). 3) Abrir una agrupación y volver.
- **Resultado esperado:**
  - el menú marca «Curvas de estacionalidad» salvo en la pestaña de crecimiento, donde marca «Crecimiento por género y mundo»;
  - el detalle de la agrupación carga con su gráfico.
- **Tipo:** SOLO LECTURA

#### CUR-02 · Crecimiento por género y mundo
- **Rol:** P
- **Pantalla:** menú «Crecimiento por género y mundo»
- **Pasos:** 1) Abrir. 2) Abrir un género × mundo y volver.
- **Resultado esperado:** la URL lleva `pestana=genero-mundo` (o `gm=` en el detalle) y la entrada del menú queda marcada.
- **Tipo:** SOLO LECTURA

#### CUR-03 · Años Niño
- **Rol:** P
- **Pantalla:** «Años Niño»
- **Pasos:** pulsar «Ver mes a mes» y después «Ocultar meses».
- **Resultado esperado:** la tabla de ratios se despliega y se pliega. **No pulsar «Volver a calcular».**
- **Tipo:** SOLO LECTURA

#### CUR-04 · Curvas, periodos y crecimientos
- **Rol:** P
- **Pantalla:** Curvas
- **Pasos:** solo comprobar que existen estos botones, sin pulsarlos:
  - «Aprobar esta curva»;
  - «Retirar curva»;
  - «Crear periodo»;
  - «Desactivar» o «Eliminar» un periodo;
  - aprobar un crecimiento.
- **Resultado esperado:** al aprobar o crear algo, otras curvas pasarían a «Obsoleta» y la proyección quedaría desactualizada.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** curvas reales.
  - **Cómo se deshace:** con versiones; afecta a la proyección.

### MBA · Planificación › Marcas al barrer por línea

#### MBA-01 · Lista y detalle
- **Rol:** P
- **Pantalla:** `/planificacion/marcas-barrer` · «Marcas al barrer por línea»
- **Pasos:** 1) Abrir. 2) Filtrar. 3) Abrir una marca y mirar sus bloques (peso, estacionalidad, reparto y versiones). 4) Volver.
- **Resultado esperado:** carga sin error. **No se aprueba** ningún reparto.
- **Tipo:** SOLO LECTURA

### VST · Planificación › Carga de venta y stock

#### VST-01 · Pestañas
- **Rol:** P
- **Pantalla:** `/planificacion/venta-stock` · «Carga de venta y stock»
- **Pasos:** recorrer «Cargar», «Cargas por mes» y «Mapeos». En «Cargas por mes», abrir el detalle de un mes y volver.
- **Resultado esperado:** carga sin error.
- **Tipo:** SOLO LECTURA

#### VST-02 · Cargar venta
- **Rol:** P
- **Pantalla:** «Cargar»
- **Pasos:** no subir archivos.
- **Resultado esperado:** pediría un «Archivo CSV o Excel de QlikView» y publicaría un mes.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** la venta y el stock oficiales.
  - **Cómo se deshace:** no se deshace.

### MAE · Maestros

#### MAE-01 · Árbol de producto
- **Rol:** P (repetir con C)
- **Pantalla:** `/maestros/arbol` · «Árbol de producto»
- **Pasos:** 1) Elegir un género, un mundo y una línea en las columnas «Géneros», «Mundos» y «Líneas». 2) Marcar «Mostrar inactivos». 3) Probar el filtro «Todos los nodos» / «Abiertos a GMLE».
- **Resultado esperado:**
  - con P aparecen «Catálogos» e «Importar archivo»; con C no (ver ACC-06);
  - «Catálogos» (`/maestros/arbol/catalogos`) abre «Catálogos del árbol», con «Géneros», «Mundos», «Líneas» y «Agrupaciones de talla». **No se crea** «Nueva línea» ni se desactiva nada.
- **Tipo:** SOLO LECTURA

#### MAE-02 · Responsables género-mundo
- **Rol:** P, C y G
- **Pantalla:** `/maestros/responsables`
- **Pasos:** 1) Usar los chips «Mis combinaciones» / «Todas» / «Faltantes». 2) Usar el filtro de responsable. 3) Mirar «Carga por responsable».
- **Resultado esperado:** la matriz se filtra. **No se asigna** nada («Asignar toda la matriz» no se pulsa).
- **Tipo:** SOLO LECTURA

#### MAE-03 · Precios objetivo
- **Rol:** P y C
- **Pantalla:** `/maestros/precios-objetivo`
- **Pasos:** recorrer «Precios», «Parámetros teóricos» e «Historial».
- **Resultado esperado:**
  - carga sin error;
  - **no se pulsan** «Definir», «Editar», «Quitar» ni «Guardar nueva versión»;
  - con C no aparece la acción de importar.
- **Tipo:** SOLO LECTURA

#### MAE-04 · Marcas y agrupaciones
- **Rol:** P
- **Pantalla:** `/maestros/marcas` · «Marcas y agrupaciones»
- **Pasos:** recorrer «Agrupaciones», «Marcas», «Conjuntos», «Marcas relevantes por GML» e «Importar».
- **Resultado esperado:** carga sin error. En «Marcas», los chips suman «Creadas al importar» (desde la 0.39.0; con 0 si nadie creó marcas desde el importador de compras). En «Marcas relevantes por GML» se puede abrir «Agregar GML» y elegir marcas en el selector, pero **no se pulsa** el botón de asignar.
- **Tipo:** SOLO LECTURA

#### MAE-05 · Pantallas de configuración
- **Rol:** P
- **Pantalla:** Maestros › Configuración
- **Pasos:**
  1. «Agrupaciones de estacionalidad» (`/maestros/estacionalidad`): recorrer «Mapa», «Agrupaciones», «Asignación», «Faltantes (n)» e «Importar».
  2. «Revisión de estacionalidad por línea» (`/maestros/agrupacion-gmle`): recorrer «Resumen», «Detalle» y «Anomalías (n)», y filtrar por una agrupación.
  3. «Tiendas y aperturas» (`/maestros/tiendas`): recorrer «Tiendas», «Calendario», «Importar» y «Ubicaciones ignoradas», y marcar «Mostrar inactivos».
  4. «Intercompany» (`/maestros/intercompany`): recorrer «Reglas» e «Historial».
- **Resultado esperado:**
  - todo carga sin error;
  - en la revisión, el histograma y la tabla cambian con el filtro;
  - en Intercompany aparecen «+ Nueva regla» (no se pulsa) y «Excel»;
  - no se asigna, edita ni importa nada.
- **Tipo:** SOLO LECTURA

#### MAE-06 · Edición de maestros
- **Rol:** P
- **Pantalla:** todos los maestros
- **Pasos:** no editar, importar, desactivar ni eliminar nada.
- **Resultado esperado:** cualquier cambio en una marca, tienda, agrupación, responsable, regla intercompany o precio objetivo recalcula el Flujo, Huecos o la Proyección de todos.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** maestros reales.
  - **Cómo se deshace:** a mano, con riesgo de dejarlo distinto.

### ADM · Administración

#### ADM-01 · Usuarios (admin)
- **Rol:** A
- **Pantalla:** `/usuarios` · «Usuarios»
- **Pasos:** 1) Mirar la tarjeta «Nuevo usuario» y la tabla «Usuarios registrados». 2) Pulsar el enlace de «Responsable de» de un comprador y volver.
- **Resultado esperado:**
  - la tabla tiene las columnas Usuario, Rol, Responsable de y Estado, y el propio usuario lleva «(tú)»;
  - el enlace abre la matriz de responsables;
  - desde la 0.36.0 hay dos pestañas, «Usuarios» e «Historial»; en la fila propia no está «Clave», sino el enlace «Mi cuenta»;
  - «Historial» muestra la tabla Cuándo, Quién, A quién y Qué, con los filtros «Usuario» y «Acción», sin ninguna contraseña (en el celular, en tarjetas);
  - **no se copian correos** al informe.
- **Tipo:** SOLO LECTURA

#### ADM-02 · Usuarios (gerente)
- **Rol:** G
- **Pantalla:** `/usuarios`
- **Pasos:** abrir.
- **Resultado esperado:** se lee «Vista de solo lectura: solo un administrador gestiona usuarios.», no está «Nuevo usuario», no hay controles para cambiar el rol, desactivar ni eliminar, y no aparece la pestaña «Historial».
- **Tipo:** SOLO LECTURA

#### ADM-03 · Cambios sobre usuarios reales
- **Rol:** A
- **Pantalla:** Usuarios
- **Pasos:** sobre usuarios reales, **no tocar el selector de la columna «Rol»** (el cambio se aplica al elegir otro valor, a veces tras un aviso «Cambiar el rol»), ni «Clave», «Desactivar» o «Eliminar».
- **Resultado esperado:** cambiaría el acceso de una persona real. «Clave» abre «Cambiar contraseña», con «Contraseña nueva» y «Repite la contraseña» y, desde la 0.36.0, el aviso «Se cerrarán sus sesiones abiertas.». En la fila propia no hay «Clave»: está «Mi cuenta».
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN** (se prueba con el usuario PRUEBA de ESC-03)

#### ADM-04 · Aprobadores de compras
- **Rol:** A y G
- **Pantalla:** `/administracion/aprobadores`
- **Pasos:** mirar a los aprobadores JPA y SA y la tarjeta «SA externos (aprueban por correo)».
- **Resultado esperado:** con G se lee «Solo un administrador designa aprobadores.». **No se usan** «Quitar» ni «Agregar externo», porque un SA externo recibe correos.
- **Tipo:** SOLO LECTURA

#### ADM-05 · Motor de IA
- **Rol:** A
- **Pantalla:** `/administracion/ia` · «Motor de IA»
- **Pasos:** recorrer «Configuración», «Evaluaciones» y «Uso».
- **Resultado esperado:** carga sin error. **No se pulsan** «Guardar versión» ni «Nueva evaluación», que cuesta dinero.
- **Tipo:** SOLO LECTURA

#### ADM-06 · Migración del prototipo
- **Rol:** A
- **Pantalla:** Mesa › Láminas › «Migración del prototipo (una vez)»
- **Pasos:** abrir, leer el título «Migración del prototipo (una vez)» y salir sin subir nada.
- **Resultado esperado:** la página abre y no se importa nada.
- **Tipo:** ESCRIBE · **SALTAR EN PRODUCCIÓN**
  - **Qué cambia:** importaría decisiones a la Mesa.
  - **Cómo se deshace:** no se deshace.

### XLS · Descargas de Excel

Todas son **SOLO LECTURA**. En cada una: el botón pasa a «Preparando Excel…» (o «Generando…») y vuelve; el archivo baja con el nombre esperado; se abre y se anotan sus hojas, **sin copiar cifras**. Un «No se pudo… el Excel» es fallo, con captura.

| ID | Rol | Pantalla · botón | Archivo esperado | Hojas o contenido esperado |
|---|---|---|---|---|
| XLS-01 | P y C | Inicio › «Descargar Excel» | `Cobertura aaaa-mm-dd.xlsx` | `cobertura` (todas las líneas, aunque haya filtros, bandas marcadas o «Mis GM»), `indicador` (el mes elegido, con filas «Comprador · *nombre*» entre Total y Hombre y, desde la 0.34.0, filas «Agrupación · …», «Agrupación × género · …» y «Agrupación × comprador · …»), **`por_agrupacion`** (nueva en 0.34.0, entre `indicador` y `parametros`: una fila por línea × agrupación de marca, con la columna «Compradores» y la venta «Venta dic-26 a dic-27»; ninguna celda empieza con `=`, `+`, `-` o `@`) y `parametros` (fila «Bandas del IMI (meses)»: «quiebre < 2 · bajo 2 a < 4 · sano 4 a 8 · exceso > 8 o sin venta») |
| XLS-02 | P | Flujo mensual › «Excel» de la cabecera; repetir con el «Excel» de la tarjeta «Total de las filas mostradas», con el interruptor encendido y apagado | `flujo-mensual.xlsx` | `FLUJO` («Ingresos (con OC)» y «Posibles (sin OC)») y `FILTROS` (`compras_sin_oc` dice «suman…» o «no suman…» según el interruptor) |
| XLS-03 | P y C | Registro de compras › «Excel» | `compras.xlsx` | las compras de la lista con sus líneas y entregas |
| XLS-04 | P | Registro › «Nueva compra» › «Descargar plantilla» (y «Descargar plantilla (Excel)» en Importar) | `plantilla-compras.xlsx` | `COMPRAS` (desde la 0.39.0 sin `AGRUPACION_MARCA`), `INSTRUCCIONES` (desde la 0.39.0 empieza con «CÓMO LLENAR EL ARCHIVO»), `GML`, `MARCAS` (desde la 0.39.0 ya no hay hoja `AGRUPACIONES`), `PROVEEDORES` (desde la 0.35.7 con la columna `CONTACTO PARA COMPRAS`, Sí o No, sin teléfonos ni correos), `DESTINOS`, `VIAJES`, `EMBARQUES` y `PAQUETES`. Desde la 0.40.1, después de `COMPRAS` va la hoja `PAGOS` (`PROVEEDOR`, `REFERENCIA`, `CON_IGV`, `TIPO`, `FECHA`, `MONTO`, `NOTA`, `PAGADO_EL`, con dos filas de ejemplo) e `INSTRUCCIONES` suma «FORMA DE PAGO (HOJA PAGOS)» |
| XLS-05 | P | Proyección › Crecimientos › «Ver por tienda» › «Descargar Excel» | un `.xlsx` | la venta por tienda del conjunto |
| XLS-06 | P | Proyección › «Matriz» › «Exportar a Excel» y «Mensual» › «Exportar a Excel» | `proyeccion-2026-2027-matriz.xlsx` y su equivalente de la vista mensual | la vista con los filtros aplicados |
| XLS-07 | P | Fotos › Comparar › «Descargar Excel» | `comparar-<año>-<nivel>.xlsx` | A, B y B − A |
| XLS-08 | P | Mesa de decisión anual › «Descargar Excel» | `mesa-decision-<año>.xlsx` | las hojas de la Mesa y la hoja `cobertura` |
| XLS-09 | P y A | Aprobación de dirección › «Descargar Excel» | `proyeccion-2026-2027-direccion.xlsx` | lo que se ve, con los filtros |
| XLS-10 | P | Marcas al barrer › lista › «Excel» | `marcas-al-barrer.xlsx` | las marcas de la lista |
| XLS-11 | P y C | Viajes y embarques › «Viajes» › «Excel» y «Embarques» › «Excel» | `viajes.xlsx` (con la hoja `AGRUPADORES`) y `embarques.xlsx` | listas filtradas |
| XLS-12 | A | Proveedores › «Excel» (desde la 0.35.6, solo A; con P, C y G el botón no aparece) | `proveedores-aaaa-mm-dd.xlsx` | sin datos bancarios |
| XLS-13 | P y C | Precios objetivo › «Descargar Excel» | `precios-objetivo.xlsx` | la hoja `PRECIOS` |
| XLS-14 | P | Intercompany › Reglas › «Excel» | `intercompany-reglas.xlsx` | las reglas filtradas |
| XLS-15 | P | Agrupaciones de estacionalidad › «Faltantes» › «Descargar faltantes (Excel)» | `faltantes-estacionalidad.xlsx` | la hoja de asignación |
| XLS-16 | P | Revisión de estacionalidad por línea › «Detalle» › «Descargar CSV» y «Descargar Excel» | un `.csv` y un `.xlsx` | todas las filas filtradas |
| XLS-17 | P | Viajes y embarques › «Importar» › el botón de plantilla | `plantilla-agrupadores.xlsx` | la cabecera de la plantilla |
| XLS-18 | P y C | Necesidades de compra › «Descargar Excel» (nueva en 0.37.0) | `necesidades-imi-6.0-3.0-aaaammdd.xlsx` (con los valores de objetivo y reposición vigentes) | `Resumen` (celdas amarillas «Objetivo» y «Reposicion», totales arriba), `Flujo` (un bloque por línea con la fila amarilla «Ajuste»), `Llegadas` (con C, las de otras GM como «Otras líneas») y `Por agrupación`; ninguna celda con `#DIV/0!` y nada pide «reparar» al abrir. Desde la 0.38.1, Resumen trae además las celdas amarillas `AgotarOn`, `FinVerano`, `FinInvierno` y `ObjetivoFuera` (en `B1:B12` con «Objetivo» y «Reposicion») y la columna «Temporada» al final, y cada bloque de Flujo su código de temporada editable |
| XLS-19 | P y C | Pagos comprometidos › «Descargar Excel» (nueva en 0.40.0) | `pagos-comprometidos-aaaa-mm-dd.xlsx` | `PAGOS`: la primera fila dice la fecha y los filtros aplicados; la segunda, las columnas «Proveedor», «Compra», «OC» («—» si no tiene número), «Etapa», «Firme o sin OC emitida», «Tipo», «Parte», «Fecha probable», «Mes», «Monto», «Moneda», «Pagos con IGV», «Estado», «Registrada por» y «Avisos». Mientras ninguna compra tenga forma de pago, solo esas dos filas. Desde la 0.40.1, además `POR_MES` (por proveedor y mes, con un total por moneda) y `SIN_FORMA_DE_PAGO` (`PROVEEDOR`, `REFERENCIA`, `COMPRA`, `N.º DE OC`, `OC EMITIDA`, `MONEDA`, `VALOR SIN IGV`, `CÓMO COMPLETARLA`); con «Todo en soles», `PAGOS` suma «Monto en soles (referencial)», y con «Mostrar pagados», «Pagado el» y «Marcado por» |
| XLS-20 | P y C | Proformas › «Descargar Excel» desde cada pestaña (nueva en 0.41.0) | `compras-por-viaje-aaaa-mm-dd.xlsx` y `proforma-interna-aaaa-mm-dd.xlsx` | `COMPRAS` (una fila por línea, 21 columnas, con «Costo registrado», «Total US$» y «Total S/» por separado), `POR_VIAJE`, `POR_PROVEEDOR` y `FILTROS` (fecha, pantalla, filtros aplicados y notas). Cada hoja empieza con su encabezado, sin filas de total |

---

## 6. Escrituras seguras (ESC)

Se hacen **al final**, una por una, con el prefijo «PRUEBA» y deshaciendo cada una antes de pasar a la siguiente. Si el rol indicado no está disponible, se salta.

#### ESC-01 · Proveedor de prueba: crear, editar y eliminar
- **Rol:** P (o G o A)
- **Pantalla:** `/compras/proveedores` · «Proveedores»
- **Pasos:**
  1. Pulsar «Nuevo proveedor».
  2. Llenar «Nombre *» = `PRUEBA-2026-12-12 proveedor` y «País *» (cualquiera; si es Estados Unidos, también el estado). El resto se deja vacío.
  3. Pulsar «Crear proveedor».
  4. Buscarlo con «Buscar» y abrirlo.
  5. Pulsar «Editar», poner «Ciudad» = `PRUEBA` y pulsar «Guardar cambios».
  6. Revisar la pestaña «Historial».
  7. Pulsar «Eliminar» y confirmar en «Eliminar proveedor».
- **Resultado esperado:**
  - el proveedor aparece en la lista con «Ficha incompleta»;
  - el historial registra el alta y el cambio;
  - al eliminarlo, desaparece de la lista con «Todos».
- **Tipo:** ESCRIBE
  - **Qué cambia:** un proveedor nuevo.
  - **Cómo se deshace:** el paso 7. Si «Eliminar» no aparece, pulsar «Desactivar» y anotarlo.
  - **Riesgo:** seguro en producción. Es un dato de prueba que nadie usa y desaparece al final. **No usar C**, porque no puede eliminarlo.

#### ESC-02 · Viaje de prueba: crear y cancelar
- **Rol:** G o A (también puede ser responsable)
- **Pantalla:** Viajes y embarques › «Viajes»
- **Pasos:**
  1. Anotar el «Viaje activo» actual.
  2. Pulsar «Nuevo viaje».
  3. Poner «Código» = `PRUEBA-1212`, «Nombre» = `PRUEBA-2026-12-12 viaje` y «Responsable» = el propio usuario, y pulsar «Crear viaje».
  4. Abrirlo, pulsar «Editar», cambiar la «Nota» a `PRUEBA` y pulsar «Guardar cambios».
  5. Pulsar «Cancelar viaje», escribir el motivo `PRUEBA, se cancela al terminar` y confirmar.
  6. Si el viaje activo cambió, volver al anotado en el paso 1.
- **Resultado esperado:**
  - el viaje se crea abierto y aparece en «Mis viajes»;
  - al cancelarlo se lee «Este viaje está cancelado y ya no admite cambios.»;
  - no se asigna ninguna compra ni embarque.
- **Tipo:** ESCRIBE
  - **Qué cambia:** un viaje nuevo, que queda cancelado.
  - **Cómo se deshace:** cancelándolo («Cancelar es irreversible.»); queda en la lista como cancelado.
  - **Riesgo:** seguro con dato de prueba; si Javier no quiere rastro, saltarla.

#### ESC-03 · Usuario de prueba: crear, cambiar el rol, desactivar y eliminar
- **Rol:** A
- **Pantalla:** `/usuarios` · «Usuarios»
- **Pasos:**
  1. En «Nuevo usuario», poner «Correo» = `prueba-vector2-20261212@example.com`, «Nombre» = `PRUEBA usuario`, una «Contraseña» de 8 o más caracteres (**no anotarla en ningún sitio**) y «Rol» = Comprador. Pulsar «Crear usuario».
  2. En «Usuarios registrados», sobre **esa fila**, cambiar el selector de la columna «Rol» a Planner. Si aparece el aviso «Cambiar el rol», confirmar.
  3. Pulsar «Desactivar» y después «Reactivar».
  4. Pulsar «Eliminar» y confirmar en «Eliminar usuario».
- **Resultado esperado:**
  - el usuario aparece con el rol y el estado correctos tras cada paso;
  - al eliminarlo se lee «Usuario eliminado.»;
  - no se envía ningún correo (el alta no manda invitación).
- **Tipo:** ESCRIBE
  - **Qué cambia:** un usuario nuevo.
  - **Cómo se deshace:** el paso 4.
  - **Riesgo:** seguro con dato de prueba. **Antes de cada clic, comprobar que la fila es la de «PRUEBA usuario»**; nunca tocar otra.

#### ESC-04 · Compra en borrador de prueba (requiere el «sí» de Javier)
- **Rol:** P
- **Pantalla:** Registro de compras › «Nueva compra»
- **Pasos:**
  1. Crear antes un proveedor PRUEBA, como en ESC-01 pasos 1 a 3.
  2. En «Nueva compra», poner «Proveedor *» = el PRUEBA, «Fecha de compra *» = hoy, «Moneda *» = USD y «Referencia» = `PRUEBA-2026-12-12`.
  3. Pulsar «+ Agregar línea»: una línea de **1 unidad** de cualquier GML y marca, y pulsar «Guardar línea».
  3b. Desde la 0.40.0, en la tarjeta «Forma de pago»: dejar «Pagos con IGV» como venga (desmarcada en USD), elegir «Contado», poner una fecha probable futura y pulsar «Completar con el saldo».
  4. Pulsar «Guardar compra».
  5. En el detalle, pulsar «Desestimar», escribir el motivo `PRUEBA, se desestima al terminar` y confirmar «Desestimar».
  6. Volver a la ficha del proveedor PRUEBA y pulsar «Desactivar» (con una compra, «Eliminar» puede no aparecer).
- **Resultado esperado:** la compra queda en negociación, sin OC; en Pagos comprometidos aparece su parte de contado en el bloque de dólares, en el tono claro de «sin OC emitida». Luego pasa a desestimada, aparece en «Canceladas y desestimadas», deja de sumar en el Flujo y sale de Pagos comprometidos.
- **Tipo:** ESCRIBE
  - **Qué cambia:** una compra y un proveedor nuevos; hasta desestimarla, **1 unidad suma como «posible» en Flujo, Huecos e Inicio de todos**, y su pago, en Pagos comprometidos.
  - **Cómo se deshace:** «Desestimar» (irreversible) y desactivar el proveedor; quedan como registros cancelados o inactivos.
  - **Riesgo:** bajo, pero deja rastro. **Solo con el «sí» de Javier en ese momento; si no, SALTAR EN PRODUCCIÓN** (REG-03 ya cubre el formulario).

**No hay otras escrituras seguras en producción**, salvo «Recalcular» en PRO-09, que es decisión de Javier en ese momento: el resto queda como SALTAR y se probará en un entorno de pruebas aparte (plan integral, N5.3).

---

## 7. Formato del informe final

```
# Informe de pruebas de usuario · Vector 2 producción
Fecha · versión al pie (¿v0.41.0 · Proformas?) · roles probados (A/P/C/G) · dispositivos
Veredicto: VERDE / ÁMBAR / ROJO

## Resumen por área
| Área | Pasaron | Fallaron | Saltadas | No ejecutadas |
| GEN | … | … | … | … |

## Resultados
| ID | Rol | ✔ / ✘ / ⏭ saltada / ⏭ no ejecutada | Tiempo si > 3 s | Evidencia (una línea) |

## Hallazgos (solo los ✘)
1. [bloqueante | importante | menor] ID · pantalla (URL)
   - Esperado / visto / texto exacto del error «…» / consola / captura

## Escrituras realizadas y su limpieza
| ID | Registro PRUEBA… creado | ¿Deshecho? | Qué quedó |

## Descargas
| ID | Archivo | Hojas | ¿Como lo esperado? |

## No probado
- Qué quedó fuera y por qué.
```

**Severidad.**
- **Bloqueante:** un rol abre lo que §3 le niega, un 500, una escritura sin deshacer o una versión distinta de `0.41.0 · Proformas` (o de la anterior, si todavía no se publicó).
- **Importante:** una pantalla del menú que no carga, un Excel que no baja o le faltan hojas, o cifras que no cuadran entre Inicio, la Mesa y el Flujo.
- **Menor:** textos, tiempos de más de 3 s, desbordes en el celular o decimales con coma.

Reglas del informe: ninguna contraseña, ningún correo de persona real y ninguna cifra de venta o costo copiada, solo resúmenes.
