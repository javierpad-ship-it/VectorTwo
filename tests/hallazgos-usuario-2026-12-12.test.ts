import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ListaLotes } from "../src/app/(app)/planificacion/mesa/escritura-mesa";
import { nombreLaminaHistorial } from "../src/app/(app)/planificacion/mesa/vista-escritura";
import { consultaFiltrosLista, FILTROS_VACIOS, leerFiltrosLista, type FiltrosLista } from "../src/app/(app)/planificacion/marcas-barrer/vista";
import { Tabs } from "../src/components/ui/tabs";
import { hayFiltrosAparteDelAlcance, quitarFiltros } from "../src/components/compras/filtros-compartidos";
import { leerParametrosFlujo } from "../src/components/compras/vista-flujo";
import { sugerirConjuntos } from "../src/lib/marcas/conjuntos/similitud";
import { historialApi, laminaDeLinea, type EscriturasProyeccion } from "../src/lib/mesa/servicio-escritura";
import type { LoteMesaApi } from "../src/lib/mesa/tipos-api";

/**
 * Hallazgos menores de las pruebas de usuario en producción (2026-12-12): historial de la Mesa con el nombre de la lámina, umbral de
 * Conjuntos con punto decimal, filtros de Marcas al barrer en la URL, «Quitar filtros» del Flujo borra la búsqueda y la barra de pestañas
 * sin desplazamiento vertical.
 */

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/planificacion/mesa",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  redirect: () => {},
}));

