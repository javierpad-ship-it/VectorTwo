import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  AvisosFiltros,
  BarraFiltros,
  BotonQuitarFiltros,
  ConteoFiltros,
  EtiquetasFiltros,
  FiltroAlcance,
  FiltrosArbol,
  SelectFiltroId,
  TEXTO_CARGANDO_VALOR,
  TEXTO_SIN_FILAS,
  TEXTO_SIN_FILAS_CORTO,
  textoConteo,
  textoEtiquetaRango,
  textoEtiquetaVarios,
  textosMasFiltros,
  valorDeFiltro,
} from "@/components/compras/barra-filtros";
import { alcanceInicial, AVISO_FILTRO_NO_ENCONTRADO, AVISO_LINEA_FUERA_DE_CASCADA } from "@/components/compras/filtros-compartidos";

/**
 * UX 3 · T6: las piezas comunes de la barra de filtros de Compras (ficha `docs/modulos/ux3-filtros-y-menu.md`, §4.1, §4.3, §4.4 y §5.5). Render
 * de servidor sin DOM: chips con «Mis…» primero y solo si se ofrece el alcance, la opción provisional de un id sin filas (405), etiquetas con
 * `aria-label`, «Quitar filtros» solo si hay algo, «Más filtros (n)» con `aria-expanded`/`aria-controls` y ningún encabezado.
 */

const MUJER = "11111111-1111-4111-8111-111111111111";
const HOMBRE = "22222222-2222-4222-8222-222222222222";
const URBANO = "33333333-3333-4333-8333-333333333333";
const DENIM = "44444444-4444-4444-8444-444444444444";
const AJENO = "99999999-9999-4999-8999-999999999999";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const sinEncabezados = (h: string) => expect(h).not.toMatch(/<h[1-6][\s>]/);
const nada = () => {};

describe("FiltroAlcance (§4.1, decisiones 406 y 418)", () => {
  it("no se pinta si la persona no tiene el alcance (admin, planner, o sin GM)", () => {
    for (const [rol, combinaciones] of [
      ["admin", 2],
      ["planner", 2],
      ["comprador", 0],
      ["gerente_compras", 0],
    ] as const) {
      const { alcance, ofrece } = alcanceInicial(rol, combinaciones, true);
      expect(html(createElement(FiltroAlcance, { ofrece, alcance, etiquetaMias: "Mis líneas", onCambiar: nada }))).toBe("");
    }
  });

  it("«Mis…» va primero, con la etiqueta accesible «Alcance» y el alcance efectivo marcado", () => {
    const { alcance, ofrece } = alcanceInicial("comprador", 2, null);
    const h = html(createElement(FiltroAlcance, { ofrece, alcance, etiquetaMias: "Mis compras", onCambiar: nada }));
    expect(h).toContain('role="group" aria-label="Alcance"');
    expect(h.indexOf("Mis compras")).toBeGreaterThan(-1);
    expect(h.indexOf("Mis compras")).toBeLessThan(h.indexOf("Todas"));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Mis compras/);
    expect(h).toMatch(/aria-pressed="false"[^>]*>Todas/);
    sinEncabezados(h);
  });

  it("«Todos» cuando se cuentan cosas en masculino, y «Todas» marcado con mio=0", () => {
    const h = html(createElement(FiltroAlcance, { ofrece: true, alcance: "todas", etiquetaMias: "Mis embarques", etiquetaTodas: "Todos", onCambiar: nada }));
    expect(h.indexOf("Mis embarques")).toBeLessThan(h.indexOf("Todos"));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Todos/);
  });

  it("elegir un chip devuelve el mio elegido a mano (true = Mis…, false = Todas)", () => {
    const onCambiar = vi.fn();
    const chips = FiltroAlcance({ ofrece: true, alcance: "mias", etiquetaMias: "Mis líneas", onCambiar }) as ReactElement<{ onCambiar: (id: string) => void }>;
    chips.props.onCambiar("todas");
    chips.props.onCambiar("mias");
    expect(onCambiar.mock.calls).toEqual([[false], [true]]);
  });
});

