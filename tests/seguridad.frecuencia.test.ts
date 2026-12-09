import { describe, expect, it, vi } from "vitest";
import { crearLimitadorFrecuencia, segundosDeEspera } from "@/lib/seguridad/frecuencia";
import { mensajeDemasiadasSolicitudesDeshacer, TOPE_DESHACER_POR_MINUTO, VENTANA_DESHACER_MS } from "@/lib/proyeccion/limite-deshacer";

/** Seguridad 07k E2b, H2: el limitador de frecuencia por clave (ventana deslizante en memoria) con un reloj de mentira. */

function conReloj(maximo: number, ventanaMs: number) {
  const reloj = { t: 1_000_000 };
  const lim = crearLimitadorFrecuencia({ maximo, ventanaMs, ahora: () => reloj.t });
  return { lim, reloj };
}

describe("crearLimitadorFrecuencia", () => {
  it("deja pasar hasta el máximo dentro de la ventana y rechaza el siguiente con la espera hasta que salga el más viejo", () => {
    const { lim, reloj } = conReloj(3, 1000);
    expect(lim.intentar("a")).toEqual({ permitido: true });
    reloj.t += 100;
    expect(lim.intentar("a")).toEqual({ permitido: true });
    reloj.t += 100;
    expect(lim.intentar("a")).toEqual({ permitido: true });
    reloj.t += 100;
    expect(lim.intentar("a")).toEqual({ permitido: false, reintentarEnMs: 700 });
  });

  it("la ventana es deslizante: al salir el más viejo cabe uno más, no todos", () => {
    const { lim, reloj } = conReloj(2, 1000);
    lim.intentar("a"); // t0
    reloj.t += 500;
    lim.intentar("a"); // t0 + 500
    reloj.t += 499;
    expect(lim.intentar("a").permitido).toBe(false);
    reloj.t += 1; // t0 + 1000: el primero ya salió (borde exclusivo)
    expect(lim.intentar("a").permitido).toBe(true);
    expect(lim.intentar("a")).toEqual({ permitido: false, reintentarEnMs: 500 });
  });

  it("las rechazadas no cuentan: insistir no alarga la espera", () => {
    const { lim, reloj } = conReloj(1, 1000);
    lim.intentar("a");
    for (let i = 0; i < 50; i++) {
      reloj.t += 10;
      expect(lim.intentar("a").permitido).toBe(false);
    }
    reloj.t = 1_000_000 + 1000;
    expect(lim.intentar("a").permitido).toBe(true);
  });

  it("cada clave lleva su cuenta", () => {
    const { lim } = conReloj(2, 1000);
    lim.intentar("a");
    lim.intentar("a");
    expect(lim.intentar("a").permitido).toBe(false);
    expect(lim.intentar("b").permitido).toBe(true);
    expect(lim.intentar("b").permitido).toBe(true);
    expect(lim.intentar("b").permitido).toBe(false);
    expect(lim.claves).toBe(2);
  });

  it("poda: las claves sin solicitudes en la ventana se borran solas una vez por ventana, y podar() las borra a pedido", () => {
    const { lim, reloj } = conReloj(5, 1000);
    for (let i = 0; i < 100; i++) lim.intentar(`perfil-${i}`);
    expect(lim.claves).toBe(100);
    reloj.t += 999;
    lim.intentar("otro");
    expect(lim.claves).toBe(101); // ninguna salió todavía de la ventana
    reloj.t += 1; // la ventana de las 100 terminó; la poda automática corre al cumplirse una ventana desde la anterior
    lim.intentar("otro");
    expect(lim.claves).toBe(1);
    reloj.t += 1000;
    lim.podar();
    expect(lim.claves).toBe(0);
  });

  it("reiniciar() olvida todo", () => {
    const { lim } = conReloj(1, 1000);
    lim.intentar("a");
    expect(lim.intentar("a").permitido).toBe(false);
    lim.reiniciar();
    expect(lim.claves).toBe(0);
    expect(lim.intentar("a").permitido).toBe(true);
  });

  it("rechaza opciones sin sentido", () => {
    expect(() => crearLimitadorFrecuencia({ maximo: 0, ventanaMs: 1000 })).toThrow();
    expect(() => crearLimitadorFrecuencia({ maximo: 1.5, ventanaMs: 1000 })).toThrow();
    expect(() => crearLimitadorFrecuencia({ maximo: 1, ventanaMs: 0 })).toThrow();
  });

  it("el reloj por defecto es monótono: mira `performance.now()`, no la hora del sistema", () => {
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    try {
      const lim = crearLimitadorFrecuencia({ maximo: 1, ventanaMs: 1000 });
      expect(lim.intentar("a").permitido).toBe(true);
      vi.setSystemTime(new Date(Date.now() + 3_600_000));
      expect(lim.intentar("a").permitido).toBe(false);
      vi.advanceTimersByTime(1000);
      expect(lim.intentar("a").permitido).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("segundosDeEspera redondea hacia arriba y nunca da 0", () => {
    expect(segundosDeEspera(1)).toBe(1);
    expect(segundosDeEspera(1000)).toBe(1);
    expect(segundosDeEspera(1001)).toBe(2);
    expect(segundosDeEspera(0)).toBe(1);
  });
});

describe("tope del deshacer", () => {
  it("30 por minuto y una frase con la espera en segundos", () => {
    expect(TOPE_DESHACER_POR_MINUTO).toBe(30);
    expect(VENTANA_DESHACER_MS).toBe(60_000);
    expect(mensajeDemasiadasSolicitudesDeshacer(800)).toBe("Has hecho demasiadas solicitudes de deshacer en poco tiempo. Espera 1 segundo y vuelve a intentarlo.");
    expect(mensajeDemasiadasSolicitudesDeshacer(12_300)).toContain("Espera 13 segundos");
  });
});
