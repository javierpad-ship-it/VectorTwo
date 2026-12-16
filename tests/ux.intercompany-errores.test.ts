import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { camposRegla, DialogoRegla, TEXTO_SOLO_AMBITO } from "@/app/(app)/maestros/intercompany/dialogo-regla";
import { regla } from "./intercompany.pantalla.fixture";

/**
 * Arreglo prometido en UX 10 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §14, «Quedan abiertos» 1): en el diálogo de reglas de
 * Intercompany los errores de validación salían dentro del `<label>` (con `role="alert"`) y se leían dos veces. Ahora siguen el patrón del
 * kit: mensaje debajo del campo, fuera del `<label>`, con `aria-invalid` y `aria-describedby` en el control, y `ResumenErrores` tras un
 * intento fallido. La casilla del ámbito se nombra con su texto visible (el `aria-label` empieza con lo que se ve; WCAG 2.5.3).
 */
const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");

const pintar = (base: ReturnType<typeof regla>) =>
  renderToStaticMarkup(
    createElement(DialogoRegla, {
      modo: { tipo: "vigencia", base },
      marcas: [{ id: base.marca_id, nombre: base.marca }],
      nodos: [],
      reglas: [base],
      hoy: "2026-12",
      onGuardada: () => {},
      onCerrar: () => {},
    }),
  );

/** Los `<label>…</label>` del HTML. */
const labels = (h: string) => [...h.matchAll(/<label\b[\s\S]*?<\/label>/g)].map((m) => m[0]);

describe("Intercompany · errores del diálogo de reglas con el patrón del kit", () => {
  // Rango al revés: el error del máximo se muestra sin esperar al primer intento.
  const h = pintar(regla({ id: "r1", imi_min: 8, imi_max: 4 }));
  const MENSAJE = "El máximo no puede ser menor que el mínimo.";

  it("el mensaje va debajo del campo, fuera del `<label>`, y nunca con `role=\"alert\"`", () => {
    expect(h).toContain(MENSAJE);
    for (const l of labels(h)) expect(l).not.toContain(MENSAJE);
    expect(h).not.toContain('role="alert"');
  });

  it("el control lleva `aria-invalid` y `aria-describedby` apuntando al mensaje", () => {
    const idMensaje = new RegExp(`<span id="([^"]+)" class="[^"]*text-alerta[^"]*">${MENSAJE}</span>`).exec(h)?.[1];
    expect(idMensaje).toBeTruthy();
    const control = new RegExp(`<input[^>]*aria-describedby="${idMensaje}"[^>]*>`).exec(h)?.[0] ?? "";
    expect(control).toContain('aria-invalid="true"');
  });

  it("el `% directo` (dentro de un `div`) enlaza a mano su mensaje: la ayuda sin error, el error con él", () => {
    const sinError = pintar(regla({ id: "r2" }));
    const id = /<input[^>]*id="[^"]*-pct"[^>]*aria-describedby="([^"]+)"/.exec(sinError)?.[1];
    expect(id).toBeTruthy();
    expect(sinError).toMatch(new RegExp(`<span id="${id}" class="[^"]*">Parte de la demanda`));
    const conError = renderToStaticMarkup(
      createElement(DialogoRegla, {
        modo: { tipo: "editar", regla: regla({ id: "r3", pct_directo: 150 }) },
        marcas: [],
        nodos: [],
        reglas: [],
        hoy: "2026-12",
        onGuardada: () => {},
        onCerrar: () => {},
      }),
    );
    const idE = /<input[^>]*id="[^"]*-pct"[^>]*aria-invalid="true" aria-describedby="([^"]+)"/.exec(conError)?.[1];
    expect(idE).toBeTruthy();
    expect(conError).toContain(`<span id="${idE}" class="mt-1 block text-xs font-medium text-alerta">El porcentaje va de 0 a 100.</span>`);
  });

  it("cada campo del resumen apunta al `id` de su control, en el orden en que se ven", () => {
    expect(camposRegla("b", "nueva").map((c) => c.clave)).toEqual(["marcaId", "nodoId", "mes", "imiMin", "imiMax", "pct", "nota"]);
    expect(camposRegla("b", "vigencia").map((c) => c.clave)).toEqual(["mes", "imiMin", "imiMax", "pct", "nota"]);
    expect(camposRegla("b", "editar").map((c) => c.destino)).toEqual(["b-imiMin", "b-imiMax", "b-pct", "b-nota"]);
    const d = fuente("src/app/(app)/maestros/intercompany/dialogo-regla.tsx");
    expect(d).toContain("<ResumenErrores ref={refResumen} items={visibles(errores, campos)} />");
    expect(d).toMatch(/if \(!valida\) \{\s*fallo\(errores, campos\);\s*return;/);
    expect(d).not.toContain("campoError");
  });

  it("la casilla del ámbito se llama como su texto visible (WCAG 2.5.3, nombre en la etiqueta)", () => {
    const d = fuente("src/app/(app)/maestros/intercompany/dialogo-regla.tsx");
    expect(d).toContain("<Checkbox checked={soloAmbito} onChange={setSoloAmbito} label={TEXTO_SOLO_AMBITO} />\n              {TEXTO_SOLO_AMBITO}");
    expect(TEXTO_SOLO_AMBITO.startsWith("Solo hombre formal")).toBe(true);
  });
});
