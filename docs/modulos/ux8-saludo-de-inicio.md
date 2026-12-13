# UX 8 · Saludo de Inicio y línea de «líneas fuera de rangos aceptables»

> **Estado: construida como `0.35.2 · UX 8` (2026-12-13), sin commit al cerrar esta ficha.** QA APTO y seguridad APTO. **Falta el hito con Javier**, sección **AY** de `docs/pruebas/cowork-checklist.md`. Especificación del `arquitecto` (opus) del mismo día sobre `0.35.1 · M7`; esta ficha está puesta al día con lo construido y con las respuestas de Javier (§9).
>
> **Ojo con el nombre.** Es la segunda entrega que se llama «UX 8». La primera fue el rediseño del menú lateral (`0.32.7 · UX 8`, con sus parches `UX 8b` y `UX 8c`, hito AQ, prueba `tests/ux8.menu.test.ts`). Esta no la reemplaza: las dos conviven en el CHANGELOG y en `tests/`, y se distinguen por la versión.
>
> Pedido de Javier sobre la cabecera de Inicio («Hola, Javier Pérez / Entraste como Administrador.»): «que te diga hola … frases chéveres como me pones tú cuando entro. Luego ponle tienes el x% (suma de imi <2 y imi >8) de tus líneas ____ (algo como mal trabajadas)», y después: «que te salude solo por el nombre». Incluye un arreglo chico de `IntroPantalla` en el celular.
>
> - **Base de datos: ninguna migración. API: ninguna ruta ni campo nuevo.** Todo es presentación sobre `GET /api/cobertura`, que Inicio ya leía.
> - **Decisión: 494** (registrada en `docs/DECISIONES.md`). La 493 queda reservada para `rend1-carga-de-pantallas.md` (rendimiento, en revisión, sin construir). La ficha 16b, en pausa, numera ahora **desde la 495** y su hito pasa a la **AZ** (su nota de pausa ya está corregida).
> - **Versión: `0.35.2 · UX 8`.** La ficha proponía `0.36.1 · UX 8` detrás de rend1, con la salvedad de tomar el parche siguiente de la vigente si cerraba antes. Cerró antes, así que es parche de la `0.35.1 · M7` (rediseño de la cabecera con un dato que la tarjeta ya muestra, no una función nueva: regla de las 467 y 491). Commits `UX 8:`.
> - **Seguridad:** sin superficie nueva. El comprador ya recibía todas las líneas (`requireUser`; «Mis GM es un filtro, no un permiso», `src/app/api/cobertura/route.ts`); aquí no se abre ni se cierra nada entre roles.

## 1. Objetivo

Que Inicio reciba con un saludo cálido y variado (solo el nombre de pila) y, debajo, una frase que diga de un vistazo qué parte de las líneas del usuario está en los extremos del IMI (poco stock o exceso), con el desglose y un salto a la cobertura. Y que la explicación plegable de las pantallas deje de abrir un hueco entre renglones en el celular.

## 2. Punto de partida (verificado en el árbol, `0.35.1 · M7`)

- `src/app/(app)/page.tsx` (componente de servidor, dinámico porque `perfilActual()` lee cookies): `<h1>Hola, {nombre}</h1>` con `nombre = perfil.nombre || perfil.email` y «Entraste como **{rol}**.». El pie del menú ya muestra nombre y rol.
- `src/components/inicio/cobertura.tsx`: `Cobertura` hacía su propio `useLectura` de `/api/cobertura` (plazo 45 s). `CoberturaVista` calcula `indicador(...)` con el primer mes de la grilla (`meses[0]`) si la URL no trae `mes`, y con el interruptor de llegadas en el defecto de `parametros.llegadas`.
- `src/lib/cobertura/calculo.ts`: «línea» = una lámina de la Mesa (`lamina_id`), el nivel hoja de la grilla. Bandas sobre el IMI real: `quiebre` < `banda_quiebre` (2); `bajo` [2, 4); `sano` [4, 8]; `exceso` > `banda_max` (8) **o «sin venta» (∞)**; `null` = sin stock al cierre ni venta siguiente («—»). `indicador().total` ya trae el conteo por banda y `lineas` (las que tienen IMI).
- `lineas[].mia` lo calcula el servidor con las combinaciones del usuario.
- `src/components/ui/intro-pantalla.tsx`: el botón llevaba `tactil:py-3` dentro del `<p>`; su caja crecía 24 px y estiraba el renglón donde caía.

## 3. Lo construido

### 3.1 Cabecera de Inicio (los cuatro roles)