describe("Selectores por id con la opción provisional (§3.1.4, decisión 405)", () => {
  const generos = [
    { id: HOMBRE, nombre: "HOMBRE" },
    { id: MUJER, nombre: "MUJER" },
  ];

  it("un id que no está entre las opciones se conserva y se muestra como «(sin filas en esta pantalla)»", () => {
    const h = html(createElement(SelectFiltroId, { etiqueta: "Género", valor: AJENO, opciones: generos, onCambiar: nada }));
    expect(h).toContain(`<option value="${AJENO}" selected="">${TEXTO_SIN_FILAS}</option>`);
    expect(h).toContain("<span");
    expect(h).toMatch(/<label[^>]*><span[^>]*>Género<\/span><select/);
  });

  it("mientras el catálogo carga, el id ausente se muestra como «…», no como «sin filas»", () => {
    const h = html(createElement(SelectFiltroId, { etiqueta: "Género", valor: AJENO, opciones: [], cargando: true, onCambiar: nada }));
    expect(h).toContain(`<option value="${AJENO}" selected="">${TEXTO_CARGANDO_VALOR}</option>`);
    expect(h).not.toContain(TEXTO_SIN_FILAS);
  });

  it("un id presente o ningún filtro no añaden opción provisional", () => {
    const presente = html(createElement(SelectFiltroId, { etiqueta: "Género", valor: MUJER, opciones: generos, onCambiar: nada }));
    expect(presente).toContain(`<option value="${MUJER}" selected="">MUJER</option>`);
    expect(presente).not.toContain(TEXTO_SIN_FILAS);
    const vacio = html(createElement(SelectFiltroId, { etiqueta: "Género", valor: null, opciones: generos, onCambiar: nada }));
    expect(vacio).toContain('<option value="" selected="">Todos</option>');
    expect(vacio.match(/<option/g)).toHaveLength(3);
  });

  it("valorDeFiltro: nombre, «…» cargando, texto sin filas (largo o corto) y null sin filtro", () => {
    expect(valorDeFiltro(generos, MUJER)).toBe("MUJER");
    expect(valorDeFiltro(generos, AJENO)).toBe(TEXTO_SIN_FILAS);
    expect(valorDeFiltro(generos, AJENO, { textoSinFilas: TEXTO_SIN_FILAS_CORTO })).toBe("(sin filas aquí)");
    expect(valorDeFiltro([], AJENO, { cargando: true })).toBe("…");
    expect(valorDeFiltro(generos, MUJER, { cargando: true })).toBe("MUJER");
    expect(valorDeFiltro(generos, null)).toBeNull();
  });

  it("FiltrosArbol pinta Género, Mundo y Línea con su etiqueta, en ese orden y sin encabezados", () => {
    const h = html(
      createElement(FiltrosArbol, {
        valor: { genero: MUJER, mundo: URBANO, linea: AJENO },
        opciones: { generos, mundos: [{ id: URBANO, nombre: "URBANO" }], lineas: [{ id: DENIM, nombre: "DENIM" }] },
        onCambiar: nada,
      }),
    );
    expect(h.indexOf(">Género<")).toBeLessThan(h.indexOf(">Mundo<"));
    expect(h.indexOf(">Mundo<")).toBeLessThan(h.indexOf(">Línea<"));
    expect(h.match(/<label/g)).toHaveLength(3);
    expect(h).toContain('<option value="">Todas</option>');
    expect(h).toContain(`<option value="${AJENO}" selected="">${TEXTO_SIN_FILAS}</option>`);
    sinEncabezados(h);
  });

  it("FiltrosArbol resetea los hijos como hoy: otro género suelta mundo y línea; otro mundo, la línea", () => {
    const onCambiar = vi.fn();
    const arbol = FiltrosArbol({
      valor: { genero: MUJER, mundo: URBANO, linea: DENIM },
      opciones: { generos, mundos: [], lineas: [] },
      onCambiar,
    }) as ReactElement<{ children: ReactElement<{ onCambiar: (id: string | null) => void }>[] }>;
    const [genero, mundo, linea] = arbol.props.children.filter(isValidElement);
    genero.props.onCambiar(HOMBRE);
    mundo.props.onCambiar(null);
    linea.props.onCambiar(DENIM);
    expect(onCambiar.mock.calls).toEqual([[{ genero: HOMBRE, mundo: null, linea: null }], [{ mundo: null, linea: null }], [{ linea: DENIM }]]);
  });
});

