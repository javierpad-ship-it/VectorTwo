import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SelectMultiple } from "../src/components/ui/select-multiple";
import { TabPanel, Tabs, type TabItem } from "../src/components/ui/tabs";
import {
  accionTeclaSelect,
  debeCerrarAlSalirFoco,
  FOCO_TRAS_LIMPIAR,
  indiceConParada,
  siguienteIndice,
  teclaNavegacion,
} from "../src/components/ui/teclado";

/**
 * UX 5 · T1: teclado en `Tabs` y `SelectMultiple` (ficha `docs/modulos/ux4-kit-y-accesibilidad.md`, §3.4, §3.5, decisiones 443 y 444;
 * pruebas R-1, R-2 de render y R-3). Vitest en node, sin DOM: funciones puras y `renderToStaticMarkup`.
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const nada = () => {};

/** Atributos de la etiqueta de apertura que contiene `marca` (p. ej. `id="pt-tab-matriz"`). */
function etiquetaCon(h: string, marca: string): string {
  const i = h.indexOf(marca);
  expect(i, `no aparece ${marca}`).toBeGreaterThanOrEqual(0);
  return h.slice(h.lastIndexOf("<", i), h.indexOf(">", i) + 1);
}
/** Todas las etiquetas de apertura `<button …role="tab"…>`. */
const pestanas = (h: string) => h.match(/<button[^>]*role="tab"[^>]*>/g) ?? [];

describe("R-1 · teclaNavegacion", () => {
  it("normaliza → ← ↓ ↑ Inicio y Fin", () => {
    expect(teclaNavegacion({ key: "ArrowRight" })).toBe("siguiente");
    expect(teclaNavegacion({ key: "ArrowDown" })).toBe("siguiente");
    expect(teclaNavegacion({ key: "ArrowLeft" })).toBe("anterior");
    expect(teclaNavegacion({ key: "ArrowUp" })).toBe("anterior");
    expect(teclaNavegacion({ key: "Home" })).toBe("inicio");
    expect(teclaNavegacion({ key: "End" })).toBe("fin");
  });

  it("con Alt, Ctrl o Meta devuelve null (Alt+← es «atrás» en el navegador)", () => {
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"]) {
      expect(teclaNavegacion({ key, altKey: true })).toBeNull();
      expect(teclaNavegacion({ key, ctrlKey: true })).toBeNull();
      expect(teclaNavegacion({ key, metaKey: true })).toBeNull();
    }
    expect(teclaNavegacion({ key: "ArrowLeft", altKey: false, ctrlKey: false, metaKey: false })).toBe("anterior");
  });

  it("otra tecla da null", () => {
    for (const key of ["Enter", " ", "Tab", "Escape", "a", "PageDown"]) expect(teclaNavegacion({ key })).toBeNull();
  });

  it("la orientación filtra las flechas: horizontal solo → ←, vertical solo ↓ ↑; Inicio y Fin siempre", () => {
    expect(teclaNavegacion({ key: "ArrowDown" }, "horizontal")).toBeNull();
    expect(teclaNavegacion({ key: "ArrowUp" }, "horizontal")).toBeNull();
    expect(teclaNavegacion({ key: "ArrowRight" }, "horizontal")).toBe("siguiente");
    expect(teclaNavegacion({ key: "ArrowRight" }, "vertical")).toBeNull();
    expect(teclaNavegacion({ key: "ArrowLeft" }, "vertical")).toBeNull();
    expect(teclaNavegacion({ key: "ArrowDown" }, "vertical")).toBe("siguiente");
    expect(teclaNavegacion({ key: "Home" }, "horizontal")).toBe("inicio");
    expect(teclaNavegacion({ key: "End" }, "vertical")).toBe("fin");
  });
});

