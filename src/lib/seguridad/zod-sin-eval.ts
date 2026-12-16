import { z } from "zod";

/**
 * SEG 1 (hallazgo de QA sobre D-07): zod v4 compila un «camino rápido» para cada `z.object` con `new Function(...)`. Para saber si puede,
 * prueba `new Function("")` la primera vez que se crea un `z.object` (`allowsEval` en `node_modules/zod/v4/core/util.js`). La CSP aplicada
 * no lleva `'unsafe-eval'` (y no debe llevarlo), así que esa prueba se bloquea: zod atrapa el error y sigue sin JIT, pero el navegador ya
 * registró un `securitypolicyviolation` (`script-src eval`) en cada página con sesión. Chromium no lo muestra en Console, sí en Issues.
 *
 * `jitless: true` le dice a zod que no compile ni pruebe nada: valida con el intérprete (mismo resultado, sin `eval`). Tiene que correr
 * ANTES del primer esquema que se construya en el navegador: por eso lo importa `src/instrumentation-client.ts`, que Next ejecuta antes de
 * cargar el código de la app y de hidratar (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation-client.md`).
 * La configuración vive en `globalThis.__zod_globalConfig`: vale también para cualquier otra copia de zod en otro chunk.
 *
 * En el servidor no hace falta (Node no tiene CSP) y el JIT es más rápido, así que solo se importa en el cliente.
 */
z.config({ jitless: true });