const fuente = (ruta: string) => readFileSync(path.resolve(__dirname, "..", ruta), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("1 · historial de escrituras de la Mesa: nombre de la lámina, no su id", () => {
  const lote = (laminas: LoteMesaApi["laminas"]): LoteMesaApi => ({
    id: U(1),
    tipo: "mesa",
    deshace_lote_id: null,
    deshecho: false,
    confirmacion_id: U(2),
    created_at: "2026-12-12T15:00:00Z",
    usuario_nombre: "Planner A",
    anio: 2026,
    resumen: { registros: 4 },
    laminas,
  });

  it("la API nombra cada lámina con su título, aunque no sea del grupo que mira la mesa", () => {
    const e: EscriturasProyeccion = {
      lotes: [{ id: U(1), tipo: "mesa", deshace_lote_id: null, confirmacion_id: U(2), created_at: "2026-12-12T15:00:00Z", usuario_nombre: "Planner A", resumen: {}, anio: 2026, perfil_id: U(4) }],
      lineas: [
        { lote_id: U(1), decision_lamina_id: U(3), resultado: "escrita", created_at: "x", fila_clave: "lamina:m-urbano-polos", valor: 10, decisiones_lamina: { lamina_id: "m-urbano-polos", version: 2, anio: 2026 } },
        { lote_id: U(1), decision_lamina_id: null, resultado: "adoptada", created_at: "x", fila_clave: "lamina:h-sin-decision", valor: 5, decisiones_lamina: null },
      ],
      deshechos: new Set(),
    } as unknown as EscriturasProyeccion;
    expect(e.lineas.map(laminaDeLinea)).toEqual(["m-urbano-polos", "h-sin-decision"]);
    const [l] = historialApi(e, new Map([["m-urbano-polos", "Polos urbanos mujer"]]));
    expect(l.laminas).toEqual([
      { lamina_id: "h-sin-decision", titulo: null, version: null, resultado: "adoptada", valor: 5 },
      { lamina_id: "m-urbano-polos", titulo: "Polos urbanos mujer", version: 2, resultado: "escrita", valor: 10 },
    ]);
  });

  it("`listarEscrituras` lee los títulos de todas las láminas del historial y, si la lectura falla, sale igual sin títulos (QA 0.34.1)", () => {
    const s = fuente("src/lib/mesa/servicio-simular.ts");
    expect(s).toMatch(/leerTitulosLaminas\(d, e\.data\.lineas\.map\(laminaDeLinea\)\)/);
    expect(s).toMatch(/historialApi\(e\.data, t\.error \? new Map\(\) : t\.data\)/);
    expect(s).not.toMatch(/fallaDb\(t\.error/);
  });

  it("la pantalla usa el título de la API, luego el de la mesa cargada y solo al final el id", () => {
    expect(nombreLaminaHistorial({ lamina_id: "m-urbano-polos", titulo: "Polos urbanos mujer" }, {})).toBe("Polos urbanos mujer");
    expect(nombreLaminaHistorial({ lamina_id: "m-urbano-polos", titulo: null }, { "m-urbano-polos": "De la mesa" })).toBe("De la mesa");
    expect(nombreLaminaHistorial({ lamina_id: "m-urbano-polos" }, {})).toBe("m-urbano-polos");
    // La mesa mira Hombre (sus `titulos` no traen láminas de Mujer): el historial igual muestra el nombre.
    const s = html(
      createElement(ListaLotes, {
        lotes: [lote([{ lamina_id: "m-urbano-polos", titulo: "Polos urbanos mujer", version: 2, resultado: "escrita", valor: 10 }])],
        titulos: { "h-urbano-polos": "Polos urbanos" },
        ocupado: false,
        onDeshacer: () => {},
      }),
    );
    expect(s).toContain("Polos urbanos mujer v2 (escrita)");
    expect(s).not.toContain("m-urbano-polos");
  });
});

describe("3 · Conjuntos: el parecido mínimo con punto decimal (es-PE de la app)", () => {
  it("el selector muestra 0.5, no 0,5", () => {
    const s = fuente("src/app/(app)/maestros/marcas/sugerencias-conjuntos.tsx");
    expect(s).not.toMatch(/replace\("\.", ","\)/);
    expect(s).toContain("formatearDecimal(Number(u), 1)");
  });
  it("la razón «similar» que manda la API también va con punto", () => {
    const m = (id: string, nombre: string) => ({ id, nombre, activo: true, conjunto_marca_id: null, agrupacion_marca_id: U(9), agrupacion_nombre: "A" });
    const grupos = sugerirConjuntos([m(U(1), "DELTA"), m(U(2), "DELTO")], 0.5);
    expect(grupos[0]?.razones.map((r) => r.detalle)).toContain("similar 0.75");
  });
});

describe("4 · Marcas al barrer: los filtros de la lista viven en la URL", () => {
  const leer = (q: string) => leerFiltrosLista((k) => new URLSearchParams(q).get(k));
  it("sin parámetros, todo en «Todas»; lo inválido cae al defecto", () => {
    expect(leer("")).toEqual(FILTROS_VACIOS);
    expect(leer("modalidad=por_gml&agrupacion=x&f_genero=1&solo=zzz")).toEqual(FILTROS_VACIOS);
  });
  it("consultaFiltrosLista y leerFiltrosLista son inversas (la modalidad sobrevive a abrir una marca y volver)", () => {
    const f: FiltrosLista = { modalidad: "mixta", agrupacion: U(1), genero: U(2), mundo: U(3), linea: U(4), solo: ["sin_reparto", "inestables"] };
    expect(leer(consultaFiltrosLista(f))).toEqual(f);
    expect(consultaFiltrosLista({ ...FILTROS_VACIOS, modalidad: "barrido" })).toBe("modalidad=barrido");
    expect(consultaFiltrosLista(FILTROS_VACIOS)).toBe("");
  });
  it("el panel escribe los filtros en cada cambio de URL (también al abrir y al volver) y la lista ya no los guarda en estado local", () => {
    const panel = fuente("src/app/(app)/planificacion/marcas-barrer/marcas-barrer-panel.tsx");
    expect(panel).toContain("consultaFiltrosLista(f)");
    expect(panel).toContain("leerFiltrosLista((k) => search.get(k))");
    const lista = fuente("src/app/(app)/planificacion/marcas-barrer/lista-marcas.tsx");
    expect(lista).not.toMatch(/useState<FiltrosLista>/);
  });
});

describe("5 · Flujo mensual: «Quitar filtros» borra también la búsqueda", () => {
  it("quita el texto buscado y la búsqueda sola ya habilita el botón", () => {
    const p = { ...leerParametrosFlujo((k) => new URLSearchParams("q=jean").get(k)), mio: null as boolean | null };
    expect(hayFiltrosAparteDelAlcance("flujo", p)).toBe(true);
    const r = quitarFiltros("flujo", p);
    expect(r.q).toBe("");
    expect(hayFiltrosAparteDelAlcance("flujo", r)).toBe(false);
  });
});

describe("7 · Tabs: desplazamiento solo horizontal (sin barra ▲▼ en ventanas angostas)", () => {
  it("la barra lleva overflow-x-auto y overflow-y-hidden", () => {
    const s = html(createElement(Tabs<"a" | "b">, { items: [{ id: "a", label: "A" }, { id: "b", label: "B" }], activa: "a", onCambiar: () => {}, etiqueta: "Pestañas" }));
    const barra = s.slice(0, s.indexOf(">") + 1);
    expect(barra).toContain('role="tablist"');
    expect(barra).toContain("overflow-x-auto");
    expect(barra).toContain("overflow-y-hidden");
  });
});
