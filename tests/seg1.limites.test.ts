import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cuerpoDeFuncion, limpiar, rutasDeApi } from "./api.guards.analizador";

/**
 * SEG 1 (D-09, R10, decisión 509): límite de frecuencia por perfil en las rutas costosas. Pura (con el reloj falso de vitest y una segunda
 * carga del módulo: comparten el contador por `globalThis[Symbol.for("vector2.limites")]`) y estática (cada ruta de la tabla llama a
 * `frenoDeFrecuencia` con su grupo justo después del guard, antes de leer el cuerpo o la base).
 */

const RAIZ = path.resolve(__dirname, "..");
const API = path.join(RAIZ, "src", "app", "api");

/** La tabla de §3.7 (rutas relativas a `src/app/api`, todas `POST`). */
const TABLA: Record<string, string[]> = {
  recalculo: ["proyeccion/proyecciones/[id]/calcular", "mesa/corridas", "proyeccion/factores/sincronizar", "proyeccion/cambio-de-anio"],
  // Desvío de la ficha (QA de SEG 1, hallazgo 2): `calcular` de Curvas va en su propio grupo, holgado; `aplicar-curva` se queda con el tope de 60.
  calculo_agrupacion: ["proyeccion/proyecciones/[id]/aplicar-curva"],
  calculo_curvas: ["curvas/agrupaciones/[id]/calcular"],
  importacion: [
    "agrupaciones-estacionalidad/importar",
    "arbol/importar",
    "arbol/nodos/nivel/importar",
    "compras/agrupadores/importar",
    "compras/importar",
    "estacionalidad/importar",
    "marcas/conjuntos/importar",
    "marcas/gml-especial/importar",
    "marcas/importar",
    "mesa/catalogo/previsualizar",
    "mesa/importar",
    "mesa/importar/previsualizar",
    "precios-objetivo/importar",
    "tiendas/importar",
    "ventas/mapeos/importar",
    "ventas/previsualizar",
  ],
  ia: ["ia/evaluaciones", "proyeccion/proyecciones/[id]/ia/corridas"],
  ia_paso: [
    "ia/evaluaciones/[id]/gm/[clave]/paso",
    "ia/evaluaciones/[id]/pliegues/[pliegue]/preparar",
    "proyeccion/proyecciones/[id]/ia/corridas/[corridaId]/gm/[clave]/paso",
    "proyeccion/proyecciones/[id]/ia/corridas/[corridaId]/terminar",
  ],
  clave_propia: ["cuenta/clave"],
  // 08n (§3.3, M2): el alta rápida de marcas del importador de compras.
  alta_rapida: ["marcas/alta-rapida"],
};

const CLAVE = Symbol.for("vector2.limites");

