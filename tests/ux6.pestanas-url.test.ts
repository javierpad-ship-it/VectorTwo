import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/**
 * UX 6 · T6: las diez pantallas con la pestaña (y el foco) en la URL (ficha §3.5.2, decisión 459; R-12). Estáticas por panel y página, y
 * pintado con búsquedas de prueba (`useSearchParams` falso; los efectos no corren en `renderToStaticMarkup`, así que nada pide a la red).
 */

const nav = vi.hoisted(() => ({ busqueda: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

/** Matriz de responsables falsa: dos celdas vigentes, una del usuario U1 (así «Mis combinaciones» es el por defecto de un rol con GM). */
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const matriz = vi.hoisted(() => ({ datos: null as unknown }));
vi.mock("@/lib/responsables/use-responsables", () => ({
  useResponsables: () => ({ datos: matriz.datos, cargando: false, error: null, setError: () => {}, recargar: async () => {}, aplicarCelda: () => {} }),
}));

import { MarcasPanel } from "@/app/(app)/maestros/marcas/marcas-panel";
import { EstacionalidadPanel } from "@/app/(app)/maestros/estacionalidad/estacionalidad-panel";
import { ResponsablesPanel } from "@/app/(app)/maestros/responsables/responsables-panel";
import { TiendasPanel } from "@/app/(app)/maestros/tiendas/tiendas-panel";
import { CatalogosPanel } from "@/app/(app)/maestros/arbol/catalogos/catalogos-panel";
import { ArbolPanel } from "@/app/(app)/maestros/arbol/arbol-panel";
import { IaPanel } from "@/app/(app)/administracion/ia/ia-panel";
import { VentaStockPanel } from "@/app/(app)/planificacion/venta-stock/venta-stock-panel";
import { AgrupacionGmlePanel } from "@/app/(app)/maestros/agrupacion-gmle/agrupacion-gmle-panel";
import { ProveedoresPanel } from "@/app/(app)/compras/proveedores/proveedores-panel";
import { pestanasMarcasVisibles } from "@/app/(app)/maestros/marcas/pestanas";
import { cambiosUrlFiltro, filtroDesdeUrl } from "@/lib/responsables/pantalla";
import { cambiosUrlGmle, filtrosGmleDeUrl } from "@/lib/reportes/filtros-url";
import { FILTROS_VACIOS } from "@/lib/reportes/filtros";
import { proveedorDeUrl } from "@/components/proveedores/vista-proveedores";

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const fuente = (ruta: string) => sinComentarios(readFileSync(path.join(RAIZ, ruta), "utf8"));
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const con = (busqueda: string, el: () => ReactNode) => {
  nav.busqueda = busqueda;
  return html(el());
};
/** El texto de la pestaña seleccionada de la barra `idBase`. */
const seleccionada = (h: string, idBase: string) => h.match(new RegExp(`<button id="${idBase}-tab-([a-z]+)"[^>]*aria-selected="true"`))?.[1] ?? null;

const PANELES: { nombre: string; panel: string; pagina: string; gancho: "usePestanaUrl" | "useParametrosUrl"; estadoViejo: RegExp }[] = [
  { nombre: "Marcas", panel: "src/app/(app)/maestros/marcas/marcas-panel.tsx", pagina: "src/app/(app)/maestros/marcas/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<PestanaMarcas>/ },
  { nombre: "Tiendas", panel: "src/app/(app)/maestros/tiendas/tiendas-panel.tsx", pagina: "src/app/(app)/maestros/tiendas/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<(?:Pestana|FiltroEstado)>/ },
  { nombre: "Árbol", panel: "src/app/(app)/maestros/arbol/arbol-panel.tsx", pagina: "src/app/(app)/maestros/arbol/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<(?:Pestana|FiltroNivel)>/ },
  { nombre: "Catálogos", panel: "src/app/(app)/maestros/arbol/catalogos/catalogos-panel.tsx", pagina: "src/app/(app)/maestros/arbol/catalogos/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<Pestana>/ },
  { nombre: "Estacionalidad", panel: "src/app/(app)/maestros/estacionalidad/estacionalidad-panel.tsx", pagina: "src/app/(app)/maestros/estacionalidad/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<(?:PestanaEstacionalidad|VistaAsignacion)>|useState\(pestanaInicial\)/ },
  { nombre: "Responsables", panel: "src/app/(app)/maestros/responsables/responsables-panel.tsx", pagina: "src/app/(app)/maestros/responsables/page.tsx", gancho: "useParametrosUrl", estadoViejo: /useState<FiltroCeldas/ },
  { nombre: "Reporte GMLE", panel: "src/app/(app)/maestros/agrupacion-gmle/agrupacion-gmle-panel.tsx", pagina: "src/app/(app)/maestros/agrupacion-gmle/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<(?:Pestana|FiltrosGmle)>/ },
  { nombre: "Venta y stock", panel: "src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx", pagina: "src/app/(app)/planificacion/venta-stock/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<Pestana>/ },
  { nombre: "Motor de IA", panel: "src/app/(app)/administracion/ia/ia-panel.tsx", pagina: "src/app/(app)/administracion/ia/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<Pestana>/ },
  { nombre: "Proveedores", panel: "src/app/(app)/compras/proveedores/proveedores-panel.tsx", pagina: "src/app/(app)/compras/proveedores/page.tsx", gancho: "usePestanaUrl", estadoViejo: /useState<Vista>/ },
];

describe("R-12 · estática por panel", () => {
  for (const p of PANELES) {
    it(`${p.nombre}: usa el gancho, sin \`useState\` de pestaña, sin router y con \`Suspense\` + \`EsqueletoPagina\` en la página`, () => {
      const panel = fuente(p.panel);
      expect(panel).toContain(`${p.gancho}`);
      expect(panel).toContain('from "@/lib/url/use-parametros-url"');
      expect(panel).not.toMatch(p.estadoViejo);
      expect(panel).not.toMatch(/\bsetPestana\b/);
      expect(panel).not.toMatch(/router\.(?:push|replace)|useRouter/);
      const pagina = fuente(p.pagina);
      expect(pagina).toContain('import { EsqueletoPagina } from "@/components/ui/esqueleto";');
      expect(pagina).toContain("<Suspense fallback={<EsqueletoPagina />}>");
    });
  }

  it("el detalle de un proveedor ya no guarda la pestaña: la recibe de quien lo usa", () => {
    const d = fuente("src/components/proveedores/detalle-proveedor.tsx");
    expect(d).not.toMatch(/useState/);
    expect(d).toContain("onCambiar={onPestana}");
  });

  it("Marcas, Estacionalidad y Responsables ya no leen `searchParams` en la página", () => {
    for (const r of ["src/app/(app)/maestros/marcas/page.tsx", "src/app/(app)/maestros/estacionalidad/page.tsx", "src/app/(app)/maestros/responsables/page.tsx"]) {
      expect(fuente(r), r).not.toContain("searchParams");
    }
  });

  it("Tiendas recarga Ubicaciones ignoradas al entrar en la pestaña, también por la URL (Atrás)", () => {
    const t = fuente("src/app/(app)/maestros/tiendas/tiendas-panel.tsx");
    expect(t).toMatch(/const entra = pestana === "ignoradas" && pestanaAnterior\.current !== "ignoradas";/);
    expect(t).toContain("if (entra && ubicaciones) void ubicaciones.recargar();");
  });

  it("Venta y stock relee los mapeos al entrar en la pestaña, también por la URL (Atrás/Adelante; QA H5), una sola vez por entrada", () => {
    const t = fuente("src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx");
    expect(t).toMatch(/const entra = pestana === "mapeos" && pestanaAnterior\.current !== "mapeos";/);
    expect(t).toContain("if (entra) void recargarMapeos();");
    // El clic ya no relee por su cuenta (si no, serían dos lecturas): lo hace el efecto.
    expect(t).toContain("const elegirPestana = useCallback((p: Pestana) => cambiarPestana(p), [cambiarPestana]);");
    expect(t.match(/recargarMapeos\(\)/g)).toHaveLength(1);
  });

  it("Venta y stock: Cargar sigue montada con `hidden` (cambiar de pestaña no pierde el archivo)", () => {
    expect(fuente("src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx")).toContain('<div hidden={pestana !== "cargar"}>');
  });
});

describe("R-12 · pintado con búsquedas de prueba", () => {
  it("Marcas `?pestana=gml&nodo=n1` abre «Marcas relevantes por GML» con ese nodo (vista por GML)", () => {
    const h = con("pestana=gml&nodo=n1", () => createElement(MarcasPanel, { rol: "planner" }));
    expect(seleccionada(h, "marcas")).toBe("gml");
    // Con nodo y sin marca, GmlTab abre en la vista por GML (`foco.nodoId && !foco.marcaId`).
    const vista = (x: string) => x.match(/aria-label="Vista de marcas relevantes"[\s\S]*?<button[^>]*aria-pressed="true"[^>]*>([^<]+)/)?.[1];
    expect(vista(h)).toBe("Por GML");
    // Con `marca`, en cambio, abre la vista por marca.
    expect(vista(con("pestana=gml&marca=m1", () => createElement(MarcasPanel, { rol: "planner" })))).toBe("Por marca");
  });

  it("Marcas sin `?pestana=` abre la por defecto («Marcas»), que no se escribe", () => {
    expect(seleccionada(con("", () => createElement(MarcasPanel, { rol: "planner" })), "marcas")).toBe("marcas");
  });

  it("Marcas `?pestana=conjuntos` sin `puedeEditar` abre la por defecto (y la barra no ofrece Conjuntos)", () => {
    const h = con("pestana=conjuntos&cabeza=c1", () => createElement(MarcasPanel, { rol: "comprador" }));
    expect(seleccionada(h, "marcas")).toBe("marcas");
    expect(h).not.toContain('id="marcas-tab-conjuntos"');
    expect(pestanasMarcasVisibles(false)).toEqual(["agrupaciones", "marcas", "importar"]);
    expect(pestanasMarcasVisibles(true)).toEqual(["agrupaciones", "marcas", "conjuntos", "gml", "importar"]);
    // Con `puedeEditar`, la misma URL abre Conjuntos.
    expect(seleccionada(con("pestana=conjuntos", () => createElement(MarcasPanel, { rol: "planner" })), "marcas")).toBe("conjuntos");
  });

  it("Estacionalidad `?pestana=faltantes` abre Faltantes; una inventada, el Mapa", () => {
    expect(seleccionada(con("pestana=faltantes", () => createElement(EstacionalidadPanel, { rol: "planner" })), "estacionalidad")).toBe("faltantes");
    expect(seleccionada(con("pestana=otra", () => createElement(EstacionalidadPanel, { rol: "planner" })), "estacionalidad")).toBe("mapa");
  });

  it("Tiendas, Catálogos, IA y Venta y stock abren la pestaña de la URL", () => {
    expect(seleccionada(con("pestana=calendario", () => createElement(TiendasPanel, { rol: "planner" })), "tiendas")).toBe("calendario");
    expect(seleccionada(con("pestana=mundos", () => createElement(CatalogosPanel, { rol: "planner" })), "catalogos")).toBe("mundos");
    expect(seleccionada(con("pestana=uso", () => createElement(IaPanel)), "ia")).toBe("uso");
    expect(seleccionada(con("pestana=cargas", () => createElement(VentaStockPanel)), "venta-stock")).toBe("cargas");
  });

  it("Árbol: `?pestana=importar` abre Importar para quien edita; el comprador sigue sin barra de pestañas", () => {
    expect(seleccionada(con("pestana=importar", () => createElement(ArbolPanel, { rol: "planner" })), "arbol")).toBe("importar");
    const comprador = con("pestana=importar", () => createElement(ArbolPanel, { rol: "comprador" }));
    expect(comprador).not.toContain('role="tablist"');
    expect(comprador).not.toContain("Qué importar");
  });

  it("Reporte GMLE: sin datos no pinta la barra, pero lee la pestaña sin romper", () => {
    expect(con("pestana=anomalias&genericas=1", () => createElement(AgrupacionGmlePanel))).toContain("Revisión de estacionalidad por línea");
  });

  describe("Responsables", () => {
    const celda = (genero: string, responsable: string | null) => ({
      genero_id: genero,
      mundo_id: "m1",
      vigente: true,
      lineas: 1,
      responsable: responsable ? { id: responsable, nombre: responsable === U1 ? "C1" : "C2", email: "x@ejemplo.test", rol: "comprador", activo: true } : null,
      faltante: false,
      motivo_faltante: null,
    });
    const datos = {
      generos: [
        { id: "g1", codigo: "H", nombre: "HOMBRE", orden: 1, activo: true },
        { id: "g2", codigo: "M", nombre: "MUJER", orden: 2, activo: true },
      ],
      mundos: [{ id: "m1", codigo: "U", nombre: "URBANO", orden: 1, activo: true }],
      celdas: [celda("g1", U1), celda("g2", U2)],
      asignables: [],
      compradores: [],
      resumen: { combinaciones: 2, con_responsable: 2, faltantes: 0, faltantes_sin_responsable: 0, faltantes_responsable_inactivo: 0, faltantes_responsable_no_comprador: 0, faltantes_sin_lineas: 0, por_responsable: [] },
    };
    const chipActivo = (h: string) => h.match(/aria-label="Filtrar combinaciones"[\s\S]*?<button[^>]*aria-pressed="true"[^>]*>([^<]+)/)?.[1] ?? null;
    const panel = () => createElement(ResponsablesPanel, { rol: "comprador", usuarioId: U1 });

    it("sin parámetros, un rol con GM asignados abre en «Mis combinaciones» (el por defecto de hoy)", () => {
      matriz.datos = datos;
      expect(chipActivo(con("", panel))).toBe("Mis combinaciones");
    });

    it("`?filtro=todas` para un rol con GM abre «Todas» (sobrevive a la recarga)", () => {
      matriz.datos = datos;
      expect(chipActivo(con("filtro=todas", panel))).toBe("Todas");
    });

    it("`?filtro=faltantes&responsable=<id>` abre el filtro por ese usuario (manda `responsable`)", () => {
      matriz.datos = datos;
      const h = con(`filtro=faltantes&responsable=${U2}`, panel);
      expect(chipActivo(h)).toBeNull();
      expect(filtroDesdeUrl("faltantes", U2)).toEqual({ responsable: U2 });
    });

    it("`filtroDesdeUrl`: `responsable` (UUID) manda; `filtro` solo con sus tres valores; si no, `null` (el por defecto)", () => {
      expect(filtroDesdeUrl(null, U1)).toEqual({ responsable: U1 });
      expect(filtroDesdeUrl("todas", null)).toBe("todas");
      expect(filtroDesdeUrl("faltantes", null)).toBe("faltantes");
      expect(filtroDesdeUrl("sin_responsable", "no-es-uuid")).toBe("sin_responsable");
      expect(filtroDesdeUrl("otro", null)).toBeNull();
      expect(filtroDesdeUrl(null, "<script>")).toBeNull();
      expect(filtroDesdeUrl(null, null)).toBeNull();
    });

    it("`cambiosUrlFiltro`: un chip escribe su valor (también «Todas») y borra el otro parámetro", () => {
      expect(cambiosUrlFiltro("todas")).toEqual({ filtro: "todas", responsable: null });
      expect(cambiosUrlFiltro("sin_responsable")).toEqual({ filtro: "sin_responsable", responsable: null });
      expect(cambiosUrlFiltro({ responsable: U1 })).toEqual({ filtro: null, responsable: U1 });
    });
  });
});

describe("R-12 · funciones puras de Reporte GMLE y Proveedores", () => {
  it("`filtrosGmleDeUrl` lee los siete filtros y descarta lo que no reconoce", () => {
    const p = new URLSearchParams("agrupacion=VALOR&genero=HOMBRE&mundo=URBANO&nivel=GMLE&anomalia=otra&genericas=1&solo_anomalias=0");
    expect(filtrosGmleDeUrl((k) => p.get(k))).toEqual({ agrupacion: "VALOR", genero: "HOMBRE", mundo: "URBANO", nivel: "GMLE", anomalia: "todas", soloGenericas: true, soloAnomalias: false });
    const vacio = filtrosGmleDeUrl(() => null);
    expect(vacio).toMatchObject({ agrupacion: "", genero: "", mundo: "", nivel: "", anomalia: "todas", soloGenericas: false, soloAnomalias: false });
    expect(vacio).not.toHaveProperty("texto");
    expect(filtrosGmleDeUrl((k) => (k === "nivel" ? "XYZ" : null)).nivel).toBe("");
  });

  it("`cambiosUrlGmle` borra lo vacío, «todas» y los interruptores apagados; el texto y los inactivos no van a la URL", () => {
    expect(cambiosUrlGmle({ agrupacion: "a1", anomalia: "todas", soloGenericas: true, soloAnomalias: false })).toEqual({ agrupacion: "a1", anomalia: null, genericas: "1", solo_anomalias: null });
    expect(cambiosUrlGmle({ texto: "denim", incluirInactivos: true })).toEqual({});
    expect(cambiosUrlGmle(FILTROS_VACIOS)).toEqual({ agrupacion: null, genero: null, mundo: null, nivel: null, anomalia: null, genericas: null, solo_anomalias: null });
  });

  it("`proveedorDeUrl`: lista sin parámetro; aviso si no es un id o si la lista ya cargó sin él; si no, el detalle", () => {
    const P1 = "33333333-3333-4333-8333-333333333333";
    const cargada = { cargando: false, error: null, datos: [{ id: P1 }] };
    expect(proveedorDeUrl(null, cargada)).toEqual({ tipo: "lista" });
    expect(proveedorDeUrl(P1, cargada)).toEqual({ tipo: "detalle", id: P1 });
    expect(proveedorDeUrl("../usuarios", cargada)).toEqual({ tipo: "no_existe" });
    expect(proveedorDeUrl(U1, cargada)).toEqual({ tipo: "no_existe" });
    expect(proveedorDeUrl(U1, { ...cargada, cargando: true })).toEqual({ tipo: "detalle", id: U1 });
    expect(proveedorDeUrl(U1, { cargando: false, error: "sin red", datos: [] })).toEqual({ tipo: "detalle", id: U1 });
  });

  it("Proveedores pinta la lista con el aviso cuando `?proveedor=` no es un id", () => {
    const h = con("proveedor=no-es-id", () => createElement(ProveedoresPanel, { rol: "comprador" }));
    expect(h).toContain("No encontramos el proveedor del enlace");
    expect(h).toContain("<h1");
  });
});