describe("R-1 · siguienteIndice", () => {
  it("→ y ← cíclicos: de la última a la primera y al revés", () => {
    expect(siguienteIndice(4, 1, "siguiente", { ciclico: true })).toBe(2);
    expect(siguienteIndice(4, 3, "siguiente", { ciclico: true })).toBe(0);
    expect(siguienteIndice(4, 0, "anterior", { ciclico: true })).toBe(3);
    expect(siguienteIndice(4, 2, "anterior", { ciclico: true })).toBe(1);
  });

  it("↓ y ↑ sin vuelta: en el borde devuelve el mismo índice", () => {
    expect(siguienteIndice(4, 3, "siguiente", { ciclico: false })).toBe(3);
    expect(siguienteIndice(4, 0, "anterior", { ciclico: false })).toBe(0);
    expect(siguienteIndice(4, 1, "siguiente", { ciclico: false })).toBe(2);
    expect(siguienteIndice(4, 2, "anterior")).toBe(1);
  });

  it("Inicio y Fin", () => {
    expect(siguienteIndice(5, 2, "inicio")).toBe(0);
    expect(siguienteIndice(5, 2, "fin")).toBe(4);
    expect(siguienteIndice(5, 2, "inicio", { deshabilitados: [true, false] })).toBe(1);
    expect(siguienteIndice(5, 2, "fin", { deshabilitados: [false, false, false, false, true] })).toBe(3);
  });

  it("salta los deshabilitados, también al dar la vuelta", () => {
    const deshabilitados = [false, true, false, true];
    expect(siguienteIndice(4, 0, "siguiente", { deshabilitados, ciclico: true })).toBe(2);
    expect(siguienteIndice(4, 2, "siguiente", { deshabilitados, ciclico: true })).toBe(0);
    expect(siguienteIndice(4, 0, "anterior", { deshabilitados, ciclico: true })).toBe(2);
    expect(siguienteIndice(4, 2, "siguiente", { deshabilitados, ciclico: false })).toBe(2);
  });

  it("todas deshabilitadas o ninguna: null", () => {
    expect(siguienteIndice(3, 0, "siguiente", { deshabilitados: [true, true, true], ciclico: true })).toBeNull();
    expect(siguienteIndice(3, 0, "inicio", { deshabilitados: [true, true, true] })).toBeNull();
    expect(siguienteIndice(0, 0, "fin")).toBeNull();
  });
});

describe("R-1 · indiceConParada", () => {
  const items = [{ id: "a" }, { id: "b", disabled: true }, { id: "c" }];
  it("la activa habilitada", () => {
    expect(indiceConParada(items, "c")).toBe(2);
    expect(indiceConParada(items, "a")).toBe(0);
  });
  it("si la activa está deshabilitada o no existe, la primera habilitada", () => {
    expect(indiceConParada(items, "b")).toBe(0);
    expect(indiceConParada(items, "zz")).toBe(0);
    expect(indiceConParada([{ id: "a", disabled: true }, { id: "b" }], "zz")).toBe(1);
  });
  it("ninguna habilitada: -1", () => {
    expect(indiceConParada([{ id: "a", disabled: true }], "a")).toBe(-1);
  });
});

type Pestana = "matriz" | "linea" | "ia";
const ITEMS: TabItem<Pestana>[] = [
  { id: "matriz", label: "Matriz" },
  { id: "linea", label: "Por línea" },
  { id: "ia", label: "Propuesta IA" },
];

