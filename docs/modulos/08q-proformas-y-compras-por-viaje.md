# 08q · Proformas y Compras por viaje

> **Estado (2026-12-23): E1 construida como `0.41.0 · Proformas`, sin publicar hasta que Javier la vea; falta el hito BL (§10.1 y sección BL de `docs/pruebas/cowork-checklist.md`). La E0, la E2 y la E3 no están construidas: esperan respuestas y permisos de Javier (§1.1 y §15).** Lo que la construcción cambió respecto de la especificación está en §17 a §19. Especificación del `arquitecto`, ajustada tras la revisión del `arquitecto-revisor` y una comparación del costo en soles con COTBV (T0b). Reemplaza a [08d §4](08d-paridad-cotbv.md) (P1) y a lo que 08c decía de proformas (§2.6, §2.7, §3.4 y §4.5, reglas R18 a R23 y R25). La Galería y el Directorio (P2) siguen en 08d §5.1.
>
> - **Por qué ahora.** Javier quiere dejar COTBV. Las proformas y las compras por viaje son lo que más usa allí.
> - **Base:** rama `proformas-08d` sobre la `0.40.1 · Pagos`. Las citas de archivo y línea son de ese árbol.
> - **Cuatro entregas, en este orden:** E1 (Compras por viaje e interna), E0 (datos de COTBV), E2 (externa y PDF) y E3 (precios). **Solo la E1 se construye sin esperar a Javier.** Se llama E0 porque alimenta a la E2, no porque vaya primero.
> - **Numeración:** E1 `0.41.0 · Proformas` (construida), E2 `0.41.1 · Proformas` (prevista); hito **BL**; decisiones **590 a 608**, de las que están registradas en `docs/DECISIONES.md` las de la E1 (§13), más las **609 a 612**, que nacieron al construir. La migración `0068`, si sigue libre, la toma la E0. Commits `M8:`; sin «M8» en el nombre de la versión (`tests/ux10.textos.test.ts`).
> - **Sin datos reales.** Proveedores, viajes, marcas y cifras de los ejemplos son inventados. Lo medido en producción no va en esta ficha: solo lo que el diseño necesita, sin cifras.

## 1. Objetivo

Que Javier y los compradores saquen de Vector2 lo que hoy sacan de COTBV: qué se compró en cada viaje, a quién, cuánto y a qué costo (**Compras por viaje** y **proforma interna**), y un documento limpio para mandar a un proveedor (**proforma externa**).

Los costos se muestran tal como están guardados y los soles nunca se suman con los dólares. Las pantallas solo leen; la única entrega que escribe datos es la E0, y no corre sin el visto bueno de Javier.

### 1.1 Alcance por entrega

| | E1 · Interna y por viaje | E0 · Datos de COTBV | E2 · Externa y PDF | E3 · Precios |
|---|---|---|---|---|
| Qué da | `/compras/proformas` con «Compras por viaje» y «Proforma interna», y su Excel | Descripción, modelo, fotos y FOB en dólares en las líneas de los viajes | Pestaña «Proforma externa», su Excel, y el PDF de la externa y la interna | PVP, CV y margen en la interna |
| API | `GET /api/compras/proformas` | ninguna | `GET /api/compras/proformas/externa` | campo opcional en la interna |
| Migración | ninguna | `0068`, solo para el FOB | ninguna | solo si los markups se deben poder editar |
| Escribe datos en producción | no | **sí** | no | no |
| Espera a Javier | **no** | **sí**: autorización y dos llaves (§9.6) | sí: preguntas 3 y 5, y la E0 | sí: preguntas 1, 2 y 6 |

**Qué resuelve la E1 y qué no.** Sirve para consultar y descargar las compras por viaje y por proveedor. **No reemplaza todavía la proforma de COTBV:** faltan las fotos y descripciones (E0), el PDF y la externa (E2), y el PVP, el CV y la simulación de parámetros (E3).

## 2. Estado real

### 2.1 COTBV

Sin cambios en su rama principal desde `540de75` (2026-11-25).

| Pantalla | Qué hace | Archivo |
|---|---|---|
| Proforma | Interna o externa, filtro por proveedor, sobre el viaje activo. La interna suma Proveedor, PVP sugerido y CV %, con cuatro parámetros que se editan en pantalla. Excel, PDF con fotos y Compartir | `components/ProformaTable.tsx`, `lib/proforma-pdf.ts` |
| Compras por viaje | La interna de todos los viajes, con filtros de viaje y proveedor. Excel, sin PDF | `components/ComprasPorViajeTable.tsx` |
| Cálculo | PVP en soles = FOB por un multiplicador fijo, redondeado a X9,90. CV = FOB × factor de importación × tipo de cambio × IGV ÷ PVP. El costo está en dólares | `lib/pricing.ts` |

Dos cosas que **no se copian**: la externa de COTBV es la interna con columnas ocultas en el navegador, y admite «Todos los proveedores». Muestra al proveedor género, mundo, línea, agrupación y marca.

### 2.2 Vector2

| Pieza | Estado real |
|---|---|
| Proformas | **No existe nada**: ni ruta, ni pantalla, ni `src/lib/proformas/` |
| Moneda | Una por compra, `PEN` o `USD` (`src/lib/compras/tipos.ts:59`); por defecto `PEN` (`0025_flujo_y_compras.sql:134`) |
| Costo | `compra_lineas.costo_unitario numeric(12,4)`, nulo permitido (`0025:233`). El formulario lo rotula «Costo unitario (S/)» o «(US$)», con la ayuda «Opcional, en la moneda de la compra.» (`src/components/compras/formulario-linea.tsx:260`), y no pregunta qué incluye |
| Unidades | `unidades` y `unidades_canceladas` (`0025:230`): lo comprado de verdad es la resta |
| OC | `compras.numero_oc`. Con OC emitida es `etapaDeCompra(c) === "oc_emitida"` (`src/lib/compras/etapas.ts:53`) |
| Compras sin OC | Parámetro `?sin_oc=0` y su lectura en `src/components/compras/filtros-compartidos.ts` (`PARAMETRO_SIN_OC`). `InterruptorSinOc` trae una ayuda que habla del Flujo: aquí se usa el `Switch` del kit con ayuda propia, como en Pagos |
| Viaje | `compras.viaje_id`. Barra y preferencia: `src/components/compras/agrupadores/barra-viaje-activo.tsx` (variante `compacta`) y `use-viaje-activo.ts`. **La API nunca lee la cookie** (decisión 130). La barra rotula «Sin viaje (locales)» (`:50`) |
| Descripción y modelo | `compra_lineas.descripcion` (≤ 200) y `modelo` (≤ 60) (`0039:210-218`). El importador no los trae |
| Fotos | Miniatura de 320 px por `urlMiniatura(id)` (`src/lib/fotos/rutas.ts:13`), con guard |
| Factores, TC e IGV | `parametros_teoricos` (`0052:205`), con `leerParametrosVigente` (`src/lib/precios-objetivo/consultas.ts:31`): un factor por origen, el tipo de cambio y el IGV, con versiones |
| País → origen | **Sin construir** (E2 de M15) |
| Excel | `celdaSegura` (`src/lib/mesa/excel.ts`) y `descargarLibro` (`src/app/(app)/planificacion/proyeccion/descarga-libro.ts`) |
| PDF | Nada: ni `window.print`, ni `jspdf` en `package.json` |
| Modelo a seguir | «Pagos comprometidos» (08p): la API entrega las filas y una función pura filtra y agrega (`src/lib/compras/pagos-hoja.ts`); los filtros viven en la URL |
| Menú | Compras, para los cuatro roles (`src/lib/nav.ts:101-121`). `puedeVerRuta` autoriza por prefijo |

### 2.3 Qué se comprobó en los datos (solo lectura, diciembre de 2026)

Aquí van solo las conclusiones que mueven el diseño. Las cifras no se escriben en el repo.

- **La mayoría de las compras está en soles**, también las de proveedores del exterior a los que se paga en dólares. No se puede dar un número exacto porque muchos proveedores no tienen país.
- **El bloque más grande es «Sin viaje».** «Sin viaje» no significa «local»: también hay compras del exterior, compras de proveedores sin país y borradores.
- **Casi ninguna línea tiene descripción o modelo y ninguna tiene foto.** Algunas no tienen marca.
- **Hay más de 1 000 líneas**, el corte de PostgREST, y un solo proveedor puede reunir varios cientos.

**Costo en soles frente a COTBV (T0b).** Una comparación con COTBV sugiere que el costo de las importaciones ya incluye factor de importación y tipo de cambio, sin IGV; **falta que Javier lo confirme**. Es la opción B de §8.2.

- **Qué tan firme es.** Es un indicio, no una confirmación: otra lectura del mismo costo también es posible, y la comparación sola no la descarta.
- **Es un costo calculado, no facturado.** Saldría de multiplicar por parámetros, no de sumar el flete y la aduana reales.
- **Esos parámetros no son necesariamente los de hoy** en M15, y pueden cambiar de una compra a otra.

**Lo que no se ha comprobado.** Qué incluye el costo de las compras locales y de las que no tienen país.

### 2.4 De dónde vienen las compras

Se cargaron con el archivo «Por recibir» del 1 de diciembre de 2026 (`docs/CHANGELOG.md:1481`), que lista **lo que faltaba entrar** (decisión 232). Lo que ya había llegado no está: un viaje con mercadería recibida antes de esa fecha muestra menos de lo que se compró. **La pantalla no puede decir «todo lo comprado en el viaje»**, y lo aclara (§5.2).

### 2.5 Qué cambia respecto de 08d §4