| Orden | Qué | Dónde se pinta |
|---|---|---|
| 1 | `<h1>` con la frase del día (§3.2) | servidor (`CabeceraInicio`) |
| 2 | «Entraste como **{rol}**.» en letra chica (`text-xs text-tinta-suave`) | servidor (`CabeceraInicio`) |
| 3 | Línea de descuadre (§3.3) | cliente (`LineaDescuadre`), con el dato de la cobertura |

`src/components/inicio/cabecera-inicio.tsx` es presentacional y de servidor (sin la directiva de cliente): recibe `nombre`, `perfilId`, `ahora` y `rol`, y `page.tsx` le pasa el nombre del perfil (nunca el correo), la hora del servidor y la etiqueta del rol. Sin rol, la línea chica no se pinta.

**Una sola lectura de la cobertura.** `src/components/inicio/cobertura-inicio.tsx` (cliente): `CoberturaInicioProvider` hace el **único** `useLectura` de `/api/cobertura` (mismo plazo de 45 s, ahora en `PLAZO_COBERTURA_MS` de ese archivo) y lo reparte por contexto (`{ datos, error, recargar }`). `page.tsx` lo pone alrededor de toda la página (cabecera, salud de la viva, franja «Pendientes» y cobertura; los componentes de servidor pasan como `children`); con `activo={false}` (sin perfil válido) no pide nada. `Cobertura` y `LineaDescuadre` toman el contexto con `useCoberturaInicio()`, que lanza si se usa fuera del proveedor (habría dos lecturas o ninguna). El «Reintentar» de la sección llama a `recargar`, que refresca también la línea. Sin bytes ni lecturas nuevas.

### 3.2 Saludo (`src/lib/inicio/saludo.ts`, puro, sin React ni reloj)

- **Nombre de pila:** `nombreDePila(nombre)` = primer token de `nombre.trim().split(/\s+/)`. Vacío, `null` o un token con «@» (un correo) → `null`. Si el token viene todo en mayúsculas («JAVIER»), pasa a «Javier»; si no, tal cual («María José» → «María»). **Nunca el apellido, el nombre completo ni el correo**: sin nombre, la variante sin nombre.
- **Franja (hora de Lima, `Intl.DateTimeFormat` con `timeZone: "America/Lima"`, `hourCycle: "h23"`):** mañana 05:00–11:59 · tarde 12:00–18:59 · noche 19:00–04:59.
- **Elección determinista:** semilla `perfil.id | fecha de Lima (aaaa-mm-dd) | franja`; FNV-1a de 32 bits; índice = hash mod 8 (las 4 frases de la franja más las 4 neutras). Se elige **en el servidor**, que ya era dinámico, así que el HTML llega final y no hay hidratación que desajustar. Con la semilla fija, recargar o volver a Inicio en la misma franja da la misma frase (no «baila»), cambia al pasar de franja o de día, y dos usuarios ven frases distintas. *Descartado:* `Math.random` (cambia en cada recarga) y elegir en el cliente (parpadeo o desajuste entre servidor y navegador). Las funciones reciben `ahora: Date` para probarlas sin reloj.
- **Banco (`BANCO_SALUDOS`, 16 frases):**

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

Sin punto final en las frases que no son pregunta. Cambiar o sumar frases es tocar la constante, no la lógica.

### 3.3 Línea de descuadre (`src/components/inicio/linea-descuadre.tsx` + funciones puras en `vista-cobertura.ts`)

