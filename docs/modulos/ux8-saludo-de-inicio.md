# UX 8 · Saludo de Inicio y línea de «líneas descuadradas»

> **Estado: especificación del `arquitecto` (opus), 2026-12-13, sobre `0.35.1 · M7`. Sin construir.** Pedido de Javier sobre la cabecera de Inicio («Hola, Javier Pérez / Entraste como Administrador.»): «que te diga hola … frases chéveres como me pones tú cuando entro. Luego ponle tienes el x% (suma de imi <2 y imi >8) de tus líneas ____ (algo como mal trabajadas)», y después: «que te salude solo por el nombre». Incluye un arreglo chico de `IntroPantalla` en el celular.
>
> - **Base de datos: ninguna migración. API: ninguna ruta ni campo nuevo.** Todo es presentación sobre `GET /api/cobertura`, que Inicio ya lee.
> - **Decisión: 494** (§7). La 493 es de `rend1-carga-de-pantallas.md` (rendimiento, en paralelo). **La 16b pausada se renumera desde la 495** (su nota de cabecera decía «desde la 493»: el `documentador` la corrige al registrar esta) y su hito pasa a **AZ**.
> - **Versión: `0.36.1 · UX 8`**, parche detrás de la `0.36.0` de rend1 (rediseño de la cabecera con un dato que la tarjeta ya muestra, no una tarjeta nueva: regla de las 467 y 491). Si cierra antes que rend1, toma el parche siguiente de la vigente (`0.35.2 · UX 8`). Commits `UX 8:`. Hito: sección **AY** de `docs/pruebas/cowork-checklist.md`.
> - **Seguridad:** sin superficie nueva. El comprador ya recibe todas las líneas (`requireUser`; «Mis GM es un filtro, no un permiso», ruta `src/app/api/cobertura/route.ts`); aquí no se abre ni se cierra nada entre roles.

## 1. Objetivo

Que Inicio reciba con un saludo cálido y variado (solo el nombre de pila) y, debajo, una frase que diga de un vistazo qué parte de las líneas del usuario está en los extremos del IMI (poco stock o exceso), con el desglose y un salto a la cobertura. Y que la explicación plegable de las pantallas deje de abrir un hueco entre líneas en el celular.

## 2. Punto de partida (verificado en el árbol, `0.35.1 · M7`)

- `src/app/(app)/page.tsx` (componente de servidor, dinámico porque `perfilActual()` lee cookies): `<h1>Hola, {nombre}</h1>` con `nombre = perfil.nombre || perfil.email` y «Entraste como **{rol}**.». El pie del menú (`src/components/layout/sidebar.tsx:166-168`) ya muestra nombre y rol.
- `src/components/inicio/cobertura.tsx`: `Cobertura` hace `useLectura<CoberturaApi>(URL_COBERTURA, false, 45 000)`; `CoberturaVista` calcula `indicador(lineas del alcance, iMes, parametros)` con `iMes = indiceMes(api.meses, ?mes)` → **el primer mes de la grilla (`meses[0]` = k′+1) si la URL no trae `mes`**, y el interruptor de llegadas por defecto `parametros.llegadas === "firmes_y_posibles"`.
- `src/lib/cobertura/calculo.ts`: «línea» = una lámina de la Mesa (`LineaCoberturaApi`, `lamina_id`), el nivel hoja de la grilla. `bandaDe` sobre el valor real: `quiebre` < `banda_quiebre` (2); `bajo` [2, 4); `sano` [4, 8]; `exceso` > `banda_max` (8) **o «sin venta» (∞)**; `null` = sin stock al cierre ni venta siguiente («—»). `indicador().total` ya trae `conteo` por banda y `lineas` (las que tienen IMI; las `null` van aparte en `sin_imi`).
- Alcance: `alcanceInicial` (`filtros-compartidos.ts:187`) abre en «Mis GM» a comprador **y gerente** con combinaciones; `lineas[].mia` lo calcula el servidor con las combinaciones del usuario (`servicio.ts:210-215`).
- `src/components/ui/intro-pantalla.tsx`: el botón (inline-block por ser `<button>`) lleva `tactil:py-3` dentro del `<p>`: su caja crece 24 px y estira el renglón donde cae.

## 3. Pantallas y componentes

### 3.1 Cabecera de Inicio (los cuatro roles)

