import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// `BotonQuitarFiltros` solo usa `useContext` (la barra en la que está, si está en una): fuera de un render se simula sin barra, como el
// «Quitar filtros» del estado vacío de una lista, que vive fuera de `BarraFiltros`. Las pruebas corren en Node, sin DOM: `document` se simula.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useContext: () => null }));

import { BotonQuitarFiltros, idCamposDeBarra } from "@/components/compras/barra-filtros";
import { ID_BARRA_COMPRAS } from "@/components/compras/barra-filtros-compras";
import { ID_BARRA_FLUJO } from "@/components/compras/barra-filtros-flujo";

/**
 * UX 3 · arreglo 6 de QA (tanda 3): el «Quitar filtros» del estado vacío de Huecos, del Flujo y del Registro desaparece al quitar; el foco
 * no puede caer al `body`: va al primer control de la fila de campos de la barra de esa pantalla, como el del pie de la barra (§4.4).
 */

afterEach(() => vi.unstubAllGlobals());

/** Un `document` con una sola fila de campos (`idCampos`) cuyo primer control registra el foco. */
function documentoCon(idCampos: string) {
  const foco = vi.fn();
  const buscar = vi.fn(() => ({ focus: foco }));
  vi.stubGlobal("document", { getElementById: (id: string) => (id === idCampos ? { id, querySelector: buscar, focus: vi.fn() } : null) });
  return { foco, buscar };
}

const pulsar = (props: Parameters<typeof BotonQuitarFiltros>[0]) => {
  const boton = BotonQuitarFiltros(props) as ReactElement<{ onClick: () => void; children: unknown }> | null;
  expect(boton).not.toBeNull();
  expect(boton!.props.children).toBe("Quitar filtros");
  boton!.props.onClick();
};

describe("«Quitar filtros» fuera de la barra (estado vacío)", () => {
  for (const idBarra of ["filtros-huecos", ID_BARRA_FLUJO, ID_BARRA_COMPRAS]) {
    it(`con idBarra="${idBarra}": quita y lleva el foco al primer control habilitado de «${idCamposDeBarra(idBarra)}»`, () => {
      const { foco, buscar } = documentoCon(idCamposDeBarra(idBarra));
      const onQuitar = vi.fn();
      pulsar({ hay: true, onQuitar, idBarra });
      expect(onQuitar).toHaveBeenCalledOnce();
      expect(buscar).toHaveBeenCalledWith(expect.stringContaining("select:not([disabled])"));
      expect(foco).toHaveBeenCalledOnce();
    });
  }

  it("sin `idBarra` y fuera de una barra no hay a dónde llevar el foco (lo que pasaba antes: caía al `body`)", () => {
    const { foco } = documentoCon(idCamposDeBarra("filtros-huecos"));
    pulsar({ hay: true, onQuitar: () => {} });
    expect(foco).not.toHaveBeenCalled();
  });

  it("`idFoco` sigue mandando sobre `idBarra`", () => {
    const { foco } = documentoCon(idCamposDeBarra("filtros-huecos"));
    const propio = vi.fn();
    vi.stubGlobal("document", { getElementById: (id: string) => (id === "otro" ? { focus: propio } : null) });
    pulsar({ hay: true, onQuitar: () => {}, idFoco: "otro", idBarra: "filtros-huecos" });
    expect(propio).toHaveBeenCalledOnce();
    expect(foco).not.toHaveBeenCalled();
  });

  it("los ids de las barras son los que usan sus pantallas", () => {
    expect(ID_BARRA_FLUJO).toBe("filtros-flujo");
    expect(ID_BARRA_COMPRAS).toBe("filtros-compras");
    expect(idCamposDeBarra("filtros-compras")).toBe("filtros-compras-campos");
  });
});
