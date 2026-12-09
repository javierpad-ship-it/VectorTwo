import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  Ayuda,
  CLASE_RECUADRO_AYUDA,
  etiquetaAyuda,
  MARGEN_AYUDA,
  posicionAyuda,
  SEPARACION_AYUDA,
  soportaPopover,
} from "@/components/ui/ayuda";
import { BarraViajeActiva, TEXTO_AYUDA_VIAJE_ACTIVO } from "@/components/compras/agrupadores/barra-viaje-activo";

/**
 * UX 5 · T3: el componente `Ayuda` del kit y su primer uso, el «?» del viaje activo del Registro (ficha `docs/modulos/ux4-kit-y-accesibilidad.md`
 * §3.6, R-4 y R-11 del viaje activo; decisión 445). Render de servidor sin DOM y funciones puras.
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const ayuda = (props: Omit<Parameters<typeof Ayuda>[0], "children">, texto?: string) =>
  html(createElement(Ayuda as (p: Omit<Parameters<typeof Ayuda>[0], "children">) => ReactNode, props, texto));

const ARCHIVO_AYUDA = "src/components/ui/ayuda.tsx";
const ARCHIVO_BARRA = "src/components/compras/agrupadores/barra-viaje-activo.tsx";
const TEXTO = "Las listas muestran solo este viaje.";

/** Atributos del primer elemento `<etiqueta …>` del HTML. */
function atributos(h: string, etiqueta: string): Record<string, string> {
  const m = h.match(new RegExp(`<${etiqueta}\\s([^>]*)>`));
  if (!m) throw new Error(`sin <${etiqueta}>`);
  return Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k.toLowerCase(), v.replace(/&amp;/g, "&")]));
}

