import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CabeceraInicio } from "@/components/inicio/cabecera-inicio";
import { saludoDelDia } from "@/lib/inicio/saludo";

/**
 * UX 8 · cabecera de Inicio (§3.1, §3.2 y §5; regla 1). Componente presentacional pintado en el servidor. «Entraste como …» se queda en letra
 * chica (Javier, 2026-12-13).
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const ID = "7f3c2a10-0000-4000-8000-000000000001";
const AHORA = new Date("2026-12-13T15:00:00Z");
const pinta = (p: Parameters<typeof CabeceraInicio>[0]) => renderToStaticMarkup(createElement(CabeceraInicio, p));

describe("CabeceraInicio", () => {
  it("con «Javier Pérez»: el `<h1>` con la frase del día y «Javier», nunca «Pérez»", () => {
    const h = pinta({ nombre: "Javier Pérez", perfilId: ID, ahora: AHORA, rol: "Administrador" });
    expect(h).toContain(`<h1 class="text-2xl font-semibold">${saludoDelDia({ perfilId: ID, nombre: "Javier Pérez", ahora: AHORA })}</h1>`);
    expect(h).toContain("Javier");
    expect(h).not.toContain("Pérez");
  });

  it("sin nombre (aunque el perfil tenga correo): la variante sin nombre, sin «@»", () => {
    const h = pinta({ nombre: "", perfilId: ID, ahora: AHORA, rol: "Comprador" });
    expect(h).not.toContain("@");
    expect(h).toContain(`<h1 class="text-2xl font-semibold">${saludoDelDia({ perfilId: ID, nombre: null, ahora: AHORA })}</h1>`);
  });

  it("«Entraste como …» en letra chica debajo del saludo; sin rol, no se pinta", () => {
    const h = pinta({ nombre: "Javier Pérez", perfilId: ID, ahora: AHORA, rol: "Administrador" });
    expect(h).toMatch(/<\/h1><p class="mt-1 text-xs text-tinta-suave">Entraste como <strong>Administrador<\/strong>\.<\/p>$/);
    expect(pinta({ nombre: "Javier", perfilId: ID, ahora: AHORA })).not.toContain("Entraste como");
  });

  it("estático: sin `\"use client\"`; la página la pinta con el nombre del perfil (no el correo), la fecha del servidor y el rol", () => {
    expect(fuente("src/components/inicio/cabecera-inicio.tsx")).not.toContain('"use client"');
    const p = fuente("src/app/(app)/page.tsx");
    expect(p).toContain("nombre={ok ? r.perfil.nombre : null}");
    expect(p).toContain("perfilId={ok ? r.perfil.id : \"\"}");
    expect(p).toContain("ahora={new Date()}");
    expect(p).toContain("rol={ok ? ETIQUETA_ROL[r.rol] : null}");
    expect(p).not.toMatch(/perfil\.email/);
    expect(p).not.toContain("Hola, {nombre}");
  });
});