| 08d §4 | Aquí | Por qué |
|---|---|---|
| Tabla `parametros_precio`, con función, rutas y panel | **No se crean** | M15 ya guarda versionados el factor, el TC y el IGV (decisión 267) |
| PVP, CV, venta potencial y simulación desde el primer día | Pasan a E3 | Falta confirmar qué incluye el costo |
| Una ruta con `tipo=interna\|externa` | Dos rutas | La externa no comparte ni tipo ni armado con la interna |
| «Incluir borradores», apagado | Interna: «Incluir compras sin OC», encendido y con su cifra aparte. Externa: apagado | Vocabulario de 08j; a un proveedor no se le mandan estimados por descuido |
| Filtro `compra_id`, hasta 50 | Se conserva en la externa | Un proveedor tiene varias compras |
| Tope de 2 000 filas con respuesta truncada | Sin truncar, hasta 10 000 | El tope de antes quedaría corto pronto |
| PDF con `jspdf` y Compartir | Se conserva, en la E2 | §6.3 |
| Tres roles | Cuatro | 00b |

## 3. Modelo de datos

**E1 y E2: ninguna tabla, columna, función ni índice nuevo.** Se lee:

| Tabla | Columnas |
|---|---|
| `compras` | `id, numero, numero_oc, referencia, fecha_compra, estado, etapa, confirmada_at, origen, moneda, proveedor_id, viaje_id` |
| `compra_lineas` (activas) | `id, compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas, unidades, unidades_canceladas, costo_unitario, descripcion, modelo, created_at` (y `fob_usd` desde la E2) |
| `compra_linea_entregas` (activas) | `linea_id, periodo, unidades` |
| `compra_linea_fotos` (activas) | `id, linea_id, created_at` |
| `proveedores` | `id, nombre, pais, es_intercompany` |
| `compra_viajes` | `id, codigo, nombre` |

- Los nombres del árbol, marcas y agrupaciones salen de `nombresDeCatalogo` (`src/lib/compras/servicio.ts:415`), que ya tiene caché.
- Todo se lee con `leerTodo` (`src/lib/arbol/consultas.ts:19`) y orden estable: las líneas superan el corte de 1 000 de PostgREST.
- **Nunca se leen** `nota`, contactos, dirección, identificación ni formas de pago.
- Una proforma no se guarda ni se numera: es una vista de las compras en ese momento, y lleva su fecha.

**E0: una columna y una función (migración `0068`, marcador `08Q0`).**

| Pieza | Definición | Por qué |
|---|---|---|
| `compra_lineas.fob_usd` | `numeric(12,4) null`, `check (fob_usd is null or fob_usd > 0)`, con `comment` | El precio acordado con el proveedor, en dólares, **aparte** del costo registrado. No reemplaza `costo_unitario` ni cambia la moneda de la compra, que ya leen Pagos y el Registro |
| `fijar_fob_linea(p_compra, p_linea, p_antes, p_fob, p_actor)` | Igual que `editar_ficha_linea` (`0039:1114`): candado de la línea, compara el valor previo, deja evento, no toca `compras.revision`. `security invoker`, `search_path` vacío, solo `service_role` | Nada se escribe a mano en tablas (decisión 106) |

Sin índice: nadie filtra por `fob_usd`. No se guarda en la compra porque cambia por línea.

## 4. Contratos de API

Los dos `GET` empiezan con `requireUser`, leen con `supabaseAdmin()` y responden `{ data }`. Ninguno escribe.

### 4.1 `GET /api/compras/proformas` (E1)

**Sin parámetros** (`z.strictObject({})`; uno desconocido da `400`). Trae todas las líneas y el navegador filtra, como en «Pagos comprometidos». Así la interna puede decir «10 de 250 líneas» sin pedir dos veces.

```ts
type FilaProformaApi = {
  linea_id: string;
  compra: { id: string; numero: string; numero_oc: string | null; referencia: string | null; fecha_compra: string;
            etapa: EtapaCompra; con_oc: boolean;                // con_oc = etapaDeCompra(...) === "oc_emitida"
            carga_inicial: boolean };                           // origen = "carga_inicial"
  proveedor: { id: string; nombre: string; pais: string | null };
  viaje: { id: string; codigo: string; nombre: string } | null; // null = «Sin viaje»
  foto_url: string | null;                                      // miniatura de la foto activa más antigua
  tipo: TipoLinea;
  genero: string | null; mundo: string | null; linea: string | null; equivalencia: string | null;
  agrupacion_marca: string | null; marca: string | null; tallas: TallasCompra;
  descripcion: string | null; modelo: string | null;
  moneda: Moneda;
  unidades: number;                                             // unidades − unidades_canceladas
  costo_unitario: number | null; total: number | null;          // como está guardado, en `moneda`
  entregas: { periodo: Mes; unidades: number | null }[];
};
type ProformaInternaApi = { hoy: string; filas: FilaProformaApi[] };
```

| Error | Cuándo |
|---|---|
| `401`, `403` | Los del guard |
| `400` | Un parámetro desconocido |
| `409 demasiadas_lineas` | Más de 10 000 líneas: «Son demasiadas líneas para esta pantalla. Avisa a un administrador» |
| `500` | Fallo de lectura, con el mensaje común |

**La función pura que lo agrega todo** (`src/lib/proformas/agregar.ts`). La pantalla y el Excel nunca suman por su cuenta.

```ts
type FiltrosProforma = { viaje: string | null;                  // uuid | "sin_viaje" | null = todos
  proveedor_id: string | null; desde: string | null; hasta: string | null; q: string; incluir_sin_oc: boolean };
type Importes = { USD: number | null; PEN: number | null };     // null = no hay líneas con costo en esa moneda
type Cifras = { compras: number; proveedores: number; lineas: number; unidades: number; importe: Importes;
                lineas_sin_costo: number; sin_oc: { compras: number; lineas: number; unidades: number; importe: Importes } };
type ProformaAgregada = {
  filas: FilaProformaApi[];                                     // filtradas y en el orden de §5.3
  lineas_en_total: number;                                      // antes de filtrar
  total: Cifras; en_viajes: Cifras; sin_viaje: Cifras;
  por_viaje: { viaje: FilaProformaApi["viaje"]; cifras: Cifras; proveedores: { proveedor: FilaProformaApi["proveedor"]; cifras: Cifras }[] }[];
  por_proveedor: { proveedor: FilaProformaApi["proveedor"]; cifras: Cifras; viajes: { viaje: FilaProformaApi["viaje"]; cifras: Cifras }[] }[];
  avisos: { compras_carga_inicial: number; compras_exterior_en_soles: number; compras_en_soles_sin_pais: number };
  columnas: { foto: boolean; descripcion_modelo: boolean };     // false = ninguna fila filtrada la tiene
};
declare function agregarProforma(filas: readonly FilaProformaApi[], filtros: FiltrosProforma): ProformaAgregada;
```

### 4.2 `GET /api/compras/proformas/externa` (E2)

```ts
proformaExternaQuery = z.strictObject({
  proveedor_id: z.uuid(),                                        // obligatorio
  compra_id: z.array(z.uuid()).max(50).optional(),               // ausente = todas las del proveedor
  viaje_id: z.union([z.uuid(), z.literal("sin_viaje")]).optional(),
  desde: fechaIso.optional(), hasta: fechaIso.optional(),        // sobre fecha_compra, inclusive
  sin_oc: z.enum(["0", "1"]).optional(),                         // ausente = "0": solo compras con OC emitida
});

proformaExternaSchema = z.strictObject({                         // lista cerrada: también valida la SALIDA
  proveedor: z.strictObject({ nombre: z.string() }),
  fecha: z.string(),
  incluye_sin_oc: z.boolean(),
  filas: z.array(z.strictObject({
    oc: z.string().nullable(), oc_emitida: z.boolean(), fecha_compra: z.string(),
    foto_url: z.string().nullable(), marca: z.string().nullable(), producto: z.string(),
    tallas: z.enum(TALLAS_COMPRA), unidades: z.number(),
    precio_usd: z.number().nullable(), total_usd: z.number().nullable(),
  })),
  totales: z.strictObject({ unidades: z.number(), usd: z.number().nullable(), lineas_sin_precio: z.number() }),
});
```

| Error | Cuándo |
|---|---|
| `400 proveedor_requerido` | Falta `proveedor_id` |
| `404 proveedor_no_encontrado` | No existe |
| `404 compra_no_encontrada` | Un `compra_id` que no existe, está cancelado o es **de otro proveedor**. Los tres dan lo mismo, para no revelar cuál |
| `409 compra_sin_oc` | Un `compra_id` sin OC emitida y `sin_oc` apagado |
| `409 proveedor_sin_destinatario` | «VARIOS» o intercompany (R-14) |
| `400` | Filtros mal formados. La respuesta no repite nombres internos |

**Cómo se garantiza que no sale nada interno:**

1. La consulta filtra por `proveedor_id` en la base. Las entregas no se leen y las fotos se leen por tandas (`enTandas`), porque varios cientos de ids no caben en una URL.
2. `src/lib/proformas/externa.ts` construye cada fila campo por campo desde su propia lectura. No importa nada de la interna.
3. El servicio pasa la respuesta por `proformaExternaSchema.parse`. Una clave de más es un `500` registrado en el log, nunca una fuga.
4. El Excel y el PDF reciben solo `ProformaExternaApi`.

## 5. Pantallas

### 5.1 Menú, pestañas y URL