| Orden | Qué | Dónde se pinta |
|---|---|---|
| 1 | `<h1>` con la frase del día (§3.2) | servidor |
| 2 | Línea de descuadre (§3.3), `text-sm` | cliente, con el dato de la cobertura |
| — | «Entraste como …» **se retira** de Inicio: el rol sigue al pie del menú (pregunta 2) | — |

**Datos compartidos, una sola lectura.** Nuevo `src/components/inicio/cobertura-inicio.tsx` (cliente): `CoberturaInicioProvider` hace el **único** `useLectura` de `/api/cobertura` (mismo plazo) y lo expone por contexto (`{ datos, error, recargar }`). `page.tsx` envuelve cabecera, salud, franja y cobertura con él (los componentes de servidor pasan como `children`). `Cobertura` deja de leer por su cuenta y toma el contexto (su «Reintentar» llama a `recargar`, que refresca también la línea). Sin bytes ni lecturas nuevas.

### 3.2 Saludo (`src/lib/inicio/saludo.ts`, puro, sin React)

- **Nombre de pila:** `nombreDePila(nombre)` = primer token de `nombre.trim().split(/\s+/)`; vacío o `null` → `null`. Si el token viene todo en mayúsculas («JAVIER»), se pasa a «Javier» (`toLocaleLowerCase("es-PE")` + inicial mayúscula); si no, tal cual («María José» → «María», pregunta 3). **Nunca el apellido, el nombre completo ni el correo**: sin nombre, la variante sin nombre.
- **Franja (hora de Lima, `Intl.DateTimeFormat` con `timeZone: "America/Lima"`, `hourCycle: "h23"`):** mañana 05:00–11:59 · tarde 12:00–18:59 · noche 19:00–04:59.
- **Elección determinista:** `semilla = perfil.id + "|" + fechaLima(aaaa-mm-dd) + "|" + franja`; FNV-1a de 32 bits; índice = hash mod tamaño de la bolsa (las 4 de la franja + las 4 neutras = 8). *Por qué:* se elige **en el servidor**, que ya es dinámico, así que el HTML llega final y no hay hidratación que desajustar; el `<h1>` no es componente de cliente. Con la semilla fija, recargar o volver a Inicio en la misma franja da la misma frase (no «baila»), cambia al pasar de franja y de día, y dos usuarios ven frases distintas. *Descartado:* `Math.random` (cambia en cada recarga) y elegir en el cliente (parpadeo o desajuste SSR/cliente). La firma recibe `ahora: Date` para probarla sin reloj.

| Franja | Con nombre | Sin nombre |
|---|---|---|
| Mañana | Buenos días, {n} | Buenos días |
| Mañana | ¿Qué movemos hoy, {n}? | ¿Qué movemos hoy? |
| Mañana | Café en mano, {n}. ¿Por dónde empezamos? | Café en mano. ¿Por dónde empezamos? |
| Mañana | Arrancamos, {n} | Arrancamos |
| Tarde | Buenas tardes, {n} | Buenas tardes |
| Tarde | ¿Cómo va la tarde, {n}? | ¿Cómo va la tarde? |
| Tarde | Sigamos, {n}: ¿qué toca ahora? | Sigamos: ¿qué toca ahora? |
| Tarde | Buena hora para cuadrar números, {n} | Buena hora para cuadrar números |
| Noche | Buenas noches, {n} | Buenas noches |
| Noche | ¿Cerrando el día, {n}? | ¿Cerrando el día? |
| Noche | ¿Una última revisada, {n}? | ¿Una última revisada? |
| Noche | Noche tranquila para revisar, {n} | Noche tranquila para revisar |
| Neutra | Hola, {n} | Hola |
| Neutra | ¿Qué tal, {n}? | ¿Qué tal? |
| Neutra | Qué gusto verte, {n} | Qué gusto verte |
| Neutra | ¿Todo bien por ahí, {n}? | ¿Todo bien por ahí? |

Sin punto final en las frases que no son pregunta (como el saludo de la app de Claude). El banco vive en una constante; cambiar o sumar frases no toca la lógica.

### 3.3 Línea de descuadre (`src/components/inicio/linea-descuadre.tsx` + puro `resumenDescuadre` en `vista-cobertura.ts`)

