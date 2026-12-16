import { afterEach, describe, expect, it, vi } from "vitest";
import { crearConfirmacionDiferida } from "@/lib/use-texto-diferido";

/**
 * En Chromium, `setTimeout`/`clearTimeout` llamados con un `this` que no es `window` lanzan «TypeError: Illegal invocation». Node no lo
 * hace, así que se imita con un temporizador que exige `this` vacío o global, como el del navegador.
 */
function comoNavegador<T extends (...a: never[]) => unknown>(real: T): T {
  return function (this: unknown, ...args: Parameters<T>) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    return real(...args);
  } as unknown as T;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("búsqueda con espera: el reloj por defecto funciona en el navegador", () => {
  it("programar, confirmar y descartar no llaman al temporizador con otro this", () => {
    vi.useFakeTimers();
    vi.stubGlobal("setTimeout", comoNavegador(setTimeout));
    vi.stubGlobal("clearTimeout", comoNavegador(clearTimeout));
    const confirmados: string[] = [];
    const d = crearConfirmacionDiferida("", 300);
    expect(() => d.programar("po", (v) => confirmados.push(v))).not.toThrow();
    expect(() => d.programar("polo", (v) => confirmados.push(v))).not.toThrow();
    vi.advanceTimersByTime(300);
    expect(confirmados).toEqual(["polo"]);
    d.programar("x", (v) => confirmados.push(v));
    expect(() => d.descartar()).not.toThrow();
    vi.advanceTimersByTime(300);
    expect(confirmados).toEqual(["polo"]);
  });
});