- Entrada nueva en Compras, **«Proformas»** → `/compras/proformas`, después de «Viajes y embarques», con `ancho: "amplio"`.
- Pestañas (`Tabs` del kit): **Compras por viaje**, **Proforma interna** y, desde la E2, **Proforma externa**. En la E1 la externa no se anuncia.
- En el detalle de un viaje, el enlace **«Proforma del viaje»** abre la interna de ese viaje.
- La página usa `perfilActual`, `Suspense` y la carga común, como `/compras/pagos`.

| Parámetro (E1) | Valores | Ausente |
|---|---|---|
| `vista` | `interna` | Compras por viaje |
| `agrupar` | `proveedor` | por viaje |
| `viaje` | uuid, `sin_viaje` o `todos` | En Compras por viaje, todos; en la interna, el viaje activo |
| `proveedor`, `desde`, `hasta`, `q` | uuid, fechas `aaaa-mm-dd`, texto | sin filtro |
| `sin_oc` | `0` | incluidas |

Un `viaje` en la URL manda sobre el viaje activo y **no** cambia la preferencia guardada. Un valor mal formado se ignora.

### 5.2 Compras por viaje (E1)

| Zona | Qué muestra |
|---|---|
| Introducción | «Lo comprado por viaje y por proveedor, con el costo registrado. Todavía no reemplaza la proforma de COTBV: faltan sus fotos, PDF, PVP y CV.» |
| Filtros | Viaje, proveedor, fechas de compra, búsqueda (proveedor, compra, OC, marca, descripción, modelo) e «Incluir compras sin OC» |
| Cifras | Dos bloques, **«En viajes»** y **«Sin viaje»**. Cada uno: compras, líneas, unidades, Total US$, Total S/ y «de ello, sin OC» |
| Selector | **Agrupar por: Viaje · Proveedor** |
| Cuadro por viaje | Una fila por viaje, por código de mayor a menor (el más reciente primero), y «Sin viaje» al final. Columnas: compras, proveedores, líneas, unidades, Total US$, Total S/, unidades sin OC y, si las hay, líneas sin costo. Pie con el total. Al abrir una fila, sus proveedores |
| Cuadro por proveedor | Una fila por proveedor con las mismas cifras. Al abrirla, sus viajes |
| [Ver líneas] | Abre la interna con ese viaje y ese proveedor |
| [Descargar Excel] | §6.1 |

- **Nota sobre la fuente**, visible mientras haya compras de carga inicial entre lo filtrado: *«12 de 40 compras vienen de la carga inicial, hecha con el archivo «Por recibir» del 1 de diciembre de 2026. Ese archivo lista lo que faltaba llegar: un viaje puede mostrar menos de lo que se compró.»* Los números son un ejemplo y salen de `avisos`.
- Una moneda sin líneas muestra «—», nunca 0,00.
- La ayuda de «Total» dice que descuenta las unidades canceladas y que el detalle del viaje y las hojas `COSTO` y `POR_PROVEEDOR` del Registro usan las originales, así que pueden mostrar más.

### 5.3 Proforma interna (E1)

Con la barra compacta del viaje activo (`BarraViajeActiva`) y los mismos filtros. Orden: viaje (como en §5.2), proveedor, género, línea del árbol, marca, compra, id de la línea.

**Arriba, siempre: «10 de 250 líneas».** Si hay un viaje elegido, a su lado [Ver todos los viajes], que pone `viaje=todos` sin tocar la preferencia.

| Columna | Nota |
|---|---|
| Proveedor (fija a la izquierda) | |
| Viaje | Solo con más de un viaje a la vista |
| Foto | **Se oculta si ninguna fila filtrada tiene foto.** Miniatura con carga diferida |
| Compra · OC | Enlace a `/compras/registro?compra=<id>`; «OC —» si no tiene número. Insignia con la etapa si no hay OC emitida |
| Género, Mundo, Línea | «Lote al barrer» si la línea no tiene árbol |
| Agrupación de marca, Marca | |
| Descripción · Modelo | **Se oculta si ninguna fila filtrada la tiene** |
| Tallas, Llegada | «nov-26 300 · dic-26 200» |
| **Total** (fija a la derecha) | Con su moneda y, debajo, de dónde sale: unidades sin las canceladas × **costo registrado** («50 u × S/ 20.00»), o «Sin costo» si es nulo |

- El pie trae las unidades y **dos totales, uno por moneda**. Nunca hay un total general.
- **Una cifra se ve entera o no se ve**, a cualquier ancho y en cualquier posición. Hasta 20 filas la tabla se ve completa; con más, desplaza por dentro y el pie dice «Hay más filas». Si hay más columnas a un lado, se dice arriba.
- Se pintan 100 líneas y [Ver 100 más]. Los totales y el Excel son siempre de todas las líneas filtradas.
- **Un solo aviso sobre el costo**, en las dos pestañas y sin marcas por línea: *«El costo en soles se muestra como se registró; falta confirmar qué incluye. 8 compras de proveedores del exterior están en soles, y 3 no se pudieron revisar porque su proveedor no tiene país.»* Los números salen de `avisos`; la parte que valga 0 no se escribe. Sin líneas en soles no hay aviso.

### 5.4 Proforma externa (E2, después de la E0)

- El proveedor es obligatorio. «VARIOS» y los intercompany no se pueden elegir, y bajo el selector se lee: «VARIOS junta compras de varios proveedores: no tiene proforma externa».
- **Selector de compras.** Lista las del proveedor con su OC, fecha, viaje y unidades. Se marcan todas las que tienen OC.
- **«Incluir compras sin OC», apagado.** Al encenderlo aparecen las demás, sin marcar. Si se marca alguna, la pantalla avisa «2 compras no tienen OC emitida: C-000303, …», y el documento lo dice en cada fila («OC por emitir») y al pie («Incluye productos sin orden de compra emitida»).
- **Columnas del documento** (vetables): foto, OC, marca, producto, tallas, cantidad, precio en US$ y total. Foto y precio se ocultan si ninguna fila los tiene.

| Campo | Regla |
|---|---|
| **Producto** | Descripción y modelo. Sin descripción: **género y línea** («Mujer · POLO»), más el modelo si lo hay. Un lote al barrer sin descripción: «Surtido de la marca» |
| **OC** | Su número. Sin número, la fecha de la compra. **El correlativo `C-000303` nunca sale:** deja ver cuántas compras hace Lukers |
| **Marca** | «—» si no hay; nunca la agrupación |
| **Precio** | §8.3. «Por confirmar» si no hay |

- **No sale nunca:** mundo, agrupación, viaje, referencia, etapa, costo en soles ni **llegada prevista**. Ese mes es el del ingreso al stock de Lukers (decisión 115); el proveedor lo leería como su plazo de entrega, que vence antes.
- Orden: OC, marca, producto, id de la línea.
- **Antes de descargar**, fuera del documento: «*N* líneas salen sin descripción», con enlace a Fotos; «*N* líneas salen con precio por confirmar»; y «Lee las descripciones: el proveedor las ve tal como están escritas».
- Botones: [Descargar PDF], [Compartir] si el equipo lo admite, y [Descargar Excel].

### 5.5 En el celular (390 px)

- Compras por viaje: «En viajes» y «Sin viaje» en dos tarjetas; debajo, una tarjeta por viaje o por proveedor, con Total US$ y Total S/ en renglones separados.
- Interna: una tarjeta por línea. **Título: género y línea.** Debajo, proveedor, marca, unidades y total; el resto, en «Ver más». Sin hueco para la foto si no hay fotos.
- Filtros plegados con `BarraFiltros`, controles de 44 px y nada que se salga de la pantalla.

### 5.6 Permisos

| | Admin | Planner | Gerente de compras | Comprador |
|---|---|---|---|---|
| Compras por viaje, interna y externa, con costos y descargas | sí | sí | sí | sí |
| E3: PVP, CV y margen | sí | sí | sí | sí (defecto de 08c §9 C1, vetable) |
| E3: guardar parámetros | sí | sí | sí | **no** (`requirePlanner`) |

- Los cuatro ya ven hoy los costos de todas las compras (`GET /api/compras`; decisión 578). Esta pantalla no abre ningún dato nuevo.
- El comprador sigue sin ver la venta real (decisión 113).
- No hay filtro «Mis compras»: una proforma con parte de las líneas se confundiría con la completa.

## 6. Exportación

### 6.1 Excel de Compras por viaje y de la interna (E1)

En el navegador, con `descargarLibro`. Todo texto pasa por `celdaSegura` y las cifras van como números. Cada hoja empieza con su encabezado en la primera fila, para poder hacer tablas dinámicas.