describe("R-2 · Tabs (render)", () => {
  it("la activa con tabindex=0 y aria-selected=true; las demás con tabindex=-1", () => {
    const h = html(createElement(Tabs<Pestana>, { items: ITEMS, activa: "linea", onCambiar: nada, idBase: "pt", etiqueta: "Vistas de la proyección" }));
    const activa = etiquetaCon(h, 'id="pt-tab-linea"');
    expect(activa).toContain('tabindex="0"');
    expect(activa).toContain('aria-selected="true"');
    for (const id of ["matriz", "ia"]) {
      const otra = etiquetaCon(h, `id="pt-tab-${id}"`);
      expect(otra).toContain('tabindex="-1"');
      expect(otra).toContain('aria-selected="false"');
    }
    expect(pestanas(h).filter((p) => p.includes('tabindex="0"'))).toHaveLength(1);
  });

  it("con idBase: ids idBase-tab-<id> y aria-controls solo en la activa", () => {
    const h = html(createElement(Tabs<Pestana>, { items: ITEMS, activa: "matriz", onCambiar: nada, idBase: "pt", etiqueta: "Vistas" }));
    expect(h).toContain('id="pt-tab-matriz"');
    expect(h).toContain('id="pt-tab-linea"');
    expect(h).toContain('id="pt-tab-ia"');
    expect(etiquetaCon(h, 'id="pt-tab-matriz"')).toContain('aria-controls="pt-panel"');
    expect(h.match(/aria-controls=/g)).toHaveLength(1);
  });

  it("sin idBase: ningún aria-controls, y las pestañas siguen con id propio (useId)", () => {
    const h = html(createElement(Tabs<Pestana>, { items: ITEMS, activa: "matriz", onCambiar: nada }));
    expect(h).not.toContain("aria-controls");
    const ids = pestanas(h).map((p) => /id="([^"]+)"/.exec(p)?.[1]);
    expect(ids.every((id) => typeof id === "string" && id.endsWith(`-tab-${ITEMS[ids.indexOf(id)].id}`))).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });

  it("etiqueta como aria-label del tablist; sin etiqueta, sin aria-label (compatible hasta T2)", () => {
    const con = html(createElement(Tabs<Pestana>, { items: ITEMS, activa: "matriz", onCambiar: nada, etiqueta: "Vistas de la proyección" }));
    expect(etiquetaCon(con, 'role="tablist"')).toContain('aria-label="Vistas de la proyección"');
    const sin = html(createElement(Tabs<Pestana>, { items: ITEMS, activa: "matriz", onCambiar: nada }));
    expect(etiquetaCon(sin, 'role="tablist"')).not.toContain("aria-label");
  });

  it("si la activa está deshabilitada, la parada va a la primera habilitada", () => {
    const items: TabItem<Pestana>[] = [{ id: "matriz", label: "Matriz", disabled: true }, { id: "linea", label: "Por línea" }, { id: "ia", label: "IA" }];
    const h = html(createElement(Tabs<Pestana>, { items, activa: "matriz", onCambiar: nada, idBase: "pt" }));
    expect(etiquetaCon(h, 'id="pt-tab-matriz"')).toContain('tabindex="-1"');
    expect(etiquetaCon(h, 'id="pt-tab-linea"')).toContain('tabindex="0"');
  });

  it("es componente de cliente y no captura Alt, Ctrl ni Meta (usa teclaNavegacion en horizontal, cíclico)", () => {
    const f = fuente("src/components/ui/tabs.tsx");
    expect(f.startsWith('"use client";')).toBe(true);
    expect(f).toContain('teclaNavegacion(e, "horizontal")');
    expect(f).toContain("ciclico: true");
    expect(f).toContain("indiceConParada(items, activa)");
  });
});

describe("R-2 · TabPanel (render)", () => {
  it('role="tabpanel", id idBase-panel y aria-labelledby a la pestaña activa; sin tabindex', () => {
    const h = html(createElement(TabPanel, { idBase: "pt", activa: "linea", className: "mt-4" }, "contenido"));
    const div = etiquetaCon(h, 'role="tabpanel"');
    expect(div).toContain('id="pt-panel"');
    expect(div).toContain('aria-labelledby="pt-tab-linea"');
    expect(div).toContain('class="mt-4"');
    expect(div).not.toContain("tabindex");
    expect(h).toContain("contenido");
  });

  it("con Tabs y la misma activa, aria-controls y aria-labelledby se citan mutuamente", () => {
    const h = html(
      createElement(
        "div",
        null,
        createElement(Tabs<Pestana>, { items: ITEMS, activa: "ia", onCambiar: nada, idBase: "pt", etiqueta: "Vistas" }),
        createElement(TabPanel, { idBase: "pt", activa: "ia" }, "x"),
      ),
    );
    const controla = /aria-controls="([^"]+)"/.exec(h)?.[1];
    const nombrado = /aria-labelledby="([^"]+)"/.exec(h)?.[1];
    expect(h).toContain(`id="${controla}"`);
    expect(h).toContain(`id="${nombrado}"`);
    expect(etiquetaCon(h, `id="${nombrado}"`)).toContain('role="tab"');
  });
});