describe("EtiquetasFiltros y textos de las etiquetas (§4.3, punto 6)", () => {
  it("cada etiqueta es un botón «texto ×» con aria-label «Quitar filtro …»", () => {
    const h = html(
      createElement(EtiquetasFiltros, {
        etiquetas: [
          { id: "genero", texto: "Género: MUJER", onQuitar: nada },
          { id: "por_confirmar", texto: "Por confirmar", onQuitar: nada },
        ],
      }),
    );
    expect(h).toContain('<ul aria-label="Filtros aplicados"');
    expect(h).toContain('aria-label="Quitar filtro Género: MUJER"');
    expect(h).toContain('aria-label="Quitar filtro Por confirmar"');
    expect(h).toContain('type="button"');
    expect(h).toContain('<span aria-hidden="true">×</span>');
    sinEncabezados(h);
  });

  it("sin etiquetas no se pinta nada", () => {
    expect(html(createElement(EtiquetasFiltros, { etiquetas: [] }))).toBe("");
  });

  it("textos: hasta dos nombres, luego «N etapas»; rango con desde, hasta o los dos", () => {
    expect(textoEtiquetaVarios("Etapa", ["Propuesta", "Aprobación JPA"], "etapas")).toBe("Etapa: Propuesta, Aprobación JPA");
    expect(textoEtiquetaVarios("Etapa", ["A", "B", "C"], "etapas")).toBe("Etapa: 3 etapas");
    expect(textoEtiquetaVarios("Etapa", [], "etapas")).toBeNull();
    expect(textoEtiquetaRango("Entrega", "ene-27", "mar-27")).toBe("Entrega: ene-27 a mar-27");
    expect(textoEtiquetaRango("Entrega", "ene-27", null)).toBe("Entrega: desde ene-27");
    expect(textoEtiquetaRango("Entrega", null, "mar-27")).toBe("Entrega: hasta mar-27");
    expect(textoEtiquetaRango("Entrega", null, null)).toBeNull();
  });
});

describe("BotonQuitarFiltros (§4.4, decisión 412)", () => {
  it("solo se pinta si hay algo que quitar, con el texto único «Quitar filtros»", () => {
    expect(html(createElement(BotonQuitarFiltros, { hay: false, onQuitar: nada }))).toBe("");
    const h = html(createElement(BotonQuitarFiltros, { hay: true, onQuitar: nada }));
    expect(h).toContain(">Quitar filtros</button>");
    expect(h).not.toContain("Limpiar");
  });
});

describe("ConteoFiltros (§4.2 y §5.5)", () => {
  it("«N compras de M · solo mías», en aria-live", () => {
    expect(textoConteo({ visibles: 12, total: 71, singular: "compra", pluralTxt: "compras", soloMias: true })).toBe("12 compras de 71 · solo mías");
    expect(textoConteo({ visibles: 71, total: 71, singular: "compra", pluralTxt: "compras" })).toBe("71 compras");
    expect(textoConteo({ visibles: 1, total: 4, singular: "tarjeta", pluralTxt: "tarjetas", actualizando: true })).toBe("1 tarjeta de 4 · actualizando…");
    expect(textoConteo({ visibles: 1200, total: 3400, singular: "compra", pluralTxt: "compras" })).toBe("1,200 compras de 3,400");
    const h = html(createElement(ConteoFiltros, { visibles: 3, total: 9, singular: "tarjeta", pluralTxt: "tarjetas" }, " · extra"));
    expect(h).toBe('<span aria-live="polite">3 tarjetas de 9 · extra</span>');
  });
});

