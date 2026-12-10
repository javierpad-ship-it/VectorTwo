import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Capturas de Javier (2026-12-10, «Fechas del embarque 261002» en el iPhone): «Guardar las fechas» desactivado sin explicación visible y el
// campo de fecha saliéndose del recuadro. En 0.32.4 el aviso quedó escrito al pie; en 0.32.5 (UX 7b) el botón principal ya no queda muerto:
// sin vista previa vigente, pulsarlo la calcula y la trae a la vista, y pulsarlo otra vez aplica.
const dialogo = readFileSync("src/components/compras/agrupadores/dialogo-movimiento.tsx", "utf8");
const reprogramar = readFileSync("src/components/compras/agrupadores/dialogo-reprogramar-llegada.tsx", "utf8");
const mover = readFileSync("src/components/compras/dialogo-mover-llegada.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

describe("vista previa obligatoria: el botón principal nunca queda muerto con un cuerpo válido", () => {
  it("DialogoMovimiento: sin plan vigente el botón principal calcula la vista previa; con plan, aplica", () => {
    expect(dialogo).toContain("onClick={() => void (pidePrevia ? previsualizar() : aplicar())} disabled={accion.ocupado || cuerpo === null}");
    expect(dialogo).toContain("const pidePrevia = cuerpo !== null && planVigente === null && !previaOpcional;");
    // aplicar sigue exigiendo el plan vigente (huella) cuando la previa es obligatoria
    expect(dialogo).toContain("if (cuerpo === null || (planVigente === null && !previaOpcional)) return;");
  });
  it("el pie dice qué falta (la pista) o que primero sale la vista previa; nada se explica solo con `title`", () => {
    expect(dialogo).toContain("verás primero la vista previa; revísala y vuelve a pulsarlo para aplicar.");
    expect(dialogo).toContain("{cuerpo === null && pista ? (");
    for (const f of [dialogo, reprogramar, mover]) expect(f).not.toMatch(/title=\{[^}]*vista previa/);
  });
  it("la vista previa y el error se traen a la vista (en el celular quedan fuera de la pantalla)", () => {
    expect(dialogo).toContain('refPlan.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })');
    expect(dialogo).toContain('refError.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })');
  });
  it("Reprogramar llegada y Mover llegada siguen la misma regla", () => {
    expect(reprogramar).toContain("vigente === null ? previsualizar() : confirmar()");
    expect(mover).toContain("vigente === null ? revisar() : mover()");
  });
});

describe("fechas nativas en iPhone", () => {
  it("sin ancho mínimo propio y con aspecto nativo solo en Safari táctil", () => {
    expect(css).toMatch(/input\[type="date"\][\s\S]*?min-width: 0;/);
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\)[\s\S]*?appearance: none;/);
  });
});