describe("R-4 · Ayuda: el «?»", () => {
  const h = ayuda({ titulo: "Viaje activo" }, TEXTO);
  const boton = atributos(h, "button");
  const recuadro = atributos(h, "div");

  it("botón con `aria-label` «Qué es: Viaje activo», `aria-expanded=false`, y `aria-controls` y `popovertarget` iguales al `id` del recuadro", () => {
    expect(boton.type).toBe("button");
    expect(boton["aria-label"]).toBe("Qué es: Viaje activo");
    expect(etiquetaAyuda("Viaje activo")).toBe("Qué es: Viaje activo");
    expect(boton["aria-expanded"]).toBe("false");
    expect(recuadro.id).toBeTruthy();
    expect(boton["aria-controls"]).toBe(recuadro.id);
    expect(boton.popovertarget).toBe(recuadro.id);
  });

  it("el botón muestra «?» con `cursor-help`, 20 px y 44 px en táctil", () => {
    expect(h).toMatch(/<button [^>]*>\?<\/button>/);
    for (const c of ["cursor-help", "h-5", "w-5", "rounded-full", "tactil:h-11", "tactil:w-11", "focus-visible:outline-marca"]) expect(boton.class.split(" "), c).toContain(c);
  });

  it("recuadro con `popover=\"auto\"`, oculto (`hidden`) e `invisible` hasta colocarse, con el título y el texto, inmediatamente después del botón", () => {
    expect(h.startsWith("<button ")).toBe(true);
    expect(h).toMatch(/<\/button><div [^>]*popover="auto"/);
    expect(recuadro.popover).toBe("auto");
    const clases = recuadro.class.split(" ");
    for (const c of ["hidden", "[&:popover-open]:block", "data-[abierta]:block", "invisible", "m-0", "inset-auto", "w-max", "bg-superficie", "shadow-lg"]) {
      expect(clases, c).toContain(c);
    }
    expect(h).toMatch(/<p class="font-medium">Viaje activo<\/p><div[^>]*>Las listas muestran solo este viaje\.<\/div><\/div>$/);
    // Nace sin abrirse a mano ni posición.
    expect(recuadro["data-abierta"]).toBeUndefined();
    expect(recuadro.style).toBeUndefined();
  });

  it("ningún `title` en el HTML del componente (solo clic o toque)", () => {
    expect(h).not.toMatch(/\stitle=/);
    expect(ayuda({ titulo: "Saldo", disparador: "Saldo por comprar" }, TEXTO)).not.toMatch(/\stitle=/);
  });

  it("`etiqueta` reemplaza el nombre por defecto del «?»", () => {
    expect(atributos(ayuda({ titulo: "IMI", etiqueta: "Qué es el IMI" }), "button")["aria-label"]).toBe("Qué es el IMI");
  });

  it("sin `children`, solo el título", () => {
    expect(ayuda({ titulo: "Saldo por comprar (debe llegar)" })).toMatch(/<p class="font-medium">Saldo por comprar \(debe llegar\)<\/p><\/div>$/);
  });

  it("`className` se suma a las clases del botón", () => {
    expect(atributos(ayuda({ titulo: "X", className: "shrink-0" }), "button").class.split(" ")).toContain("shrink-0");
  });

  it("dos `Ayuda` sin `id` no comparten el del recuadro (`useId`)", () => {
    const doble = html(createElement("div", null, createElement(Ayuda, { titulo: "A" }), createElement(Ayuda, { titulo: "B" })));
    const ids = [...doble.matchAll(/<div id="([^"]+)" popover="auto"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe("R-4 · Ayuda con `id`", () => {
  it("con `id=\"x\"`, el recuadro lleva `id=\"x\"` y el botón `aria-controls=\"x\"` y `popovertarget=\"x\"`", () => {
    const h = ayuda({ titulo: "Viaje activo", id: "x" }, TEXTO);
    expect(atributos(h, "div").id).toBe("x");
    const boton = atributos(h, "button");
    expect(boton["aria-controls"]).toBe("x");
    expect(boton.popovertarget).toBe("x");
  });
});

describe("R-4 · Ayuda con `disparador`", () => {
  const h = ayuda({ titulo: "Saldo por comprar (debe llegar)", disparador: createElement("span", null, "Saldo por comprar") }, "Lo que falta comprar.");
  const boton = atributos(h, "button");

  it("el botón muestra el rótulo, sin `aria-label` (su nombre es el texto visible), con subrayado punteado y `cursor-help`", () => {
    expect(h).toMatch(/<button [^>]*><span>Saldo por comprar<\/span><\/button>/);
    expect(boton["aria-label"]).toBeUndefined();
    for (const c of ["underline", "decoration-dotted", "cursor-help", "block", "w-full", "text-left", "tactil:min-h-11"]) expect(boton.class.split(" "), c).toContain(c);
    expect(boton.class).not.toContain("rounded-full");
  });

  it("conserva `aria-expanded`, `aria-controls` y `popovertarget`; el título del recuadro es el rótulo completo", () => {
    const recuadro = atributos(h, "div");
    expect(boton["aria-expanded"]).toBe("false");
    expect(boton["aria-controls"]).toBe(recuadro.id);
    expect(boton.popovertarget).toBe(recuadro.id);
    expect(h).toContain('<p class="font-medium">Saldo por comprar (debe llegar)</p>');
  });

  it("`etiqueta` no pone `aria-label` cuando hay `disparador` (WCAG 2.5.3)", () => {
    expect(atributos(ayuda({ titulo: "S", disparador: "Saldo", etiqueta: "Qué es el saldo" }), "button")["aria-label"]).toBeUndefined();
  });
});

describe("R-4 · Ayuda: estática del archivo", () => {
  const codigo = fuente(ARCHIVO_AYUDA);
  const sinNotas = sinComentarios(codigo);

  it('es "use client" y no usa `dangerouslySetInnerHTML` ni `querySelector`', () => {
    expect(codigo.startsWith('"use client";')).toBe(true);
    expect(codigo).not.toContain("dangerouslySetInnerHTML");
    expect(codigo).not.toContain("querySelector");
    expect(codigo).not.toContain("getElementById");
  });

  it("el recuadro y el botón se leen por referencia (`useRef`), y el `id` por defecto sale de `useId`", () => {
    expect(sinNotas).toMatch(/recuadroRef = useRef<HTMLDivElement>\(null\)/);
    expect(sinNotas).toMatch(/botonRef = useRef<HTMLButtonElement>\(null\)/);
    expect(sinNotas).toMatch(/const idRecuadro = id \?\? generado/);
    expect(sinNotas).toMatch(/const generado = useId\(\)/);
  });

  it("el listener de `scroll` va en `document` con `capture: true`, y también se cierra al cambiar el tamaño", () => {
    expect(sinNotas).toMatch(/document\.addEventListener\("scroll", cerrar, \{ capture: true/);
    expect(sinNotas).toMatch(/document\.removeEventListener\("scroll", cerrar, \{ capture: true \}\)/);
    expect(sinNotas).toMatch(/window\.addEventListener\("resize", cerrar\)/);
    // Solo mientras está abierto.
    expect(sinNotas).toMatch(/if \(!abierta \|\| enLinea\) return;/);
  });

  it("la posición se calcula en `toggle` (no en `beforetoggle`) y el estado accesible se sincroniza ahí", () => {
    expect(sinNotas).toMatch(/onToggle=\{alCambiar\}/);
    expect(sinNotas).not.toMatch(/onBeforeToggle|beforetoggle/i);
    const manejador = sinNotas.slice(sinNotas.indexOf("const alCambiar"), sinNotas.indexOf("const alPulsar"));
    expect(manejador).toContain('e.newState !== "open"');
    expect(manejador).toContain("posicionAyuda(");
    expect(manejador).toContain("getBoundingClientRect()");
    expect(manejador).toContain("setAbierta(true)");
  });

  it("no abre al pasar el ratón: sin `onMouseEnter`, `onPointerEnter` ni `onFocus`", () => {
    expect(sinNotas).not.toMatch(/onMouse|onPointer|onFocus|onHover/);
  });

  it("sin la API `popover`, el recuadro se abre en línea con `data-abierta` (el selector `:popover-open` no sirve en un navegador viejo)", () => {
    expect(CLASE_RECUADRO_AYUDA.split(" ")).toEqual(expect.arrayContaining(["hidden", "[&:popover-open]:block", "data-[abierta]:block"]));
    expect(sinNotas).toMatch(/if \(soportaPopover\(\)\) return;\s*setEnLinea\(true\);\s*setAbierta\(\(a\) => !a\);/);
    // En node no hay `HTMLElement`: no hay `popover`.
    expect(soportaPopover()).toBe(false);
  });

  it("QA E2a H1: el recuadro parte el texto aunque su celda lleve `whitespace-nowrap`, y no pasa del ancho ni del alto de la ventana", () => {
    const h = html(createElement("table", null, createElement("thead", null, createElement("tr", null, createElement("th", { className: "whitespace-nowrap font-mono" }, createElement(Ayuda, { titulo: "Plan vivo", disparador: createElement("span", null, "Plan vivo") }, TEXTO))))));
    const clases = atributos(h, "div").class.split(" ");
    for (const c of ["whitespace-normal", "wrap-break-word", "font-sans", "normal-nums", "max-w-[min(20rem,calc(100vw-1rem))]", "max-h-[calc(100vh-1rem)]", "overflow-y-auto"]) expect(clases, c).toContain(c);
  });
});

describe("R-4 · posicionAyuda", () => {
  const ventana = { ancho: 400, alto: 800 };
  const recuadro = { ancho: 200, alto: 100 };

  it("abajo del botón y alineado a su izquierda", () => {
    expect(posicionAyuda({ boton: { top: 100, bottom: 120, left: 50 }, recuadro, ventana })).toEqual({ top: 120 + SEPARACION_AYUDA, left: 50, lado: "abajo" });
  });

  it("arriba si abajo no cabe", () => {
    const p = posicionAyuda({ boton: { top: 700, bottom: 720, left: 50 }, recuadro, ventana });
    expect(p).toEqual({ top: 700 - SEPARACION_AYUDA - 100, left: 50, lado: "arriba" });
  });

  it("justo en el borde de abajo (con el margen) todavía cabe abajo", () => {
    const bottom = 800 - MARGEN_AYUDA - 100 - SEPARACION_AYUDA;
    expect(posicionAyuda({ boton: { top: bottom - 20, bottom, left: 50 }, recuadro, ventana }).lado).toBe("abajo");
    expect(posicionAyuda({ boton: { top: bottom - 19, bottom: bottom + 1, left: 50 }, recuadro, ventana }).lado).toBe("arriba");
  });

  it("si no cabe ni abajo ni arriba, va del lado con más sitio, sin pasar del margen de arriba", () => {
    const chica = { ancho: 400, alto: 150 };
    expect(posicionAyuda({ boton: { top: 40, bottom: 60, left: 10 }, recuadro, ventana: chica })).toMatchObject({ lado: "abajo", top: 64 });
    expect(posicionAyuda({ boton: { top: 90, bottom: 110, left: 10 }, recuadro, ventana: chica })).toMatchObject({ lado: "arriba", top: MARGEN_AYUDA });
  });

  it("se corre a la izquierda para no salirse por la derecha (8 px de margen)", () => {
    expect(posicionAyuda({ boton: { top: 100, bottom: 120, left: 300 }, recuadro, ventana }).left).toBe(400 - MARGEN_AYUDA - 200);
  });

  it("nunca a menos de 8 px del borde izquierdo", () => {
    expect(posicionAyuda({ boton: { top: 100, bottom: 120, left: 2 }, recuadro, ventana }).left).toBe(MARGEN_AYUDA);
  });

  it("un recuadro más ancho que la ventana queda en `left = 8`", () => {
    expect(MARGEN_AYUDA).toBe(8);
    expect(posicionAyuda({ boton: { top: 100, bottom: 120, left: 150 }, recuadro: { ancho: 500, alto: 100 }, ventana }).left).toBe(8);
  });
});

describe("R-11 · el viaje activo del Registro usa `Ayuda`", () => {
  const h = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {} }));

  it("el «?» es la `Ayuda` con el `id` del componente, y el selector conserva `aria-describedby` hacia el recuadro", () => {
    const recuadro = h.match(/<div id="([^"]+)" popover="auto"/);
    expect(recuadro).not.toBeNull();
    const id = recuadro![1];
    expect(id).toMatch(/^ayuda-viaje-activo-[\w-]+$/);
    expect(h).toMatch(new RegExp(`<button [^>]*popoverTarget="${id}" aria-controls="${id}" aria-expanded="false" aria-label="Qué es: Viaje activo"`, "i"));
    expect(h).toMatch(new RegExp(`<select [^>]*aria-describedby="${id}"`));
    expect(h).toContain('<p class="font-medium">Viaje activo</p>');
    expect(h).toContain(TEXTO_AYUDA_VIAJE_ACTIVO);
    // El «?» no encoge en la fila de la etiqueta.
    expect(atributos(h, "button").class.split(" ")).toContain("shrink-0");
  });

  it("estática: ya no hay `ayudaAbierta`, ni botón «?» propio, ni la fila `order-last` de la explicación", () => {
    const codigo = sinComentarios(fuente(ARCHIVO_BARRA));
    expect(codigo).toContain('import { Ayuda } from "@/components/ui/ayuda"');
    expect(codigo).toMatch(/<Ayuda id=\{idAyuda\} titulo="Viaje activo"/);
    expect(codigo).toContain("aria-describedby={describe}");
    expect(codigo).toContain("selector(idAyuda, idEtiqueta)");
    expect(codigo).not.toMatch(/ayudaAbierta|useState|<button/);
    expect(codigo).not.toMatch(/<p id=\{idAyuda\}/);
    expect(h).not.toContain("<p id=");
    expect(h).not.toMatch(/\stitle=/);
  });

  it("el error sigue fuera de la celda, a todo el ancho", () => {
    const conError = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {}, error: "No se pudo guardar." }));
    expect(conError).toMatch(/<\/select><\/div><div class="order-last col-span-full"><div[^>]*>[\s\S]*No se pudo guardar\./);
  });

  it("Viajes y embarques sigue con la franja (el párrafo a la vista, sin `Ayuda`)", () => {
    const franja = html(createElement(BarraViajeActiva, { valor: "todos", viajes: [], onCambiar: () => {} }));
    expect(franja).toContain('<p id="ayuda-viaje-activo"');
    expect(franja).toContain(TEXTO_AYUDA_VIAJE_ACTIVO);
    expect(franja).toMatch(/<select [^>]*aria-describedby="ayuda-viaje-activo"/);
    expect(franja).not.toContain("popover");
    expect(franja).not.toContain("<button");
  });
});