describe("R-3 · SelectMultiple (render)", () => {
  const OPCIONES = [
    { id: "borrador", nombre: "Borrador" },
    { id: "confirmada", nombre: "Confirmada" },
    { id: "recibida", nombre: "Recibida" },
  ];

  it("sigue el <details> con <summary> nombrado por etiqueta y resumen, y casillas nativas dentro del role=group", () => {
    const h = html(createElement(SelectMultiple, { label: "Etapa", opciones: OPCIONES, valor: ["confirmada"], onCambiar: nada, textoTodos: "Todas" }));
    expect(h).toContain("<details");
    const summary = etiquetaCon(h, "<summary");
    const [idEtiqueta, idResumen] = /aria-labelledby="([^"]+)"/.exec(summary)![1].split(" ");
    expect(h).toContain(`id="${idEtiqueta}"`);
    expect(h).toContain(`id="${idResumen}"`);
    const grupo = h.slice(h.indexOf('role="group"'));
    expect(grupo.match(/<input type="checkbox"/g)).toHaveLength(3);
    expect(grupo).toContain("Limpiar selección (todas)");
    // Casillas y «Limpiar selección» marcadas como opciones que recorren las flechas.
    expect(h.match(/data-opcion-select=""/g)).toHaveLength(4);
  });

  it("sin nada elegido no hay «Limpiar selección» (y las opciones son solo las casillas)", () => {
    const h = html(createElement(SelectMultiple, { label: "Etapa", opciones: OPCIONES, valor: [], onCambiar: nada }));
    expect(h).not.toContain("Limpiar selección");
    expect(h.match(/data-opcion-select=""/g)).toHaveLength(3);
  });

  it("estática: cierre al salir el foco con debeCerrarAlSalirFoco, flechas con accionTeclaSelect y foco al resumen tras limpiar", () => {
    const f = fuente("src/components/ui/select-multiple.tsx");
    expect(f).toContain("onBlur={alSalirFoco}");
    expect(f).toMatch(/debeCerrarAlSalirFoco\(e\.relatedTarget,/);
    expect(f).toContain("accionTeclaSelect(e,");
    expect(f).toContain("enfocarDestino(FOCO_TRAS_LIMPIAR");
    // El toque fuera sigue cerrando.
    expect(f).toContain('addEventListener("pointerdown", cerrarFuera)');
  });
});