| Hoja | Contenido |
|---|---|
| `COMPRAS` | Una fila por línea: Viaje, Proveedor, País, Compra, OC, Etapa, Fecha, Género, Mundo, Línea, Agrupación, Marca, Descripción, Modelo, Tallas, Llegada, Unidades, Moneda, Costo registrado, **Total US$** y **Total S/** |
| `POR_VIAJE` | Una fila por viaje y proveedor, con las cifras de §5.2 |
| `POR_PROVEEDOR` | Una fila por proveedor |
| `FILTROS` | Fecha, filtros aplicados, la nota de la fuente y el aviso del costo |

**Los totales van en dos columnas, una por moneda:** sumar una columna nunca mezcla soles y dólares. Aquí las columnas vacías no se ocultan, para que el formato no cambie entre descargas.

Archivos: `compras-por-viaje-2026-12-23.xlsx` y `proforma-interna-2026-12-23.xlsx`.

### 6.2 Excel de la externa (E2)

Una hoja, `PROFORMA`, con el proveedor y la fecha arriba y las columnas de §5.4 sin la foto. Sin filtros, otras hojas ni columnas ocultas. Archivo: `proforma-textiles-delta-ltd-2026-12-23.xlsx`. También usa `celdaSegura`: un texto que empiece por «-» o «=» se verá con un apóstrofo delante, y se acepta porque es raro.

### 6.3 PDF (E2): `jspdf`, no la impresión del navegador

| | `jspdf` con `jspdf-autotable` | Impresión del navegador |
|---|---|---|
| Compartir desde el celular | Sí, como en COTBV | No: guardar y luego compartir |
| Dirección de la página en el margen | No aparece | Hay que esconderla, y Safari en iPhone está sin comprobar |
| Número de página y encabezado repetido | Sí | Depende del navegador |
| Ruta nueva fuera del menú | No hace falta | Sí, con su propio control de sesión y de perfil inactivo |
| Costo | Dos dependencias, unos 345 KB que se cargan solo al pulsar el botón | Ninguna dependencia |

**Decisión: `jspdf`.** Comprobado hoy en un directorio aparte: `jspdf` 4.2.1 (MIT) y `jspdf-autotable` 5.0.9 se instalan aquí, `npm audit` da 0 vulnerabilidades, las tildes, «ñ» y «» salen bien con la letra por defecto, y unas 700 líneas inventadas, sin fotos, tardan una décima de segundo. El símbolo «→» sale mal: no se usa en el documento.

- A4 horizontal. Encabezado repetido con «LUKERS», «Proforma», el proveedor y la fecha de Lima; pie «Página 2 de 5». La interna dice «Uso interno» y el viaje. La externa cierra con «Esta proforma no reemplaza a la orden de compra».
- Fotos reducidas en el navegador. Con más de 300 líneas el PDF sale sin fotos y lo dice.
- Sin enlaces dentro del documento. Sus propiedades llevan solo el título y la fecha.
- Compartir va en dos pasos si el teléfono lo exige: primero genera y después muestra [Compartir]. El iPhone puede rechazarlo si pasa mucho tiempo desde el toque.
- El PDF de la interna no depende de la E0: puede publicarse antes si Javier lo pide.

## 7. Reglas de negocio

### 7.1 Ejemplo que usan las pruebas

| Compra | Proveedor | Viaje | Etapa | Línea | Moneda | Unid. | Cancel. | Costo |
|---|---|---|---|---|---|---|---|---|
| `C-000301` | Proveedor Norte (Panamá) | `269901` | OC 4601 | L1 HOMBRE · URBANO · DENIM · ALFA | USD | 100 | 0 | 3,15 |
| `C-000301` | | | | L2 HOMBRE · URBANO · POLO · ALFA | USD | 120 | 20 | 3,25 |
| `C-000302` | Textiles Delta Ltd. (Estados Unidos) | `269902` | OC emitida, sin número | L1 MUJER · CASUAL · POLO · BETA | PEN | 200 | 0 | 44,20 |
| `C-000303` | Textiles Delta Ltd. | `269901` | Negociación | L1 MUJER · CASUAL · POLO · BETA | USD | 50 | 0 | 4,00 |
| `C-000303` | | | | L2 Lote al barrer · BETA | USD | 30 | 0 | sin costo |
| `C-000304` | Hilados Andinos SAC (Perú) | — | OC 4602 | L1 HOMBRE · CASUAL · POLO · ALFA | PEN | 50 | 0 | 20,00 |
| `C-000305` | Proveedor Norte | `269901` | Cancelada | L1 | USD | 500 | 0 | 9,99 |

`C-000302` es de carga inicial. En las pruebas de la E2, su línea tiene además `fob_usd` 9,00, inventado como todo lo demás: no guarda relación con su costo en soles.

| Por viaje | Compras | Líneas | Unidades | Total US$ | Total S/ | De ello, sin OC |
|---|---|---|---|---|---|---|
| `269901` | 2 | 4 | 280 | 840,00 | — | 80 u · US$ 200,00 |
| `269902` | 1 | 1 | 200 | — | 8 840,00 | — |
| **En viajes** | **3** | **5** | **480** | **840,00** | **8 840,00** | **80 u · US$ 200,00** |
| **Sin viaje** | **1** | **1** | **50** | **—** | **1 000,00** | **—** |
| **Total** | **4** | **6** | **530** | **840,00** | **9 840,00** | **80 u · US$ 200,00** |

| Por proveedor | Líneas | Unidades | Total US$ | Total S/ |
|---|---|---|---|---|
| Hilados Andinos SAC | 1 | 50 | — | 1 000,00 |
| Proveedor Norte | 2 | 200 | 640,00 | — |
| Textiles Delta Ltd. | 3 | 280 | 200,00 | 8 840,00 |

Sin las compras sin OC: 3 compras, 4 líneas, 450 u, US$ 640,00 y S/ 9 840,00.

### 7.2 Reglas de la E1, cada una con su prueba en vitest

| # | Regla | Prueba |
|---|---|---|
| R-1 | **Qué líneas entran.** Líneas activas de compras no canceladas, con unidades netas mayores que 0 | `C-000305` no aparece; L2 de `C-000301` sale con 100; una línea con todo cancelado no sale |
| R-2 | **Nunca se suman monedas.** Todo total es `{ USD, PEN }`. Ninguna función convierte | Totales del ejemplo; prueba estática: ni `tipo_cambio` ni `parametros_teoricos` en `src/lib/proformas/` |
| R-3 | **Cuadra consigo mismo.** El total de la línea se redondea a 2 decimales, mitad hacia arriba, y los totales suman lo ya redondeado, en centavos. Se multiplica en diezmilésimas enteras, no en coma flotante | 3 × 1,1150 = 3,345 → 3,35; dos líneas así suman 6,70 y no 6,69 |
| R-4 | **Los bloques cuadran.** Σ por viaje = Σ por proveedor = en viajes + sin viaje = total, en líneas, unidades, US$, S/ y sin OC. Compras y proveedores se cuentan sin repetir, así que los proveedores no se suman entre bloques | El ejemplo, con el interruptor encendido y apagado |
| R-5 | **Sin costo no es cero.** Costo y total nulos; la línea cuenta en unidades y en «líneas sin costo». Un costo 0 sí es 0 | L2 de `C-000303`: 30 u sin importe; una línea con costo 0 da 0,00 |
| R-6 | **Sin OC, separado.** Incluidas por defecto; toda cifra dice cuánto es sin OC. Se decide con `etapaDeCompra()`, no comparando texto | `C-000302` cuenta con OC aunque diga «OC —»; una compra `recibida` también |
| R-7 | **Viaje.** Todos, `sin_viaje` o un id. La API no lee la cookie y la URL manda sobre la preferencia | `C-000304` sale con `sin_viaje` y con todos, nunca con un id; prueba estática de la cookie |
| R-8 | **Llegadas.** Meses en orden, con unidades. Si la línea tiene canceladas, solo los meses, porque las cantidades no sumarían | L2 de `C-000301` dice «nov-26», sin cantidad |
| R-9 | **Aviso del costo, por compra y no por línea.** Exterior en soles = soles y país distinto de Perú, sin mirar tildes ni mayúsculas. Sin país se cuenta aparte: no se adivina | El ejemplo da 1 y 0; con una compra más en soles y sin país, 1 y 1; «PERÚ» y «Peru» no cuentan |
| R-10 | **Orden estable**, con el `id` de la línea como desempate | Dos lecturas en distinto orden dan lo mismo |
| R-11 | **Sin truncar** | 1 001 y 2 500 líneas llegan todas, también si más de 1 000 no tienen viaje; con 10 001, `409` |
| R-12 | **Columnas vacías ocultas en pantalla**, según lo filtrado | Sin fotos ni descripciones no salen; con una sola, sí. En el Excel, siempre las 21 |
| R-13 | **Nota de la fuente** según lo filtrado | 1 de 4 en el ejemplo; filtrando Proveedor Norte, sin nota |
| R-20 | **Textos seguros** | Modelo «=1+1» no se vuelve fórmula |
| R-21 | **Solo lectura.** Ninguna ruta de proformas escribe | Prueba estática: sin `.rpc(`, `.insert(`, `.update(`, `.upsert(` ni `.delete(` |
| R-22 | **Guards** | Primera instrucción `requireUser`; los cuatro roles entran, un perfil inactivo no |
| R-23 | **Cuadra con el Registro.** Sin canceladas, unidades y costo de una compra son los de su detalle, salvo centavos por R-3 | `C-000304`: 50 u y 1 000,00 en los dos |

### 7.3 Reglas de la E2

| # | Regla | Prueba |
|---|---|---|
| R-14 | **Sin destinatario, sin externa.** Nombre normalizado en `PROVEEDORES_QUE_AGRUPAN` (`["VARIOS"]`, constante nueva en `externa-tipos.ts`) o intercompany | «Varios», « VARIOS » y un intercompany dan `409` |
| R-15 | **Precio al proveedor**, en una sola función, `precioParaProveedor(linea)`: §8.3. Nunca en soles | Con `sin_oc=1`, Textiles Delta: 200 × 9,00 + 50 × 4,00 = US$ 2 000,00 y 1 línea sin precio. Sin `fob_usd` quedan US$ 200,00 y 2 sin precio. «44.2» no está en la respuesta |
| R-16 | **Total parcial, dicho.** Con alguna línea sin precio: «Total de las líneas con precio» | El caso anterior |
| R-17 | **Un solo proveedor**, filtrado en la base | Un `compra_id` de otro da `404`; ninguna fila ajena |
| R-18 | **Con OC salvo que se pida.** Sin `sin_oc=1` no sale ninguna compra sin OC emitida | Textiles Delta por defecto: 1 fila de 200 u. Con `compra_id` de `C-000303` y sin el interruptor, `409` |
| R-19 | **Nada interno.** Cada campo interno de la prueba lleva un texto centinela: agrupación, mundo, viaje, referencia, nota, etapa, país, número interno, otro proveedor | Ninguno aparece en el JSON, el Excel (hoja, propiedades, nombre de archivo) ni el PDF (texto, propiedades, enlaces), ni en `alt` o `href` de la pantalla. Género y línea solo aparecen dentro de «Producto» y solo sin descripción |
| R-24 | **Producto siempre identificable** | Con descripción, solo modelo, sin nada y lote al barrer: ninguno queda vacío ni en «—»; «al barrer» no aparece |
| R-25 | **Decimales del precio.** Entre 2 y 4 | 100 × 3,1525 = 315,25, y el precio se ve completo |
| R-26 | **Volumen** | Proveedor inventado con 10 compras y 700 líneas: llegan todas en la API, el Excel y el PDF |

## 8. El costo en soles: qué se sabe y qué queda apagado

### 8.1 Qué está apagado hasta que Javier confirme

La T0b sugiere la opción B para las importaciones, pero **es un indicio, no una confirmación, y no cubre las compras locales ni las que no tienen país**. Por eso en la E1 y la E2 no hay:

1. PVP sugerido, CV esperado, margen ni venta potencial;
2. simulación de parámetros;
3. ningún precio en soles, ni dólares sacados de dividir los soles, en la externa;
4. comparación con el precio objetivo de M15.

Nada de esto aparece a medias: ni columnas vacías ni cifras con asterisco.

**La decisión 102** («el costo unitario se toma siempre como FOB; sí, sin marcar nada») nació cuando la fuente era el FOB en dólares de COTBV. La T0b sugiere que no vale para los costos en soles de las importaciones.

- **Suspensión provisional, pendiente de Javier** (decisión 593): Proformas no trata como FOB ningún costo en soles. En dólares la 102 sigue valiendo.
- **No se edita la 102**, ni el texto de Proveedores que la repite (`src/components/proveedores/formulario-proveedor.tsx:343`).
- **Condición de salida:** la respuesta a las preguntas 1 y 2. Si confirma, se registra la 608 y se corrige ese texto. Si no, la suspensión se retira. No se ha escrito ningún dato, así que no hay nada que deshacer.

### 8.2 Las tres opciones y qué cambia cada una

Un ejemplo inventado, con números redondos: una línea a S/ 20,00, un PVP de S/ 59,00, un factor de importación de 1,20 y el IGV de 18 %.

| Si S/ 20,00 es… | Costo con IGV | CV | ¿Sirve como precio para el proveedor? | T0b |
|---|---|---|---|---|
| **A.** El precio del proveedor, pasado a soles | 20 × 1,20 × 1,18 = 28,32 | 48,0 % | Sí, dividido entre el TC que se usó | No encaja |
| **B.** Puesto en almacén, sin IGV | 20 × 1,18 = 23,60 | **40,0 %** | **No:** lleva el factor de importación | **La que sugiere, por confirmar** |
| **C.** Puesto en almacén, con IGV | 20,00 | 33,9 % | No | No encaja |

Si Javier confirma B:

- **CV de las importaciones en soles = costo registrado × 1,18 ÷ PVP.** Aplicar otra vez el factor lo contaría dos veces.
- **El markup que proponía 08d no sirve aquí.** Está pensado para un precio sin factor: sobre un costo que ya lo trae, el PVP saldría inflado en ese mismo factor.
- El CV del costo registrado y el calculado desde el FOB con los parámetros de hoy pueden diferir. La E3 usa el registrado y lo dice.

### 8.3 Precio de la externa

`precioParaProveedor(linea)`, en este orden: (1) `fob_usd`, si la E0 lo cargó; (2) `costo_unitario`, si la compra está en dólares (102); (3) nada, «Por confirmar». **El FOB nunca se saca dividiendo los soles:** el tipo de cambio y el factor que se usaron no están guardados y pueden cambiar de una línea a otra.

Sin la E0, casi toda la externa saldría sin precios. Después seguirán sin precio las líneas que no se puedan enlazar, las del exterior que no están en COTBV y todas las locales, cuyo costo no se ha comprobado.

### 8.4 Efecto en Pagos comprometidos (08p): riesgo registrado, sin cambios aquí

El «Valor para pagar» de 08p es unidades × costo, por 1,18 si la casilla «Pagos con IGV» está marcada (`src/lib/compras/pagos.ts`, `valorParaPagar`; decisión 572). La casilla se propone **marcada** en toda compra en soles. Con la opción B, en las importaciones esa cifra no es lo que se gira al proveedor. Un ejemplo inventado: 200 u a US$ 10,00, con un tipo de cambio de 4,00 y un factor de 1,20 (costo registrado, S/ 48,00):

| | Soles |
|---|---|
| Lo que se gira: US$ 2 000,00 a 4,00 | 8 000,00 |
| «Valor para pagar», sin la casilla: trae además el factor | 9 600,00 |
| «Valor para pagar», con la casilla: el factor y el IGV | 11 328,00 |

**No es solo un aviso de más.** El botón «Completar con el saldo» escribe esa diferencia como monto, y la lista «Sin forma de pago» muestra el valor inflado. 08p §0.1 acierta en que el costo va «sin IGV»; lo que no contempla es que en estas compras ya traiga factor de importación, si Javier lo confirma.

**Propuesta, para una ficha propia de 08p:**

1. **Desde ya, sin código:** en compras del exterior, dejar la casilla sin marcar, no usar «Completar con el saldo» y escribir el monto que de verdad se gira. El cuadre avisará que no coincide y no bloquea.
2. **Después de la E0:** en las compras donde todas las líneas tienen `fob_usd`, calcular el valor para pagar en dólares desde ese precio y no proponer la casilla si el país es distinto de Perú.
3. **Descartado:** cambiar la moneda y el costo de esas compras. Se perdería el costo registrado que usan el Registro y la E3.

### 8.5 Cómo se suma la E3 sin rehacer

- **Interna:** un campo opcional `precios?: { pvp, cv_pct, margen_pct }` por fila y sus columnas al final. Filas, totales y filtros no cambian.
- **Una sola función**, `costoPuestoSoles(linea)`, contiene la respuesta de Javier. Una línea que no se sepa leer sale sin CV; no se supone.
- **Parámetros:** de `parametros_teoricos`; no se crea `parametros_precio`.
- **PVP:** se recomienda el de Precios objetivo (M15), que ya fijó Javier por combinación (pregunta 6).

La E3 se especifica en una revisión corta de esta ficha cuando haya respuesta.

## 9. E0 · Datos de COTBV

**No se ejecuta sin Javier.** Continúa la carga C2 prevista en 08c §12, por el camino «enlazar»: las compras ya entraron con «Por recibir», así que **no se crea ninguna compra ni línea**. Solo se completan las que existen.

### 9.1 Qué se trae y a cuántas líneas llega

| De COTBV | A Vector2 | Con qué se escribe |
|---|---|---|
| `product_name` | `descripcion` (≤ 200) | `editar_ficha_linea` (existe) |
| `model` (parcial) | `modelo` (≤ 60) | la misma |
| `purchase_photos` (**no todos los viajes tienen fotos**) | `compra_linea_fotos`, hasta 3 por línea | `agregar_foto_linea` (existe), con `clave_origen = cotv:photo:{id}` |
| `fob_unit_cost` | `fob_usd` | `fijar_fob_linea` (nueva, §3). Un 0 en COTBV cuenta como vacío |

**Alcance máximo: las líneas de los viajes que también están en COTBV**, una parte menor del total. Las que no tienen viaje no están en COTBV y seguirán mostrando género y línea. COTBV tiene además un viaje (`lib/agrupaciones.ts`) que la T0b no comparó: el inventario comprueba a cuál de Vector2 corresponde.

### 9.2 Con qué se enlaza

| Dato | COTBV | Vector2 |
|---|---|---|
| Viaje | `purchases.campaign_id` | `compras.viaje_id`, por una tabla fija que revisa Javier |
| Proveedor | `purchases.supplier_id` | `proveedores.clave_origen = cotv:supplier:{id}`; sin clave, el nombre normalizado |
| Género, mundo y línea | la necesidad del ítem (`otb_needs`) | el nodo del árbol, con `GENERO_COTV_A_VECTOR2` (`scripts/cotv/planilla-c2.ts:67`) |
| Marca | `brand`, texto libre | `marcas`, normalizada |
| Unidades | `units` | `unidades` |

El costo **no es clave de enlace, solo comprobación**: soles entre FOB debe dar un cociente coherente con un factor y un tipo de cambio conocidos. Los que valen se fijan con el inventario, van como parámetro del *script* y no se escriben en el repo. Si no encaja, el enlace baja a «por confirmar».

### 9.3 Casos que no son uno a uno

Se prueba en este orden. Lo ya enlazado sale del juego. Ante dos candidatos iguales **no se elige**: van a «por confirmar».

| Caso | Condición | Estado |
|---|---|---|
| 1 a 1 | Todas las claves iguales, unidades iguales y costo coherente | **Exacto** |
| Varios ítems, una línea | Mismas claves, y las unidades de los ítems suman las de la línea | **Agrupado** |
| Un ítem, varias líneas | Mismas claves, y las líneas suman el ítem (por ejemplo, tallas aparte) | **Agrupado** |
| Único candidato, unidades distintas | Lo esperable en un viaje donde falta lo que ya llegó | **Por confirmar** |
| Otro proveedor, o VARIOS | Todo igual menos el proveedor | **Por confirmar** |
| Nada | | **Sin enlace**, listado en los dos lados |

**Qué se escribe cuando varios ítems van a una línea:**

| Campo | Regla |
|---|---|
| Descripción | Si es la misma, esa. Si no, las distintas separadas por « / » hasta 200 caracteres; si no caben, por confirmar |
| Modelo | Solo si es el mismo en todos; si no, vacío |
| Fotos | Hasta 3: la primera de cada ítem, por unidades de mayor a menor. Las que sobran se listan |
| FOB | Solo si es el mismo en todos. **No se escribe un promedio:** el proveedor vería un precio que no acordó |

Con un ítem y varias líneas, todas reciben descripción, modelo y FOB, y las fotos van solo a la de más unidades: `clave_origen` es única.

**Nunca se pisa nada.** Un campo que ya tiene valor se deja igual y se lista.

### 9.4 Vista previa

Un Excel que se entrega a Javier y **nunca entra al repo**. Lleva datos reales y se borra al terminar.

| Hoja | Contenido |
|---|---|
| `RESUMEN` | Por viaje: líneas, enlazadas por estado, unidades de cada lado, y cuántas ganan descripción, foto y FOB |
| `SE_ESCRIBE` | Exactos y agrupados: línea, ítems, valor de antes y de después |
| `POR_CONFIRMAR` | Los candidatos, el motivo y una columna `ACEPTAR` que llena Javier |
| `SIN_ENLACE` | Lo que sobra en cada lado |
| `NO_SE_TOCA` | Campos que ya tenían valor |

Solo se escribe `SE_ESCRIBE` y lo aceptado en `POR_CONFIRMAR`. También sirve para revisar la T0b línea por línea.

### 9.5 Qué escribe en producción y cómo se deshace

- En las líneas enlazadas: descripción y modelo con un evento por línea, FOB con otro, y las fotos con dos objetos cada una en `compras-fotos`.
- **No cambia** unidades, costo, moneda, mes ni etapa, ni sube `compras.revision`: ninguna validación de embarque caduca. El Flujo recalcula su caché, porque su huella cuenta eventos, y da las mismas cifras.
- **Idempotente:** la segunda corrida no escribe nada.
- **Se deshace** con las mismas funciones, volviendo al valor de antes, y quitando las fotos por su `clave_origen`. Los eventos quedan en el historial.
- **Orden:** inventario → ensayo completo en local → vista previa → respuesta de Javier → respaldo de las líneas → migración `0068` → textos y FOB → fotos → conteos y 5 muestras por viaje.

### 9.6 Qué autorización hace falta

Tres permisos por separado; negar uno no frena los otros:

1. **Descripción y modelo.** No necesita llaves ni migración.
2. **Fotos.** Necesita **dos llaves temporales** que solo Javier puede dar: una de COTBV para bajarlas y la `service_role` de Vector2 para subirlas. Van como variables de la sesión, nunca en un archivo, y la de COTBV se revoca al terminar.
3. **FOB en dólares.** Necesita la migración `0068`.

Leer COTBV para armar la vista previa no escribe nada y puede hacerse antes.

### 9.7 Reglas con prueba

| # | Regla | Prueba |
|---|---|---|
| E0-1 | Los seis casos de §9.3 caen en su estado | Uno por caso, con datos inventados |
| E0-2 | Con dos candidatos iguales no se elige | Dos líneas idénticas y un ítem → por confirmar |
| E0-3 | Un ítem o una línea no se enlaza dos veces, salvo en un grupo | Propiedad sobre el resultado |
| E0-4 | No se pisa un valor existente | Línea con descripción → `NO_SE_TOCA` |
| E0-5 | FOB distinto en el grupo → sin FOB | Dos ítems, 9,00 y 11,00 |
| E0-6 | Repetir no escribe | Segunda corrida en PostgreSQL local: 0 cambios |

## 10. Criterios de aceptación · hito BL

### 10.1 E1

**QA en local, con los datos de §7.1**

- [ ] Las cifras de §7.1 salen iguales en pantalla y en el Excel, por viaje y por proveedor, con y sin las compras sin OC.
- [ ] «En viajes» y «Sin viaje» van separados y suman el total. En ninguna parte dice «(locales)».
- [ ] Ninguna cifra suma soles y dólares, y una moneda sin líneas muestra «—».
- [ ] Sin fotos ni descripciones, esas columnas no aparecen; con una sola, sí.
- [ ] Con un viaje activo guardado, la interna dice «N de M líneas», y [Ver todos los viajes] las muestra sin cambiar la preferencia.
- [ ] «Proforma del viaje» abre ese viaje y no cambia el viaje activo.
- [ ] La nota de la fuente y el aviso del costo muestran los números correctos y desaparecen cuando no aplican.
- [ ] No hay PVP, CV, margen ni FOB, ni se anuncia la externa o el PDF como si ya existieran.
- [ ] Los cuatro roles entran y descargan. La respuesta no trae contactos, notas ni pagos.
- [ ] Con 2 500 líneas llegan todas a la pantalla y al Excel, y la API tarda menos de 2 s en local.
- [ ] A 390 px nada se sale de la pantalla y el título de cada tarjeta es género y línea.
- [x] `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` pasan (al cerrar, 2026-12-23).

**Javier, con sus datos** (paso a paso, en la sección BL del checklist)

- [ ] Un viaje al que no le había llegado nada antes de la carga inicial, contra COTBV: las unidades por proveedor deben **coincidir**.
- [ ] Un viaje que ya había recibido parte, contra COTBV: debe salir con **menos**, por §2.4. Si sale igual o con más, avisar.
- [ ] Una compra sin unidades canceladas contra el Registro: mismas unidades y mismo costo, salvo centavos.
- [ ] «Sin viaje», agrupado por proveedor: ¿se entiende qué hay ahí?
- [ ] Descargar el Excel de un viaje y decir qué le falta para dejar de usar el de COTBV.

### 10.2 E0

- [ ] Javier revisó la vista previa y dio los permisos de §9.6.
- [ ] El ensayo en local y la corrida real dan los mismos conteos; la segunda corrida escribe 0.
- [ ] Antes y después, las cifras del Flujo, los Pagos y Compras por viaje son idénticas.
- [ ] Cinco líneas por viaje, comparadas con COTBV, y las llaves revocadas.

### 10.3 E2

- [ ] La respuesta de red, el Excel y el PDF de Textiles Delta Ltd. no contienen nada de la lista de R-19.
- [ ] Sin elegir nada, solo salen compras con OC. Las que no la tienen se marcan a mano y el documento lo dice.
- [ ] Ninguna fila queda sin producto identificable. No hay llegada prevista ni `C-…`.
- [ ] VARIOS y los intercompany no tienen externa, ni llamando a la API a mano.
- [ ] Javier saca la externa desde su celular, la comparte, la lee entera y dice si la mandaría.

## 11. Riesgos

| # | Riesgo | Qué se hace |
|---|---|---|
| 1 | Leer la conclusión de la T0b como un hecho | §2.3 dice que es un indicio por confirmar; en pantalla solo se lee «falta confirmar qué incluye» |
| 2 | **Pagos inflados en 08p** para las compras del exterior en soles, si se confirma la opción B | §8.4: indicaciones desde ya y ficha propia después de la E0 |
| 3 | Que se crea que un viaje muestra todo lo comprado | Nota de la fuente y diferencia esperada en el hito |
| 4 | El bloque mayor, «Sin viaje», no es un viaje | Cifras aparte y agrupación por proveedor |
| 5 | Ni con la E0 la externa tendrá descripción en la mayoría de las líneas | «Producto» cae a género y línea; el resto se completa en Fotos |
| 6 | Un enlace equivocado en la E0 pone la foto de otro producto | Solo se escribe lo exacto o agrupado; lo demás lo decide Javier; se puede deshacer |
| 7 | Alguien escribió un comentario interno en la descripción | Ningún filtro lo detecta: aviso antes de descargar y lectura completa en el hito |
| 8 | No cuadra con COTBV por agrupación | Vector2 usa la agrupación vigente de la marca (decisión 609). Se compara por viaje y proveedor |
| 9 | Peso de la respuesta: con 2 000 filas, del orden de 1 MB sin comprimir | Aceptable; se pintan de a 100. Cerca de 10 000 líneas habrá que filtrar en el servidor |

## 12. Plan por agente

Un dueño por archivo. Nadie edita un archivo de otro: lo pide en su informe.

### 12.1 E1, para construir ahora

| Tanda | Agente | Archivos | Se da por buena cuando |
|---|---|---|---|
| T1a | `backend` | `src/lib/proformas/tipos-api.ts` (los tipos de §4.1) y `tests/proformas.fixture.ts` (el ejemplo de §7.1) | `tsc` limpio. **Commit propio: abre la T2** |
| T1b | `backend` | `src/lib/proformas/{esquemas,armar,agregar,consultas,servicio}.ts`, `src/app/api/compras/proformas/route.ts`, `tests/proformas.{reglas,handlers,estatico}.test.ts`, `tests/api.guards.analizador.ts` (alta de la ruta) | R-1 a R-11, R-13, R-21 a R-23, y `columnas` de R-12 |
| T2 | `frontend` | `src/app/(app)/compras/proformas/{page,loading,proformas-panel}.tsx`, `src/components/proformas/{cuadro-compras,tabla-interna,tarjetas,avisos}.tsx`, `src/components/proformas/vista-proformas.ts` (URL y textos), `src/lib/proformas/{use-proformas,excel}.ts`, `src/lib/nav.ts`, `src/components/compras/agrupadores/detalle-viaje.tsx` (el enlace), `src/components/compras/agrupadores/barra-viaje-activo.tsx` («Sin viaje», sin «(locales)»), `tests/proformas.{pantalla,excel}.test.ts`, y los ajustes en `tests/compras.pantalla.estatico.test.ts` (menú de 8 a 9 entradas), `tests/ux3.menu.guard.test.ts` y `tests/agrupadores.pantalla.render.test.ts` | R-12 y R-20; URL ida y vuelta; menú de los cuatro roles; 390 px |
| T3 | `qa` y `seguridad` (sonnet) | Solo lectura | §10.1 |
| T4 | `documentador` | `docs/**` y `src/lib/version.ts` | Decisiones, hito BL, PLAN, CHANGELOG y `0.41.0 · Proformas` |
| T5 | `pruebas` (haiku) | Solo lectura | Informe antes y después de publicar |

La T1b y la T2 van en paralelo desde el commit de la T1a. `agregar.ts` es de `backend`: `frontend` no suma nada en sus componentes.

### 12.2 E0

| Tanda | Agente | Archivos |
|---|---|---|
| T1 | `datos` | `scripts/cotv/enlace-lineas.ts` (función pura, sin datos) y `tests/cotv.enlace.test.ts` |
| T2 | `datos` | `supabase/migrations/0068_fob_linea.sql`, `scripts/humo-0068.sql`, `src/lib/supabase/database.types.ts` |
| T3 | `datos` | Inventario, ensayo en local y vista previa, todo fuera del repo |
| — | **Javier** | Vista previa y permisos |
| T4 | `seguridad`, luego `datos` | Revisión del *script* de un solo uso (fuera del repo) y corrida |
| T5 | `qa` y `documentador` | §10.2 y las cifras en esta ficha |

### 12.3 E2

| Tanda | Agente | Archivos | Se da por buena cuando |
|---|---|---|---|
| T1 | `backend` | `src/lib/proformas/{externa,externa-tipos,externa-consultas,externa-servicio}.ts`, `src/app/api/compras/proformas/externa/route.ts`, `tests/proformas.externa.test.ts`, `tests/api.guards.analizador.ts` | R-14 a R-19 y R-24 a R-26 en la API |
| T2 | `frontend` | `package.json` y `package-lock.json`, `src/lib/proformas/{pdf-comun,pdf-interna,pdf-externa,excel-externa,use-externa}.ts`, `src/components/proformas/{vista-externa,selector-compras}.tsx`, `proformas-panel.tsx`, `vista-proformas.ts`, `tests/proformas.documento.test.ts` | R-19 sobre el Excel y el PDF |
| T3 a T5 | `qa`, `seguridad`, `documentador`, `pruebas` | Como en la E1 | §10.3. `seguridad` es bloqueante |

Una prueba estática comprueba que ningún archivo de la externa (`externa*.ts`, `excel-externa.ts`, `pdf-externa.ts`, `vista-externa.tsx`) importa de los de la interna.

## 13. Decisiones propuestas

**Registradas con la E1 (2026-12-23):** 590 a 596 y 602 a 605; la **89** (reservada) quedó cerrada con la 592. Al construir se sumaron la 609 (agrupación vigente de la marca, §17), la 610 (una cifra se ve entera o no se ve, §19), la 611 (el detalle del viaje conserva sus unidades originales, §19) y la 612 (un viaje por enlace no cambia el activo, §18). **Siguen propuestas**, y las registra el `documentador` al cerrar su entrega: con la E0, 606 y 607; con la E2, 597 a 601 y la **90** (reservada: externa de un solo proveedor); la 608, solo si Javier confirma.

- **590 · Cuatro entregas: E1, E0, E2 y E3.** Solo la E1 se construye sin Javier.
- **591 · «Compras por viaje» es una pestaña de Proformas**, sin entrada propia en el menú. *Vetable.*
- **592 · No se crea `parametros_precio`.** Factor, TC e IGV salen de `parametros_teoricos` (267).
- **593 · «Costo registrado»: se muestra como está guardado, sin PVP, CV ni margen.** **Suspende la 102 de forma provisional para los costos en soles, pendiente de Javier**, sin editarla. Sale con la respuesta a las preguntas 1 y 2. Un solo aviso con conteo y ninguna marca por línea, por su respuesta «sí, sin marcar nada».
- **594 · Soles y dólares nunca se suman ni se convierten en Proformas.** Dos totales y dos columnas.
- **595 · Los totales suman las líneas ya redondeadas**, sobre unidades sin canceladas. Puede diferir en centavos del detalle del Registro, y en más de sus hojas `COSTO` y `POR_PROVEEDOR`, que usan las originales.
- **596 · Compras sin OC: incluidas y separadas en la interna; excluidas por defecto en la externa.** *Por qué:* la interna es para trabajar; en un documento que sale, un estimado parece un pedido.
- **597 · La externa tiene ruta, tipo, lectura y esquema de salida propios.** *Descartado:* ocultar columnas en pantalla.
- **598 · Columnas de la externa:** foto, OC, marca, producto, tallas, cantidad, precio y total. «Producto» cae a género y línea si no hay descripción. Sin llegada prevista, sin número interno, sin mundo ni agrupación. *Vetable.*
- **599 · En la externa solo hay precios en dólares, y nunca sacados de dividir los soles.**
- **600 · «VARIOS» y los intercompany no tienen externa.** *Vetable.*
- **601 · El PDF se hace con `jspdf`, cargado al pulsar el botón, y con Compartir.** *Descartado:* la impresión del navegador (§6.3).
- **602 · Los cuatro roles ven y descargan todo.** *Vetable.*
- **603 · Sin truncar.** Hasta 10 000 líneas; más, `409`. Reemplaza el tope de 2 000 de la R25 de 08c en Proformas.
- **604 · «Sin viaje» no se llama «locales», y sus cifras van aparte de «En viajes».** *Por qué:* también contiene compras del exterior. Cambia también el rótulo de la barra del viaje activo.
- **605 · La pantalla dice de dónde salen las compras** mientras haya compras de carga inicial.
- **606 · E0 enlaza, no carga.** No crea compras ni líneas, no pisa valores, no elige entre candidatos iguales y no escribe promedios. Se corre una vez, con vista previa aprobada.
- **607 · El FOB en dólares va en su propia columna, `compra_lineas.fob_usd`.** *Descartado:* cambiar moneda y costo de la compra; guardarlo solo en un archivo.
- **608 · (Solo si Javier confirma) En las importaciones, el costo en soles es el puesto en almacén sin IGV:** ya incluye factor de importación y tipo de cambio. En dólares sigue siendo FOB (102).

## 14. Fuera de alcance

Galería, Directorio y Resumen del viaje (P2, 08d §5.1). Cambiar 08p (§8.4). Completar el país de los proveedores. Cargar lo que ya había llegado antes de diciembre. Cambiar la moneda o el costo de las compras del exterior. Descripción y modelo por Excel para las compras sin viaje. Proformas numeradas, guardadas o enviadas por correo. Documento en inglés. Comparar con el precio objetivo (E2 de M15).

## 15. Preguntas para Javier

**Ninguna frena la E1.**

1. **¿Confirmas que el costo en soles de las importaciones ya incluye el factor de importación y el tipo de cambio, sin IGV?** Una comparación con COTBV lo sugiere. *Recomendación: míralo en dos o tres compras y dinos si es así.* Abre el CV de las importaciones (E3).
2. **En las compras locales, ¿el costo en soles es el precio del proveedor sin IGV?** No se pudo comprobar, porque no están en COTBV. *Recomendación:* míralo en dos o tres facturas. Mientras tanto, sin CV ni precio en la externa.
3. **¿Autorizas traer de COTBV la descripción, el modelo, las fotos y el precio en dólares?** Verás antes un Excel con cada cambio. Las fotos necesitan dos llaves temporales tuyas. *Recomendación: sí a las tres partes;* sin esto no puedes dejar COTBV.
4. **¿El archivo «Por recibir» traía solo lo pendiente?** Por eso un viaje que ya había recibido mercadería sale con menos unidades que en COTBV. *Recomendación:* si es así, dejarlo con la nota en pantalla.
5. **En la externa, ¿está bien mostrar género y línea («Mujer · POLO») cuando no hay descripción, y que salgan solo las compras con OC salvo que elijas otras?** *Recomendación: sí a las dos.* COTBV ya le mostraba más que eso al proveedor.
6. **El PVP de la proforma, ¿sale de los Precios objetivo que ya fijaste o del precio en dólares por un multiplicador, como en COTBV?** *Recomendación: Precios objetivo.* Cubre todas las compras y evita tener dos PVP. Solo afecta a la E3.
7. **¿Corregimos Pagos comprometidos para que las compras del exterior usen el precio en dólares?** Si confirmas la pregunta 1, hoy el valor para pagar sale más alto que lo que giras, y más todavía con la casilla del IGV. *Recomendación: sí, después de traer los datos de COTBV.* Mientras tanto, deja la casilla sin marcar y escribe el monto que de verdad giras.

## 16. Qué cambió con la revisión independiente (2026-12-23)

| Punto | Resultado |
|---|---|
| B1 · La externa no identifica el producto | **Aceptado.** «Producto» con caída a género y línea (§5.4, R-24) |
| B2 · Compras sin OC por defecto y sin selector | **Aceptado.** Apagado por defecto, selector de compras y aviso en pantalla y documento (R-18) |
| I1 · Faltaba la tarea de datos | **Aceptado con un límite.** Es la E0 (§9). La comparación con COTBV habla solo de las importaciones; las locales siguen sin comprobar |
| I2 · La fuente es lo pendiente | **Aceptado** (§2.4, nota en pantalla y diferencia esperada en el hito) |
| I3 · Agrupar por viaje no basta | **Aceptado** (§5.2, §5.3, decisión 604) |
| I4 · 08p ya supone una respuesta | **Aceptado y ampliado** (§8.4) |
| I5 · Suspensión de la 102 mal registrada | **Aceptado** (§8.1, decisión 593) |
| I6 · Llegada prevista en la externa | **Aceptado**: se quitó |
| I7 · Impresión del navegador | **Aceptado**: `jspdf` (§6.3) |
| I8 · Huecos del documento interno | **Resuelto de otra forma.** Sin ruta de impresión no hay que pasarle filtros, repetir el control de sesión ni limitar a 1 000 líneas |
| I9 · La ficha prometía de más | **Aceptado** (§1.1, §15) |
| Menores 1 a 14 | **Aceptados.** En el 6 se eligió aceptar el apóstrofo |
| Hacer la externa antes de la E0 | **Rechazado.** Saldría casi sin precios, sin fotos y sin descripciones: una segunda versión para el mismo proveedor a los pocos días |
| Preguntar si necesita Compartir | **Rechazado.** Con `jspdf` viene incluido |

## 17. Desvíos de la construcción · backend

E1, servidor (T1a y T1b). El contrato de §4.1 se construyó como está escrito, con los mismos nombres. Lo que la ficha no decía o se hizo distinto:

| # | Qué se hizo | Por qué |
|---|---|---|
| 1 | `agrupacion_marca` es la de la línea o, si se compró por marca, **la vigente de esa marca**. Se lee además `marcas (id, agrupacion_marca_id)`, que no está en §3 | Una línea lleva marca **o** agrupación, nunca las dos (`0049`). Sin esto la columna saldría vacía en toda línea comprada por marca, y §11 (riesgo 8) da por hecho que se ve la vigente |
| 2 | No se leen `proveedores.es_intercompany` ni `compra_lineas.created_at` | La E1 no los usa. La externa (E2) los lee por su cuenta |
| 3 | Ninguna lectura usa `in`: se leen las tablas completas por páginas de 1 000, con orden por `id`. Las entregas de compras canceladas se leen y se descartan | La ruta devuelve todas las líneas; por tandas de 150 ids serían unas 12 consultas en serie donde bastan 2 o 3 páginas |
| 4 | Dos rondas de lectura: compras y líneas; después entregas, fotos, proveedores, viajes y marcas | Así el `409` sale sin leer el resto, y una compra recién creada no puede quedar «Sin viaje» porque su viaje se leyó antes |
| 5 | El tope de 10 000 cuenta las líneas que se mostrarían (R-1), no las de compras canceladas | Es lo que llega a la pantalla |
| 6 | «Perú» también se reconoce como «PE» y «PER» | Los mismos valores que ya acepta el aviso del IGV en Pagos |
| 7 | La búsqueda exige **cada palabra**, en cualquiera de los campos, y encuentra «OC 4601» tal como se ve en pantalla | «delta beta» encuentra las líneas BETA de Textiles Delta |
| 8 | Orden: los lotes al barrer, que no tienen género ni línea, van al final de su proveedor. Un código de viaje con letras va antes que los numéricos | §5.3 no lo decía. Es la consecuencia de ordenar por código de mayor a menor |
| 9 | Dos entregas de una línea en el mismo mes salen como una. Un texto en blanco cuenta como ausente | Una sola llegada por mes, y una descripción de espacios no enciende la columna |
| 10 | Un parámetro desconocido **sin valor** (`?x=`) se ignora en vez de dar `400` | Lo hace el lector de consultas que comparten Cobertura y Dirección |
| 11 | Se tocó también `tests/flujo.estatico.test.ts`, que no está en §12.1 | Lleva la lista cerrada de rutas de M8 y sus guards: la ruta nueva va dada de alta ahí (de 40 a 41) |

`tipos-api.ts` trae además, para no repetirlos: `SIN_VIAJE`, `MAX_LINEAS_PROFORMAS`, `MENSAJE_ERROR_PROFORMA` y la firma `AgregarProforma`.

## 18. Desvíos de la construcción · frontend

E1, pantallas (T2). Lo que la ficha no decía o se hizo distinto:

| # | Qué se hizo | Por qué |
|---|---|---|
| 1 | En la interna, género, mundo y línea van en una columna, con las tallas debajo; la agrupación va bajo la marca | Con una columna para cada dato, el costo registrado quedaba tapado a 1 280 px. Así la tabla entra sin desplazarse mientras no haya fotos ni descripciones. En el Excel siguen separadas |
| 2 | En la interna, la barra muestra el viaje del enlace, y al lado se lee «Tu viaje activo no cambió» con [Volver al viaje activo] | La barra se llama «Viaje activo»: sin esa frase, el viaje de un enlace parecería la preferencia guardada. Elegir otro en la barra sí la cambia, como en el Registro |
| 3 | `BarraViajeActiva` gana `textoSinOpcion`, opcional | Un viaje del enlace que no está en la lista se habría visto como «Todos los viajes» mientras se filtraba por él. El Registro no lo usa y no cambia |
| 4 | [Ver líneas] está también en la fila del viaje y en la del proveedor, no solo en su reparto | Abre todo el viaje o todo el proveedor sin desplegarlo. Escribe siempre el `viaje` en la URL: ausente, la interna usaría el viaje activo |
| 5 | Las fechas van en «Más filtros»; viaje, proveedor y búsqueda quedan a la vista también en el celular | Es la misma barra en todos los anchos, y a 390 px son dos renglones |
| 6 | Una fecha anterior al año 2000 se ignora | Al teclear «2026», el navegador entrega antes los años 0002, 0020 y 0202 |
| 7 | El costo registrado se ve con hasta 4 decimales | Es como está guardado; a 2 decimales, unidades por costo no daría el total |
| 8 | Los bloques «En viajes» y «Sin viaje» dicen también cuántas líneas no tienen costo | Su total no las incluye y nada lo avisaba |
| 9 | El Excel no lleva filas de total, y `POR_VIAJE` omite la columna de proveedores | Una fila de total se contaría dos veces en una tabla dinámica. Cada fila es de un solo proveedor |
| 10 | «Proforma del viaje» no sale en un viaje cancelado | Ahí el detalle ya no ofrece acciones |
| 11 | Se tocó también `tests/ux3.menu.test.ts`, que no está en §12.1 | Lleva la lista cerrada del menú por rol y su conteo: Compras pasa de 8 a 9 entradas |

El rótulo anterior, «Sin viaje» con «locales» entre paréntesis, se corrigió al cerrar la E1 en `08b` (§4 y el hito de §11.4) y en `docs/pruebas/cowork-checklist.md`.

## 19. Desvíos de la construcción · correcciones de QA

E1, después de la revisión de `qa` y `seguridad`. Lo que cambió respecto de §5, §17 y §18:

| # | Qué se hizo | Por qué |
|---|---|---|
| 1 | En la interna, las unidades, el costo registrado y el total van en **una sola columna**, la fija de la derecha: el total y, debajo, «230 u × S/ 24.95». El pie suma las unidades y un total por moneda | En columnas aparte, la fija tapaba el final del costo y el número se leía como otro. Dentro de la columna fija nada puede quedar encima. A 1 024 px se leen junto al proveedor y al producto. En el Excel siguen separadas |
| 2 | Toda cifra que sí desplaza (llegadas, códigos y las columnas de Compras por viaje) **se apaga mientras su columna se ve a medias** y vuelve al verse entera | El borde de la tabla también corta. Un texto cortado se nota; una cifra cortada parece otra |
| 3 | Arriba de la tabla se lee «Más columnas a la derecha» o «a la izquierda», solo si las hay. La sombra de la columna fija ya no sale cuando no tapa nada | Antes la sombra salía siempre y no decía nada |
| 4 | Hasta 20 filas (en Compras por viaje, 20 grupos), la tabla se ve entera y desplaza la página. Con más, desplaza por dentro y el pie dice «Hay más filas» hasta llegar al final | El pie tapaba las últimas filas de una lista corta sin avisar. Se resuelve en `marco-tabla.tsx`, de Proformas: el kit y las demás pantallas no cambian |
| 5 | La foto mide 48 px y la descripción puede angostarse más | Con montos normales, la tabla con fotos y descripciones entra sin desplazarse desde 1 265 px |
| 6 | `GET /api/compras/viajes/[id]` suma `unidades_canceladas`. Los totales del detalle no cambian; si hay canceladas, una frase junto a «Proforma del viaje» explica la diferencia. La ayuda de «Total» nombra también el detalle del viaje | El detalle suma las unidades originales y la Proforma, no. Es un campo nuevo y nadie más lo lee |
| 7 | Al volver atrás desde [Ver líneas] siguen los grupos abiertos, la posición y el foco, también en el celular y si en medio se abrió una compra | Se guarda en la entrada del historial, no en la preferencia ni en la URL: una visita nueva empieza de cero |
| 8 | Un viaje sin líneas dice «Este viaje no tiene compras» y no ofrece quitar filtros, que no serviría | |
| 9 | La ayuda del viaje activo y el mensaje al cambiarlo nombran la Proforma interna | La filtra desde esta entrega y no se decía |
| 10 | Se quitaron de esta ficha y de las pruebas las cifras medidas en producción | «Nada de datos reales en el repo». Los ejemplos de §7.1 y §8 son inventados |
