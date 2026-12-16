// SEG 1 (D-09, R10): antes de cada prueba se vacían los limitadores de frecuencia por perfil (`globalThis[Symbol.for("vector2.limites")]`,
// `src/lib/seguridad/limites-rutas.ts`), para que las solicitudes de una prueba no frenen a la siguiente. No importa el módulo (así no carga
// nada que una prueba quiera simular con `vi.mock`): vacía el mapa y el módulo crea limitadores nuevos al primer uso.
import { beforeEach } from "vitest";

beforeEach(() => {
  const mapa = (globalThis as Record<symbol, unknown>)[Symbol.for("vector2.limites")];
  if (mapa instanceof Map) mapa.clear();
});
