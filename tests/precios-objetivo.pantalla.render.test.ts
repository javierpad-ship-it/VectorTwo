import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormularioPrecio } from "../src/components/precios-objetivo/formulario-precio";
import { ReportePrecios } from "../src/components/precios-objetivo/importar-precios";
import { PanelParametros, RUTA_PROVEEDORES } from "../src/components/precios-objetivo/panel-parametros";
import { FiltrosTabla, TablaPrecios } from "../src/components/precios-objetivo/tabla-precios";
import { contarPorEstado, filasVista, FILTROS_VACIOS, resumenGrupos } from "../src/components/precios-objetivo/vista";
import type { ReporteImportacionPreciosApi } from "../src/lib/precios-objetivo/tipos-api";
import { IDS, PARAMETROS_V1, tablaEjemplo } from "./precios-objetivo.pantalla.fixture";

/** Humo de render con datos sintéticos: los componentes de M15 no lanzan y los textos clave de la ficha 15 §4 salen. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const vista = filasVista(tablaEjemplo());
const resumen = resumenGrupos(vista);
const tabla = (puedeEditar: boolean, ancha: boolean, filas = vista) => html(createElement(TablaPrecios, { filas, resumen, puedeEditar, ancha, vacio: "Nada.", onAccion: noop }));
const botones = (h: string) => [...h.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

describe("tabla de precios (pantalla ancha)", () => {
  const h = tabla(true, true);

  it("columnas de la ficha y grupos por género × mundo con su resumen", () => {
    for (const t of ["Línea", "Agrupación", "PVP máx · mín", "Marcaje", "Perú (S/)", "Panamá (US$)", "USA (US$)", "Europa (€)", "Asia (US$)", "Acciones"]) expect(h).toContain(t);
    expect(h).toContain("HOMBRE · URBANO · definidas 1 de 2");
    expect(h).toContain("MUJER · CASUAL · definidas 1 de 2");
  });

  it("PVP, marcaje con tercer decimal solo si ≠ 0 y los cinco orígenes; Perú con IGV debajo", () => {
    expect(h).toContain("S/ 99.90 · S/ 49.90");
    expect(h).toContain(">2.50<");
    expect(h).toContain(">2.569<");
    for (const t of ["33.86 – 16.92", "con IGV 39.96 – 19.96", "7.74 – 3.87", "7.17 – 3.58", "6.35 – 3.17", "7.44 – 3.72"]) expect(h).toContain(t);
    expect(h).toContain("Sin definir");
  });

  it("insignias «Del plan», «Fuera de vigencia» y «Quitada»", () => {
    expect(h).toContain("Del plan");
    expect(h).toContain("Fuera de vigencia");
    expect(h).toContain("Quitada");
  });

  it("acciones según el estado para admin y planner", () => {
    const b = botones(h);
    expect(b.filter((x) => x === "Definir")).toHaveLength(2); // sin definir + quitada (reactivar)
    expect(b.filter((x) => x === "Editar")).toHaveLength(2);
    expect(b.filter((x) => x === "Quitar")).toHaveLength(3);
    expect(b.filter((x) => x === "Historial")).toHaveLength(4);
  });

  it("el comprador no ve ningún botón de escritura, solo [Historial]", () => {
    const b = botones(tabla(false, true));
    for (const x of ["Definir", "Editar", "Quitar"]) expect(b).not.toContain(x);
    expect(b.filter((x) => x === "Historial")).toHaveLength(4);
  });
});

describe("tarjetas (390 px)", () => {
  const h = tabla(false, false);

  it("sin tabla: una tarjeta por combinación con cinco renglones, uno por origen", () => {
    expect(h).not.toContain("<table");
    const tarjeta = h.split("<li").find((x) => x.includes("Objetivos de HOMBRE · URBANO · DENIM × RECONOCIDO")) ?? "";
    expect(tarjeta.match(/<dt/g)).toHaveLength(5);
    for (const t of ["Perú (S/)", "Panamá (US$)", "USA (US$)", "Europa (€)", "Asia (US$)", "33.86 – 16.92", "con IGV 39.96 – 19.96"]) expect(tarjeta).toContain(t);
  });

  it("nada fuerza un ancho mayor que la pantalla: sin anchos mínimos ni desborde, la rejilla encoge", () => {
    expect(h).not.toMatch(/min-w-\[|w-\[\d{3,}px\]|overflow-x-auto/);
    expect(h).toContain("grid-cols-[auto_minmax(0,1fr)]");
    expect(h).toContain("min-w-0");
  });

  it("el comprador no ve botones de escritura en las tarjetas", () => {
    for (const x of ["Definir", "Editar", "Quitar"]) expect(botones(h)).not.toContain(x);
    expect(botones(tabla(true, false))).toContain("Definir");
  });
});

describe("filtros", () => {
  it("búsqueda por línea siempre visible y los cinco estados con su conteo", () => {
    const h = html(
      createElement(FiltrosTabla, {
        filtros: FILTROS_VACIOS,
        estado: "definidas",
        conteos: contarPorEstado(vista),
        generos: [
          { id: IDS.hombre, nombre: "HOMBRE" },
          { id: IDS.mujer, nombre: "MUJER" },
        ],
        mundos: [
          { id: IDS.urbano, nombre: "URBANO" },
          { id: IDS.casual, nombre: "CASUAL" },
        ],
        agrupaciones: [
          { id: IDS.ultraLow, nombre: "ULTRA LOW" },
          { id: IDS.reconocido, nombre: "RECONOCIDO" },
        ],
        onCambiar: noop,
      })
    );
    expect(h).toContain("Buscar línea");
    expect(h).toContain('type="search"');
    for (const t of ["Todas", "Definidas", "Sin definir", "Del plan sin definir", "Fuera de vigencia"]) expect(h).toContain(t);
    expect(h).toMatch(/aria-pressed="true"[^>]*>Definidas/);
    expect(h).toContain('aria-label="Filtrar por agrupación de marca"');
  });
});

describe("formulario", () => {
  it("reactivar abre prellenado con los últimos valores y la vista previa con la versión de parámetros", () => {
    const quitada = vista.find((x) => x.estado === "quitada");
    if (!quitada) throw new Error("sin quitada");
    const h = html(createElement(FormularioPrecio, { modo: { tipo: "reactivar", fila: quitada }, parametros: PARAMETROS_V1, onGuardado: noop, onRecargar: noop, onCerrar: noop }));
    expect(h).toContain('value="129.90"');
    expect(h).toContain('value="39.90"');
    expect(h).toContain('value="2.60"');
    expect(h).toContain("solo outlet");
    expect(h).toContain("Vista previa · parámetros v1");
    expect(h).toContain("CV esperado");
    expect(h).toContain("con IGV");
  });

  it("definir arranca vacío y sin vista previa", () => {
    const sin = vista.find((x) => x.estado === "sin_definir");
    if (!sin) throw new Error("sin fila");
    const h = html(createElement(FormularioPrecio, { modo: { tipo: "definir", fila: sin }, parametros: PARAMETROS_V1, onGuardado: noop, onRecargar: noop, onCerrar: noop }));
    expect(h).toContain("Definir precio objetivo");
    expect(h).toContain("Escribe los dos PVP y el marcaje");
  });
});

describe("parámetros", () => {
  const datos = { vigente: PARAMETROS_V1, versiones: [PARAMETROS_V1], proveedores_sin_pais: 6 };
  const props = { datos, cargando: false, error: null, definidas: 2, ejemplo: null, onGuardado: noop, onRecargar: noop };

  it("versión vigente con los cinco orígenes y su moneda, aviso de proveedores sin país con enlace a Proveedores", () => {
    const h = html(createElement(PanelParametros, { ...props, puedeEditar: true }));
    expect(h).toContain("Versión vigente: v1");
    for (const t of ["Perú", "Panamá", "USA", "Europa", "Asia", "PEN", "USD", "EUR", "1.35", "3.50", "4.10", "18 %"]) expect(h).toContain(t);
    expect(h).toContain("6 proveedores activos sin país");
    expect(h).toContain(`href="${RUTA_PROVEEDORES}"`);
    expect(h).toContain("La asignación de países a orígenes llega en la siguiente entrega.");
    expect(h).toContain("Guardar nueva versión");
  });

  it("el comprador no ve [Guardar nueva versión]", () => {
    expect(html(createElement(PanelParametros, { ...props, puedeEditar: false }))).not.toContain("Guardar nueva versión");
  });
});

describe("reporte de importación", () => {
  const reporte: ReporteImportacionPreciosApi = {
    modo: "previsualizar",
    huella: "0123456789abcdef0123456789abcdef",
    parametros_version: 1,
    resumen: { crear: 1, editar: 0, reactivar: 0, sin_cambios: 0, sin_valores: 0, errores: 1 },
    filas: [
      { fila_archivo: 1, clave: `${IDS.gmlDenim}|${IDS.ultraLow}`, accion: "crear", despues: { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null, activo: true }, avisos: [] },
      { fila_archivo: 2, clave: null, accion: "error", motivo: "gml_desconocido", mensaje: "No existe el GML HOMBRE · URBANO · DENIMS", avisos: [] },
    ],
    aviso_parametros: null,
  };

  it("con errores, filtra por errores y dice que es todo o nada", () => {
    const h = html(createElement(ReportePrecios, { reporte, nombres: new Map(), aplicado: false }));
    expect(h).toContain("No existe el GML HOMBRE · URBANO · DENIMS");
    expect(h).toContain("Es todo o nada");
    expect(h).not.toContain("S/ 99.90");
  });

  it("una combinación que no está en la tabla muestra el texto del archivo en vez de «—»", () => {
    const conNoVigente: ReporteImportacionPreciosApi = {
      ...reporte,
      filas: [{ fila_archivo: 1, clave: `${IDS.gmlPolo}|${IDS.reconocido}`, accion: "error", motivo: "gml_no_vigente", avisos: [] }],
    };
    const filasArchivo = [{ genero: "HOMBRE", mundo: "URBANO", linea: "POLOS", agrupacion_marca: "RECONOCIDO", pvp_maximo: "59.90", pvp_minimo: "29.90", marcaje: "2.5", nota: "" }];
    const h = html(createElement(ReportePrecios, { reporte: conNoVigente, nombres: new Map(), filasArchivo, aplicado: false }));
    expect(h).toContain("HOMBRE · URBANO · POLOS × RECONOCIDO");
  });
});
