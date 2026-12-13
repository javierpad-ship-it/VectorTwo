import { describe, expect, it } from "vitest";
import {
  BANCO_SALUDOS,
  bolsaDe,
  eleccionSaludo,
  fechaLima,
  fnv1a,
  franjaDe,
  horaLima,
  MARCA_NOMBRE,
  nombreDePila,
  saludoDelDia,
  semillaSaludo,
  type Franja,
} from "@/lib/inicio/saludo";

/**
 * UX 8 · saludo de Inicio (ficha `docs/modulos/ux8-saludo-de-inicio.md` §3.2 y §5; reglas 1 y 2). Puro, sin reloj: la hora llega como `Date`.
 */

const ID = "7f3c2a10-0000-4000-8000-000000000001";
const Z = (iso: string) => new Date(iso);

describe("nombreDePila (regla 1)", () => {
  it("solo el primer token, sin espacios de más; todo en mayúsculas pasa a «Javier»", () => {
    expect(nombreDePila("Javier Pérez")).toBe("Javier");
    expect(nombreDePila("  Javier   Pérez ")).toBe("Javier");
    expect(nombreDePila("JAVIER PÉREZ")).toBe("Javier");
    expect(nombreDePila("ÁNGEL")).toBe("Ángel");
  });

  it("nombre compuesto: basta el primero, tal cual", () => {
    expect(nombreDePila("María José Rojas")).toBe("María");
    expect(nombreDePila("McArthur")).toBe("McArthur");
  });

  it("vacío, solo espacios, null o un correo → null", () => {
    expect(nombreDePila("")).toBeNull();
    expect(nombreDePila("   ")).toBeNull();
    expect(nombreDePila(null)).toBeNull();
    expect(nombreDePila(undefined)).toBeNull();
    expect(nombreDePila("javier@lukers.pe")).toBeNull();
  });
});

describe("franja y fecha con la hora de Lima (regla 2)", () => {
  const casos: [string, number, Franja][] = [
    ["2026-12-13T10:00:00Z", 5, "manana"],
    ["2026-12-13T10:59:00Z", 5, "manana"],
    ["2026-12-13T16:59:00Z", 11, "manana"],
    ["2026-12-13T17:00:00Z", 12, "tarde"],
    ["2026-12-13T23:59:00Z", 18, "tarde"],
    ["2026-12-14T00:00:00Z", 19, "noche"],
    ["2026-12-13T05:00:00Z", 0, "noche"],
    ["2026-12-13T09:59:00Z", 4, "noche"],
  ];
  it.each(casos)("%s → %i h en Lima, %s", (iso, hora, franja) => {
    expect(horaLima(Z(iso))).toBe(hora);
    expect(franjaDe(Z(iso))).toBe(franja);
  });

  it("la fecha es la de Lima, no la UTC", () => {
    expect(fechaLima(Z("2026-12-14T03:00:00Z"))).toBe("2026-12-13");
    expect(fechaLima(Z("2026-12-14T05:00:00Z"))).toBe("2026-12-14");
    expect(semillaSaludo(ID, Z("2026-12-14T03:00:00Z"))).toBe(`${ID}|2026-12-13|noche`);
  });
});

describe("elección determinista", () => {
  it("FNV-1a de 32 bits (vectores conocidos)", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
    expect(fnv1a("foobar")).toBe(0xbf9cf968);
  });

  it("misma persona, mismo día y franja → la misma frase (aunque cambie la hora dentro de la franja)", () => {
    const a = saludoDelDia({ perfilId: ID, nombre: "Javier Pérez", ahora: Z("2026-12-13T14:00:00Z") });
    expect(saludoDelDia({ perfilId: ID, nombre: "Javier Pérez", ahora: Z("2026-12-13T14:00:00Z") })).toBe(a);
    expect(saludoDelDia({ perfilId: ID, nombre: "Javier Pérez", ahora: Z("2026-12-13T16:30:00Z") })).toBe(a);
    expect(eleccionSaludo(ID, Z("2026-12-13T10:30:00Z"))).toBe(eleccionSaludo(ID, Z("2026-12-13T16:59:00Z")));
  });

  it("la frase sale de la bolsa de su franja (las 4 de la franja + las 4 neutras)", () => {
    for (const [iso, franja] of [
      ["2026-12-13T12:00:00Z", "manana"],
      ["2026-12-13T20:00:00Z", "tarde"],
      ["2026-12-14T02:00:00Z", "noche"],
    ] as const) {
      expect(bolsaDe(franja)).toHaveLength(8);
      expect(bolsaDe(franja)).toContain(eleccionSaludo(ID, Z(iso)));
    }
  });

  it("otra fecha u otra franja recorre la bolsa; otro usuario puede ver otra frase", () => {
    const vistas = new Set<string>();
    for (let d = 0; d < 60; d++) vistas.add(eleccionSaludo(ID, new Date(Date.UTC(2026, 11, 1 + d, 15))).con);
    expect(vistas.size).toBeGreaterThanOrEqual(6);
    const usuarios = new Set<string>();
    for (let u = 0; u < 40; u++) usuarios.add(eleccionSaludo(`usuario-${u}`, Z("2026-12-13T15:00:00Z")).con);
    expect(usuarios.size).toBeGreaterThan(1);
  });
});

describe("el banco de frases", () => {
  it("≥ 12 frases, ≥ 4 por franja y ≥ 4 neutras", () => {
    const todas = Object.values(BANCO_SALUDOS).flat();
    expect(todas.length).toBeGreaterThanOrEqual(12);
    for (const f of ["manana", "tarde", "noche", "neutra"] as const) expect(BANCO_SALUDOS[f].length, f).toBeGreaterThanOrEqual(4);
  });

  it("cada variante con nombre lo lleva una sola vez; la variante sin nombre no lo lleva y no deja «, ,» ni espacios colgando", () => {
    for (const f of Object.values(BANCO_SALUDOS).flat()) {
      expect(f.con.split(MARCA_NOMBRE).length - 1, f.con).toBe(1);
      expect(f.sin, f.sin).not.toContain(MARCA_NOMBRE);
      expect(f.sin, f.sin).not.toMatch(/,\s*[,?.:]|\s[,?.:]|^\s|\s$|,$/);
    }
  });

  it("con nombre, solo el de pila; sin nombre, la variante sin nombre (jamás el apellido ni el correo)", () => {
    for (let h = 0; h < 24; h++) {
      const ahora = new Date(Date.UTC(2026, 11, 13, h));
      const con = saludoDelDia({ perfilId: ID, nombre: "Javier Pérez", ahora });
      expect(con).toContain("Javier");
      expect(con).not.toContain("Pérez");
      expect(con.match(/Javier/g)).toHaveLength(1);
      const sin = saludoDelDia({ perfilId: ID, nombre: "", ahora });
      expect(sin).toBe(eleccionSaludo(ID, ahora).sin);
      expect(sin).not.toMatch(/@|\{n\}|,\s*[,?.:]|\s$/);
    }
  });
});
