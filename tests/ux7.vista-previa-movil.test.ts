import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoPie } from "../src/components/ui/aviso-pie";

// Capturas de Javier (2026-12-10, «Fechas del embarque 261002» en el iPhone): «Guardar las fechas» desactivado sin explicación visible y el
// campo de fecha saliéndose del recuadro. 0.32.4 escribió el aviso al pie; 0.32.5 hizo que el botón principal calcule la vista previa; 0.32.6
// (pedido de Javier: «que me deje presionar el botón y me diga qué dato falta») lo deja pulsable siempre que no esté trabajando.
const dialogo = readFileSync("src/components/compras/agrupadores/dialogo-movimiento.tsx", "utf8");
const reprogramar = readFileSync("src/components/compras/agrupadores/dialogo-reprogramar-llegada.tsx", "utf8");
const mover = readFileSync("src/components/compras/dialogo-mover-llegada.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

describe("botón principal: siempre se puede pulsar y dice qué falta", () => {
  it("DialogoMovimiento: solo se desactiva mientras trabaja; con datos que faltan marca la falta; sin plan, calcula la vista previa", () => {
    expect(dialogo).toContain("<Button onClick={pulsarPrincipal} disabled={accion.ocupado}>");
    // 08m: además de marcar la falta, avisa al formulario (`onFalta`) para que lleve el foco al campo con el problema.
    expect(dialogo).toMatch(/function pulsarPrincipal\(\) \{\s+if \(cuerpo === null\) \{\s+setPidioConFalta\(true\);\s+onFalta\?\.\(\);\s+return;/);
    expect(dialogo).toContain("void (pidePrevia ? previsualizar() : aplicar());");
    // aplicar sigue exigiendo el plan vigente (huella) cuando la previa es obligatoria
    expect(dialogo).toContain("if (cuerpo === null || (planVigente === null && !previaOpcional)) return;");
    expect(dialogo).toContain("<AvisoPie texto={textoPie} falta={cuerpo === null && pidioConFalta} />");
  });
  it("los textos de los botones siguen la acción que corre (vista previa o aplicar), también con previa opcional", () => {
    expect(dialogo).toContain('{fase === "previa" ? "Calculando…" : "Ver vista previa"}');
    expect(dialogo).toContain('{fase === "aplicar" ? "Aplicando…" : fase === "previa" ? "Calculando…" : textoAplicar}');
  });
  it("Reprogramar llegada y Mover llegada siguen la misma regla, con la vista previa y el error traídos a la vista", () => {
    for (const [f, sigue] of [
      [reprogramar, "vigente === null ? previsualizar() : confirmar())} disabled={accion.ocupado}>"],
      [mover, "vigente === null ? revisar() : mover())} disabled={accion.ocupado}>"],
    ] as const) {
      expect(f).toContain(sigue);
      expect(f).toContain("falta={cuerpo === null && pidioConFalta}");
      expect(f).toContain("traerALaVista(refVista.current)");
      expect(f).toContain("traerALaVista(refError.current)");
      expect(f).not.toMatch(/title=\{[^}]*(vista previa|revisa)/);
    }
    expect(dialogo).toContain("traerALaVista(refPlan.current)");
    expect(dialogo).toContain("traerALaVista(refError.current)");
  });
  it("AvisoPie: gris al informar, rojo cuando pulsaste y falta un dato; nada si no hay texto", () => {
    expect(renderToStaticMarkup(createElement(AvisoPie, { texto: null }))).toBe("");
    const info = renderToStaticMarkup(createElement(AvisoPie, { texto: "Al pulsar…" }));
    expect(info).toContain("text-tinta-suave");
    expect(info).toContain('role="status"');
    const falta = renderToStaticMarkup(createElement(AvisoPie, { texto: "Escribe el motivo: reprogramar lo pide.", falta: true }));
    expect(falta).toContain("text-alerta");
    expect(falta).toContain("Escribe el motivo: reprogramar lo pide.");
  });
});

describe("fechas nativas en iPhone", () => {
  it("sin ancho mínimo propio y con aspecto nativo solo en Safari táctil, en @layer base", () => {
    expect(css).toMatch(/@layer base \{\s+input\[type="date"\][\s\S]*?min-width: 0;/);
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\)[\s\S]*?appearance: none;/);
  });
});

describe("vista previa del movimiento en el celular (Cowork, sección AP, 2026-12-11)", () => {
  it("bajo 768 px una lista con compra, unidades, línea y de → a; desde 768 px la tabla de siempre", async () => {
    const { VistaPreviaPlan } = await import("../src/components/compras/agrupadores/dialogo-movimiento");
    const { planCaso3 } = await import("./agrupadores.fixture");
    const h = renderToStaticMarkup(createElement(VistaPreviaPlan, { plan: planCaso3() }));
    const lista = h.match(/<ul class="[^"]*md:hidden"[^>]*aria-label="Movimientos">.*?<\/ul>/);
    expect(lista).not.toBeNull();
    for (const t of ["C-000101", "DENIM · ALFA", "nov-26 · Embarque 261101 · P 261101 → dic-26 · Embarque 261101 · P 261101", " u</span>"]) expect(lista![0], t).toContain(t);
    expect(h).toMatch(/<div class="hidden md:block"><div[^>]*>.*?<table/);
  });
});
