import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "@/lib/api-client";
import type { PasoGMApi } from "@/lib/ia/tipos-api";

/**
 * SEG 1 · correcciones de los hallazgos de QA (menores 4, 6 y 7; el 1 está en `seg1.zod-sin-eval.test.ts` y el 2 y el 5 en
 * `seg1.limites.test.ts`):
 * - 4: tras un `429` (o cualquier error en `Alert`) en «Mi cuenta», el foco va al `Alert` y no cae en `<body>`;
 * - 6: los rótulos del pie del menú y «Mi cuenta» de la fila propia en Usuarios no se parten en dos líneas;
 * - 7: la espera de la IA ante un `429` se ve («Esperando unos N minutos por el límite de solicitudes…») y «Detener» la corta.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { conducirPasos, esperarMs, textoEsperaLimite, GENERACION_INACTIVA, REINTENTOS_LIMITE } = await import("@/app/(app)/planificacion/proyeccion/use-propuesta-ia");
const { ProgresoGeneracion } = await import("@/app/(app)/planificacion/proyeccion/generar-ia-modal");
const { ProgresoEvaluacion } = await import("@/app/(app)/administracion/ia/evaluaciones-tab");
const { CONDUCCION_INACTIVA } = await import("@/app/(app)/administracion/ia/use-evaluacion-ia");
const { Sidebar } = await import("@/components/layout/sidebar");

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");

afterEach(() => {
  vi.useRealTimers();
});

describe("hallazgo 7 · la espera de la IA por el límite de solicitudes", () => {
  const hecho = { siguiente: "hecho", estado: "hecho" } as unknown as PasoGMApi;
  const limite = (seg: number | null) => new ErrorApi("Hiciste muchas solicitudes de este tipo en poco tiempo.", 429, "demasiadas_solicitudes", null, seg);

  it("el texto dice cuánto (en minutos si pasa de 90 s) y que «Detener» corta la espera", () => {
    expect(textoEsperaLimite(12_000)).toBe("Esperando 12 segundos por el límite de solicitudes… se reintenta solo. «Detener» corta la espera.");
    expect(textoEsperaLimite(754_000)).toContain("Esperando unos 13 minutos por el límite de solicitudes…");
  });

  it("conducirPasos avisa al empezar la espera (ms) y al terminarla (null)", async () => {
    const cola: (PasoGMApi | Error)[] = [limite(754), hecho];
    const avisos: (number | null)[] = [];
    const r = await conducirPasos({
      items: [{ gm_clave: "a.b" }],
      urlPaso: () => "/p",
      cuerpoPaso: () => ({}),
      llamar: async <T,>() => {
        const x = cola.shift()!;
        if (x instanceof Error) throw x;
        return x as T;
      },
      esperar: async () => undefined,
      detenida: () => false,
      alPaso: () => undefined,
      alEsperarLimite: (ms) => avisos.push(ms),
    });
    expect(r).toEqual({ fin: "completo" });
    expect(avisos).toEqual([600_000, null]); // 754 s acotados al máximo de 10 minutos
  });

  it("«Detener» durante la espera: la espera se corta en el acto y el bucle termina como detenido, sin otra llamada", async () => {
    vi.useFakeTimers();
    const control = new AbortController();
    let detenida = false;
    let llamadas = 0;
    const avisos: (number | null)[] = [];
    const p = conducirPasos({
      items: [{ gm_clave: "a.b" }],
      urlPaso: () => "/p",
      cuerpoPaso: () => ({}),
      llamar: async () => {
        llamadas += 1;
        throw limite(600);
      },
      esperar: (ms) => esperarMs(ms, control.signal),
      detenida: () => detenida,
      alPaso: () => undefined,
      alEsperarLimite: (ms) => avisos.push(ms),
    });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(avisos).toEqual([600_000]);
    detenida = true;
    control.abort();
    await expect(p).resolves.toEqual({ fin: "detenido" });
    expect(avisos).toEqual([600_000, null]);
    expect(llamadas).toBe(1);
    expect(vi.getTimerCount()).toBe(0); // el temporizador de la espera se limpió
    expect(REINTENTOS_LIMITE).toBeGreaterThan(0);
  });

  it("esperarMs: sin señal espera; con la señal ya abortada resuelve en seguida", async () => {
    vi.useFakeTimers();
    let listo = false;
    void esperarMs(5_000).then(() => (listo = true));
    await vi.advanceTimersByTimeAsync(4_999);
    expect(listo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(listo).toBe(true);
    const c = new AbortController();
    c.abort();
    await expect(esperarMs(60_000, c.signal)).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("el progreso de la propuesta y el de la evaluación muestran el aviso mientras se espera", () => {
    const gen = html(createElement(ProgresoGeneracion, { estado: { ...GENERACION_INACTIVA, fase: "corriendo", esperaLimiteMs: 754_000 }, nombres: new Map() }));
    expect(gen).toContain("Esperando unos 13 minutos por el límite de solicitudes…");
    expect(html(createElement(ProgresoGeneracion, { estado: { ...GENERACION_INACTIVA, fase: "corriendo" }, nombres: new Map() }))).not.toContain("límite de solicitudes");
    const ev = html(createElement(ProgresoEvaluacion, { estado: { ...CONDUCCION_INACTIVA, fase: "corriendo", esperaLimiteMs: 30_000 } }));
    expect(ev).toContain("Esperando 30 segundos por el límite de solicitudes…");
  });

  it("los dos hooks cortan la espera al detener y al desmontar (AbortController)", () => {
    for (const f of ["src/app/(app)/planificacion/proyeccion/use-propuesta-ia.ts", "src/app/(app)/administracion/ia/use-evaluacion-ia.ts"]) {
      const c = fuente(f);
      expect(c, f).toMatch(/esperar: \(ms\) => esperarMs\(ms, control\.signal\)/);
      expect(c, f).toMatch(/alEsperarLimite: \(ms\) => poner\(\(e\) => \(\{ \.\.\.e, esperaLimiteMs: ms \}\)\)/);
      expect(c, f).toMatch(/const pedirDetener = useCallback\(\(\) => \{\s*detener\.current = true;\s*corte\.current\?\.abort\(\);/);
      expect(c, f).toMatch(/montado\.current = false;\s*corte\.current\?\.abort\(\);/);
    }
  });
});

describe("hallazgo 4 · el foco tras un error en «Mi cuenta»", () => {
  it("el Alert del error y el del éxito son enfocables por código y un efecto les lleva el foco", () => {
    const c = fuente("src/app/(app)/cuenta/cuenta-panel.tsx");
    expect(c).toMatch(/<Alert ref=\{refAlerta\} tabIndex=\{-1\}/);
    expect(c).toMatch(/<Alert ref=\{refExito\} tabIndex=\{-1\} tono="exito"/);
    expect(c).toMatch(/const el = alerta \? refAlerta\.current : exito \? refExito\.current : null;[\s\S]*?el\.focus\(\{ preventScroll: true \}\);[\s\S]*?\}, \[alerta, exito\]\);/);
  });
});

describe("hallazgo 6 · rótulos del pie del menú en una línea", () => {
  const pie = () => {
    const h = renderToStaticMarkup(createElement(Sidebar, { perfil: { id: "p", email: "ana@ejemplo.test", nombre: "Ana Ríos", rol: "admin" }, abierto: false, onCerrar: () => {} }));
    return h.slice(h.indexOf("menu-fondo-pie"));
  };
  const etiquetaDe = (h: string, re: RegExp) => {
    const m = h.match(re);
    if (!m) throw new Error(`no está ${re}`);
    return m[0];
  };

  it("«Mi cuenta», «Cerrar sesión» y la versión llevan whitespace-nowrap; la fila se parte y la versión baja entera a la derecha", () => {
    const h = pie();
    expect(etiquetaDe(h, /<a [^>]*href="\/cuenta"[^>]*>/)).toContain("whitespace-nowrap");
    expect(etiquetaDe(h, /<button [^>]*>Cerrar sesión<\/button>/)).toContain("whitespace-nowrap");
    const version = etiquetaDe(h, /<a [^>]*href="\/acerca"[^>]*>/);
    expect(version).toContain("whitespace-nowrap");
    expect(version).toContain("ml-auto");
    expect(h).toMatch(/class="mt-2\.5 flex flex-wrap items-center justify-between/);
  });

  it("Usuarios: el enlace «Mi cuenta» de la fila propia no se parte en el celular", () => {
    expect(fuente("src/app/(app)/usuarios/usuarios-panel.tsx")).toMatch(/<EnlaceBoton href="\/cuenta" variante="fantasma" tamano="sm" className="whitespace-nowrap"/);
  });
});
