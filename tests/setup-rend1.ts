// REND 1 (§6.1 d): antes de cada prueba se vacían las cachés en proceso de los maestros, del contexto y de las filas, y la época vuelve a 0, para
// que nada guardado por una prueba se sirva en la siguiente. Solo importa `epoca-maestros.ts`, que no depende de nada: las cachés se registran
// solas al cargarse su módulo, así que este archivo no carga módulos que una prueba quiera simular con `vi.mock`.
import { beforeEach } from "vitest";
import { vaciarCachesRend1 } from "@/lib/api/epoca-maestros";

beforeEach(() => {
  vaciarCachesRend1();
});
