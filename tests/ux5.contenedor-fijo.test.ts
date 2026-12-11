import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ContenedorFijo } from "../src/components/ui/contenedor-fijo";
import { DataTable, type Columna } from "../src/components/ui/data-table";
import {
  MARGEN_FOCO_PX,
  MEDIA_ENCABEZADO_FIJO,
  OPCIONES_DESPLAZAMIENTO_FOCO,
  ajusteVentanaParaEncabezado,
  desplazamientoEje,
  modoDesplazamientoFoco,
  paddingContenedorFijo,
} from "../src/components/ui/use-contenedor-fijo";

/**
 * UX 5 *(QA)*: `useContenedorFijo` (ficha §3.1.1, decisión 440). El alto del encabezado y del pie cambia con los datos, así que el
 * `scroll-padding` se mide; y Chromium no desplaza al enfocar algo que ya se ve en parte, así que se desplaza a mano. Entorno Node sin
 * DOM: se prueban las funciones puras y que el componente se pinta en el servidor sin tocar `window`.
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");

describe("paddingContenedorFijo", () => {
  it("desde 768 px: encabezado, pie y columna fija medidos, redondeados hacia arriba y con el margen del contorno del foco", () => {
    // Casos medidos por QA: Matriz con códigos de tienda (163 px), pie del Registro partido (88 px), Por línea con IA (64 px) y pie (140 px).
    expect(paddingContenedorFijo({ encabezadoFijo: true, altoEncabezado: 162.4, altoPie: 0, anchoColumnaFija: 320 })).toEqual({
      scrollPaddingTop: `${163 + MARGEN_FOCO_PX}px`,
      scrollPaddingBottom: "0px",
      scrollPaddingLeft: `${320 + MARGEN_FOCO_PX}px`,
    });
    expect(paddingContenedorFijo({ encabezadoFijo: true, altoEncabezado: 64, altoPie: 140, anchoColumnaFija: 288 })).toEqual({
      scrollPaddingTop: "68px",
      scrollPaddingBottom: "144px",
      scrollPaddingLeft: "292px",
    });
    expect(paddingContenedorFijo({ encabezadoFijo: true, altoEncabezado: 37, altoPie: 88, anchoColumnaFija: 200 })).toEqual({
      scrollPaddingTop: "41px",
      scrollPaddingBottom: "92px",
      scrollPaddingLeft: "204px",
    });
  });

  it("por debajo de 768 px el encabezado y el pie no son fijos: arriba y abajo se borran (\"\") y la izquierda sigue", () => {
    expect(paddingContenedorFijo({ encabezadoFijo: false, altoEncabezado: 163, altoPie: 88, anchoColumnaFija: 120 })).toEqual({
      scrollPaddingTop: "",
      scrollPaddingBottom: "",
      scrollPaddingLeft: "124px",
    });
  });

  it("sin columna fija, sin pie o con medidas raras (negativas, NaN, infinitas): 0px", () => {
    expect(paddingContenedorFijo({ encabezadoFijo: true, altoEncabezado: Number.NaN, altoPie: -3, anchoColumnaFija: 0 })).toEqual({
      scrollPaddingTop: "0px",
      scrollPaddingBottom: "0px",
      scrollPaddingLeft: "0px",
    });
    expect(paddingContenedorFijo({ encabezadoFijo: true, altoEncabezado: Number.POSITIVE_INFINITY, altoPie: 0, anchoColumnaFija: 0 }).scrollPaddingTop).toBe("0px");
  });

  it("el margen cubre el contorno del foco (outline-2 con outline-offset-2) y la media es la de `md:` de Tailwind 4", () => {
    expect(MARGEN_FOCO_PX).toBe(4);
    expect(MEDIA_ENCABEZADO_FIJO).toBe("(min-width: 48rem)");
  });
});

describe("modoDesplazamientoFoco", () => {
  const base = { esContenedor: false, focoVisible: true, fijoVertical: false, fijoHorizontal: false };

  it("una celda del cuerpo con foco de teclado: scrollIntoView en las dos direcciones, con nearest (respeta el scroll-padding)", () => {
    expect(modoDesplazamientoFoco(base)).toBe("ambos");
    expect(OPCIONES_DESPLAZAMIENTO_FOCO).toEqual({ block: "nearest", inline: "nearest" });
  });

  it("el propio contenedor o un clic con el ratón (sin foco visible): nada", () => {
    expect(modoDesplazamientoFoco({ ...base, esContenedor: true })).toBe("ninguno");
    expect(modoDesplazamientoFoco({ ...base, focoVisible: false })).toBe("ninguno");
    expect(modoDesplazamientoFoco({ ...base, focoVisible: false, fijoHorizontal: true })).toBe("ninguno");
  });

  it("dentro de una celda fija: se repone el salto del navegador y se corrige solo el eje que no está fijo", () => {
    // Columna fija (Registro: el enlace de la compra; Por línea: «Agrup. marca»): solo en vertical.
    expect(modoDesplazamientoFoco({ ...base, fijoHorizontal: true })).toBe("vertical");
    // Encabezado o pie fijos (los botones de ordenar): solo en horizontal.
    expect(modoDesplazamientoFoco({ ...base, fijoVertical: true })).toBe("horizontal");
    // La esquina: quieta.
    expect(modoDesplazamientoFoco({ ...base, fijoVertical: true, fijoHorizontal: true })).toBe("quieto");
  });
});

describe("desplazamientoEje", () => {
  const vista = { inicio: 100, fin: 600 };
  const padding = { inicio: 167, fin: 92 };
  const el = (inicio: number, fin: number) => ({ inicio, fin });

  it("entero entre el padding del inicio y el del final: no se mueve", () => {
    expect(desplazamientoEje(el(300, 330), vista, padding)).toBe(0);
    expect(desplazamientoEje(el(267, 508), vista, padding)).toBe(0);
  });

  it("tapado (entero o en parte) por el encabezado: sube lo justo", () => {
    expect(desplazamientoEje(el(250, 280), vista, padding)).toBe(-17);
    expect(desplazamientoEje(el(120, 150), vista, padding)).toBe(-147);
  });

  it("tapado por el pie: baja lo justo", () => {
    expect(desplazamientoEje(el(490, 520), vista, padding)).toBe(12);
  });

  it("más grande que lo que queda a la vista: se alinea al inicio", () => {
    expect(desplazamientoEje(el(300, 900), vista, padding)).toBe(33);
  });

  it("en horizontal, con la columna fija de 288 px (Por línea, QA: 17-18 px bajo «Agrup. marca»): corre lo justo a la izquierda", () => {
    expect(desplazamientoEje(el(275, 300), { inicio: 0, fin: 1000 }, { inicio: 292, fin: 0 })).toBe(-17);
  });
});

describe("ajusteVentanaParaEncabezado (Cowork, planner paso 6: encabezado de la Matriz cortado arriba)", () => {
  const caso = (o: Partial<Parameters<typeof ajusteVentanaParaEncabezado>[0]>) =>
    ajusteVentanaParaEncabezado({ encabezadoFijo: true, cambioVertical: true, bordeSuperior: 0, altoEncabezado: 80, ...o });

  it("con el contenedor 64 px por encima de la ventana, al desplazar la tabla por dentro sube la página 64 px: títulos y Compañía enteros", () => {
    expect(caso({ bordeSuperior: -64 })).toBe(-64);
    expect(caso({ bordeSuperior: -63.4 })).toBe(-64);
  });

  it("con el contenedor ya entero (borde en 0 o más abajo) no mueve nada: nunca baja la página", () => {
    expect(caso({ bordeSuperior: 0 })).toBe(0);
    expect(caso({ bordeSuperior: 120 })).toBe(0);
  });

  it("sin cambio vertical dentro de la tabla (solo horizontal), por debajo de 768 px o con medidas raras, nada", () => {
    expect(caso({ bordeSuperior: -64, cambioVertical: false })).toBe(0);
    expect(caso({ bordeSuperior: -64, encabezadoFijo: false })).toBe(0);
    expect(caso({ bordeSuperior: Number.NaN })).toBe(0);
    expect(caso({ bordeSuperior: Number.NEGATIVE_INFINITY })).toBe(0);
  });

  it("QA 0.33.3: solo corrige un desfase de a lo más el alto del encabezado; más arriba (leyendo lo de abajo) no salta", () => {
    expect(caso({ bordeSuperior: -80 })).toBe(-80);
    expect(caso({ bordeSuperior: -81 })).toBe(0);
    expect(caso({ bordeSuperior: -400 })).toBe(0);
    expect(caso({ bordeSuperior: -10, altoEncabezado: 0 })).toBe(0);
    expect(caso({ bordeSuperior: -10, altoEncabezado: Number.NaN })).toBe(0);
  });

  it("el hook lo aplica en el evento scroll del contenedor, con la ventana y sin animación", () => {
    const src = fuente("src/components/ui/use-contenedor-fijo.ts");
    expect(src).toContain("const cambioVertical = contenedor.scrollTop !== posicion.current.y;");
    expect(src).toContain("ajusteVentanaParaEncabezado({ encabezadoFijo: media?.matches ?? true, cambioVertical, bordeSuperior: contenedor.getBoundingClientRect().top, altoEncabezado })");
    expect(src).toContain('contenedor.querySelector("thead")?.getBoundingClientRect().height ?? 0');
    expect(src).toContain('window.scrollBy({ top: dy, behavior: "instant" })');
    expect(src).toContain('contenedor.addEventListener("scroll", alDesplazar, { passive: true });');
  });
});

describe("dónde se usa", () => {
  it("se pinta en el servidor sin window ni ResizeObserver (los efectos no corren) y conserva clases y región", () => {
    expect(typeof globalThis.window).toBe("undefined");
    const h = renderToStaticMarkup(createElement(ContenedorFijo, { className: "a md:scroll-pt-12", etiqueta: "X" }, "hola"));
    expect(h).toBe('<div class="a md:scroll-pt-12" role="region" aria-label="X (desplazable)" tabindex="0">hola</div>');
  });

  it("DataTable con encabezadoFijo va dentro de ContenedorFijo; sin encabezado fijo no (DataTable sigue sin \"use client\")", () => {
    const src = fuente("src/components/ui/data-table.tsx");
    expect(src).not.toMatch(/^"use client"/);
    expect(src).toContain("<ContenedorFijo");
    expect(fuente("src/components/ui/contenedor-fijo.tsx")).toMatch(/^"use client";/);
    expect(fuente("src/components/ui/contenedor-fijo.tsx")).toContain("useContenedorFijo");
    type F = { id: string };
    const cols: Columna<F>[] = [{ clave: "a", titulo: "A", render: (f) => f.id, pie: "T" }];
    const fija = renderToStaticMarkup(createElement(DataTable<F>, { columnas: cols, filas: [{ id: "x" }], claveFila: (f) => f.id, encabezadoFijo: true, etiqueta: "E" }));
    expect(fija).toMatch(/^<div class="[^"]*md:scroll-pt-12 md:scroll-pb-20" role="region"/);
  });

  it("la Matriz y Por línea ponen ref y onFocus del hook en su contenedor fijo", () => {
    for (const ruta of ["src/app/(app)/planificacion/proyeccion/matriz-tab.tsx", "src/app/(app)/planificacion/proyeccion/tabla-filas.tsx"]) {
      const src = fuente(ruta);
      expect(src, ruta).toContain("const { ref: refFijo, onFocus: alEnfocarFijo } = useContenedorFijo<HTMLDivElement>();");
      expect(src, ruta).toContain("ref={refFijo}");
      expect(src, ruta).toContain("onFocus={alEnfocarFijo}");
    }
  });

  it("el hook se protege del servidor y de navegadores sin ResizeObserver ni matchMedia", () => {
    const src = fuente("src/components/ui/use-contenedor-fijo.ts");
    expect(src).toMatch(/^"use client";/);
    expect(src).toContain('typeof window === "undefined"');
    expect(src).toContain('typeof ResizeObserver === "function"');
    expect(src).toContain('typeof window.matchMedia === "function"');
    // Volver a observar un elemento ya observado dispara otra notificación: se lleva la cuenta.
    expect(src).toContain("observados.has(el)");
  });
});

describe("cabecera del celular", () => {
  it("no se encoge en páginas largas (h-14 con shrink-0 dentro de la columna flex)", () => {
    expect(fuente("src/components/layout/app-shell.tsx")).toMatch(/<header className="[^"]*\bh-14 shrink-0\b[^"]*lg:hidden"/);
  });
});
