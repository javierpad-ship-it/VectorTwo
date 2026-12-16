import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MedidorImi } from "@/components/compras/senal";
import { ContenedorDesplazable, vigilarDesborde, type ConstructorObservador, type ContenedorMedible } from "@/components/ui/contenedor-desplazable";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { propsDesplazable } from "@/components/ui/tabla-fija";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";

/**
 * UX 10 · accesibilidad menor del kit (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.4 a §4.9, decisión 503): R6 (medidor), B3
 * (enlace de Árbol), R8 (encabezados), `<h2>` ocultos, R9 (región desplazable) y R15 (objetivos de 24 px).
 */
const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const html = (e: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(e);

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("R6 · MedidorImi nunca es un `meter` sin `aria-valuenow`", () => {
  const m = (valor: number | null) => html(createElement(MedidorImi, { valor, min: 4, max: 8, etiqueta: "IMI de dic-26" }));
  const atributo = (h: string, a: string) => new RegExp(`${a}="([^"]*)"`).exec(h)?.[1];

  it("sin IMI: `role=\"img\"` con «…: sin IMI» y sin `aria-value*`", () => {
    const h = m(null);
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="IMI de dic-26: sin IMI"');
    expect(h).not.toContain('role="meter"');
    expect(h).not.toContain("aria-value");
  });

  it("con IMI dentro de la escala: `meter` con el valor", () => {
    const h = m(5);
    expect(h).toContain('role="meter"');
    expect(atributo(h, "aria-valuenow")).toBe("5");
    expect(atributo(h, "aria-valuemax")).toBe("12");
    expect(atributo(h, "aria-valuetext")).toBe("5.0 meses; rango 4 a 8");
  });

  it("con IMI mayor que la escala: `aria-valuenow` acotado a la escala y el valor real en `aria-valuetext`", () => {
    const h = m(30);
    expect(atributo(h, "aria-valuenow")).toBe("12");
    expect(atributo(h, "aria-valuetext")).toContain("30.0 meses");
  });

  it("con IMI negativo (quiebre del Flujo): `aria-valuenow` en 0", () => {
    const h = m(-2.5);
    expect(atributo(h, "aria-valuenow")).toBe("0");
    expect(Number(atributo(h, "aria-valuenow"))).toBeGreaterThanOrEqual(Number(atributo(h, "aria-valuemin")));
  });
});

describe("B3 · enlace en un texto en Árbol", () => {
  it("«N sin agrupación» va subrayado siempre", () => {
    const t = fuente("src/app/(app)/maestros/arbol/arbol-panel.tsx");
    expect(t).toContain('className={`underline underline-offset-2 ${r.equivalencias_sin_agrupacion > 0 ? "text-alerta" : "text-exito"}`}');
    expect(t).not.toContain('className={`underline-offset-2 hover:underline ${r.equivalencias_sin_agrupacion');
  });
});

describe("R8 · sin encabezados vacíos", () => {
  type Fila = { id: string; nombre: string };
  const filas: Fila[] = [{ id: "1", nombre: "Uno" }];

  it("`tituloOculto` pinta el título en `sr-only` y nada visible", () => {
    const columnas: Columna<Fila>[] = [
      { clave: "nombre", titulo: "Nombre", render: (f) => f.nombre },
      { clave: "acciones", titulo: "Acciones", tituloOculto: true, render: () => "Editar" },
    ];
    const h = html(createElement(DataTable<Fila>, { columnas, filas, claveFila: (f) => f.id }));
    expect(h).toMatch(/<th scope="col" class="[^"]*"><span class="sr-only">Acciones<\/span><\/th>/);
  });

  it("red de seguridad: un `titulo` vacío se lee «Acciones»", () => {
    const columnas: Columna<Fila>[] = [{ clave: "x", titulo: "", render: () => "·" }];
    const h = html(createElement(DataTable<Fila>, { columnas, filas, claveFila: (f) => f.id }));
    expect(h).toMatch(/<th scope="col" class="[^"]*"><span class="sr-only">Acciones<\/span><\/th>/);
    expect(h).not.toMatch(/<th scope="col" class="[^"]*"><\/th>/);
  });

  it("estática: ningún objeto `Columna` de src/ con `titulo: \"\"`; los cuatro que no son columnas siguen igual", () => {
    const conColumna = archivos(path.join(RAIZ, "src")).filter((f) => /\bColumna\b/.test(readFileSync(f, "utf8")));
    expect(conColumna.length).toBeGreaterThan(30);
    const vacias = conColumna.filter((f) => /clave: "[^"]+",\s*titulo: ""/.test(readFileSync(f, "utf8"))).map((f) => path.relative(RAIZ, f));
    expect(vacias).toEqual([]);
    const servicio = fuente("src/lib/mesa/servicio.ts");
    expect(servicio.match(/titulo: ""/g)).toHaveLength(3);
    expect(fuente("src/app/(app)/planificacion/mesa/vista-composicion.ts")).toContain('id_propuesto: "", titulo: "", mundo: ""');
  });

  it("los cinco `<th>` escritos a mano de Curvas llevan su `sr-only`", () => {
    for (const r of [
      "candidatas-tabla.tsx",
      "genero-mundo/versiones-gm.tsx",
      "comparador-curvas.tsx",
      "anios-nino-tab.tsx",
      "curva-usuario-editor.tsx",
    ]) {
      const t = fuente(`src/app/(app)/planificacion/curvas-estacionalidad/${r}`);
      expect(t, r).not.toMatch(/<th scope="col"[^>]*\/>/);
      expect(t, r).toMatch(/<th scope="col"[^>]*>\s*<span className="sr-only">[^<]+<\/span>\s*<\/th>/);
    }
  });

  it("TarjetasDeColumnas pinta en `sr-only` el `<dt>` de una columna con `tituloOculto`", () => {
    const columnas: Columna<Fila>[] = [
      { clave: "nombre", titulo: "Nombre", render: (f) => f.nombre },
      { clave: "estado", titulo: "Estado", tituloOculto: true, render: () => "Activo" },
    ];
    const h = html(createElement(TarjetasDeColumnas<Fila>, { columnas, filas, claveFila: (f) => f.id, etiqueta: "Filas" }));
    expect(h).toContain('<dt class="sr-only">Estado</dt>');
    expect(h).toContain('<dt class="text-[11px] leading-tight text-tinta-suave">Nombre</dt>');
  });
});

describe("B4 · niveles de título", () => {
  it("Huecos: `<h2 class=\"sr-only\">Filas del flujo</h2>` antes de la lista de tarjetas", () => {
    const t = fuente("src/app/(app)/compras/huecos-panel.tsx");
    expect(t).toMatch(/<h2 className="sr-only">Filas del flujo<\/h2>\s*<ul className="grid gap-3/);
  });

  it("Mesa: `<h2 class=\"sr-only\">Resumen de la mesa</h2>` antes de la rejilla de indicadores", () => {
    const t = fuente("src/app/(app)/planificacion/mesa/mesa-panel.tsx");
    const i = t.indexOf('<h2 className="sr-only">Resumen de la mesa</h2>');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(t.indexOf("kpisMesa(m, anio, apertura)"));
  });
});

describe("R9 · región desplazable de DataTable sin encabezado fijo", () => {
  it("`propsDesplazable`", () => {
    expect(propsDesplazable(false, "Tiendas")).toEqual({});
    expect(propsDesplazable(true, "Tiendas")).toEqual({ role: "region", "aria-label": "Tiendas (desplazable)", tabIndex: 0 });
    expect(propsDesplazable(true)).toEqual({ role: "region", "aria-label": "Tabla (desplazable)", tabIndex: 0 });
    expect(propsDesplazable(true, "")).toEqual({ role: "region", "aria-label": "Tabla (desplazable)", tabIndex: 0 });
  });

  it("el marcado del servidor es idéntico al contenedor de 0.35.4 (sin región ni tabindex ni clases de foco)", () => {
    type Fila = { id: string };
    const h = html(createElement(DataTable<Fila>, { columnas: [{ clave: "id", titulo: "Id", render: (f) => f.id }], filas: [{ id: "1" }], claveFila: (f) => f.id, etiqueta: "Tiendas" }));
    expect(h.startsWith('<div class="overflow-x-auto rounded-lg border border-borde"><table class="w-full text-sm" aria-label="Tiendas">')).toBe(true);
    expect(html(createElement(ContenedorDesplazable, { etiqueta: "x" }, "hola"))).toBe('<div class="overflow-x-auto rounded-lg border border-borde">hola</div>');
  });

  it("observa el contenedor y su tabla: si la tabla crece hasta desbordar sin que el contenedor cambie, pasa a enfocable", () => {
    const tabla = { nombre: "tabla" } as unknown as Element;
    const contenedor: { -readonly [K in keyof ContenedorMedible]: ContenedorMedible[K] } & { tabla: Element | null } = {
      tabla: null,
      scrollWidth: 300,
      clientWidth: 300,
      querySelector: (() => contenedor.tabla) as ContenedorMedible["querySelector"],
    };
    const instancias: FalsoObservador[] = [];
    class FalsoObservador {
      observados: unknown[] = [];
      desconectado = false;
      constructor(public alCambiar: ResizeObserverCallback) {
        instancias.push(this);
      }
      observe(el: Element) {
        this.observados.push(el);
      }
      disconnect() {
        this.desconectado = true;
      }
      /** Simula una notificación por el cambio de tamaño de `el` (solo si está observado, como el de verdad). */
      cambio(el: unknown) {
        if (this.observados.includes(el)) this.alCambiar([], this as unknown as ResizeObserver);
      }
    }
    const avisos: boolean[] = [];
    const dejar = vigilarDesborde(contenedor, (d) => avisos.push(d), FalsoObservador as unknown as ConstructorObservador);
    const obs = instancias[0];
    expect(obs.observados).toEqual([contenedor]);
    // Notificación inicial: aún sin tabla, no desborda.
    obs.cambio(contenedor);
    expect(avisos.at(-1)).toBe(false);
    // Llega la tabla (con las filas): en la medida siguiente se suma a lo observado, una sola vez.
    contenedor.tabla = tabla;
    obs.cambio(contenedor);
    obs.cambio(contenedor);
    expect(obs.observados).toEqual([contenedor, tabla]);
    expect(avisos.at(-1)).toBe(false);
    // La tabla se ensancha y el contenedor (w-full) no cambia de tamaño: solo la tabla notifica.
    contenedor.scrollWidth = 900;
    obs.cambio(tabla);
    expect(avisos.at(-1)).toBe(true);
    expect(propsDesplazable(avisos.at(-1) ?? false, "Tiendas")).toMatchObject({ tabIndex: 0 });
    // Vuelve a caber (filtros): deja de ser enfocable.
    contenedor.scrollWidth = 280;
    obs.cambio(tabla);
    expect(avisos.at(-1)).toBe(false);
    dejar?.();
    expect(obs.desconectado).toBe(true);
  });

  it("sin `ResizeObserver` no vigila (el componente mide por su cuenta)", () => {
    const c: ContenedorMedible = { scrollWidth: 1, clientWidth: 1, querySelector: (() => null) as ContenedorMedible["querySelector"] };
    expect(vigilarDesborde(c, () => {}, undefined)).toBeNull();
  });

  it("las clases de foco se suman solo con desborde (estática)", () => {
    const t = fuente("src/components/ui/contenedor-desplazable.tsx");
    // 08l (QA 5): las clases del contenedor se pueden cambiar (el gráfico de Necesidades va sin borde); por defecto, las de la tabla.
    expect(t).toContain("clase = CLASE_CONTENEDOR_DESPLAZABLE,");
    expect(t).toContain("desborda ? `${clase} ${CLASE_FOCO_DESPLAZABLE}` : clase");
    expect(fuente("src/components/ui/data-table.tsx")).not.toMatch(/^"use client"/);
  });
});

describe("R15 · objetivos de 24 px en Inicio y en el menú", () => {
  it("«Llegadas», el título de la línea, «Ver cobertura» y la versión del menú llevan `min-h-6`", () => {
    const grilla = fuente("src/components/inicio/grilla-cobertura.tsx");
    expect(grilla).toMatch(/const CLASE_ENLACE = "inline-flex min-h-6 items-center /);
    expect(grilla).toMatch(/className=\{`inline-flex items-center text-xs tactil:min-h-11 min-h-6 \$\{CLASE_ENLACE\}`\}>\s*Llegadas/);
    // Contiguo a `inline-block whitespace-nowrap` (contrato de UX 9 §4.5) y con el área táctil de 44 px.
    const descuadre = fuente("src/components/inicio/linea-descuadre.tsx");
    expect(descuadre).toContain("relative inline-block whitespace-nowrap min-h-6 leading-6 ");
    expect(descuadre).toContain("tactil:after:-inset-y-3.5");
    expect(fuente("src/components/layout/sidebar.tsx")).toMatch(/className="inline-flex min-h-6 items-center rounded-sm px-1 font-mono text-\[10px\]/);
  });
});
