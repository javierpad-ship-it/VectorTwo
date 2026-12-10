import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Captura de Javier (2026-12-10, «Fechas del embarque» en el iPhone): «Guardar las fechas» desactivado sin explicación visible y el
// campo de fecha saliéndose del recuadro.
const dialogo = readFileSync("src/components/compras/agrupadores/dialogo-movimiento.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

describe("vista previa obligatoria: el aviso se ve sin ratón", () => {
  it("el pie dice que primero hay que mirar la vista previa", () => {
    expect(dialogo).toContain("Pulsa «Ver vista previa»: «{textoAplicar}» se activa después de revisarla.");
  });
  it("el aviso solo sale cuando falta la previa (no con previa opcional, ni mientras calcula, ni si ya hubo una)", () => {
    expect(dialogo).toMatch(/const faltaPrevia = cuerpo !== null && planVigente === null && guardado === null && !previaOpcional && !accion\.ocupado;/);
  });
});

describe("fechas nativas en iPhone", () => {
  it("sin ancho mínimo propio y con aspecto nativo solo en Safari táctil", () => {
    expect(css).toMatch(/input\[type="date"\][\s\S]*?min-width: 0;/);
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\)[\s\S]*?appearance: none;/);
  });
});