describe("R-3 · accionTeclaSelect", () => {
  const abierta = { abierta: true, total: 4 };
  const cerrada = { abierta: false, total: 4 };

  it("↓ y ↑ desde el resumen abren y dan la primera o la última opción (abierta o cerrada)", () => {
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: "resumen", ...cerrada })).toEqual({ tipo: "abrir", foco: 0 });
    expect(accionTeclaSelect({ key: "ArrowUp" }, { donde: "resumen", ...cerrada })).toEqual({ tipo: "abrir", foco: 3 });
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: "resumen", ...abierta })).toEqual({ tipo: "abrir", foco: 0 });
  });

  it("con «Limpiar selección» presente, cuenta como la última opción", () => {
    // 3 casillas + «Limpiar selección» = 4 opciones: ↑ desde el resumen da la 3 (el botón), Fin también.
    expect(accionTeclaSelect({ key: "ArrowUp" }, { donde: "resumen", abierta: false, total: 3 + 1 })).toEqual({ tipo: "abrir", foco: 3 });
    expect(accionTeclaSelect({ key: "End" }, { donde: 0, abierta: true, total: 3 + 1 })).toEqual({ tipo: "mover", foco: 3 });
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: 2, abierta: true, total: 3 + 1 })).toEqual({ tipo: "mover", foco: 3 });
  });

  it("dentro, ↓ y ↑ sin dar la vuelta", () => {
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: 1, ...abierta })).toEqual({ tipo: "mover", foco: 2 });
    expect(accionTeclaSelect({ key: "ArrowUp" }, { donde: 1, ...abierta })).toEqual({ tipo: "mover", foco: 0 });
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: 3, ...abierta })).toEqual({ tipo: "mover", foco: 3 });
    expect(accionTeclaSelect({ key: "ArrowUp" }, { donde: 0, ...abierta })).toEqual({ tipo: "mover", foco: 0 });
  });

  it("Inicio y Fin dentro; en el resumen quedan al navegador", () => {
    expect(accionTeclaSelect({ key: "Home" }, { donde: 2, ...abierta })).toEqual({ tipo: "mover", foco: 0 });
    expect(accionTeclaSelect({ key: "End" }, { donde: 1, ...abierta })).toEqual({ tipo: "mover", foco: 3 });
    expect(accionTeclaSelect({ key: "Home" }, { donde: "resumen", ...abierta })).toBeNull();
    expect(accionTeclaSelect({ key: "End" }, { donde: "resumen", ...cerrada })).toBeNull();
  });

  it("Esc con la lista abierta la cierra y da el resumen; cerrada, nada", () => {
    expect(accionTeclaSelect({ key: "Escape" }, { donde: 2, ...abierta })).toEqual({ tipo: "cerrar", foco: "resumen" });
    expect(accionTeclaSelect({ key: "Escape" }, { donde: "resumen", ...abierta })).toEqual({ tipo: "cerrar", foco: "resumen" });
    expect(accionTeclaSelect({ key: "Escape" }, { donde: "fuera", ...abierta })).toEqual({ tipo: "cerrar", foco: "resumen" });
    expect(accionTeclaSelect({ key: "Escape" }, { donde: "resumen", ...cerrada })).toBeNull();
  });

  it("con un modificador, ninguna acción", () => {
    for (const mod of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      expect(accionTeclaSelect({ key: "ArrowDown", ...mod }, { donde: "resumen", ...cerrada })).toBeNull();
      expect(accionTeclaSelect({ key: "ArrowUp", ...mod }, { donde: 2, ...abierta })).toBeNull();
      expect(accionTeclaSelect({ key: "Home", ...mod }, { donde: 2, ...abierta })).toBeNull();
      expect(accionTeclaSelect({ key: "Escape", ...mod }, { donde: 2, ...abierta })).toBeNull();
    }
  });

  it("← y →, otras teclas, foco fuera o sin opciones: ninguna acción", () => {
    expect(accionTeclaSelect({ key: "ArrowRight" }, { donde: 1, ...abierta })).toBeNull();
    expect(accionTeclaSelect({ key: "ArrowLeft" }, { donde: "resumen", ...cerrada })).toBeNull();
    expect(accionTeclaSelect({ key: "Enter" }, { donde: "resumen", ...cerrada })).toBeNull();
    expect(accionTeclaSelect({ key: " " }, { donde: 1, ...abierta })).toBeNull();
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: "fuera", ...abierta })).toBeNull();
    expect(accionTeclaSelect({ key: "ArrowDown" }, { donde: "resumen", abierta: false, total: 0 })).toBeNull();
  });

  it("«Limpiar selección» da «resumen» como destino del foco", () => {
    expect(FOCO_TRAS_LIMPIAR).toBe("resumen");
  });
});

describe("R-3 · debeCerrarAlSalirFoco", () => {
  const dentro = { nombre: "casilla" };
  const fuera = { nombre: "otro control" };
  const contiene = (n: { nombre: string }) => n === dentro;

  it("relatedTarget nulo (Safari: el foco queda en el cuerpo) → no cierra", () => {
    expect(debeCerrarAlSalirFoco(null, contiene)).toBe(false);
    expect(debeCerrarAlSalirFoco(undefined, contiene)).toBe(false);
  });
  it("dentro → no cierra", () => {
    expect(debeCerrarAlSalirFoco(dentro, contiene)).toBe(false);
  });
  it("fuera y no nulo → cierra", () => {
    expect(debeCerrarAlSalirFoco(fuera, contiene)).toBe(true);
  });
});
