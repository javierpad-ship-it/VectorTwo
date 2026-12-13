import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANCLA_COBERTURA, LineaDescuadreVista } from "@/components/inicio/linea-descuadre";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { apiPantalla } from "./cobertura.pantalla.fixture";

/** UX 8 · línea de descuadre, marcado (§3.3 y §5; regla 5). */

const pinta = (datos: CoberturaApi | null, error: string | null = null, rol: Rol = "admin") =>
  renderToStaticMarkup(createElement(LineaDescuadreVista, { datos, error, rol }));

describe("LineaDescuadreVista", () => {
  it("cargando: el esqueleto de dos renglones (frase y desglose), oculto al lector, sin «%»", () => {
    const h = pinta(null);
    expect(h).toMatch(/^<div class="mt-2" aria-hidden="true"><div aria-hidden="true" class="[^"]*animate-pulse[^"]*h-5[^"]*"><\/div><div aria-hidden="true" class="[^"]*animate-pulse[^"]*h-4[^"]*"><\/div><\/div>$/);
    expect(h).not.toContain("%");
  });

  it("error: cadena vacía (el error lo muestra la sección)", () => {
    expect(pinta(null, "No se pudo leer el stock")).toBe("");
  });

  it("sin dato fiable: cadena vacía (sin corrida, sin proyección, comprador sin combinaciones)", () => {
    expect(pinta(apiPantalla({ extra: { estado: "sin_corrida" } }))).toBe("");
    expect(pinta(apiPantalla({ extra: { proyeccion: null } }))).toBe("");
    expect(pinta(apiPantalla(), null, "comprador")).toBe("");
  });

  it("con datos: la frase con la cifra y la palabra en negrita, el desglose y «Ver cobertura» a la sección", () => {
    const h = pinta(apiPantalla());
    expect(h).toContain('Tienes el <strong class="num">80%</strong> de tus líneas <strong>fuera de rangos aceptables</strong>');
    expect(h).toContain("2 con poco stock (IMI &lt; 2) · 2 con exceso (IMI &gt; 8), de 5 con IMI al cierre de dic-26");
    // UX 9 §4.5 y su QA: «Ver cobertura» abre la grilla filtrada en Quiebre y Exceso y aterriza en «Cobertura por línea» (el ancla, al final).
    expect(ANCLA_COBERTURA).toBe("#cobertura-por-linea");
    expect(h).toMatch(/<a class="relative [^"]*tactil:after:-inset-y-3\.5[^"]*" href="\/\?banda=quiebre%2Cexceso#cobertura-por-linea">Ver cobertura<\/a>/);
  });

  it("UX 9: como gerente, «Ver cobertura» lleva además `mio=0` («Todas», el universo de su porcentaje)", () => {
    const h = pinta(apiPantalla({ mias: ["a"] }), null, "gerente_compras");
    expect(h).toMatch(/<a class="relative [^"]*inline-block whitespace-nowrap[^"]*" href="\/\?banda=quiebre%2Cexceso&amp;mio=0#cobertura-por-linea">Ver cobertura<\/a>/);
  });

  it("con 0 real: «Ninguna de tus líneas está fuera de rangos aceptables» y el desglose en cero", () => {
    const h = pinta(apiPantalla({ mias: ["d"] }), null, "comprador");
    expect(h).toContain("Ninguna de tus líneas está fuera de rangos aceptables");
    expect(h).toContain("0 con poco stock (IMI &lt; 2) · 0 con exceso (IMI &gt; 8), de 1 con IMI al cierre de dic-26");
    expect(h).not.toContain("0%");
  });
});