describe("AvisosFiltros (§3.1.3, §3.1.4 y §3.2.1)", () => {
  it("avisos informativos con role=status, sin repetidos; nada sin avisos", () => {
    const h = html(createElement(AvisosFiltros, { avisos: [AVISO_FILTRO_NO_ENCONTRADO, AVISO_LINEA_FUERA_DE_CASCADA, AVISO_FILTRO_NO_ENCONTRADO, null] }));
    expect(h.match(/role="status"/g)).toHaveLength(2);
    expect(h).not.toContain('role="alert"');
    expect(h).toContain(AVISO_FILTRO_NO_ENCONTRADO);
    expect(h).toContain(AVISO_LINEA_FUERA_DE_CASCADA);
    expect(html(createElement(AvisosFiltros, { avisos: [] }))).toBe("");
    expect(html(createElement(AvisosFiltros, { avisos: [null, ""] }))).toBe("");
  });

  it("con onCerrar cada aviso lleva su «×»", () => {
    const h = html(createElement(AvisosFiltros, { avisos: [AVISO_FILTRO_NO_ENCONTRADO], onCerrar: nada }));
    expect(h).toContain('aria-label="Cerrar"');
  });
});

describe("BarraFiltros (§4.1 y §4.3)", () => {
  const barra = (extra: Partial<Parameters<typeof BarraFiltros>[0]> = {}) =>
    html(
      createElement(BarraFiltros, {
        id: "registro",
        chips: createElement(FiltroAlcance, { ofrece: true, alcance: "mias", etiquetaMias: "Mis compras", onCambiar: nada }),
        campos: createElement(SelectFiltroId, { etiqueta: "Proveedor", valor: null, opciones: [], onCambiar: nada }),
        masFiltros: { aplicados: 3, contenido: createElement(SelectFiltroId, { etiqueta: "Marca", valor: null, opciones: [], onCambiar: nada }) },
        pie: createElement(BotonQuitarFiltros, { hay: true, onQuitar: nada }),
        ...extra,
      }),
    );

  it("las cuatro ranuras en orden: chips, campos con «Más filtros», panel y pie; sin encabezados", () => {
    const h = barra();
    const orden = ["Mis compras", ">Proveedor<", "Más filtros (3)", ">Marca<", "Quitar filtros"].map((t) => h.indexOf(t));
    expect(orden.every((i) => i >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    sinEncabezados(h);
  });

  it("«Más filtros (n)» nace plegado, con aria-expanded, aria-controls hacia un panel que existe y nombre accesible con el número", () => {
    const h = barra();
    expect(h).toMatch(/<button[^>]*id="registro-mas-filtros"[^>]*aria-expanded="false"[^>]*aria-controls="registro-mas-filtros-panel"/);
    expect(h).toContain('aria-label="Más filtros, 3 aplicados"');
    expect(h).toMatch(/<div id="registro-mas-filtros-panel" role="group" aria-label="Más filtros" hidden=""/);
    expect(h).toContain('id="registro-campos"');
  });

  it("desplegado, el panel no lleva hidden y el botón dice aria-expanded=true", () => {
    const h = barra({ masFiltros: { aplicados: 0, contenido: "x", abiertoInicial: true } });
    expect(h).toMatch(/aria-expanded="true"/);
    expect(h).toMatch(/<div id="registro-mas-filtros-panel" role="group" aria-label="Más filtros" class=/);
    expect(h).toContain(">Más filtros<");
    expect(h).not.toContain('aria-label="Más filtros, ');
  });

  it("sin «Más filtros» ni ranuras vacías no pinta botón ni panel, y sin alcance no hay chips", () => {
    const h = html(
      createElement(BarraFiltros, {
        chips: createElement(FiltroAlcance, { ofrece: false, alcance: "todas", etiquetaMias: "Mis líneas", onCambiar: nada }),
        campos: createElement(SelectFiltroId, { etiqueta: "Género", valor: null, opciones: [], onCambiar: nada }),
      }),
    );
    expect(h).not.toContain("Más filtros");
    expect(h).not.toContain("aria-expanded");
    expect(h).not.toContain("Alcance");
    expect(h).toContain(">Género<");
  });

  it("textosMasFiltros: singular, plural y sin número", () => {
    expect(textosMasFiltros(0)).toEqual({ visible: "Más filtros", accesible: "Más filtros" });
    expect(textosMasFiltros(1)).toEqual({ visible: "Más filtros (1)", accesible: "Más filtros, 1 aplicado" });
    expect(textosMasFiltros(4)).toEqual({ visible: "Más filtros (4)", accesible: "Más filtros, 4 aplicados" });
  });
});
