import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { crearConfirmador } from "../src/components/ui/confirmador";
import { useConfirmar } from "../src/components/ui/use-confirmar";
import { DialogoConfirmar } from "../src/components/ui/dialogo-confirmar";
import { Alert, rolAlert } from "../src/components/ui/alert";
import { Button } from "../src/components/ui/button";
import { Chips } from "../src/components/ui/chips";
import { Checkbox } from "../src/components/ui/checkbox";
import { DataTable } from "../src/components/ui/data-table";
import { clasesControl } from "../src/components/ui/form";
import { validarClaveNueva } from "../src/app/(app)/usuarios/clave-nueva";

/** Arreglos rápidos 10, 11, 13 y 14 del informe UX 2026-12-07 (M12, A7, B4, M11). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
/** `Alert` con su texto (las props de `Alert` exigen `children`; la regla `react/no-children-prop` pide pasarlo aparte). */
const alerta = (props: Omit<Parameters<typeof Alert>[0], "children">, texto: string) => createElement(Alert as (p: Omit<Parameters<typeof Alert>[0], "children">) => ReactNode, props, texto);
/** Una llamada al `confirm()` nativo (no `confirmar(`, ni `x.confirm(`, ni `onConfirm(`). */
const CONFIRM_NATIVO = /(?<![\w.])confirm\(/;

function archivos(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`;
    return statSync(path.join(RAIZ, r)).isDirectory() ? archivos(r) : /\.tsx?$/.test(n) ? [r] : [];
  });
}

describe("crearConfirmador (lógica de useConfirmar)", () => {
  it("pedir abre (avisa con las opciones) y responder resuelve la promesa y cierra (avisa con null)", async () => {
    const avisos: (string | null)[] = [];
    const c = crearConfirmador<string>((o) => avisos.push(o));
    const p = c.pedir("¿Quitar?");
    expect(avisos).toEqual(["¿Quitar?"]);
    c.responder(true);
    await expect(p).resolves.toBe(true);
    expect(avisos).toEqual(["¿Quitar?", null]);
  });

  it("cancelar resuelve false", async () => {
    const c = crearConfirmador<string>(() => {});
    const p = c.pedir("x");
    c.responder(false);
    await expect(p).resolves.toBe(false);
  });

  it("una segunda petición con una abierta resuelve la primera con false y deja la nueva a la vista", async () => {
    const avisos: (string | null)[] = [];
    const c = crearConfirmador<string>((o) => avisos.push(o));
    const p1 = c.pedir("uno");
    const p2 = c.pedir("dos");
    await expect(p1).resolves.toBe(false);
    expect(avisos).toEqual(["uno", "dos"]);
    c.responder(true);
    await expect(p2).resolves.toBe(true);
  });

  it("responder sin nada abierto no avisa ni falla; responder dos veces solo cuenta la primera", async () => {
    const avisos: (string | null)[] = [];
    const c = crearConfirmador<string>((o) => avisos.push(o));
    c.responder(true);
    expect(avisos).toEqual([]);
    const p = c.pedir("x");
    c.responder(true);
    c.responder(false);
    await expect(p).resolves.toBe(true);
    expect(avisos).toEqual(["x", null]);
  });

  it("descartar (desmontaje) resuelve false sin avisar", async () => {
    const avisos: (string | null)[] = [];
    const c = crearConfirmador<string>((o) => avisos.push(o));
    const p = c.pedir("x");
    c.descartar();
    await expect(p).resolves.toBe(false);
    expect(avisos).toEqual(["x"]);
    c.descartar();
  });
});

describe("useConfirmar y DialogoConfirmar", () => {
  it("sin nada que confirmar no pinta ningún diálogo", () => {
    function Prueba() {
      const { dialogo } = useConfirmar();
      return createElement("div", null, "contenido", dialogo);
    }
    expect(html(createElement(Prueba))).toBe("<div>contenido</div>");
  });

  it("el mensaje respeta los saltos de línea; la variante destructiva pone el botón en rojo y la otra en azul", () => {
    const rojo = html(createElement(DialogoConfirmar, { titulo: "Eliminar", mensaje: "Uno\n\nDos", confirmar: "Eliminar", onConfirmar: () => {}, onCancelar: () => {} }));
    expect(rojo).toContain('class="whitespace-pre-line text-sm text-tinta"');
    expect(rojo).toContain("bg-alerta-suave text-alerta");
    const azul = html(createElement(DialogoConfirmar, { titulo: "Aplicar", mensaje: "M", confirmar: "Aplicar", peligro: false, onConfirmar: () => {}, onCancelar: () => {} }));
    expect(azul).toContain("bg-marca text-white");
    expect(azul).not.toContain("bg-alerta-suave text-alerta");
  });

  it("Modal no se cierra con el Esc de un diálogo apilado dentro (React propaga onCancel por el árbol)", () => {
    expect(sinComentarios(fuente("src/components/ui/modal.tsx"))).toMatch(/onCancel=\{\(e\) => \{\s*if \(e\.target !== e\.currentTarget\) return;/);
  });

  it("Compras, Viajes y embarques y Proveedores ya no usan el confirm() nativo (registro-panel tampoco desde la tanda 1 de UX)", () => {
    const pendientes: string[] = [];
    const revisados = [...archivos("src/components/compras"), ...archivos("src/app/(app)/compras"), ...archivos("src/components/proveedores"), "src/app/(app)/usuarios/usuarios-panel.tsx"];
    const conConfirm = revisados.filter((f) => CONFIRM_NATIVO.test(sinComentarios(fuente(f))));
    expect(conConfirm).toEqual(pendientes);
    // Quien llama a `useConfirmar` pinta su diálogo.
    for (const f of revisados.filter((r) => fuente(r).includes("useConfirmar()"))) {
      expect(fuente(f), f).toMatch(/dialogo: (dialogoConfirmar|dialogo)\b/);
    }
  });
});

describe("Sin confirm() nativo en toda la app (informe UX · A7, cambio de fondo 8)", () => {
  /** Archivos de `src/` a los que se les permite el `confirm()` nativo, con su motivo. Hoy ninguno: si aparece uno, va aquí con razón. */
  const EXCEPCIONES: Record<string, string> = {};
  const todos = archivos("src");

  it("ningún archivo de src/ llama a confirm() (ni window.confirm) fuera de la lista de excepciones", () => {
    const conConfirm = todos.filter((f) => {
      const c = sinComentarios(fuente(f));
      return CONFIRM_NATIVO.test(c) || /\b(window|globalThis|self)\.confirm\(/.test(c);
    });
    expect(conConfirm.sort()).toEqual(Object.keys(EXCEPCIONES).sort());
  });

  it("todo componente que llama a useConfirmar() pinta su diálogo", () => {
    const componentes = todos.filter((f) => f.endsWith(".tsx") && !f.startsWith("src/components/ui/") && sinComentarios(fuente(f)).includes("useConfirmar()"));
    expect(componentes.length).toBeGreaterThan(40);
    for (const f of componentes) {
      const c = sinComentarios(fuente(f));
      // Por componente, no solo por archivo: cada llamada a useConfirmar() necesita su diálogo pintado.
      const llamadas = (c.match(/useConfirmar\(\)/g) ?? []).length;
      const pintados = (c.match(/\{(dialogoConfirmar|dialogo)\}/g) ?? []).length;
      expect(pintados, f).toBeGreaterThanOrEqual(llamadas);
    }
  });

  it("los hooks que confirman devuelven `dialogoConfirmar` y la pantalla que los usa lo pinta", () => {
    const hooks = todos.filter((f) => f.endsWith(".ts") && sinComentarios(fuente(f)).includes("useConfirmar()"));
    expect(hooks.length).toBeGreaterThanOrEqual(5);
    for (const h of hooks) {
      const c = sinComentarios(fuente(h));
      expect(c, h).toMatch(/\bdialogoConfirmar\s*[,}]/);
      const nombre = c.match(/export function (use\w+)/)?.[1];
      expect(nombre, h).toBeTruthy();
      const usos = todos.filter((f) => f !== h && new RegExp(`=\\s*${nombre}[<(]`).test(fuente(f)));
      expect(usos.length, `${nombre} no tiene pantallas que lo usen`).toBeGreaterThan(0);
      for (const u of usos) {
        const variable = fuente(u).match(new RegExp(`const (\\w+) = ${nombre}[<(]`))?.[1];
        expect(variable, `${u} usa ${nombre} sin guardarlo en una variable`).toBeTruthy();
        expect(fuente(u), `${u} no pinta ${variable}.dialogoConfirmar`).toContain(`{${variable}.dialogoConfirmar}`);
      }
    }
  });
});

describe("Usuarios: la contraseña nueva va en un diálogo con campos ocultos (sin prompt)", () => {
  it("validarClaveNueva: mínimo de la API y las dos copias iguales", () => {
    expect(validarClaveNueva("corta", "corta")).toBe("La contraseña debe tener al menos 8 caracteres.");
    expect(validarClaveNueva("larga-123", "larga-124")).toBe("Las dos contraseñas no coinciden.");
    expect(validarClaveNueva("larga-123", "larga-123")).toBeNull();
  });

  it("el panel no usa prompt() ni confirm() y el diálogo pide la contraseña en campos de tipo password", () => {
    const panel = sinComentarios(fuente("src/app/(app)/usuarios/usuarios-panel.tsx"));
    expect(panel).not.toMatch(/(?<![\w.])prompt\(/);
    expect(panel).not.toMatch(CONFIRM_NATIVO);
    expect(panel).toContain("<DialogoClave");
    const dialogo = fuente("src/app/(app)/usuarios/dialogo-clave.tsx");
    expect(dialogo.match(/type="password"/g)).toHaveLength(2);
    expect(dialogo).toContain("disabled={enviando}");
  });
});

describe("Accesibilidad del kit (B4)", () => {
  it("Alert: role=alert solo para errores; avisos, éxitos e info son role=status", () => {
    expect(rolAlert("alerta")).toBe("alert");
    for (const t of ["aviso", "exito", "info", "neutro"] as const) expect(rolAlert(t)).toBe("status");
    expect(html(alerta({}, "Falló"))).toContain('role="alert"');
    expect(html(alerta({ tono: "info" }, "Nota"))).toContain('role="status"');
  });

  it("la ✕ de Alert tiene foco visible y área de 44 px en pantallas táctiles", () => {
    const h = html(alerta({ onCerrar: () => {} }, "x"));
    expect(h).toContain('aria-label="Cerrar"');
    expect(h).toContain("focus-visible:outline-2");
    expect(h).toContain("tactil:h-11 tactil:w-11");
  });

  it("DataTable: los encabezados llevan scope=col", () => {
    const h = html(createElement(DataTable<{ id: string }>, { columnas: [{ clave: "a", titulo: "A", render: (f) => f.id }, { clave: "b", titulo: "B", render: () => "" }], filas: [{ id: "1" }], claveFila: (f) => f.id }));
    expect(h.match(/<th scope="col"/g)).toHaveLength(2);
  });

  it("menú: nombre del <nav>, aria-current=page en el enlace activo, foco visible, Esc lo cierra y cerrado en el celular queda invisible", () => {
    const s = fuente("src/components/layout/sidebar.tsx");
    expect(s).toContain('<nav aria-label="Menú principal"');
    expect(s).toContain('aria-current={activo ? "page" : undefined}');
    expect(s).toContain("focus-visible:outline-marca");
    expect(s).toMatch(/e\.key === "Escape"/);
    expect(s).toContain('abierto ? "visible translate-x-0" : "invisible -translate-x-full"');
    expect(s).toContain("lg:visible");
  });
});

describe("Objetivos táctiles de 44 px (M11)", () => {
  it("la variante tactil: cubre el celular y los punteros gruesos", () => {
    expect(fuente("src/app/globals.css")).toMatch(/@custom-variant tactil \{\s*@media \(width < 48rem\), \(pointer: coarse\)/);
  });

  it("Button (sm y md), Chips, Checkbox y los campos llegan a 44 px solo con tactil:", () => {
    for (const tamano of ["sm", "md"] as const) {
      const b = html(createElement(Button, { tamano, type: "button" }, "Guardar"));
      expect(b).toContain("tactil:min-h-11");
      expect(b).toContain(tamano === "sm" ? "h-8" : "h-10");
    }
    const c = html(createElement(Chips<"a" | "b">, { items: [{ id: "a", label: "A", conteo: 2 }, { id: "b", label: "B" }], activo: "a", onCambiar: () => {} }));
    expect(c.match(/tactil:min-h-11/g)).toHaveLength(2);
    expect(c).not.toContain("text-[11px]");
    const k = html(createElement(Checkbox, { checked: false, onChange: () => {}, label: "Marcar" }));
    // 20 px de casilla + 12 px de relleno por lado = 44 px, con margen negativo para no mover nada alrededor.
    expect(k).toContain("tactil:-m-3 tactil:p-3");
    expect(k).toContain("tactil:h-5 tactil:w-5");
    expect(k).toContain('aria-label="Marcar"');
    expect(clasesControl("h-8 w-40")).toContain("tactil:min-h-11");
  });
});

describe("Contraste del tema (M12, WCAG AA 4,5:1 para texto normal)", () => {
  const css = fuente("src/app/globals.css");
  const token = (n: string) => {
    const m = css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6});`));
    if (!m) throw new Error(`falta --${n}`);
    return m[1];
  };
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  it.each([
    ["blanco sobre marca (botón primario, chip activo)", "#ffffff", "marca"],
    ["marca sobre superficie (enlaces)", "marca", "superficie"],
    ["marca sobre fondo", "marca", "fondo"],
    ["marca-oscura sobre marca-suave (Alert info, Badge marca, menú activo)", "marca-oscura", "marca-suave"],
    ["blanco sobre marca-oscura (hover del primario)", "#ffffff", "marca-oscura"],
    ["exito sobre exito-suave (Badge «Listo», Alert de éxito)", "exito", "exito-suave"],
    ["exito sobre superficie", "exito", "superficie"],
    ["alerta sobre alerta-suave (Alert de error, botón peligro)", "alerta", "alerta-suave"],
    ["alerta sobre superficie", "alerta", "superficie"],
    ["tinta-suave sobre superficie (placeholder, textos secundarios)", "tinta-suave", "superficie"],
    ["tinta-suave sobre neutro-suave (encabezados de tabla)", "tinta-suave", "neutro-suave"],
  ])("%s ≥ 4,5:1", (_n, a, b) => {
    const color = (t: string) => (t.startsWith("#") ? t : token(t));
    expect(contraste(color(a), color(b))).toBeGreaterThanOrEqual(4.5);
  });

  it("el texto de ejemplo de los campos ya no va al 70 % de opacidad y el anillo de foco se ve", () => {
    const f = fuente("src/components/ui/form.tsx");
    expect(f).not.toContain("placeholder:text-tinta-suave/70");
    expect(f).toContain("focus:ring-marca/40");
  });
});
