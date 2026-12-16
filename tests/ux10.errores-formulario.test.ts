import { createElement, Fragment, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { destinoDelFoco, idCampo, itemsResumen, itemsVisibles, tituloResumen, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, Input, LeyendaObligatorios, Select, TEXTO_OBLIGATORIOS } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { SelectorProveedor } from "@/components/proveedores/selector-proveedor";
import { camposLinea, destinoNodo } from "@/components/compras/vista-captura";
import { CampoViajeConAlta } from "@/components/compras/agrupadores/use-alta-viaje";

/**
 * UX 10 · A5 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.11.1, decisión 498): el patrón de errores de formulario del kit.
 * R11 (resumen y foco, puras), R11b (destino de la cascada de la línea) y el marcado de `ResumenErrores`, `Field` y `SelectorProveedor`.
 */
const html = (e: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(e);
const CAMPOS: CampoFormulario[] = [
  { clave: "proveedor", etiqueta: "Proveedor", destino: "f-proveedor" },
  { clave: "fecha", etiqueta: "Fecha de compra", destino: "f-fecha" },
  { clave: "lineas", etiqueta: "Líneas", destino: "f-lineas" },
];

describe("R11 · resumen de errores (puras)", () => {
  it("itemsResumen: los errores no vacíos en el orden de los campos; las claves desconocidas al final, sin destino", () => {
    const items = itemsResumen({ general: "Algo falló.", lineas: "Agrega al menos una línea.", proveedor: "Elige el proveedor o créalo.", fecha: "" }, CAMPOS);
    expect(items).toEqual([
      { clave: "proveedor", etiqueta: "Proveedor", mensaje: "Elige el proveedor o créalo.", destino: "f-proveedor" },
      { clave: "lineas", etiqueta: "Líneas", mensaje: "Agrega al menos una línea.", destino: "f-lineas" },
      { clave: "general", etiqueta: "", mensaje: "Algo falló.", destino: null },
    ]);
    expect(itemsResumen({}, CAMPOS)).toEqual([]);
    expect(itemsResumen({ fecha: undefined, proveedor: "   " }, CAMPOS)).toEqual([]);
  });

  it("tituloResumen", () => {
    expect(tituloResumen(1)).toBe("Hay 1 dato por corregir");
    expect(tituloResumen(3)).toBe("Hay 3 datos por corregir");
  });

  it("itemsVisibles: solo las claves de la foto que siguen fallando, con el mensaje vivo, sin sumar claves nuevas", () => {
    const foto = ["proveedor", "lineas"];
    const vivos = itemsResumen({ lineas: "Una compra admite hasta 50 líneas.", fecha: "Elige la fecha de compra." }, CAMPOS);
    expect(itemsVisibles(foto, vivos)).toEqual([{ clave: "lineas", etiqueta: "Líneas", mensaje: "Una compra admite hasta 50 líneas.", destino: "f-lineas" }]);
    expect(itemsVisibles([], vivos)).toEqual([]);
    expect(itemsVisibles(foto, [])).toEqual([]);
  });

  it("destinoDelFoco: un ítem con destino habilitado → ese destino; dos o más, sin destino o deshabilitado → «resumen»", () => {
    const todos = () => true;
    const uno = itemsResumen({ proveedor: "x" }, CAMPOS);
    expect(destinoDelFoco(uno, todos)).toBe("f-proveedor");
    expect(destinoDelFoco(itemsResumen({ proveedor: "x", fecha: "y" }, CAMPOS), todos)).toBe("resumen");
    expect(destinoDelFoco(itemsResumen({ general: "x" }, CAMPOS), todos)).toBe("resumen");
    expect(destinoDelFoco(uno, (id) => id !== "f-proveedor")).toBe("resumen");
    expect(destinoDelFoco([], todos)).toBe("resumen");
  });

  it("idCampo", () => {
    expect(idCampo("«r1»", "fecha")).toBe("«r1»-fecha");
  });
});

describe("R11b · destino del error de la cascada de la línea", () => {
  it("Género sin género; Mundo con género y sin mundo; Línea con mundo", () => {
    expect(destinoNodo({ genero: "", mundo: "" }, "b")).toBe("b-genero");
    expect(destinoNodo({ genero: "g", mundo: "" }, "b")).toBe("b-mundo");
    expect(destinoNodo({ genero: "g", mundo: "m" }, "b")).toBe("b-linea");
  });

  it("nunca un `Select` deshabilitado: Mundo solo con género y Línea solo con mundo (las reglas `disabled` del formulario)", () => {
    for (const genero of ["", "g"])
      for (const mundo of ["", "m"]) {
        if (genero === "" && mundo !== "") continue; // la cascada vacía el mundo al cambiar de género
        const d = destinoNodo({ genero, mundo }, "b");
        const deshabilitado = (d === "b-mundo" && genero === "") || (d === "b-linea" && mundo === "");
        expect(deshabilitado, `${genero}/${mundo}`).toBe(false);
      }
  });

  it("camposLinea: «Género, mundo y línea» primero, con el destino dinámico, y «Motivo» al final si se pide", () => {
    const c = camposLinea({ genero: "", mundo: "" }, "b", { conMotivo: true });
    expect(c[0]).toEqual({ clave: "nodo", etiqueta: "Género, mundo y línea", destino: "b-genero" });
    expect(c.find((x) => x.clave === "unidades")?.destino).toBe("b-unidades");
    expect(c.at(-1)).toEqual({ clave: "motivo", etiqueta: "Motivo", destino: "b-motivo" });
    expect(camposLinea({ genero: "g", mundo: "" }, "b")[0].destino).toBe("b-mundo");
    expect(camposLinea({ genero: "g", mundo: "" }, "b").some((x) => x.clave === "motivo")).toBe(false);
  });
});

describe("ResumenErrores", () => {
  const items = itemsResumen({ proveedor: "Elige el proveedor o créalo.", lineas: "Agrega al menos una línea.", general: "La compra no se pudo armar." }, CAMPOS);

  it("grupo con nombre enfocable por código, sin `role=\"alert\"`, con un enlace por dato y los ítems sin destino como texto", () => {
    const h = html(createElement(ResumenErrores, { items }));
    expect(h).toMatch(/^<div role="group" tabindex="-1" aria-labelledby="([^"]+)" class="[^"]*\boutline-none\b[^"]*">/);
    const idTitulo = /aria-labelledby="([^"]+)"/.exec(h)?.[1] ?? "";
    expect(h).toContain(`<p id="${idTitulo}" class="font-semibold">Hay 3 datos por corregir</p>`);
    expect(h).not.toContain('role="alert"');
    expect(h).toMatch(/<a href="#f-proveedor" class="[^"]*">Proveedor<\/a><span>: Elige el proveedor o créalo\.<\/span>/);
    expect(h).toMatch(/<a href="#f-lineas" class="[^"]*">Líneas<\/a><span>: Agrega al menos una línea\.<\/span>/);
    expect(h).toContain('<span class="font-medium">La compra no se pudo armar.</span>');
    expect(h).not.toContain('href="#null"');
    // El estilo del `Alert` de tono `alerta`.
    expect(h).toContain("border-alerta/30 bg-alerta-suave");
  });

  it("sin ítems no pinta nada", () => {
    expect(html(createElement(ResumenErrores, { items: [] }))).toBe("");
  });

  it("con un solo ítem, «Hay 1 dato por corregir»", () => {
    expect(html(createElement(ResumenErrores, { items: items.slice(0, 1) }))).toContain("Hay 1 dato por corregir");
  });
});