- **Texto:** «Tienes el **X%** de tus líneas **fuera de rangos aceptables**» (`text-sm`) y debajo, en `text-xs text-tinta-suave`: «N con poco stock (IMI < 2) · M con exceso (IMI > 8), de T con IMI al cierre de {mes} · **Ver cobertura**». Los umbrales salen de `parametros.banda_quiebre` y `banda_max`, no están fijos en el texto. La palabra vive en la constante `PALABRA_DESCUADRE` (`vista-cobertura.ts`, con forma plural y singular): cambiarla es tocar una línea.
- **«Ver cobertura»** es un `Link` al ancla `#titulo-cobertura` (la sección está en la misma página). Va `inline-block` y `whitespace-nowrap` para no partirse en dos renglones, y su área táctil crece a 44 px (16 de renglón con `text-xs` + 14 + 14) con un pseudo-elemento que no estira el renglón, igual que el arreglo de §3.4. No filtra la grilla: no hay filtro por banda (§9, pregunta 4).
- **Cálculo** (`resumenDescuadre`, reutiliza `calcularLinea` e `indicador`, sin lecturas nuevas): mes = **`meses[0]`**, el que la tarjeta destaca al abrir y el más cercano a hoy; **no** sigue `?mes=`, «Mis GM/Todas», filtros ni el interruptor (es el resumen fijo de la cabecera); llegadas = el defecto de `parametros.llegadas`. `X = 100 × (quiebre + exceso) ÷ líneas con IMI`. Por tanto: IMI < 2 cuenta; **2 ≤ IMI < 4 («Bajo») no cuenta** aunque la pantalla no lo llame «Sano» (es la fórmula de Javier); 4–8 no cuenta; > 8 cuenta; **∞ («sin venta» con stock) cuenta como exceso**, igual que en la tarjeta; las líneas sin IMI («—») salen del denominador.
- **«Tus líneas»** (`lineasDeDescuadre` con el predicado `cuentaSoloSusLineasEnInicio` de `src/lib/auth/roles.ts`): el comprador cuenta solo sus líneas `mia`; admin, planner y gerente de compras, todas, aunque el gerente con combinaciones abra la grilla en «Mis GM». Comprador sin combinaciones → la línea no aparece. El predicado es propio, separado de `veSoloSusGmEnLlegadas` y `limitaComprarASusGm`, y es de presentación: no cambia lo que la API entrega.
- **Formato de X** (`cifraDescuadre`, `textoDescuadre`, `desgloseDescuadre`): entero redondeado («el 23%»); `0 < X < 1` → «menos del 1%»; `99 < X < 100` → «más del 99%»; `X = 0` con líneas → «Ninguna de tus líneas está fuera de rangos aceptables», con el mismo desglose en cero. **Nunca un «0%» sin dato.**
- **Estados:** cargando → `Esqueleto` de **dos renglones** (frase y desglose), oculto al lector de pantalla, sin «%»; error, `estado` distinto de `"ok"` (sin láminas, sin corrida: la venta en 0 inflaría el exceso), sin proyección, sin meses o sin líneas con IMI → no se pinta nada (el error ya lo muestra la sección de cobertura).

### 3.4 Arreglo de `IntroPantalla` (todas las pantallas que la usan)

Se quitó `tactil:py-3` del botón «¿Cómo se lee esta pantalla?» y el área táctil la da ahora un pseudo-elemento que no cuenta en el renglón: `relative tactil:after:absolute tactil:after:inset-x-0 tactil:after:-inset-y-3 tactil:after:content-['']`. Con `text-sm` (20 px de alto de línea) el área queda en 20 + 12 + 12 = **44 px**, el subrayado y el anillo de foco no cambian y el `<p>` conserva su interlineado. El área invade 12 px de los renglones vecinos, que no son interactivos: aceptado. Arregla el hueco que Javier vio en el celular en todas las pantallas que usan el componente, no solo en Inicio.

## 4. Reglas de negocio (cada una con su prueba)

1. El saludo muestra solo el primer token del nombre; jamás el apellido ni el correo; sin nombre, la variante sin nombre (sin «, ,» ni espacios colgando).
2. Misma persona, mismo día de Lima y misma franja → misma frase; la franja se decide con la hora de Lima, no la del servidor.
3. X cuenta IMI < `banda_quiebre` y IMI > `banda_max` (con ∞) sobre las líneas con IMI de `meses[0]`; las «—» no entran.
4. El comprador solo cuenta sus líneas `mia`; los demás roles, todas; ningún filtro de la URL cambia X.
5. Sin dato fiable (cargando, error, sin corrida, sin proyección, sin líneas con IMI) no hay porcentaje.
6. Una sola lectura de `/api/cobertura` por visita a Inicio.

## 5. Pruebas

Archivos nuevos (40 pruebas):

- `tests/ux8.saludo.test.ts`: `nombreDePila` (espacios de más, todo en mayúsculas, nombre compuesto, vacío, `null`, correo); franjas en los bordes con la hora de Lima y la fecha de Lima de madrugada en UTC; determinismo; tamaño del banco y que cada variante con nombre lo contiene una sola vez.
- `tests/ux8.cabecera-inicio.test.ts`: con «Javier Pérez» sale «Javier» y nunca «Pérez»; sin nombre, sin «@»; «Entraste como …» en letra chica, y sin rol no se pinta; estático: sin directiva de cliente y `page.tsx` le pasa el nombre del perfil, no el correo.
- `tests/ux8.vista-cobertura.descuadre.test.ts`: bordes del IMI (1.99 cuenta, 2 no, 8 no, 8.01 sí, ∞ sí, «—» fuera del denominador); usa `meses[0]` aunque la URL traiga otro mes; comprador solo `mia`, gerente todas; sin dato fiable → `null`; formato de la cifra.
- `tests/ux8.linea-descuadre.test.ts`: esqueleto de dos renglones sin «%»; error y sin dato fiable → nada; con datos, cifra y palabra en negrita, desglose y enlace a `#titulo-cobertura`; con 0, «Ninguna de tus líneas está fuera de rangos aceptables».
- `tests/ux8.intro-pantalla.test.ts`: el botón no lleva padding vertical y sí `relative` y el pseudo-elemento; el `<p>` no cambia.

