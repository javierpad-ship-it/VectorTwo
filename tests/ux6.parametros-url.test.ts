import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { consultaCon, normalizarOpcion, planCambioPestana } from "../src/lib/url/parametros-url";

/** UX 6 · T5: funciones puras de las pestañas en la URL (ficha §3.5.1, decisión 459; R-11). */

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("R-11 · `consultaCon`", () => {
  it("borra con `null`, `undefined`, `\"\"` o el valor por defecto", () => {
    expect(consultaCon("a=1&b=2&c=3&d=4", { a: null, b: undefined, c: "" })).toBe("d=4");
    expect(consultaCon("pestana=gml&x=1", { pestana: "marcas" }, { pestana: "marcas" })).toBe("x=1");
    expect(consultaCon("", { estado: "todos" }, { estado: "todos" })).toBe("");
    // Una clave que no está y se borra no deja rastro.
    expect(consultaCon("x=1", { nada: null })).toBe("x=1");
  });

  it("conserva el resto en su orden, cambia en su sitio y suma las nuevas al final", () => {
    expect(consultaCon("a=1&pestana=x&b=2", { pestana: "y" })).toBe("a=1&pestana=y&b=2");
    expect(consultaCon("a=1&b=2", { c: "3", a: "9" })).toBe("a=9&b=2&c=3");
    expect(consultaCon("?a=1", { b: "2" })).toBe("a=1&b=2");
  });

  it("vacía y sin cambios devuelve la misma consulta normalizada", () => {
    expect(consultaCon("", {})).toBe("");
    expect(consultaCon("a=1&b=2", {})).toBe("a=1&b=2");
    expect(consultaCon("", { a: "con espacio" })).toBe("a=con+espacio");
  });
});

describe("R-11 · `normalizarOpcion`", () => {
  const visibles = ["marcas", "agrupaciones", "gml"] as const;
  it("la pedida si es visible", () => expect(normalizarOpcion("gml", visibles, "marcas")).toBe("gml"));
  it("una no visible (otro rol) o inventada → la por defecto", () => {
    expect(normalizarOpcion("conjuntos", visibles, "marcas")).toBe("marcas");
    expect(normalizarOpcion("<script>", visibles, "marcas")).toBe("marcas");
  });
  it("nula → la por defecto", () => expect(normalizarOpcion(null, visibles, "marcas")).toBe("marcas"));
  it("con la por defecto no visible → la primera visible", () => {
    expect(normalizarOpcion(null, ["agrupaciones", "gml"] as const, "marcas" as "marcas" | "agrupaciones" | "gml")).toBe("agrupaciones");
    expect(normalizarOpcion("otra", ["arbol"] as const, "arbol")).toBe("arbol");
  });
});

describe("R-11 · `planCambioPestana`", () => {
  type P = "marcas" | "conjuntos" | "gml";
  const propios = { gml: ["marca", "nodo"], conjuntos: ["cabeza"] } as const;

  it("otra pestaña → `push` y sin los parámetros propios de las otras", () => {
    expect(planCambioPestana<P>({ actual: "pestana=gml&marca=m1&nodo=n1&x=1", destino: "conjuntos", porDefecto: "marcas", propios })).toEqual({
      consulta: "pestana=conjuntos&x=1",
      modo: "push",
    });
    expect(planCambioPestana<P>({ actual: "pestana=conjuntos&cabeza=c1", destino: "gml", porDefecto: "marcas", propios, extra: { nodo: "n2" } })).toEqual({
      consulta: "pestana=gml&nodo=n2",
      modo: "push",
    });
  });

  it("destino por defecto → sin `pestana` (y sin los propios de las otras)", () => {
    expect(planCambioPestana<P>({ actual: "pestana=gml&nodo=n1", destino: "marcas", porDefecto: "marcas", propios })).toEqual({ consulta: "", modo: "push" });
  });

  it("misma pestaña con `extra` → `replace`", () => {
    expect(planCambioPestana<P>({ actual: "pestana=gml&nodo=n1", destino: "gml", porDefecto: "marcas", propios, extra: { nodo: "n2", marca: "m1" } })).toEqual({
      consulta: "pestana=gml&nodo=n2&marca=m1",
      modo: "replace",
    });
    // En la por defecto, también: el filtro cambia sin escribir la pestaña.
    expect(planCambioPestana({ actual: "", destino: "tiendas", porDefecto: "tiendas", extra: { estado: "activas" } })).toEqual({ consulta: "estado=activas", modo: "replace" });
  });

  it("nada que cambiar → `null`", () => {
    expect(planCambioPestana<P>({ actual: "pestana=gml&nodo=n1", destino: "gml", porDefecto: "marcas", propios })).toEqual({ consulta: "pestana=gml&nodo=n1", modo: null });
    expect(planCambioPestana<P>({ actual: "", destino: "marcas", porDefecto: "marcas", propios })).toEqual({ consulta: "", modo: null });
    expect(planCambioPestana<P>({ actual: "pestana=gml&nodo=n1", destino: "gml", porDefecto: "marcas", propios, extra: { nodo: "n1" } }).modo).toBeNull();
  });

  it("`vigente` (la pestaña normalizada por rol) manda sobre la de la URL", () => {
    // La URL pide `conjuntos`, pero el rol no la ve y se muestra `marcas`: pulsar «Marcas» no cambia lo que se ve (no hace `push`), solo
    // limpia la URL con `replace`.
    expect(planCambioPestana<P>({ actual: "pestana=conjuntos&cabeza=c1", destino: "marcas", porDefecto: "marcas", propios, vigente: "marcas" })).toEqual({
      consulta: "",
      modo: "replace",
    });
    expect(planCambioPestana<P>({ actual: "pestana=conjuntos", destino: "gml", porDefecto: "marcas", propios, vigente: "marcas" }).modo).toBe("push");
  });

  it("un parámetro propio de la pestaña de destino no se borra aunque otra lo comparta", () => {
    const compartidos = { a: ["vista"], b: ["vista", "otra"] } as const;
    expect(planCambioPestana<"a" | "b" | "c">({ actual: "pestana=b&vista=x&otra=1", destino: "a", porDefecto: "c", propios: compartidos })).toEqual({
      consulta: "pestana=a&vista=x",
      modo: "push",
    });
  });
});

describe("R-11 · el gancho solo ejecuta el plan, con la History API", () => {
  const gancho = sinComentarios(readFileSync(path.join(RAIZ, "src/lib/url/use-parametros-url.ts"), "utf8"));
  it("lee con `useSearchParams`, escribe con `pushState`/`replaceState` y nunca con el router", () => {
    expect(gancho).toMatch(/^\s*"use client";/);
    expect(gancho).toContain("useSearchParams() as URLSearchParams | null");
    expect(gancho).toContain('window.history.pushState(null, "", url)');
    expect(gancho).toContain('window.history.replaceState(null, "", url)');
    expect(gancho).not.toMatch(/useRouter|router\.(push|replace)/);
    expect(gancho).toContain("normalizarOpcion(valor(\"pestana\"), visibles, porDefecto)");
    expect(gancho).toContain("const vigente = normalizarOpcion(new URLSearchParams(actual).get(\"pestana\"), visibles, porDefecto);");
    expect(gancho).toContain("planCambioPestana({ actual, destino, porDefecto, propios, extra, vigente })");
    expect(gancho).toContain("if (plan.modo !== null) escribir(plan.consulta, plan.modo);");
  });
});
