# Registro de decisiones

Orden cronológico. Cada entrada dice qué se decidió, por qué, y qué se descartó. Si una decisión cambia, se agrega una entrada nueva que referencia a la anterior; no se edita la vieja.

---

## 2026-10-02 · Supabase + Railway, no la base de datos de Railway

**Decisión.** Base de datos y autenticación en Supabase (proyecto nuevo `vector-two`); la aplicación se despliega en Railway.

**Por qué.** Supabase trae Auth, dashboard, backups diarios y se puede operar desde Claude Code (migraciones, consultas, tipos). La base de datos de Railway es un Postgres crudo: habría que construir login y usuarios, no tiene RLS lista ni pooler, sus backups dependen del plan y cobra por tiempo encendido.

**Descartado.** Postgres de Railway (por lo anterior). Vercel como host (Javier ya opera Railway desde V1).

## 2026-10-02 · V1 solo como referencia

**Decisión.** Nada de Vector-One se copia tal cual. Se repiten patrones que funcionaron (service_role desde el servidor, RLS sin políticas, guards por rol, maestros editables, migraciones idempotentes) escritos de nuevo.

**Por qué.** El árbol de producto y el concepto de "Flujo" de V1 ya no representan el proceso real; arrastrar su código arrastraría ese modelo.

## 2026-10-02 · Árbol de producto

**Decisión.** Género, Mundo y Línea son catálogos independientes. El nodo `genero_mundo_linea` dice en qué cruces existe cada Línea. La Equivalencia cuelga de ese nodo. Marca cruza con Equivalencia muchos a muchos. Agrupación Talla tiene dos valores (Centrales, Extremas).

**Por qué.** Reglas dadas por Javier: los Mundos existen en todos los Géneros; algunas Líneas están en más de un Género-Mundo; las Marcas están en más de una Equivalencia; una misma Línea tiene equivalencias distintas según el Género-Mundo.

**Descartado.** Árbol estricto de seis niveles (duplicaría marcas en cada rama). Equivalencia colgando solo de Línea (perdería la diferencia Hombre/Mujer).

## 2026-10-02 · Roles: admin, planner, comprador

**Decisión.** El rol `usuario` de V1 pasa a llamarse `planner`. Se agrega `activo` al perfil para bloquear acceso sin borrar la cuenta.

**Por qué.** El nombre describe a quien lo usa (el equipo de planeamiento) y deja claro que `comprador` es otra cosa. Desactivar en vez de borrar conserva el historial de quién hizo qué cuando haya auditoría.

## 2026-10-02 · Tres variables de entorno, no cuatro

**Decisión.** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. La URL pública sirve también para el cliente admin.

**Por qué.** En V1 había `SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_URL` con el mismo valor; una fuente menos de error al configurar Railway.

## 2026-10-02 · Construcción módulo por módulo con agentes

**Decisión.** Seis subagentes versionados en `.claude/agents/` (arquitecto, datos, backend, frontend, qa, documentador). Cada módulo pasa por especificación → migración → API+UI → QA → docs → hito que Javier valida.

**Por qué.** Javier pidió control parte por parte. Los agentes dejan por escrito las reglas de cada capa para que cualquier sesión futura trabaje igual.

## 2026-10-02 · El proyecto Supabase lo crea Javier en el dashboard

**Decisión.** Tras cinco intentos de `create_project` desde la sesión que expiraron sin crear nada, el proyecto `vector-two` se crea a mano en el dashboard. Las migraciones y tipos sí se aplican desde la sesión una vez exista.

**Por qué.** No bloquear M0 por una herramienta que no responde; todo lo demás de M0 no depende de la base.

## 2026-10-02 · Agrupaciones de marca con mantenimiento; agrupaciones de talla fijas

**Decisión.** Las agrupaciones de marca (M2: Ultra Low, Mid Value, Valor, Reconocido, Premium) se administran desde pantalla: crear, renombrar, reordenar, desactivar. Las agrupaciones de talla (Centrales, Extremas) son un catálogo fijo de dos valores, solo lectura, que cambia únicamente por migración.

**Por qué.** Javier pidió mantenimiento para las agrupaciones de marca ("tiene que tener mantenimientos") y confirmó expresamente que no habrá mantenimiento de agrupaciones de talla: no entregará tallas; la venta y el stock llegarán ya consolidados en esas dos agrupaciones, así que un tercer valor o un renombre desde la pantalla rompería la correspondencia con los archivos.

**Descartado.** Hacer editables las agrupaciones de talla (se consideró por unos minutos a raíz del pedido de mantenimientos, que resultó referirse solo a las marcas).

## 2026-10-02 · Sin tabla de tallas

**Decisión.** Se elimina del plan la tabla `tallas` (el "esqueleto" que PLAN §4 reservaba para M1) y su rama en el diagrama. `agrupaciones_talla` queda como catálogo cerrado de dos filas sin relación con equivalencias ni marcas; en Fase 2 la agrupación será una columna de las filas de venta y stock.

**Por qué.** Consecuencia directa de la decisión anterior ("agrupaciones de talla fijas"): si la venta y el stock llegan consolidados por agrupación, no hay talla individual que mapear y una tabla vacía solo confundiría.

**Descartado.** Dejar la tabla creada "por si acaso": una tabla sin uso ni dueño termina con datos de prueba y nadie sabe si borrarla.

## 2026-10-02 · Equivalencia genérica `SIN EQUIVALENCIA` por nodo

**Decisión.** Las filas del archivo con equivalencia vacía o `-` no se descartan ni dejan nodos sin hoja: el importador crea en cada nodo que lo necesite una sola equivalencia `SIN EQUIVALENCIA` marcada con `es_generica = true`. Un índice parcial garantiza a lo sumo una genérica por nodo. Renombrarla está prohibido; solo se puede activar o desactivar.

**Por qué.** Las ventas de la Fase 2 traerán esas mismas filas y tienen que caer en algún sitio. La bandera permite a M3 y a los reportes tratarlas aparte (por ejemplo, no exigirles curva o listarlas como pendientes de clasificar) sin confundirlas con una equivalencia real de nombre parecido.

**Descartado.** Nodos sin equivalencia (romperían el grano uniforme de la proyección). Descartar las filas (se perdería venta real).

## 2026-10-02 · El importador no crea géneros ni mundos

**Decisión.** El importador solo crea líneas, nodos y equivalencias. Un género o mundo que no exista en la base deja la fila en `omitidas` con motivo `genero_desconocido` o `mundo_desconocido`. Tampoco escribe en géneros o mundos inactivos: esas filas se omiten con `genero_inactivo` o `mundo_inactivo`. Nunca cambia `activo` de nada.

**Nota posterior.** Esta entrada mencionaba "el caso de SIN ASIGNAR inactivo"; ese mundo ya no existe (ver "Toda línea tiene mundo", más abajo), así que la mención se retiró. El resto de la decisión sigue vigente.

**Por qué.** Géneros y mundos son la raíz del árbol, tienen 8 y 5 valores fijos y su escritura es de admin. Un error de tipeo en un archivo no debe crear una raíz nueva ni revivir una que alguien desactivó a propósito; es más barato que el admin la cree o reactive a mano.

**Descartado.** Crear raíces al vuelo como hacía V1 con algunos maestros (generaba duplicados por acentos y espacios).

## 2026-10-02 · Códigos ASCII derivados del nombre

**Decisión.** Todo catálogo del árbol lleva un `codigo` ASCII corto derivado del nombre con una sola función `aCodigo` (`NIÑAS → NINAS`, `SIN EQUIVALENCIA → SIN_EQUIVALENCIA`, `POLO M/C → POLO_M_C`), editable al crear. Si dos nombres distintos derivan al mismo código dentro del mismo ámbito (líneas, o equivalencias de un nodo), el importador agrega sufijos `_2`, `_3`; `SIN_EQUIVALENCIA` queda reservado para la genérica. La unicidad de equivalencias es por nodo, no global.

**Por qué.** Los futuros códigos PIVOT y las abreviaturas de V1 eran ASCII; un código con eñes o acentos obliga a transliterar después. El sufijo evita que el importador falle por una colisión rara (dos equivalencias que solo difieren en un acento) y el usuario puede renombrar el código desde la pantalla.

**Descartado.** Conservar el valor exacto del archivo como código (pregunta abierta para Javier; si lo prefiere, es un cambio de `aCodigo` y una migración de datos).

## 2026-10-02 · Desactivar antes que borrar; la vigencia se calcula

**Decisión.** En las seis tablas del árbol la acción normal es desactivar. Eliminar solo se permite sin hijos; lo garantiza `on delete restrict` y el handler lo traduce a un 409 legible con el conteo. Desactivar un padre no se propaga en la base: un nodo es vigente si él, su género, su mundo y su línea están activos (`nodoVigente`), y la pantalla lo muestra como "Oculto por {padre} inactivo".

**Por qué.** Reactivar un mundo debe devolver sus nodos tal como estaban, sin perder cuáles se habían desactivado a mano; la cascada destruiría esa información. El borrado físico se reserva para errores recién cometidos, cuando todavía no cuelga nada.

**Descartado.** Cascada de `activo` por trigger (irreversible). Borrado lógico con `deleted_at` (duplica el concepto de `activo`).

## 2026-10-02 · El comprador ve el árbol en solo lectura

**Decisión.** La sección Maestros del menú la ven los tres roles; el item "Árbol de producto" no tiene restricción de rol y los de M2 a M4 siguen siendo de admin y planner. La página de Catálogos redirige al comprador a `/` desde el servidor y la API le responde 403 a cualquier escritura.

**Por qué.** El árbol es el vocabulario común con los compradores y la pantalla ya distingue por rol, así que mostrarlo cuesta una línea en `nav.ts`. Si Javier prefiere ocultarlo hasta la Fase 3, es revertir esa línea.

## 2026-10-02 · Ids no UUID son 404; errores de base no previstos son 500 genéricos

**Decisión.** Todo handler con `[id]` valida que sea UUID antes de consultar; si no lo es, responde 404 con el mismo mensaje que un recurso inexistente. Los errores de Postgres que no son único, FK ni check devuelven "Error inesperado en la base de datos." y el detalle (código, mensaje, hint) se escribe solo en el log del servidor. Todas las lecturas que pueden crecer pasan por `leerTodo`, que pagina de a 1 000 filas.

**Por qué.** Sin la validación, Postgres devolvía `invalid input syntax for type uuid` y terminaba en 500 con detalle interno en pantalla. PostgREST corta en 1 000 filas por defecto y las equivalencias ya pasan de 1 700: sin paginar, el árbol habría salido incompleto en silencio.

## 2026-10-02 · Toda línea tiene mundo: las filas sin mundo se omiten y se reportan

**Decisión.** No existe el mundo `SIN ASIGNAR`. El seed de `mundos` queda en cinco valores (CASUAL, URBANO, DEPORTIVO, FORMAL, RI). Una fila de archivo con el mundo en blanco no se carga: el importador la omite con motivo `mundo_vacio` y la muestra en la previsualización con la fila completa para que se corrija el archivo. Desaparecen `sin_mundo` del reporte, `nodos_sin_asignar` del resumen y el enlace "N en SIN ASIGNAR" de la pantalla; "Mover a otro mundo" queda disponible en cualquier nodo para admin y planner, como herramienta general de corrección.

**Por qué.** La especificación había inventado SIN ASIGNAR para no perder las 14 filas del archivo que venían con `GRUPO_PRODUCTO` vacío. Javier las revisó y confirmó que son errores del archivo, no líneas que de verdad existan sin mundo: BEBE (BODY, VESTIDOS), JOVENCITAS (BIVIDI, CAPA, SHORT), NIÑAS (DENIM, ENTERIZO, JOGGER, SHORT) y NIÑOS (CASACAS, PANTALON, POLERAS, POLOS, SHORT). Un mundo comodín habría metido en el árbol nodos que no representan nada y que la Fase 2 habría tenido que tratar como excepción; es más barato corregir el archivo y volver a importar, que es idempotente. Ninguna de esas 14 líneas aparece solo sin mundo, así que las 86 líneas del catálogo se crean igual. Conteos de referencia del hito tras el cambio: 5 mundos · 556 nodos · 1 414 equivalencias reales + 376 genéricas = 1 790 procesadas · 212 omitidas (14 `mundo_vacio` + 198 duplicadas) · PANTALON en 25 nodos.

**Descartado.** Mantener SIN ASIGNAR como mundo permanente para futuras cargas (deja basura estructural que alguien tiene que limpiar después). Desactivarlo cuando quedara vacío (un mundo inactivo que resucita en cada importación con errores es peor que un aviso claro).

## 2026-10-02 · La previsualización muestra el detalle completo de lo que no se cargará

**Decisión.** Cada entrada de `omitidas` lleva la fila completa normalizada (`genero`, `mundo`, `linea`, `equivalencia`) además de `fila`, `motivo` y `detalle`, y `fila_original` en las repetidas dentro del archivo. La pantalla de importación separa "Filas con errores" (mundo vacío, género o mundo desconocidos o inactivos, línea vacía, fila de totales) de "Repetidas en el archivo" (informativas, no hay nada que corregir), con filtro por motivo, un aviso de que las filas con errores no se cargarán y un botón "Descargar omitidas (CSV)". El `confirm` de Aplicar repite cuántas filas quedan fuera.

**Por qué.** Javier quiere ver qué está mal antes de aplicar, no después. Con solo `fila` y `motivo` había que abrir el CSV y contar filas para saber de qué línea se trataba; con la fila completa y la descarga, la corrección del archivo se hace desde la propia previsualización. Separar errores de repetidas evita que 198 duplicados inofensivos tapen 14 errores reales.

**Descartado.** Mostrar una sola tabla de omitidas con todos los motivos mezclados (lo que había). Bloquear Aplicar mientras haya errores (se prefiere avisar y dejar cargar lo válido: el importador es idempotente y la segunda pasada con el archivo corregido solo agrega lo que faltaba).

## 2026-10-05 · El guion en la equivalencia significa "igual a la línea"

**Decisión.** En el archivo del árbol, una equivalencia `-` quiere decir que la equivalencia se llama exactamente como la línea del nodo. El importador crea en ese caso una equivalencia real (no genérica) con el nombre de la línea; si el mismo nodo trae además una fila con ese nombre escrito, es la misma equivalencia. La equivalencia vacía sigue cayendo en la genérica `SIN EQUIVALENCIA`. En la pantalla, escribir `-` al crear una equivalencia produce el mismo efecto.

**Por qué.** Lo aclaró Javier: así se usa la columna en Lukers. Hasta ahora `-` y vacío se trataban igual y eso habría escondido bajo la genérica cientos de equivalencias con nombre propio.

**Alcance.** La regla vale para todo archivo que traiga la columna de equivalencia: el árbol (M1) y las cargas de venta y stock de la Fase 2 (M5), que deben usar las mismas funciones `esEquivalenciaIgualALinea` y `esEquivalenciaGenerica` para que una fila caiga siempre en la misma equivalencia.

**Descartado.** Mantener `-` como genérica (perdía el nombre). Tratar también el vacío como "igual a la línea" (Javier no lo ha dicho; queda como pregunta abierta).

## 2026-10-05 · M2: agrupaciones de marca editables y marcas con tratamiento especial

**Decisión.** Las cinco agrupaciones de marca (Ultra Low, Mid Value, Valor, Reconocido, Premium) entran como semilla y se administran desde pantalla: nombre, código y orden editables, alta y baja. Las marcas se asignan a una agrupación en un mantenimiento propio, donde además cada marca puede marcarse con `tratamiento_especial` (y una nota corta) para que la Fase 2 la trate aparte al armar los flujos.

**Por qué.** Javier: los cinco niveles son válidos, pero los nombres todavía no son oficiales y deben poder cambiarse; y hay marcas que en los flujos se trabajan distinto, así que la marca es el lugar natural para marcarlo.

**Descartado.** Nombres de agrupación fijos por migración (bloquearía un cambio de nomenclatura del negocio). Guardar el tratamiento especial como lista aparte (se perdería al renombrar o fusionar marcas).

## 2026-10-05 · El vínculo marca ↔ equivalencia sale de M2 y se deriva de la venta

**Decisión.** M2 no construye `equivalencia_marca`, que PLAN §4 le asignaba. La relación "qué marcas hay en cada equivalencia" (y las cinco principales por equivalencia que necesita M7) se propone derivarla de las filas de venta y stock de M5, que traen marca y equivalencia, usando el volumen vendido como criterio. Si Javier quiere mantenerla a mano (por ejemplo, para marcas nuevas sin histórico), se abre M2b con la tabla, una pestaña "Equivalencias" en la pantalla de marcas y el `409` al eliminar equivalencias con marcas.

**Por qué.** Javier no lo pidió al abrir M2, todavía no existe la lista de marcas, y una tabla manual no sabe cuáles son las "principales" por volumen. Pedirle a alguien que marque cientos de cruces que la venta ya contiene sería trabajo duplicado.

**Descartado.** Crear la tabla vacía ahora "por si acaso" (misma razón por la que se eliminó `tallas`: una tabla sin uso ni dueño termina con datos de prueba).

## 2026-10-05 · La nota de tratamiento exige la bandera; se borra al desmarcar

**Decisión.** `nota_tratamiento` solo puede existir si `tratamiento_especial` está encendido. Lo garantiza un `check` en la base; la API borra la nota al apagar la bandera y responde `400` a una nota sin bandera; la pantalla pide confirmación al apagar una bandera con nota y no manda la nota en el `PATCH` cuando la bandera está apagada.

**Por qué.** La nota explica por qué la marca tiene tratamiento especial; una nota con la bandera apagada no tiene lectura posible y confundiría a quien filtre por tratamiento. El `check` evita notas huérfanas aunque alguien escriba por el SQL Editor.

**Descartado.** Conservar la nota con la bandera apagada por si se vuelve a encender (una nota que no se ve ni se usa). Un catálogo de tipos de tratamiento (Javier no ha dicho que haya más de uno; pregunta abierta en la ficha).

## 2026-10-05 · Migraciones sin `DROP`: triggers con `create or replace trigger`

**Decisión.** A partir de `0002_marcas.sql` las migraciones no contienen ninguna sentencia `DROP`; los triggers se declaran con `create or replace trigger` (Postgres 14 o superior), que ya es idempotente. `0001` conserva su `drop trigger if exists` porque está aplicada y no se toca.

**Por qué.** Las migraciones se aplican con `execute_sql` del MCP de Supabase desde Claude Code, y cualquier `DROP` se queda esperando una confirmación que nunca llega. Quitar el `DROP` hace que la migración se aplique de una pasada.

**Descartado.** Aplicar las migraciones solo desde el dashboard (pierde la trazabilidad de la sesión). Bloques `do $$` que comprueben si el trigger existe (el SQL Editor no siempre los acepta tal cual).

**Excepción (2026-12-07, decisión 278).** Ampliar un `check` reemplazándolo por otro más amplio con el mismo nombre, con `drop constraint if exists … , add constraint …` en una sola sentencia escrita literalmente y una poscondición. Se usó en la `0053`; todo lo demás sigue sin `DROP`.

## 2026-10-05 · Nombres de agrupación de marca en mayúsculas normalizadas

**Decisión.** El seed de `agrupaciones_marca` va en mayúsculas (`ULTRA LOW`, `MID VALUE`…), como todo nombre que pasa por `normalizarNombre`, aunque `agrupaciones_talla` se haya sembrado en caja mixta.

**Por qué.** Las agrupaciones de marca son editables desde la pantalla y el `PATCH` normaliza el nombre; si el seed fuera `Mid Value` y Javier lo tocara, volvería como `MID VALUE` y parecería un error. `agrupaciones_talla` es un catálogo cerrado que nunca pasa por zod, por eso allí no importa.

## 2026-10-05 · El importador de marcas no actualiza existentes; sin columna de tratamiento se toma NO

**Decisión.** `POST /api/marcas/importar` solo crea marcas nuevas. Una marca que ya existe nunca se modifica ni se reactiva, aunque el archivo traiga otra agrupación u otro tratamiento: la diferencia se muestra en la previsualización ("Diferencias con lo ya cargado") para que se corrija desde la pestaña Marcas. Si el archivo no trae la columna de tratamiento, todas las filas se leen como `NO` (sin tratamiento); por eso las marcas existentes con bandera aparecen en diferencias en ese caso. El importador tampoco crea agrupaciones: una agrupación desconocida o inactiva omite la fila y la reporta.

**Por qué.** Es el mismo criterio que el importador del árbol: una carga inicial idempotente, no una sincronización. Reimportar el mismo archivo debe dejar la base igual, y una fila mal escrita no debe mover una marca de agrupación en silencio. Leer la columna ausente como `NO` es la interpretación más simple y coincide con el valor por defecto de la columna; la alternativa "sin columna = sin dato" está abierta como pregunta para Javier en la ficha.

**Descartado.** Que el archivo mande sobre lo existente (se haría como un modo "actualizar" explícito, en M2 y M4 a la vez, si Javier lo pide). Crear agrupaciones al vuelo (son raíz y de admin, como géneros y mundos).

## 2026-10-05 · Una violación de FK responde 404 o 409 según quién la provocó

**Decisión.** `traducirErrorDb` distingue, por el texto de Postgres, si el `23503` vino de `insert or update` sobre la tabla hija (se intentó asignar un padre que no existe) o de `update or delete` sobre la tabla padre (se intentó borrar un padre con hijos). Para `marcas_agrupacion_marca_id_fkey`: el primero responde `404 "Agrupación de marca no encontrada."` y el segundo `409 "No se puede eliminar la agrupación de marca: tiene marcas. Desactívala."`. Las FKs sin mensaje propio siguen en el `409` genérico.

**Por qué.** Antes todo `23503` era un `409` que hablaba de eliminar, y al crear una marca contra una agrupación inexistente el mensaje no tenía sentido. Los handlers ya anticipan los dos casos leyendo la agrupación antes de escribir (`motivoRechazoAgrupacionDestino`); esta traducción es la red de seguridad para la ventana entre esa lectura y la escritura, que no es atómica.

**Descartado.** Un solo mensaje neutro para toda FK (no le dice al usuario qué hacer).

## 2026-10-06 · No existe ni existirá `equivalencia_marca`: la relación sale de la venta real

**Decisión.** Javier cerró lo que la entrada "El vínculo marca ↔ equivalencia sale de M2" del 2026-10-05 dejaba como propuesta: "No hay relación marca equivalencia, eso viene en la venta real". La tabla `equivalencia_marca` desaparece del plan de forma definitiva. Qué marcas hay en cada equivalencia, y cuáles son las cinco principales que necesita M7, se deriva de las filas de venta que cargue M5, que ya traen marca y equivalencia. M2b queda descartado, no pospuesto. Marcas y equivalencias siguen siendo maestros independientes: una marca nueva sin histórico simplemente no aparecerá en ninguna equivalencia hasta que venda.

**Por qué.** En Lukers nadie mantiene esa lista a mano: la relación es un hecho de la venta, no una regla del catálogo. Pedir que se marquen cientos de cruces que los archivos ya contienen sería trabajo duplicado y, además, una tabla manual no sabe cuáles marcas son "principales" por volumen.

**Descartado.** M2b (tabla manual con pestaña Equivalencias en la pantalla de marcas). Un híbrido "derivada de la venta más ajustes a mano": si en Fase 2 hace falta forzar una marca en una equivalencia sin venta, se decidirá entonces con el `analista-planeamiento`, no se reserva estructura ahora.

**Estado (2026-10-13).** Sigue en pie. La mejora 02b (construida) usa el nombre "M2b" para otra cosa: marca × **nodo** género-mundo-línea, solo para las marcas que se trabajan aparte (`marca_gml_especial`). No es una relación marca ↔ equivalencia y no se mantiene a mano para todas las marcas.

## 2026-10-06 · Las agrupaciones de estacionalidad y su asignación las construye Javier dentro del sistema

**Decisión.** No hay una lista previa de agrupaciones de estacionalidad ni de qué equivalencia va en cada una. Javier la va a construir en Vector2 ("la agrupación de género-mundo-línea-equivalencias la voy a construir en tu modelo") usando la pantalla de M3: crea las agrupaciones en la pestaña Agrupaciones, asigna en bloque desde Asignación y cierra la lista con Faltantes hasta que quede vacía. Con esto la especificación de M3 queda aprobada y el módulo pasa a construcción. El importador de asignaciones se mantiene tal como está especificado, pero como apoyo opcional (por ejemplo, para completar en Excel el CSV de faltantes), no como la vía principal de carga.

**Por qué.** La ficha de M3 suponía que podía existir un archivo con la lista y preguntaba por su formato (pregunta abierta 1). Al no existir, lo que importa es que la pantalla sirva para armar la clasificación desde cero con el árbol real delante: filtros por género, mundo y línea, selección múltiple y el reporte de faltantes como guía. El importador no estorba y ya está diseñado, así que se conserva; lo que cambia es el orden de prioridad al construir y al probar el hito.

**Descartado.** Pedirle a Javier la lista en archivo antes de abrir M3 (bloquearía el módulo por un documento que no existe y que es más fácil armar con la herramienta). Recortar el importador de M3 (ahorra poco y quita la vía de corrección masiva).

## 2026-10-06 · Las curvas de estacionalidad se calculan sobre la venta real; M3 solo agrupa

**Decisión.** "La estacionalidad se calcula sobre la venta real (cuando la tengamos)". La curva mensual de cada agrupación de estacionalidad se obtiene de la venta histórica que cargue M5 y la calcula M6. M3 se limita a definir las agrupaciones y a asignar cada equivalencia a una; no guarda curvas, no admite curvas escritas a mano y no calcula nada en Fase 1. Sigue abierto para M6 el grano de la curva (una por agrupación para toda la red, o por agrupación × tienda).

**Por qué.** Una curva tecleada a mano no tiene de dónde validarse y habría que rehacerla cuando llegue la venta. Separar "agrupar" (M3, maestro) de "calcular" (M6, planificación) deja a M3 con un hito verificable sin datos de venta, "toda equivalencia activa tiene agrupación", y evita que la Fase 1 cargue estructura de curvas que la Fase 2 podría cambiar al definir fórmulas con el `analista-planeamiento`.

**Descartado.** Curvas manuales provisionales en M3 para "ir viendo" (datos sin respaldo que luego hay que borrar). Calcular curvas desde M3 con un archivo de venta parcial (la carga de venta es M5 y tiene su propia validación contra el árbol).

**Estado (2026-10-13).** Sigue en pie: M3 no guarda curvas ni calcula nada. Lo único que M6 le añadió es la columna `temporada` de la agrupación (migración `0011`, `0.9.0 · M6`), que es un atributo de clasificación, no una curva. Ver la entrada del 2026-10-13 sobre la temporada.

## 2026-10-06 · Agrupaciones de estacionalidad sin seed; los nombres son del negocio

**Decisión.** `0003_agrupaciones_estacionalidad.sql` no siembra ninguna agrupación. Tampoco una `GENERAL` o `SIN AGRUPAR` por defecto. Las crea el planner desde `/maestros/estacionalidad` (o el importador, a partir de un archivo), con los nombres que use Lukers.

**Por qué.** Ninguna agrupación es necesaria para que el sistema funcione, y un comodín inventado por nosotros termina siendo el cajón donde cae todo: esconde justo la señal que M3 quiere dar, que es la lista de equivalencias sin curva. Si Javier quiere una agrupación comodín, la crea en diez segundos y es una decisión suya, no del seed. Es el mismo criterio que "toda línea tiene mundo" y que "marcas sin agrupación no existen".

**Descartado.** Seed `GENERAL` (por lo anterior). Seed con las temporadas de la línea (Verano / Invierno / Todo el año) como agrupaciones iniciales: la curva por agrupación es más fina que la temporada y habría que deshacerlo.

## 2026-10-06 · Faltante = equivalencia activa y vigente sin agrupación activa

**Decisión.** Una equivalencia es "faltante" si está activa, su nodo es vigente (género, mundo, línea y nodo activos) y no tiene agrupación o la que tiene está desactivada. Las genéricas `SIN EQUIVALENCIA` cuentan igual que las reales. Una equivalencia inactiva o en nodo no vigente nunca es faltante aunque no tenga agrupación. Desactivar una agrupación no toca sus equivalencias: conservan el id, aparecen en Faltantes con motivo "agrupación inactiva" y, al reactivarla, vuelven a estar completas sin reasignar nada. La regla vive en una sola función (`motivoFaltante`) que usan la lista plana, el reporte de faltantes, el resumen del árbol y la pantalla.

**Por qué.** El hito de M3 es "toda equivalencia activa tiene agrupación" y M7 no podrá proyectar lo que no tenga curva; la definición tiene que coincidir con lo que se proyecta. Las genéricas entran porque su venta existe (las filas sin equivalencia del archivo de ventas caerán ahí en M5). La agrupación inactiva cuenta como faltante porque M6 no calculará curva para ella; y no se propaga la desactivación (sin cascada, como en el árbol) para que reactivar devuelva las cosas tal como estaban.

**Descartado.** Excluir las genéricas del reporte (queda como pregunta abierta para Javier; si prefiere excluirlas es un cambio en `motivoFaltante` y un chip menos). Poner en `null` las equivalencias al desactivar su agrupación (irreversible). Un índice parcial sobre `agrupacion_estacionalidad_id is null` para listar faltantes desde la base: no sirve porque la vigencia del nodo no está en la tabla; se calcula en memoria sobre el estado completo del árbol, como el árbol mismo.

## 2026-10-06 · El importador de estacionalidad crea agrupaciones pero no toca el árbol

**Decisión.** `POST /api/estacionalidad/importar` crea las agrupaciones que no existan (código derivado del nombre, con sufijo `_2` si choca) y las lista en la previsualización con cuántas filas apuntan a cada una. Nunca crea líneas, nodos ni equivalencias (una fila que no case con el árbol se omite y se reporta con su fila completa), nunca cambia `activo` de nada y nunca quita una agrupación (para eso está la pantalla). Si una fila trae una agrupación distinta de la que la equivalencia ya tiene, el archivo manda: la reasigna, y la previsualización muestra cada cambio con "de → a" y el `confirm` de Aplicar repite cuántas cambian. Reimportar el mismo archivo no crea ni cambia nada.

**Por qué.** Las agrupaciones de estacionalidad son del planner (no catálogo raíz de admin como géneros y mundos), así que crearlas desde el archivo no abre ninguna puerta que el planner no tenga ya desde la pantalla, y el objetivo del archivo es cargar una clasificación completa de una vez; la lista previa con conteos hace visible un error de tipeo ("PANTALON INVIERNO" vs "PANTALONES INVIERNO") antes de aplicar. El árbol lo mantiene su propio importador: mezclar las dos cargas haría que un error de tipeo en una equivalencia creara una equivalencia nueva en vez de reportarse. Que el archivo mande al reasignar es distinto de lo que hace el importador de marcas (que solo informa diferencias): aquí el archivo suele ser el CSV de faltantes completado en Excel y volver a subirlo con correcciones es parte del flujo; se deja como pregunta abierta por si Javier prefiere que esas filas se omitan.

**Descartado.** Que el importador cree equivalencias "de paso" (duplicaría la lógica del árbol y escondería errores del archivo). Que omita las filas con agrupación distinta (obligaría a corregir a mano lo que el archivo ya dice; abierto como pregunta). Que una fila con `AGRUPACION` vacía quite la agrupación (el CSV de faltantes sale con esa columna vacía: vacío significa "todavía no la completé", no "quítala").

## 2026-10-06 · Guard de escritura `requirePlanner` para todo M3

**Decisión.** Todas las escrituras de M3 (crear, editar, desactivar y eliminar agrupaciones de estacionalidad; asignar individual y masiva; importar) exigen `requirePlanner`; las lecturas, `requireUser`. La pantalla `/maestros/estacionalidad` la ven admin y planner; el comprador no la ve en el menú ni entra por URL.

**Por qué.** La estacionalidad es trabajo de planificación, como las líneas y las equivalencias, no un catálogo raíz de ocho o cinco valores como géneros y mundos (que escribe solo el admin) ni como las agrupaciones de marca (también de admin, decidido en M2 porque son cinco niveles de precio del negocio). Javier construye la clasificación él mismo y con su equipo de planeamiento; exigir admin para crear una agrupación frenaría ese trabajo sin proteger nada. La lectura queda abierta a todo usuario por si en Fase 3 el comprador necesita ver a qué curva pertenece una equivalencia.

**Descartado.** Catálogo de agrupaciones de admin y asignación de planner (dos guards para una misma pantalla, y el planner tendría que pedir cada agrupación nueva).

## 2026-10-06 · El importador de estacionalidad resuelve agrupaciones por nombre antes que por código

**Decisión.** Al buscar si una agrupación del archivo ya existe, `buscarAgrupacion` compara primero por nombre normalizado y solo si no hay coincidencia por código derivado (`aCodigo(valor)`). Es el orden inverso al de `buscarEnCatalogo` de M1 (código primero), que se mantiene para géneros y mundos.

**Por qué.** Dos nombres distintos pueden derivar al mismo código ("PANTALON INVIERNO" y "PANTALON-INVIERNO" dan `PANTALON_INVIERNO`); la regla de M3 crea la segunda con sufijo `_2`. Si al reimportar se buscara por código primero, "PANTALON-INVIERNO" caería en `PANTALON_INVIERNO` (la otra) y la segunda pasada reasignaría equivalencias: el importador dejaría de ser idempotente, que es su garantía principal. Con el nombre literal primero, cada agrupación vuelve a encontrarse a sí misma. En géneros y mundos no hay sufijos ni creación desde archivo, así que el orden de M1 no tiene este problema.

**Descartado.** Rechazar en el importador los nombres cuyo código derivado ya exista (obligaría a renombrar en el archivo algo que la pantalla sí admite). Cambiar también `buscarEnCatalogo` (no hace falta y tocaría M1 sin motivo).

## 2026-10-06 · El estado de la tienda se calcula, no se guarda

**Decisión.** Planificada, Activa y Cerrada no son una columna: `estadoTienda(tienda, hoy)` las deduce de `fecha_apertura` y `fecha_cierre` cada vez que se lee, con `hoy` en `America/Lima` (`hoyLima()`). Sin apertura o con apertura futura es Planificada; con cierre anterior a hoy es Cerrada; el resto, Activa. Apertura = hoy ya es Activa. Las lecturas aceptan `?hoy=aaaa-mm-dd` para simular otra fecha sin escribir nada.

**Por qué.** En V1 el estado era una columna que alguien tenía que cambiar a mano, y las tiendas que ya habían abierto seguían figurando como Planificadas. Calculado, el hito es literal: una tienda futura aparece Planificada y pasa a Activa al llegar la fecha sin que nadie toque nada. Se usa la fecha de Lima y no `new Date().toISOString()` porque Railway corre en UTC y desde las 19:00 de Lima ya sería "mañana": una tienda que abre mañana saldría Activa cinco horas antes.

**Descartado.** Una columna `estado` mantenida por un job diario (otra pieza que falla en silencio). Un trigger que la recalcule (no sabe qué día es "hoy" para el usuario).

## 2026-10-06 · `activo` no es "cerrada"

**Decisión.** Una tienda que cerró conserva `activo = true`, su `fecha_cierre` y su histórico. `activo = false` es administrativo: filas creadas por error o que no deben volver a aparecer. La pantalla muestra las dos cosas por separado (el badge dice "Desactivada" en lugar del estado) y pide confirmación al desactivar una tienda Activa, con el aviso de que cerrar es poner una fecha.

**Por qué.** M5 tiene que poder cargar el histórico de una tienda cerrada (solo rechazará las desactivadas) y M7 necesita la fecha de cierre para saber desde cuándo dejó de vender. Si cerrar fuera desactivar, se perdería esa fecha y el histórico quedaría huérfano.

**Descartado.** Desactivar al cerrar (por lo anterior).

## 2026-10-06 · El cierre es el último día con venta y exige fecha de apertura

**Decisión.** `fecha_cierre` es el último día en que la tienda vende, inclusive: una tienda con cierre hoy sigue Activa hoy y pasa a Cerrada mañana. Cierre = apertura se permite (abrió y cerró el mismo día). Un cierre sin apertura se rechaza (`check` en la base y `400` en la API). Si la apertura de una tienda antigua no se conoce con exactitud, se carga una aproximada.

**Por qué.** "Cerró el 31 de marzo" se dice de quien vendió el 31. Sin apertura, un cierre no dice nada a la proyección (no se sabe desde cuándo había venta). La lectura "último día con venta" queda como pregunta abierta 6 para Javier, por si la entiende al revés.

**Descartado.** Cierre como primer día cerrado (menos natural al hablar). Cierre sin apertura (no informa a M7).

## 2026-10-06 · El código de la tienda lo pone el usuario o el archivo; no se deriva del nombre

**Decisión.** `tiendas.codigo` es el código real de la tienda (`R401`, `RD50`), obligatorio, que escribe el usuario o trae el archivo. Pasa por `aCodigo` (ASCII en mayúsculas, máximo 40; si queda vacío se rechaza) y es único sobre `upper(codigo)`. El nombre nunca se usa para proponerlo. El otro número del archivo de V1 (`Tda#`) se descarta porque se repetía entre tiendas.

**Por qué.** Es el identificador con el que llegarán la venta y el stock en M5; un código inventado por nosotros no existiría en los sistemas de Lukers y ninguna fila de venta lo encontraría. A diferencia de los catálogos del árbol, aquí el código no es una etiqueta interna. Por lo mismo no hay sufijos ni colisiones que resolver: dos códigos iguales son la misma tienda.

**Descartado.** Derivar el código del nombre como en el árbol (inventaría códigos). Conservar `Tda#` como segundo identificador (no es único).

## 2026-10-06 · Zona y razón social son texto libre normalizado, con autocompletado

**Decisión.** `zona` y `razon_social` se guardan con la misma normalización que el nombre (mayúsculas, espacios colapsados), nulas si vienen vacías, y la pantalla autocompleta con los valores ya usados. No son catálogos ni llevan FK en M4.

**Por qué.** Hoy son dos zonas y dos razones sociales y ningún módulo consume todavía esa dimensión. La normalización evita duplicados por caja o espacios y el autocompletado evita que baile la ortografía, que es lo que V1 resolvía con una lista. Si la Fase 2 proyecta o reporta por zona, se promueven a catálogo con FK en una migración posterior (pregunta abierta 3 de la ficha).

**Descartado.** Catálogos con FK desde ya (dos valores y ningún consumidor: estructura sin dueño, el mismo criterio con el que se descartaron `tallas` y `equivalencia_marca`).

## 2026-10-06 · Sin semilla de tiendas y sin relación tienda → centro de distribución

**Decisión.** `0004_tiendas.sql` no siembra ninguna tienda y la tabla no tiene FKs. La red la carga Javier (pantalla o importador). Tampoco se modela qué centro de distribución abastece a qué tienda; el CD es una fila más con `tipo = 'Centro de Distribución'`, sin venta esperada.

**Por qué.** La lista oficial son datos reales de Lukers y no van en el repo. La relación con el CD la tuvo V1 y la quitó: con un solo CD no distingue nada. Si M8 necesita flujos por CD, se agrega `centro_distribucion_id` en ese momento, con la información real a la vista.

**Descartado.** Sembrar la red con un archivo de ejemplo (datos reales o inventados que luego habría que borrar). Un `centro_distribucion_id` "por si acaso".

## 2026-10-06 · Una agrupación de estacionalidad pertenece a uno o más géneros y solo acepta equivalencias de sus géneros

**Decisión.** Cada agrupación de estacionalidad se vincula a uno o más géneros (tabla `agrupacion_estacionalidad_genero`, migración `0005`) y una equivalencia solo puede asignarse a una agrupación que incluya el género de su nodo. Desde la API una agrupación nunca queda sin género: crear exige al menos uno, editar reemplaza el conjunto con mínimo uno y no deja quitar un género del que la agrupación tenga equivalencias. Una agrupación sin género (solo las heredadas) se puede renombrar, activar o desactivar, pero no acepta asignaciones.

**Por qué.** Javier lo pidió así ("las agrupaciones de estacionalidad tienen que poder asignarse a 1 o más géneros") y añadió que, al filtrar por género para asignar, la pantalla debe mostrar solo las agrupaciones que aplican. Eso solo es confiable si el vínculo se hace cumplir: si el género fuera una etiqueta, una equivalencia de MUJER podría entrar en una agrupación de HOMBRE por la API o por el importador, y el filtro de la pantalla ocultaría datos que sí existen. Que sean uno o más géneros (y no exactamente uno) es literalmente lo que pidió. La tabla de vínculos no lleva `activo`: el vínculo existe o no existe. `agrupacion_estacionalidad_id` es `on delete cascade` (los géneros son un atributo de la agrupación, que solo se elimina sin equivalencias) y `genero_id` es `on delete restrict` (el género es un catálogo raíz y no arrastra en silencio la configuración de estacionalidad; eliminar uno con agrupaciones responde `409`).

**Descartado.** Que el género sea solo informativo (una etiqueta sin regla, ni backend ni pantalla la harían cumplir; el filtro dejaría de ser una garantía). Una columna `genero_id` en la propia agrupación (solo permitiría un género, no "1 o más"). Que una agrupación sin género valga "para todos los géneros" (esconde una decisión que le toca a Javier; ver la entrada siguiente).

## 2026-10-06 · El backfill parte de las asignaciones existentes; las agrupaciones sin equivalencias quedan "sin género"

**Decisión.** `0005` registra, para cada equivalencia que ya tenía agrupación, el género de su nodo como género de esa agrupación (`select distinct … on conflict do nothing`), de modo que toda asignación previa cumple la regla desde el primer momento. Las agrupaciones sin equivalencias quedan con cero géneros y la pantalla las marca "Sin género": no se les inventa ninguno (ni "todos los géneros" ni uno por defecto). El backfill solo agrega, nunca borra, y no resucita un género que el planner ya hubiera quitado de una agrupación sin equivalencias de ese género. En producción ASESORIA 1 y TES HO INV PESADO quedaron con HOMBRE, y AASE_INVIERNO y TES HO INV LIGERO quedaron sin género.

**Por qué.** Con las asignaciones existentes hay un dato real del que partir; sin ellas, cualquier género sería una suposición nuestra que escondería la decisión que Javier tiene que tomar, el mismo criterio con el que se descartó sembrar una agrupación `GENERAL` en `0003`. Una agrupación sin género no puede recibir equivalencias, así que la omisión es visible (badge, fila resaltada, aviso en el Mapa) y se corrige en diez segundos desde Agrupaciones.

**Descartado.** Asignar "todos los géneros" a las agrupaciones vacías (las dejaría aceptando cualquier cosa sin que nadie lo haya decidido). Elegir un género por defecto (misma razón).

## 2026-10-06 · La regla de género la aplican el backend y la pantalla, porque no cabe en un `check`

**Decisión.** La regla "una equivalencia solo entra en una agrupación que incluya su género" la hacen cumplir los handlers (asignación individual, masiva e importador) con funciones puras (`rechazoAsignacion`, `planificarAsignacion`), y la pantalla no ofrece los destinos que se sabe que van a fallar. Por la misma razón crear, listar y editar agrupaciones dejan de usar el catálogo genérico (`catalogo.ts`) y pasan a handlers propios en `src/lib/estacionalidad/agrupaciones.ts`; `DELETE` sigue con el genérico. La asignación masiva no aborta por una equivalencia de otro género: la devuelve en `no_permitidas` y asigna el resto; la individual responde `409`.

**Por qué.** La regla cruza tres tablas (equivalencia, nodo y género, y la agrupación con sus géneros) y no se puede expresar con un `check`; una FK compuesta exigiría duplicar el género dentro de `equivalencias`, con un segundo dato que habría que mantener sincronizado con el nodo. Crear y editar escriben en dos tablas y validan antes de escribir, algo que el CRUD plano no hace; es el mismo camino que siguió M2 con las marcas. Que la masiva no aborte sigue el criterio de `no_encontradas`: una selección grande no debe perderse por unas pocas filas.

**Descartado.** Duplicar `genero_id` en `equivalencias` para poder usar una FK compuesta (un segundo dato que habría que mantener sincronizado con el nodo). Abortar toda la asignación masiva ante una sola equivalencia de otro género.

## 2026-10-06 · El importador de estacionalidad no amplía los géneros de una agrupación existente

**Decisión.** Si una fila del archivo apunta a una agrupación que ya existe y no incluye el género de la fila, se omite con `genero_no_incluido`; si la agrupación no tiene ningún género, con `agrupacion_sin_genero`. El importador nunca agrega géneros a una agrupación existente. Una agrupación nueva sí se crea con los géneros distintos de las filas procesadas que le apuntan, de modo que nunca nace sin género, y la previsualización lo muestra en la columna Géneros de "Agrupaciones a crear".

**Por qué.** Los géneros de una agrupación son una decisión de configuración que se toma en la pantalla de Agrupaciones; ampliarlos desde un archivo haría que una sola fila equivocada (el tipeo de una agrupación, una fila de MUJER en una agrupación de HOMBRE) cambiara el alcance de la agrupación y lo dejara aceptado para todo el resto. Con la regla de arriba, el error se ve como fila omitida y se corrige a mano. Para una agrupación nueva no hay nada previo que proteger y los géneros salen de lo que el propio archivo pide, además de que es la única forma de crearla sin dejarla sin género.

**Descartado.** Ampliar automáticamente los géneros de la agrupación existente al ver la fila (cambiaría configuración sin que nadie lo vea antes de aplicar). Crear la agrupación nueva sin géneros (quedaría inutilizable, sin aceptar asignaciones).

## 2026-10-06 · Las listas de agrupaciones van en orden alfabético; `orden` ya no manda ahí

**Decisión.** Leyenda de colores, selectores de asignación ("Asignar a", "Mover a", "Por agrupación"), tarjetas del Mapa, selector del árbol y tabla de Agrupaciones se ordenan por nombre con `localeCompare("es", { sensitivity: "base", numeric: true })`: sin distinguir acentos ni mayúsculas y con números naturales ("ASESORIA 2" antes de "ASESORIA 10"). El campo `orden` deja de mandar en esas vistas, pero sigue fijando el orden de `GET /api/agrupaciones-estacionalidad` y, sobre todo, el color de cada agrupación: los colores siguen la posición por `orden, nombre`, de modo que el cambio de orden no recolorea nada. Los chips de género de una agrupación van por el `orden` del género, no alfabéticos, como el resto de listas de géneros.

**Por qué.** Javier pidió "organicemos por orden alfabético". Buscar una agrupación por nombre es más natural que recordar su posición, y el orden natural evita que "ASESORIA 10" aparezca antes que "ASESORIA 2". Mantener el color por `orden, nombre` conserva la identidad visual de cada agrupación: ordenar la lista por nombre no la recolorea.

**Descartado.** Colorear por posición alfabética (cambiaría el color de varias agrupaciones al crear una nueva o renombrar otra). Comparar sin `numeric` (deja "ASESORIA 10" antes de "ASESORIA 2").

## 2026-10-06 · Los filtros `.in(...)` de la asignación masiva y del importador van en tandas de 150 ids

**Decisión.** La lectura y la escritura por `in("id", …)` de `POST /api/estacionalidad/asignar` y de `POST /api/estacionalidad/importar` se hacen en tandas de 150 ids (`TANDA_IN` en `src/lib/arbol/importar.ts`), no de 500. Las inserciones de agrupaciones nuevas siguen en tandas de 500.

**Por qué.** El cliente de Supabase manda los ids en la URL: 500 UUID pasan de 18 KB y el gateway puede rechazar la petición por tamaño de URL, un error que solo aparecería con selecciones grandes (el árbol real tiene 1 956 equivalencias). Con 150 ids la URL queda por debajo. La operación sigue siendo idempotente, así que el costo es solo más llamadas.

**Descartado.** Mantener 500. Queda anotado que el límite del gateway no se probó contra Supabase real: 150 es un margen conservador, no un valor medido.

## 2026-10-07 · El responsable de una combinación género-mundo es un comprador, y sirve para filtrar, no para limitar permisos

**Decisión.** Cada combinación género × mundo tiene como máximo un responsable (titular), que es un usuario con rol `comprador`. Vive en una tabla propia, `responsables_genero_mundo`, con único sobre la pareja `(genero_id, mundo_id)`. El selector solo ofrece compradores activos y la API rechaza a cualquier otro rol (`409`). Los compradores ven todo; el responsable solo reduce la vista a "las combinaciones que me tocan" o "las de Ana". Un solo titular y solo comprador asignable son valores por defecto mientras Javier no responda las preguntas abiertas 1 y 2 de la ficha.

**Por qué.** Es lo que pidió Javier: "otro módulo… a nivel de género-mundo asignar un responsable", "los compradores pueden ver todo, pero para filtrar". El par género × mundo no existe como entidad en el árbol (los mundos existen en todos los géneros) y existe aunque no tenga líneas, así que no cabe como columna de `generos`, `mundos` ni del nodo `genero_mundo_linea`. Un usuario como responsable (y no un texto) permite filtrar por persona y sirve a la Fase 3, donde el comprador entra con "Mis combinaciones".

**Descartado.** Una columna en `mundos`, `generos` o en el nodo (no representan el par). Una tabla pre-poblada con las 40 filas (habría que sincronizarla al crear un género o un mundo y duplicaría la regla "no hay relación Género↔Mundo"). Texto libre (no filtra por usuario). Un suplente (nadie lo pidió; sería una columna nullable `suplente_perfil_id` más adelante). Que el responsable restrinja permisos (contradice lo dicho por Javier; si M9 quisiera limitar quién registra compras, sería una decisión de esa ficha).

## 2026-10-07 · Eliminar un comprador deja sus combinaciones sin asignar: `perfil_id` es `on delete cascade`

**Decisión.** `responsables_genero_mundo.perfil_id` referencia a `perfiles(id)` con `on delete cascade`; `genero_id` y `mundo_id` siguen `on delete restrict`. Al eliminar a un comprador, sus filas desaparecen y esas combinaciones aparecen en Faltantes. Eliminar nunca se bloquea por esto. Es la primera FK en cascada fuera de `perfiles → auth.users`. Se probó en un Postgres local que borrar el perfil, o la fila de `auth.users`, elimina las asignaciones; falta repetirlo con la API de Auth real.

**Por qué.** Respuesta de Javier: "si elimino al comprador quedarían sin asignar". Nada cuelga de la asignación (en la Fase 3 las compras cuelgan del usuario que las registra y de la combinación, no de esta fila) y la asignación es un atributo de la persona. Con `cascade` la fila existe si y solo si hay alguien asignado. Géneros y mundos son catálogos raíz con la regla de M1 "nada se elimina con hijos, se desactiva", y una asignación cuenta como hijo: eliminar uno con responsables responde `409`.

**Descartado.** `restrict` en `perfil_id` (obligaría a reasignar antes de borrar a alguien que ya se fue). `set null` (obligaría a `perfil_id` nullable y dejaría dos formas de "sin responsable": sin fila o fila con `null`, con reglas y pruebas duplicadas).

## 2026-10-07 · Desactivar al comprador o cambiarle el rol conserva la asignación, que pasa a ser faltante calculada

**Decisión.** Si un comprador se desactiva o deja de ser comprador, la fila se conserva y la combinación cuenta como faltante con un motivo visible: `responsable_inactivo` o `responsable_no_comprador` (si coinciden, gana `responsable_inactivo`). Reactivarlo o devolverle el rol la deja válida sin reasignar. Un rol desconocido cuenta como "ya no es comprador". Es el valor por defecto mientras Javier no responda la pregunta abierta 6 de la ficha.

**Por qué.** Es el mismo criterio sin cascada de `activo` del árbol y de M3 (`agrupacion_inactiva`): corregir un rol por error devuelve todo como estaba, y editar un usuario en `/usuarios` no borra datos de otra pantalla a escondidas. A cambio, la combinación no queda silenciosamente asignada a alguien que no entra o que ya no compra. La base solo sabe si hay fila; el resto se calcula, porque depende de `perfiles`, que cambia por otras pantallas.

**Descartado.** Limpiar las asignaciones al desactivar o al cambiar el rol (irreversible y con un efecto oculto desde `/usuarios`). Bloquear la desactivación o el cambio de rol (frena retirar a alguien).

## 2026-10-07 · Faltante = combinación vigente sin responsable válido, con una sola función `motivoFaltante`

**Decisión.** Una combinación es vigente si su género y su mundo están activos. Es faltante si es vigente y no tiene responsable válido (activo y comprador). `motivoFaltante` es la única definición y la usan la matriz, el resumen, el bloque, los filtros y el CSV. Las combinaciones sin líneas también cuentan: el hito es siempre "las 40 tienen responsable". Una combinación no vigente nunca es faltante y no se puede asignar (conserva la asignación que tuviera). Los filtros de la pantalla descartan las no vigentes, de modo que los conteos de los chips coinciden con `resumen`. Que cuenten las combinaciones sin líneas es el valor por defecto mientras Javier no responda la pregunta abierta 3.

**Por qué.** El producto cartesiano de géneros y mundos es la definición de combinación del árbol (los mundos existen en todos los géneros), y con una sola función no hay dos pantallas que cuenten distinto. Contar solo las que tienen líneas haría que el hito cambiara cada vez que se carga una línea nueva en un género-mundo vacío.

**Descartado.** Contar solo combinaciones con alguna línea vigente (el hito dejaría de ser estable).

## 2026-10-07 · `/usuarios` avisa y no bloquea

**Decisión.** Desactivar, eliminar o quitarle el rol de comprador a alguien con combinaciones pide un `confirm` con el conteo (`avisoResponsabilidades`); la API nunca lo rechaza. La lista de usuarios suma la columna "Responsable de" con enlace a la matriz filtrada por ese usuario, y tras eliminar un `Alert` dice cuántas combinaciones quedaron sin responsable (`DELETE` responde `{ id, combinaciones_liberadas }`). Las reglas de "último admin" y "no auto-eliminarse" no cambian.

**Por qué.** Javier dijo que al eliminar al comprador sus combinaciones quedan sin asignar; un `409` lo contradiría. Y bloquear la desactivación frenaría retirar a alguien. Avisar da la información en el momento en que se decide, sin quitar la decisión a quien administra.

**Descartado.** `409` por responsabilidades (contradice la respuesta de Javier).

## 2026-10-07 · No hay importador de responsables

**Decisión.** M1b no trae importador CSV ni Excel. Las 40 combinaciones se reparten con la asignación en bloque por fila, columna o toda la matriz. Solo se ofrece la descarga del CSV de la matriz, para compartir el reparto o revisarlo en Excel.

**Por qué.** Con el bloque, repartir todo el catálogo son cinco o seis acciones. Un importador sería la pieza más grande del módulo (hay que resolver usuarios por nombre o correo, con homónimos, errores de tipeo y desactivados) y cuesta lo mismo que lo que ahorra. Si el catálogo de géneros o mundos creciera a cientos de combinaciones, se reabre.

**Descartado.** Un importador de responsables por nombre o correo (por lo anterior).

## 2026-10-07 · `activo` queda en `responsables_genero_mundo` por convención y sin uso; quitar un responsable borra la fila

**Decisión.** La tabla lleva `activo boolean not null default true` por la convención de PLAN §4 ("toda tabla lleva `activo`"), pero la API no lo expone: toda asignación se escribe con `activo = true` y quitar un responsable borra la fila. Las lecturas tratan una fila con `activo = false` (solo posible desde el SQL Editor) como sin responsable, y al quitar esa fila se borra.

**Por qué.** Nada cuelga de la asignación, así que desactivarla en vez de borrarla solo agregaría un estado más sin dueño. Se mantiene la columna para no romper una convención que otras tablas y herramientas esperan. Si Javier prefiere no tener columnas sin uso, se quita con una migración (el mismo criterio con el que se descartaron `tallas` y `equivalencia_marca`).

**Descartado.** Desactivar la asignación en lugar de borrarla (un estado más sin dueño). Omitir la columna (rompe la convención de PLAN §4).

## 2026-10-07 · Numeración M1b, migración `0006_responsables.sql`, versión `0.7.0 · M1b`

**Decisión.** El módulo se llama M1b (un maestro más de la Fase 1 que cuelga del árbol), su migración es `0006_responsables.sql` y la versión que sale es `0.7.0 · M1b`. Entra antes de M5, que no depende de él.

**Por qué.** M5 sigue siendo la carga de histórico de ventas de la Fase 2 y renombrarla confundiría los documentos ya escritos. M1b es independiente de M2–M4, así que puede construirse mientras Javier valida sus hitos, y le permite repartir las combinaciones sin esperar a la Fase 2. Lo consumirán M7, M8 y M9 (filtro "Mis combinaciones" y documento para compradores partido por responsable).

**Descartado.** Renombrar la Fase 2 o llamarlo M5.

## 2026-10-11 · M5: la marca se guarda al detalle y su nivel se lee del maestro; no se agrupan marcas dentro de un nivel

**Decisión.** Los hechos de venta y stock referencian la marca tal como viene en el archivo (FK a `marcas`), y la agrupación de marca (uno de los cinco niveles) se lee de `marcas.agrupacion_marca_id` al agregar. No hay marca colectiva, ni lista de seguimiento, ni pantalla de marcas sugeridas, ni tabla de alias. Cada nombre normalizado es una marca distinta.

**Por qué.** Javier lo descartó: con cinco niveles ya definidos, agrupar marcas dentro de un nivel "sería hacer más completo algo que no se necesita". Guardar el detalle significa que mover una marca de nivel no obliga a recargar 45 meses (Vector-One copiaba la agrupación en cada fila y se desfasaba) y que M7 puede ordenar las cinco marcas principales por equivalencia directamente por venta. También sostiene el requisito de M7 y M8 de pronosticar por separado las marcas con `tratamiento_especial` dentro de su agrupación y su línea, sin ningún campo adicional.

**Descartado.** Marca colectiva para la cola larga y marcas en seguimiento (retiradas en la revisión de diseño, junto con la entrega `0.8.1`); copiar la agrupación en cada fila; tabla de alias (Javier confirmó con dos casos reales que nombres parecidos son marcas distintas). Si algún día hiciera falta agrupar la cola, se añade al leer, sin recargar.

**Estado (2026-10-13).** Matizada en parte por la mejora 02b: la cola larga sigue sin colectiva, sin lista de seguimiento y sin alias (eso se cumple tal cual), pero ahora existen **conjuntos de marcas** por casa o licencia, que Javier pidió el 2026-10-12 por otra razón (comprar como una sola marca a ALFA, ALFA JEANS y ALFA KIDS). Se aplican al leer, así que M5 sigue guardando el detalle y nada se recarga. Ver la entrada del 2026-10-12 "M2b: los conjuntos de marcas…".

## 2026-10-11 · M5: las marcas desconocidas se crean solas como red de seguridad; la lista de marcas se carga antes

**Decisión.** Una marca del archivo que no exista no bloquea la carga: se crea en la agrupación por defecto elegida al cargar (propuesta MID VALUE), con `tratamiento_especial` en falso. `VARIOS`, `OTROS` y `SIN MARCA` van siempre a MID VALUE. Orden de carga: marcas con su agrupación y tratamiento especial (importador de M2) → tiendas, con las tres que no son del sistema creadas y desactivadas → combinaciones nuevas del árbol → septiembre como piloto → resto del histórico.

**Por qué.** Exigir que las ~280 marcas existan antes obligaría a un alta previa por cada mes del histórico. El riesgo real es un error de tipeo en QlikView que cree una marca basura que nadie fusiona (no hay alias); los frenos son que el reporte previo lista todas las marcas nuevas con filas, venta y stock antes de confirmar, resalta como `posible_tipeo` las de una o dos filas, ofrece la lista en el formato del importador de M2, y `marcas-nuevas` solo se llama después de confirmar. Javier confirmó que cargará la lista de marcas primero, así que el alta automática debería casi no usarse. El orden importa porque el importador de M2 no actualiza existentes: si la venta entrara primero, las marcas nacerían en MID VALUE y habría que moverlas a mano.

**Descartado.** Exigir que existan antes; crear alias.

## 2026-10-11 · M5: una carga es un mes completo y se publica por cambio de estado

**Decisión.** Cada intento de carga de un mes es una fila de `cargas_venta_stock` con estado (`en_curso`, `publicada`, `reemplazada`, `retirada`, `abandonada`, `fallida`); los hechos van etiquetados con `carga_id`. Hay a lo sumo una carga `publicada` y una `en_curso` por mes (índices únicos parciales). Publicar es una función SQL (`publicar_carga_venta_stock`) que mide lo que hay en la base, lo compara con lo que el cliente dice haber enviado y, solo si coincide exactamente, pasa la anterior a `reemplazada` y esta a `publicada` con solo `update`. Toda lectura del histórico pasa por la vista `venta_stock_vigente`. La limpieza de filas de cargas terminales es un `delete` de handler por carga, guiado por `cargas_pendientes_limpieza()`.

**Por qué.** Garantiza que un corte nunca deja un mes parcial a la vista: o se publicó el mes nuevo entero o sigue el viejo. Las migraciones no pueden contener `DELETE` (se aplican con `execute_sql` y cualquier sentencia destructiva queda esperando una confirmación), así que el borrado va por handler y fuera de la ruta crítica. Una carga que no concilia no se publica, y reimportar el mismo mes deja las mismas filas.

**Descartado.** Borrar el mes e insertar el nuevo (un corte deja el mes parcial visible, y PostgREST no tiene transacciones); tabla de paso con `delete` dentro de una función (la migración no admite `delete`); particiones por mes (exigen DDL en tiempo de ejecución).

## 2026-10-11 · M5: la tabla de hechos no lleva `id`, `activo` ni `updated_at`, y solo tiene dos índices de lectura

**Decisión.** `venta_stock_mensual` tiene clave primaria compuesta `(carga_id, tienda_id, equivalencia_id, marca_id, agrupacion_talla_id)`, sin `id`, `activo`, `created_at` ni `updated_at`, con todas las FK `on delete restrict` y las medidas `not null default 0`. Índices extra: `(equivalencia_id, carga_id)` y `(marca_id, carga_id)`. No se indexan `tienda_id` ni `agrupacion_talla_id`.

**Por qué.** Las filas son inmutables (solo se insertan y se borran en bloque por carga), así que un `id` y su índice costarían unos 70 MB sin usarse en 1,5 millones de filas. Los dos índices cubren las lecturas por valor de M6 y M7 (la serie de una equivalencia o de una marca) y evitan un escaneo completo en el compute Micro. `tienda_id` tiene unos quince valores y `agrupacion_talla_id` dos: un índice no discrimina nada y cada uno costaría unos 75 MB. Es una excepción documentada a la convención de PLAN §4 y un criterio parcial frente al "indexar toda FK" de M3.

**Descartado.** Compactar con `carga_id` entero o `agrupacion_talla_id` `smallint` (ahorro de 15 % a cambio de una tabla que no se parece a ninguna otra). Con el plan Pro (8 GB) el espacio no es el límite; el compute sí.

## 2026-10-11 · M5: lo desactivado se excluye en silencio informativo, lo inexistente es error, y el bloqueo es por mes

**Decisión.** Las exclusiones por decisión (tienda, marca, línea, nodo o equivalencia desactivados; filas sin clasificar, de totales o en cero) son informativas y muestran su peso. Lo desconocido (tienda, combinación, talla, mes o número inválidos) es un error agrupado por valor. Un mes con errores del 2 % o más en filas, venta o stock valorizado se salta y los demás meses se cargan; la casilla "Cargar también los meses bloqueados" lo fuerza y el mes queda marcado Incompleto con su porcentaje. Las tres tiendas del archivo que no son del sistema se crean y desactivan en M4, sin tabla de exclusiones.

**Por qué.** Desactivar significa "no debe volver a aparecer" en todo el sistema, así que repetir esa decisión como alarma cada mes enseñaría a ignorar la lista de errores. Bloquear por mes (y no el archivo entero) evita que un año completo se pare por un error de clasificación en un solo mes, y el marcado Incompleto evita que lo forzado pase inadvertido. Es el criterio del 2026-10-02 (avisar y dejar cargar lo válido) aplicado al grano del mes.

**Descartado.** Tabla `tiendas_excluidas` con botón "Excluir siempre" (una tabla, tres endpoints y un botón para tres valores, cuando M4 ya resuelve eso con `activo = false`); bloquear el archivo entero.

## 2026-10-11 · M5: el archivo se lee en el navegador por bloques, se resuelve una vez y toda agregación se hace en SQL

**Decisión.** El archivo nunca se sube entero: el navegador lo lee por bloques, acumula en arreglos tipados con diccionarios y manda al servidor solo los valores distintos (tiendas, combinaciones, marcas, periodos). El servidor responde cómo se resuelve cada uno y las tandas viajan ya con ids resueltos, en filas posicionales (`TANDA_CLIENTE` 10 000 filas, `TANDA_INSERT_VENTAS` 2 000 por `upsert`). Las tandas son `upsert … ignoreDuplicates` sobre la clave primaria y se reintentan hasta tres veces. Ninguna lectura del histórico trae filas a Node.

**Por qué.** Un año son unos 33 MB y el histórico unos 120 MB; un objeto por fila costaría cientos de MB en el navegador. Resolver una sola vez evita releer árbol, tiendas y marcas unas 150 veces. Una respuesta perdida en la red es el fallo más común, y con `ignoreDuplicates` reenviar la tanda no duplica ni falla; la publicación sigue conciliando contra la base, así que la idempotencia no esconde nada. Vector-One leía `ventas_mensual` entera desde Node y reventaba.

**Descartado.** Subir el archivo entero; reenviar texto y reinterpretarlo en cada tanda; descartar el mes ante cualquier error de tanda.

## 2026-10-11 · M5: cifras de dos decimales como máximo, cifras enteras aceptables, `Revisar` a CENTRALES y `SIN MARCA`

**Decisión.** Al guardar, venta, costo y stock valorizado se redondean a 2 decimales y unidades y stock en unidades son enteros. El CSV de QlikView trae soles enteros (error máximo S/ 0,50 por fila, por debajo de 0,02 % en los totales de septiembre): el aviso de cifras enteras es informativo y nunca bloquea. La conciliación contra QlikView exige unidades y stock exactos y acepta una diferencia relativa menor al 0,1 % en soles. La talla `Revisar`, `-` y vacío se cargan como CENTRALES con aviso (~6 % de las filas y ~15 % de la venta en septiembre). El guion o vacío como marca se guardan como `SIN MARCA`, en MID VALUE como VARIOS y OTROS. El stock valorizado va a costo. Ningún mes se marca ni excluye como atípico al cargar.

**Por qué.** Con soles enteros una igualdad exacta nunca se daría; la tolerancia es lo bastante estricta para detectar un archivo truncado o un mes equivocado. `Revisar` no se guarda con su valor original porque la unidad de carga es el mes: si Javier decidiera repartirlo de otra manera, recarga los meses. Los meses atípicos y el tratamiento de la liquidación son asunto de M6 y M7. Javier confirmó el nombre `SIN MARCA` (2026-10-11).

**Descartado.** Exigir igualdad exacta con QlikView; guardar la talla original; adivinar la coma decimal (`12,5` es número inválido y, si más del 1 % de las celdas la usan, un diagnóstico bloqueante).

## 2026-10-11 · M5: toda la API de venta y stock exige `requirePlanner`, lecturas incluidas

**Decisión.** Las siete rutas de `/api/ventas/` responden `403` a un comprador, también las de lectura (`GET /api/ventas/cargas` y `GET /api/ventas/cargas/[id]`). La sección de menú Planificación y la página solo existen para admin y planner. Javier confirmó (2026-10-11) que el comprador no verá cifras de M5 antes de M8, donde el documento para compradores dirá qué cifras lleva.

**Por qué.** Venta y, sobre todo, costo son los datos más sensibles del sistema, porque de ellos sale el margen. Es la primera vez que una lectura no es `requireUser`: en los maestros "los compradores ven todo" hablaba de vocabulario de planificación, no de cifras, y dejar el costo al alcance de un rol que ni siquiera ve la pantalla lo habría permitido con un simple `curl`.

**Descartado.** Lecturas con `requireUser` como en M1 a M4.

## 2026-10-11 · M5: lo que decidió el backend al construir

**Decisión.** Cuatro ajustes respecto a la ficha. (1) `posible_tipeo` se decide solo por filas (una o dos en todo el archivo, y no comodín), sin umbral de venta, y trae la marca existente más parecida. (2) `archivo_posiblemente_truncado` no bloquea: avisa. (3) Aparecen el motivo y el diagnóstico `demasiados_valores` (más de 120 meses, 500 tiendas, 20 000 combinaciones o 5 000 marcas distintas) y la nota `fechas_con_dia` (el día se ignora y se toma el mes completo). (4) La conciliación contra QlikView compara con el total del archivo tal cual, antes de excluir nada; la identidad interna `archivo = cargado + exclusiones` sigue siendo exacta. Además, las huellas de stock de lo ya publicado se arman con un conteo `head` por la vista más las sumas que guardó la carga, y el acumulador del navegador detecta claves repetidas con una tabla hash abierta sobre `Float64Array`.

**Por qué.** Una hoja de 65 536 filas puede ser casualidad, y lo que de verdad delata un archivo cortado es que no cuadre contra QlikView; bloquear por esa sospecha estorbaba más de lo que protegía. Comparar con el archivo tal cual es lo que Javier tiene en QlikView: las exclusiones son decisión de Vector2 y se ven aparte. El conteo `head` evita traer filas a Node, y la tabla hash mantiene unos 60 B por fila en lugar de un `Map` con una entrada por clave.

**Descartado.** Bloquear por truncado; conciliar contra lo cargado (escondería lo que se excluyó); calcular las huellas con `leerTodo`.

## 2026-10-11 · M5: lo que decidió la migración `0007`

**Decisión.** (1) La vista `venta_stock_vigente` lleva `security_invoker = true` y **no** lleva `revoke` a `anon` ni `authenticated`. (2) Además del único parcial de `publicada`, hay otro de `en_curso` (`cargas_periodo_en_curso_uniq`). (3) `publicar_carga_venta_stock` devuelve `no_en_curso` también cuando la carga no existe. (4) `scripts/validar-migraciones-local.sh` crea los roles `anon`, `authenticated` y `service_role` si faltan. Las tres funciones llevan `revoke execute … from public, anon, authenticated` y `grant … to service_role`.

**Por qué.** Con `security_invoker` y RLS sin políticas, `anon` y `authenticated` obtienen cero filas de la vista, no un error; un `revoke` sobre la vista solo cambiaría eso por un error de permiso que no aporta protección. El único parcial de `en_curso` es lo que impide que dos personas carguen el mismo mes a la vez. La función no necesita distinguir "no existe" de "no está en curso": el handler de publicar ya responde `404` a una carga inexistente antes de llamarla, y lo que llega a la función es una carrera, que se trata igual. Un Postgres local no trae los roles de Supabase y la `0007` los usa en `grant` y `revoke`.

**Descartado.** `revoke` sobre la vista (redundante); un motivo aparte para carga inexistente.

## 2026-10-11 · M5: el descarte automático nunca retira un mes publicado; el redondeo no usa épsilon relativo

**Decisión.** `DELETE /api/ventas/cargas/[id]?solo=en_curso` solo descarta cargas `en_curso` y responde `409` si ya estaba publicada; el flujo de carga siempre lo usa. Si `publicar` falla de forma ambigua (red o `5xx`), el cliente consulta el estado real de la carga antes de decidir. Retirar un mes publicado es solo una acción manual de "Cargas por mes". El redondeo a céntimos limpia el ruido de coma flotante con `Number(x.toPrecision(15))`.

**Por qué.** Fueron los dos hallazgos de la QA. Ante una publicación cuya respuesta se pierde, el descarte automático habría retirado un mes que sí se publicó. Y el épsilon relativo anterior (`x * 1e-9`) corrompía los montos grandes: S/ 30 000 000 salía con +S/ 0,03. Con 15 cifras significativas, que es lo que un `double` garantiza, `1.005` se redondea bien y los montos grandes no se mueven. La lección es que un redondeo se prueba con montos grandes y que ningún proceso automático debe poder deshacer una publicación.

**Descartado.** Un `DELETE` sin condición de estado en el flujo de carga; un épsilon fijo.

## 2026-10-12 · M5b: el árbol manda; el mapeo solo entra cuando el árbol no resuelve (construido 2026-10-12)

**Decisión.** La mejora 05b (`docs/modulos/05b-mapeo-combinaciones.md`) añade el mapeo persistente de combinaciones históricas a una equivalencia vigente. El resolutor consulta el mapeo solo cuando el árbol devuelve algo distinto de `ok`; exacto antes que comodín; nunca se encadena; un destino no vigente (equivalencia, nodo, línea, género o mundo inactivos) no se aplica y la fila conserva su motivo original, con aviso rojo. Un origen que después se crea en el árbol deja el mapeo "obsoleto": se muestra, no se aplica.

**Por qué.** Sin encadenamiento no hay ciclos por construcción, y con el árbol por delante un mapeo viejo nunca puede tapar una combinación que ya existe. Nunca se carga a un destino que el maestro dice que no debe aparecer. Estado: construido el 2026-10-12 (`0.8.1 · M5`); hito pendiente de recorrer por Javier.

**Estado de la construcción (2026-10-12).** Se cumple tal cual, con una precisión que la propuesta no decía: si el mapeo exacto de un origen apunta a un destino no vigente, no se prueba el comodín de su terna (la fila conserva su motivo y el aviso rojo nombra el mapeo exacto), para que un comodín no tape una decisión más concreta que quedó rota.

**Descartado.** Mapeo con prioridad sobre el árbol; renombres encadenados.

## 2026-10-12 · M5b: el origen es la combinación exacta, con un único comodín `*` en la equivalencia (construido 2026-10-12)

**Decisión.** El origen de un mapeo es la combinación género, mundo, línea y equivalencia tal como llega a `previsualizar` (normalizada, con `-` sustituido por el nombre de la línea y vacío por `SIN EQUIVALENCIA`). El único comodín es `*` en la equivalencia: "cualquier equivalencia de esa terna que no resuelva" va a una equivalencia fija. No hay comodín en género, mundo ni línea.

**Por qué.** El comodín cubre "toda una línea histórica a otra" sin crear una fila por equivalencia ni esperar a que cada equivalencia vieja aparezca en otro año. Un comodín en la terna sería una regla de renombre, otro mecanismo, fuera de alcance. Estado: construido el 2026-10-12.

**Estado de la construcción (2026-10-12).** QA encontró que el importador aceptaba `*` en género, mundo o línea; ahora se rechaza (`origen_con_comodin_invalido`, `400` en el POST y fila omitida en el importador). El origen `*` nunca se marca obsoleto, porque no es una combinación real que el árbol pueda llegar a resolver.

**Descartado.** Comodines en la terna; expresiones regulares.

## 2026-10-12 · M5b: los hechos guardan solo el destino; cambiar un mapeo exige recargar el mes (construido 2026-10-12)

**Decisión.** El hecho se guarda con la `equivalencia_id` destino, sin marca en la fila; la auditoría de qué mapeos se aplicaron y cuánto pesaron va en el `reporte` de la carga. Borrar o cambiar un mapeo no toca las cargas publicadas: el efecto se ve al recargar el mes.

**Por qué.** Es el mismo criterio del árbol vigente: los hechos no copian texto y son inmutables. Un mapeo equivocado mezcla el histórico en silencio, por eso cada previsualización y cada reporte guardado muestran el detalle `ORIGEN → DESTINO`, y la recarga del mes (idempotente) es la corrección. Estado: construido el 2026-10-12.

**Estado de la construcción (2026-10-12).** El reporte guardado lleva `reasignadas`, el aviso con el detalle `ORIGEN → DESTINO` y los ids de los mapeos aplicados. Si dos usuarios guardan el mismo origen a la vez, sin `reemplazar` el segundo recibe `409 origen_repetido` y con `reemplazar` gana el último que escribe.

**Descartado.** Aplicar mapeos con `update` sobre hechos ya publicados; mapeo con vigencia por fecha (el árbol vigente rige todo el histórico, entrada del 2026-10-11).

## 2026-10-12 · M5b: `clasificacion_incompleta` es mapeable y `sin_clasificar` sigue excluida por decisión (construido 2026-10-12)

**Decisión.** Una fila con uno o dos de género, mundo y línea en blanco ya no se excluye al interpretar: la decide el resolutor como `clasificacion_incompleta`, que es mapeable. Con los tres en blanco sigue siendo `sin_clasificar`, excluida por decisión y no mapeable. En la precedencia, `tienda_vacia` y `talla_desconocida` ganan a `clasificacion_incompleta`, lo que ajusta la regla 14 de M5 y su test.

**Por qué.** Con uno o dos campos conocidos hay pistas para elegir un destino; con los tres en blanco no hay origen que mapear, y Javier decidió excluirlas el 2026-10-11. Estado: construido el 2026-10-12 (la pregunta abierta 2 de la ficha deja la puerta a un destino único para lo sin clasificar).

**Estado de la construcción (2026-10-12).** Un `-` con la línea en blanco no tiene nombre de línea al que sustituirse y se normaliza a `SIN EQUIVALENCIA`, para que el origen de un mapeo nunca tenga la equivalencia vacía.

**Descartado.** Mapear `sin_clasificar` desde ya.

## 2026-10-12 · M5b: la sugerencia es Dice sobre bigramas, determinista, y nunca se aplica sola (construido 2026-10-12)

**Decisión.** La sugerencia de destino es TypeScript puro (`sugerir-mapeo.ts`), calculada en el servidor porque tiene el árbol: similitud Dice sobre bigramas de `aCodigo`, se listan candidatas con puntuación de 0,50 o más, "fuerte" desde 0,80, hasta tres por origen. Nunca se aplica sola: Javier elige. El peso de la venta no entra en la puntuación.

**Por qué.** Dice tolera reordenar y recortar palabras (`PANTALON DENIM` frente a `DENIM PANTALON`) y es trivial de probar, a diferencia de Levenshtein. La venta metería sesgo hacia lo grande. Es ayuda y no automatismo, el mismo criterio que 02b para sus sugerencias. Estado: construido el 2026-10-12.

**Estado de la construcción (2026-10-12).** Dos puntuaciones de ejemplo de la propuesta estaban mal calculadas: la fórmula da 0,89 para `SKINY` frente a `SKINNY` y 0,96 para `PANTALÓN DRIL` frente a `PANTALON DRILL` (no 0,86 ni 0,91). La fórmula no cambió; se corrigieron la tabla de casos de la ficha y el test.

**Descartado.** Distancia de Levenshtein; aplicar la sugerencia fuerte automáticamente.

## 2026-10-12 · Numeración de migraciones y versiones de las mejoras 05b, 05c, 02b y M6 (05b construida 2026-10-12 y 05c 2026-10-13; 02b y M6, pendientes de construcción)

**Decisión.** Orden de construcción y numeración final, fijada con Javier el 2026-10-12: 05b mapeo de combinaciones, migración `0008` y `0.8.1 · M5`; 05c ubicaciones ignoradas y conciliación, `0009_ubicaciones_ignoradas.sql` y `0.8.2 · M5`; 02b nivel de planificación y marcas relevantes por GML, `0010` y `0.8.3 · M2b`; M6 curvas de estacionalidad, `0011` (la versión `0.9.0 · M6` no cambia). Los documentos de las cinco fichas y PLAN §4, §5 y §7 se renumeraron en consecuencia.

**Por qué.** Cuatro fichas se escribieron en paralelo y las tres primeras reclamaron la misma `0008` y la `0.8.1`. 05b es urgente (el histórico de 2023 en adelante trae combinaciones que ya no existen y bloquean meses) y 05c corrige dos fricciones del piloto de septiembre, así que ambas se construyen antes que 02b y M6. Una migración numerada dos veces no se detecta hasta aplicarla.

**Descartado.** Mantener `0008` y `0.8.1` para 02b (ya reclamadas por la 05b, que se construye antes).

**Estado (2026-10-12).** La 05b se construyó con `0008_mapeo_combinaciones.sql` y `0.8.1 · M5`, como estaba previsto. 05c (`0009`, `0.8.2`), 02b (`0010`, `0.8.3`) y M6 (`0011`) siguen sin construir.

**Estado (2026-10-13).** La 05c se construyó con `0009_ubicaciones_ignoradas.sql` y `0.8.2 · M5`, como estaba previsto. 02b (`0010`, `0.8.3`) y M6 (`0011`) siguen sin construir.

**Estado (2026-10-13, cierre).** 02b y el paso 1 de M6 se construyeron, con dos cambios sobre lo previsto aquí: se intercaló una migración (`0012`, función de sugerencias v2) y una versión (`0.8.3 · M5`, regla de carga de M5), así que 02b salió como `0010` y `0.8.4 · M2b`, M6 paso 1 como `0011` y `0.9.0 · M6`, el paso 2 de M6 pasa a `0013` y M7 a `0014`. Ver la entrada "Renumeración final" del 2026-10-13.

## 2026-10-12 · M5c: las ubicaciones que no son tiendas viven en `ubicaciones_ignoradas`, no en `tiendas` desactivadas (construido 2026-10-13)

**Decisión.** Las ubicaciones del archivo de venta que no son tiendas (la central, las oficinas) se guardan en una tabla propia, `ubicaciones_ignoradas` (nombre normalizado único, nota, sin FKs ni seed), administrada en Maestros → Tiendas y con un botón *Ignorar esta ubicación* en el reporte previo que recalcula sin releer el archivo. Sus filas se excluyen por decisión con el motivo `ubicacion_ignorada` (antes `tienda_excluida`, que nunca se usó), no pesan en el 2 % de errores y no crean tiendas. El resolutor busca tienda por nombre, tienda por código, ubicación ignorada y por último desconocida: si existe una tienda con el mismo nombre, la tienda manda y la fila ignorada queda "sin efecto". Sustituye a la entrada del 2026-10-11 "lo desactivado se excluye en silencio informativo…", en lo que dice de crear desactivadas las tres tiendas "sin tabla de exclusiones" (el resto de esa entrada sigue en pie).

**Por qué.** Javier las definió como "espacios sin importancia", no como tiendas inactivas: el maestro de tiendas no debe llevar filas que no lo son, ni mostrarlas en selectores, calendario, importador o conteos de M4, ni exigir un código inventado. Estado: propuesta de la ficha `docs/modulos/05c-ubicaciones-conciliacion.md`, pendiente de aprobación y de construcción.

**Descartado.** Seguir con `tiendas.activo = false`; un botón "Excluir siempre" sin pantalla de administración.

**Estado de la construcción (2026-10-13).** Construido en `0.8.2 · M5` con la migración `0009_ubicaciones_ignoradas.sql` (aplicada en Vector2 y verificada): la decisión se cumple tal cual, y el "Estado: propuesta" de arriba queda superado por esta línea. Hito pendiente de recorrer por Javier. Precisiones al construir: el índice del resolutor guarda `{ id, nota }` por nombre (no solo la nota), para que *Ignorar esta ubicación* recalcule sin volver a consultar; el esquema de edición no toca la nota si la petición no la trae; y el atajo del reporte previo abre un diálogo con nota opcional en vez de un `confirm`. Detalle en `docs/modulos/05c-ubicaciones-conciliacion.md`.

## 2026-10-12 · M5c: la conciliación contra QlikView compara con el comparable, mostrando siempre las cinco cifras (construido 2026-10-13)

**Decisión.** La conciliación compara los totales que escribe Javier con el **comparable** = archivo menos las exclusiones `sin_clasificar` y `fila_total`, que la tabla de QlikView de Javier no muestra (sus dimensiones son género, mundo y línea). La tabla muestra siempre archivo, no comparable, comparable, cargado y QlikView. Las tolerancias no cambian: unidades y stock en unidades exactos; soles con diferencia relativa menor al 0,1 %. Los reportes guardados con `0.8.0` se leen sin migrarlos, con una nota de que concilian contra el archivo completo. Sustituye a "compara con el total del archivo tal cual" de la entrada del 2026-10-11 sobre lo que decidió el backend.

**Por qué.** Contra el archivo completo siempre decía "difiere" porque las filas sin género, mundo ni línea no existen para el objeto de QlikView. No se restan las ubicaciones ignoradas ni los géneros, mundos o líneas desconocidos sin evidencia: si el hito demuestra lo contrario, es una línea en `MOTIVOS_NO_COMPARABLES`. Estado: propuesta, pendiente de aprobación y de construcción.

**Descartado.** Conciliar contra lo cargado (esconde lo excluido); restar también ubicaciones ignoradas o géneros desconocidos sin evidencia; varias bases a elegir.

**Estado de la construcción (2026-10-13).** Construido en `0.8.2 · M5`: el "Estado: propuesta" de arriba queda superado por esta línea. Hito pendiente de recorrer por Javier. Se cumple tal cual, con una precisión: el porcentaje de la diferencia se **trunca** en vez de redondear, para que 0,099996 % no se lea "0,1" dentro de un "Coincide". Sigue abierta una pregunta que esta entrada daba por cerrada: `TOLERANCIA_UNIDADES` vale 0 (unidades exactas), definida solo en `src/lib/ventas/tipos.ts`, y Javier debe decidir si deja las unidades exactas o admite unas pocas unidades (se habló de ±5); la recomendación es una tolerancia pequeña. Mientras no responda, rige 0. Si se cambia, irá en una entrada nueva que referencie a esta.

## 2026-10-12 · M2b: el nivel de planificación (GML o GMLE) es una columna del nodo (construido 2026-10-13)

**Decisión.** `genero_mundo_linea.nivel_planificacion` vale `GML` por defecto o `GMLE`. Un nodo `GML` es una sola unidad de planificación; uno `GMLE` se abre y cada equivalencia activa es una unidad. Se edita en el Árbol (uno a uno, en bloque, por línea y por archivo). Cambiarlo no borra nada: M5 sigue al detalle y la estacionalidad (M3) sigue asignándose por equivalencia; la curva de un nodo `GML` la calcula M7 como mezcla ponderada de las curvas de sus equivalencias (`curvaUnidad`).

**Por qué.** Javier: la mayoría de los flujos se trabaja a nivel GML y solo algunos se abren a GMLE, y necesita "un lugar donde definamos qué se planifica a nivel de equivalencia". Es una propiedad del maestro y se guarda en el maestro, como `lineas.temporada` o `tiendas.tipo`; una columna con `default` evita tablas y `UPDATE`.

**Descartado.** Bandera por equivalencia (crea un tercer grano, el "resto del GML", que M7, M8 y las pantallas tendrían que entender); tabla aparte de niveles (nada que la columna no dé); asignar agrupación de estacionalidad directamente al nodo (dos lugares para la misma cosa). Si Javier necesita abrir una sola equivalencia de un nodo, es una columna más y una fila más en `claveFlujo` (pregunta 13 de la ficha, que sigue abierta).

**Estado de la construcción (2026-10-13).** Construido en `0.8.4 · M2b` con la migración `0010`. El hito de M3 ("toda equivalencia activa tiene agrupación") no se relaja para los nodos `GML`; al abrir un nodo a GMLE con equivalencias sin agrupación, el Árbol avisa y no bloquea.

## 2026-10-12 · M2b: las marcas relevantes se definen por marca × GML con una modalidad explícita; la casilla se conserva (construido 2026-10-13)

**Decisión.** El tratamiento especial de una marca se define por marca × GML (`marca_gml_especial`, nivel B), con dos modalidades guardadas en `marcas.modalidad_tratamiento`: `por_gml` (la marca es relevante en los GML que se le asignan: dentro de su agrupación se ve aparte y las demás son "otras de la agrupación") y `barrido` (flujo propio sin detalle por GML). La casilla `tratamiento_especial` de M2 se conserva y la API la mantiene coherente: hacer relevante a una marca la marca en `por_gml` y lo informa; desmarcarla conserva sus GML como **ignorados**; quitar el último GML no la devuelve sola a `barrido` (queda "pendiente: sin GML"). Una casilla con modalidad nula se lee como `barrido`. Las asignaciones se calculan vigentes o ignoradas según el árbol y la marca, y nunca se borran solas. `marca_id` va en cascada y el nodo en `restrict`.

**Por qué.** ALFA es fuerte en jeans y no en ternos: la relevancia es por GML, no de la marca entera. La modalidad explícita evita que un estado intermedio (marca recién marcada, GML desactivado por otra pantalla) cambie un flujo en silencio, y permite pasar una marca a `barrido` conservando sus GML por si vuelve. La casilla sigue haciendo falta para el tipo `barrido`, que no tiene GML, y la trae el importador de M2. El `check` de la base va en un solo sentido (modalidad exige casilla) porque el inverso exigiría un `UPDATE` en la migración; la API cubre el otro (toda escritura que enciende la casilla escribe modalidad).

**Descartado.** Deducir el tipo de la ausencia de GML; exigir marcar antes de asignar (`409`) o quitar la casilla; borrar las asignaciones al desmarcar o al desactivar un GML.

**Estado de la construcción (2026-10-13).** Construido en `0.8.4 · M2b`. QA encontró que el importador de marcas dejaba la casilla encendida sin modalidad; ahora escribe `barrido`, que es lo que la regla ya decía. Las veinticuatro preguntas de la ficha siguen con su valor por defecto, que es lo construido.

## 2026-10-12 · M2b: los conjuntos de marcas son una marca cabeza y se aplican al leer; cambia la decisión del 2026-10-11 (construido 2026-10-13)

**Decisión.** Un conjunto es una marca **cabeza** (`marcas.conjunto_marca_id` apunta a ella) más sus miembros: ALFA + ALFA JEANS + ALFA KIDS = ALFA. La **unidad de marca** (`marcas_unidad`) es la cabeza si el conjunto es efectivo (la cabeza está activa) y la marca misma si no. En el flujo mandan la agrupación, la casilla, la modalidad y la relevancia de la cabeza; la configuración propia de un miembro se conserva ignorada mientras pertenezca al conjunto. Una marca está en a lo sumo un conjunto y no hay cadenas (lo hace cumplir la API); VARIOS, OTROS y SIN MARCA no entran. Si se desactiva la cabeza, los miembros vuelven a contar como ellos mismos (con aviso) y al reactivarla el conjunto vuelve. M7 y M8 agregan **siempre** por `unidad_marca_id`, nunca por la agrupación del miembro.

**Por qué.** Javier, justificado el 2026-10-12: "algunas marcas, más allá de la agrupación por valor, requieren convertirse en un conjunto de marcas para ver el flujo". Esto sustituye en parte la decisión del 2026-10-11 de no agrupar marcas dentro de un nivel: aquella apuntaba a reducir la cola larga y esta agrupa por casa o licencia, a elección del planner. Lo que hace barata la excepción es que M5 sigue guardando la venta al detalle de marca, sin alias: el conjunto es un mapeo de lectura y armarlo, cambiarlo o deshacerlo nunca obliga a recargar un mes. Una cabeza que es una marca (y no una entidad aparte) evita duplicar agrupación, casilla, modalidad y nota, y no vuelve polimórfica la relevancia.

**Descartado.** Tabla `conjuntos_marca` aparte; alias que renombren al cargar; conjuntos anidados y una marca en varios conjuntos (si hiciera falta, sería por marca × GML, no por conjunto).

**Estado de la construcción (2026-10-13).** Construido en `0.8.4 · M2b`: pestaña Conjuntos, sugerencia de conjuntos por nombre (primera palabra común o similitud de 05b, solo lista, nunca se aplica sola), importador `MARCA, CONJUNTO` y columna opcional `CONJUNTO` en el de marcas. Falta que Javier entregue la lista real de conjuntos.

## 2026-10-12 · M2b: contrato para M7 y M8, y las sugerencias nunca se aplican solas (construido 2026-10-13)

**Decisión.** M7 y M8 consumen tres piezas en `src/lib/marcas/gml/`: `claveFlujo(hecho, config)`, que reparte cada hecho de M5 en una y solo una fila (partición completa y disjunta, evaluada siempre sobre la unidad de marca); `curvaUnidad`, que da la curva de una unidad; y la vista `marca_gml_especial_vigente`, con `GET /api/marcas/gml-especial/vigentes`. La venta de una marca relevante en los GML donde no lo es va a "otras de la agrupación"; las marcas al barrer quedan **fuera** de las unidades de planificación y tienen un flujo propio. Las sugerencias de marcas relevantes salen de la venta de M5 por una función SQL, son ayuda y se aplican solo cuando el planner las elige. Los importadores de nivel y de relevantes comparten `resolverGml` y nunca crean árbol; el de nivel deja que el archivo mande y el de relevantes no quita lo ausente.

**Por qué.** M7 y M8 no están construidos y definirlos sin este contrato los obligaría a reescribir la partición de la venta cada uno por su lado. Una sugerencia aplicada sola marcaría marcas sin que nadie lo decida.

**Descartado.** Un "resto de la marca" como tercer flujo (por ahora cae en "otras"); tope duro de cuatro relevantes por agrupación y GML (hoy es un aviso suave).

**Estado de la construcción (2026-10-13).** Construido en `0.8.4 · M2b`. Lo consumirá M7 (`docs/modulos/07-proyeccion-anual.md`).

## 2026-10-13 · M2b: las sugerencias de marcas relevantes usan una función SQL nueva, `sugerir_marcas_relevantes_v2` (migración `0012`)

**Decisión.** Se añade `sugerir_marcas_relevantes_v2` (migración `0012_sugerir_marcas_relevantes_v2.sql`) y la de `0010` queda en la base **sin uso**: no se elimina porque las migraciones no admiten `DROP`. La v2 aplica el orden, el tope por (nodo, agrupación) y la participación mínima dentro de SQL, y mide con la misma medida que ordena (`venta_soles` o `unidades`) sobre el total completo de la agrupación en el nodo. La `0012` se aplicó **a mano** en Vector2 el 2026-10-13, tras un reinicio del agente de datos.

**Por qué.** La QA midió que las sugerencias paginadas con `range` eran lentas: cada página re-ejecutaba la agregación completa de `venta_stock_vigente` (unas 400 mil filas, alrededor de 0,65 s) y con top 4 la función devolvía unas 11 mil filas, de 12 a 58 páginas, minutos en el compute Micro. Además, con `medida = unidades` el cliente recalculaba la participación sobre una cola ya recortada por soles, que daba un número inexacto. Cambiar el tipo de argumentos de la función existente con `create or replace` habría creado un overload ambiguo; un nombre nuevo no.

**Descartado.** Seguir paginando; recortar en el cliente; alterar la función de `0010`.

## 2026-10-13 · M2b: las vistas y la función nuevas son `security invoker` y se cierran a `anon` y `authenticated` con `revoke`

**Decisión.** `marcas_unidad`, `marca_gml_especial_vigente` y las funciones de sugerencias son `security invoker`, con `search_path` vacío, y la migración revoca el acceso de `public`, `anon` y `authenticated` y lo concede solo a `service_role`. Corrige dos detalles de la ficha: decía que las vistas no llevarían `revoke` (el criterio de `venta_stock_vigente` en `0007`) y que la función sería `security definer`.

**Por qué.** Por defecto Supabase deja `select` y `execute` abiertos a esos roles sobre lo nuevo de `public`. Con RLS sin políticas ya obtendrían cero filas (el criterio por el que `0007` no revocó nada sobre `venta_stock_vigente`), pero `0010` prefirió cerrar además el acceso directo; solo el backend las lee. `security invoker` evita que la función corra con privilegios de su dueño.

**Descartado.** Dejar los privilegios por defecto; `security definer` en la función.

## 2026-10-13 · Los controles de formulario compartidos no imponen ancho ni alto si quien los usa ya pide uno; la edición de Marcas y Tiendas va en diálogo

**Decisión.** `clasesControl` (`src/components/ui/form.tsx`) añade `w-full` y `h-10` solo si el `className` recibido no trae una clase de ancho ni de alto (con variantes como `md:w-1/2` permitidas). Test en `tests/ui.form-clases.test.ts`. Además, la edición de una marca y de una tienda pasó de la fila de la tabla a un diálogo que enfoca el primer campo al abrir (commit `fb168ad`, ya subido).

**Por qué.** En la QA de 02b el `Select` de nivel del Árbol, que pedía `w-44`, colapsaba la columna de líneas porque `w-full` ganaba: Tailwind ordena las utilidades del mismo grupo por nombre, no por el orden en `className`, así que dejar las dos clases hacía que el resultado dependiera del valor. El cambio a diálogo no altera ninguna regla de edición: solo cambia dónde se edita.

## 2026-10-13 · M5 0.8.3: la equivalencia inexistente o inactiva de un nodo vigente se envía a la GML sin equivalencia

**Decisión.** Decisión de Javier: "si la equivalencia no está creada porque es data antigua que no tiene la misma clasificación que la actual, se clasifica a la GML sin equivalencia". Si el nodo género-mundo-línea de la fila existe y es vigente pero su equivalencia no existe o está inactiva, la fila se carga en la equivalencia de nivel GML del nodo: primero la genérica activa, si no la equivalencia activa que se llama como la línea, y si no hay ninguna queda el error original (hoy 286 de 590 nodos tienen genérica, 403 tienen la igual a la línea y 117 ninguna de las dos). Precedencia: árbol exacto, mapeo explícito, envío a la GML, error. Solo `previsualizar` lo activa (`enviarAGml`, opt-in). No suma al porcentaje de errores ni bloquea el mes. El reporte lo muestra en el bloque "Equivalencias enviadas a la GML sin equivalencia", con un botón Asignar que crea un mapeo que gana al envío; `enviadas_a_gml` es una nota informativa.

**Por qué.** La data de 2023 en adelante trae equivalencias que ya no existen con la misma clasificación; mandar esos meses a "error" los bloquea por algo que no es un error de datos sino un cambio de árbol. Javier prefirió cargar la venta en el nivel GML a perderla o mapear una por una. El envío es opt-in porque los demás usos del resolutor (estado de un mapeo, alta e importación de mapeos, sugerencias) necesitan saber si el árbol resuelve sin fallback; con el envío siempre activo ningún mapeo se podría crear. Un mapeo activo cuyo destino ya no es vigente no deja pasar al envío: es una decisión rota que debe verse en rojo.

**Descartado.** Que el envío fuera el comportamiento por defecto del resolutor; enviar a la GML también cuando el nodo no existe o no es vigente (ahí la clasificación sí es desconocida).

**Estado de la construcción (2026-10-13).** Construido en `0.8.3 · M5`, sin migración. Complementa, sin cambiarla, la entrada del 2026-10-12 "M5b: el árbol manda; el mapeo solo entra cuando el árbol no resuelve".

## 2026-10-13 · M6: la temporada de la agrupación de estacionalidad es invierno, verano o toda temporada, y el Niño solo afecta a las de invierno (construido 2026-10-13)

**Decisión.** Javier: "en las agrupaciones de estacionalidad deberíamos marcar si es una estacionalidad de invierno, verano o toda temporada; las de invierno se afectan por el Niño". La temporada es la columna `agrupaciones_estacionalidad.temporada` (`invierno`, `verano`, `todo_el_ano`, por defecto `todo_el_ano`) y la fija el planner; el sistema solo sugiere la mayoritaria entre las líneas de sus equivalencias (`lineas.temporada` de M1). Un periodo atípico de alcance `invierno` solo aplica a agrupaciones de invierno. No vive en la agrupación de marca ni es una casilla booleana.

**Por qué.** Las curvas se calculan por agrupación de estacionalidad, así que ahí es donde se decide qué meses se descuentan; en la agrupación de marca no cambiaría la forma de ninguna curva. Las agrupaciones existentes nacen como "toda temporada" sin `UPDATE` porque clasificarlas sería inventar; Javier las marca desde la pantalla. Cierra la pregunta 6 de M3 y la 1 de M6.

**Descartado.** Casilla booleana `afectada_por_atipicos`; heredar la temporada de la línea; marcarlo en la agrupación de marca; un botón para aplicar la sugerida a todas (queda como pregunta 12 de M6, con valor por defecto "solo sugerencia").

**Estado de la construcción (2026-10-13).** Construido en `0.9.0 · M6` (migración `0011`): selector en M3, columna en el importador (`TEMPORADA`) y tabla editable en la pantalla de M6. El chip de temporada en las tarjetas del Mapa de M3 no se construyó.

## 2026-10-13 · M6: los periodos atípicos son un catálogo editable y también el dato que M7 lee; la premisa del Niño se mide, no se asume (construido 2026-10-13)

**Decisión.** Los meses atípicos (El Niño costero 2023 y 2026) viven en la tabla `periodos_atipicos` (rango de meses, motivo, alcance `invierno` o `todas`, sin seed), editable por el planner, y no en el código. Javier: "al momento de proyectar unidades sí sirve saber si el año fue Niño o no", así que el catálogo es el dato que M7 lee, por año y por agrupación, para saber si un año fue atípico y cuántos meses. El contrato estable es la función pura `claseDeAnio` (`normal` o `atipico`, con `meses_atipicos` y `completo`) y `GET /api/periodos-atipicos/anios`. La premisa de Javier, "el Niño cambia el volumen, no la forma de la curva", **se mide en el paso 2**: M6 comparará por agrupación de invierno la curva con y sin los años de Niño; el efecto sobre el volumen (`ratio_volumen`) se entrega a M7.

**Por qué.** Los meses del Niño los decide Javier (marzo a mayo de 2023 es una propuesta por confirmar y los de 2026 no están definidos) y cambian con cada evento. Un catálogo permite usarlos antes de que exista el cálculo y sustituye la columna `es_nino` por año de Vector-One, que obligaba a descartar años enteros. Medir la premisa en vez de asumirla convierte un riesgo (pocos años completos) en un dato por agrupación.

**Descartado.** Columna por año; meses fijos en el código; asumir sin medir que el Niño solo mueve el volumen.

**Estado de la construcción (2026-10-13).** El catálogo, `claseDeAnio` y `/anios` están construidos (`0.9.0 · M6`); la comparación de forma, `ratio_volumen` y el ajuste de volumen son del paso 2 y de M7. Las demás decisiones propuestas por la ficha de M6 (curva como participación del mes en el año, candidatas con backtesting, vista materializada, curva versionada) siguen como propuesta hasta construir el paso 2.

## 2026-10-13 · M6: el paso 1 se entrega recortado, sin `GET /api/curvas`, y con una migración parcial

**Decisión.** El paso 1 de M6 (`0.9.0`) entrega el mantenimiento (periodos atípicos y temporada) y deja fuera `GET /api/curvas`, la pestaña Corridas y el chip de temporada del Mapa. La pestaña Curvas se alimenta de `GET /api/agrupaciones-estacionalidad`, `GET /api/periodos-atipicos` y `/anios`; `GET /api/curvas` llega en el paso 2. La migración se parte: `0011` lleva solo la temporada y los periodos atípicos; la vista materializada, la función de refresco, las corridas y las curvas irán en `0013`.

**Por qué.** Sin corridas ni vista materializada, `GET /api/curvas` no tendría nada que resumir, y una vista materializada sin refrescar sería un objeto sin dueño. Partir la migración evita dejar en la base objetos sin uso mientras Javier solo mantiene el catálogo.

**Descartado.** Una sola migración con todo, que era lo que preveía la ficha original.

## 2026-10-13 · Renumeración final de migraciones y versiones (M2b y M6 paso 1 construidos)

**Decisión.** Numeración final: `0008` mapeo de combinaciones (`0.8.1 · M5`), `0009` ubicaciones ignoradas (`0.8.2 · M5`), regla de carga a la GML sin equivalencia (sin migración, `0.8.3 · M5`), `0010` M2b (`0.8.4 · M2b`), `0011` M6 paso 1 (`0.9.0 · M6`), `0012` sugerencias v2 de M2b (sin versión propia: se desplegó con `0.8.4`), `0013` M6 paso 2 (vista materializada, corridas y curvas; antes "`0012`", versión prevista `0.9.1 · M6`) y `0014` M7 (antes "`0012`", `0.10.0 · M7`). Las tres entregas `0.8.3`, `0.8.4` y `0.9.0` se despliegan juntas y el pie del menú en Railway muestra `0.9.0 · M6`. Las fichas 06 y 07 y PLAN se renumeraron en consecuencia.

**Por qué.** La `0012` que M6 y M7 reclamaban la tomó la función de sugerencias v2 al construir 02b, que no estaba prevista; el desfase de versiones viene de que la decisión de Javier sobre la regla de carga llegó el 2026-10-13, cuando 02b ya tenía reservada la `0.8.3`. Una migración numerada dos veces no se detecta hasta aplicarla, así que se corrigieron todos los documentos a la vez.

**Descartado.** Conservar `0012` para M6 y M7: chocaría con la función v2 ya construida.

## 2026-10-13 · M3: el importador masivo de agrupaciones solo crea; lo que ya existe no se actualiza (construido 2026-10-13)

**Decisión.** Javier pidió "una carga masiva" de agrupaciones de estacionalidad. El importador nuevo (`POST /api/agrupaciones-estacionalidad/importar`, columnas `NOMBRE`, `CODIGO`, `GENEROS`, `TEMPORADA`, `DESCRIPCION`, `ORDEN`) solo crea agrupaciones nuevas, activas y con al menos un género. Una que ya existe (mismo nombre normalizado, o mismo código derivado cuando el archivo no trae `CODIGO`) no se actualiza, no se reactiva y no cambia de géneros, temporada, descripción ni orden: su fila sale como informativa (`ya_existe`). Nunca asigna equivalencias, nunca crea géneros y nunca quita nada. Es un importador aparte del de Equivalencias, que no cambia.

**Por qué.** Es la misma regla que ya rige a los demás importadores (marcas, tiendas, conjuntos): una carga masiva no pisa lo que el planner ajustó en la pantalla, y reimportar el mismo archivo debe dar cero cambios. Un archivo que actualizara obligaría a decidir qué campo vacío borra y cuál conserva, y un error de Excel cambiaría géneros o temporadas de agrupaciones con equivalencias asignadas, con la regla de género (decisión del 2026-10-06) en medio. Como crear es la única operación, la previsualización puede mostrar todas las agrupaciones nuevas con sus géneros y detectar tipeos antes de aplicar. Un código repetido dentro del archivo se rechaza en lugar de desambiguarse con `_2` (como hace el importador de Equivalencias): aquí el archivo es la definición y un código duplicado casi siempre es un descuido.

**Descartado.** Actualizar las existentes (más riesgo que beneficio para la primera carga); ampliar los géneros de las existentes (ya descartado el 2026-10-06 para el importador de Equivalencias); reactivar las inactivas; desambiguar códigos con sufijo. Si Javier necesita una carga de actualización, será otra entrada con su propia regla.

**Estado de la construcción (2026-10-13).** Construido en `0.9.1 · M3`, sin migración. Escritura en tandas de 500 con `upsert … ignoreDuplicates` y compensación (borrar las agrupaciones de la tanda cuyo vínculo de géneros falló); sin transacción, y reimportar completa lo que faltó. No se probó contra Supabase real.

## 2026-10-13 · M3: el Excel de faltantes lleva las mismas seis columnas que el CSV, incluida `TEMPORADA`, y sale de la misma función (construido 2026-10-13)

**Decisión.** La pestaña Faltantes gana el botón "Descargar faltantes (Excel)", un `.xlsx` generado en el navegador (SheetJS cargado bajo demanda) con una hoja `ASIGNAR` y las columnas `GENERO, MUNDO, LINEA, EQUIVALENCIA, AGRUPACION, TEMPORADA`. El CSV, que tenía cinco columnas, pasa a las mismas seis. Los dos salen de `filasFaltantes`, respetan los mismos filtros y se pueden subir en Importar → Equivalencias, que acepta `TEMPORADA` como opcional desde `0.9.0`.

**Por qué.** Javier pidió un Excel para descargar las equivalencias sin asignación y completarlas; el CSV, que ya existía, obliga a abrirlo con la codificación y el separador correctos. Que sea el mismo contenido, de la misma función, garantiza que ninguno de los dos se desfase del formato del importador, y una prueba lo comprueba. `TEMPORADA` va vacía y opcional porque el mismo archivo que asigna puede fijar la temporada de las agrupaciones que cree.

**Descartado.** Un Excel con otras columnas o una hoja por género (se rompería la regla de que lo descargado se sube tal cual); generarlo en el servidor (el navegador ya tiene la lista plana y los filtros); reemplazar el CSV (se conserva: no depende de ninguna librería y ya lo usaban).

**Limitación.** El encabezado no sale en negrita: la edición comunitaria de SheetJS (0.18.5) no escribe estilos. Se compensa con anchos de columna ajustados al contenido; no justifica cambiar de librería.

## 2026-10-13 · La etiqueta `0.9.1` pasa a M3; el paso 2 de M6 se desplaza

**Decisión.** La entrega `0.9.1 · M3` (importador masivo de agrupaciones y Excel de faltantes) tomó la versión `0.9.1`, que el plan reservaba al paso 2 de M6 (curvas). Se registra el desplazamiento: el paso 2 de M6 llevará la siguiente etiqueta libre (previsiblemente `0.9.2 · M6`), a confirmar al construirlo; M7 sigue después. Las fichas de M6 y M7 todavía dicen `0.9.1` para el paso 2 y se corregirán al abrirlo.

**Por qué.** Mismo caso que la renumeración del 2026-10-13: la versión se asigna en el orden en que cierran las entregas, no en el que se planearon. Una mejora pequeña pedida por Javier no debía esperar al paso 2.

**Descartado.** Etiquetar esta entrega `0.9.0 · M3` (chocaría con la de M6 ya desplegada) o dejarla sin versión (el pie del menú es lo que Javier compara con Railway).

## 2026-10-14 · Equipo de agentes: `seguridad` y `arquitecto-revisor` siempre con opus, `arquitecto` siempre con fable

**Decisión.** Se suman dos agentes de solo lectura a los seis originales: `seguridad` (auditoría de guards, fuga entre roles, permisos y funciones de Supabase, secretos, importadores y XSS) y `arquitecto-revisor` (segunda opinión sobre las fichas del arquitecto: omisiones, contradicciones, casos borde, riesgos, contrastados con la base real). Los dos corren siempre con el modelo `opus`, fijado en el encabezado de su archivo y pasado además al lanzarlos con la herramienta Agent. El `arquitecto` corre siempre con `fable`, para toda especificación nueva y toda revisión de diseño, sin depender del modelo de la sesión. La regla vive en `CLAUDE.md`; aquí solo se registra. Ninguno de los tres modifica código ni fichas ajenas: el `arquitecto-revisor` entrega feedback y el `arquitecto` ajusta la ficha; `seguridad` reporta y `backend` o `datos` corrigen.

**Por qué.** Una ficha grande escrita por un solo agente arrastra sus propios supuestos; la revisión independiente de la tercera pasada de M6 encontró cosas que la ficha daba por buenas (el ruido entre años normales, la lectura no atómica del agregado, cifras que solo salen sobre tiendas comunes). Lo mismo con la seguridad: quien construye no es quien mejor la audita. Fijar el modelo evita que la calidad dependa de la sesión.

**Descartado.** Que el arquitecto revise su propia ficha; que `seguridad` corrija lo que encuentre (mezclaría auditar con construir y dejaría un cambio sin segunda mirada).

## 2026-10-14 · Seguridad: primera auditoría con opus, sin bloqueantes, y correcciones en `0.9.2`

**Decisión.** Antes de abrir los módulos grandes se corrió la primera auditoría del agente `seguridad`. Informe: **cuatro hallazgos importantes (I-1 a I-4), diez menores y ninguno bloqueante**. Las correcciones de código salieron en `0.9.2 · Seguridad`: topes de tamaño en importadores (celdas de 300 caracteres, 1 000 en notas y descripciones, `413` si el cuerpo supera 6 MB) y una lectura no cúbica del importador de agrupaciones; la venta esperada de la tienda (dato de planificación) llega nula al comprador; el destino `next` del login solo acepta rutas internas; desactivar o reactivar un usuario usa `ban_duration` de Auth, con Auth antes que el perfil y rollback, porque el `signOut` anterior no hacía nada; los errores de Auth ya no se devuelven crudos; cabeceras de seguridad y `Cache-Control: no-store` en la API; escape de fórmulas al exportar CSV; y un test global que exige que todo handler de `src/app/api/**` abra con `requireUser`, `requirePlanner` o `requireAdmin`. Los permisos de la base se corrigieron con la migración `0013` (entrada siguiente). El informe completo no está en el repo, y no se transcribe aquí; el detalle de lo corregido está en `docs/CHANGELOG.md` (`0.9.2`) y en los tests. El numeral I-n de cada hallazgo solo consta en comentarios de código y en el encabezado de la `0013` (I-2 e I-3 verificados).

**Por qué.** Una auditoría antes de que entren M6, M7 y M8 cuesta poco y evita que cada módulo nuevo herede un hueco. Entre los importantes estaban los permisos abiertos de `anon` y `authenticated` bajo el RLS (I-2, corregido con la `0013`) y la venta esperada de la tienda visible para el comprador (I-3); el `signOut` de desactivar usuarios que no cerraba nada y el importador de agrupaciones con lectura cúbica fueron de la misma tanda. Las correcciones menores salieron en la misma versión.

**Descartado.** Esperar a terminar M8 para auditar; dejar los menores para después.

**Pendiente (de Javier, no de código).** Rotar la clave del administrador y activar en Supabase Auth la protección contra contraseñas filtradas. Los pendientes menores de QA están en PLAN §7.

## 2026-10-14 · Seguridad: la migración `0013` quita a `anon` y `authenticated` todo privilegio sobre `public`

**Decisión.** `0013_endurecer_permisos.sql` (aplicada en Vector2 el 2026-10-14 con la aprobación de Javier) revoca todos los privilegios de `anon` y `authenticated` sobre tablas, vistas, secuencias y funciones de `public`, y también los privilegios por defecto del rol `postgres` (lo que se cree después), reafirma el acceso total de `service_role` y deja `perfiles.rol` con valor por defecto `comprador`. Es idempotente y no contiene `DROP`, `DELETE`, `TRUNCATE` ni `UPDATE`. Verificado: cero permisos de `anon` y `authenticated` en `public`, `service_role` conserva el acceso y las cifras quedaron intactas. Desde aquí, todo objeto nuevo (tabla, vista, función, vista materializada) se cierra con `revoke` a `public`, `anon` y `authenticated` y `grant` a `service_role`. La numeración de las migraciones siguientes se corrió: M11 usó la `0014`, M6 paso 2 la `0015` y la `0016`, M6 por agrupación la `0017` y M7 queda prevista para la `0018`.

**Por qué.** Hasta entonces solo el RLS (activo y sin políticas) impedía que la clave anon, que es pública, leyera o escribiera. Una tabla nueva sin `enable row level security` (ya pasó con una tabla de prueba de conexión) o una función nueva sin `revoke` habría quedado abierta. Con los permisos quitados, un olvido del RLS deja de ser un incidente: es defensa en profundidad bajo el modelo "RLS sin políticas y datos solo con `supabaseAdmin()`". La app no cambia, porque accede solo con `service_role`.

**Descartado.** Confiar solo en el RLS; revisar tabla por tabla a mano en cada migración (se olvida); tocar los privilegios por defecto de `supabase_admin`, que gestiona la plataforma.

## 2026-10-14 · M11: el reporte de agrupación GMLE es de solo lectura, sin migración, y el nodo repartido es "mixto" (construido `0.9.4`)

**Decisión.** Javier pidió "un reporte donde aparezca agrupación GMLE detallado, para poder revisarlo, como un módulo dentro del sistema". M11 es un módulo de **solo lectura**, sin tablas, vistas ni migración propias: el reporte se deriva en memoria del árbol, del nivel de planificación (02b) y de las agrupaciones (M3), con la función pura `armarReporteAgrupacionGmle` y una sola lectura `GET /api/reportes/agrupacion-gmle` con `requirePlanner` (el comprador no lo ve ni lo lee). Un nodo `GML` cuyas equivalencias caen en dos o más agrupaciones es **`mixta`**, no "la de su genérica" ni "la mayoritaria"; la agrupación mayoritaria se muestra al lado como ayuda y **la genérica no vota** (heredó la suya por mayoría y votaría por sí misma). Seis anomalías, avisos para revisar y no errores: sin agrupación, género no incluido, genérica discrepante, nodo GML mixto, línea partida y agrupación vacía. Ubicación: Maestros, debajo de Agrupaciones de estacionalidad; tres pestañas (Resumen, Detalle, Anomalías), filtros comunes, descargas CSV (con escape de fórmulas) y Excel.

**Por qué.** Tras asignar las equivalencias a las agrupaciones y crear 117 genéricas el 2026-10-14, no había dónde ver cómo quedó cada agrupación ni cruzarla con el nivel GML o GMLE, que decide si M7 lee el nodo como una unidad con curva mezclada o cada equivalencia por separado. Que el nodo repartido sea `mixta` refleja `curvaUnidad`: el nodo no tiene una agrupación sino una curva compuesta, y eso puede ser deliberado o un descuido, que es lo que Javier quiere revisar. Sin tablas porque las reglas de vigencia y de faltante de M3 viven en TypeScript y una vista SQL las duplicaría. `requirePlanner` y no `requireUser` porque es herramienta de revisión de la planificación y el comprador no tiene uso para ella.

**Descartado.** Una vista SQL o una tabla de resumen; tomar la agrupación de la genérica como la del nodo (circular); declarar error lo que es una decisión a revisar.

## 2026-10-14 · M11: el histograma de unidades por mes y año usa una función SQL y respeta los filtros del reporte (construido `0.9.5`)

**Decisión.** Al inicio de la pestaña Resumen se añade el histograma **Unidades vendidas por mes y año** (barras agrupadas, una por año, con tabla alternativa mes × año, totales y variación contra el año anterior solo donde ambos meses existen; los meses sin datos quedan vacíos, no en cero). Lo alimenta la función `public.unidades_mensuales(p_equivalencias uuid[] default null)` (migración `0014_unidades_mensuales.sql`, `security invoker`, `search_path` vacío, ejecutable solo por `service_role`), que agrega `venta_stock_vigente`, es decir solo cargas publicadas, y se llama por `POST /api/reportes/agrupacion-gmle/unidades-mensuales` (`requirePlanner`, hasta 5 000 ids de equivalencia; `[]` responde vacío sin consultar). Sin filtros suma toda la venta publicada; con filtros, las equivalencias que pasan.

**Por qué.** Lo pidió Javier para validar la data histórica ya cargada (45 meses, de enero de 2023 a septiembre de 2026) con una mirada. La agregación completa de `venta_stock_vigente` debe hacerse en SQL (decisión de M5), y un `POST` porque la lista de ids no cabe en la URL. La suma de soles se hace en céntimos y un dato ilegible da error claro en vez de un cero falso.

**Descartado.** Calcular en el navegador con la lista plana (cientos de miles de filas); un `GET` con ids en la URL; mostrar los meses sin datos como cero.

## 2026-10-14 · M6: la curva es la participación del mes en el año sobre la red comparable de cada año, por fechas y por datos

**Decisión.** Javier confirmó el 2026-10-14 que la lógica de Vector-One sirve hasta M6: todos los años superpuestos, participación medida sobre las mismas tiendas dentro de cada año (una tienda que abrió en 2025 no cuenta para 2024 ni antes) y una curva propuesta con lógica explicable. La **red comparable** de cada año se decide por las fechas de apertura y cierre de M4 y por los datos de M5 (la venta total de la tienda en el año), con `meses_tienda_nueva = 0`: una tienda abierta a fines de 2025 entra en la red de 2026 porque estuvo abierta sus doce meses, y una tienda cuya apertura se corrigió a mitad de 2023 queda fuera de 2023 por fechas. La concentración **se hace visible, no se corrige**: el peso de cada tienda por año va siempre a la vista, hay un aviso de tienda dominante (35 %) y la candidata `E` sirve de contraste. Esto corrige la primera pasada de la ficha, que fijaba 12 meses para tienda nueva.

**Por qué.** Una red que cambia de un año a otro desforma el reparto mensual; medirla solo con las tiendas que estuvieron todo el año compara lo comparable. Las fechas solas no bastan (una tienda con fecha de apertura equivocada contaminaría la red), por eso se cruzan con la venta real. Corregir la concentración sería decidir por Javier cuánto debe pesar una tienda; mostrarla le deja decidir.

**Descartado.** `meses_tienda_nueva = 12` (dejaba fuera a una tienda que ya tenía el año completo); ponderar o recortar la tienda mayor; una red única para todos los años.

## 2026-10-14 · M6: el Niño de 2023 y 2026 afecta el año completo a invierno y de septiembre a diciembre a verano

**Decisión.** Meses confirmados por Javier el 2026-10-14: para las agrupaciones de **invierno**, el año completo (2023 y 2026, este último en curso); para las de **verano**, de **septiembre a diciembre** de 2023 y de 2026. "Marzo a mayo de 2023" queda descartado. `periodos_atipicos` gana `temporadas text[]` (migración `0015`): un periodo aplica a una agrupación si la temporada de esta está en su conjunto; `alcance` queda como dato heredado. Un año con más de `max_meses_hueco` meses atípicos se trata como atípico completo: se mide su forma y nunca se imputa. Amplía la entrada del 2026-10-13 sobre la temporada ("el Niño solo afecta a las de invierno"): ahora también adelanta el verano. El periodo de verano queda **por medir primero**: si la forma sale estable y el ratio relativo es del orden del crecimiento normal, se desactiva con una fila (confirmación C3 pendiente de Javier, con valor por defecto "mantener y medir").

**Por qué.** Javier conoce el evento y sus meses; el catálogo editable evita meses fijos en el código y permite corregirlos. La evidencia disponible no mostraba todavía un arranque claramente anticipado del verano, por eso el periodo se mide antes de darlo por bueno.

**Descartado.** Un solo `alcance` por periodo (no distingue invierno de verano); declarar atípicos solo marzo a mayo; asumir sin medir que el verano se adelanta.

## 2026-10-14 · M6: el efecto del Niño se mide en volumen y en forma por separado, y el veredicto es relativo al ruido

**Decisión.** Cumpliendo la premisa de Javier ("el Niño cambia sobre todo el volumen, no la forma"), que se mide y no se asume, el efecto de un periodo atípico se mide en dos dimensiones. **Volumen**: ratio por temporada y año sobre tiendas comunes, con ratio de control (toda temporada del mismo año) y ratio relativo (temporada ÷ control), más el crecimiento entre años normales. **Forma**: EAT de la curva del año atípico frente a la referencia, comparado con el ruido entre años normales: `forma_cambia` solo si la diferencia supera `max(umbral_forma, ruido_normal)`, con `umbral_forma` de 3 puntos como piso. La recomendación sigue el mismo criterio: gana el promedio simple (`A`) salvo que otra candidata lo mejore en más de `max(0,05; 0,25 × ruido_normal)`, y el ruido se muestra siempre junto al EAT. Un año con todos sus meses atípicos no se imputa. El **factor de volumen para M7 es por temporada, calculado por M6 y editable en M7** (cierra la pregunta 14 de la ficha de M6; el valor editado vive en M7). Pendiente de confirmación de Javier (C1), construido como parámetros: `umbral_forma` y `margen_ruido`.

**Por qué.** Con dos años normales que difieren entre sí por decenas de puntos, un umbral fijo de 3 puntos declararía "la forma cambia" para todo, y un `argmin` sin margen con dos pliegues de backtesting elegiría ruido. Medir el volumen sobre tiendas comunes es lo que reproduce las cifras que Javier calculó a mano; en crudo, con todas las tiendas, no salen.

**Descartado.** Umbral fijo de 3 puntos; etiqueta de sustitución de temporada y `umbral_sustitucion` (de la segunda pasada); `argmin` sin margen; un factor por agrupación en lugar de por temporada (las agrupaciones pequeñas no dan base estable).

## 2026-10-14 · M6: agrupaciones con pocos años o pocos datos usan la curva de su temporada

**Decisión.** Un año con menos de 120 unidades en la agrupación (`escaso`) no entra en el ajuste; si quedan menos de dos años útiles, la agrupación toma la **curva de su temporada** (candidata `T`, prestada), que sustituye a la antigua candidata por género. El año en curso nunca ajusta una curva: solo valida de forma parcial. Aviso `cambio_volumen_extremo` en saltos de volumen anormales. Confirmación pendiente de Javier (C2), construida con valor por defecto: parámetros `min_unidades_ano` y `umbral_cambio_volumen`.

**Por qué.** Hay agrupaciones con años de pocos cientos de unidades y meses en cero, cuya curva propia sería ruido. Prestar la de la temporada es más honesto que inventar una forma, y la agrupación queda marcada como prestada. El cambio de la candidata por género a la de temporada fue propuesta del `arquitecto-revisor` en la tercera pasada: la temporada es lo que decide qué meses afecta el Niño.

**Descartado.** Calcular igual con años de pocas unidades; prestar la curva del género; excluir la agrupación del cálculo.

## 2026-10-14 · M6: el modelo propone y el planner aprueba una curva por agrupación; no hay aprobación en bloque

**Decisión.** Javier, 2026-10-14: no hay aprobación en bloque. Cada curva se aprueba desde el detalle de su agrupación, después de ver todos los años, la tabla de candidatas y el efecto del Niño, y queda versionada con quién y cuándo. El hito de M6 es "las 15 agrupaciones aprobadas una por una". Retira de la ficha el botón "aprobar recomendadas en bloque" de la segunda pasada.

**Por qué.** Una curva decide cuánto se planifica de una agrupación entera; aprobarla sin mirarla traslada el riesgo a la compra. Con 15 agrupaciones el costo de revisar una por una es asumible.

**Descartado.** Aprobación en bloque de las recomendadas, incluso con "revisar después".

## 2026-10-14 · M6: las curvas son un artefacto vivo, con versión y obsolescencia por motivo

**Decisión.** Requisito de Javier el 2026-10-14: "las curvas no quedan escritas en piedra; una tienda nueva puede modificarlas". Cada curva se versiona y guarda las huellas de la composición de la agrupación, de la red de tiendas y de las cargas con que se calculó. Cuando algo cambia (una tienda entra o sale de la red, cambia la composición, hay una carga nueva, cambia un periodo atípico o la temporada), la pantalla marca la curva como **obsoleta con el motivo nombrado** y ofrece recalcular; el detalle compara la curva vigente con la propuesta antes de aprobar. M7 guarda la versión de curva que usó y avisa "la curva cambió" sin tocar los totales anuales ya decididos, solo su reparto mensual. Hay además un calendario de revisión natural: el cierre de cada año y el primer año completo de una tienda nueva.

**Por qué.** Una curva calculada una vez y olvidada deja de describir la red en cuanto abre o cierra una tienda. Invalidarla en silencio sería peor que dejarla: nadie sabría por qué cambió una proyección. Con huellas, la obsolescencia es un hecho verificable.

**Descartado.** Invalidar curvas solas; recalcular y reemplazar automáticamente; curvas fijas por año.

## 2026-10-14 · M6: lectura atómica del agregado y corrida de referencia (construidas en `0.9.6`, sustituidas al día siguiente)

**Decisión.** Para el paso 2 se decidió leer el agregado de venta con una función `jsonb` (`0016`) que refresca la vista materializada de la `0015` y devuelve la agrupación × tienda × mes bajo un candado de aviso (`409 calculo_en_curso`), sin paginar la vista, y marcar una corrida como **corrida de referencia** (`referencia` en `corridas_estacionalidad`), de donde salían la pestaña Años Niño, `/anios` y el factor de volumen para M7. Se construyó y desplegó en `0.9.6 · M6` el 2026-10-15, a pedido de Javier para probarlo en navegador con Cowork mientras QA terminaba su revisión independiente.

**Por qué.** Paginar la vista materializada eran 86 páginas, no era atómico y un refresco concurrente podía bloquearla; un `setof` se corta en 1 000 filas. La corrida de referencia daba una fuente única para M7.

**Descartado.** Paginar con `leerTodo`; leer la vista fuera de `calcular`.

**Estado (2026-10-15).** Esta entrada queda **sustituida** por el flujo por agrupación de la `0.9.7`; ver "M6: la lectura atómica del agregado y la corrida de referencia quedan sustituidas por el flujo por agrupación".

## 2026-10-14 · M7 vuelve a borrador: de M7 en adelante se diseña casi desde cero

**Decisión.** Javier: "hasta M6 sirvió Vector-One; de M7 en adelante hay que diseñar casi desde cero". El borrador del 2026-10-13 (escenarios con ventana base móvil, crecimiento por unidad y factor de tiendas, inspirado en Vector-One) deja de regir. De él se conservan solo las respuestas del dueño y los contratos que M6, 02b y M5 ya ofrecen. El rediseño se especifica el 2026-10-15 (ver las entradas M7 de esa fecha).

**Por qué.** Las reglas de proyección de Vector-One no reflejan cómo planifica hoy Javier (unidades anuales por línea, mismas tiendas por año, aperturas aparte); heredar su lógica habría obligado a deshacerla.

**Descartado.** Ajustar el borrador antiguo con parches.

## 2026-10-15 · M6: la unidad de trabajo es una agrupación de estacionalidad

**Decisión.** Javier, tras probar la `0.9.6`: "se tiene que trabajar agrupación de estacionalidad una por una" y "tener una vista de la curva que definimos aprobada y las de los últimos años, así como la que genera el sistema en automático". La pantalla lista las agrupaciones con su estado y se trabaja una a la vez: en el mismo gráfico y la misma tabla, la curva aprobada vigente, la de cada año y la propuesta del sistema, con la diferencia mes a mes. Especificado en `docs/modulos/06b-curvas-trabajo-por-agrupacion.md` (revisado por el `arquitecto-revisor` el mismo día); migración `0017` ya aplicada y versión `0.9.7 · M6` **en construcción, no desplegada**. La lógica estadística de la ficha 06 se conserva tal cual.

**Por qué.** La `0.9.6` construyó el motor completo y lo expuso con una corrida global; Javier describió otra manera de trabajar, la de revisar una agrupación a la vez con todo a la vista. Reordenar la pantalla alrededor de eso reutiliza casi todo lo construido.

**Descartado.** La corrida global con tabla de propuestas (construida en `0.9.6` y sustituida).

## 2026-10-15 · M6: el cálculo es a demanda y no se guarda; se guarda la foto de cada aprobación

**Decisión.** Un cálculo es la ejecución determinista del modelo sobre **una** agrupación; dura milisegundos y no se guarda. Lo que se guarda es la **foto de aprobación**: una fila de `corridas_estacionalidad` con `agrupacion_estacionalidad_id` (columna nueva de la `0017`; nula = corrida global heredada de `0.9.6`), con los parámetros, el resultado de esa agrupación, la red comparable y el resumen con las huellas; la curva vigente apunta a ella, de modo que el contrato con M7 no cambia. La lectura de venta pasa a una función `jsonb` filtrada, `venta_estacionalidad_agrupacion(p_agrupacion_id)`, que sustituye a la vista materializada y al candado (medida de 0,6 a 1,5 s).

**Por qué.** Calcular es barato y reproducible; guardar cada cálculo visto llenaría la base de resultados que nadie aprobó. La foto da la trazabilidad que importa: con qué datos y parámetros se aprobó cada versión.

**Descartado.** Guardar cada cálculo visto; una tabla nueva de fotos; seguir refrescando la vista materializada.

## 2026-10-15 · M6: antes de calcular se comprueban los prerrequisitos de la agrupación y se bloquea con motivo

**Decisión.** Una agrupación no se calcula si falta lo imprescindible: sin periodos atípicos para su temporada (invierno o verano), tienda con venta y sin fecha de apertura, ningún año completo, sin venta o sin equivalencias. El planner puede levantar el primero con la casilla "Confirmo que esta temporada no tiene años atípicos", que queda en la foto. Una agrupación de toda temporada solo avisa ("sigue en Toda temporada") hasta su primera aprobación. La pantalla muestra el motivo con el enlace para arreglarlo.

**Por qué.** La `0.9.6` permitió calcular con el catálogo de periodos vacío, sin que nada lo señalara. Bloquear con motivo convierte un descuido silencioso en una acción visible; la casilla evita frenar a quien sabe que esa temporada no tuvo Niño.

**Descartado.** Calcular siempre y solo avisar; bloquear también a toda temporada.

## 2026-10-15 · M6: la aprobación lleva la huella del cálculo que el planner vio

**Decisión.** `PUT /api/curvas/agrupaciones/[id]` envía la huella del cálculo (`huella_calculo`), la versión vigente que el planner vio (`version_vigente`) y los parámetros con `hasta_periodo` explícito. El servidor recalcula y rechaza con `409 datos_cambiados` si la entrada ya no es la misma y con `409 vigente_cambiada` si otro usuario aprobó o retiró mientras tanto; con la misma candidata y la misma huella que la vigente responde `409 sin_cambio`.

**Por qué.** Entre abrir una agrupación y aprobarla pueden pasar minutos en los que se carga un mes o se mueve una tienda; aprobar una curva que ya no corresponde a los datos es justo el error que las curvas vivas quieren evitar. Con dos usuarios la huella y la versión vigente evitan pisarse.

**Descartado.** Aprobar por `corrida_id` (apunta a un cálculo que ya no se guarda).

## 2026-10-15 · M6: el estado de la lista se deriva de las huellas, sin corrida de referencia

**Decisión.** El estado de cada agrupación sale de la curva vigente y las huellas, sin leer una corrida: `sin_curva`, `al_dia`, `al_dia_distinta` (se aprobó una candidata distinta de la recomendada) y `obsoleta` (con motivo), más `inactiva_con_curva`. Como el modelo es determinista, si nada de lo que cubre la huella cambió, la propuesta de hoy es la de la foto; si algo cambió, la curva es obsoleta por definición. **"Comparar con el sistema"** calcula a demanda la propuesta de hoy y muestra la diferencia sin escribir nada. Avisos que no cambian el estado: `datos_posteriores` (un mes publicado después del `hasta` de la curva) y `modelo_anterior` (la foto se hizo con otra versión del modelo).

**Por qué.** No hace falta una corrida global ni guardar propuestas para saber si una curva sigue vigente. Separar "obsoleta" de "hay datos posteriores" evita marcar obsoleta una curva que el planner decidió detener en un mes.

**Descartado.** Una corrida de referencia; recalcular automáticamente al cambiar los datos.

## 2026-10-15 · M6: el factor de volumen del Niño para M7 se calcula a demanda por temporada

**Decisión.** El factor por temporada se calcula a demanda con la misma función SQL sin agrupación (`GET /api/periodos-atipicos/anios?temporada=&con_volumen=1`, y la pestaña Años Niño); M7 guarda el valor que usó, editable allí. `corridas_estacionalidad.referencia` y la vista materializada quedan **sin uso desde `0.9.7`**, documentadas con `comment on` y nunca borradas.

**Por qué.** Sin corrida de referencia, el factor deja de depender de qué corrida marcó alguien y se calcula siempre sobre los datos de hoy. Las migraciones no admiten `DROP`, así que lo que no se usa se documenta.

**Descartado.** Borrar objetos en una migración; mantener la corrida de referencia solo para el factor.

## 2026-10-15 · M6: los parámetros son por agrupación, y los de la última aprobación son el punto de partida

**Decisión.** Los parámetros del cálculo pertenecen a la agrupación, incluidos dos nuevos: `anios_excluidos` (el año queda descartado con motivo `excluido_manual`, fuera del ajuste, y sigue contando para el volumen) y `tiendas_excluidas` (la tienda sale de la red de todos los años con motivo `excluida_manual`; es parámetro, no maestro). Al reabrir una agrupación se parte de los parámetros de su última aprobación, con "Restablecer" a la vista, para que comparar con la vigente sea honesto. La primera entrega del panel edita años, tratamiento del Niño, tiendas y "Calcular hasta".

**Por qué.** Lo que es sensato para una agrupación de invierno no lo es para una de toda temporada, y una tienda que distorsiona una curva puede ser normal en otra.

**Descartado.** Parámetros globales; excluir tiendas como dato del maestro de M4.

## 2026-10-15 · M6: los hallazgos de QA de la `0.9.6` son requisitos del rediseño

**Decisión.** Siete hallazgos del informe de QA (sin bloqueantes) pasan a requisitos de la `0.9.7`: todos los años con red se dibujan (cada serie usa `participacion_real ?? participacion`; los años descartados o excluidos van en gris, los imputados punteados, el en curso discontinuo, y un año desaparece solo si no tiene red o volumen, y entonces la tabla lo lista con su motivo); el ruido entre años normales se calcula a nivel de agrupación y se muestra siempre junto al EAT; `carga_nueva` solo mira los meses hasta el `hasta` de la curva y reaprobar la limpia; una sola definición de "sin venta"; la agrupación abierta va en la URL (`?agrupacion=<id>`); las cifras de texto del servidor y de la pantalla usan el mismo formateador `es-PE`; y la lista lee solo `parametros`, `red_comparable` y `resumen` de las fotos.

**Por qué.** Eran incoherencias reales (un año descartado desaparecía del gráfico; recalcular y aprobar no limpiaba una curva obsoleta por un mes posterior; la coma decimal del servidor y el punto de la pantalla) y el rediseño ya reabría esos módulos.

**Descartado.** Un parche aparte sobre la `0.9.6`.

## 2026-10-15 · M6: la huella cubre también a las otras agrupaciones de la temporada y la versión del modelo

**Decisión.** Javier aceptó el informe del `arquitecto-revisor`. La huella de temporada (`huella_temporada`: tríos id, temporada y composición de las agrupaciones activas de la temporada y de toda temporada) y la constante `VERSION_MODELO` entran en la huella de cálculo y en la foto. Una curva **prestada** (`T`) se marca obsoleta (`temporada_recompuesta`) cuando cambia la composición o la temporada de cualquiera de las otras agrupaciones de su temporada; una curva propia solo recibe un aviso. Una foto con un modelo anterior avisa (`modelo_anterior`), no es obsoleta.

**Por qué.** La curva `T` y el control de toda temporada salen de las otras agrupaciones: sin esto, mover una equivalencia entre dos agrupaciones cambiaba curvas ajenas sin dejar rastro. Subir de versión el modelo sin rastro en las fotos haría que "al día" mintiera.

**Descartado.** Dejar `T` fuera de la obsolescencia; subir el modelo sin marcarlo en las fotos.

## 2026-10-15 · M6: `hasta_periodo` nunca se hereda y la nota se exige en tres casos

**Decisión.** Cada apertura de una agrupación arranca con `hasta_periodo` en el último mes publicado y terminado en Lima; nunca se hereda de la aprobación anterior (la cabecera dice "la vigente usó datos hasta X"). El `PUT` lleva el `hasta` explícito y la foto guarda `hasta_fue_por_defecto`: si es falso, los meses posteriores son siempre aviso `datos_posteriores`. La **nota** (un solo campo "Nota / motivo") es obligatoria (`409 nota_requerida`) al aprobar una candidata distinta de la recomendada, al excluir años o tiendas a mano y con tratamiento del Niño distinto de `auto`.

**Por qué.** Heredar el `hasta` dejaría curvas detenidas en un mes viejo sin que nadie lo notara. La nota convierte una desviación de lo que el sistema propone en un motivo escrito que se ve en la lista y en Versiones.

**Descartado.** Heredar el `hasta`; nota opcional.

## 2026-10-15 · M6: la lectura de venta se cachea en memoria por huella y la foto se basta sin `resultado`

**Decisión.** La salida de `venta_estacionalidad_agrupacion(id)` (que devuelve también `cargas`, para que la huella y los datos salgan del mismo estado) se guarda en memoria del proceso con clave de tres huellas (cargas, composición, temporada), 120 s de vida y a lo sumo 20 entradas, de modo que mover un parámetro tarda milisegundos. La lista y la obsolescencia leen solo `parametros`, `red_comparable` y `resumen` de la foto; `resultado` se lee únicamente en "Ver foto". La caché nunca devuelve un estado distinto del que su huella describe.

**Por qué.** Cada recálculo al mover un parámetro no debería repetir la lectura de venta; y la lista nunca debe deserializar 40 KB por fila.

**Descartado.** Recalcular en el navegador (habría que enviar la venta y llevar el modelo en el bundle); leer `resultado` en la lista.

## 2026-10-15 · M6: el alcance de la `0.9.7` se recorta

**Decisión.** Javier, para recortar alcance: el botón en bloque "Comparar las obsoletas con el sistema", la temporada editable en línea en la lista y la edición en pantalla de los umbrales avanzados pasan a una **segunda entrega**; el esquema, la foto y el modelo ya los aceptan. "Comparar con el sistema" queda por fila.

**Por qué.** Eran comodidades, no requisitos del flujo por agrupación, y retrasaban el momento en que Javier puede aprobar curvas.

**Descartado.** Entregarlo todo en una versión.

## 2026-10-15 · M6: la lectura atómica del agregado y la corrida de referencia quedan sustituidas por el flujo por agrupación

**Decisión.** La `0.9.7` sustituye dos decisiones del 2026-10-14: "M6: lectura atómica del agregado y corrida de referencia (construidas en `0.9.6`)", y con ella la lectura con candado `409 calculo_en_curso` y la marca `referencia`. Sin corrida global no hay nada que refrescar ni que marcar: la lectura es una función filtrada y la foto es la de cada aprobación. Se retiran `POST /api/curvas/calcular`, `GET /api/curvas/corridas`, `GET` y `PATCH /api/curvas/corridas/[id]` y los componentes de la tarjeta Calcular y del selector de corridas; nada se borra de la base (la vista materializada, sus funciones de refresco y `referencia` quedan sin uso). Numeración: `0017` para esta entrega; M7 queda prevista para la `0018` y pasaría a la `0019` si M6 usara la `0018` para una variante de la función sobre la vista materializada (solo si la medición lo exigiera).

**Por qué.** El candado y la referencia resolvían problemas de la corrida global; al desaparecer esta, mantenerlos sería código sin dueño.

**Descartado.** Conservar las dos piezas "por si acaso" (el mismo criterio con el que se descartaron `tallas` y `equivalencia_marca`).

## 2026-10-15 · M7: se rediseña como proyección de unidades anuales del año en curso y del siguiente, por GML × agrupación de marca (en revisión, sin construir)

**Decisión.** Javier el 2026-10-14 y 15: el objetivo es el **año en curso y el año siguiente completos, en unidades anuales, sin horizonte móvil de meses**, y el volumen se decide por **GML × agrupación de marca** (en un nodo abierto a GMLE, por equivalencia × agrupación de marca). Marcas relevantes, "otras" y marcas al barrer son desglose dentro de la fila, no el nivel de decisión; la fila incluye toda la venta de su GML y agrupación de marca, de modo que cuadra con la venta real. Nada se aprueba en bloque y la proyección cerrada (una sola por año) es el único insumo de volumen de M8. Especificada en `docs/modulos/07-proyeccion-anual.md`; **en revisión por el `arquitecto-revisor`, sin construir y pendiente de aprobación**: migración prevista `0018` y versión `0.10.0 · M7`, después de `0.9.7 · M6`. Seis decisiones quedan por confirmar con Javier (sección 14 de la ficha), con valor recomendado.

**Por qué.** Es como planifica Javier: por línea, en unidades, con el cierre del año en curso y el año siguiente. Una ventana de meses móvil mezcla dos años en una cifra que nadie decide. El desglose por marca importa, pero decidir marca por marca multiplicaría las decisiones sin cambiar el volumen que se compra por agrupación.

**Descartado.** Escenarios con ventana base móvil, crecimiento por unidad y factor de tiendas (borrador del 2026-10-13); horizonte de dieciocho meses; filas por `claveFlujo` × talla como nivel de decisión.

## 2026-10-15 · M7: "mismas tiendas" se define por año proyectado, con aperturas y cierres en bloques aparte

**Decisión.** Para proyectar el año `Y`, las **mismas tiendas** son las abiertas los doce meses de `Y−1`, con la lógica de red comparable de M6 por fechas de apertura y cierre. Una tienda abierta en noviembre de `Y−1` va aparte como tienda nueva en `Y` y **ya entra** en mismas tiendas en `Y+1`, porque estuvo abierta todo `Y`; una que abre a mitad de `Y` se ve separada en `Y+1` y entra recién en `Y+2`. Las **tiendas nuevas** y los **cierres** son bloques aparte, distintos para `Y` y para `Y+1`; el CD, las desactivadas y las sin apertura quedan fuera. El conjunto cambia con el año y la matriz muestra su composición con un desplegable de las tiendas de cada bloque. Una tienda abierta en el año en curso tiene venta real parcial más la proyección del resto. Cierre como bloque aparte (y no una fracción restada dentro de las mismas tiendas) es la recomendación a confirmar por Javier.

**Por qué.** Es la definición del propio Javier y es la misma lógica de comparabilidad de M6, así que una tienda nueva no infla el crecimiento de un año que no vivió completo. Separar los bloques hace legible qué parte del total viene de la red madura y cuál de aperturas.

**Descartado.** Una base única para los dos años; un factor de red por unidad (borrador del 2026-10-13).

## 2026-10-15 · M7: el cierre del año en curso es vendido ÷ avance de la curva, y el año siguiente es la base normalizada por el crecimiento del planner

**Decisión.** **Cierre por avance de curva.** Javier: para proyectar el resto del año hay que calcular el avance de las ventas entre el avance de la estacionalidad de la línea. Total propuesto = unidades vendidas del año en curso (mismas tiendas) ÷ acumulado de la curva de la agrupación hasta el último mes cerrado; el resto se reparte por los meses con la curva. Con el año Niño normalizado por el factor de volumen de la temporada (de M6, editable): en invierno, con el año completo atípico, el factor se cancela; en verano afecta de septiembre a diciembre. Con avance de curva menor de 0,30 se calcula igual con aviso. **Año siguiente.** La base es el cierre vigente del año en curso de las mismas tiendas del año siguiente, normalizado por el factor del Niño, por el **crecimiento de unidades que escribe el planner**, repartido con la curva (la recomendación a confirmar es el cierre vigente y no los últimos doce meses reales, para que una decisión del año en curso arrastre al siguiente y no haya dos bases).

**Por qué.** Es el método que Javier describió. El avance de la curva traslada a unidades lo que ya se vendió y respeta la estacionalidad de la línea; la normalización evita que un año Niño sobreestime o subestime el total.

**Descartado.** Últimos doce meses como base; tendencia aplicada sola; crecimiento automático sin intervención del planner.

## 2026-10-15 · M7: las tiendas nuevas se proyectan por venta esperada y por la composición de una tienda de referencia

**Decisión.** Javier: el volumen de una tienda nueva se define por su venta esperada (`tiendas.venta_esperada_promedio`, de M4) y **cada tienda puede tener una tienda de referencia**, aquella a cuya composición de venta (mezcla por GML, agrupación de marca y género) debe parecerse; una tienda nueva no debe heredar la composición promedio de la red cuando hay una que se le parece más (por ejemplo, una tienda muy cargada hacia un género). Sin referente, la composición de las mismas tiendas. Columna nueva `tiendas.tienda_referencia_id` en M4 (`on delete set null`, distinta de la propia tienda, sin cadenas: la composición sale siempre de los hechos propios del referente), con `Select` en la edición de la tienda y columna `TIENDA_REFERENCIA` opcional en el importador. Con una rampa de maduración editable (por defecto 70, 85 y 100 %, a confirmar) y la curva de M6.

**Por qué.** La composición de una tienda nueva cambia qué línea y qué agrupación de marca le toca vender; el promedio de la red esconde esa diferencia. La columna es un atributo de la tienda con un solo valor.

**Descartado.** Composición promedio de la red por defecto cuando hay referente; una tabla aparte de referentes.

## 2026-10-15 · M7: tres partes (por línea, matriz, mensual de solo lectura), decisión fila a fila y Excel en el navegador

**Decisión.** La pantalla tiene tres partes. **Parte 1, análisis por línea**: filtro de género, mundo y línea; gráfico y tabla del histórico de unidades por año; propuesta con su explicación; decisión del planner por fila y año (Aceptar o cifra manual con nota, que sobrevive a cualquier recálculo). **Parte 2, matriz**: una fila por género · mundo · línea con venta a la fecha, mismas tiendas, tiendas nuevas y año siguiente, totales por mundo, género y compañía y composición de cada bloque de tiendas; con filtros y **exportación a Excel** que respeta los filtros, generada en el navegador con SheetJS cargado bajo demanda (patrón de M11), solo para admin y planner. **Parte 3, vista mensual**, solo lectura: meses reales y proyectados distinguidos, los mismos filtros y exportación a Excel, sin edición; es **el contrato de datos de M8**, por género · mundo · línea · agrupación de marca · mes, con bloque de tiendas y origen del dato. Nada se aprueba en bloque; la cola larga (propuestas menores de 24 unidades al año, umbral editable) se cierra con la propuesta, a confirmar por Javier. Toda la API de M7, lecturas incluidas, es `requirePlanner`.

**Por qué.** El planner trabaja una línea a la vez y luego mira la matriz para ver el total; la mensual existe para que M8 no tenga que repartir nada. Excel en el navegador porque el navegador ya tiene la lista y los filtros.

**Descartado.** Rutas de descarga en el servidor; que M8 reparta el total anual; aceptar propuestas en bloque; edición en la vista mensual.

## 2026-10-15 · M7: los patrones mensuales son siempre las curvas de M6, versionadas, y el factor del Niño vive fuera de la proyección

**Decisión.** M7 nunca calcula ni guarda una curva propia: aplica la vigente de M6, o la mezcla `curvaUnidad` de un GML (pesos por unidades de cada equivalencia), también en tiendas nuevas (multiplicada por la rampa) y cierres (por la fracción abierta). Cada registro guarda la versión con que se repartió; si después se aprueba otra, M7 avisa "la curva cambió" y ofrece recalcular el reparto con su impacto, **sin cambiar un total ya decidido**. El factor del Niño por temporada lo calcula M6 a demanda y M7 lo guarda en `factores_volumen_atipico` (calculado y editable, único por año y temporada), fuera de la proyección: es un hecho sobre el histórico, no un supuesto de un escenario; cada proyección guarda los factores que aplicó. Cierra la pregunta 14 de la ficha de M6. La venta se lee con una función `jsonb` (`venta_proyeccion`) en tandas de nodos, sin vista materializada, porque M6 abandonó la suya por el refresco y el candado.

**Por qué.** Dos fuentes de curva darían dos respuestas sobre la misma estacionalidad. Separar el total (decisión de Javier) del reparto (curva) permite que una curva nueva mueva los meses sin deshacer lo decidido.

**Descartado.** Curvas propias de M7; una vista materializada de flujo; leer cientos de miles de filas con `leerTodo`.

## 2026-10-16 · El `arquitecto` pasa de `fable` a `opus`

**Decisión.** Javier cambia el modelo del agente `arquitecto`: ya no corre con `fable`, corre siempre con `opus` (fijado en `model` de `.claude/agents/arquitecto.md` y pasado además `model: "opus"` al lanzarlo con la herramienta Agent). La regla vive en `CLAUDE.md`. Las fichas ya escritas con `fable` no se reescriben.

**Consecuencia a tener presente.** `arquitecto`, `arquitecto-revisor` y `seguridad` corren ahora con el mismo modelo; la independencia del revisor viene de que no escribió la ficha y de que contrasta con la base real en solo lectura, no de otro modelo.

**Descartado.** Mantener `fable` solo para fichas grandes: Javier prefirió un solo modelo para el arquitecto.

## 2026-10-16 · La auditoría de `seguridad` pasa de `opus` a `sonnet`

**Decisión.** Javier cambia el modelo del agente `seguridad`: corre siempre con `sonnet` (fijado en `model` de `.claude/agents/seguridad.md` y pasado además `model: "sonnet"` al lanzarlo con la herramienta Agent). La regla vive en `CLAUDE.md`. Sigue siendo de solo lectura: reporta y `backend` o `datos` corrigen. Una auditoría lanzada antes de este cambio con `opus` se deja terminar.

**Consecuencia a tener presente.** `arquitecto` y `arquitecto-revisor` quedan con `opus` y `seguridad` con `sonnet`; si una auditoría de un módulo grande o de auth parece superficial, se puede pedir una segunda pasada con `opus` solo para ese caso.

**Descartado.** Mantener `opus` para toda auditoría.


## 2026-10-16 · M7 (07b): la apertura se decide también desde Por línea, «solo se mueve lo modificado» y marcas con 3 + Otras

**Decisión.** Javier decide cinco cosas sobre la mejora `0.10.7 · M7` (ficha `docs/modulos/07b-apertura-en-la-linea.md`):

1. **La apertura es editable desde el detalle de la línea.** La tabla de Por línea muestra, después de las filas base, una sección por tienda nueva y año con una fila por agrupación de marca, con el mismo campo y ✓ que las demás. Aceptar con ✓ en una fila de tienda **la fija** (`origen = manual`), de modo que sobrevive a Recalcular.
2. **«Solo se mueve lo modificado».** Al fijar una fila de una tienda con total decidido `D`, el total de la tienda pasa a `D' = max(D + Δ, Σ fijadas)` y las demás filas no se tocan; sin `D`, solo se fija la fila. Es el único comportamiento: no hay pregunta ni modal. Lo mismo vale al fijar una fila desde la tarjeta de Tiendas nuevas, que además muestra la suma de filas, las filas fijadas y el botón «Usar la suma de filas».
3. **Marcas: las 3 de más peso más «Otras», con su % real.** El gráfico y el reparto de la apertura suman 100 % sin reescalar. Es solo dato: no se decide ni se guarda por marca.
4. **Orden de las agrupaciones de marca: PREMIUM → ULTRA LOW**, el de `agrupaciones_marca.orden` del catálogo, en la tabla, las secciones de apertura y el gráfico de marcas.
5. **El gráfico anual incluye a las tiendas nuevas** (aperturas y nuevas del año anterior): la barra, el «Total línea» del pie de la tabla y la columna de aperturas de la Matriz dan la misma cifra.

**Por qué.** El planner trabaja una línea a la vez y la apertura era una frase que solo se movía entre ~400 filas de la tienda. Preguntar «mantener o subir el total» en cada edición era fricción: lo que el planner modifica es lo que cambia, y lo demás queda como estaba (el costo es que el total de la tienda deja de ser una cifra «redonda» si se edita por filas; por eso la tarjeta muestra la suma de filas y ofrece usarla). Con 3 marcas más «Otras» el reparto es lo que realmente vendió la agrupación; reescalar solo las 3 inventaría una tienda que vende únicamente esas marcas.

**Descartado.** Preguntar cada vez «mantener el total / subir el total» (la ficha original del arquitecto, con `ajuste_tienda`, `Modal` y `409 excede_total_tienda`); mantener el total de la tienda y absorber el cambio en las demás filas; mostrar solo las 3 marcas reescaladas a 100 %; una migración para guardar la composición por marca de las filas de tienda (`participaciones.por_marca` de la fila base ya la trae).

**Consecuencia a tener presente.** El total movido es una decisión explícita del planner (lleva quién, cuándo y «ajustado desde la línea G · M · L»), y nunca queda por debajo de lo fijado a mano. La medición de bytes y tiempo de `/lineas` frente a `0.10.6` no se hizo.

## 2026-10-16 · M7 (07c): el crecimiento del año siguiente es bruto y todas las filas de un género × mundo crecen igual (construido 2026-10-17, `0.10.8`)

**Decisión.** El % que escribe el planner para el año siguiente es la **variación bruta** `Y+1 ÷ Y` de las mismas tiendas de `Y+1`: incluye la tienda que abrió a fines de `Y−1`, excluye las que cierran en `Y+1` y no corrige por el Niño. Vale en la celda del género × mundo, en el Resto y en la fila. La propuesta es `P = round(B × (1 + g))`, donde `B` es la base de las mismas tiendas, y el factor del Niño del año siguiente solo da forma al reparto mensual, no mueve el total. Dentro de un género × mundo todas las filas crecen el mismo %. Precedencia: fila fijada a mano, luego la celda del GM, luego el Resto.

**Por qué.** Javier lo pidió así («variación bruta 2027 ÷ 2026»). Con el 20 % aplicado sobre la base normalizada por el Niño, la pantalla mostraba +25 %: el planner escribía un número y veía otro. Repartir el rebote del Niño dentro de cada GM habría inventado diferencias entre filas que nadie decidió.

**Descartado.** Aplicar el % sobre la base normalizada (ajusta la decisión del 2026-10-15 de que el año siguiente es la base normalizada por el crecimiento: la normalización se mantiene en el cierre del año en curso y queda como referencia en el siguiente); repartir el rebote del Niño entre las filas.

## 2026-10-16 · M7 (07c): la matriz tiene solo Hombre, Mujer y el Resto, se llena entera, y guardar siempre recalcula (construido 2026-10-17, `0.10.8`)

**Decisión.** La matriz de crecimientos tiene los mundos como filas y, como columnas, HOMBRE, MUJER y el **Resto** (el crecimiento objetivo de todo lo demás, que es `crecimiento_pct_defecto`). Todas las celdas son obligatorias. «Calcular promedio» (en el navegador) pondera lo escrito por las unidades base, lo compara con un objetivo global opcional y muestra el puente hasta el Total. Hay un único botón «Guardar y recalcular»: el recálculo se encadena en el servidor con el candado tomado. `crecimientos_cambiados` y `version_metodo` no se pueden forzar al cerrar. `VERSION_METODO` pasa a 4.

**Por qué.** Javier dijo «yo tengo que llenar todos los cuadrados» y pidió un ponderado de lo que escribe, no una sugerencia por celda. Un «Guardar» suelto dejaba filas con `meses` y `propuesto` viejos (hallazgo bloqueante de la revisión).

**Descartado.** Sugerencia de % por celda con «Usar»; guardar sin recalcular; permitir cerrar con `crecimientos_cambiados`.

**Consecuencia.** El Modal «Pisar / Conservar / Cancelar» de esta versión (con `huella_choque`) lo retira la entrada siguiente de 06d: el crecimiento deja de escribirse dentro de la proyección.

## 2026-10-27 · M6 (06d): el crecimiento por género × mundo es global y versionado; se aprueba en M6 y M7 lo lee (construido `0.12.1`)

**Decisión.** El crecimiento bruto del año siguiente por género × mundo (GM) y el Resto es un **supuesto global y versionado por año**, con nota, quién y cuándo, igual que las curvas. Se analiza y se aprueba en una pestaña nueva de Curvas de estacionalidad («Crecimiento por género × mundo», migración `0027`), y **todas las proyecciones lo leen**. Reemplaza la matriz por proyección de 07c: la pestaña Crecimientos de la proyección queda de solo lectura (con enlace «Analizar y aprobar») y `PUT …/crecimientos` responde `410`. Solo se aprueban **HOMBRE y MUJER** por mundo más el **Resto**; los demás géneros con venta se analizan y se ven, pero siguen al Resto. M7 aplica: fila fijada a mano, luego GM aprobado, luego Resto aprobado, luego `crecimiento_pct_defecto` (Resto provisional). Aprobar una versión nueva deja las proyecciones con «crecimientos cambiados» (hay que recalcular; no se fuerza) y una proyección cerrada no cambia.

**Por qué.** Javier no quiere reescribir el crecimiento dentro de cada proyección: quiere mirar la curva de venta de cada GM de las mismas tiendas y decidir una sola vez. Con un supuesto global hay una sola respuesta a «¿cuánto crece Hombre Urbano?», con su historia y su autor.

**Descartado.** Seguir con la matriz por proyección (cada proyección con su propia respuesta); aprobar también los demás géneros (decisión de Javier: solo HOMBRE, MUJER y el Resto); dejar la pestaña de la proyección editable.

## 2026-10-27 · M6 (06d): `proyeccion_crecimientos` es la foto de lo aplicado y el cierre exige crecimientos aprobados, sin excepción

**Decisión.** `proyeccion_crecimientos` no se borra pero pasa a ser la **foto de lo aplicado**: cada cálculo la reescribe con los crecimientos por GM que usó (con `crecimiento_id` y `version` de la versión global), y el Resto usado va en `parametros.crecimiento_resto_usado`. B2 (recalcular el año siguiente al decidir), las explicaciones, las lecturas y las cerradas leen la foto; solo el cálculo lee el supuesto global. **Cerrar bloquea sin excepción** con el motivo `crecimientos_sin_aprobar` (falta HOMBRE o MUJER con filas base, o el Resto está provisional): no se puede forzar con `?forzar=1`. Una proyección cerrada no cambia al aprobar una versión nueva.

**Por qué.** Una cerrada es lo que M8 lee: debe poder explicarse sin depender de lo que se apruebe después. Leer de la foto garantiza que lo que se ve es lo que se aplicó. Javier decidió que cerrar sin aprobar esos crecimientos no se permite ni forzando, porque el año siguiente de una cerrada con un Resto provisional sería una cifra sin dueño.

**Descartado.** Que las proyecciones lean siempre el global vigente (una cerrada cambiaría sola); permitir forzar el cierre.

## 2026-10-27 · M6 (06d): referencias por comparables C(Z), `VERSION_METODO` sigue en 4 y lo que queda fuera de `0.12.1`

**Decisión.** Las cifras de referencia del análisis (acumulado, cierre proyectado, años completos, lo aplicado hoy, con y sin Niño) usan **comparables por par de periodos, `C(Z)`**; el % aprobado se sigue aplicando sobre `B`, la base de las mismas tiendas, y las cifras que dependen de la proyección exigen `version_metodo ≥ 4`. **`VERSION_METODO` sigue en 4**: el método numérico no cambió, solo de dónde sale el %. Quedan **fuera de `0.12.1`**: «Alinear / Pisar-Conservar» (hoy hay 0 filas con % propio y 4 decididas; una fila vuelve al aprobado con «Volver a la propuesta»), `GET …/vigentes` (sin consumidor) y «Simulación %» (no existía en ninguna pantalla construida); el Modal de choque se borra. «Obsoleto por composición» solo cuenta cambios de GM de los nodos de la foto, y un **mundo desactivado con filas base se puede aprobar**.

**Por qué.** Subir `VERSION_METODO` habría dejado todas las proyecciones en trabajo «desactualizadas: método nuevo» sin que cambiara ninguna fórmula. Los recortes salen de preguntarle a Javier qué se usa de verdad.

**Descartado.** Subir `VERSION_METODO` a 5; construir `GET …/vigentes` «por si M8 lo necesita» (M8 no lo lee); comparar con una sola cohorte de tiendas para todas las cifras.

## 2026-10-27 · M8: no hay recepción presunta; una persona confirma el ingreso de cada compra en un mes X (decisión 54)

**Decisión.** Lo que vale para los meses cerrados es el **inventario publicado** (el ingreso se infiere de stock fin − stock inicio + ventas). El sistema **nunca deja de contar una entrega por su cuenta**: una entrega vencida (periodo ya cerrado, con pendiente) se sigue proyectando en el mes siguiente hasta que alguien **confirme su ingreso** en un mes X (una recepción con `recibida_periodo = X`), la cancele o, desde `0.13.1`, la mueva. En pantalla la acción se llama «Confirmar ingreso»; en la base y la API sigue siendo una recepción. Si la mercadería llegó y nadie confirmó, se cuenta dos veces (en el stock publicado y en el mes siguiente) hasta que alguien confirme: el sistema no lo corrige solo, pero lo hace visible (`posible_doble_conteo`, `entregas_sin_confirmar`, banda «por confirmar» en las tarjetas y chip «Por confirmar» en Flujo, Conciliación y Compras).

**Por qué.** Javier: «Lo que va a valer al final es la data real subida de los ingresos. Lo que se tiene que hacer cuando se registren las compras es confirmar su ingreso en un mes X para dejar de considerarlo en el flujo futuro.» Una recepción presunta que consumiera las entregas vencidas contra el ingreso sin registrar habría escondido errores del registro.

**Descartado.** Recepción presunta automática; dejar el doble conteo sin aviso; recibir siempre en el mes de la entrega (la mercadería a veces llega antes o después).

## 2026-10-27 · M8: «Aceptar sugerencia» es el atajo de un clic para confirmar el ingreso, a nombre de quien lo acepta (decisión 55)

**Decisión.** La conciliación propone, por entrega vencida o adelantada, el mes X en que el inventario publicado la respalda (una sugerencia por entrega, asignación voraz). «Aceptar sugerencia» la registra con un clic y un `confirm` corto: crea la recepción con el nombre del usuario, `origen = sugerencia`, la fecha del último día de ese mes y el motivo «sugerencia de conciliación aaaa-mm», y deja el evento. **Nunca se ejecuta sola.** El servidor recalcula la sugerencia con los datos de hoy antes de escribir (`409 sugerencia_vencida` si cambió). En `0.13.0` solo líneas específicas: una recepción de lote toca varias filas y llega en `0.13.1`. El comprador ve las sugerencias sin el botón mientras la escritura sea del planner.

**Por qué.** Javier pidió el clic; confirmar a mano cada entrega es lento cuando son muchas. La trazabilidad (quién y cuándo) hace que el atajo sea tan auditable como la confirmación manual.

**Descartado.** Aceptar en bloque; crear recepciones solas desde la conciliación.

**Retirada el 2026-12-04 por la decisión 246** (08e, `0.24.0 · M8 e`): «Aceptar sugerencia» ya no existe; lo vencido se cierra o reprograma por embarque, paquete o compra en Viajes y embarques › Por cerrar.

## 2026-10-27 · M8: cancelar una compra con recepciones cierra el saldo (decisión 56)

**Decisión.** Sin recepciones, cancelar deja la compra `cancelada` (inmutable; todo deja de contar y se libera la clave de importación). **Con recepciones, cancelar cierra el saldo**: cada línea guarda `unidades_canceladas = unidades − recibidas` y la compra queda **recibida con saldo cerrado** («Recibida · saldo cancelado»); las recepciones siguen valiendo. Si ya llegó todo, `409 recibida`. Sobre una compra con saldo cerrado se puede confirmar un ingreso tardío (hasta lo cancelado) y quitar una recepción.

**Por qué.** Javier dijo que cancelar con recepciones es cerrar el saldo. Con «cancelada → 0», las recepciones posteriores al último mes publicado dejaban de sumar y la conciliación mostraba un falso ingreso sin registrar.

**Descartado.** Cancelada con todo en cero aunque haya recepciones.

## 2026-10-27 · M8: `0.13.0` se recorta y `0.13.1` trae captura manual, edición completa, aplicar reparto e impacto (decisión 57)

**Decisión.** `0.13.0` es flujo, IMI, conciliación, confirmar ingresos, cancelar e importador de carga inicial (migración `0025` con **todo** el modelo de tablas, también las columnas que solo usará `0.13.1`). `0.13.1` (migración `0026`, solo funciones) trae captura manual, **edición completa de una compra confirmada** (cualquier campo, con historial; respuesta de Javier), aplicar reparto (por línea, compra o marca) e impacto. M9a pasa a la `0028` (la `0027` la tomó 06d). Mientras tanto, un error en una compra importada se corrige quitando sus recepciones, cancelándola y reimportando la fila corregida.

**Por qué.** Javier recortó la `0.13.0` el 2026-10-27 con la lógica de la decisión 32: validar primero el flujo y el IMI antes de abrir la herramienta de captura y de edición. Crear todas las tablas en `0025` evita `alter table` sobre tablas con datos reales y regenerar tipos dos veces.

**Descartado.** Entregar todo M8 de una vez; partir las tablas entre `0025` y `0026`.

## 2026-10-27 · M8: las filas sin curva avisan y quedan fuera del IMI de los totales (decisión 58, provisional)

**Decisión.** Una fila de la proyección cerrada con venta anual pero sin reparto mensual (sin curva de estacionalidad) no puede proyectar su IMI. El flujo **avisa** cuáles son, cuánta venta anual y cuánto stock tienen (`filas_sin_curva`), las **deja fuera del IMI de los totales** (su stock contaría sin su venta e inflaría el IMI de la compañía) y **no impide cerrar** la proyección en M7. Una fila con total 0 o nulo no es «sin curva». Las filas con stock y sin fila en la cerrada sí entran al IMI: es stock real que la proyección no espera vender. Provisional: el hito 3 se lo muestra a Javier para que confirme.

**Por qué.** El revisor midió en la base que más de una de cada cinco filas base de la proyección en trabajo venía sin curva y que parte de ellas tenía stock; exigir curvas completas para cerrar habría bloqueado M7 por algo que se puede completar después, y contarlas en el IMI habría inflado el de toda la compañía.

**Descartado.** Contarlas en el IMI total (lo infla); exigir curvas para cerrar la proyección.

## 2026-10-27 · M8: una línea `intercompany_directo` con regla es una compra extraordinaria sumada a la reposición esperada (decisión 59, provisional)

**Decisión.** Una línea de JH, DONATELLI o VAN HEUSEN con destino `intercompany_directo` y regla vigente suma su ingreso **además** de la reposición directa esperada (`pct_directo × demanda`). Lleva el aviso `directo_con_regla`: «Esta compra directa se suma a la reposición directa esperada… Si ya es parte de esa reposición habitual, se está contando dos veces». Sin regla vigente, `directo_sin_regla`. Es un supuesto: Javier no respondió esa pregunta, y el hito 4 se lo muestra.

**Por qué.** Entre contarla dos veces con aviso y descartarla en silencio, la primera falla hacia el lado visible. La compra habitual ya está modelada como reposición esperada; una compra directa registrada a mano es, por definición, algo fuera de lo habitual.

**Descartado.** Ignorar la compra directa cuando hay regla; sumarla sin avisar.

## 2026-10-28 · M8: la auditoría de compras es inmutable por trigger, con una excepción para el borrado de usuarios (decisión 60)

**Decisión.** `compra_eventos` es un registro insert-only: el trigger `compra_eventos_inmutable` rechaza todo `UPDATE` y `DELETE`, **también para `service_role`**, y las claves foráneas a `compras` y `compra_lineas` son `on delete restrict` (compras y líneas nunca se borran; se cancelan). Una **única excepción**: el `UPDATE` que solo pone `perfil_id` en `NULL`, que emite la clave foránea `on delete set null` cuando se elimina un usuario. Toda mutación de compras va por funciones plpgsql transaccionales (candado por `revision`, pertenencia y evento en la misma transacción) y la API no escribe las tablas directamente (lo vigila una prueba estática).

**Por qué.** La API corre con `service_role`, así que un `revoke` no frena nada: el trigger es la defensa real de la auditoría. QA y seguridad detectaron que, sin excepción, borrar a un usuario que registró compras fallaba; `/usuarios` permite eliminar usuarios.

**Descartado.** Inmutabilidad solo por prueba estática; `on delete cascade` hacia los eventos (borraría la auditoría); impedir eliminar usuarios con compras.

**Límite conocido.** El trigger es por fila: un `TRUNCATE` con `service_role` no lo activa (pendiente M-3).

## 2026-10-28 · M8: lectura en columnas, caché por huella y listas compactas (decisión 61)

**Decisión.** El flujo se calcula a demanda y no se guarda. El stock se lee **un mes por llamada** (`stock_flujo(carga_id)`) y se cachea por `carga_id` **más la huella de `tiendas` y `marcas`**; cada lectura (cerrada, compras, reglas, repartos) se cachea por la parte de `flujo_huella_base()` que la gobierna y el resultado completo por la huella global, con *single-flight*. Las respuestas viajan compactas: la lista de flujo en series por columnas con nombres en un `catalogo` y `ResumenListaApi`, sin `repartos_vigentes` ni `reglas_intercompany`; Huecos con `catalogo`, índices y campos en cero omitidos (~0,35 a 0,39 MB). `GET /api/flujo` con 1 600 filas pesa 1,38 a 1,49 MiB frente a un presupuesto de 1,5 MB.

**Por qué.** PostgREST devuelve a lo sumo 1 000 filas y la base corta cada sentencia a los 8 s. La forma inicial de la ficha pesaba 3,3 a 4 MB. QA encontró que cachear el stock solo por carga era incorrecto porque `stock_flujo` agrega con `tiendas` y `marcas`, que sí cambian.

**Descartado.** Una función de trece meses con talla (~200 mil filas en un `jsonb`); cachear el stock solo por `carga_id`; devolver los nombres en cada fila.

**Consecuencia.** Con 1 600 filas la lista está al límite: si crece, hay que pasar más campos al detalle.

## 2026-10-28 · M8: el importador de carga inicial usa clave natural y exige referencia, número de línea y fecha (decisión 62)

**Decisión.** Cada línea se identifica por proveedor + referencia + número de línea (`LINEA_ORDINAL`, que no es la línea de producto), de modo que insertar o corregir una fila no duplica lo demás; el contenido se compara por una huella y el resultado es `nueva`, `igual` o `cambiada` (en `0.13.0`, una `cambiada` se omite con su detalle; en `0.13.1` se aplicará como edición). Son **obligatorias** `REFERENCIA`, `LINEA_ORDINAL` y `FECHA_COMPRA`. Se valida que las filas de una misma compra coincidan en cabecera (`cabecera_inconsistente`) y que proveedor y referencia no pasen de su largo (`proveedor_largo`, `referencia_larga`). Una transacción por compra: un corte deja compras completas o ninguna, y reimportar completa lo que falta. Un lote de una marca sin reparto vigente en M12 se omite (`sin_reparto`).

**Por qué.** El hash del contenido más un ordinal duplicaba todo lo que venía después de una fila corregida. Con la fecha de hoy como valor por defecto, el mismo archivo crearía compras nuevas al reimportarlo otro día.

**Descartado.** Hash más ordinal; fecha de compra por defecto; importar lotes sin reparto (líneas que no contarían y que nadie podría arreglar hasta `0.13.1`).

## 2026-10-29 · M6/M7 (06e): método 5, el % del año siguiente es sobre el año en curso corregido del Niño, normalizado por fila (decisión 63)

**Decisión.** `VERSION_METODO` pasa a 5. La base del año siguiente de cada fila de M7 (línea × agrupación de marca) se corrige del Niño con **el factor de la temporada de esa fila**, y la propuesta es `P = round(B' × (1 + g))`, con `g` el % aprobado en Curvas. La base corregida del GM es la suma de las de sus filas. Los GM que mezclan temporadas conservan el factor ponderado por mes de antes, con el aviso `temporadas_mezcladas`. Toda pantalla muestra el % de dos formas: sobre 2026 corregido (el que se escribe) y sobre 2026 real (el que da la Matriz). En un año sin Niño el resultado es idéntico al del método 4, fila por fila. Revierte en parte la decisión de 07c de que el % del año siguiente es bruto.

**Por qué.** Con el % bruto, las líneas de invierno partían de una venta hundida por el Niño y el rebote había que sumarlo aparte; Javier quiere aprobar un crecimiento sobre una base normal. Normalizar por fila y no con una curva compuesta del GM evita repartir el rebote del invierno sobre líneas de verano (la variante que 07c ya había descartado).

**Descartado.** Una curva compuesta por GM para normalizar; reinterpretar en silencio las versiones ya aprobadas como corregidas (un 15 % de invierno habría saltado a +64 % real); dejar el % bruto.

## 2026-10-29 · M6 (06e): el factor del Niño es relativo (decisión 64)

**Decisión.** El factor que usa M7 es `φ = ρ_P ÷ κ_P`: lo que cayó o subió la temporada en los meses del periodo atípico, dividido por lo que cayó o subió la red de todo el año en los mismos meses y tiendas. Se calcula con un mínimo de 2 meses del periodo; con menos, no se propone. El factor de volumen anterior queda como dato en pantalla. Con los datos de hoy el invierno sale cerca de 0,70 (el de volumen era 0,66).

**Por qué.** El factor de volumen borra de las líneas de invierno la caída general de la red de 2026 y deja las de verano con ella: el invierno corregido sería, por construcción, 2025 de las mismas tiendas extrapolado. El relativo quita solo el efecto propio del Niño y conserva la tendencia de la red. Decisión de Javier.

**Descartado.** Seguir con el factor de volumen; un factor único para todas las temporadas.

## 2026-10-29 · M6 (06e): el factor de verano lo escribe Javier con un diagnóstico delante (decisión 65)

**Decisión.** El sistema no propone factor de verano. Calcula y muestra, mes a mes del periodo, cuánto creció el verano por encima de su propia tendencia y de la red («cómo crece el verano atípicamente»), y Javier escribe el valor a mano. Cierra la pregunta abierta del 2026-10-14 sobre el periodo de verano (set–dic).

**Por qué.** Hoy el factor de verano sale de 9 meses, 8 de ellos fuera del periodo del Niño, y el único mes del periodo (setiembre) es de inicio de temporada: un dato frágil no debe fijar solo el nivel de 2027 de esas líneas.

**Descartado.** Calcular el factor con un solo mes del periodo; excluir el verano de la corrección.

## 2026-10-29 · M6/M7 (06e): 2027 no es Niño; si se marca, no se aprueba ni se cierra (decisión 66)

**Decisión.** No se modela un factor del Niño para el año siguiente. Si el año siguiente tiene meses atípicos marcados en Estacionalidad, aprobar un crecimiento de ese año (`409 anio_siguiente_atipico`) y cerrar la proyección quedan bloqueados, sin excepción, hasta que Javier quite la marca o decida cómo modelarlo. Calcular sigue permitido.

**Por qué.** Un % único por GM no puede incluir el efecto de una sola temporada, y el último factor conocido (el de invierno 2026) se aplicaría a 2027 solo porque su periodo llega a diciembre de 2026. Es más seguro frenar que producir una cifra que nadie pidió.

**Descartado.** Aplicar el factor del año siguiente al nivel de cada fila.

## 2026-10-29 · M7 (06e): cerrar exige un factor existente, al día y confirmado cada mes publicado (decisión 67)

**Decisión.** Para cerrar, cada factor del año en curso que toque filas de 2027 tiene que existir (`factor_faltante`), estar al día con los datos, la composición y la fórmula (`factor_desfasado`) y, si es parcial, estar **confirmado por Javier sobre el cálculo vigente** (`factor_sin_confirmar`): al escribir el valor se guarda `aplicado_huella`, la huella de cargas que tenía delante, y escribir el mismo valor que el calculado confirma. Cada mes publicado hay que sincronizar y volver a confirmar. Ninguno se fuerza. Si el factor cambia después de calcular, cerrar tampoco se fuerza (`factores_cambiados` de ese año). Los factores de otros años siguen forzables, y calcular nunca se bloquea.

**Por qué.** El factor del año en curso fija el nivel de 2027 de las líneas con Niño y hoy nada detectaba que un factor parcial había quedado viejo. Cerrar ocurre pocas veces al año; confirmar mensualmente cuesta un minuto y evita que un factor de setiembre cierre en diciembre sin que nadie lo mire. Decisión de Javier al aprobar la ficha.

**Descartado.** Confirmar una vez y que valga hasta borrarlo; solo avisar sin bloquear.

## 2026-10-29 · M6 (06e): umbral de materialidad del Niño de 0,5 % (decisión 68)

**Decisión.** Un GM (o el Resto) «tiene Niño» solo si su base corregida difiere de la real en 0,5 % o más (`UMBRAL_CORRECCION_NINO = 0,005`); la misma función decide en la pantalla y en M7. Por debajo, una versión `bruta` vale tal cual para cerrar, la pantalla muestra un solo %, no dibuja la línea corregida y no pide reaprobar.

**Por qué.** Con un umbral de 0,05 % casi todos los GM de HOMBRE y MUJER tienen algo de invierno y Javier habría tenido que reaprobar unos diez GM y el Resto sin que cambiara nada material. Con 0,5 %, la diferencia entre aplicar una versión bruta y una corregida es menor que el 0,5 % del 2027 del GM.

**Descartado.** 0,05 %; exigir reaprobar todo al subir el método.

## 2026-10-29 · M6/M8 (06e): transición con método 4, versiones bruta y cerrada que sigue sirviendo a M8 (decisión 69)

**Decisión.** Javier puede cerrar ahora una proyección con el método 4 para validar M8 y volver a cerrar con `0.14.0` después. Una cerrada de método 4 **sigue sirviendo a M8** con el aviso `cerrada_metodo_anterior` (los meses de 2027 de las líneas con Niño no están corregidos), que no bloquea; al cerrar una de método 5, la anterior se archiva sola. Las proyecciones en trabajo quedan «desactualizadas: método nuevo» (no se fuerza; recalcular conserva las decisiones). `crecimientos_genero_mundo.sobre_base` tiene default `'bruta'` para siempre, en una sola sentencia: las versiones aprobadas antes de `0.14.0` conservan su significado y solo la API nueva escribe `corregida`, siempre explícita. Solo en un GM con Niño material hay que «Reaprobar» (un clic, conserva el total del GM).

**Por qué.** Javier va a aprobar y cerrar en la `0.13.x` antes del despliegue y no se le debe invalidar nada de golpe. Con un default `corregida`, una aprobación hecha en la `0.13.x` habría quedado marcada como corregida aunque la pantalla vieja la mostró bruta, y sus líneas de invierno habrían subido de golpe al desplegar.

**Descartado.** Default `corregida`; convertir las versiones antiguas solas (06d: nunca se copian solas); bloquear M8 hasta tener una cerrada de método 5.

## 2026-10-30 · M7 (07e): la IA es una fuente más de la cifra decidida, la meta es solo de lo existente y las libres absorben (decisión 70)

**Decisión.** La propuesta del método (`propuesto`) no cambia. La IA añade una segunda cifra por fila (natural, con meta, brecha y razón) y el botón «Aceptar IA», que es una decisión manual con traza (`decision_ia_fila_id`), una fila a la vez y con la cifra que el planner vio. Las filas libres se siguen decidiendo a mano para poder cerrar. La **meta del GM** es la suma de lo que el método propondría si todas sus filas siguieran al GM y es **solo de lo que ya existe**: filas con base en 2026 (las líneas o marcas nuevas de 2027 se trabajan aparte; las tiendas nuevas y cierres quedan fuera). Son fijas (no las toca la IA) las decididas, las de % propio y la cola larga. **Las demás filas libres absorben** cualquier cambio de la meta o de las fijas, de modo que el GM sume exacto, y cada fila muestra cuánto absorbió desde que la IA propuso. El cuadre de la Matriz es la garantía; cerrar no lo exige.

**Por qué.** El método es determinista y M8 depende de él; sustituirlo por la cifra de un modelo rompería la reproducibilidad. El planner decide cada fila libre de todos modos: la IA le ahorra el análisis, no la decisión. Un modelo no suma con exactitud ni conoce decisiones posteriores, así que el código normaliza al leer y muestra lo absorbido para que ninguna cifra «de la IA» esconda un ajuste que la IA no propuso.

**Descartado.** Reemplazar `propuesto`; una proyección aparte «escenario IA»; aceptar en bloque; guardar cifras ya normalizadas (habría que reescribirlas en cada decisión).

## 2026-10-30 · M7 (07e): a la IA solo salen cifras agregadas y los nombres de marcas y tiendas van como alias (decisión 71)

**Decisión.** Al proveedor salen únicamente unidades agregadas por fila, por año relativo (`A−3` … `A`) y mes, los nombres del árbol y de las agrupaciones de marca, e indicadores derivados por el código. **Las marcas y las tiendas van como alias**, que el sistema restituye al volver para que el usuario siempre vea nombres reales. Nunca salen años reales, tiendas, soles, costos, stock, usuarios, el nombre de la empresa ni ids. Lo enviado se guarda canónico e inmutable en una tabla propia (solo admin) y nada de lo enviado ni lo recibido va a los logs. La clave vive solo como variable secreta en Railway.

**Por qué.** Es el perímetro que fijó Javier. La revisión midió 196 equivalencias activas cuyo nombre contiene el de una marca (90 idénticas), así que los nombres del árbol podían filtrar marcas: Javier eligió alias. Los años relativos impiden que el modelo «recuerde» lo ocurrido en un año concreto, que contaminaría el backtest. Guardar la entrada exacta permite verificar la huella de lo enviado.

**Descartado.** Enviar nombres reales de marca; enviar tiendas o soles; no guardar la entrada.

## 2026-10-30 · M7 (07e): la IA se enciende solo si gana al mejor rival (decisión 72)

**Decisión.** La capacidad de distribución se enciende únicamente si una evaluación con el mismo modelo y la misma versión del prompt la dio por ganadora frente al **mejor** de dos rivales, el método actual (reparto parejo) y una regla de tendencia, tanto en el reparto como en el natural, y **en al menos la mitad de los GM con ≥ 5 filas libres**; además no puede empeorar de forma notable en ningún género. Sin evaluación ganadora, la IA no muestra cifras. El modelo es un parámetro (admin) y se queda el más barato que gane.

**Por qué.** Javier pidió backtest obligatorio. Si una regla determinista empata con la IA no hay razón para pagar un modelo, y atar el encendido al par modelo + prompt impide que un cambio entre sin volver a medirse. Medir por GM evita que un par de GM grandes tapen el resto.

**Descartado.** Compararla solo contra el método; encenderla por configuración sin medir.

## 2026-10-30 · M7 (07e): la primera entrega es solo la distribución de la meta (decisión 73)

**Decisión.** `0.15.0 · M7` trae solo la **distribución de la meta de 2027** entre las filas libres del GM (proyección natural sin conocer la meta, reparto, brecha, cuadre en la Matriz, evaluación y administración; migración `0030`). Las sublíneas y el cierre del año en curso por la IA quedan para `0.15.1`, con su diseño conservado en la ficha. Una llamada al proveedor por petición, conducida por el navegador, con candado por GM y registro transaccional.

**Por qué.** Javier decidió (decisión 2 de la revisión de la ficha) empezar solo por la distribución y construir lo demás después de recorrer el hito de `0.15.0`. Una llamada por petición evita que un reintento del navegador duplique el gasto o deje una propuesta a medias. La ficha `07e` estaba lista y revisada. *Actualización 2026-10-31: construida en `0.15.0 · M7` con la IA apagada (decisiones 75 a 80).*

**Descartado.** Entregar todo junto; procesar un GM entero en una sola petición.

## 2026-10-31 · M7 (07e): el primer proveedor de IA es OpenAI; Claude queda como adaptador futuro (decisión 74)

**Decisión.** El motor de IA arranca con **OpenAI**. El área de TIC no entrega una API de Claude y Javier dispone de una de OpenAI. El proveedor y el modelo se eligen por configuración (`IA_PROVEEDOR`, `IA_MODELO`), la clave vive solo como `OPENAI_API_KEY` en Railway y el esquema (`0030`) es neutral: `proveedor` y `modelo` son texto libre y los tokens tienen nombres neutros (`tokens_entrada`, `tokens_entrada_cache`, `tokens_salida`). El backtest de encendido queda atado a proveedor + modelo + versión del prompt, de modo que cambiar de proveedor exige una evaluación nueva.

**Por qué.** La interfaz `ProveedorIA` ya era independiente del SDK, así que cambiar de proveedor solo cambia el adaptador. La exactitud de la meta sigue garantizada por el código y la IA solo propone pesos.

**Descartado.** Esperar la API de Claude; cablear ids de modelo o precios de un proveedor en el código.

## 2026-10-31 · M7 (07e): dentro de un género × mundo la IA puede repartir la meta distinto por fila (decisión 75, matiza la 07c del 2026-10-16)

**Decisión.** El método estadístico sigue haciendo crecer a todas las filas de un GM el mismo %. La IA puede proponer crecimientos distintos por fila, siempre que las filas libres sumen exactamente la meta del GM (`Σ propuesta del método`, o su fórmula para las filas con % propio). En el Resto, cada GM recibe su meta con el % del Resto y la IA reparte **dentro** de cada GM, nunca entre GM del Resto. Aperturas, cierres y tiendas abiertas durante 2026 quedan fuera de la meta. Se recomienda decidir el 2026 antes que el 2027, porque cada decisión de 2026 mueve la meta.

**Por qué.** Javier aprobó un % por GM y un % único para el Resto; mover esfuerzo entre GM del Resto sería decidir algo que nadie aprobó. Dentro del GM, el reparto parejo es lo que la IA debe mejorar: si no lo hace, el backtest no la enciende.

**Descartado.** Repartir también entre GM del Resto; que la IA toque tiendas nuevas y cierres (tienen su método en 07d).

## 2026-10-31 · M7 (07e): el natural se pide sin la meta y los meses nunca salen de la IA (decisión 76)

**Decisión.** Por GM, primero va una llamada **natural** sin la meta, sin `g` y sin la propuesta del método (que es la meta encubierta), y después una de **reparto** con la meta y los naturales ya devueltos. El modelo devuelve pesos, no cifras finales: el código los normaliza al leer con la meta y las fijas de hoy (peso nulo toma la cifra del método). Los meses de una cifra aceptada salen siempre de `curvaFila × φ`.

**Por qué.** Si el modelo ve la meta al estimar el natural, se ancla hacia ella y la brecha se ve más chica de lo que es (bloqueante B3 de la revisión; QA encontró después una fuga por `g` en la cola larga y se corrigió). Un modelo no suma con exactitud ni conoce decisiones posteriores; una sola fuente de estacionalidad conserva la regla de 06e.

**Descartado.** Un solo paso con la meta a la vista; guardar cifras ya normalizadas; que la IA proponga meses.

## 2026-10-31 · M7 (07e): el adaptador de OpenAI usa `fetch` directo, sin SDK (decisión 77)

**Decisión.** `proveedor-openai.ts` habla con la API por `fetch`, sin dependencia nueva. La salida es JSON Schema estricto validada otra vez con zod. El servicio no envía temperatura ni semilla hasta saber qué admite cada modelo; la reproducibilidad descansa en guardar la entrada y la salida validada, y el backtest mide la estabilidad.

**Por qué.** La última versión del SDK oficial exige Node 22 o más y el proyecto declara 20; con `fetch` no se añade nada y el adaptador se prueba con un `fetch` falso, sin red. Un parámetro no admitido por un modelo daría `400` en toda una corrida.

**Descartado.** El SDK oficial; fijar temperatura o semilla sin verificar el modelo.

## 2026-10-31 · M7 (07e): no se enciende la IA sin un término privado propio (decisión 78)

**Decisión.** Guardar una configuración con alguna capacidad encendida exige al menos un término privado (`terminos_extra_requeridos`): el nombre de la empresa y siglas internas. Los términos que nunca salen al proveedor son, además, las marcas (nombre y código), las tiendas (nombre, código, razón social y zona) y esos términos extra, y se reemplazan por alias. Se arman al ejecutar; nunca viven en el repo.

**Por qué.** El nombre de la empresa no está en ninguna tabla de marcas o tiendas, así que sin un término propio nada lo detendría. La auditoría de seguridad pidió además ampliar la lista a la razón social, la zona y los códigos de marca, que también podían aparecer dentro de los nombres que sí salen.

**Descartado.** Dejar los términos extra como opcionales con una recomendación; un alias difuso (marcas concatenadas, homoglifos), diferido a `0.15.1`.

## 2026-10-31 · M7 (07e): los topes de gasto son blandos pero no se rebasan en paralelo (decisión 79)

**Decisión.** Los topes de la app (por corrida, por mes, por usuario y día, por evaluación) se comprueban **dentro del semáforo** de llamadas, justo antes de cada una, con una sola llamada al proveedor en vuelo por corrida y una cota superior. Un GM que acumula 12 llamadas fallidas entre reinicios queda fallido y no se reinicia más. El tope mensual de la app es blando: el duro es el límite de gasto del proyecto en la cuenta de OpenAI (Javier averigua si corta o solo avisa).

**Por qué.** La auditoría mostró que varias llamadas en paralelo podían pasar la comprobación a la vez y rebasar un tope. Con una llamada en vuelo, el desborde máximo es el de una llamada. Un «Reintentar» infinito sobre un GM que siempre falla gasta dinero sin avanzar.

**Descartado.** Comprobar el tope antes de encolar la llamada; confiar solo en el límite de la cuenta del proveedor.

## 2026-10-31 · M7 (07e): qué queda para `0.15.1` y por qué no bloquea (decisión 80)

**Decisión.** Quedan para `0.15.1`, además de las sublíneas y el cierre del año por IA: la defensa en profundidad en SQL de `registrar_propuesta_ia_gm` (que el reuso exija misma proyección y misma terna proveedor, modelo y prompt; hoy lo asegura la aplicación), el alias difuso del control final, el tope diario de las evaluaciones, tratar el `403` del proveedor como clave inválida solo 10 minutos, la columna de 2025 real y «Ver entrada» dentro de la pestaña, y neutralizar fórmulas si algún día se exporta a CSV. También queda anotado que `list_migrations` de Vector2 está vacío porque las migraciones se aplican con `execute_sql`.

**Por qué.** Ninguno bloquea el hito: con la IA apagada o sin una evaluación ganadora no se ejecuta nada de esto, y la propia aplicación cubre hoy lo que el SQL no. Cerrarlos antes del hito retrasaría que Javier vea la primera propuesta; los de gasto y privacidad que sí importaban se corrigieron en `0.15.0` (decisiones 78 y 79).

**Descartado.** Retener `0.15.0` hasta cerrarlos; meter las sublíneas en esta entrega (decisión 73).

## 2026-11-02 · M7 (07g): las filas que bloquean el cierre se pueden aprobar en bloque, con la sugerencia de la IA o la propuesta del método (decisión 82, relaja «nada se aprueba en bloque»)

**Decisión.** Javier (2026-11-02) pidió poder aprobar más de una fila a la vez con la sugerencia de la IA para cerrar las proyecciones. Se relajan la regla «nada se aprueba en bloque» (07 §2 punto 7, entradas del 2026-10-15) y el «una fila a la vez» de «Aceptar IA» (decisión 70). **Las filas base que hoy bloquean el cierre** (regla 37: sin decidir, con propuesta ≥ umbral de cola larga o «para revisión») **se pueden aprobar en bloque desde una pestaña nueva «Aprobación»**, siempre con una persona que filtra, selecciona y confirma viendo el resumen por género × mundo.

Qué se aprueba con cada fuente (respuestas de Javier, 2026-11-03):
- **2026, con la propuesta del método** (avance real por línea más la estacionalidad de los meses que faltan), rotulada «Método» (`origen = propuesta`, lo mismo que «Aceptar»).
- **2027, con la IA**, que distribuye la meta de crecimiento anual del GM entre las líneas (`origen = manual` con `decision_ia_fila_id`, lo mismo que «Aceptar IA», con la cifra vigente que el planner vio). El método se usa en 2027 solo en los GM sin IA, con su propio badge; las libres sin cifra IA de un GM con IA quedan fuera del bloque.
- Las dos fuentes escriben además `decision_lote_id`.

Reglas:
- **Las filas con poca confianza de la IA (o sin dato de confianza) no se aprueban en bloque por ninguna vía**, ni siquiera por el método (`confianza_baja`).
- **Se bloquea sin excepción todo lote de aprobación o reaprobación, de cualquier año**, si la proyección está desactualizada por cualquier motivo o si los crecimientos de 2027 no están aprobados.
- **Modo «Reaprobar»** para la revisión mensual: tras recalcular, actualiza solo las filas aprobadas en bloque que nadie tocó después y cuya propuesta cambió. **Lo decidido a mano no lo toca ningún lote.**

Salvaguardas:
- un año por lote; la IA de un GM se aprueba entera o no se aprueba, con todas las filas del GM bloqueadas y comprobadas;
- escritura transaccional y condicional en SQL, con resultado por fila y conteos calculados con lo escrito de verdad;
- idempotencia por `lote_id` y huella de la simulación revisada;
- casilla «Revisé el resumen por GM» en los lotes grandes;
- auditoría inmutable por lote;
- deshacer revirtiendo un lote o una confirmación (cualquier planner, en trabajo, solo lo que nadie cambió después).

Con la IA apagada funciona para el método. El cuadre de la meta sigue sin exigirse al cerrar (07e D19). Especificada en `docs/modulos/07g-aprobacion-en-bloque.md` (ajustada el 2026-11-03 con las respuestas de Javier y la revisión independiente). **Implementada y validada por QA y seguridad en `0.15.0 · M7 c` (2026-11-03, migración `0031`); falta el hito con Javier (sección N del checklist).** Lo decidido al construir está en la entrada siguiente.

**Por qué.** Son ≈ 680 filas por año que decidir para cerrar, y cada cierre de mes obliga a revisar el cierre del año y el año siguiente. Decidir fila por fila convierte eso en horas de clics sin más criterio. El motivo de la regla original («el planner revisa y decide») se conserva: el bloque no es automático, se elige con filtros, se ve el efecto por GM antes de confirmar, queda la traza de quién aprobó qué y con qué propuesta, y se puede deshacer. Excluir la baja confianza deja en manos del planner justo las cifras que la IA no respalda. Bloquear con datos viejos evita fijar cifras que el recálculo ya no propondría.

**Descartado.**
- aprobar sin selección («cerrar con las propuestas»);
- sobrescribir en bloque decisiones tomadas a mano;
- un modo «Solo método» en 2027 cuando la IA está encendida;
- mezclar 2026 y 2027 en un mismo lote;
- aprobar en bloque con `decidirFila` en bucle (minutos y sin condición contra decisiones simultáneas);
- exigir el cuadre al cerrar.

## 2026-11-03 · M7 (07g): decisiones tomadas al construir la aprobación en bloque (ampliación de la 82)

Se registran como parte de la decisión 82 (letras 82-a a 82-g) y no consumen número propio. Ninguna cambia lo que Javier pidió; son detalles de diseño que un lector futuro podría cuestionar. Construida en `0.15.0 · M7 c`; fichas y código en `docs/modulos/07g-aprobacion-en-bloque.md`, `src/lib/aprobacion/` y `supabase/migrations/0031_lotes_proyeccion.sql`.

- **82-a · La función `aplicar_lote_proyeccion` trabaja en dos pasadas.** En la primera bloquea todo y verifica todos los `registros_lectura` y todas las condiciones contra el estado del inicio del lote, sin escribir; en la segunda escribe según esos veredictos. Así el orden de los grupos no afecta el resultado. Antes, un grupo de método escrito primero cambiaba el `updated_at` de un registro que el grupo de IA del mismo GM tenía en su lectura, y la IA salía rechazada o no según el orden de los UUID (hallazgo H1 de QA). Un mismo registro en dos filas del mismo lote da `LP007` (payload inválido) en lugar de rechazar la segunda fila.
- **82-b · Las tablas de lotes solo admiten `select` e `insert` para `service_role`.** Sin `update`, `delete`, `truncate`, `trigger` ni `references`, además del trigger de inmutabilidad: defensa en profundidad (hallazgo M3 de seguridad; la ficha original decía solo «`grant` a `service_role`»). El trigger sigue siendo la barrera para el dueño de la base, que conserva sus privilegios porque las FK `on delete set null` corren con ellos.
- **82-c · Un lote sin ninguna fila aplicable responde `409 sin_filas_aplicables` y no se guarda** (hallazgo M2). No se llama a la función SQL ni queda una cabecera vacía en el historial. Vale para aprobar, reaprobar y revertir; revertir una confirmación tolera las tandas vacías. La simulación sí responde, para que el planner vea por qué no se aprobaría nada.
- **82-d · El bloqueo `crecimientos_sin_aprobar` no se evalúa en las tandas siguientes de una confirmación ya iniciada** (mismo `calculado_at` y filas ya aplicadas). Por D15, un lote de 2026 puede dejar crecimientos de 2027 por reaprobar; si las tandas siguientes del mismo lote se bloquearan por eso, un lote grande quedaría a medias. Los demás bloqueos se evalúan siempre; una confirmación nueva sí vuelve a evaluar este.
- **82-e · Revertir no exige huella de simulación y siempre se permite mientras la proyección esté en trabajo.** No se bloquea por desactualizada, método anterior ni crecimientos: volver a la propuesta nunca fija cifras viejas y permite deshacer un error justo antes o después de un recálculo (respuesta de Javier a la pregunta B1 de la ficha). La huella es opcional en el esquema; la simulación se recomienda desde la pantalla pero no se exige.
- **82-f · «Solo crecimiento propio» conserva `decision_lote_id`.** Es la única decisión individual sobre una fila que no limpia la marca del lote, porque no cambia la cifra decidida ni su origen (hallazgo H5 de QA, deliberado). Cualquier otra decisión individual (cifra, «Aceptar», «Aceptar IA», «Volver a la propuesta») la pone en `null`. Excepción anotada en R12 de la ficha.
- **82-g · `libre_en_bloque` cuenta como `libre` para la IA y nunca viaja como cifra fija al prompt.** Una fila de 2027 aprobada en bloque con IA se trata como libre al generar la propuesta y al calcular `A`: así «Reaprobar» puede actualizarla tras un cierre de mes y la absorción de las demás libres no cambia por haberla aprobado. Para «Aceptar IA» fila por fila no es aceptable (ya está decidida) y en la Matriz cuenta por su `decidido`. A los proveedores de IA nunca sale como una cifra fija (la entrada la trata como libre).

**Descartado.** Escribir los grupos uno por uno verificando cada uno justo antes de escribirlo (depende del orden); guardar lotes vacíos como evidencia de un intento (ensucia el historial sin dejar nada que deshacer); exigir huella para revertir (la reversión no fija cifras).

## 2026-11-03 · Numeración de decisiones de 08b y 08c, a registrar

Al cerrar 07g, `DECISIONES.md` tiene registradas la 70 a la 80 (07e) y la 82 (07g); la 81 quedó reservada para 08b. Las fichas 08b y 08c solo proponen sus decisiones, no están registradas aquí, así que no se renumera nada en este archivo: se **reservan** estos números para cuando se registren.

| Ficha | Números reservados |
|---|---|
| 08b (agrupadores de compras) | 81, 83, 84, 85, 86 (08b-1 y 08b-2), 92 a 97 y **98** (la que su ficha numeraba 82, que choca con la 82 de 07g ya registrada) |
| 08c (proveedores y fotos) | 87 a 91 |
| siguiente libre | 100 (la 99 es la del comprador y el flujo) |

Las fichas 08b y 08c ya no se pisan entre sí (81 a 86, 87 a 91 y 92 a 97 eran contiguas); el único choque era el de la 82, y se resolvió en la ficha 08b (la decisión «El viaje va en la compra; el embarque y el paquete van en la entrega» pasa de la 82 a la 98). Quien registre una de esas decisiones usa el número reservado; la 82 es solo de 07g.

## 2026-11-04 · Seguridad: el comprador sigue viendo venta y stock del flujo (decisión 99)

**Contexto.** La auditoría de seguridad total (hallazgo S-11, informativo) marcó que el rol `comprador` ve la venta y el stock dentro del flujo de mercadería, diseño vigente desde `0.13.0`, y pidió confirmación.

**Decisión (Javier, 2026-11-04).** Se mantiene: **el comprador ve venta y stock** del flujo. No se restringe por rol. Si más adelante se quiere ocultar alguna cifra a ese rol, se hace como cambio de diseño explícito en el módulo de flujo, no como corrección de seguridad.

## 2026-11-04 · M8 (08b-1): decisiones de los agrupadores de compras, registradas al construir la entrega (81, 83, 85, 86 y 92 a 98)

Eran propuestas de la ficha `docs/modulos/08b-agrupadores-de-compras.md` (2026-11-02, con las respuestas de Javier a, b, c, e, f, g y h y la revisión del `arquitecto-revisor`). 08b-1 está construida (`0.16.0 · M8 b`), así que se registran con el número que la ficha y la entrada del 2026-11-03 les reservaron. **La 84 sigue reservada para 08b-2** (recibir un embarque), que no está construida. La 98 es la que la ficha numeraba 82 antes de que 07g tomara ese número.

- **81 · El viaje es contexto y filtro, nunca presupuesto.** Cumple el papel de `campaigns` de COTV: cada usuario tiene un viaje activo (una cookie por navegador, sin efecto sobre permisos) que filtra las listas de Compras y de Viajes y embarques; Huecos y Flujo no lo usan. Se compra por oportunidad (decisión 2): no hay OTB por viaje. *Descartado:* presupuesto o tope por viaje; filtrar también el flujo.
- **83 · La fecha de llegada al CD vive en el embarque y alinea las entregas que toca cada operación.** Cambiarla mueve en bloque, con motivo y con vista previa; lo ya recibido no se mueve. Editar la salida nunca mueve entregas. *Descartado:* una fecha por entrega escrita a mano (es lo que había y no se podía mover en bloque).
- **85 · Un responsable por nivel, heredado, obligatorio solo en el viaje, y siempre un filtro, nunca un permiso.** Efectivo = paquete, si no embarque, si no viaje. Pueden ser responsables los compradores y el admin activos; el planner, no (Javier, f). *Descartado:* responsable obligatorio en los tres niveles; incluir al planner.
- **86 · Un lote al barrer que se mueve se reparte de nuevo con la misma versión de M12 que ya usaba y el vector de la temporada de su mes nuevo.** Nunca cambia de versión; sin vector para esa temporada, `409 reparto_sin_vector`. *Descartado:* conservar el reparto del mes viejo (un lote que cruza de verano a invierno quedaría con la distribución equivocada).
- **92 · El comprador escribe agrupadores desde 08b-1** (Javier, b y e). Crea, edita e importa agrupadores; asigna compras (también a un viaje cerrado); cambia salida y llegada; pasa pendientes. Cerrar, reabrir y cancelar, y revertir una recepción, son de admin y planner. El permiso es por rol, no por responsable. Adelanta a M9a solo esta parte de la escritura de compras, porque hoy no hay planners y sin ella solo el admin podría operar el módulo.
- **93 · Códigos `aamm##` por tipo** (Javier, c): año de dos dígitos, mes de la fecha de referencia al crear y correlativo `01`–`99` (máximo más uno, con candado, sin reutilizar); se puede escribir a mano (`^[A-Z0-9-]{1,30}$`) y el nombre es libre. Viajes, embarques y paquetes numeran por separado. *Descartado:* secuencias de base de datos (dejan huecos y no se pueden corregir a mano).
- **94 · Orden global de candados viaje, embarques y compras (siempre `for update`, por `id`)**, y `0.13.1` nunca escribe asignaciones: las funciones de esa entrega seguirán este orden para no provocar interbloqueos con las de 08b.
- **95 · Un viaje cerrado es solo un estado informativo** (Javier, e). Sigue aceptando que los tres roles le añadan o quiten compras y embarques, con el aviso `viaje_cerrado`; deja de ser el viaje activo por defecto y va al final de los selectores. Solo `cancelado` bloquea. Cerrar, reabrir y cancelar quedan para admin y planner.
- **96 · El puerto real va por embarque** (`compra_embarques.puerto_embarque`; Javier, g). El puerto habitual del proveedor (08c) será solo una sugerencia.
- **97 · Importador de agrupadores en 08b-1** (Javier, h: habrá más de 15 viajes y embarques abiertos al arrancar). Una hoja con `TIPO`, CSV o Excel, previsualizar y aplicar; solo crea, nunca edita ni asigna compras; idempotente por código o clave natural; todo o nada; para los tres roles. *Descartado:* dejarlo para después (cargar 15 o más agrupadores a mano pantalla por pantalla).
- **98 · El viaje va en la compra; el embarque y el paquete van en la entrega, por unidades; un paquete pertenece a un único embarque** (Javier, a). Una tabla de asignaciones reparte las unidades de una entrega entre embarques y paquetes, porque la unicidad `(línea, mes)` de M8 funde en una fila a dos embarques que llegan el mismo mes y cambiarla exigía `DROP CONSTRAINT`. *Descartado:* columnas de embarque en la entrega; clave foránea compuesta con `on update cascade` hacia el mes del embarque.

Quedan reservadas, sin registrar: **84** (08b-2) y **87 a 91** (08c; la matización de la 60 que adelanta la 88 se registra en la entrada de abajo). Siguiente número libre al cerrar esta entrada: **110**.

## 2026-11-04 · M8 (08c): respuestas de Javier a las seis preguntas de la revisión y carga desde COTV (decisiones 100 a 106)

Todas están redactadas con su alcance completo en `docs/modulos/08c-proveedores-y-fotos-de-compras.md` (§11 y §12); aquí queda lo que un lector futuro podría cuestionar. La ficha 08c no está construida: son decisiones de diseño, no código.

- **100 · Las fotos de una línea se suben por las dos vías.** Al registrar la compra (en cuanto la línea esté guardada) y después, desde Compras, Fotos o el detalle; mismo componente y misma API. Respuesta de Javier: «El comprador podría subir la foto al momento de ingresar la compra o en un proceso.» Obliga a `0.13.1` a montar el mismo componente de fotos en su formulario de línea. *Descartado:* una cola local de fotos antes de guardar la línea (choca con la PWA, que no escribe sin conexión).
- **101 · Los proveedores de COTV los carga Claude, una sola vez, sin importador con pantalla** (Javier: «Tú los importas»). Son 34 proveedores y 26 contactos; un importador costaba una tanda completa de backend y frontend más su mantenimiento para usarlo una vez, y la carga única cuesta una columna (`proveedores.clave_origen`) y medio día. Pasa por la misma función que la ficha y por el mismo esquema; los datos bancarios de COTV no se leen.
- **102 · El costo unitario de una compra se toma siempre como FOB** (Javier: «Sí, sin marcar nada»). El incoterm habitual del proveedor solo informa y no cambia ningún cálculo. *Descartado:* marcar «CV aproximado» en las compras CIF.
- **103 · Cualquier usuario crea y edita proveedores y cada cambio queda en `proveedor_eventos`, inmutable** (Javier eligió la opción del revisor). Desactivar, eliminar y marcar intercompany siguen siendo del planner. Mismo patrón que `compra_eventos`, con trigger contra `UPDATE`, `DELETE` y `TRUNCATE`.
- **104 · Al corregir una compra importada (cancelar y reimportar, decisión 57), la línea nueva puede traer en un toque las fotos de la versión cancelada** (Javier eligió el botón). Se copian; las de la compra cancelada no cambian. Solo para líneas con clave de importación.
- **105 · En el sistema real solo entran datos reales traídos de COTV, nada inventado.** Los datos sintéticos viven solo en local y en las pruebas.
- **106 · Lo que ya existe en COTV entra por cargas idempotentes con clave de origen, ensayadas completas en local y corridas una sola vez.** Primero proveedores y contactos (C1, al cerrar la entrega E1 de 08c); después, compras con descripción, modelo y fotos (C2). Nada se escribe en tablas a mano: cada carga usa las funciones de producción. Después de C2 ya no se puede deshacer (las compras solo se cancelan), por eso se ensaya completa. Solo `SELECT` sobre COTV; sus datos y los lotes viven en el *scratchpad* de la sesión y nunca en el repositorio.

## 2026-11-04 · M8: la carga inicial de compras se arma desde COTV y sigue siendo solo de admin y planner (decisión 107)

**Contexto.** La ficha 08c (§12.8, G1) preguntaba si las compras de los dos viajes de COTV ya estaban en una carga inicial de Javier, porque cargarlas dos veces las contaría doble en el flujo.

**Decisión (Javier, 2026-11-04).** «Para la carga inicial lo hacemos nosotros, por ejemplo trayendo de COTBV.» La carga inicial de compras se arma **desde COTV, la hace Claude con Javier**, y no hay otra carga previa ajena: G1 queda resuelta en el sentido «no hay otra carga». El camino de enlazar los ítems de COTV con líneas ya cargadas queda solo como respaldo si Javier aporta después otra carga. La carga inicial (`carga_inicial = true`: compras ya hechas, confirmadas, con recibidas) **sigue siendo solo de admin y planner**; el comprador que la intenta recibe `403`.

**Por qué.** La carga inicial crea compras confirmadas que entran de inmediato al flujo y al IMI; es una operación de una sola vez que conviene que supervise quien responde por los números. **Siguen abiertas G2 (mes de llegada, que COTV nunca guardó), G3 (llaves para copiar las fotos) y G4 (compras intercompany de COTV)**, y solo bloquean la carga C2.

**Descartado.** Abrir la carga inicial al comprador (decisión 108: él usa el importador normal).

## 2026-11-04 · M8: el comprador puede usar el importador normal de compras (decisión 108)

**Decisión.** `POST /api/compras/importar` queda abierto a los tres roles con `carga_inicial = false`: las compras nuevas entran en **borrador**, a nombre de quien importa y con origen `comprador`, y no cuentan en el flujo hasta que se confirmen. Con `carga_inicial = true` el comprador recibe `403`. El guard es `requireUser` y la regla vive en `puedeImportar` (`src/lib/compras/permisos.ts`). Está construido en `0.16.0 · M8 b`, antes de `0.13.1` y de M9a, porque es independiente del resto de escrituras de compras (que siguen siendo de admin y planner hasta M9a).

**Por qué.** Los compradores son quienes cargan las compras de sus viajes y el importador es la vía masiva que ya existe; sin ella, con 0 planners activos, solo el admin podría subir un archivo. El borrador no toca el flujo, así que el riesgo de que un error ensucie el IMI es bajo.

**Descartado.** Esperar a M9a (retrasaba la carga de los viajes abiertos); abrir también la carga inicial (decisión 107).

## 2026-11-04 · M8: el comprador puede ingresar cualquier marca, GM o proveedor; solo agrega líneas a su propio borrador (decisión 109)

**Decisión (Javier, 2026-11-04).** El comprador puede ingresar compras de **cualquier marca, género × mundo o proveedor**: sin restricción de propiedad y sin tope de proveedores nuevos por archivo. La razón es de negocio: en las negociaciones se hacen **compras cruzadas por paquetes** (una sola negociación con un proveedor cubre marcas de varios compradores). Esto aplica la decisión 28 sin cambios: el responsable de un género × mundo es un filtro, nunca un permiso. **La única restricción** es sobre compras que ya existen: un comprador solo puede **agregar líneas a su propio borrador**; si la referencia ya existe y está confirmada, es de otra persona o está sin dueño, esas filas se omiten (`compra_no_borrador`) y debe usar otra referencia o agregarle líneas desde la compra. Admin y planner siguen agregando líneas a una compra existente tal como esté.

**Cómo se hace cumplir.** En dos capas. La previsualización omite las filas hacia una compra ajena o confirmada; la función `importar_compra` lo vuelve a comprobar bajo candado (migración `0034`, aplicada en Vector2) con `restringido` en el actor, y además lo deduce sola si el `perfil_id` es de un comprador, de modo que un descuido del backend no la desactiva. El rechazo ocurre antes de crear nada. Una compra cancelada no cuenta: se crea una nueva, como siempre.

**Por qué.** El hallazgo de seguridad A1/A2 de 08b-1 mostró que, sin esta restricción, un comprador podía agregar líneas a una compra **confirmada** ajena (y por tanto mover el flujo) usando solo el importador normal. Prohibir marcas o proveedores habría roto las compras cruzadas; la restricción por estado y dueño protege lo confirmado sin estorbar el trabajo.

**Descartado.** Limitar al comprador a sus marcas o géneros × mundos (choca con las compras cruzadas); un tope de proveedores nuevos por importación; que el comprador no pueda agregar líneas a ninguna compra existente (impedía completar su propio borrador).

## 2026-11-04 · M8: la descripción y el modelo de una línea no pasan por la `revision` de la compra (matiza la decisión 60; propuesta 88 de 08c)

**Decisión.** Cuando se construya la entrega E1 de 08c, la descripción y el modelo de cada línea de compra se protegen con el candado de la línea y los valores previos (`editar_ficha_linea`, con `p_antes`), **no** con `compras.revision`. No suben la revisión de la compra, no escriben `compra_eventos` ni cambian la huella del flujo. Las fotos de una línea tampoco. **Matiza la decisión 60** («toda mutación de compras va por función transaccional con `revision`, pertenencia y evento») solo para esos dos campos de texto: el resto de la mutación de compras sigue como estaba.

**Por qué.** Fotos es la pantalla que más se usa desde el celular y en la feria; si subir una foto o corregir un modelo subiera la `revision`, cada uno daría un `409` falso a quien tiene la compra abierta en otra pestaña, por cambios que no afectan cantidades ni fechas. El candado de la línea y la comparación con el valor previo evitan pisar un texto ajeno sin ese costo.

**Estado.** Registrada ahora porque la ficha 08c la define; **no está construida** (E1 sigue en especificación). El número 88 completo (reducción y almacenamiento de fotos) se registra al construir E1.

**Descartado.** Subir la `revision` en cada edición de ficha de línea (los `409` falsos); dejar la descripción y el modelo sin ningún candado (pisaría texto ajeno).

## 2026-11-04 · M7 (07f): «Ver por tienda» muestra el año en curso dos veces y no inventa soles del cierre (decisión 110)

**Decisión.** La tabla de venta por tienda de un género × mundo (GM) muestra el año en curso en dos columnas: **«2026 ene–sep (real)»**, con unidades y soles, comparada con «2025 ene–sep» (los mismos meses), y **«2026 cierre vigente»**, **solo en unidades**, comparada con el 2025 completo. El cierre vigente es lo que M7 usa para armar `B`, la base del año siguiente. **No se muestran soles del cierre vigente** (pregunta abierta 1 de la ficha, aplicada por defecto con la recomendación; Javier puede cambiarla).

**Por qué.** El real es el único dato duro y es el que se puede comparar de igual a igual con el año anterior; el vigente es el número sobre el que se aplica el crecimiento y mostrar solo el real no cuadra con `B`. Mostrar solo el vigente escondería qué parte es proyección. Los soles del vigente no existen: M7 proyecta unidades, y un precio medio por tienda sería una cifra inventada que parecería real.

**Descartado.** Mostrar solo el real (no cuadra con `B`); mostrar solo el vigente (esconde lo proyectado); un S/ estimado del cierre con el precio medio ene–sep de la tienda (se puede añadir después, rotulado «estimado», si Javier lo pide).

## 2026-11-04 · M7 (07f): el vigente por tienda de las mismas tiendas es una atribución informativa que cuadra exacto con `Σ B` (decisión 111)

**Decisión.** Para cada tienda que entra a la base de 2027, el «cierre vigente» se calcula así: las tiendas que **entran** (abrieron en el año anterior al en curso y ya están en la base) usan su vigente exacto, el de sus filas de tienda; lo que queda de `Σ B` se reparte entre las tiendas **mismas** en proporción a su real ene–`k` del año en curso en ese GM (reparto entero por mayor resto, empates por código), con el mismo criterio que M7 usa en `aporteSaliente` para una tienda que sale. Lo que no se puede repartir (todas las mismas con venta 0, o un resto negativo) va a una fila **«Sin atribuir a tienda»** dentro de la base. El invariante es `Σ vigente(base) + sin atribuir = Σ B`, exacto en enteros, y es el `agregado.base` de la misma celda en la pestaña. Por eso la cifra por tienda se rotula «estimado». El cuadre no depende de que la venta de hoy sea la del cálculo: si se republicó un mes, solo cambia cómo se reparte entre tiendas.

**Por qué.** Javier preguntó «¿qué estoy evaluando? ¿mismas tiendas?» frente a una base que sumaba tiendas sin decir cuáles. M7 no guarda el vigente por tienda, así que se reconstruye; lo importante es que la suma sea exactamente la base que ya aprobó, y que lo estimado se vea como tal.

**Descartado.** Repartir fila por fila (exige venta por fila × tienda × mes, unas 90 000 tuplas por GM, y el límite de 8 s de PostgREST); mostrar la tabla sin el vigente por tienda (no respondería a la pregunta); repartir la base corregida del Niño `B'` por tienda (queda fuera de alcance: la cabecera solo la cita).

## 2026-11-04 · M7 (07f): una función de lectura nueva, `venta_tienda_nodos`, con unidades y soles por tienda y mes, sin CD (decisión 112)

**Decisión.** La migración `0033` agrega solo la función `venta_tienda_nodos(p_gml_ids, p_desde, p_hasta)`: lee `venta_stock_vigente` (cargas publicadas) de las equivalencias de unos nodos, solo de tiendas de tipo `Tienda` (el CD nunca entra) y solo `unidades` y `venta_soles`, y devuelve una serie por tienda y mes más las cargas del rango. Recibe nodos y no «género y mundo» para que sirva igual a una celda GM y al Resto. Sin tablas ni columnas nuevas; `service_role` solamente. Medida: unos 38 KB por documento, 0,7 a 0,9 s en MUJER × URBANO y 1,3 a 2,1 s en el Resto en caliente (el presupuesto de la ficha era 1 s; queda dentro de los 3 s en frío). La palanca si molesta es bajar `ANIOS_ATRAS_VENTA_TIENDA` de 3 a 2.

**Por qué.** Ninguna función existente sirve: `venta_genero_mundo` no trae soles y es de M6; `venta_lineas_ia` no trae tienda ni soles por diseño; `venta_proyeccion` calcula por fila × tienda × mes (varios MB) y arriesga el corte de 8 s; `venta_mensual_tienda` no corta por GM y trae el CD; una consulta directa a `venta_stock_vigente` supera el corte de 1 000 filas de PostgREST.

**Descartado.** Reutilizar `venta_proyeccion` (tamaño y tiempo) o `venta_genero_mundo` (sin soles, de otro módulo).

## 2026-11-04 · M7 (07f): la ruta de venta por tienda es solo de planner y admin; la decisión 99 no se extiende a la proyección (decisión 113)

**Decisión.** `GET /api/proyeccion/proyecciones/[id]/crecimientos/por-tienda` usa `requirePlanner`: admin y planner leen; el comprador recibe `403` y sin sesión, `401`. **La decisión 99** (el comprador ve venta y stock **del flujo**) **no se extiende a los datos de la proyección**: la venta por tienda y año de un GM es un dato de Planificación, y el comprador no ve Planificación.

**Por qué.** La pantalla vive en la pestaña Crecimientos, a la que el comprador no entra, así que abrirle la ruta no le daría nada en la interfaz y sí dejaría una vía por URL a cifras de la proyección que el producto no le muestra. El primer borrador usó `requireUser` apoyándose en la 99; QA lo marcó como más permisivo que la ficha y se corrigió. Si Javier quiere que los compradores vean Planificación, es un cambio de permiso de todo el módulo que se decide aparte, no de esta ruta.

**Descartado.** `requireUser` por analogía con el flujo (más permisivo que la pantalla); una excepción solo para esta ruta (daría datos que la interfaz no ofrece).

## 2026-11-04 · M7 (07f): «Ver por tienda» también en el Resto (decisión 114)

**Decisión.** Además de cada celda de HOMBRE y MUJER por mundo, el Resto (todos los géneros no detallados) tiene el botón «Ver por tienda» (`gm=resto`); el Total no lo tiene. Es la pregunta abierta 2 de la ficha, aplicada por defecto con la recomendación; Javier puede quitarla (se borra el botón y el valor `resto`, sin más cambios).

**Por qué.** Es el mismo contrato: la función recibe nodos, y el Resto también tiene una base `Σ B` que Javier aprueba y quiere ver. El costo es de tiempo: en caliente tarda 1,3 a 2,1 s, más que el presupuesto de 1 s, y queda anotado como pendiente.

**Descartado.** Solo HOMBRE y MUJER (el Resto quedaría con una base que no se puede abrir); un «Ver por tienda» del Total (mezcla tiendas de todos los géneros sin una base que cuadrar).

## 2026-11-06 · M8 (08b-1b): fechas logísticas del embarque, línea de tiempo y número de OC (decisiones 115 a 121, vigentes)

Propuestas el 2026-11-05 en la ficha `docs/modulos/08b-fechas-logisticas.md` (revisión 5: la revisión 4 con la revisión independiente del `arquitecto-revisor` integrada y las respuestas definitivas de Javier del 2026-11-05 sobre la jerarquía de compras, la carga de COTV, la OC repetida, lo al barrer y el ingreso por confirmar). **Están vigentes desde el 2026-11-06**: la entrega 08b-1b está construida (`0.17.0 · M8 b`, migración `0038` aplicada en Vector2) y se registran con el número que se les reservó. Las decisiones 122 a 126, que salieron al construir, están al final de esta entrada. **La siguiente libre es la 127.**

- **115** · **El mes del flujo es el del ingreso al stock.** `fecha_llegada_estimada` conserva su significado de origen (Ingreso CD, la llegada al CD) y sigue obligatoria; el ingreso al stock es una columna nueva (`fecha_ingreso_estimada`, nula = el día del Ingreso CD); `periodo_llegada` = mes de `coalesce(real, ingreso, Ingreso CD)`, cambiando la expresión de la columna generada con `set expression` (`vector-two` es PostgreSQL 17.11, verificado; sin plan B). **El mes de una asignación es `mesDeDestino(embarque, paquete) = coalesce(paquete.periodo_ingreso, embarque.periodo_llegada)`**, una sola regla en TypeScript y SQL para los planes de movimiento, los avisos, los dos importadores, la línea de tiempo, la I2 de `aplicar_movimiento_agrupador` (sobre todas las asignaciones activas de los embarques del plan), `embarque_con_recepciones` (por asignación) y `agrupadores_desalineados` (misma firma). Los códigos `aamm##` de embarque y de paquete toman el mes del Ingreso CD. Precisa la **83**.
- **116** · Reprogramar exige motivo y causa (catálogo con `pago`, `cola_conteo`, `programacion`, `correccion`…); completar una fecha vacía, confirmar un hito o que el ingreso sin fijar siga al Ingreso CD, no. Contadores y retraso derivados de los eventos, sin contar `correccion` ni `programacion`. «Ya ocurrió» con `hito_confirmado`: exige la fecha del hito confirmado, no futura; los anteriores sin fecha quedan «ocurrió sin fecha» (Javier, P3). Solo zarpe > Ingreso CD, arribo en un embarque local y hora sin fecha bloquean. El `PATCH` de un embarque nunca cambia ni vacía fechas (corrige el defecto que borraba la salida).
- **117** · Compras de COTV: **una compra por proveedor y viaje** (Javier: «solo por proveedor + viaje»; una compra es una OC y un proveedor puede tener dos OC en un viaje), con `REFERENCIA = COTV-{codigo_viaje}-{supplier_id}`, `LINEA_ORDINAL` por orden de registro, **una sola `FECHA_COMPRA` por grupo = el día en Lima del registro del ítem más antiguo** (`created_at`, no `purchase_date`, que es el día en UTC), columnas informativas `DIA_REGISTRO` e `ITEM_COTV`, su `VIAJE`, **`LLEGADA = 2026-12`** y sin embarque (Javier: «inicialmente ponle a todo llegada en diciembre»). Si un proveedor tuvo dos OC en el viaje, Javier parte el grupo editando `REFERENCIA` antes de importar; después, una agrupación mal hecha se corrige cancelando y reimportando (dividir, unir o mover líneas entre compras es mejora de `0.13.1`). Cuentan en diciembre como cualquier entrega sin embarque y Javier las reparte por proveedor entre los embarques reales con «Asignar» por unidades, que mueve unidades dentro de la misma línea (sin doble conteo). Sin embarque ni mes provisional. El origen (California o Nueva York) es un dato de texto del embarque. Si de un embarque solo se sabe el mes, su fecha es el día 15. Responde G2 de 08c §12.8 y cambia 08c §12.2 b y §12.5.
- **118** · Pagos: causa de la reprogramación, no un campo (Javier, P2).
- **119** · El ingreso al stock **lo fija Javier** (Javier: «yo defino la fecha esperada de ingreso»), sin días de cola ni parámetros: por embarque (nulo = Ingreso CD) y **por paquete** (ingreso propio). Lo al barrer se programa por paquete, todo junto o por partes en varios paquetes con fechas distintas («soportar las dos formas»), y se reparte de nuevo con la temporada del mes nuevo y la misma versión de M12 (decisión 86). **Nunca antes de la llegada** (Javier: «nunca antes de la llegada y te avisa»): el ingreso propio de un paquete no queda antes de `coalesce(real, Ingreso CD)` de su embarque; si un cambio lo dejaría antes (fijarlo, atrasar el Ingreso CD, mover el paquete y, en 08b-2, el ingreso real), se sube a ese día y se avisa, sin rechazar. Levanta «fecha propia del paquete», que 08b §7 dejaba fuera, solo para el ingreso.
- **120** · **Línea de tiempo por compra con seis hitos** (pedido de Javier con su reporte ⚪🔵🔴⚫🚀): Orden de compra (`compras.fecha_compra`), Zarpe, Arribo, Ingreso CD, **Inicio operativo** (nuevo: fecha más hora opcional en dos columnas, no `timestamptz`) e Ingreso al stock. Los cinco logísticos viven en el embarque y la compra los hereda, sin fechas propias por compra; una compra repartida tiene un tramo por embarque y paquete, y lo sin embarque es su propio tramo. Estados `real`, `sin_registrar`, `vencido`, **`por_confirmar`** (Javier: un ingreso al stock pasado con la mercadería ya en el CD se muestra «Por confirmar» y no «Vencido» hasta que exista «Recibir embarque»), `previsto`, `pendiente` y `no_aplica`, siempre en texto además del color. Un hito confirmado nunca queda con fecha futura (se comprueba en todo guardado) y `hito_confirmado` y `causa` tienen `check` en la base. Se ve en el detalle de la compra, como «Próximo hito» en la lista de Compras, en el embarque y en la hoja `LINEA_DE_TIEMPO` del Excel.
- **121** · **Número de OC aparte del código X y de la referencia; una OC es una compra** (Javier: «inicialmente una nueva compra a un proveedor debe iniciar con un código X, pero luego debo poder incluir el número de la OC»). El código X es `compras.numero` (inmutable). La OC real va en `compras.numero_oc` (nueva, nula, ≤ 40), **única por proveedor entre compras no canceladas** (índice único parcial `compras_proveedor_oc_uidx` sobre `proveedor_id, upper(btrim(numero_oc))`; Javier: «bloquear en el mismo proveedor, avisar en otro»): repetida en el mismo proveedor da `409 oc_repetida`; en otro proveedor, solo el aviso `oc_de_otro_proveedor`. Se edita con `editar_oc_compra`, que responde `sin_cambios` a un reintento, compara el valor previo, **no sube `compras.revision`** (como `editar_ficha_linea` de 08c; matiza la 60) y deja el evento `editar_oc`. La `referencia` del importador nunca se edita, para no romper la reimportación. El importador de compras suma la columna `OC`, fuera de la huella; vacía no borra; repetida en el proveedor no se aplica. **Permisos asimétricos a propósito**: en pantalla los tres roles editan la OC de cualquier compra no cancelada, una a una; por archivo, el comprador solo en compras nuevas o en su borrador (decisión 109), para no pisar OC ajenas en lote.

Decisiones que salieron al construir (QA contra Postgres real y auditoría de seguridad; detalle en la ficha 08b-1b, §13):

- **122** · **Fijar, cambiar o soltar el ingreso propio de un paquete siempre exige motivo y causa, también la primera vez** (`POST /api/compras/paquetes/[id]/ingreso`: `409 motivo_requerido` y `409 causa_requerida`). Precisa la 116, que dejaba sin motivo el «completar una fecha vacía»: el ingreso propio de un paquete es una **programación** que Javier decide y puede mover un lote al barrer a otro mes y otra temporada, así que la primera vez ya es una reprogramación de lo que el embarque tenía por defecto. La causa `programacion` existe para eso y no suma al contador de retrasos. *Descartado:* tratar la primera fijación como completar (dejaba cambiar el mes de un lote sin ninguna traza).
- **123** · **`POST /api/compras/embarques/[id]/fecha` queda como alias de una versión y escribe la causa `otro`.** Cubre solo a las pestañas que estaban abiertas durante el despliegue; el reemplazo es `/fechas`. **Se borra en la versión siguiente** a `0.17.0 · M8 b`. *Descartado:* dejarlo sin causa (el historial tendría eventos de reprogramación sin causa) o borrarlo ya (una pestaña abierta fallaría a media operación).
- **124** · **`POST /api/compras/embarques/[id]/paquete` (mover una tanda a un paquete) exige la huella de la vista previa solo si el movimiento cambia algún mes.** Si el mes no cambia, no hay efecto sobre el flujo que previsualizar y pedir la huella solo daría `409 plan_cambio` falsos; si cambia, sin huella el servidor no puede garantizar que Javier vio lo que se guarda Lleva siempre motivo y causa cuando reprograma, y unidades.
- **125** · **Cambiar o quitar el número de OC de una compra exige motivo, comprobado en el servidor y sin restricción por rol** (hallazgo F2 de seguridad). Registrar la OC por primera vez no lo exige. Los tres roles siguen editando la OC de cualquier compra no cancelada (decisión 121): el motivo es trazabilidad, no un permiso. *Descartado:* limitar el cambio o el borrado de la OC a admin y planner (contradice la 121 y, con 0 planners activos, solo el admin podría corregir una OC mal escrita).
- **126** · **Matiza la decisión 94 y 08b §2.9 con lo que hizo la migración `0036`.** El orden global de candados viaje, embarques y compras se mantiene, pero viajes y embarques se toman con **`for no key update`** y no con `for update`: `for update` choca con el `for key share` que toma una clave foránea al insertar una fila hija (los eventos con `viaje_id`) y producía interbloqueos `40P01` entre `asignar_viaje_compras` y `aplicar_movimiento_agrupador`. Las compras conservan `for update`. La `0038` parte de las funciones de la `0036` y respeta esta regla; 08b-1b la declara en su ficha (§10, punto 8). *Descartado:* mantener `for update` y reintentar el `40P01` en la API (deja un 500 genérico en el primer intento y no arregla la causa).


## 2026-11-07 · M8 (08c E1): decisiones 87 y 88 registradas al construir proveedores y fotos

Las dos estaban reservadas en la entrada del 2026-11-03 («Numeración de decisiones de 08b y 08c») y su texto completo está en la ficha `docs/modulos/08c-proveedores-y-fotos-de-compras.md`, §9.1. Se registran ahora porque E1 ya está construida (`0.18.0 · M8 c`). **Siguen reservadas la 89 y la 90** (parámetros de precio versionados y proforma externa de un solo proveedor, de E2) **y la 91** (qué no se trae de COTV).

- **87 · Proveedores es un maestro de Compras, compartido por todos los viajes.** La ficha y los contactos se guardan en una sola función transaccional (`guardar_proveedor`) con `revision`; `proveedor_contactos` pasó de la `0028` de M9a a esta entrega. Cualquier usuario crea y edita; marcar intercompany, desactivar y eliminar son del planner y del admin (decisiones 28 y 103). El aviso de parecido compara los nombres sin la razón social. *Por qué:* el comprador es quien conoce a los proveedores en la feria y no debe esperar a un planner para darlos de alta; lo que sí cambia la clasificación de una compra (intercompany) o quita un proveedor de la vista se queda con el rol que responde por ello.
- **88 · Las fotos de una línea se reducen en el navegador, suben por un route handler con guard y viven en un bucket privado sin políticas.** Como máximo tres activas por línea, de 800 px de lado largo (≤ 400 KB) más una miniatura de 320 px (≤ 60 KB); el servidor valida que sean JPEG y les quita EXIF y GPS. La miniatura se sirve por la API y la foto grande con una URL firmada de una hora generada en el servidor. Quitar borra los archivos y conserva quién y cuándo; una limpieza de solo admin recoge los archivos huérfanos. Subir o quitar una foto no toca la `revision` de la compra ni el flujo, y editar la descripción o el modelo de una línea se protege con el candado de la línea y los valores previos (ya registrado el 2026-11-04, matiza la decisión 60). *Por qué:* COTV dejaba a cualquier usuario con sesión leer y borrar cualquier foto desde el navegador, con políticas abiertas en Storage; aquí el navegador nunca habla con Storage. *Cambios al construir:* la miniatura se cachea 5 minutos y no un día (decisión 131) y la validación de JPEG rechaza metadatos entre scans (R2 de la ficha, hallazgo H-1).

## 2026-11-07 · M8 (08c E1): decisiones tomadas al preparar la carga desde COTV, al construir y al auditar (127 a 133)

Registradas al cerrar E1 con el número siguiente libre (la 126 era la última). El porqué de cada una está donde se tomó; esta entrada deja lo que un lector futuro podría cuestionar.

- **127 · En la carga desde COTV, el mundo `TT` de las necesidades se carga como `CASUAL`.** `TT` no es uno de los cinco mundos de Vector2 (CASUAL, URBANO, DEPORTIVO, FORMAL y RI), y la ficha 08c daba por hecho que los mundos de COTV eran los mismos cinco (§12.1, patrón 6). Sin esta equivalencia, esas líneas saldrían del importador como filas a corregir una por una. *Descartado:* dejar `TT` sin mapear y que Javier lo corrija en la planilla. *Nota del documentador:* el motivo de elegir `CASUAL` y no otro mundo lo dio quien tomó la decisión y no consta con más detalle en el repo; conviene que Javier lo confirme al recorrer la planilla C2.
- **128 · Las 75 marcas de COTV que no existían en Vector2 se crearon con una agrupación propuesta, y tres variantes de nombre quedaron fuera.** En COTV la marca es texto libre, y una marca desconocida bloquea la fila en el importador (`marca_desconocida`). Se crearon con la agrupación que se les propuso (cada una editable después en Maestros → Marcas). Las tres variantes (escrituras distintas de una marca que ya existe) no se crearon, para no duplicar marcas: Javier decide si se corrige el nombre en la planilla o si se unen con un conjunto de 02b. *Descartado:* crearlas todas (tres marcas duplicadas que luego habría que unir) o dejar las 75 sin crear (75 filas rechazadas).
- **129 · El dato extra de un contacto de COTV que no cabe en sus campos va a la nota del proveedor.** Los campos del contacto de Vector2 tienen topes (nombre 120, cargo 80, teléfono 40, correo 120) y un teléfono o un correo no válido se anula con aviso (ficha §12.2 a). En vez de recortar o perder lo que sobra, se conserva como texto en la `nota` del proveedor. *Descartado:* cortarlo y avisar (se pierde); ampliar los campos del contacto (cambia el modelo por casos aislados de una sola carga).
- **130 · Compras → Fotos filtra por el `viaje_id` que manda la pantalla y la API nunca lee la cookie del viaje activo.** La ficha 08c decía «sin `viaje_id`, el viaje activo de la cookie» (§3.3), lo que contradice la regla R22 de 08b («la cookie del viaje activo no es permiso, ninguna ruta de la API la lee y una cookie inválida se ignora»). Prevalece la R22: la pantalla lee la barra de viaje activo y manda `viaje_id` (`todos` o ausente significa sin filtro por viaje). La ficha se corrigió en §3.3, §3.4 y §3.5 para que E2 y E3 hagan lo mismo. *Descartado:* leer la cookie en el servidor (rompe R22 y mezcla un filtro de comodidad con algo que parece un permiso).
- **131 · La miniatura se cachea 5 minutos, privada: `Cache-Control: private, max-age=300`.** La ficha pedía `private, max-age=86400, immutable` para no volver a bajar las miniaturas cada vez que se abre Fotos en el celular. La auditoría (H-2) señaló que en un equipo compartido la miniatura quedaba un día en la caché de disco tras cerrar sesión y que una foto quitada seguía a la vista hasta 24 horas, contra la regla de que nada de la API queda en caché. Cinco minutos cubren la navegación normal dentro de una sesión de trabajo y acotan lo anterior. *Descartado:* `no-store` (cada apertura de Fotos bajaría todas las miniaturas) y `immutable` con un día (lo que se corrigió).
- **132 · `Permissions-Policy` queda en `camera=(self)` hasta probar el botón [Cámara] en un teléfono real.** El botón es un `<input type="file" accept="image/*" capture="environment">` y la ficha decía pasar a `camera=(self)` solo si `capture` fallaba con `camera=()` (§6, punto de la cámara). Nadie lo ha probado en un teléfono, así que `6bef6f6` la dejó abierta al propio origen por precaución. La auditoría (H-3) advierte que no hace falta con la implementación actual y que ante un XSS futuro abriría la cámara; `(self)` no la abre a terceros (la CSP prohíbe marcos). **Pendiente:** probar con `camera=()` en Chrome Android y Safari iOS (sección R del checklist) y, si funciona, volver a `camera=()` y ajustar `tests/seguridad.cabeceras.test.ts`. *Descartado:* dejarla abierta sin probar.
- **133 · La `NOTA` de la planilla de COTV se corta a 200 caracteres por línea y se avisa.** La ficha decía hasta 500 (el tope de la nota de la compra), pero el importador guarda la nota en cada línea (`compra_lineas.nota`, `MAX_NOTA_LINEA` = 200), la corta en silencio y deja nula la nota de la cabecera. La planilla ahora corta al tope real y avisa `nota_cortada` en vez de entregar una nota que el importador recortaría sin decir nada (`7f21e23`). Corregido en la ficha 08c §12.2 b y en 08b-1b §2.7. *Descartado:* mantener 500 y dejar que el importador corte en silencio.

**Pregunta abierta para Javier (sin número, no está decidida): H-4, ¿quitar una foto borra el archivo al instante o a las 24 horas?** Hoy cualquier rol, incluido el comprador, borra el archivo al instante y no hay vuelta atrás; para las fotos que lleguen de COTV tampoco se pueden volver a cargar (la clave de origen queda marcada como ya cargada). La alternativa es dejar el borrado de los archivos a la limpieza de 24 horas: la foto quitada deja de verse igual, pero hay un día para deshacer un error. Mientras no decida, rige el borrado inmediato de la ficha.

## 2026-11-10 · M14: tablero de aprobación de dirección (decisiones 134 a 148, vigentes)

Propuestas en la ficha `docs/modulos/14-dashboard-aprobacion-direccion.md` (§10), revisadas dos veces por el `arquitecto-revisor` y por el coordinador (§12.1 y §12.2 de la ficha) y aceptadas por Javier el 2026-11-10, que además decidió tres cosas: **la aprobación de dirección no bloquea el cierre ni las compras, solo avisa**; **los soles vendidos son reales y lo proyectado se valoriza al precio medio de 12 meses, rotulado «estimado», con el stock y sus meses de cobertura**; y **se autoriza la migración `0041`**. **Están vigentes desde el 2026-11-10**: el módulo está construido (`0.19.0 · M14`, migración `0041` aplicada en Vector2). El texto es el final, ajustado a lo construido; donde la construcción cambió algo, se dice. Las decisiones 145 a 148 salieron al construir, de QA y de la auditoría de seguridad. **La siguiente libre es la 149.**

- **134 · El tablero de dirección es de solo lectura sobre lo guardado, en unidades, con soles y cobertura de apoyo.** Suma los `meses` ya repartidos de la proyección y la venta publicada de las tiendas (el CD nunca entra en la venta; su stock solo en la cobertura sin tiendas elegidas); nunca recalcula ni reparte la proyección, así que lo que se ve es lo que M8 consume. Soles reales de los años vendidos; lo proyectado de cada línea × agrupación de marca, valorizado al precio medio de sus últimos 12 meses publicados (el del recorte si el par no vendió, y se dice cuántas unidades se valorizaron así), siempre con «estimado» al lado de cada cifra. Stock del último mes publicado y meses de cobertura con la definición de M8, como contexto («el índice con que se compra es el de Flujo mensual»). Los soles se calculan al mostrar y no salen del tablero: amplía la decisión 110 solo para esta pantalla. *Por qué:* Javier necesita ver el tamaño en dinero de lo que aprueba, pero M7 no proyecta soles y no debe empezar a hacerlo por un dato de apoyo. *Descartado:* guardar soles en la proyección; valorizar con el precio del mismo mes del año anterior (queda como pregunta abierta, §11 de la ficha).
- **135 · La agrupación de marca es filtro de primer nivel; la «marca» del tablero es la unidad de marca.** La venta de una unidad es exacta (todas las marcas de la unidad); lo proyectado se estima con `participaciones.por_marca` de la fila base, que M7 guarda por unidad. Una unidad a la vez en `0.19.0`; varias en la segunda entrega de M14 (reservada como `0.19.1`; tomará la siguiente versión libre, ver la nota de versión de la 149). *Descartado:* filtrar por la marca real (la proyección no guarda participación por marca real y una marca de un conjunto quedaría en cero). *Al construir:* ver 146 y 148.
- **136 · Atribución por tienda compartida con 07f.** Total anual del año en curso: la regla 111 con la misma función (`atribuirBase`) y las mismas entradas, de modo que el 2026 cierre de una tienda misma es el mismo número que en «Ver por tienda»; lo que la base resta por las tiendas que salen se les atribuye a ellas (salvo que haya filas sin base `B`, en cuyo caso va entero a «sin atribuir»). Año siguiente: en proporción a esa base atribuida. Mes a mes: real exacto de enero a `k`; de `k+1` en adelante, ajuste biproporcional con la participación del mismo mes del último año completo (una tienda sin año completo sigue la forma de la red), en enteros por pisos y dos pasadas deterministas, sin mes absorbente ni arrastre, sin celdas negativas y cuadrando con el mes del bloque y con el total de la tienda. El «sin atribuir» de un mes puede ser negativo y se muestra con su signo; nunca se resta de una tienda. Siempre rotulado «estimado» y con la participación a la vista. Extiende la 111; 07f no cambia. *Al construir:* la fila mensual «sin atribuir» lleva como total la suma de sus meses (lo que se ve), solo sale si algún mes no es cero, y una nota al pie explica los meses negativos y la diferencia con el «sin atribuir» anual.
- **137 · La aprobación de dirección es un registro de solo inserción atado a una huella de cifras por contenido.** El estado se deriva al leer y manda la más reciente de la proyección (una anterior no revive); «con observaciones» cuenta como vigente; cerrar sin cambiar cifras no invalida. La huella usa la `clave` de cada fila y no sus ids: dos proyecciones con las mismas cifras tienen la misma huella, pero la aprobación no se transfiere a una copia (el tablero dice «idéntica a lo aprobado»). El `resumen` guardado y la huella son del mismo estado (lo exige un `check`) y la función de registro recalcula la huella y rechaza (`409 huella_distinta`) si no es la que vio el admin. La fórmula lleva versión (primera línea `v|1`, `VERSION_HUELLA = 1`): cambiarla invalida todas las aprobaciones vigentes a la vez y solo se hace con una decisión explícita que suba la versión en el mismo commit. Una proyección con aprobaciones no se elimina (`409 tiene_aprobaciones`: se archiva). *Descartado:* columnas de aprobación en `proyecciones` (una proyección tiene varias aprobaciones y la pregunta de auditoría es quién vio qué y cuándo); una huella por `proyeccion_id` (no permitiría decir «idéntica»).
- **138 · La aprobación no bloquea el cierre ni el flujo** (Javier, 2026-11-10). Avisa en Proyección y en Flujo mensual, solo para admin y planner: con la cerrada sin aprobación vigente o con la aprobación invalidada, aviso ámbar con quién cerró, cuándo y cuánto difiere de lo último aprobado (o «idéntica»); rechazada, aviso rojo con el motivo; con aprobación vigente, una línea de texto. *Descartado:* que cerrar exija aprobación (frena el cierre mensual y toca M7), que Compras solo lea una cerrada aprobada (cambia el contrato de M8 y puede dejar el flujo sin demanda) y que un rechazo reabra la proyección (una cerrada nunca se reabre). *Al construir:* el tono rojo para el rechazo es nuevo en el kit (`alerta`); la ficha solo pedía el ámbar.
- **139 · Solo el admin aprueba; sin rol nuevo; la tabla exige `rol = 'admin'`.** Admin y planner ven el tablero; el planner prepara la proyección y no aprueba su propio trabajo; el comprador no ve Planificación (decisión 113). Un rol `direccion` sería una migración y un módulo de permisos aparte.
- **140 · La migración `0041` es de M14 (`0041_tablero_direccion.sql`) y se retira su reserva para la tabla de agregados de venta**, que tendrá su propia ficha (grano carga × tienda × equivalencia, llenado al publicar la carga) y tomará la siguiente libre. No hizo falta: con el cuerpo reescrito, `tablero_venta` cumple en Vector2 (2,0 a 2,3 s y 120 KB sin filtros y por línea).
- **141 · Lo que bloquearía el cierre se muestra con las reglas de M7, nunca con una copia.** `filaBloqueaCierre` para contar filas y unidades; `motivoRechazoCerrar` en un bucle con exactamente los argumentos que arma `cerrarProyeccion`, para las causas, con sus códigos y mensajes del cierre; «desactualizada» se muestra como «Se puede cerrar igual». *Descartado:* `bloqueosDeLote` de 07g (sus mensajes son los del lote, no pasa `crecimientosCambiados` y trata «desactualizada» como bloqueo duro). Se pide aparte (`GET /api/direccion/bloqueos`), solo para proyecciones en trabajo, porque carga el contexto de cálculo de M7.
- **142 · El tablero abre la proyección que usa Compras (misma regla que M8) y compara por defecto con la última aprobada.** En enero abre la cerrada del año anterior, como el flujo; sin cerrada, la en trabajo más reciente. «Comparar con» toma la proyección de la aprobación más reciente que no sea un rechazo, si no es la mostrada. *Punto abierto:* esa aprobación puede ser de cualquier proyección, de modo que aprobar una copia lateral cambia la referencia con la que se compara la cerrada; queda para revisión del arquitecto (ficha, «Pendientes y puntos abiertos»).
- **143 · El desglose trae totales por elemento; la serie mensual de un elemento se ve eligiéndolo como filtro.** *Descartado:* series mensuales por elemento (1,15 MB por línea, medido).
- **144 · 2023 y 2026 se rotulan años del Niño desde `periodos_atipicos`;** el tablero destaca 2027 frente a 2025 (último año normal), dibuja «2026 sin Niño» derivado y compara la tendencia de la venta con el crecimiento declarado corregida del Niño (si solo la tendencia en bruto es negativa, la alerta baja a informativa y lo dice).
- **145 · En el puente, «Fijado a mano» es excluyente: solo lo que fijó una persona.** Suma `vigente − propuesta` de los registros con base `B` clasificados a mano (origen manual, sin lote ni propuesta de IA), con la misma clasificación excluyente de «Cómo se decidió» (lote, luego IA, luego origen). Lo aceptado de la IA, lo aceptado en bloque, lo aceptado tal cual sobre una propuesta que cambió al recalcular y lo escalado por tienda van en «Otras diferencias con la propuesta». El rótulo es fijo y la pantalla lo pinta tal cual. *Por qué:* la ficha original tenía una sola línea «decisiones a mano» que mezclaba las dos cosas, y una proyección con muchas filas aceptadas en bloque sobre propuestas viejas aparecía con «decisiones a mano» negativas que nadie había tomado (I-C de la segunda revisión). *Descartado:* un interruptor para sumar la IA a lo manual (dos lecturas de la misma cifra en una pantalla de aprobación).
- **146 · El desglose por marca lleva una fila «Sin participación por marca».** Junta lo proyectado que no es de ninguna marca (filas cuya fila base no trae `por_marca`) y el redondeo de repartir por participación; es «estimado», no se puede elegir como filtro, su venta es 0 y solo sale si su 2026 o su 2027 no es cero. Con ella, el total del desglose es exactamente el de las tarjetas. Con tiendas o un bloque elegidos, entre las marcas solo se reparte la parte de lo atribuido que tiene participación y el resto va a esa fila. *Por qué:* QA lo marcó como bloqueante: sin la fila, el total del desglose por marca no cuadraba con las tarjetas (R5). *Descartado:* repartir lo que no tiene participación entre las marcas que sí la tienen (inventa participación).
- **147 · Como máximo 2 lecturas pesadas de venta simultáneas por proceso.** Las de `tablero_venta` (el recorte, la venta sin filtros y la tendencia) pasan por un semáforo; las demás esperan en cola, por orden de llegada, hasta 5 s; si no entran, `503 lectura_lenta` con `Retry-After: 8` y el mensaje «Hay otras consultas pesadas del tablero en curso. No se guardó ningún cambio: vuelve a intentarlo en unos segundos». Vale también para el `POST` de aprobaciones, que lee la tendencia. *Por qué:* hallazgo medio de la auditoría: cada lectura cuesta unos 2 s de la base y un planner (o una pestaña que reintenta) podía lanzar muchas a la vez y dejar sin servicio al resto de la aplicación. Supone una sola instancia en Railway, como las cachés. *Descartado:* un límite por usuario (lo que se agota es la base, que es una sola para todos) o ningún límite confiando en la caché (cada filtro nuevo es una lectura nueva). Lo que sale de la caché no pide turno.
- **148 · Con una unidad de marca elegida, el cierre y los comparativos son estimados por participación.** Lo proyectado de la marca y lo vendido de enero a `k` (lo vendido guardado en la proyección por la participación de la marca) se rotulan «estimado», no «real»; la venta publicada (real de enero a `k'` y años anteriores) sigue siendo la real de la marca. Los comparativos que mezclan una cifra estimada con la venta real de la marca (2027 frente a 2025, cierre frente a años anteriores) llevan una advertencia: «tómalo como orientación». *Por qué:* QA vio que con marca el cierre se presentaba como real cuando la mitad venía de una participación. *Pendiente para la segunda entrega de M14* (reservada como `0.19.1`; tomará la siguiente versión libre): que lo vendido de enero a `k` salga de la venta real de la marca.

## 2026-11-21 · M7 (ajuste `0.19.1 · M7 g`): el recálculo guarda la decisión de las filas escaladas junto con sus meses; ninguna escalada baja de lo vendido; cerrar exige que los meses sumen el total (decisión 149)

- **149 · Una fila escalada se recalcula entera; ninguna queda bajo lo vendido; no se cierra con meses que no suman el total.** (1) Al recalcular, las filas de tienda con origen `escalada` (el reparto del total decidido de su tienda, regla 23) se guardan con su cifra nueva, su origen y su `propuesta_al_decidir`, junto con los meses que salen de esa cifra; las decisiones del planner (manuales, en bloque, de IA) siguen sin escribirse al recalcular. La firma de la decisión solo se toca si la fila no tenía decisión (toma la del total de la tienda) o si deja de estar escalada. (2) En el año en curso, el reparto del total de la tienda no deja ninguna fila escalada por debajo de lo que ya vendió; si lo vendido de las libres no cabe en lo que queda tras las fijadas, cada una queda en su piso y se avisa `fijadas_exceden`. (3) Es regla explícita que, en todo registro activo con meses, la suma de los meses es el total vigente (lo decidido o, si no hay, lo propuesto); «Cerrar» lo comprueba en filas base y de tienda y, si falla, responde `409 meses_descuadrados` con cuántas filas y de qué año, **sin poder forzarlo**, porque la cerrada es lo que Flujo y Compras leen mes a mes. *Por qué:* el recorrido de la proyección cerrada mostró filas de tienda con el total anual viejo y los meses de un reparto nuevo (fallo presente desde `0.10.0`): por tienda y en total cuadraba, fila a fila no. El piso hace falta porque sin él el arreglo (1) no basta: una escalada bajo lo vendido no puede sumar su cifra conservando los meses reales. *Descartado:* tratar la escalada como una decisión más y no tocarla al recalcular (el total de la tienda dejaría de repartirse con las propuestas nuevas y seguiría sin cuadrar con sus meses); repartir cualquier diferencia en el último mes (escondería el descuadre en vez de corregir su causa); dejar el descuadre como aviso forzable al cerrar. *Pendiente:* reparar los registros ya guardados de la proyección cerrada, que el arreglo no toca; necesita el visto bueno de Javier. *Versión:* el ajuste es `0.19.1 · M7 g` (parche sin migración, letra siguiente a la `· M7 f`); como las versiones no bajan, la reserva `0.19.1 · M14` para la segunda entrega opcional de M14 se retira y esa entrega tomará la siguiente versión libre al cerrar, con sufijo `· M14`.

## 2026-12-01 · M5 (ajuste `0.19.3 · M5`): la agrupación de una marca nueva se elige por marca (decisión 172)

- **172 · Cada marca nueva del reporte previo puede llevar su propia agrupación; la general queda como valor por defecto.** Pedido de Javier (2026-12-01, cargando octubre y noviembre): «aquí necesito elegir un agrupador por marca, no para todas las marcas». El alta automática sigue siendo la red de seguridad del punto 11 de la ficha de M5 (lo normal es cargar antes las marcas con su agrupación), pero ya no obliga a crear todas en un mismo nivel y moverlas después. La agrupación de una marca que no es comodín es la de su fila y, si no tiene, la de por defecto; sin ninguna de las dos no se carga (`422`). VARIOS, OTROS y SIN MARCA siguen yendo siempre a MID VALUE (regla 30). El alta sigue siendo todo o nada. *Descartado:* quitar el selector general (con decenas de marcas nuevas obligaría a elegir fila por fila) y dar a los comodines un selector (la regla 30 no cambia). Los números 150 a 171 están reservados para las decisiones propuestas en la ficha 07h.

## 2026-12-02 · M7 (07h, entrega previa `0.20.0 · M7 i`): corrección de cola larga del método 6, devolver la cola larga heredada y ocultar la propuesta con IA (decisiones 164 a 166 y 173)

Las tres primeras son las propuestas 164 a 166 de la ficha `docs/modulos/07h-plan-por-tienda.md` (§12), que dependían de las preguntas 1, 2, 3 y 5 que Javier respondió el 2026-11-24 (§11); quedan **vigentes desde el 2026-12-02** con el texto ajustado a lo construido. Las demás reservadas de la ficha (150 a 163 y 167 a 171) son de la mesa (`0.21.0 · M7 j`) y de la escritura de vuelta (`0.21.1 · M7 j`) y se registran al construirlas. La 173 es nueva. **La siguiente libre es la 174.**

- **164 · Corrección de cola larga del método 6: solo al resto del año, sin techo y con un mínimo de disponibilidad.** En el año en curso, una fila base con veredicto `revision` propone `max(porAvance, vendido + round(A_f · Σ_{m>k} c_m φ_m))`: la demanda corregida solo llena los meses que faltan, con el peso de la curva y el factor del Niño de esos meses, y nunca baja del avance. Por debajo de `disponibilidad_minima` (parámetro nuevo de la proyección, 25 % por defecto, entre 0 y el umbral de disponibilidad) la medición no se usa: veredicto nuevo `bajo_minimo`, propuesta por avance, aviso `disponibilidad_bajo_minimo` con la demanda que habría corregido (guardada en `referencia_alternativa`), sin `revision_cola_larga`; no bloquea el cierre salvo por el umbral de cola larga y entonces se aprueba en bloque. El año siguiente sale, como antes, de B2 sobre el vigente del año en curso. Ninguna fila con `revision_cola_larga` entra en «Aprobar» ni en «Reaprobar» de 07g (rechazo `cola_larga_revision`), mirado en los avisos del registro del año del lote; matiza 07g D1. `VERSION_METODO` pasa a 6 y lo que dependía de «tener base sin Niño» mira `VERSION_METODO_MIN_NINO = 5`, de modo que la cerrada de método 5 sigue mostrando sus crecimientos y M14 no la llama «sin base corregida del Niño». Al confirmar factores del Niño, `factor_aplicado_lejos` avisa sin bloquear si el aplicado se aparta más de 15 % del calculado. El Flujo de M8 no cambia y la cerrada no se toca. *Por qué:* meter la demanda anual entera en octubre a diciembre multiplicaba varias veces el ritmo de esos meses y, en el año del Niño, inflaba además las filas de invierno; una disponibilidad muy baja da una demanda corregida que no es medición sino ruido. *Descartado (por Javier):* un techo de 3 veces el avance (`multiplo_max_cola_larga`, con su aviso); una regla de cobertura de inventario en el Flujo; usar `A_f` directamente en el año siguiente (devolvería la inflación justo en las filas peor medidas).
- **165 · Devolver a la propuesta la cola larga decidida «tal cual», con «Deshacer».** Acción de la pestaña Aprobación sobre una proyección en trabajo ya recalculada con el método 6. Candidatas: registros de filas base, de los dos años, con `revision_cola_larga` o `disponibilidad_bajo_minimo`, `origen = 'propuesta'`, `decidido = propuesta_al_decidir`, sin traza de IA, con o sin lote de 07g y con `decidido` distinto de la propuesta de hoy. Se dejan sin decidir con la misma lógica que limpiar la decisión en Por línea (meses con la propuesta de hoy y, en el año en curso, B2 sobre el siguiente). Un lote `devolver_cola_larga` por año y tanda de hasta 300, primero el año en curso, con el mismo `confirmacion_id`, escrito por la función `devolver_cola_larga` de la `0042` (la de 07g no cambia). Cada línea guarda en `anterior` las nueve columnas de la decisión; «Deshacer» crea un `revertir_cola_larga` que restaura esa foto con `restaurarDecision` en cada registro que sigue sin decidir (lo decidido después queda `cambiada_despues`). Lo fijado a mano, lo de IA y lo editado se listan en «Fijadas a mano: no se tocan» y no cambian. Un `confirmacion_id` usado aquí no sirve para aprobar ni reaprobar, ni al revés (`409 confirmacion_ajena`, de la revisión de seguridad). *Por qué:* en «seguimiento sep», copia de la cerrada, la cola larga inflada llegó como decisiones aceptadas sin lote, y una decisión sobrevive a cualquier recálculo; ninguna acción de 07g las alcanzaba. *Descartado:* que el recálculo trate esas decisiones como no tomadas (cambiaría en silencio la regla «las decisiones sobreviven al recálculo»); dejarlo a la escritura de la mesa (solo arreglaría las láminas aprobadas). *Limitaciones anotadas por QA:* «Deshacer» rehace el reparto mensual con la curva de hoy; un fallo a mitad que obligue a reabrir la vista previa deja la devolución en dos confirmaciones, cada una deshacible por separado.
- **166 · Los lotes que deshacen otro lote fuera de 07g llevan `deshace_lote_id`.** Columna nueva de `proyeccion_lotes` con `check (deshace_lote_id is null or tipo like 'revertir\_%')`; la otra dirección (un `revertir_cola_larga` siempre la lleva) la exige la función. `revierte_lote_id` sigue reservado a `revertir` de 07g. Deshacer restaura la foto `anterior`, nunca la propuesta de hoy, y solo admite como `decision_lote_id` restaurado el que guarda esa foto. *Por qué:* el `check` de la `0031` ata `revierte_lote_id` a `tipo = 'revertir'` y cambiarlo exigía un `DROP CONSTRAINT`; la columna nueva es aditiva y servirá también a `revertir_plan_tienda` de la mesa. *Pendiente para la migración de la `0.21.0`* (de la revisión de seguridad, defensa en profundidad, no explotable hoy): que la función compruebe que `fila_clave` corresponde a `fila_id`, y que «Deshacer» no falle con un 500 genérico si el perfil del autor original de la decisión se hubiera borrado (la FK es `on delete set null`, pero la foto guarda el id). *Resuelto el 2026-12-02 en la `0043` (S1 y S2, decisión 180).*
- **173 · La propuesta con IA (07e) sale de la pantalla sin borrar nada.** Javier la descartó el 2026-11-26. Una sola constante, `PROPUESTA_IA_VISIBLE = false` en `src/app/(app)/planificacion/proyeccion/vista.ts`, oculta la pestaña «Propuesta IA» (un enlace viejo con `pestana=ia` abre Por línea), las columnas y el interruptor «Ver IA» de Por línea y, en Aprobación, los filtros, columnas y cabecera de la fuente «IA»; una fila que el servidor sugiera aprobar con IA no se marca en bloque y se decide en Por línea. Las rutas de `/api`, el servicio, las tablas y la `0030` siguen. Siguen visibles las insignias de decisiones ya tomadas con IA, Administración → Motor de IA, la categoría «IA» de «Cómo se decidió» en M14 y los textos del puente de dirección, porque describen lo ya guardado. *Por qué:* en la base no existe ninguna propuesta de IA y la pantalla ofrecía un camino que nadie va a usar; ocultarla es reversible con un solo cambio. *Descartado:* borrar el código, las rutas o las tablas (irreversible y sin beneficio mientras no estorben); ocultar también el Motor de IA y las insignias (dejaría sin explicar decisiones que ya existen).

## 2026-12-02 · M7 (07i, `0.21.0 · M7 j`): seguimiento mensual del año en curso con alerta de desvío (decisiones 174 a 180)

Son las propuestas 174 a 180 de la ficha `docs/modulos/07i-seguimiento-mensual.md` (§10), ajustadas a lo construido. Las preguntas P1 a P7 de la ficha (§13) se construyeron con su defecto; Javier puede corregir cualquiera en el hito (sección V del checklist). La 174 la había pedido 07g §13 para «Reaceptar la propuesta de hoy», que se abandonó sin registrarse, así que la toma esta entrega. Las 150 a 163 y 167 a 171 siguen reservadas para la mesa (ficha 07j). **La siguiente libre es la 181** (07j propone sus decisiones desde ahí).

- **174 · Seguimiento mensual contra una proyección cerrada.** Referencia por defecto: la que usa Compras (la misma regla de M8 y M14, extraída a una función compartida), que siempre es elegible. Otras elegibles: cerradas o archivadas que se cerraron, del mismo año, con ventana no vacía. Ventana: meses publicados consecutivos después del corte `k`, sin pasar de diciembre de su año. Plan = Σ `meses` de la ventana (lo que muestra la vista Mensual de la cerrada y lo que el Flujo leyó mientras esos meses eran futuros); plan anual = Σ de los doce meses, con aviso `meses_descuadrados` si no suma el anual vigente (la reparación de la 149 sigue pendiente de Javier). Real = venta M5 en unidades de tiendas tipo Tienda por fila × tienda; la venta sin fila en el plan entra a su segmento con plan 0 y ritmo = real; las tiendas fuera del plan no entran al desvío. «vs año anterior» solo con las tiendas abiertas en los dos periodos. *Descartado:* comparar con «anual × peso» (no es lo que se compra); seguir una proyección en trabajo (cambia sola en cada recálculo); comparar el año anterior con todas las tiendas (una tienda nueva infla el crecimiento).
- **175 · Ritmo = la cuenta de M7, y diagnóstico.** `ritmo = [Σ_{m≤k} meses/φ] ÷ [Σ_{m≤k} c·r] × Σ_{m∈W} c·r·φ`, importando las funciones puras de M7 sin copiarlas (P1). Las filas sin ritmo (sin curva, avance bajo el umbral, cierres, nuevas con menos de 3 meses completos) aportan su plan como ritmo. Diagnósticos «Plan inalcanzable», «Venta floja», «Venta fuerte», «Plan corto» (simétrico de «Plan inalcanzable», P5), «En línea», «Poco volumen» y «Sin plan». Δ u = «por el plan» (ritmo − plan) + «por la venta» (real − ritmo), suma exacta. *Por qué:* el primer seguimiento real mostró que un desvío bajo el plan puede venir de un anual inalcanzable y no de venta floja; con la misma cuenta de M7, plan y ritmo coinciden si nadie cambió la propuesta (invariante SG18, a 1,5 u o menos con `W = {oct, nov}`). *Descartado:* `vendido × peso(ventana) / peso(ene..k)` (no es lo que M7 repartió con φ ni con rampa).
- **176 · Alerta de desvío.** |desvío| > 5 % (ámbar hasta 10 %, rojo después), en los dos sentidos, con aritmética entera; en GML, además, plan de la ventana ≥ 300 u y |Δ u| ≥ 150 u (P4), con la sensibilidad a 300, 600 y 1 000 u a la vista; GM, género y total con el 5 % solo; solo la red (P2), con el Δ % de las mismas y de cada tienda con filas propias al lado; solo la referencia por defecto; sin alertas obligatorias cuando el año terminó (P6). Los umbrales son constantes del código (`src/lib/seguimiento/reglas.ts`) y cada revisión los guarda en su foto.
- **177 · Revisiones de solo inserción.** `revisiones_seguimiento` es inmutable para todos los roles; confirmar exige nota de 10 caracteres o más (zod, validada antes de leer nada, y un `check` en la base); ajustar cierra la alerta de la ventana y exige proyección en trabajo del año (P3). Una revisión vale para la referencia, el nodo, el último mes de la ventana (`hasta_ventana`) y la huella de las cargas de la ventana; la de un GM o un género cubre a sus hijos con el mismo diagnóstico. Quien revisa, la foto, el diagnóstico y el semáforo los pone el servidor. *Descartado:* columnas de estado en otra tabla (se pierde el historial); unicidad por ventana (impide confirmar y luego ajustar); vigencia por último mes publicado (reabriría todo en enero sin datos nuevos); que el total cubra todo. **Riesgos aceptados** (auditoría `docs/seguridad/auditoria-2026-12-02-07i.md`): **H-1**, el `POST` de revisiones no tiene límite de frecuencia ni unicidad, así que un planner podría llenar el historial de filas que nadie puede borrar; se acepta porque solo lo usan admin y planner, usuarios de confianza, y la foto la arma el servidor (1 a 2 KB por fila); si la pantalla se abre a más gente, poner un límite por usuario, nodo y ventana. **H-3**, una revisión no se corrige ni se retira: es el diseño (como `aprobaciones_direccion` de M14); un error se corrige registrando otra encima, que manda por ser la más reciente. Si algún día hace falta «retractar», será una acción `anular` que inserte otra fila, nunca un `update`.
- **178 · Cierre estimado por nodo con factor acotado.** `vendido + real + resto × clamp(real/ritmo, 0,5, 1,5)`, frente a Σ de los doce meses, rotulado «estimado» y no aditivo (cada nivel usa su propio factor). *Descartado:* factor por fila (ruido en filas pequeñas); compararlo con el anual vigente (no coincide con los meses en la cerrada sin reparar).
- **179 · El seguimiento avisa y no bloquea.** Aviso en Proyección de unidades e Inicio y alerta `desvio_seguimiento` en M14, que solo sale si el resumen ya está en caché (abrir M14 nunca dispara la lectura de venta del seguimiento); nada se bloquea, como la 138. La lectura `venta_seguimiento` pide turno en el mismo semáforo de la 147. El resumen que piden los avisos es la lectura más cara del módulo (hallazgo H-2 de seguridad); queda mitigado por la caché por contenido, ese semáforo y que el resumen nunca responde 5xx.
- **180 · La `0043` es del seguimiento (`0043_seguimiento_mensual.sql`).** `revisiones_seguimiento`, `venta_seguimiento` y `devolver_cola_larga` con S1 y S2, copiada sin cambios del trabajo guardado de «reaceptar» (cierra el pendiente de la 166). Aplicada en Vector2 el 2026-12-02 antes del código. No repara la cerrada de la 149 (P7). «Reaceptar la propuesta de hoy» (07g §13) queda abandonada y su `0043_reaceptar_propuesta.sql` nunca se aplicó; la mesa pasa a la ficha 07j, con `0.22.0 · M7 k` y la `0044`.

## 2026-12-02 · M7 (07j E1a, `0.22.0 · M7 k`): mesa de decisión del objetivo anual por lámina (decisiones 181 a 187, 192, 193, 196, 197 y 199 a 202)

Las 181 a 198 son las propuestas de la ficha `docs/modulos/07j-mesa-de-decision.md` (§13). Se registran ahora las que describen lo construido en la primera entrega (E1a), con el texto ajustado a lo que quedó; **siguen reservadas** la 188 (stock y llegadas, para E1b), la 189, 190, 191, 194 y 198 (escritura, sobrescritura, «no cambió nada», menú de la opción B y escritura conservadora, para E2) y la 195 (dividir, mal clasificados y grupos de GMLE, para E3). Las 199 a 202 nacieron al construir, al pasar QA y al medir la `0044` en la base. **Las reservadas 150 a 163 y 167 a 171 de 07h se liberan sin usar**: no se reutilizan, para no confundir, y lo que seguía vigente de ellas quedó reescrito en la 183 a la 185 (y lo de la escritura, en las reservadas de E2). Las nueve preguntas de la ficha (§15) se construyeron con su defecto; Javier puede corregir cualquiera en el hito (sección W del checklist). **La siguiente libre es la 203.**

- **181 · La mesa de decisión es la ficha 07j y sigue la spec v2 de Javier; reemplaza la mesa de 07h** [D1]. Simplificación opción B: sin carga parcial del mes en curso, sin versiones del motor atadas a una proyección, sin importador del Excel del planner, «Otras líneas menores» explícita y sin «respetar» al escribir. En E1a la mesa es la primera entrada de Planificación («Mesa de decisión anual») y el importador vive en Administración; el reagrupado del menú en Decidir / Proyección en detalle / Datos es la 194, reservada para E2. *Descartado:* la opción A (un ítem más, sin orden) y la C (retirar caminos de M7 ya validados el 2026-11-27).
- **182 · Corte de la mesa = fin del último mes publicado en M5, sin carga parcial** [D3]. El motor usa la venta publicada hasta `k'` (hoy noviembre de 2026). *Descartado:* la carga parcial de 07h, que pedía tablas propias y conciliar un Excel diario para ganar unos días.
- **183 · Motor «Claudio» en TypeScript puro, parametrizable sin migración.** Las fórmulas de 07h §5.1 con corte de fin de mes (`src/lib/mesa/motor.ts`, `VERSION_MOTOR = 1`); las perillas van en `mesa_corridas.parametros`, validadas con zod. Una corrida por corte, inmutable, con huella reproducible (parámetros, motor, cargas y maestros); las tiendas se clasifican con los bloques de M7 y las aperturas nunca suman en las tiendas actuales. La venta la entrega agregada la función `mesa_venta_motor` (ver la 202).
- **184 · Láminas explícitas con id = slug estable.** Un género (o subgénero infantil) y un mundo por lámina, un GML en una sola lámina activa (tabla `lamina_gml`, no `uuid[]`), «Otras líneas menores» explícita por género o subgénero con avisos de 300 / 500 u; el grupo de pantalla (Hombre, Mujer, Infantil) se deriva del género. *Descartado:* `gml_ids uuid[]`, que no admite FK ni el único «un GML, una lámina».
- **185 · Decisiones por lámina y año, de solo inserción y versionadas** (`decisiones_lamina`: ajustes, aprobación y retiro). La última versión manda en los ajustes; la **aprobación vigente** es la última `aprobacion` sin `retiro` posterior, y el retiro copia los ajustes (retirar no los borra) y exige una nota de 10 caracteres o más (`nota_requerida`). Las decisiones no cuelgan de una proyección; ajustar y aprobar exigen una corrida motor (la 199). Concurrencia por versión vista (`409 lamina_cambio`, con quién y a qué hora de Lima); la pantalla se refresca al volver a la pestaña. La columna Vector2 es siempre lo vigente de la proyección mirada. En «Versiones», el «qué cambió» solo compara lo comparable: unos ajustes no tienen totales aprobados, así que no se listan como cambio de totales.
- **186 · Lo aprobado queda fijo al publicar un mes nuevo** [D2]. La aprobación guarda la foto del vector por tienda, los pesos por GML y el mix efectivo; una corrida nueva solo cambia las láminas pendientes y las que tienen ajustes sin aprobar, y la aprobada dice «aprobada con la corrida de *mes*». En una lámina aprobada, las 2027 u por agrupación se reparten con los pesos de la foto (`foto.pesos_gml`), no con el Claudio vivo de cada GML, para que lo que se ve cuadre con lo que escribirá E2. *Descartado:* que una aprobación con fuente Claudio siga a la corrida nueva, porque cambiaría lo aprobado sin un acto de nadie.
- **187 · Mix por agrupación.** Todas las agrupaciones activas siempre; base = participación de las tiendas en `Y` de enero a `k'` (si no hay, `Y−1`, luego `Y−2`); las fijadas quedan y las libres escalan a su base; las libres de base 0 quedan en 0; aprobar exige suma 100 ± 0,05 (guardar sin aprobar admite otra suma, con aviso); 2027 u = total vigente × mix, con mayor resto. En láminas de varios GML sin fijadas, cada GML con su propia base [D6]. Las aprobaciones importadas conservan el mix del prototipo (base del prototipo, ÷ suma si las fijadas pasan de 100) con el aviso `mix_normalizado` [D5]. En una aprobada se muestra el mix de la foto.
- **192 · Importador del prototipo, solo admin** (Administración → «Importar mesa (prototipo)»). Trae láminas («Otras» con los GML resueltos; mundo vacío asignado por el admin; mal clasificado propuesto y confirmado en la vista previa), GML, grupos de GMLE «por definir», plan de Luis, la corrida `prototipo` con valores por lámina × tienda (`mesa_valores_prototipo`) y las decisiones (id = nombre del archivo, autor asignado por el admin, `proyeccion_id` nulo, foto con el mix del prototipo). Es idempotente por huellas: repetir dice «No había nada nuevo que importar». Lo omitido se explica en español (lámina inactiva, lámina que no viene en el archivo, decisión no válida, GML repetido), y un archivo de otro año se rechaza con el año del archivo y el de la mesa (`anio_solo_lectura` si es pasado, `anio_distinto` si es futuro). No importa stock ni llegadas: se recalculan. Queda como deuda menor el rastro de quién hizo cada importación (M-8 de la auditoría de la `0044`).
- **193 · El plan de Luis se guarda por grupo** (`plan_luis.luis_grupo`). Es una fuente elegible solo si su grupo es exactamente una lámina activa; si abarca varias, su cifra se muestra en la nota de cada una y elegirla da `409 luis_no_elegible`.
- **196 · Versiones y migraciones de la mesa.** E1a es la `0.22.0 · M7 k`, con la `0044_mesa_decision.sql` (sin escritura en la proyección) y la `0045_mesa_venta_motor_plan.sql` (la 202). **Regla para lo que falta:** cada entrega restante de 07j toma, al cerrar y por orden de cierre, **el parche siguiente de la versión vigente y la letra siguiente de M7**, lleve o no migración (precedente: la `0.16.1 · M7 d` de 07f, parche con la `0033`). Con lo que se ve hoy: E1b (stock, llegadas, ventana flotante y Excel, sin migración) sería la **`0.22.1 · M7 l`**; E2 (escritura y clase `mesa` de M14, con la siguiente migración libre, hoy la `0046`) la **`0.22.2 · M7 m`**; y E3 (dividir, composición y grupos de GMLE) la **`0.22.3 · M7 n`**. Si otra entrega con versión menor propia cierra antes (08b-2, 08c E2), la mesa sigue con el parche de esa nueva vigente. *Por qué:* E1b no estaba en el plan de versiones (la ficha permitía partir E1 y decía «toma la siguiente versión libre»); correr E2 y E3 un parche es más claro que meter E1b en un número fuera de orden, y mantener toda la mesa en la `0.22.x` deja ver de un vistazo que son entregas de la misma ficha. Las `0.22.1` (E2) y `0.22.2` (E3) que reservaba la ficha se corren en consecuencia.
- **197 · Corridas de Claudio.** El planner recalcula con los parámetros de partida del año (la 200); solo el admin con otros [D8] (`403 parametros_solo_admin`). Misma huella que la vigente ⇒ devuelve la vigente («repetida»), sin ventana de tiempo; un solo «Recalcular» a la vez por año; aviso `cargas_cambiaron` si se volvió a publicar un mes y «hay un mes nuevo» si se publicó otro. El candado del servidor es por proceso: vale mientras Railway corra una sola instancia (M-1 de la auditoría de E1a; si se escala, pasa a un candado en la base). *Descartado:* deduplicar por 10 minutos, que no garantiza «misma huella, mismos valores» y deja carreras.
- **199 · Ajustar y aprobar exigen una corrida motor; la pantalla sabe con cuál guardar (`corrida_guardado`).** La `0044`, endurecida tras la auditoría (M-3), solo acepta en ajustes y aprobaciones una corrida `motor` activa del año; la corrida `prototipo` del importador solo sostiene la foto de lo importado. Por eso una lámina importada **se ajusta o se aprueba con la corrida vigente de Claudio**, recargando sus valores. El detalle de cada lámina trae `corrida_guardado`: la corrida mostrada si es motor y está permitida (la vigente o la de la última versión o de la aprobación vigente); si no, la vigente; si no hay ninguna, nada. Cuando la lámina se ve con una corrida distinta de la de guardado, la pantalla lo avisa («Al guardar o aprobar se usa la corrida vigente de Claudio…; las cifras pueden cambiar»); sin corrida con la que guardar, deshabilita «Guardar» y «Aprobar» y pide «Recalcular Claudio». Si Claudio cambió de corrida entre que se abrió la lámina y se guardó, el `409 sin_corrida` trae la vigente y el mensaje es «Claudio cambió de corrida mientras mirabas…»; la pantalla recarga la lámina. *Por qué:* QA encontró (hallazgo bloqueante 1) que en una importada aprobada fallaban «Guardar sin aprobar» y «Guardar y volver a aprobar» con un mensaje engañoso; la ficha (§3.4, paso 2) decía que la corrida prototipo valía, pero la base ya no la admitía. *Descartado:* volver a admitir la prototipo en la base (las aprobaciones nuevas citarían un Claudio que no es de Vector2 ni del corte de hoy).
- **200 · Parámetros de partida del motor: los de la vigente; sin vigente, los de la última corrida motor activa del año.** Al publicarse un mes nuevo deja de haber corrida vigente (la vigente es la del `k'` de hoy). Antes se volvía a los parámetros de defecto, así que el «Recalcular» del planner descartaba lo que había elegido el admin y, si el planner pedía esos mismos parámetros, recibía 403. Ahora se heredan los de la corrida motor activa más reciente del año (cualquier corte), y los de defecto solo si no hay ninguna. *Por qué:* QA (hallazgo 2); el texto literal de la ficha llevaba a los de defecto, contra la intención de [D8]: el admin elige los parámetros y el planner sigue con ellos.
- **201 · E1 se partió en E1a y E1b.** La ficha (§8) lo permitía si E1 resultaba larga. E1a, construida: catálogo de láminas, la mesa con Claudio («Recalcular»), Vector2 y Luis, mix por agrupación, ajustes por tienda y Benavides, aprobar, guardar sin aprobar, retirar y versiones, el importador del prototipo y las pestañas Corridas y Láminas. E1b: stock, llegadas, ventana flotante y Excel, **sin migración nueva** (lo que necesita de la base ya está en la `0044` o se lee del flujo de M8). En E1a los campos de stock y llegadas de la API van nulos. *Por qué:* lo que se valida primero (el motor contra `engine.py` al mismo corte, y aprobar y versionar) no depende del stock; separar deja que Javier recorra antes la parte que decide el objetivo.
- **202 · La `0045` es el plan de `mesa_venta_motor`, no la escritura.** Medida en Vector2 después de aplicar la `0044`, `mesa_venta_motor` tardó 16,2 s en frío y 8,0 s en caliente: pasaba el límite de 8 s de PostgREST y «Recalcular Claudio» fallaba con datos reales. La causa era el plan genérico de la función (lleva `set`, no se inlinea) con bucles anidados por índice sobre la venta. La `0045_mesa_venta_motor_plan.sql` fija en la propia función `work_mem = 64MB` y `enable_nestloop = off`, sin tocar el cuerpo ni el contrato: 2,73 s y 318 KB (presupuesto 3 s / 800 KB). La memoria queda acotada porque hay una sola corrida a la vez por año. Como la `0045` cerró antes, **la escritura de E2 (antes «`0045_mesa_escritura`») toma la siguiente libre, hoy la `0046`**, por orden de cierre (decisión 48). *Descartado:* reescribir el cuerpo con CTE materializadas o subir `work_mem` para toda la base; el cambio en la función es local, reversible y no afecta a ninguna otra lectura.

## 2026-12-02 · M7 (07j E1b, `0.22.1 · M7 l`): stock y llegadas, todo GML en una lámina, sin archivos desde 2028, camino B y respuestas de E3 (decisiones 188, 195 y 203 a 205)

Se registran la reservada **188** (lo construido en E1b), la reservada **195** (las respuestas de Javier a la especificación afinada de E3; su texto técnico se completa al cerrar E3a) y tres nuevas del mismo día. Siguen reservadas la 189, 190, 191, 194 y 198 para E2. **La siguiente libre es la 206.**

- **188 · Stock y llegadas de la mesa con el modelo de M8.** Stock hoy (estimado) = `max(0, stock de CD + tiendas al cierre de k' + recepciones posteriores − venta proyectada de los meses terminados sin publicar)`, por GML × agrupación con el mismo reparto que el flujo. Por llegar = entregas pendientes de compras en borrador («estimado»), confirmada y recibida, leídas con `leerRegistrosCompras` y repartidas con `ingresosPorFila`, las dos con un parámetro `estados` aditivo (sin él, el flujo de M8 calcula lo de siempre); las vencidas caen en «a dic». Estado logístico con la línea de tiempo de 08b-1b; cobertura en meses de venta del año siguiente. Al construir se decidió además: los meses puente del año siguiente (enero con `k'` = diciembre) se leen en TypeScript con `leerMesesDeAnio`, sin migración; el contexto de stock y compras es común a todas las láminas y se guarda 60 s; la ventana flotante muestra la marca original de la compra, no su unidad de marca, porque es la que reconoce quien compró; el Excel se arma en el navegador con SheetJS desde `GET /api/mesa/exportar` (`requirePlanner`) y neutraliza los textos que Excel leería como fórmula; las notas de lo no repartido informan solo esa parte. **Supuesto por confirmar:** una compra infantil «sin subgénero» es la de un género que empieza por «INFANT» o «KIDS» y cuyo GML no está en un subgénero de la mesa (la consulta Q4 de la ficha no se corrió). **Menor abierto:** `exportar` no tiene tope de tamaño; se mide con datos reales en el hito. *Descartado:* una función SQL nueva para los meses puente del año siguiente (una migración para un caso de un mes al año) y leer el stock por lámina sin caché (cada lámina releería todas las compras).
- **Matiz a la 192 · El importador acepta la forma real del prototipo:** la clave `lam` como alias de `laminas` y un único archivo de decisiones `{ id_de_lamina: documento }`, además de los documentos sueltos. La huella de cada decisión la calcula el servidor sobre el documento canónico, así que reimportar es idempotente con cualquiera de las dos formas. *Por qué:* los archivos reales que Javier tiene no eran los que suponía la ficha.
- **203 · Todo GML con venta pertenece a una lámina** (regla de Javier). Alcance: GML activos de un género de la mesa con venta de tiendas distinta de 0 en `Y−1` o `Y`, o con filas en una proyección en trabajo del año. El que no está en ninguna lámina activa va a la «Otras líneas menores» de su género, que se crea si falta (`{genero}-otras`, sin decisiones). Se aplica al importar (tarjeta en la vista previa), al recalcular Claudio y al leer las opciones de la mesa, con aviso en la barra. Una «Otras» con aprobación vigente no recibe GML, porque su aprobación quedaría desactualizada; esos GML siguen sin lámina y se muestran como error. «Sin lámina» deja de ser un estado normal (ficha §5.4.3 y R10). La regla no corre mientras el año no tenga catálogo de láminas (lo arman «Crear láminas desde Vector2» o el importador; adelantarse crearía «Otras» con todos los GML), y los GML de una lámina retirada vuelven a estar bajo la regla (ronda 3 de QA). **Desvío respecto de lo pedido:** Javier dijo «Otras de su género y mundo»; se construyó una por género porque la `0044` solo admite una «Otras» activa por género, y cambiarlo pedía una migración que E1b no tenía. *Por qué la regla:* un GML con venta fuera de toda lámina no suma en los KPI ni se escribe, así que su objetivo de 2027 quedaba sin decidir sin que nadie lo notara. *Descartado:* dejarlos listados como antes (dependía de que alguien los agregara a mano en E3).
- **204 · Sin archivos desde 2028.** La importación del prototipo es una migración de una sola vez, para el objetivo de 2027. Desde 2028 todo sale de Vector2: las láminas persisten de un año al otro, Claudio se recalcula con la venta de M5, Vector2 es la proyección y las decisiones se toman en la mesa. El plan de Luis lo escribirá Luis por lámina en la mesa (se diseña con E3a). El importador se rotula «migración del prototipo (una vez)» y se retira después del hito de 2027. *Por qué:* mantener un prototipo aparte cada año duplica el trabajo y deja dos verdades. *Pendiente:* el rótulo, que la pantalla aún no cambió.
- **205 · Camino B: la mesa no depende del `datos.json`.** Un botón de admin «Crear láminas desde Vector2» arma el catálogo: lámina propia para el GML que vendió 500 u o más en `Y−1` o que tiene una decisión del prototipo; el resto, a la «Otras» de su género. Del prototipo se importan solo las decisiones, enganchadas por (género, mundo, línea). Los totales aprobados se respetan exactos y las tiendas que no se ajustaron se reparten con el Claudio recalculado en Vector2, escalado a ese total. Se especifica aparte (ficha en construcción) y se construye después de E1b; toma la versión que le toque al cerrar (la 196). *Por qué:* el catálogo del prototipo trae GML que no resuelven en el árbol, mundos vacíos y láminas mezcladas; partir de Vector2 deja un catálogo que cuadra con el maestro desde el principio y conserva lo que Javier ya decidió. Reemplaza la respuesta 7 de la 195 (importar el prototipo en dos pasadas).
- **195 · E3: respuestas de Javier y partición** (especificación afinada en la ficha 07j, bloque «Especificación de E3 afinada (2026-12-02)»). Javier tomó los siete defectos: (1) dividir, solo el admin; composición, lámina nueva y grupos de GMLE, admin y planner; (2) con una aprobación de `Y−1` sin escribir y su proyección en trabajo, no se cambia la composición ni se divide (`anio_anterior_pendiente`); (3) las aprobaciones que nacen de dividir quedan a nombre de quien divide, con el aprobador original y su fecha en la nota y en `fecha_origen`; (4) el mix por grupo de GMLE suma 100 % para aprobar cuando todos los grupos están definidos y alguno tiene venta; con grupos por definir, se guarda con aviso; (5) al dividir, los grupos «por definir» se copian a todas las nuevas, con aviso; (6) E3 se parte en **E3a** (composición, mal clasificados a mano, lámina nueva, reactivar y grupos de GMLE, con la siguiente migración libre, hoy la `0047`) y **E3b** (dividir, con su propia migración), cada una con la versión que le toque al cerrar (la 196); (7) importar el prototipo en dos pasadas, **reemplazada por la 205**. El texto técnico (funciones de una transacción con candados, `composicion_at` y aprobaciones desactualizadas, cuadre por bloque sin `cuadre_imposible`, fuente `manual` en las divididas, corrida motor según la 199) está en el punto 9 de ese bloque y se registra aquí al cerrar E3a, ajustado a lo construido.

## 2026-12-02 · M7 (07j E2, `0.22.2 · M7 m`): escribir lo aprobado de la mesa en la proyección (decisiones 189 a 191, 194, 198 y 206 a 214)

Se registran las reservadas **189, 190, 191, 194 y 198** (lo construido en E2, con la migración `0046_mesa_escritura.sql`) y nueve nuevas que salieron al construir, de la QA y de la auditoría de seguridad. **La siguiente libre es la 215.** Regla operativa del hito, no de diseño: **ninguna lámina se escribe en la proyección de producción hasta que Javier lo autorice**; hoy la mesa de producción está vacía, así que no hay nada que escribir hasta que se carguen las láminas (camino B) y se aprueben.

- **189 · La escritura de la mesa es un lote `mesa` por tanda, escrito por `aplicar_decision_mesa`** (migración `0046`, no la `0045` que planeaba la ficha: decisión 202). Hermana de `aplicar_lote_proyeccion` (07g) y `devolver_cola_larga` (07h), que no se tocan. Lo escrito queda como decisión normal de M7: `origen = 'manual'` con `decision_lote_id`, firmado por quien aprobó la lámina y con la nota «Mesa de decisión {Y+1} · {lámina} · aprobada por … · escrita por …». El lote lleva tres clases de línea (`objetivo`): una por lámina (`escrita`, `escrita_parcial`, `adoptada`, `sin_cambios`, `omitida_manual_ajeno` o el rechazo), una por registro escrito (con `anterior`) y una por total de tienda movido (con `delta_por_gml`); de ellas sale el estado de escritura de cada lámina en cada proyección. Reparto como la ficha §5.7: bloques de la spec §8.1 con la foto escalada al valor aprobado, entre GML por `foto.pesos_gml` (el mal clasificado da su peso a su destino y queda en 0 en `Y+1`), `Y+1` por mix con redistribución si falta la fila, `Y` con piso de lo vendido, meses con `aplicarDecision` y totales de tienda con `moverTotalTienda`. **Todo o nada por tanda**, atómica por GML, con candado de la proyección, `updated_at` y número de filas activas por GML comprobados antes de escribir. Rechazos que no escriben la lámina: `lamina_por_resolver` (mundos mezclados), `vector2_cambio`, `sin_filas`, `bloques_distintos` (las tiendas de la foto o de la proyección no son las de la mesa) y `lamina_desactualizada` (la composición cambió después de aprobar; la base lo repite con MD008). M14 cuenta estas filas como clase `mesa` y «Reaprobar» de 07g las deja fuera. Códigos MD001 a MD012 en la ficha. *Descartado:* escribir con la función de 07g (atómica por fila, sin líneas de lámina ni de tienda) y una escritura de una sola transacción para todas las láminas (cientos de registros con candados largos y el límite de 8 s de PostgREST).
- **190 · Sobrescribir registros fijados a mano por otra persona: solo el admin, con confirmación por lámina que dice cuántas filas y de quién** [D4]. Los propios se sobrescriben con la confirmación general; sin la casilla, la lámina queda `omitida_manual_ajeno` y las demás siguen. Un planner que lo pide recibe `403 manual_ajeno_requiere_admin`, y la base lo vuelve a comprobar (MD009) leyendo el rol de `perfiles`, no del cuerpo. Ajustan, aprueban, retiran y escriben admin y planner (retoma la 171 de Javier, 2026-11-24). Alcance: solo registros `fila_anio`; los totales de tienda los trata la 206. *Descartado:* «respetar y absorber» por lámina (07h D10), por simplificación.
- **191 · «No cambió nada», deriva y adopción.** Cada simulación recalcula el plan de todas las láminas ya escritas o adoptadas en esa proyección y lo compara con lo vigente (±1 u por fila, sobre `decidido`). Sin cambios deben dar 0 filas distintas; las que difieren son **deriva** y no se reescriben solas: cada una lleva una casilla y solo entran las marcadas (`incluir_deriva`, la misma lista en la simulación y en cada tanda). Lo escrito a mano igual a lo aprobado se **adopta** con un lote de solo líneas de lámina, sin tocar ningún registro ni su `updated_at`; solo es adoptable una lámina con registros decididos, y dos adopciones simultáneas de la misma decisión no duplican el lote (la segunda da MD007, `no_adoptable`). Una lámina con los dos años sin escribir por la 198 también es adoptable.
- **194 · Menú de la opción B** [D1]: Planificación en tres secciones con el mismo rol, «Planificación · Decidir» (mesa, seguimiento mensual, aprobación de dirección), «Planificación · Proyección en detalle» (proyección de unidades, crecimiento por GM, marcas al barrer) y «Planificación · Datos» (carga de venta y stock, curvas). Ninguna ruta cambia y `puedeVerRuta` autoriza lo mismo. Inicio gana «Mesa de decisión: *n* pendientes» (admin y planner, nada con 0), calculado sobre la misma proyección que elige la mesa.
- **198 · Escritura conservadora** [D7]: un año con fuente Vector2, sin ajustes ni agrupaciones fijadas y con Vector2 igual a lo aprobado no se escribe (`sin_cambios`); si Vector2 cambió, la lámina se rechaza con `vector2_cambio`. Lo mismo el bloque de aperturas sin ajuste. **Matiz al construir:** si se escribe `Y` y la base de `Y+1` queda sin escribir por esta regla, sus registros sin decidir se fijan en su vigente de hoy (bloque `fija_vigente`, «se fija lo vigente de hoy» en la vista previa), porque escribir `Y` hace que M7 recalcule el `propuesto` de `Y+1` (B2) y, sin fijarlo, el total aprobado de `Y+1` se movería solo. *Descartado:* reescribir siempre con el mix y los pesos de la foto (cientos de filas pasarían a «manual» sin cambiar el total).
- **206 · Los totales de tienda fijados a mano por otra persona los mueve cualquier planner, por delta, al escribir una lámina** (auditoría de seguridad). La [D4] y la 190 cubren solo los registros `fila_anio`. Un total de tienda (`proyeccion_tiendas`) es compartido por todas las láminas de esa tienda: la escritura lo mueve en el Δ de los GML que escribe, con `max(D + Δ, Σ fijadas)`, así que nunca baja de lo que las filas de esa tienda ya tienen fijado, y no pide admin aunque el total lo haya fijado otra persona. *Por qué:* exigir admin por un total que solo cambia en lo que la propia lámina aporta bloquearía la escritura de cualquier lámina con tiendas nuevas o aperturas sin proteger nada que la regla del piso no proteja ya; la línea `tienda` del lote guarda el antes y el Δ por GML, y «Deshacer» lo devuelve. *Descartado:* tratar el total ajeno como un registro ajeno (MD009).
- **207 · «Deshacer» de una escritura de varias tandas no es atómico: una transacción por tanda** (auditoría de seguridad). Cada tanda deshecha es su propio lote `revertir_mesa`, todo o nada. Si una falla a mitad, la escritura queda **en parte deshecha**: siguen escritas las tandas más antiguas. La pantalla lo dice («se deshicieron *n* de *m*», `tandas_deshechas` y `tandas` en la respuesta) y otro «Deshacer» retoma desde donde quedó; la base exige el orden (MD005 `tanda_posterior_sin_deshacer`). *Por qué:* la escritura también es una transacción por tanda (189), y deshacerla entera en una sola transacción reintroduciría los candados largos y el límite de tiempo que la partición en tandas evita. *Descartado:* una función que deshaga todas las tandas en una transacción.
- **208 · Cualquier planner puede deshacer un lote `mesa` escrito por otro planner o por un admin** (auditoría de seguridad). La ruta de deshacer pide `requirePlanner` y no compara autores. *Por qué:* planner es el rol operativo de la planificación y la escritura es de la mesa, no de una persona; deshacer solo restaura el `anterior` guardado en las líneas del lote (lo cambiado después queda `cambiada_despues` y no se toca), así que no pisa cifras de nadie que no estuvieran ya en la proyección antes de escribir. *Descartado:* que solo deshaga quien escribió o un admin (con el autor ausente, todo dependería de un admin, y el planner es quien opera la mesa a diario).
- **209 · `revertir_mesa` solo toca lo que el lote deshecho tocó** (defensa en profundidad, auditoría de seguridad, menor 2). Todo registro de un `revertir_mesa`, objetivo o no (también el `Y+1` base que B2 recalcula), debe tener una línea `fila_anio` aplicada en el lote deshecho con su misma `fila_clave` y año, y todo total de tienda una línea `tienda` aplicada; si no, MD011 y nada se escribe. *Por qué:* sin esta regla, un payload armado podía mover `propuesto` o `meses` de cualquier registro activo de la proyección a través de un deshacer. TypeScript ya solo manda eso; la base no confía en ello.
- **210 · «Deshacer» deshace la escritura entera, no un lote suelto** (QA final). Las tandas de una escritura comparten `confirmacion_id`; «Deshacer» sobre cualquiera de ellas deshace todas las que sigan vivas, de la más reciente a la más antigua, y el historial agrupa por escritura con un solo botón. Pide antes la vista previa (registros que vuelven, cambiados después, filas inactivas, tiendas). Tampoco se deshace una escritura si otra **posterior** (otro `confirmacion_id`) sin deshacer volvió a escribir, completar o adoptar alguna de sus láminas: `409 escritura_posterior_sin_deshacer` con las láminas, y MD005 en la base; primero se deshace la más reciente. La cabecera del lote usa `clock_timestamp()` para que el orden de las tandas sea exacto. *Por qué:* la ficha decía «lote entero», pero una lámina repartida en dos tandas quedaba a medias al deshacer solo una; y deshacer una escritura vieja por debajo de una nueva dejaba como `anterior` cifras que ya no eran las de antes. *Descartado:* deshacer por lámina (fuera de alcance, ficha §7).
- **211 · Topes de una tanda: 300 registros, 60 láminas y 200 GML; 2 000 registros para un GML solo.** La ficha fijaba 300 registros y 60 láminas; al construir, `armarTandas` respeta también el tope de GML del cuerpo (`escribirSchema`), y abre otra tanda si la unidad siguiente lo pasaría. Un GML nunca se parte; si él solo pasa de 300 va solo en su tanda, y si pasa de 2 000 la lámina no se escribe (`413 tanda_grande`). Una lámina cuyos GML caen en varias tandas deja `escrita_parcial` en las que no la completan y `escrita` en la última: si una tanda falla, la lámina sigue pendiente y la pantalla la muestra «escrita a medias», no como escrita. *Por qué:* el tope de GML protege el tamaño del cuerpo y de las lecturas por tanda; `escrita_parcial` evita que una lámina a medio escribir salga como «escrita» o caiga en «Deriva».
- **212 · Lo escrito por la mesa en una proyección copiada (`mesa_copiada`) se reconoce solo en copias de verdad, y la copia conserva la firma** (QA final y recheck; afina I9). `copiar_de` no copia `decision_lote_id`, así que en la copia esas filas parecen «fijadas a mano». Se tratan como `mesa_copiada` (se sobrescriben con la confirmación general, sin admin) solo si: la proyección tiene `copiada_de_id` (columna nueva de la `0046`, que escribe `crearProyeccion` al copiar), el registro se decidió antes de crear la copia, su nota empieza por «Mesa de decisión» y lo firmó el autor de una aprobación de esa lámina en el año o quien la escribió con un lote `mesa` no deshecho en la proyección de origen. Para eso **la copia conserva ahora `decidido_por_id`** (con nombre y fecha) de registros y totales de tienda: es un cambio en la copia de M7. Y editar a mano en Por línea una fila escrita por la mesa, o un total de tienda, borra la nota de la mesa en vez de conservarla. *Por qué:* con solo la nota y el autor, una edición a mano que conservaba la nota pasaba por copiada y un planner pisaba cifras de otra persona sin ser admin. *Descartado:* copiar `decision_lote_id` (apuntaría a un lote de otra proyección).
- **213 · Aviso, no bloqueo, al cerrar o archivar con láminas sin escribir.** «Cerrar» y «Archivar» de M7 muestran «*N* láminas aprobadas no están escritas en esta proyección» antes de confirmar (`GET /api/mesa/pendientes`) y en la respuesta (`aviso_mesa`). *Por qué:* hay razones legítimas para cerrar sin escribir todo (una lámina en revisión, otra que se escribe en la copia del mes siguiente), y M8 lee lo cerrado; bloquear frenaría el flujo de compras por una lámina pendiente.
- **214 · La migración de E2 es la `0046` y la entrega toma la `0.22.2 · M7 m`**, por orden de cierre (decisiones 48, 196 y 202): E2 cerró antes que el camino B (en construcción en paralelo como E1c, que tomará la siguiente versión) y que E3a, cuya migración pasa a ser la siguiente libre (la `0047` si el camino B no lleva migración). La `0046` es aditiva e inocua para el código anterior y se aplica en Vector2 antes de publicar. *Actualización al cerrar E1c (2026-12-02):* el camino B cerró como E1c con la `0.22.3 · M7 n` y sin migración (decisiones 215 a 230), así que la migración de E3a es la `0047` y E3a, si es la siguiente en cerrar, toma la `0.22.4 · M7 o`.

## 2026-12-02 · M7 (07j E1c, `0.22.3 · M7 n`): láminas desde Vector2 e importación solo de decisiones, camino B (decisiones 215 a 230)

Lo construido en el camino B (decisión 205), con una ficha propia que el coordinador guarda fuera del repositorio porque trae conteos reales; lo que quedó se resume en el bloque «Construido E1c» de la ficha 07j. Las decisiones que esa ficha numeraba 206 a 210 se registran aquí con números nuevos, porque E2 cerró antes y tomó la 206 a la 214. Entran las respuestas de Javier del 2026-12-02 a la ficha y las decisiones que salieron al construir, de la QA y de la auditoría de seguridad. **La siguiente libre es la 231.**

- **215 · Reglas del catálogo «Crear láminas desde Vector2»** (amplía la 205). Un GML del alcance de la 203 tiene lámina propia si vendió **≥ umbral en `Y−1`**, o **≥ umbral en `Y` ene–`k'`** («por crecimiento», regla de Javier «dale lámina propia a todo lo que creció»: sale premarcado y el admin puede desmarcarlo), o **tiene una decisión que importar** (eso lo aplica el importador, aunque venda menos). El umbral arranca siempre en `UMBRAL_LAMINA_PROPIA = 500` (constante, no se guarda) y el mínimo es 100. La venta es una sola fuente para todo (catálogo, crecimiento, desglose y avisos): la historia de la corrida vigente en las tiendas del motor, sin las cerradas antes de `Y` ni el CD. El resto va a la «Otras» de su género o subgénero (la de la 203). Una lámina propia nunca se degrada; solo «Deshacer catálogo» devuelve a «Otras» las propias del catálogo **sin versiones en ningún año**. Un GML solo se promueve desde una «Otras» sin versiones en `Y`; si la tiene, queda en «No se mueven» y se usa «Darle lámina propia» (decisión 220). El género OTROS queda fuera de la mesa (se sigue proyectando en Proyección de unidades). `umbral_otras` de adultos sube de 300 a 500 (solo gobierna los avisos `otras_gml_grande` y `lamina_chica`; no cambia el motor ni `VERSION_MOTOR`). No se anualiza la venta del año: la regla de Javier habla de venta, no de ritmo. *Por qué:* el catálogo del prototipo traía GML que no resolvían en el árbol, mundos vacíos y láminas mezcladas; partir de Vector2 deja un catálogo que cuadra con el maestro. *Descartado:* «candidatas por venta de `Y`» desmarcadas por defecto (la revisión lo proponía; Javier pidió lo contrario).
- **Matiz a la 203 · Solo bloquea la aprobación del año de la mesa.** `laminasConAprobacionVigente` mira ahora solo el año `Y`: una «Otras» aprobada en un año cerrado es historia y ya no impide agregarle ni sacarle GML. *Por qué:* desde 2028 las láminas persisten de un año al otro (204) y todas las «Otras» tendrían una aprobación vieja.
- **216 · [D9] «Pijama es RI»: lista explícita de mal clasificados.** El GML de pijamas de URBANO de Mujer va como `mal_clasificado` de la lámina de pijamas de RI, **premarcado** en la vista previa del importador y desmarcable. Se implementa como una lista en código (`MAL_CLASIFICADOS_D9`, hoy un solo caso), no como la regla general «misma línea en otro mundo». *Por qué:* una misma línea existe legítimamente en varios mundos (polos urbano y polos casual), y la regla general premarcaría GML que no están mal clasificados; contra el archivo real, el único caso era este. Para otros casos, `asignaciones` acepta varios GML con su rol.
- **217 · Los ids de lámina no se renombran.** Las propias se llaman `h-{mundo}-{linea}`, `m-{mundo}-{linea}` e `i-{subgénero}-{mundo}-{linea}` (código del mundo, nombre de la línea, recorte a 80); si el id ya existe en cualquier lámina, activa o no, lleva `-2`, `-3`…, y una vez creado nunca se recalcula ni se renombra: la idempotencia va por el vínculo GML → lámina. Conviven con las «Otras» de E1b (`h-otras`, `ninas-otras`…), aunque en Infantil la forma no coincida (`i-ninas-…` frente a `ninas-otras`). El título es el nombre de la línea en tipo oración y es una foto (no sigue los cambios del maestro); si choca, « (2)». *Por qué:* las versiones y las escrituras de E2 citan el id de la lámina; renombrar rompería ese rastro. Por eso es la única elección que conviene confirmar con Javier antes de pulsar «Crear láminas» en producción.
- **218 · Importación solo de decisiones, sin migración y repetible.** Cada decisión del prototipo se ancla por género, mundo y línea (nunca por su id), con plural marcado «verificar», mundo compuesto como huérfana sin «Asignar a…» y, si dos van al mismo GML, gana la más reciente. Se registra con la función de la mesa, `registrar_decision_lamina`, una llamada por decisión: `origen = 'mesa'`, la corrida vigente, `version_vista = 0`, `fecha_origen` del prototipo; «importada» = `origen = 'prototipo'` o (`origen = 'mesa'` con `fecha_origen`). **No es atómica**: las promociones van antes desde TypeScript y cada registro es su propia transacción; lo que falla sale en `omitidas` con su motivo en español y no detiene a las demás, y **volver a importar el archivo completo completa lo que falte** (una lámina con alguna versión en `Y` ya no recibe nada; un `lamina_cambio` cuenta como «ya importada»). Una decisión corregida en el archivo después de importarla no se reimporta: se corrige en la mesa. Las tiendas no ajustadas se reparten con el Claudio de Vector2 escalado a lo aprobado (respaldo: venta de los últimos 12 meses, luego partes iguales), con piso de lo vendido en el cierre, y el vector completo se guarda como ajustes, rotulado «repartida al importar»; así lo aprobado se respeta exacto, también con fuente Vector2 aunque Vector2 haya cambiado (respuestas de Javier). *Por qué:* son pocas decenas de decisiones de una migración de una sola vez (204); la atomicidad pedía una función nueva en la `0047`. *Descartado:* `importar_decisiones_mesa(p jsonb)` en una migración (se puede añadir después sin cambiar pantallas ni contratos).
- **219 · Se retira el importador del `datos.json`.** Salen de la pantalla y del código: el catálogo de láminas, el plan de Luis y la corrida `prototipo` del prototipo, su comparación en Corridas y los rótulos «Claudio del prototipo». Subir un `datos.json` responde «ya no se importa» (`400 archivo_no_admitido`, también en el navegador). El plan de Luis queda vacío hasta E3a (Luis lo carga en la mesa) y una decisión importada con fuente Luis conserva su cifra con el aviso `fuente_luis`. Se retira también el aviso de compras infantiles sin subgénero (la base tiene los cinco subgéneros y ninguna compra activa sin género, así que nunca se disparaba; deja sin objeto el supuesto de la 188). El menú dice «Migración del prototipo (una vez)» (cierra el pendiente de la 204). La función `importar_mesa_prototipo`, `mesa_valores_prototipo` y `plan_luis` quedan en la base sin uso, sin `DROP`.
- **220 · «Darle lámina propia» a un GML de «Otras»** (pedido de Javier, obligatorio en E1c). Admin y planner (como la 171), desde la búsqueda de la lista («contiene: …») y desde el desglose por GML de la «Otras». Crea una lámina propia pendiente con el id que le daría el catálogo. **Bloqueado si la «Otras» está aprobada en `Y`** (`409 otras_aprobada`: hay que retirar su aprobación, para no escribir dos veces las unidades del GML); con ajustes guardados se confirma (`confirmo_ajustes`) y los ajustes absolutos no se tocan, pero queda el aviso persistente `ajustes_otra_composicion` y «Aprobar» de esa lámina pide `confirmo_composicion` (`409 composicion_sin_confirmar`). Idempotente: repetir da `ya_tenia`, también si la «Otras» se vació y se desactivó. Solo desde una «Otras» (`409 no_es_otras`); mover entre láminas existentes es E3a. Catálogo, deshacer, importador y esta acción mueven GML con una sola función, `moverGml`, que E3a extenderá. *Por qué no escalar los ajustes solos:* cambiar cifras que guardó una persona sin que lo vea es peor que avisar.
- **221 · `moverGml` no es transaccional: compensa y se repara repitiendo.** Desactiva el vínculo de origen, inserta el nuevo y, si el insert falla, reactiva el original y responde `409 conflicto_reintentar`. Si el proceso muere entre medias o la compensación también falla, el GML queda sin lámina y la lámina nueva queda vacía, visible como «incompleta: repite la acción», y repetir la acción la completa (reutilización por clave natural, sin sufijo « (n)»). Corre siempre dentro del candado. *Por qué:* son pocas sentencias idempotentes sobre tablas editables y la ventana es de milisegundos; la atomicidad pedía una migración. *Descartado por ahora:* `mover_gml_mesa(p jsonb)` en la `0047`, que E3a puede añadir y reutilizar para toda la composición.
- **222 · El candado de la mesa sigue en memoria y vale con una sola réplica** (ver la 197). `conCandadoMesa` (`src/lib/mesa/candado.ts`) es un conjunto por año dentro del proceso, compartido por «Recalcular Claudio», el catálogo y su deshacer, el importador, «Darle lámina propia», el auto-agregado de la 203 (que se salta si está tomado) y aprobar o ajustar una «Otras». No se puede saltar desde el cuerpo de ninguna petición. Con dos réplicas en Railway dos procesos podrían correr a la vez: el catálogo se protege además con la huella y el reintento ante `23505`, pero `moverGml` no. *Condición:* si se escala Railway, el candado pasa a la base (candado de aviso o fila de bloqueo) antes.
- **223 · Aprobar o ajustar una «Otras» toma el candado del año.** Mientras corre un catálogo, una importación, un «Darle lámina propia» o un «Recalcular Claudio», `POST /ajustes` y `/aprobar` de una lámina `es_otras` responden `409 calculo_en_curso`, y dos aprobaciones de dos «Otras» distintas al mismo tiempo se bloquean entre sí (la segunda espera unos segundos y reintenta). El mensaje nombra todos esos procesos. *Por qué:* así no se aprueba una «Otras» cuya composición está cambiando; el precio, un 409 ocasional entre dos aprobaciones simultáneas, es bajo con dos o tres personas en la mesa. La protección de fondo es MD008 de E2 (decisión 189). Las láminas propias no toman el candado.
- **224 · «Escribir en Vector2» no toma el candado de proceso.** La escritura de E2 no pasa por `conCandadoMesa`. *Por qué:* `aplicar_decision_mesa` comprueba dentro de su transacción que la decisión siga vigente y que su composición sea la activa (MD008); si un `moverGml` cambia la composición mientras tanto, la tanda se rechaza entera sin escribir nada. Tomar el candado alargaría la espera de toda la mesa durante una escritura por tandas sin proteger nada más.
- **225 · El tope de 413 del catálogo cuenta solo las láminas propias nuevas** (máximo 2 000 de una vez); los GML que van a «Otras» no cuentan y se insertan en lotes de 500. La ficha decía «2 000 vínculos nuevos». *Por qué:* con la mesa vacía de producción todo GML del alcance está sin lámina, y contar los que van a «Otras» podía impedir crear el catálogo con cualquier umbral; subir el umbral sí baja las propias, así que el mensaje («sube el umbral para crear menos») sirve.
- **226 · El desglose por GML sale en toda «Otras», también con un solo GML**, y en las láminas propias de varios GML; no en una propia de un GML. La ficha decía nulo con un GML. *Por qué:* desde el desglose se da lámina propia, y una «Otras» con un solo GML también debe poder vaciarse. La venta del desglose es la del catálogo (215), para que el conmutador «≥ 500 u» coincida con lo que hizo el catálogo.
- **227 · Sin límite de frecuencia en el importador** (riesgo aceptado tras la auditoría). Las rutas `importar` y `importar/previsualizar` no limitan peticiones por perfil. *Por qué:* son solo de admin, de uso único (la migración de 2027) y ya tienen topes: 6 MB por cuerpo, 400 decisiones, topes por documento (tiendas, agrupaciones, grupos, notas de hasta 1 000 caracteres) y el candado, que se mira antes de las lecturas pesadas. Si Javier lo pide, se añade.
- **228 · Un admin firma las decisiones importadas con los autores del archivo y su fecha de origen.** Cada identificador del prototipo (`por` y `ajustado_por`) se asigna en la pantalla a un perfil **activo admin o planner** (el servidor descarta cualquier otro con `409 usuarios_sin_perfil` y `registrar_decision_lamina` lo vuelve a validar), y la versión queda a nombre de ese perfil con la fecha `at` o `ajustado_at` del archivo. El archivo nunca crea perfiles ni cambia roles. Quién importó queda en el registro del servidor (huella del archivo e id del admin), no en la decisión. *Por qué:* la mesa debe mostrar quién decidió y cuándo, no quién migró. *Pendiente posible:* guardar también el perfil que importó (sería columna nueva).
- **229 · Aviso `mal_clasificado_en_lamina`** (QA). Si una importación se cortó después de mover el [D9] y al repetirla el admin lo desmarca, la decisión se importa igual con los dos GML: la casilla sale marcada y bloqueada con este aviso. *Por qué:* el GML ya está en la lámina y no se puede desmarcar sin sacarlo, que es composición (E3a); dejarla huérfana impedía terminar la migración. El aviso hermano `mal_clasificado_no_movible` cubre el caso contrario: el [D9] no se puede mover porque su lámina tiene decisiones, y va desmarcado.
- **230 · 400 por id de decisión o de asignación repetido, y asignaciones atadas al género** (QA). `importarDecisionesSchema` rechaza dos decisiones con el mismo id («Hay dos decisiones con el id …») y dos asignaciones para la misma decisión; la pantalla avisa qué documento se omite por id repetido (gana el último leído). Una asignación lleva exactamente un GML `propio`, sin GML repetidos, y cada GML debe ser del género de la decisión y de un grupo de la mesa; con género OTROS o desconocido responde `400 asignacion_invalida`. *Por qué:* el servidor guardaba los valores por id, y dos documentos con el mismo id escribían las unidades de una lámina en otra; y un POST armado podía crear una lámina de OTROS, contra la 215. La pantalla ya no lo permitía, pero el servidor no se fía del navegador.

## 2026-12-04 · M8 (08g, entrega `0.13.1`): captura manual, edición y confirmación de compras (propuestas D-08g-1 a D-08g-6, a numerar al construir)

**Propuesta del arquitecto.** Ficha `docs/modulos/08g-captura-manual-de-compras.md` §9. **Registradas al construir como las decisiones 237 a 242** (bloque «08g, `0.23.0 · M8 g`» más abajo), en el mismo orden; lo que sigue se conserva como el texto de la propuesta.

- **D-08g-1 · Roles.** Crear compra (nace en borrador): los tres roles. Editar un borrador: admin y planner, cualquiera; el comprador, solo los suyos (`403 solo_borrador_propio`; extiende la decisión 109). Editar compras confirmadas o recibidas y confirmar: admin y planner. Matiza la 08 §7 (toda la escritura del comprador en M9a) y la decisión 28 solo para el comprador.
- **D-08g-2 · Migración y versión.** `0.13.1` se construye en la `0049`; la reserva `0026` se retira sin usarse. Versión propuesta `0.23.0 · M8 g`; la etiqueta `0.13.1` queda como nombre de la entrega. 08e pasa a la siguiente migración y versión menor libres al cerrar.
- **D-08g-3 · Un lote sin reparto vigente no se confirma** (`409 sin_reparto`). Cambia la 08 §0.4, que dejaba la línea confirmada sin reparto y sin contar.
- **D-08g-4 · Editar una compra confirmada exige motivo y no recalcula el exceso** hasta que exista el impacto completo. Confirmar sí exige justificar el exceso (decisión 26).
- **D-08g-5 · Cinco funciones de escritura** (`crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`); reemplazar entregas va dentro de `guardar_linea` y actualiza en el lugar las entregas asignadas a un embarque (contrato 08b §3.10).
- **D-08g-6 · Descripción y modelo** se escriben al crear la línea; al editarla siguen por `editar_ficha_linea` (08c), fuera de la `revision`.

**Descartado.** Asistente por pasos para la compra nueva (en el celular esconde el total y obliga a ir y volver); `reemplazar_entregas` como función aparte (estados intermedios que no cuadran); permitir lotes confirmados sin reparto.

## 2026-12-04 · M8 (08f, `0.22.4 · M8 f`): tarjetas de embarques con validación contra «Por recibir» (decisiones 231 a 236)

Son las propuestas D-08f-1 a D-08f-6 de la ficha `docs/modulos/08f-tarjetas-de-embarques.md` (§12), en el mismo orden, ajustadas a lo construido. Las tres preguntas de su §13 se construyeron con la recomendación, y los cuatro pendientes que aparecieron al construir están en su §14; Javier puede corregir cualquiera en el hito (sección Z del checklist). Las propuestas de 08e (rama `claude/m8-cierre`), que se numeraban de forma provisional desde la 231, y las D-08g de la ficha 08g toman la siguiente libre cuando se registren. **La siguiente libre es la 237** (nota del 2026-12-04: 08e toma la 237 a la 247, provisionales; las D-08g, la 248 en adelante).

- **231 · Embarques en tarjetas; la tabla se retira.** La pestaña Embarques muestra una tarjeta por embarque y deja de tener la tabla de 18 columnas, sin interruptor para volver a ella. El Excel conserva todas las columnas y la línea de tiempo, y descarga todos los embarques del viaje activo sin aplicar el chip de pendiente ni el mes. *Por qué:* Javier dijo que la tabla «tiene un UX imposible» (scroll horizontal, un «Vencido» por fecha), y mantener dos vistas duplica filtros y pruebas para un uso, comparar fechas entre embarques, que el Excel ya cubre. *Descartado:* conservar la tabla como opción «Tabla».
- **232 · Lo que falta entrar es lo que dice «Por recibir».** Las unidades por ingresar y su mes salen de las compras que cuentan (confirmadas y recibidas, que hoy vienen de «Por recibir»), con el mes de ingreso al stock del embarque o de su paquete; los borradores se muestran aparte y no se suman. Los hitos viejos (zarpe, arribo, ingreso CD) solo califican: Ingreso CD pasado con stock en un mes futuro es **Retrasado**, no un error de carga. *Por qué:* es la regla de Javier del 2026-12-04 («lo que dice el Excel que está por entrar es lo correcto; si llegó el contenedor pero no entró al stock, estamos retrasados»), y es lo mismo que lee el flujo. *Descartado:* calcular el estado con los hitos logísticos, que vienen de una lista anterior y no se actualizan.
- **233 · Un solo estado por tarjeta.** Precedencia Cancelado > Ingreso vencido > Retrasado > Ingreso pendiente > Sin pendientes, siempre con texto y nunca solo color. *Por qué:* la tabla mostraba varios avisos por fila y no decía cuál importaba. *Descartado:* una insignia por hito.
- **234 · Se valida por embarque, no por línea.** «Validar contra Por recibir» es un acto de admin y planner sobre el embarque entero (todo lo que trae, por mes, paquete y OC), y vive en una tabla propia, `compra_embarque_validaciones`, no en columnas del embarque. Se audita (evento en el historial al validar y al quitar) y caduca sola si cambia la `revision` del embarque o la huella de su contenido, sin triggers en otras tablas. *Por qué:* los ingresos se confirman por embarque o por paquete, nunca por línea (Javier, 2026-12-04), y una marca por línea obligaría a marcar línea por línea una revisión que se hace contenedor por contenedor. La tabla aparte evita mover el «Modificado por» y la `revision` del embarque al validar, y guarda el historial sin parsear eventos. La huella cubre lo que la `revision` no ve: editar una compra, registrar una recepción o recargar «Por recibir». *Descartado:* validar por línea o por paquete (no se pidió; si hace falta, se agrega sobre la misma tabla); columnas `validado_*` en `compra_embarques`; validar en bloque.
- **235 · Lo sin embarque es una tarjeta, no un contenedor.** La tarjeta «Sin embarque» suma lo confirmado que no tiene embarque, lleva a «Sin agrupador» y no se valida. *Por qué:* sin ella, la suma de la cabecera no cuadra con «Por recibir».
- **236 · Versión `0.22.4 · M8 f` y migración `0048`.** 08f toma un parche de la vigente y la letra de su ficha, aunque la regla de 08b-1b daría la siguiente menor, porque es una tabla pequeña sobre una pantalla que ya existía y así lo pidió el encargo. E3a de 07j pasa a la `0.22.5 · M7 o` (con la `0047`); 08e toma la siguiente migración y versión menor libres al cerrar.

## 2026-12-04 · M8 (08g, `0.23.0 · M8 g`): captura manual, edición y confirmación de compras (decisiones 237 a 245)

Las 237 a 242 son las propuestas D-08g-1 a D-08g-6 de la ficha `docs/modulos/08g-captura-manual-de-compras.md` (§9), en el mismo orden, ajustadas a lo construido; las 243 a 245 salieron al construir y están en su §11. Los pendientes a confirmar con Javier están en su §12 y se recorren en la sección AA del checklist. **Numeración:** las propuestas de 08e en la rama `claude/m8-e` se numeraban de forma provisional desde la 237 (hasta la 247) y chocan con este bloque; como 08g cierra antes, 08e debe correrse a la siguiente libre al registrarse. **La siguiente libre es la 246.**

- **237 · Roles de la captura** (D-08g-1). Crear una compra, que nace en borrador a nombre de quien la crea: los tres roles. Editar un borrador: admin y planner, cualquiera; el comprador, solo los suyos (`403 solo_borrador_propio`), comprobado en el servicio y otra vez en la función SQL bajo el candado de la compra (`restringido` en `p_actor`). Editar compras confirmadas o recibidas y confirmar: admin y planner. Cancelar sigue igual (`requirePlanner`): el comprador **no** descarta su propio borrador, aunque la ficha lo recomendaba; queda como pendiente para Javier. *Por qué:* extiende la decisión 109 (el comprador solo agrega líneas a su propio borrador) a la captura manual, y deja la entrada al flujo (confirmar y justificar el exceso) en quien responde por el plan. Matiza la ficha 08 §7, que dejaba toda la escritura del comprador para M9a, y la decisión 28 solo para el comprador.
- **238 · Migración `0049` y versión `0.23.0 · M8 g`** (D-08g-2). `0.13.1` se construye en la `0049` y publica como `0.23.0 · M8 g`; la reserva `0026` se retira sin usarse y la etiqueta `0.13.1` queda como nombre de la entrega. *Por qué:* aplicar una `0026` detrás de la `0048` rompería el orden de `migraciones_aplicadas`, y las versiones no bajan; lleva migración y pantallas nuevas, así que toma la siguiente versión menor libre (regla de 08b-1b). 08e pasa a la `0050` y a la siguiente versión menor libre al cerrar (previsiblemente `0.24.0 · M8 e`).
- **239 · Un lote sin reparto vigente no se confirma** (D-08g-3). Confirmar recalcula el reparto de todos los lotes con el vigente de hoy y responde `409 sin_reparto` si alguno no lo tiene; en un borrador se puede guardar sin reparto, con aviso. Invariante: un lote activo de una compra que cuenta siempre tiene repartos que suman cada entrega. *Por qué:* una línea confirmada que no cuenta en el flujo es justo la confusión que `0.13.0` evitó al no importarlas. Cambia la ficha 08 §0.4. *Descartado:* confirmar el lote sin reparto y avisar.
- **240 · Editar una compra confirmada pide motivo y no recalcula el exceso** (D-08g-4); confirmar sí exige justificar el exceso (decisión 26). *Por qué:* el cálculo de exceso actual suma líneas hipotéticas a un flujo que ya contiene la línea vieja y contaría dos veces; hace falta el impacto completo, que queda para la siguiente entrega de compras.
- **241 · Cinco funciones de escritura** (D-08g-5): `crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea` y `confirmar_compra`. Reemplazar entregas va dentro de `guardar_linea`, que actualiza en el lugar las entregas asignadas a un embarque y nunca escribe asignaciones (contrato 08b §3.10). Las cuatro que modifican una compra suman al final un `p_resumen text default null`: el texto del historial lo arma la API y la función lo recorta, y si llega nulo escribe uno propio (sin tildes ni separador de miles; `crear_compra` escribe siempre el suyo). *Por qué:* una sola función evita estados intermedios en que las unidades nuevas no cuadran con las entregas viejas; el parámetro opcional al final mantiene válidas las llamadas con la firma de la ficha. *Descartado:* `reemplazar_entregas` aparte.
- **242 · Descripción y modelo** (D-08g-6) se escriben al crear la línea; al editarla siguen por `editar_ficha_linea` (08c), fuera de la `revision`. *Por qué:* evita `409` falsos por editar la ficha mientras otro edita la compra y que haya dos caminos para el mismo dato.
- **243 · La captura vive en el panel de Compras (`?nueva=1`) y avisa al salir sin guardar.** La ficha pedía una página propia, `/compras/registro/nueva`; se construyó como el importador (`?importar=1`) y esa ruta redirige al panel. Mientras haya cambios sin guardar, volver, usar el menú, Atrás del navegador o cerrar la pestaña piden confirmación. *Por qué:* al guardar, el panel abre el detalle de la compra creada con su mensaje y sus avisos sin perderlos en una navegación entre páginas; y una compra con varias líneas es mucho trabajo como para perderlo con un toque.
- **244 · Al editar una línea, lo ya guardado se acepta aunque hoy esté inactivo.** GML no vigente, marca, equivalencia, tienda y alcance desactivados se conservan si no se cambian (el formulario los marca «no vigente»); lo que se cambia se valida contra el catálogo vigente. *Por qué:* sin esto, una línea vieja (de la carga inicial o del importador) cuyo producto se desactivó no se podría corregir ni en unidades ni en costo sin inventarle otro producto. Pendiente de confirmar con Javier.
- **245 · El aviso de lote sin reparto mientras se captura lo ven solo admin y planner.** El comprador no puede leer los repartos vigentes de Marcas al barrer, así que su formulario no avisa al elegir la marca; el aviso le llega con la respuesta al guardar y el planner lo ve otra vez en la vista previa de «Confirmar», que no deja confirmar (239). *Por qué:* abrirle al comprador la lectura de M12 es una decisión aparte; el invariante lo cuida la confirmación. Pendiente de confirmar con Javier.

## 2026-12-04 · M8 (08e, `0.24.0 · M8 e`): cerrar o reprogramar llegadas vencidas sin mover stock, por embarque, paquete o compra (decisiones 246 a 256)

Ficha `docs/modulos/08e-cierre-de-llegadas.md` (§10), construida el 2026-12-04 sobre `0.23.0 · M8 g` con la migración `0050`. **Numeración:** este bloque se numeró de forma provisional desde la 231 (chocaba con 08f, 231 a 236) y después desde la 237 (chocaba con 08g, 237 a 245); queda en la **246 a la 256**, en el mismo orden de la ficha. El código de 08e cita estos números. La 246 es de Javier; las demás se construyeron con la recomendación de la ficha y Javier puede corregirlas en el hito (sección AB del checklist; pendientes en §16 de la ficha). La siguiente libre era la 257: los ajustes de `0.24.1` toman la 257 a la 261 (bloque siguiente).

- **246 (provisional 231 y 237) · Los meses cerrados valen por el stock cargado, no por lo que Compras registre como recibido** (Javier, 2026-12-04: «lo que vale es lo que está cargado en el mes a mes»). Nada se confirma por línea en un mes cerrado: se retira «Aceptar sugerencia» (**retira la 55**). La 54 sigue en lo esencial: nada deja de contarse solo; una persona cierra o reprograma. *Cambio respecto de la redacción anterior:* ya no retira la Conciliación entera en esta entrega (ver la 254).
- **247 (provisional 238) · Lo vencido se mide contra `k'`**, el último mes cerrado y publicado (`kPrimaDe` en TS, `flujo_k_prima()` en SQL), no contra el mes calendario; la alerta nombra el periodo actual `k'+1`.
- **248 (provisional 239; requisito de Javier del 2026-12-04) · Se cierra y se reprograma por embarque o paquete; lo que no tiene embarque, por compra (OC). Nunca por línea de producto.** Cerrar es todo el vencido del grupo; no hay cierre parcial.
- **249 (provisional 240) · Cerrar = recepciones `origen = 'cierre'`**, dirigidas a su asignación o a la parte suelta de su entrega, en el mes de la entrega, escritas por `registrar_recepciones` ampliada (no hay un segundo camino de inserción) bajo un registro `compra_cierres_llegada`. No toca stock, fechas ni hitos del embarque; el embarque pasa a recibido si no le queda pendiente. *Descartado*: cerrar el saldo (`unidades_canceladas`), porque cancelado significa «no llegó» (decisión 56).
- **250 (provisional 241) · Deshacer un cierre** es una acción explícita de admin o planner, con motivo, entera y sin plazo; una recepción de cierre no se quita suelta.
- **251 (provisional 242) · Recepciones dirigidas primero** (`pendientesPorEntrega` v4, `pendientesPorAsignacion`, `VERSION_METODO_FLUJO = 4`): absorbe §3.7 de 08b-2, que queda solo con la fecha real del embarque.
- **252 (provisional 243) · La alerta sale al entrar (Inicio) y en las cabeceras de Huecos, Flujo, Compras y Viajes y embarques, solo para admin y planner, con la frase de Javier** («Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar»). La lista es la pestaña «Por cerrar» de Viajes y embarques, con las tarjetas de 08f (no una página nueva); la ven los tres roles y el comprador puede reprogramar.
- **253 (provisional 244; defecto) · «Confirmar ingreso» a mano solo en meses posteriores a `k'`**; con un mes cerrado responde `409 mes_cerrado_usar_cierre`. *Construido:* la regla se comprueba dos veces, en la ruta `recibir` y otra vez en `registrar_recepciones` (toda recepción sin `cierre_id` con mes `≤ flujo_k_prima()`), a pedido de seguridad. *Consecuencia:* la `0050` deja de ser inocua para `0.23.0` (su «Confirmar ingreso» de meses cerrados y su «Aceptar sugerencia» responderían `500`), así que migración y código se publican juntos (ver la 256).
- **254 (provisional 245) · La Conciliación queda como informe de lectura en `0.24.0 · M8 e`**: se retiran «Aceptar sugerencia» y el aviso «Por confirmar» (lo reemplaza la alerta de la 252); el retiro completo (pestaña, Excel, umbrales, `posible_doble_conteo`) va en una entrega posterior sin migración (08e-2). *Por qué:* con el cierre por embarque la comparación se vuelve coherente sola y sirve de control el primer mes; retirarla entera alarga la entrega sin aportar a lo pedido.
- **255 (provisional 246) · Cerrar un paquete sin ingreso propio le fija como ingreso propio la fecha efectiva que ya tenía** (mismo mes, sin mover entregas), para que reprogramar después el resto del embarque mueva solo lo pendiente y no choque con `embarque_con_recepciones`. Deshacer no la suelta. *Descartado:* reescribir `aplicar_movimiento_agrupador` para saltar asignaciones cerradas.
- **256 (provisional 247) · Versión `0.24.0 · M8 e` y migración `0050`**, las siguientes libres tras `0.23.0 · M8 g` y la `0049` de 08g. Reprogramar desde «Por cerrar» es una ruta propia (`POST /api/compras/llegadas/reprogramar`) que reutiliza los planes de fechas de 08b-1b y cambia solo el ingreso al stock (no el Ingreso CD); las rutas de fechas no cambian. *Construido:* la `0050` se aplica en Vector2 en la misma ventana en que se despliega `0.24.0`, no antes como decía la ficha, por la segunda barrera de la 253.

**Ajustes al construir, sin número propio** (matizan la 247 y la 252; detalle en §15 de la ficha). Salieron de QA y seguridad y van aquí porque un lector podría preguntarse por qué las cifras no siguen la letra de la ficha:

- **Una unidad vence en el menor entre su mes de ingreso y el de su entrega** (`mesDeVencimiento`). *Reemplazado en `0.24.1` por la 259: vence en el mes de su entrega.* Si una asignación dice ingreso en enero pero su entrega es de noviembre, el flujo la espera en `k'+1` (lee la entrega), así que la insignia «Ingreso vencido» y «Por cerrar» la cuentan en noviembre. *Descartado:* mirar solo el mes del embarque, que dejaba fuera de la lista algo que el flujo seguía esperando.
- **La tarjeta «Sin embarque» cuenta lo vencido con el mismo cálculo que «Por cerrar»** (`compras_vencidas`, `unidades_vencidas`), sin filtro de viaje, y «Mis embarques» en «Por cerrar» nunca oculta las compras sin embarque (no tienen responsable). *Por qué:* que la tarjeta, la pestaña y la alerta digan lo mismo.
- **El comprador ve el conteo «Por cerrar (n)»** por `totales_todos` de la lista, sin abrirle el resumen de la alerta, que sigue siendo de admin y planner.
- **«Cerradas en los últimos 60 días» lee toda la ventana y muestra hasta 1 000, con aviso si hay más** (la ficha decía 100 sin aviso). *Por qué:* que todo cierre reciente se pueda deshacer y que nunca haya un corte silencioso.

## 2026-12-05 · M8 (08e, `0.24.1 · M8 e`): ajustes tras la revisión independiente de diseño (decisiones 257 a 261)

La revisión independiente de diseño de la ficha 08e encontró puntos que cambian cómo se comporta el cierre. Se corrigen en `0.24.1 · M8 e`, sobre la `0.24.0` publicada el 2026-12-04, con la migración `0051`. Detalle en §15 de la ficha (puntos 11 a 15); las preguntas que dejó para Javier están en su §16 (puntos 3, 6, 7 y 8). La 262 está abajo, en su propio bloque.

- **257 · Si una compra tiene fecha posterior al mes en que llegó su mercadería, no se cierra: se corrige la fecha de compra.** Cuando una entrega vencida es de un mes anterior al de la fecha de su compra, [Cerrar] se bloquea (`409 fecha_compra_posterior`, detectado en el plan antes de llegar a la base) y el aviso nombra la compra, pide corregir la fecha en su cabecera y enlaza a ella; en un embarque, una compra así bloquea el embarque entero. Reprogramar sigue disponible para el caso en que de verdad llegue después. *Por qué:* la mercadería ya está en el stock del mes cerrado; reprogramarla la haría entrar otra vez en un mes futuro y el flujo la contaría dos veces. El error está en la fecha de la compra (el caso visto son compras de la carga inicial fechadas el día en que se cargaron). *Cambia* la ficha §3.4 a y §7, que decían «reprogramar o corregir la compra». *Descartado:* cerrar con el mes de la compra, que pondría la recepción en un mes donde no está ese stock.
- **258 · Un embarque con compras en borrador asignadas no pasa a Recibido al cerrarlo.** Los borradores siguen sin cerrarse; mientras estén en el embarque, este se queda en planificado o en tránsito, la vista previa lo explica («confírmala o quítala del embarque para que pase a Recibido») y un embarque vacío con borradores no se ofrece para «Marcar como recibidos». *Por qué:* cuando el borrador se confirme, su entrega vencida tiene que poder reprogramarse junto con el embarque, y un embarque recibido ya no se edita (`embarque_no_editable`). *Cambia* la ficha §3.4 g y R-20, y matiza la 249 («pasa a recibido si no le queda pendiente»).
- **259 · Una unidad vence en el mes de su entrega** (si no tiene entrega conocida, en el de ingreso). *Reemplaza* el ajuste sin número de la `0.24.0` («el menor entre el mes de ingreso y el de la entrega»). *Por qué:* el flujo lee la entrega y `cerrar_llegadas` solo acepta entregas de meses cerrados; con el «menor de los dos», una asignación con ingreso en un mes cerrado y entrega en uno futuro aparecía en «Por cerrar» y la base la rechazaba. Con la entrega, la insignia «Ingreso vencido», «Por cerrar», la base y el flujo dicen lo mismo. Reprogramar aplica la misma regla para decidir si algo sigue vencido.
- **260 · Deshacer un cierre no deja un embarque Recibido con pendiente, ni deshace sobre un agrupador cancelado** (`0051`: `deshacer_cierre_llegada` con la misma firma). Tras deshacer, si el embarque sigue recibido y alguna asignación activa de compra confirmada tiene pendiente, vuelve a en tránsito (si tiene hito confirmado o estaba en tránsito antes de pasar a recibido) o a planificado; la regla de la `0050` para el caso de un solo cierre no cambia. Si el embarque o el paquete del cierre están cancelados, responde `no_editable` sin escribir. *Por qué:* con dos cierres en el mismo embarque (un paquete y el resto), deshacer cualquiera de los dos dejaba el embarque recibido con unidades pendientes, que ya no se pueden reprogramar; y deshacer sobre un agrupador cancelado reabriría unidades en algo que ya no cuenta. *Descartado:* exigir que los cierres se deshagan en orden inverso, que obliga a deshacer lo que estaba bien.
- **261 · Versión `0.24.1 · M8 e` y migración `0051`, aplicada antes del código y después de publicar la `0.24.0`.** Es un parche de la `0.24.0` con la misma letra, aunque trae migración, porque son ajustes de la misma ficha y la `0051` solo reemplaza una función, sin tablas ni pantallas nuevas; la regla de 08b-1b (migración nueva, siguiente versión menor) es para entregas nuevas. La `0051` se aplicó en Vector2 el 2026-12-05 con la `0.24.0` corriendo, y es inocua para ese código porque mantiene la firma y el contrato de `deshacer_cierre_llegada` (el código viejo ya conocía `no_editable`); por eso no hizo falta una ventana conjunta, a diferencia de la `0050` (253).

## 2026-12-05 · Regla de negocio (de Javier): recibir no mueve el stock (decisión 262)

- **262 · Dar por recibido un embarque, un paquete o una compra nunca mueve el stock real; solo lo saca de Por recibir.** En Vector2 hay dos stocks: el **real**, que es el que se carga mes a mes (`venta_stock_mensual`) y es la única verdad, y el **por recibir**, que es lo que aparece en los flujos como llegadas pendientes. Recibir (08b-2), cerrar una llegada (08e) o registrar una recepción solo descuenta del por recibir; ninguna recepción suma unidades al stock real ni a una proyección cerrada. *Por qué:* Javier lo fijó el 2026-12-05 al revisar el alcance de 08b-2 («Recibir un embarque nunca va a mover el stock»). Ya era el comportamiento de 08e (cerrar sin mover stock); esta decisión lo vuelve regla general para cualquier diseño futuro. *Pendiente para 08b-2:* qué pasa con una recepción en un mes abierto (por ejemplo diciembre) antes de cargar su stock: si sale de Por recibir en el acto o al cerrar el mes (pregunta abierta a Javier). **La siguiente libre era la 263**; M15 tomó de la 263 a la 274 (bloque siguiente).

## 2026-12-07 · M15 (`0.25.0 · M15`): precios objetivo de compra por GML × agrupación de marca y parámetros teóricos (decisiones 263 a 274)

Ficha `docs/modulos/15-precios-objetivo.md` (§9), construida el 2026-12-07 con la migración `0052`. Responde al pedido de Javier del 2026-12-05 (PVP máximo y mínimo, marcaje y precio objetivo de compra por GML × agrupación de marca, con factor de importación y tipos de cambio teóricos) y a sus respuestas del mismo día: **factor de importación por origen** (Perú 1, Panamá 1,25, USA 1,35, Europa 1,30, Asia 1,30), **USA, Panamá y Asia en dólares** (TC 3,5) y **solo Europa en euros** (TC 4,1), y **el origen de una compra es el país del proveedor**, con Asia y Europa como bloques. Las seis preguntas de §11 de la ficha no bloqueaban y se construyó con la recomendación de cada una (un solo marcaje por combinación, Perú con y sin IGV, sin aviso de terminación 9,90); Javier puede corregirlas en el hito (sección AC del checklist).

- **263 · M15 es un módulo nuevo, no una entrega de M8.** Tomó la versión `0.25.0 · M15` (siguiente menor libre: trae migración y pantalla) y la migración `0052`; commits `M15:`. *Por qué:* es un maestro que leen después Compras y Proformas, como M13 Intercompany, y no una pieza del flujo. *Descartado:* llamarla `08h`, que la ataría a la familia de M8.
- **264 · Fórmula del precio objetivo.** `objetivo_o = PVP ÷ (1 + IGV) ÷ marcaje ÷ factor_o ÷ TC(moneda_o)`, con TC 1 para soles, sin redondear pasos intermedios y con redondeo mitad hacia arriba a 2 decimales solo al final (con una función segura: 1,005 da 1,01). El PVP es el precio de etiqueta, con IGV. El marcaje es PVP sin IGV ÷ costo puesto sin IGV, exactamente el inverso del CV de COTV y de 08c R19: marcaje 2,5 equivale a CV 40 %. Perú se muestra sin IGV (el IGV de la compra local es crédito fiscal) y, debajo, con IGV, como referencia para la factura del proveedor local. Un solo marcaje por combinación vale para los cinco orígenes, porque el factor y el TC de cada origen ya recogen la diferencia de costo (§11, pregunta 1). *Por qué:* con los datos de ejemplo de COTV (PVP 75, marcaje 2,5, factor 1,3, TC 3,4) da 5,75 USD, igual que su FOB objetivo; el hito pide a Javier confirmarla con un caso real.
- **265 · Los precios objetivo se calculan, no se guardan.** Solo se guardan PVP máximo, PVP mínimo y marcaje por combinación, y los parámetros versionados. La pantalla, la vista previa y el Excel calculan con la misma función pura (`calculo.ts`). *Por qué:* cambiar un tipo de cambio o un factor mueve todos los objetivos a la vez sin recalcular ni migrar nada, y si la fórmula resultara no ser la de Javier, cambiarla no pide migración.
- **266 · Una fila por GML × agrupación de marca, para siempre.** «Sin definir» es no tener fila activa. Quitar desactiva; volver a definir reactiva la misma fila, siempre que se mande la revisión de la fila inactiva (el formulario llega prellenado con los últimos valores); nunca se borra. El historial (`precio_objetivo_eventos`) es de solo inserción, con la foto del nombre de la combinación, el lote de importación y la versión de parámetros vigente al escribir. *Por qué:* una combinación tiene un solo historial en toda su vida y el historial se lee igual aunque después se renombre la línea o la agrupación.
- **267 · `parametros_teoricos` es la única fuente de los factores por origen, los tipos de cambio y el IGV en todo Vector2.** Es versionada, de solo inserción, con semilla v1 (1 · 1,25 · 1,35 · 1,30 · 1,30 · USD 3,5 · EUR 4,1 · IGV 18 %, los valores de Javier) y vigente = la de versión máxima. Las columnas `factor_importacion`, `tipo_cambio`, `igv_pct` y `factor_local` de `parametros_precio` (08c §2.6, sin construir) dejan de existir: esa tabla, si sobrevive, queda solo con el markup del PVP sugerido. El CV esperado de las Proformas (08c R19) usará el factor y el TC del origen del proveedor. Recorta la reservada 89, que se registrará con ese recorte cuando se construya la E2 de 08c. *Por qué:* dos tablas darían dos tipos de cambio (3,5 aquí, 3,4 en 08c) y factores que se desalinean sin que nadie lo note. *Descartado:* sembrar sin valores, como 08c: con la semilla siempre hay una versión que citar en la pantalla, el Excel y el historial.
- **268 · Cinco orígenes con moneda fija en el código** (Javier, 2026-12-05): Perú en soles; Panamá, USA y Asia en dólares; Europa en euros. La moneda no es un parámetro editable (vive en `origenes.ts`). *Por qué:* Javier la dio como regla, y una moneda que cambiara cambiaría el significado de los objetivos ya registrados en el historial, no un valor. Un origen nuevo pide columna y migración.
- **269 · El origen de una compra sale del país del proveedor**, con Europa y Asia como bloques de países (Javier, 2026-12-05). El mapa país → origen (`paises_origen`) irá versionado en `parametros_teoricos` y llega con la E2 de M15, no en la `0052`. Sin país, con «Otro» o con un país fuera del mapa no hay origen: nunca se cae a la moneda de la compra ni se convierte por moneda sola. Un proveedor intermediario sigue su país (§11, pregunta 4). En esta entrega solo se muestra cuántos proveedores activos no tienen país, para completarlos antes de la E2.
- **270 · Roles.** Admin y planner definen, editan, reactivan, quitan, importan y guardan parámetros (`requirePlanner`). El comprador ve todo, incluidos los PVP y el marcaje, los parámetros y el historial, descarga el Excel y entra con el filtro «Definidas». *Por qué:* lo necesita para negociar, y no es venta real de M5 (que el comprador no ve, decisión 113).
- **271 · Menú.** Maestros → «Precios objetivo», sin restricción de rol, con las pestañas Precios, Parámetros teóricos e Historial.
- **272 · Importación todo o nada.** Tres celdas vacías = sin cambio; una fila igual a lo guardado es «sin cambios» aunque la combinación ya no esté vigente; una fila incompleta, repetida, inválida o no vigente con cambios bloquea el archivo entero. La huella de la vista previa, las revisiones comprobadas bajo candado y el choque de unicidad atrapado impiden pisar cambios ajenos. Importar nunca quita. *Por qué:* el Excel exportado (con las filas fuera de vigencia) se puede reimportar sin tocarlo y sin errores.
- **273 · «Del plan»** = el par tiene unidades en el horizonte de la misma proyección cerrada que usa Flujo. Solo marca y filtra; no restringe qué se puede definir.
- **274 · La alerta en la captura de compras es la E2 de M15**: no bloquea y compara el costo solo contra el objetivo del origen del proveedor; si la moneda de la compra no es la del origen, avisa y no convierte.

**Ajustes al construir, sin número propio** (detalle en §13 de la ficha). Van aquí porque un lector de la ficha podría buscarlos y no encontrarlos:

- **«Del plan» lee la cerrada con `leerFilasConAnios` de M7** y no con una consulta propia: la regla 44 de M7 deja `proyeccion_filas` y `proyeccion_fila_anios` solo a `src/lib/proyeccion/consultas.ts`. El año del plan es el `anio_en_curso` de la cerrada que encuentra `buscarCerrada`.
- **El lector de celdas numéricas rechaza las comas ambiguas** (`2,569`, `1,299` sin punto decimal), porque podrían ser un marcaje con decimales o un número con miles, y adivinar mal mueve todos los objetivos de la fila sin aviso. *Descartado:* interpretar la coma según la columna.
- **La `0052` trae una quinta función, `precio_objetivo_resumen`**, pura y solo para `service_role`, que arma el texto del historial igual desde la pantalla y desde la importación.
- **«Ver esta importación»**: el reporte de `aplicar` devuelve el `lote_id` y el historial acepta el filtro por lote.
- **Las pruebas siguen la convención del repo (`tests/`)** y no las carpetas `__tests__` que asignaba la ficha.

## 2026-12-07 · M0 (00b, `0.26.0 · M0 b`): rol «Gerente de compras» (decisiones 275 a 282)

Pedido de Javier del 2026-12-07: «un tipo de usuario gerente de compras que tenga acceso a ver todo, excepto crear usuarios, pero igual pueda tener GM asignados». Precisó el mismo día que también escribe todo lo que escriben el planner y el comprador. Ficha `docs/modulos/00b-rol-gerente-de-compras.md`; migración `0053_rol_gerente_compras.sql`, aplicada en Vector2 el 2026-12-07.

- **275 · El gerente de compras ve todo, escribe todo lo que escriben el planner y el comprador, y puede tener GM asignados; lo único que no puede es gestionar usuarios** (Javier). En código, `puedeEditarMaestros` lo admite, así que `requirePlanner` lo deja pasar en todas sus rutas sin tocarlas una por una, y las reglas del comprador (borrador propio, actor `restringido`) no se le aplican. *Por qué:* dirige a los compradores y revisa la planificación; abrir ruta por ruta habría dejado huecos. Si un día aparece algo que deba ser solo del planner, se agrega un predicado nuevo y no se toca `requirePlanner`.
- **276 · Un rol nuevo, `gerente_compras`, en `perfiles.rol`**, con etiqueta «Gerente de compras». *Descartado:* un indicador `es_gerente` sobre el rol planner o comprador (dos campos para un mismo concepto; los guards tendrían que mirar los dos).
- **277 · El gerente ve `/usuarios` en solo lectura**, con un guard nuevo, `requireVerUsuarios`, que usa solo `GET /api/usuarios` (responde con columnas explícitas para que una columna futura no le llegue por omisión). Crear, cambiar rol, activar, desactivar, resetear clave y eliminar siguen con `requireAdmin`. *Por qué:* «ver todo, excepto crear usuarios». *Descartado:* ocultarle la pantalla (no sería «ver todo»).
- **278 · Excepción a «Migraciones sin `DROP`» (2026-10-05) para ampliar un `check`.** Los tres `check` de rol (`perfiles_rol_check`, `revisiones_seguimiento_rol_check`, `decisiones_lamina_rol_check`) se amplían con `alter table … drop constraint if exists X, add constraint X check (…)`, una sentencia por tabla, escrita literalmente en el archivo versionado (nunca en un `execute` dinámico), seguida de una poscondición `do $$` que falla si el constraint no contiene `gerente_compras` o si queda más de un `check` sobre `rol`, y del registro en `migraciones_aplicadas`. Se aplica con `apply_migration` en una sola pasada; si Supabase pide confirmar la operación destructiva, la confirma Javier, sin esquivarla. *Por qué:* la regla de 2026-10-05 existe porque la herramienta se quedaba esperando una confirmación, no porque el `DROP` sea malo en sí; una sola sentencia `alter table` es atómica (no hay un instante sin restricción) e idempotente. **La excepción vale solo para reemplazar un `check` por otro más amplio con el mismo nombre; todo lo demás sigue sin `DROP`.** *Descartado:* partir la migración y que Javier pegue un bloque a mano; una columna de rol paralela (dos verdades sobre el rol de una persona); guardar `planner` en el historial cuando escribe el gerente (falsea quién decidió).
- **279 · El gerente puede ser responsable de GM (M1b) y de viajes, embarques y paquetes (08b).** En M1b son asignables el comprador y el gerente (`puedeSerResponsableGm`); en 08b, el comprador, el admin y el gerente (`puedeSerResponsableViaje`, que reemplaza a `ROLES_RESPONSABLE_ASIGNABLE`; en SQL, `agrupador_responsable_asignable`). Con combinaciones asignadas, sus pantallas abren en «Mis…» como las del comprador. Matiza la respuesta 1 de M1b («los responsables son compradores»).
- **280 · M14: el gerente ve el tablero de dirección y no registra la decisión.** `aprobaciones_direccion.rol` sigue admitiendo solo `admin` y `POST /api/direccion/aprobaciones` sigue con `requireAdmin`.
- **281 · Las demás acciones reservadas al admin siguen siendo del admin**: motor de IA, migración del prototipo y catálogo de la mesa, recalcular con otros parámetros y sobrescribir cifras ajenas en la mesa, limpiar fotos huérfanas, quitar fotos de compras canceladas y designar aprobadores de compras (08h; el gerente verá esa pantalla en solo lectura).
- **282 · Migración `0053` y versión `0.26.0 · M0 b`**, construida antes que 08h, que toma la `0054`.

**Ajustes al construir, sin número propio** (detalle en «Lo construido» de la ficha):

- **`requirePlanner` devuelve el rol estrechado a `RolPlanificacion`** (`admin | planner | gerente_compras`) y `requireAdmin` a `"admin"`, para que el actor de la mesa y del seguimiento lleve el rol real sin conversiones. La ficha solo pedía ampliar el predicado.
- **`importar_mesa_prototipo` (0044) no se tocó** (sin uso desde la decisión 219): sigue admitiendo solo admin y planner como autores, y un archivo cuyo autor sea un gerente se rechaza con `usuarios_sin_perfil`. Falla cerrado y la ruta es solo del admin; se aceptó como hallazgo menor de seguridad.

## 2026-12-07 · Propuestas del arquitecto que cambian decisiones registradas (fichas 00b y 08h, a numerar y confirmar al construir)

**Propuesta del arquitecto, ajustada con la revisión independiente del `arquitecto-revisor`.** Se registran con su número al construir cada ficha (00b tomó las 275 a 282, ya registradas con la `0.26.0 · M0 b`; 08h toma las 283 a 298, de las que la 296 y la 297 ya se registraron con la `0.26.1 · M8 h1`, en la sección del final). Van aquí porque cambian decisiones ya registradas, y quien lea esas decisiones tiene que saber que hay un cambio en camino.

- **Propuesta 278 (ficha 00b §2.2):** registrada como **decisión 278** al construir la `0.26.0 · M0 b` (sección de arriba).
- **Propuesta 293 (ficha 08h §2.5 y §2.7): la carga inicial de compras pasa a ser solo del admin, con motivo, y queda marcada «Sin aprobación».** Cambia la decisión 107 (carga inicial de admin y planner). Además, el trigger de coherencia rechaza toda alta con `estado` distinto de `borrador` salvo `origen = 'carga_inicial'`, `importar_compra` deja de suponer `confirmada` y `carga_inicial` cuando faltan, y el importador no agrega líneas a una compra con OC emitida (se agregan desde la captura, con motivo, decisión 240). *Por qué:* con las etapas de 08h, la carga inicial sería una puerta permanente al flujo que se salta JPA y SA. Default pendiente de confirmar por Javier (pregunta 12 de 08h).

## 2026-12-07 · Propuestas del arquitecto que cambian decisiones registradas (ficha 07k, una sola proyección viva; provisionales 314 a 328)

**Propuesta del arquitecto, sin construir ni confirmar.** Pedido de Javier del 2026-12-07: «el flujo es un trabajo que nunca se cierra… se va actualizando mes a mes… Solo hay un flujo en proceso constante.» Ficha `docs/modulos/07k-proyeccion-continua.md` (§10). Las decisiones nuevas 314 a 328 se registran con su número al construir (corridas a la siguiente libre si otra ficha cierra antes; las 299 a 313 son provisionales de la ficha 16). Van aquí porque cambian decisiones ya registradas, y quien las lea tiene que saber que hay un cambio en camino:

- **M7, 2026-10-15** («la proyección cerrada, una sola por año, es el único insumo de volumen de M8») y el ciclo `en_trabajo → cerrada → archivada` de la ficha 07: Compras pasa a leer **la proyección viva** (una sola en todo el sistema), que se actualiza en el lugar; la inmutabilidad pasa a **fotos** (`estado = 'foto'`), una por mes publicado, más las manuales, las de aprobación de dirección y la de cierre de año. *Por qué:* Javier no ve sus decisiones en Compras hasta cerrar y el ciclo de copias no es su dinámica de trabajo.
- **06d, 2026-10-27** (el cierre exige crecimientos aprobados, sin excepción), **66** y **67** (en su parte «no se cierra») y **149** (en su parte «no se cierra con meses que no suman»): pasan a **salud de la proyección**, crítica o aviso, que no bloquea; se ve en rojo en Proyección, Flujo e Inicio. La invariante de la 149 sigue en cada escritura.
- **138**, **141** y **142**: la aprobación de dirección se registra sobre una foto `aprobacion` tomada al aprobar la viva; los bloqueos y el tablero miran la viva.
- **174** y **177**: el seguimiento compara contra la foto de referencia del mes (lo que Compras leía al publicarse) y «Ajustar» siempre tiene destino, la viva.
- **212** y **213**, y la frase de 07j §5.7 «el flujo cambia al cerrar»: la mesa escribe solo en la viva; el aviso de láminas sin escribir va a la salud, al Flujo y a Inicio; `mesa_copiada` solo tras el cambio de año.
- **278** (excepción a «sin `DROP`» para ampliar un `check`): se pide extenderla a `proyecciones_estado_check`.
- Tope de proyecciones en trabajo por año (M7): a lo sumo una, solo para preparar el año nuevo.

Defaults pendientes de confirmar por Javier: preguntas P1 a P7 de la ficha (§11).

## 2026-12-07 · M8 (T3b de 08h, `0.26.1 · M8 h1`): llegadas del Flujo (decisiones 296 y 297, y 329 a 333)

La T3b de la ficha `docs/modulos/08h-etapas-de-compra.md` (§2.10 y §4.5) se adelantó antes que las etapas (T1 a T3), como la ficha permitía: sin las etapas, «posible» quiere decir compra en borrador. Sin migración. Commits `3ef1344` y `f749012` (construcción), `e569cb6` y `41ad9ee` (correcciones de QA y seguridad). Se registran ahora las dos decisiones de 08h que esta tanda pone en marcha, con su número provisional; las demás (283 a 295 y 298) siguen reservadas para cuando cierren las etapas.

- **296 · Llegadas con su estado en Compras › Flujo** (Javier), **vigente en su forma adelantada.** Una sección «Llegadas de …» debajo de los totales, que se abre sola cuando los filtros dejan un único género, género · mundo o GML, y con un clic en una fila de los totales; una fila por llegada con marca, proveedor, fecha de llegada (la del embarque o la esperada), estado, unidades, compra y embarque o paquete; orden por fecha ascendente y por columna; totales por estado que cuadran con «En camino» y «Por confirmar»; canceladas ocultas por defecto. El detalle de una fila muestra la misma tabla. Los posibles (hoy, los borradores) se ven aparte, en gris, y nunca suman al stock, al IMI, a «En camino» ni a «Por recibir» (la 295, que se registrará con las etapas, ya rige en esta parte). *Por qué adelantarla:* responde a lo que Javier pidió ver («el detalle del GML») y no depende de las etapas. *Descartado:* abrirla solo con clic, una página aparte, una matriz con IMI del grupo.
- **297 · En las tablas de llegadas el comprador ve solo las de sus GM; gerente de compras, planner y admin ven todo** (Javier), **vigente en su forma adelantada.** El servicio filtra las filas antes de armar las llegadas (también el alias `entregas` de `/api/flujo/fila`) y el cuadre usa esas mismas filas. Los lotes sin reparto guardado no cuentan para el comprador (no se puede afirmar que sean suyos; hallazgo de QA y seguridad sobre `3ef1344`). **Es una regla de presentación, no de seguridad:** el comprador sigue viendo esas compras por `/api/compras`, `/api/compras/llegadas`, las tarjetas de embarques y la lista del Flujo, y «el responsable es un filtro, no un permiso» (M1b, decisión 28) sigue valiendo fuera de estas tablas. Pendiente de que Javier confirme que basta (pregunta 14 de 08h).

**Desvíos de la ficha al construir.** La siguiente libre era la **329**: las 299 a 316 son provisionales de la ficha 16 y las 314 a 328 de la ficha 07k (se solapan en la 314 a la 316; se resuelve cuando cierre la primera de las dos).

- **329 · «Por línea» de los totales agrupa por GML (género · mundo · línea), no por la línea del árbol.** *Por qué:* la ficha dice que en «Por línea» el clic abre las llegadas «del GML»; con la agrupación anterior, una línea presente en dos géneros o mundos sumaba en una sola fila y el clic no podía abrir un GML. Cambia lo que se veía antes: esa línea pasa a ocupar dos filas. *Descartado:* mantener la agrupación por línea y abrir las llegadas de todos sus GML (el cuadre ya no sería contra un GML).
- **330 · «Cerrar» escribe `?llegadas=no` cuando la sección se abriría sola**; si se había abierto con un clic en los totales y los filtros no dejan un solo grupo, quita el parámetro como decía la ficha. *Por qué:* si los filtros dejan un solo grupo, quitar el parámetro hacía que la sección volviera a abrirse sola en el acto; con `no` queda cerrada hasta que cambien los filtros, que la sueltan. *Descartado:* recordar el cierre fuera de la URL (se perdería al compartir el enlace).
- **331 · Un solo chip «Posibles (no suman)».** La ficha pedía un chip por estado, incluidos los posibles. Mientras solo exista el borrador hay un único estado posible; con las etapas, habrá un chip por estado posible solo si aparecen dos o más. Cada chip suma también lo que llega después del horizonte; la línea de cuadre aclara que solo usa lo de dentro. *Por qué:* dos chips con el mismo número confundían (hallazgo de QA). El chip de ocultas se llama «Canceladas» y no «Desestimadas y canceladas», porque desestimar no existe hasta las etapas.
- **332 · «Sin fila» y los lotes «de toda la red».** Las partes pendientes de un lote sin reparto guardado no entran en ninguna fila ni en el cuadre: van a un renglón «Sin fila» aparte, nunca a una fila propia de la tabla. Para el comprador son 0. Para los demás, sin filtro entran todas; con un grupo filtrado entra un lote solo si su alcance lo admite, y si su alcance no restringe lo filtrado entra marcado `de_toda_la_red` (no se sabe en qué GML caerá). *Por qué:* no esconder unidades por llegar sin sumarlas como propias del grupo. *Límite:* la pantalla muestra el total de «Sin fila», que ya las incluye, pero todavía no separa la parte «de toda la red».
- **333 · Las canceladas se leen acotadas, con un tope de 200.** Solo a pedido (chip «Canceladas»), solo de los GML pedidos y de entregas dentro del horizonte, y como mucho las 200 compras canceladas más recientes; si había más, la API responde `canceladas_incompletas` (la pantalla todavía no lo muestra). *Por qué:* hallazgo de seguridad: sin tope, encender el chip leía todas las canceladas de la historia. *Descartado:* paginar las canceladas (no se pidió verlas todas).