Archivos ajustados: `tests/cobertura.render.test.ts` (la sección va dentro del proveedor; bloque nuevo con una sola lectura de `/api/cobertura` con la línea y la sección montadas, la línea que no sigue `?mes=`, los estados de carga y error, y una guarda estática de que solo el proveedor lee la cobertura en Inicio) y `tests/ux7.intro.test.ts` (la clase del área táctil cambió).

## 6. Criterios de aceptación · hito AY

Se recorre con la sección **AY** del checklist. Ninguno está marcado: falta el hito con Javier.

- [ ] Inicio saluda con una frase del banco y solo el nombre de pila; recargar no la cambia; otra franja u otro día sí puede.
- [ ] «Entraste como …» sigue, en letra chica bajo el saludo.
- [ ] Como admin, con la tarjeta en su estado inicial, X ≈ «Quiebre» + «Exceso» de la fila Total (diferencia máxima por redondeo) y el desglose suma lo que dice la tarjeta.
- [ ] Como comprador C1 con combinaciones, el desglose cuenta solo sus líneas; sin combinaciones, la línea no aparece. Como gerente, cuenta todas.
- [ ] Mientras carga se ven dos renglones grises, nunca «0%»; con la cobertura en error la línea desaparece y la sección muestra «Reintentar», que al responder trae también la línea.
- [ ] La pestaña de red muestra una sola petición a `/api/cobertura`.
- [ ] En el celular (375 px), bajo el título de Inicio › Cobertura y de cualquier pantalla con «¿Cómo se lee esta pantalla?», el párrafo no tiene hueco entre renglones y el botón se toca sin errar; «Ver cobertura» no se parte y se toca sin errar.
- [x] `lint`, `tsc`, `vitest` y `build` en verde; `APP_VERSION = "0.35.2 · UX 8"`.

## 7. Decisión

Registrada como **494** en `docs/DECISIONES.md`: saludo determinista elegido en el servidor con solo el nombre de pila; línea «fuera de rangos aceptables» con X = (IMI < `banda_quiebre` + IMI > `banda_max`, ∞ incluido) ÷ líneas con IMI en `meses[0]`, fija ante filtros; el comprador cuenta sus líneas y los demás roles todas; una sola lectura compartida; «Entraste como …» se queda en letra chica; área táctil de `IntroPantalla` con pseudo-elemento; parche `0.35.2 · UX 8`.

## 8. Fuera de alcance

Filtro por banda en la grilla (posible entrega futura, §9); frases por evento (cumpleaños, cierre de mes, fin de año); cambiar los umbrales o las bandas (siguen en `parametros.ts`); ponderar X por venta; cualquier cambio en `/api/cobertura` o en la tarjeta.

## 9. Preguntas para Javier (resueltas)

1. **Palabra.** Javier eligió **«fuera de rangos aceptables»** (2026-12-13). La ficha proponía «descuadradas», con «fuera de rango» y «por ajustar» como alternativas.
2. **«Entraste como …».** Javier pidió **dejarlo como línea chiquita** debajo del saludo. La ficha proponía retirarlo porque el rol ya sale al pie del menú.
3. **Nombres compuestos.** Basta el primero («María José» → «María»), como proponía la ficha.
4. **Filtro de la grilla por banda.** No se construye: «Ver cobertura» solo lleva a la sección. Queda como posible entrega futura.
5. **Gerente de compras.** Cuenta **todas** las líneas, como pidió Javier, aunque su grilla abra en «Mis GM».

## Cambios respecto a la especificación

- **Palabra:** «fuera de rangos aceptables» en lugar de «descuadradas» (respuesta 1). El nombre interno de la función sigue siendo «descuadre» (`resumenDescuadre`, `PALABRA_DESCUADRE`, `linea-descuadre.tsx`).
- **«Entraste como …» se queda** en `text-xs` bajo el saludo, dentro de `CabeceraInicio` (respuesta 2). La ficha decía retirarlo.
- **Esqueleto de dos renglones** (frase y desglose) en lugar de uno, para que la cabecera no salte al llegar el dato.
- **«Ver cobertura»** va `inline-block` y sin partirse, con área táctil de 44 px por pseudo-elemento (la ficha solo pedía el enlace).
- **`nombreDePila` también descarta un token con «@»**, por si el campo nombre trae un correo.
- **Versión `0.35.2 · UX 8`** en lugar de `0.36.1`: cerró antes que rend1, como preveía la propia ficha.
- **Pruebas en archivos `tests/ux8.*.test.ts`** (`.ts`, no `.tsx`), y el caso de una sola lectura vive en `tests/cobertura.render.test.ts`.