- **Texto:** «Tienes el **X%** de tus líneas **descuadradas**» y, en `text-xs text-tinta-suave` debajo: «N con poco stock (IMI < 2) · M con exceso (IMI > 8), de T con IMI al cierre de {mesPantalla(meses[0])} · **Ver cobertura**». «Ver cobertura» es un `Link` a `#titulo-cobertura` (la sección está en la misma página; **la grilla no tiene filtro por banda**: agregarlo queda fuera, pregunta 4). Umbrales leídos de `parametros.banda_quiebre` y `banda_max`, no fijos en el texto.
- **Palabra elegida: «descuadradas»** (en Lima, «cuadrar» el stock es lo normal; dice que algo no calza en las dos direcciones, sin culpar a nadie, y el desglose aclara cuál). Alternativas para que Javier cambie (una constante): **«fuera de rango»** (la más clara, pero choca con el rango «Sano» 4–8, que no es el de esta cuenta) y **«por ajustar»** (la más suave).
- **Cálculo** (reutiliza `calcularLinea` e `indicador`, sin lecturas nuevas): mes = **`meses[0]`**, el que la tarjeta destaca al abrir (el «IMI de la línea» de Inicio por defecto) y el más cercano a hoy; **no** sigue `?mes=`, «Mis GM/Todas», filtros ni el interruptor (es el resumen fijo de la cabecera); llegadas = el defecto de `parametros.llegadas`. `X = 100 × (conteo.quiebre + conteo.exceso) ÷ lineas` del `total`. Por tanto: IMI < 2 cuenta; **2 ≤ IMI < 4 («bajo») no cuenta** aunque la pantalla no lo llame «Sano» (es la fórmula de Javier; anotado); 4–8 no cuenta; > 8 cuenta; **∞ («sin venta» con stock) cuenta como exceso**, igual que en la tarjeta; **`null` («—») sale del denominador** (no se puede juzgar).
- **«Tus líneas»:** comprador → solo `lineas.filter(l => l.mia)`; admin, planner y gerente → todas (aunque el gerente con combinaciones abra la grilla en «Mis GM»). Comprador sin combinaciones (ninguna `mia`) → la línea no aparece.
- **Formato de X:** entero redondeado; `0 < X < 1` → «menos del 1%»; `99 < X < 100` → «más del 99%»; `X = 0` con líneas → «Ninguna de tus líneas está descuadrada» (con el mismo desglose en cero). **Nunca un «0%» sin dato.**
- **Estados:** cargando → `Esqueleto` de un renglón (`aria-hidden`, alto fijo, sin «%»); error, `estado` ≠ `"ok"` (sin láminas, sin corrida: la venta en 0 inflaría el exceso), `proyeccion === null`, `meses` vacío o `T = 0` → no se pinta (el error ya lo muestra la sección de cobertura).

### 3.4 Arreglo de `IntroPantalla` (todas las pantallas que la usan)

Quitar `tactil:py-3` de `CLASE_BOTON` y ampliar el área táctil con un pseudo-elemento que no cuenta en el renglón: `relative tactil:after:absolute tactil:after:inset-x-0 tactil:after:-inset-y-3 tactil:after:content-['']`. Con `text-sm` (20 px de alto de línea) el área queda en 20 + 12 + 12 = **44 px**, el subrayado y el anillo de foco no cambian y el `<p>` conserva su interlineado. *Alternativa equivalente* si el pseudo-elemento da guerra: `tactil:-my-3 tactil:py-3` (la caja de margen no crece). El área invade 12 px de los renglones vecinos, que no son interactivos: aceptado.

## 4. Reglas de negocio (cada una con su vitest)

1. El saludo muestra solo el primer token del nombre; jamás el apellido ni el correo; sin nombre, la variante sin nombre (sin «, ,» ni espacios colgando).
2. Misma persona, mismo día de Lima y misma franja → misma frase; la franja se decide con la hora de Lima, no la del servidor.
3. X cuenta IMI < `banda_quiebre` y IMI > `banda_max` (con ∞) sobre las líneas con IMI de `meses[0]`; las `null` no entran.
4. El comprador solo cuenta sus líneas `mia`; los demás roles, todas; ningún filtro de la URL cambia X.
5. Sin dato fiable (cargando, error, sin corrida, sin proyección, sin líneas con IMI) no hay porcentaje.
6. Una sola lectura de `/api/cobertura` por visita a Inicio.

## 5. Pruebas (vitest en node; `renderToStaticMarkup` para el marcado)