/** `Field` exige `children` en sus props: se pasa como tercer argumento de `createElement` (regla `react/no-children-prop`). */
const campo = (props: Omit<ComponentProps<typeof Field>, "children">, hijo: ReactElement) =>
  createElement(Field as (p: Omit<ComponentProps<typeof Field>, "children">) => ReactElement, props, hijo);

describe("Field obligatorio, con id y con error", () => {
  it("el control lleva `id`, `aria-required`, `aria-invalid` y `aria-describedby` al mensaje; el «*» va aparte y `aria-hidden`", () => {
    const h = html(campo({ label: "Fecha de compra", obligatorio: true, id: "f-fecha", error: "Elige la fecha de compra." }, createElement(Input, { type: "date" })));
    expect(h).toContain('Fecha de compra<span aria-hidden="true" class="ml-0.5 text-alerta">*</span>');
    const input = /<input [^>]*>/.exec(h)?.[0] ?? "";
    expect(input).toContain('id="f-fecha"');
    expect(input).toContain('aria-required="true"');
    expect(input).toContain('aria-invalid="true"');
    const describe = /aria-describedby="([^"]+)"/.exec(input)?.[1] ?? "";
    expect(h).toContain(`<span id="${describe}" class="mt-1 block text-xs font-medium text-alerta">Elige la fecha de compra.</span>`);
    // El borde rojo con `aria-invalid` es del kit.
    expect(input).toContain("aria-invalid:border-alerta");
  });

  it("sin `obligatorio` no hay «*» ni `aria-required`; un `id` propio del control no se pisa", () => {
    const h = html(campo({ label: "Moneda", id: "f-moneda" }, createElement(Select, { id: "propio" })));
    expect(h).not.toContain("aria-required");
    expect(h).not.toContain(">*<");
    expect(h).toContain('id="propio"');
    expect(h).not.toContain('id="f-moneda"');
  });

  it("QA H1: el mensaje de error queda fuera del `<label>` (no entra en el nombre accesible); el control sigue dentro", () => {
    const h = html(campo({ label: "Nombre", obligatorio: true, error: "Escribe el nombre del proveedor." }, createElement(Input, {})));
    const label = /<label[^>]*>([\s\S]*?)<\/label>/.exec(h)?.[1] ?? "";
    expect(label).toContain("Nombre");
    expect(label).toMatch(/<input [^>]*>/);
    expect(label).not.toContain("Escribe el nombre del proveedor.");
    const describe = /aria-describedby="([^"]+)"/.exec(label)?.[1] ?? "";
    expect(h).toContain(`</label><span id="${describe}" class="mt-1 block text-xs font-medium text-alerta">Escribe el nombre del proveedor.</span>`);
  });

  it("QA H1: la ayuda también queda fuera del `<label>` y el control la enlaza por `aria-describedby`; con error, solo el mensaje", () => {
    const h = html(campo({ label: "Unidades", hint: "Múltiplo de la caja." }, createElement(Input, {})));
    const label = /<label[^>]*>([\s\S]*?)<\/label>/.exec(h)?.[1] ?? "";
    expect(label).not.toContain("Múltiplo de la caja.");
    const describe = /aria-describedby="([^"]+)"/.exec(label)?.[1] ?? "";
    expect(describe).not.toBe("");
    expect(h).toContain(`</label><span id="${describe}" class="mt-1 block text-xs text-tinta-suave">Múltiplo de la caja.</span>`);
    expect(h).not.toContain('aria-invalid="');
    const conError = html(campo({ label: "Unidades", hint: "Múltiplo de la caja.", error: "Pon las unidades." }, createElement(Input, {})));
    expect(conError).not.toContain("Múltiplo de la caja.");
    expect((/aria-describedby="([^"]+)"/.exec(conError)?.[1] ?? "").split(" ")).toHaveLength(1);
  });

  it("QA H1: un control dentro de un fragmento también recibe el enlace a la ayuda", () => {
    const h = html(campo({ label: "Nota", hint: "0 / 300" }, createElement("span", null, createElement(Input, {}))));
    expect(h).not.toContain("aria-describedby");
    // Como `campoError` de la regla de intercompany: `<>{control}{mensaje}</>`.
    const conFragmento = html(campo({ label: "Nota", hint: "0 / 300" }, createElement(Fragment, null, createElement(Input, {}), createElement("span", null, "x"))));
    expect(/aria-describedby="([^"]+)"/.exec(conFragmento)?.[1]).toBeTruthy();
  });

  it("LeyendaObligatorios", () => {
    expect(TEXTO_OBLIGATORIOS).toBe("Los campos con * son obligatorios.");
    expect(html(createElement(LeyendaObligatorios))).toBe('<p class="text-xs text-tinta-suave">Los campos con * son obligatorios.</p>');
  });
});