beforeEach(() => {
  vi.useRealTimers();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("frenoDeFrecuencia (pura)", () => {
  it("los topes de la ficha (importación subida a 120 y calcular de Curvas aparte en 600, ver Desvíos) y la clave propia en 5 por 15 minutos", async () => {
    const { LIMITES } = await import("@/lib/seguridad/limites-rutas");
    expect(LIMITES).toEqual({
      recalculo: { maximo: 12, ventanaMs: 600_000 },
      calculo_agrupacion: { maximo: 60, ventanaMs: 600_000 },
      calculo_curvas: { maximo: 600, ventanaMs: 600_000 },
      importacion: { maximo: 120, ventanaMs: 600_000 },
      ia: { maximo: 10, ventanaMs: 600_000 },
      ia_paso: { maximo: 600, ventanaMs: 600_000 },
      clave_propia: { maximo: 5, ventanaMs: 900_000 },
      alta_rapida: { maximo: 30, ventanaMs: 600_000 },
    });
    expect(Object.keys(LIMITES).sort()).toEqual(Object.keys(TABLA).sort());
  });

  it("pasado el tope responde 429 demasiadas_solicitudes con Retry-After y un aviso con perfil_id y grupo", async () => {
    const { frenoDeFrecuencia } = await import("@/lib/seguridad/limites-rutas");
    for (let i = 0; i < 12; i += 1) expect(frenoDeFrecuencia("recalculo", "p1")).toBeNull();
    const r = frenoDeFrecuencia("recalculo", "p1");
    expect(r?.status).toBe(429);
    const cuerpo = (await r!.json()) as { error: string; codigo: string };
    expect(cuerpo.codigo).toBe("demasiadas_solicitudes");
    // La ventana de `recalculo` es de 10 minutos: la espera pasa de 90 s y se dice en minutos (hallazgo 5 de QA).
    expect(cuerpo.error).toMatch(/^Hiciste muchas solicitudes de este tipo en poco tiempo\. Espera unos (9|10) minutos y vuelve a intentarlo\.$/);
    expect(Number(r!.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(r!.headers.get("Cache-Control")).toBe("no-store");
    expect(console.warn).toHaveBeenCalledWith("[limites] 429 demasiadas_solicitudes", { perfil_id: "p1", grupo: "recalculo" });
  });

  it("los perfiles no se estorban y los grupos tampoco", async () => {
    const { frenoDeFrecuencia } = await import("@/lib/seguridad/limites-rutas");
    for (let i = 0; i < 12; i += 1) frenoDeFrecuencia("recalculo", "p1");
    expect(frenoDeFrecuencia("recalculo", "p1")).not.toBeNull();
    expect(frenoDeFrecuencia("recalculo", "p2")).toBeNull();
    expect(frenoDeFrecuencia("importacion", "p1")).toBeNull();
  });

  it("la ventana se libera con el tiempo", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    const { frenoDeFrecuencia } = await import("@/lib/seguridad/limites-rutas");
    for (let i = 0; i < 5; i += 1) expect(frenoDeFrecuencia("clave_propia", "p3")).toBeNull();
    expect(frenoDeFrecuencia("clave_propia", "p3")?.status).toBe(429);
    vi.advanceTimersByTime(15 * 60_000 + 1);
    expect(frenoDeFrecuencia("clave_propia", "p3")).toBeNull();
  });

  it("dos cargas del módulo comparten el mismo contador (globalThis[Symbol.for(\"vector2.limites\")])", async () => {
    const a = await import("@/lib/seguridad/limites-rutas");
    for (let i = 0; i < 10; i += 1) a.frenoDeFrecuencia("ia", "p4");
    vi.resetModules();
    const b = await import("@/lib/seguridad/limites-rutas");
    expect(b).not.toBe(a);
    expect(b.frenoDeFrecuencia("ia", "p4")?.status).toBe(429);
    expect((globalThis as Record<symbol, unknown>)[CLAVE]).toBeInstanceOf(Map);
  });
});

describe("la espera del 429 en palabras (QA de SEG 1, hallazgo 5)", () => {
  it("hasta 90 s en segundos; por encima, en minutos redondeados hacia arriba con «unos»", async () => {
    const { textoEspera, textoEsperaMs } = await import("@/lib/seguridad/espera");
    expect(textoEspera(1)).toBe("1 segundo");
    expect(textoEspera(0)).toBe("1 segundo");
    expect(textoEspera(37)).toBe("37 segundos");
    expect(textoEspera(90)).toBe("90 segundos");
    expect(textoEspera(91)).toBe("unos 2 minutos");
    expect(textoEspera(754)).toBe("unos 13 minutos");
    expect(textoEspera(600)).toBe("unos 10 minutos");
    expect(textoEsperaMs(12_300)).toBe("13 segundos");
    expect(textoEsperaMs(720_001)).toBe("unos 13 minutos");
  });

  it("la frase del servidor usa la espera en palabras; Retry-After sigue en segundos exactos", async () => {
    const { mensajeDemasiadasSolicitudes } = await import("@/lib/seguridad/limites-rutas");
    expect(mensajeDemasiadasSolicitudes(754_000)).toBe("Hiciste muchas solicitudes de este tipo en poco tiempo. Espera unos 13 minutos y vuelve a intentarlo.");
    expect(mensajeDemasiadasSolicitudes(37_000)).toBe("Hiciste muchas solicitudes de este tipo en poco tiempo. Espera 37 segundos y vuelve a intentarlo.");
    expect(mensajeDemasiadasSolicitudes(400)).toBe("Hiciste muchas solicitudes de este tipo en poco tiempo. Espera 1 segundo y vuelve a intentarlo.");
  });
});

describe("Curvas: calcular no choca con su uso intenso (QA de SEG 1, hallazgo 2)", () => {
  it("200 cálculos en la ventana (afinar parámetros un buen rato) pasan; el tope es al menos el triple", async () => {
    const { frenoDeFrecuencia, LIMITES } = await import("@/lib/seguridad/limites-rutas");
    const USO_INTENSO = 200;
    expect(LIMITES.calculo_curvas.maximo).toBeGreaterThanOrEqual(3 * USO_INTENSO);
    for (let i = 0; i < USO_INTENSO; i += 1) expect(frenoDeFrecuencia("calculo_curvas", "p5")).toBeNull();
  });

  it("calcular y aplicar-curva no comparten contador: un rato largo en Curvas no deja sin «Aplicar curva» en Proyección", async () => {
    const { frenoDeFrecuencia, LIMITES } = await import("@/lib/seguridad/limites-rutas");
    for (let i = 0; i < LIMITES.calculo_curvas.maximo; i += 1) frenoDeFrecuencia("calculo_curvas", "p6");
    expect(frenoDeFrecuencia("calculo_curvas", "p6")?.status).toBe(429);
    expect(frenoDeFrecuencia("calculo_agrupacion", "p6")).toBeNull();
  });
});

describe("estática: cada ruta de la tabla frena justo después del guard", () => {
  const FRENO = /^\s*const\s*\{[^}]*\bperfil\b[^}]*\}\s*=\s*await\s+require\w+\(\s*\)\s*;\s*if\s*\(\s*response\s*\)\s*return\s+response\s*;\s*const\s+freno\s*=\s*frenoDeFrecuencia\(\s*""\s*,\s*perfil\.id\s*\)\s*;\s*if\s*\(\s*freno\s*\)\s*return\s+freno\s*;/;

  for (const [grupo, rutas] of Object.entries(TABLA)) {
    for (const ruta of rutas) {
      it(`${grupo}: POST ${ruta}`, () => {
        const crudo = readFileSync(path.join(API, ruta, "route.ts"), "utf8");
        const cuerpo = cuerpoDeFuncion(limpiar(crudo), "POST");
        expect(cuerpo, "no se encontró el POST").not.toBeNull();
        expect(cuerpo!, "el freno no es la segunda sentencia").toMatch(FRENO);
        const grupos = [...crudo.matchAll(/frenoDeFrecuencia\(\s*"([^"]+)"/g)].map((m) => m[1]);
        expect(grupos).toEqual([grupo]);
        expect(crudo).toMatch(/import\s*\{\s*frenoDeFrecuencia\s*\}\s*from\s*"@\/lib\/seguridad\/limites-rutas"/);
      });
    }
  }

  it("ninguna otra ruta usa frenoDeFrecuencia (la carga de venta por tandas queda fuera, a propósito)", () => {
    const esperadas = new Set(Object.values(TABLA).flat().map((r) => `${r}/route.ts`));
    const con = rutasDeApi(API)
      .map((p) => path.relative(API, p).split(path.sep).join("/"))
      .filter((rel) => readFileSync(path.join(API, rel), "utf8").includes("frenoDeFrecuencia("));
    expect(new Set(con)).toEqual(esperadas);
    for (const fuera of ["ventas/cargas/route.ts", "ventas/cargas/[id]/filas/route.ts", "ventas/cargas/[id]/publicar/route.ts"]) expect(con).not.toContain(fuera);
  });
});
