# Ronda de validación con Cowork · versiones 0.32.6 · UX 7c y 0.32.7 · UX 8

Esta guía dice qué hace Javier antes de lanzar a Cowork, en qué orden recorre Cowork las secciones y qué confirma Javier al final. El detalle de cada paso está en `docs/pruebas/cowork-checklist.md`: adjunta ese archivo junto con esta guía cuando lances a Cowork.

## 1. Antes de lanzar a Cowork (Javier, unos 15 minutos)

1. **Versión.** Abre `https://vectortwo.up.railway.app` y mira el pie del menú: debe decir **v0.32.7 · UX 8** (o, si aún no se publica, v0.32.6 · UX 7c y se salta la AQ). Si dice otra, espera a que Railway termine de publicar.
2. **Usuarios de prueba.** En Administración → Usuarios, revisa que existan y estén activos:
   - **P**, un planner.
   - **C1**, un comprador responsable de al menos una combinación género × mundo.
   - **C3**, un comprador sin combinaciones (solo para AJ).
   - **G**, un gerente de compras con una combinación (solo para AJ).

   Las claves se las das a Cowork por fuera del chat, nunca en capturas. Cowork no usa tu usuario admin: los pasos «como A» los haces tú o los saltas.
3. **Datos de prueba que Cowork necesita que le digas:**
   - un embarque abierto con al menos una compra, para AP. **No** el 261002: ese lo pruebas tú.
   - una fila de prueba de la proyección viva que no importe, para AM (por ejemplo, una línea chica de DENIM).
   - una tienda nueva de prueba con total decidido, para AM-B. Si no hay, se salta.
4. **Dispositivos.** Una laptop con Chrome y un iPhone con Safari. iPad, Safari de laptop y VoiceOver son opcionales; si no están, Cowork anota esos pasos como «no ejecutado».
5. **Escrituras.** Decide de antemano qué pasos ✍️ autorizas. Mi recomendación para esta ronda:
   - **Sí** al AP-4, que guarda las fechas de un embarque de prueba y deja comprobado el arreglo.
   - **Sí** al AQ-11, que crea un embarque de prueba desde «Asignar a embarque» (después lo cancelas tú desde su detalle si no lo quieres).
   - **Sí** a la sección AM entera, solo con la fila de prueba y dejándola como estaba al final.
   - **No** a todo lo demás. Cowork te pregunta igual en cada ✍️; tú respondes en ese paso.

## 2. Orden del recorrido (Cowork)

Cada sección es independiente. Si el tiempo no alcanza, se corta por abajo: las primeras son las que más importan.

| Orden | Sección | Qué valida | Dispositivo | ¿Escribe? | Tiempo aprox. |
|---|---|---|---|---|---|
| 0 | **AQ** | Menú lateral rediseñado y «Nuevo embarque» al asignar (0.32.7) | laptop + iPhone | Solo AQ-11, con tu «sí» | 25 min |
| 1 | **AP** | Fechas del embarque, Reprogramar y Mover llegada en el celular (0.32.4 a 0.32.6) | iPhone + laptop | Solo AP-4, con tu «sí» | 15 min |
| 2 | **AO** | Cifras, fechas «01-dic-26», botones del kit, explicación plegada, definiciones con un toque | laptop + iPhone | No | 40 min |
| 3 | **AN** | Carga y errores, Compras en el celular, pestañas en la URL | laptop + iPhone | No | 30 min |
| 4 | **AL** | Kit y accesibilidad: encabezados fijos en Proyección, totales al pie, teclado, ☰ de 44 px | laptop + iPhone (iPad opcional) | No | 35 min |
| 5 | **AJ** | Menú por rol y filtros que viajan entre Huecos, Flujo y Registro | laptop | No | 35 min |
| 6 | **AK** | Historial, chip «Cambió desde …», Comparar y Plan vivo | laptop | No | 30 min |
| 7 | **AM** | Deshacer y Rehacer en la proyección viva | laptop | **Sí**, con fila de prueba | 30 min |

Reglas que Cowork sigue en todas (detalle en el apartado «Reglas para Cowork» del checklist):

- Captura en cada paso.
- Anota qué esperaba, qué vio y los errores de la consola.
- Anota cualquier cosa que tarde más de 3 segundos.
- Mira la versión del pie del menú.
- No pulsa nada de la lista prohibida salvo un ✍️ que tú autorices en ese paso.

Al terminar cada sección, Cowork entrega:

- la lista de pasos con ✔ o ✘;
- las capturas de cada ✘;
- los tiempos lentos;
- los bloqueantes marcados aparte.

## 3. Lo que confirmas tú (Javier) cuando Cowork termine

1. **261002 en tu iPhone (lo más importante).** Abre el embarque, entra a «Fechas del embarque» y cambia lo que querías. Pulsa el botón una vez: ves la vista previa. Púlsalo otra vez: graba. Si sale algo en rojo, mándame la captura.
2. **Validación de negocio de cada hito.** Es una línea al final de cada sección del checklist:
   - **AP:** el embarque graba fechas desde el celular.
   - **AO:** fechas y cifras de Compras se leen mejor y los botones se ven parejos.
   - **AN:** las pantallas cargan sin quedar en blanco y Compras se usa en el celular.
   - **AL:** en Proyección ya no se pierde la fila ni la columna al recorrer la Matriz.
   - **AJ:** el menú de cada rol abre lo que esa persona usa, y los filtros no se pierden al pasar de Huecos al Flujo y al Registro.
   - **AK:** el Historial se entiende y Comparar responde «qué cambió desde el cierre del mes».
   - **AM:** deshacer y rehacer una decisión hace lo que esperas.
3. **Preguntas abiertas con valor por defecto.** Lo construido ya usa estos valores; solo dime si cambias alguno.
   - **UX 7 (sección AO):** las 1, 2, 6, 8, 13 y 14 son las que cierran el hito.
   - **UX 6 (sección AN):** los valores por defecto del final de esa sección.
4. **Con los informes de Cowork en la mano,** me pasas los ✘ y los bloqueantes. Yo los corrijo, te digo la versión nueva y volvemos a recorrer solo lo que falló.

## 4. Lo que viene después de esta ronda

- **B6.** Tarjetas de Viajes y embarques con datos reales, en una sesión corta contigo.
