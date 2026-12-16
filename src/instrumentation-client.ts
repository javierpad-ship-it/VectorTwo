/**
 * Punto de entrada del cliente: Next lo ejecuta en el navegador antes que el código de la app y antes de hidratar
 * (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation-client.md). Solo código síncrono y liviano.
 *
 * Primero, y antes de que se construya cualquier esquema de zod: apagar el JIT de zod para que no pruebe `new Function` contra la CSP.
 */
import "@/lib/seguridad/zod-sin-eval";