describe("SelectorProveedor con error y obligatorio", () => {
  it("su `<input>` lleva `id`, `aria-required`, `aria-invalid`, `aria-describedby` al mensaje y el borde rojo del kit", () => {
    const h = html(createElement(SelectorProveedor, { etiqueta: "Proveedor", obligatorio: true, id: "f-proveedor", error: "Elige el proveedor o créalo.", proveedores: [], valor: null, onElegir: () => {} }));
    expect(h).toContain('Proveedor<span aria-hidden="true" class="ml-0.5 text-alerta">*</span>');
    const input = /<input [^>]*>/.exec(h)?.[0] ?? "";
    expect(input).toContain('id="f-proveedor"');
    expect(input).toContain('aria-required="true"');
    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain("aria-invalid:border-alerta");
    const describe = /aria-describedby="([^"]+)"/.exec(input)?.[1] ?? "";
    expect(h).toContain(`<p id="${describe}" class="text-xs font-medium text-alerta">Elige el proveedor o créalo.</p>`);
  });

  it("sin error ni obligatorio, nada de eso", () => {
    const h = html(createElement(SelectorProveedor, { proveedores: [], valor: null, onElegir: () => {} }));
    expect(h).not.toContain('aria-invalid="true"');
    expect(h).not.toContain("aria-required");
    expect(h).not.toContain("aria-describedby");
  });
});