- `saludo.test.ts`: `nombreDePila` («Javier Pérez», «  Javier   Pérez », «JAVIER PÉREZ» → «Javier»; «», `null` → `null`); franjas en los bordes (10:59Z = 05:59 Lima mañana, 16:59Z mañana, 17:00Z tarde, 23:59Z tarde, 00:00Z noche, 09:59Z noche) y fecha de Lima (2026-12-14T03:00Z → 2026-12-13); determinismo (dos llamadas iguales, misma frase; otra fecha o franja recorre la bolsa); el banco tiene ≥ 12 frases, ≥ 4 por franja y ≥ 4 neutras, y cada variante con nombre lo contiene una sola vez.
- `cabecera-inicio.test.tsx`: la cabecera extraída como componente presentacional (`CabeceraInicio({ nombre, perfilId, ahora })`) con «Javier Pérez» contiene «Javier» y no «Pérez»; con nombre vacío y correo, no contiene «@».
- `vista-cobertura.descuadre.test.ts`: IMI 1.99 cuenta, 2 no, 8 no, 8.01 sí, ∞ sí, `null` fuera del denominador; usa `meses[0]` aunque la URL traiga otro `mes`; comprador solo `mia`, gerente con `mis_gm` todas; `null` con `sin_corrida`, sin proyección o `T = 0`; formato (0.4 → «menos del 1%», 99.6 → «más del 99%», 22.7 → «23%», 0 → «Ninguna…»).
- `linea-descuadre.test.tsx`: cargando pinta el esqueleto y no contiene «%»; error pinta cadena vacía; con datos, el texto y el enlace a `#titulo-cobertura`.
- `intro-pantalla.test.tsx`: el botón no lleva `tactil:py-3` y sí `relative` y `tactil:after:-inset-y-3`.
- `cobertura.test.tsx` (ajuste): `Cobertura` dentro del proveedor; una sola llamada a `api.get` con la línea y la tarjeta montadas.

## 6. Criterios de aceptación / hito AY

- [ ] Inicio saluda con una frase del banco y solo el nombre de pila; recargar no la cambia; otra franja u otro día sí puede.
- [ ] Ya no dice «Entraste como …» (salvo que Javier pida lo contrario en la pregunta 2).
- [ ] Como admin, con la tarjeta en su estado inicial, X ≈ «Quiebre» + «Exceso» de la fila Total (diferencia máxima por redondeo) y el desglose suma lo que dice la tarjeta.
- [ ] Como comprador C1 con combinaciones, el desglose cuenta solo sus líneas; sin combinaciones, la línea no aparece.
- [ ] Mientras carga se ve un renglón gris, nunca «0%»; con la cobertura en error la línea desaparece y la sección muestra «Reintentar», que al responder trae también la línea.
- [ ] La pestaña de red muestra una sola petición a `/api/cobertura`.
- [ ] En el celular (375 px), bajo el título de Inicio › Cobertura y de cualquier pantalla con «¿Cómo se lee esta pantalla?», el párrafo no tiene hueco entre renglones y el botón se toca sin errar.
- [ ] `lint`, `tsc`, `vitest` y `build` en verde; `APP_VERSION = "0.36.1 · UX 8"`.

## 7. Decisión propuesta

- **494 · Saludo de Inicio determinista y línea de descuadre sobre la cobertura ya leída.** (a) Frase elegida en el servidor por perfil + día de Lima + franja, banco en constante, solo el nombre de pila. (b) «Tienes el X% de tus líneas descuadradas» con X = (IMI < `banda_quiebre` + IMI > `banda_max`, ∞ incluido) ÷ líneas con IMI en `meses[0]`, fijo ante filtros. (c) Comprador: sus líneas `mia`; demás roles: todas. (d) Una sola lectura compartida por contexto en Inicio. (e) Se retira «Entraste como …». (f) Área táctil de `IntroPantalla` con pseudo-elemento. Parche `0.36.1 · UX 8`. La 16b pasa a renumerarse desde la 495 (hito AZ).

## 8. Fuera de alcance

Filtro por banda en la grilla; frases por evento (cumpleaños, cierre de mes, fin de año); cambiar los umbrales o las bandas (siguen en `parametros.ts`); ponderar X por venta; cualquier cambio en `/api/cobertura` o en la tarjeta.

## 9. Preguntas abiertas para Javier

1. ¿«descuadradas» o una de las alternativas («fuera de rango», «por ajustar»)?
2. ¿Quitamos «Entraste como Administrador» (el rol sigue al pie del menú) o lo dejamos como línea chiquita debajo?
3. Con nombres compuestos («María José»), ¿basta el primero?
4. ¿Quieres que «Ver cobertura» filtre la grilla a solo las líneas descuadradas? Hoy no existe ese filtro; sería otra entrega.
5. ¿El gerente de compras debe contar todas las líneas (como pediste) o solo sus combinaciones, como abre su grilla?
