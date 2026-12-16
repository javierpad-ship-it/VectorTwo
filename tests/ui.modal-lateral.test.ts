import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLASE_LATERAL, Modal } from "@/components/ui/modal";

/**
 * Ficha 08l, §4.6 (decisión 521): variante `lateral` del `Modal`, aditiva. El `<dialog>` nativo, el título con `aria-labelledby`, la X, el
 * cuerpo y el pie no cambian; sin la prop, el marcado es el de siempre (también con `pantallaCompleta`, de la 08k).
 */

type PropsModal = Parameters<typeof Modal>[0];
const pinta = (props: Partial<Omit<PropsModal, "children">>) =>
  renderToStaticMarkup(
    createElement(Modal, { titulo: "Título", descripcion: "Descripción", onCerrar: () => {}, pie: createElement("span", null, "pie"), ...props } as PropsModal, createElement("p", null, "cuerpo")),
  );

const claseDialogo = (h: string) => /<dialog[^>]*class="([^"]*)"/.exec(h)?.[1] ?? "";
const claseMarco = (h: string) => /<dialog[^>]*><div class="([^"]*)"/.exec(h)?.[1] ?? "";

const CLASE_DE_SIEMPRE = "m-auto w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-xl border border-borde bg-superficie p-0 text-tinta shadow-xl backdrop:bg-black/40";

describe("Modal · sin `lateral` el marcado no cambia", () => {
  it("el diálogo centrado de siempre, con su ancho y el alto máximo del 90 %", () => {
    const h = pinta({});
    expect(claseDialogo(h)).toBe(CLASE_DE_SIEMPRE);
    expect(claseMarco(h)).toBe("flex max-h-[90vh] flex-col");
  });

  it("`pantallaCompleta` (08k) sigue igual", () => {
    const h = pinta({ pantallaCompleta: true, ancho: "max-w-2xl" });
    expect(claseDialogo(h)).toBe(
      "m-auto w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-xl border border-borde bg-superficie p-0 text-tinta shadow-xl backdrop:bg-black/40 max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none max-sm:border-0",
    );
    expect(claseMarco(h)).toBe("flex max-h-[90vh] flex-col max-sm:h-full max-sm:max-h-none");
  });
});

describe("Modal · `lateral`", () => {
  const h = pinta({ lateral: true, ancho: "max-w-sm", pantallaCompleta: true });

  it("panel pegado a la derecha, de alto completo: toda la pantalla en el celular, 60 % en escritorio", () => {
    expect(claseDialogo(h)).toBe(CLASE_LATERAL);
    const clases = CLASE_LATERAL.split(" ");
    for (const c of ["ml-auto", "mr-0", "my-0", "h-dvh", "max-h-none", "w-full", "max-w-none", "lg:w-[60%]"]) expect(clases).toContain(c);
    // `ancho` y `pantallaCompleta` no aplican al lateral.
    expect(claseDialogo(h)).not.toContain("max-w-sm");
    expect(claseDialogo(h)).not.toContain("max-sm:");
    expect(claseDialogo(h)).not.toContain("rounded-xl");
    expect(claseMarco(h)).toBe("flex h-full flex-col");
  });

  it("es el mismo `<dialog>`: título con aria-labelledby, descripción, X «Cerrar», cuerpo y pie", () => {
    const id = /<dialog aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/.exec(h);
    expect(id).not.toBeNull();
    expect(h).toContain(`<h2 id="${id?.[1]}" class="text-base font-semibold text-tinta">Título</h2>`);
    expect(h).toContain(`<p id="${id?.[2]}" class="mt-0.5 text-sm text-tinta-suave">Descripción</p>`);
    expect(h).toContain('aria-label="Cerrar"');
    expect(h).toMatch(/<div data-modal-cuerpo="true" class="flex-1 overflow-y-auto px-5 py-4"><p>cuerpo<\/p><\/div>/);
    expect(h).toMatch(/<footer[^>]*><span>pie<\/span><\/footer>/);
  });

  it("el foco atrapado, Esc y el fondo siguen siendo los del `<dialog>` modal (showModal y onCancel, sin rama propia)", () => {
    const src = readFileSync(path.join(process.cwd(), "src/components/ui/modal.tsx"), "utf8");
    expect(src.match(/showModal\(\)/g)).toHaveLength(1);
    expect(src).not.toMatch(/lateral\s*\?[^:]*showModal/);
    expect(src).toMatch(/onCancel=\{\(e\) => \{/);
  });
});