describe("CampoViajeConAlta (QA H4)", () => {
  const viaje = (props: { error?: string; aviso?: string | null; hint?: string }) =>
    html(
      createElement(CampoViajeConAlta as (p: Omit<ComponentProps<typeof CampoViajeConAlta>, "children">) => ReactElement, { label: "Viaje", aviso: props.aviso ?? null, hint: props.hint, error: props.error, onNuevo: () => {} }, createElement(Select, { id: "f-viaje" })),
    );

  it("con error: el mensaje se pinta bajo la fila y el `<select>` lleva `aria-invalid` y `aria-describedby` a él", () => {
    const h = viaje({ error: "Elige un viaje abierto.", hint: "Los viajes cerrados aparecen al final." });
    const select = /<select [^>]*>/.exec(h)?.[0] ?? "";
    expect(select).toContain('aria-invalid="true"');
    const describe = /aria-describedby="([^"]+)"/.exec(select)?.[1] ?? "";
    expect(h).toContain(`<p id="${describe}" class="mt-1 text-xs font-medium text-alerta">Elige un viaje abierto.</p>`);
    expect(h).not.toContain("Los viajes cerrados aparecen al final.");
  });

  it("sin error: la pista queda enlazada y no hay `aria-invalid`", () => {
    const h = viaje({ hint: "Los viajes cerrados aparecen al final." });
    const select = /<select [^>]*>/.exec(h)?.[0] ?? "";
    expect(select).not.toContain('aria-invalid="');
    const describe = /aria-describedby="([^"]+)"/.exec(select)?.[1] ?? "";
    expect(h).toContain(`<p id="${describe}" class="mt-1 text-xs text-tinta-suave">Los viajes cerrados aparecen al final.</p>`);
  });
});
