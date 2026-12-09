import { readFileSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CompraApi } from "@/lib/compras/tipos-api";

// `BarraFiltrosCompras` solo usa este hook: sin él se puede llamar como función y recorrer el árbol que devuelve para pulsar sus botones
// (las pruebas corren en Node, sin DOM).
vi.mock("@/lib/use-texto-diferido", () => ({ useTextoDiferido: (valor: string) => [valor, () => {}] }));

import { BarraViajeActiva } from "@/components/compras/agrupadores/barra-viaje-activo";
import { BarraFiltros, BotonQuitarFiltros, EtiquetasFiltros, FiltroAlcance, textoConteo } from "@/components/compras/barra-filtros";
import { BarraFiltrosCompras, etiquetasRegistro, rotuloPorAprobar, type NombresEtiquetasRegistro } from "@/components/compras/barra-filtros-compras";
import { alcanceInicial, alcanceTrasCerrarDetalle, necesitaCombinaciones } from "@/components/compras/filtros-compartidos";
import {
  aplicadosMasFiltros,
  consultaCompras,
  filtrarPorAlcance,
  filtrosCompras,
  hayFiltrosCompras,
  leerParametrosCompras,
  listaRegistro,
  PARAMETROS_COMPRAS_VACIOS,
  quitarFiltrosCompras,
  TEXTO_VACIO_FILTROS,
  TEXTO_VACIO_FILTROS_VIAJE,
  TEXTO_VACIO_MIS_COMPRAS,
  type ParametrosCompras,
} from "@/components/compras/vista-compras";
import { hrefCompra as hrefCompraPorCerrar } from "@/components/compras/agrupadores/vista-por-cerrar";
import { ListaCompras } from "@/components/compras/lista-compras";
import { clasesBoton } from "@/components/ui/button";
import { HREF_SA_POR_CORREO } from "@/components/compras/vista-correo-sa";
import { HREF_POR_APROBAR, HREF_POR_EMITIR } from "@/components/compras/vista-etapas";
import { hrefCompraDeFoto } from "@/components/fotos/vista-fotos";
import { hrefComprasDeProveedor } from "@/components/proveedores/vista-proveedores";
import { compraApiC12 } from "./compras.fixture";

/**
 * UX 3 · T8: el Registro de compras compacto con la barra común (ficha `docs/modulos/ux3-filtros-y-menu.md`, §3.2.2, §4.2 a §4.4 y §5.5).
 * R-7 (enlaces que cuadran con un conteo global), R-8 en el Registro («Quitar filtros»), R-9 («Mis compras», «Por aprobar por mí», Excel,
 * «Más filtros (n)», etiquetas, conteo y `alcanceTrasCerrarDetalle`) y R-13 en el Registro («Mis compras» primero). Sin red ni Supabase.
 */

const MUJER = "11111111-1111-4111-8111-111111111111";
const HOMBRE = "22222222-2222-4222-8222-222222222222";
const URBANO = "33333333-3333-4333-8333-333333333333";
const DENIM = "44444444-4444-4444-8444-444444444444";
const ALFA = "55555555-5555-4555-8555-555555555555";
const NORTE = "66666666-6666-4666-8666-666666666666";
const E12 = "77777777-7777-4777-8777-777777777777";
const AJENO = "99999999-9999-4999-8999-999999999999";
const COMPRA = "c0000000-0000-4000-8000-000000000001";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const getDe = (consulta: string) => {
  const q = new URLSearchParams(consulta);
  return (k: string) => q.get(k);
};
const deUrl = (href: string) => leerParametrosCompras(getDe(new URL(href, "http://x").search.slice(1)));
const fuente = (ruta: string) => readFileSync(ruta, "utf8");
const PANEL = "src/app/(app)/compras/registro/registro-panel.tsx";

/** Una compra de ejemplo: `mia` (alguna línea en mis GM) y si espera mi aprobación. */
function compra(n: number, { mia, aprobar = false }: { mia: boolean; aprobar?: boolean }): CompraApi {
  const base = compraApiC12();
  return { ...base, id: `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`, numero: `C-${String(n).padStart(6, "0")}`, mia, puede: { ...base.puede, aprobar } };
}

// Cuatro compras: dos mías (una espera mi aprobación) y dos de otros GM (una espera mi aprobación).
const COMPRAS: CompraApi[] = [compra(1, { mia: true, aprobar: true }), compra(2, { mia: true }), compra(3, { mia: false, aprobar: true }), compra(4, { mia: false })];

// ─── Recorrer el árbol de la barra ───

function* elementos(nodo: ReactNode): Generator<ReactElement<Record<string, unknown>>> {
  if (Array.isArray(nodo)) {
    for (const n of nodo) yield* elementos(n);
    return;
  }
  if (!isValidElement<Record<string, unknown>>(nodo)) return;
  yield nodo;
  for (const v of Object.values(nodo.props)) {
    if (isValidElement(v) || Array.isArray(v)) yield* elementos(v as ReactNode);
    else if (v && typeof v === "object" && "contenido" in v) yield* elementos((v as { contenido: ReactNode }).contenido);
  }
}

const buscar = <P,>(raiz: ReactNode, tipo: unknown): ReactElement<P> => {
  for (const e of elementos(raiz)) if (e.type === tipo) return e as unknown as ReactElement<P>;
  throw new Error("no está en la barra");
};

type PropsBarra = Parameters<typeof BarraFiltrosCompras>[0];
const propsBase = (p: Partial<PropsBarra> = {}): PropsBarra => ({
  parametros: PARAMETROS_COMPRAS_VACIOS,
  proveedores: [{ id: NORTE, nombre: "Proveedor Norte" }],
  generos: [
    { id: HOMBRE, nombre: "HOMBRE" },
    { id: MUJER, nombre: "MUJER" },
  ],
  mundos: [{ id: URBANO, nombre: "URBANO" }],
  lineas: [{ id: DENIM, nombre: "DENIM" }],
  marcas: [{ id: ALFA, nombre: "ALFA" }],
  embarques: [{ id: E12, nombre: "Embarque E-12 · ene-27 · Feria" }],
  onCambiar: () => {},
  ...p,
});
/** Llama a la barra como función (su único hook está simulado) y devuelve la `BarraFiltros` que arma. */
const arbolBarra = (p: PropsBarra) => BarraFiltrosCompras(p) as ReactElement<Parameters<typeof BarraFiltros>[0]>;

// ─── R-7 ───

describe("R-7 · enlaces que deben cuadrar con un conteo global", () => {
  const ENLACES: [string, string][] = [
    ["Por aprobar por mí (Inicio)", HREF_POR_APROBAR],
    ["Aprobación SA (Inicio)", HREF_POR_EMITIR],
    ["SA por correo (Inicio)", HREF_SA_POR_CORREO],
    ["Ver sus compras (Proveedores)", hrefComprasDeProveedor(NORTE)],
    ["Compra de una línea (Fotos)", hrefCompraDeFoto(COMPRA)],
  ];

  it("los cinco llevan `mio=0` (primero, como compartido) y `viaje=todos`", () => {
    for (const [nombre, href] of ENLACES) {
      expect(href, nombre).toMatch(/^\/compras\/registro\?mio=0&/);
      expect(href, nombre).toContain("viaje=todos");
      const p = deUrl(href);
      expect(p.mio, nombre).toBe(false);
      expect(p.todosLosViajes, nombre).toBe(true);
      // Leer y volver a escribir no cambia el enlace (el contrato común escribe `mio` primero).
      expect(`/compras/registro?${consultaCompras(p)}`, nombre).toBe(href);
    }
  });

  it("con un comprador o un gerente con GM abren mostrando lo mismo que sin «Mis…»", () => {
    for (const rol of ["comprador", "gerente_compras"] as const) {
      // Sin `mio` abrirían en «Mis compras»: el enlace tiene que evitarlo.
      expect(alcanceInicial(rol, 2, null).alcance).toBe("mias");
      for (const [nombre, href] of ENLACES) {
        const p = { ...deUrl(href), compra: null };
        const { alcance } = alcanceInicial(rol, 2, p.mio);
        expect(alcance, `${rol} · ${nombre}`).toBe("todas");
        expect(listaRegistro(COMPRAS, p, alcance).visibles, `${rol} · ${nombre}`).toEqual(listaRegistro(COMPRAS, p, "todas").visibles);
        expect(necesitaCombinaciones(rol, p.mio), "con `mio` en la URL no se espera a la ruta").toBe(false);
      }
    }
    // Sin el `mio=0`, «Ver sus compras» mostraría menos para el comprador con GM.
    const sinMio = { ...deUrl(hrefComprasDeProveedor(NORTE)), mio: null };
    expect(listaRegistro(COMPRAS, sinMio, alcanceInicial("comprador", 2, sinMio.mio).alcance).visibles.length).toBeLessThan(COMPRAS.length);
  });
});

// ─── R-8 (Registro) ───

describe("R-8 · «Quitar filtros» en el Registro", () => {
  const lleno = leerParametrosCompras(
    getDe(
      `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&etapa=propuesta&grupo=antes_oc&sin_aprobacion=1&proveedor=${NORTE}&origen=carga_inicial&desde=2026-01&hasta=2026-03&marca=${ALFA}&embarque=${E12}&por_confirmar=1&hitos_vencidos=1&q=oc&viaje=todos&orden=costo&dir=desc&mas_columnas=1`,
    ),
  );

  it("suelta los filtros y conserva el alcance, el viaje (`viaje=todos` o el activo), el orden y las columnas", () => {
    for (const mio of [true, false, null]) {
      for (const todosLosViajes of [true, false]) {
        const r = quitarFiltrosCompras({ ...lleno, mio, todosLosViajes });
        expect(r).toEqual({ ...PARAMETROS_COMPRAS_VACIOS, mio, todosLosViajes, orden: { clave: "costo", dir: "desc" }, masColumnas: true });
        expect(hayFiltrosCompras(r)).toBe(false);
      }
    }
    expect(consultaCompras(quitarFiltrosCompras(lleno))).toBe("mio=1&viaje=todos&orden=costo&dir=desc&mas_columnas=1");
  });

  it("`hayFiltrosCompras` es falso si solo cambió el alcance, el viaje, el orden o las columnas", () => {
    for (const mio of [true, false, null]) expect(hayFiltrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, mio, todosLosViajes: true, masColumnas: true, orden: { clave: "numero", dir: "asc" } })).toBe(false);
    expect(hayFiltrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, q: "oc" })).toBe(true);
  });

  it("el botón de la barra aplica `quitarFiltrosCompras` y solo aparece si hay algo que quitar", () => {
    const onCambiar = vi.fn();
    const barra = arbolBarra(propsBase({ parametros: lleno, onCambiar }));
    const boton = buscar<Parameters<typeof BotonQuitarFiltros>[0]>(barra.props.pie, BotonQuitarFiltros);
    expect(boton.props.hay).toBe(true);
    boton.props.onQuitar();
    expect(onCambiar).toHaveBeenCalledWith(quitarFiltrosCompras(lleno));
    expect(onCambiar.mock.calls[0][0]).toMatchObject({ mio: true, todosLosViajes: true, masColumnas: true });

    const soloAlcance = arbolBarra(propsBase({ parametros: { ...PARAMETROS_COMPRAS_VACIOS, mio: false, todosLosViajes: true } }));
    expect(buscar<Parameters<typeof BotonQuitarFiltros>[0]>(soloAlcance.props.pie, BotonQuitarFiltros).props.hay).toBe(false);
    expect(html(createElement(BarraFiltrosCompras, propsBase({ parametros: { ...PARAMETROS_COMPRAS_VACIOS, mio: true } })))).not.toContain("Quitar filtros");
  });

  it("el panel ya no suelta `viaje=todos` ni nada más con `PARAMETROS_COMPRAS_VACIOS`", () => {
    const barra = fuente("src/components/compras/barra-filtros-compras.tsx");
    expect(barra).not.toContain("PARAMETROS_COMPRAS_VACIOS");
    expect(barra).toContain("onQuitar={() => onCambiar(quitarFiltrosCompras(parametros))}");
  });
});

// ─── R-9 ───

describe("R-9 · «Mis compras» y la lista del Registro", () => {
  const p = PARAMETROS_COMPRAS_VACIOS;

  it("«Mis compras» deja solo `mia = true`; «Todas», todo", () => {
    expect(filtrarPorAlcance(COMPRAS, "mias").map((c) => c.numero)).toEqual(["C-000001", "C-000002"]);
    expect(filtrarPorAlcance(COMPRAS, "todas")).toHaveLength(4);
    const { visibles, soloMias } = listaRegistro(COMPRAS, p, "mias");
    expect(visibles.every((c) => c.mia)).toBe(true);
    expect(soloMias).toBe(true);
    expect(listaRegistro(COMPRAS, p, "todas").soloMias).toBe(false);
  });

  it("los chips de etapa cuentan después del alcance", () => {
    const mias = listaRegistro(COMPRAS, p, "mias").conteos;
    const todas = listaRegistro(COMPRAS, p, "todas").conteos;
    expect(mias.todas).toBe(2);
    expect(todas.todas).toBe(4);
    expect(mias.antes_oc + mias.oc_emitida + mias.recibidas + mias.cerradas).toBeLessThanOrEqual(2);
  });

  it("«Por aprobar por mí» cuenta y filtra sin alcance, con «, de todas» solo cuando el alcance efectivo es «mias»", () => {
    const mias = listaRegistro(COMPRAS, p, "mias");
    expect(mias.conteos.por_aprobar).toBe(2);
    expect(mias.deTodas).toBe(true);
    expect(listaRegistro(COMPRAS, p, "todas").deTodas).toBe(false);
    const elegido = listaRegistro(COMPRAS, { ...p, grupo: "por_aprobar" }, "mias");
    expect(elegido.visibles.map((c) => c.numero)).toEqual(["C-000001", "C-000003"]);
    // Con el chip elegido la lista ya no es «solo mías».
    expect(elegido.soloMias).toBe(false);

    expect(rotuloPorAprobar(7, true)).toBe("Por aprobar por mí (7, de todas)");
    expect(rotuloPorAprobar(7, false)).toBe("Por aprobar por mí (7)");
    const conteos = mias.conteos;
    const con = html(createElement(BarraFiltrosCompras, propsBase({ conteos, ofrecerPorAprobar: true, deTodas: true })));
    expect(con).toMatch(/Por aprobar por mí<\/span><span[^>]*>2<span class="font-sans">, de todas<\/span>/);
    const sin = html(createElement(BarraFiltrosCompras, propsBase({ conteos, ofrecerPorAprobar: true, deTodas: false })));
    expect(sin).toContain("Por aprobar por mí");
    expect(sin).not.toContain("de todas");
  });

  it("el Excel recibe lo visible y está deshabilitado mientras `necesitaCombinaciones` espera", () => {
    const panel = fuente(PANEL);
    expect(panel).toContain("const esperaAlcance = necesitaCombinaciones(rol, parametros.mio) && mis.cargando;");
    expect(panel).toContain("disabled={exportando || compras.cargando || esperaAlcance || visibles.length === 0}");
    expect(panel).toContain("descargarCompras(visibles.map(");
    // Mientras espera, la tabla dice «Cargando…» (no se muestra una lista que va a cambiar) y no hay conteo.
    expect(panel).toContain("cargando={esperaAlcance || ");
    expect(panel).toContain("!esperaAlcance && (");
    // «Mis…» sale de la ruta propia (M-1), no del `mis_combinaciones` de `useHuecos(1)`.
    expect(panel).toContain("useMisCombinaciones({ id: perfilId, rol })");
    expect(panel).not.toContain("mis_combinaciones");
    expect(necesitaCombinaciones("comprador", null)).toBe(true);
    expect(necesitaCombinaciones("admin", null)).toBe(false);
  });

  it("`n` de «Más filtros» cuenta según §4.3 (Entrega desde y hasta, una)", () => {
    expect(aplicadosMasFiltros(p)).toBe(0);
    // Lo que está a la vista (Buscar, Proveedor, chip de etapa) y el alcance no cuentan.
    expect(aplicadosMasFiltros({ ...p, q: "oc", proveedor: NORTE, grupo: "antes_oc", mio: true, todosLosViajes: true })).toBe(0);
    expect(aplicadosMasFiltros({ ...p, desde: "2027-01", hasta: "2027-03" })).toBe(1);
    expect(aplicadosMasFiltros({ ...p, desde: "2027-01" })).toBe(1);
    expect(aplicadosMasFiltros({ ...p, etapas: ["propuesta", "aprobacion_jpa", "negociacion"] })).toBe(1);
    expect(
      aplicadosMasFiltros({ ...p, porConfirmar: true, hitosVencidos: true, sinAprobacion: true, etapas: ["propuesta"], desde: "2027-01", hasta: "2027-03", origen: "carga_inicial", marca: ALFA, embarque: E12, genero: HOMBRE, mundo: URBANO, linea: DENIM }),
    ).toBe(11);
    const h = html(createElement(BarraFiltrosCompras, propsBase({ parametros: { ...p, marca: ALFA, porConfirmar: true } })));
    expect(h).toContain("Más filtros (2)");
    expect(h).toContain('aria-label="Más filtros, 2 aplicados"');
  });

  describe("etiquetas de lo aplicado", () => {
    const nombres: NombresEtiquetasRegistro = {
      generos: [{ id: MUJER, nombre: "MUJER" }],
      mundos: [{ id: URBANO, nombre: "URBANO" }],
      lineas: [{ id: DENIM, nombre: "DENIM" }],
      marcas: [{ id: ALFA, nombre: "ALFA" }],
      embarques: [{ id: E12, nombre: "E-12" }],
    };
    const todas: ParametrosCompras = {
      ...p,
      porConfirmar: true,
      hitosVencidos: true,
      sinAprobacion: true,
      etapas: ["propuesta", "aprobacion_jpa"],
      origen: "carga_inicial",
      marca: ALFA,
      embarque: E12,
      desde: "2027-01",
      hasta: "2027-03",
      genero: MUJER,
      mundo: URBANO,
      linea: DENIM,
      // Lo que está a la vista no lleva etiqueta.
      q: "oc",
      proveedor: NORTE,
      grupo: "antes_oc",
    };

    it("el texto de cada etiqueta, en el orden de §4.3", () => {
      expect(etiquetasRegistro(todas, nombres).map((e) => e.texto)).toEqual([
        "Por confirmar",
        "Con hitos vencidos",
        "Sin aprobación",
        "Etapa: Propuesta, Aprobación JPA",
        "Origen: Carga inicial",
        "Marca: ALFA",
        "Embarque: E-12",
        "Entrega: ene-27 a mar-27",
        "Género: MUJER",
        "Mundo: URBANO",
        "Línea: DENIM",
      ]);
      expect(etiquetasRegistro({ ...p, etapas: ["negociacion", "propuesta", "aprobacion_jpa"] }, nombres)[0].texto).toBe("Etapa: 3 etapas");
      expect(etiquetasRegistro({ ...p, desde: "2027-01" }, nombres)[0].texto).toBe("Entrega: desde ene-27");
      expect(etiquetasRegistro({ ...p, hasta: "2027-03" }, nombres)[0].texto).toBe("Entrega: hasta mar-27");
      expect(etiquetasRegistro(p, nombres)).toEqual([]);
    });

    it("un id sin filas se rotula «(sin filas aquí)» con el catálogo leído y «…» mientras carga", () => {
      expect(etiquetasRegistro({ ...p, genero: AJENO }, nombres)[0].texto).toBe("Género: (sin filas aquí)");
      expect(etiquetasRegistro({ ...p, genero: AJENO }, { ...nombres, cargando: { arbol: true } })[0].texto).toBe("Género: …");
      expect(etiquetasRegistro({ ...p, marca: AJENO }, { ...nombres, cargando: { marcas: true } })[0].texto).toBe("Marca: …");
    });

    it("quitar una etiqueta quita solo ese filtro (quitar el género no quita el mundo ni la línea)", () => {
      const etiquetas = etiquetasRegistro(todas, nombres);
      for (const e of etiquetas) {
        const despues = { ...todas, ...e.cambios };
        const quedan = etiquetasRegistro(despues, nombres).map((x) => x.id);
        expect(quedan, e.id).toEqual(etiquetas.map((x) => x.id).filter((id) => id !== e.id));
        // Lo que está a la vista sigue igual.
        expect(despues, e.id).toMatchObject({ q: "oc", proveedor: NORTE, grupo: "antes_oc" });
      }
      expect(etiquetas.find((e) => e.id === "genero")?.cambios).toEqual({ genero: null });
      expect(etiquetas.find((e) => e.id === "entrega")?.cambios).toEqual({ desde: null, hasta: null });
    });

    it("la barra pinta las etiquetas con el panel plegado y la «×» llama a `onCambiar` con ese único cambio", () => {
      const onCambiar = vi.fn();
      const barra = arbolBarra(propsBase({ parametros: { ...p, marca: ALFA, porConfirmar: true }, onCambiar }));
      const lista = buscar<Parameters<typeof EtiquetasFiltros>[0]>(barra.props.pie, EtiquetasFiltros);
      expect(lista.props.etiquetas.map((e) => e.texto)).toEqual(["Por confirmar", "Marca: ALFA"]);
      lista.props.etiquetas[1].onQuitar();
      expect(onCambiar).toHaveBeenCalledWith({ marca: null });
      const h = html(createElement(BarraFiltrosCompras, propsBase({ parametros: { ...p, marca: ALFA, porConfirmar: true } })));
      expect(h).toContain('aria-label="Quitar filtro Marca: ALFA"');
      expect(h).toMatch(/role="group" aria-label="Más filtros" hidden=""/);
    });
  });

  it("M del conteo es el total de la API, con «· solo mías» en «Mis compras»", () => {
    expect(textoConteo({ visibles: 12, total: 71, singular: "compra", pluralTxt: "compras", soloMias: true })).toBe("12 compras de 71 · solo mías");
    const panel = fuente(PANEL);
    expect(panel).toContain('<ConteoFiltros visibles={visibles.length} total={compras.datos.length} singular="compra" pluralTxt="compras" soloMias={soloMias}');
  });

  it("`alcanceTrasCerrarDetalle` escribe `mio=0` solo si faltaba `mio`, el alcance era «mias» y la compra no es `mia`", () => {
    expect(alcanceTrasCerrarDetalle(null, "mias", false)).toBe(false);
    expect(alcanceTrasCerrarDetalle(null, "mias", true)).toBeNull();
    expect(alcanceTrasCerrarDetalle(null, "todas", false)).toBeNull();
    expect(alcanceTrasCerrarDetalle(true, "mias", false)).toBe(true);
    expect(alcanceTrasCerrarDetalle(false, "todas", false)).toBe(false);
    // En la URL de «← Volver a la lista»: `mio=0` y nada del detalle.
    const detalle = leerParametrosCompras(getDe(`compra=${COMPRA}&genero=${MUJER}`));
    expect(consultaCompras({ ...detalle, compra: null, hueco: null, mio: alcanceTrasCerrarDetalle(detalle.mio, "mias", false) })).toBe(`mio=0&genero=${MUJER}`);
    const panel = fuente(PANEL);
    expect(panel).toContain('alcanceTrasCerrarDetalle(parametros.mio, esperaAlcance ? "mias" : alcance.alcance, compraAbierta?.mia ?? true)');
    expect(panel).toContain("href={href({ compra: null, hueco: null, mio: mioAlCerrar })}");
  });

  it("estado vacío con «Mis compras»: el texto de §4.2 con «Ver todas» (`mio=0`)", () => {
    expect(TEXTO_VACIO_MIS_COMPRAS).toBe("Ninguna compra con líneas en tus género-mundo con estos filtros.");
    const panel = fuente(PANEL);
    expect(panel).toMatch(/const textoVacio = soloMias \? \(\s*<>\s*\{TEXTO_VACIO_MIS_COMPRAS\}/);
    expect(panel).toMatch(/onClick=\{\(\) => cambiar\(\{ mio: false \}\)\}[^>]*>\s*Ver todas/);
  });

  it("`mio` de tres estados en la URL del Registro, sin `agrupacion`", () => {
    expect(leerParametrosCompras(getDe("mio=1")).mio).toBe(true);
    expect(leerParametrosCompras(getDe("mio=0")).mio).toBe(false);
    for (const v of ["", "2", "si", "true"]) expect(leerParametrosCompras(getDe(`mio=${v}`)).mio).toBeNull();
    expect(leerParametrosCompras(getDe("")).mio).toBeNull();
    const p1 = leerParametrosCompras(getDe(`agrupacion=${ALFA}&linea=${DENIM}&mio=1&genero=${MUJER}`));
    expect(consultaCompras(p1)).toBe(`mio=1&genero=${MUJER}&linea=${DENIM}`);
    // `mio` nunca viaja a la API: «Mis compras» se filtra en el navegador.
    for (const mio of [true, false]) expect(filtrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, mio })).toEqual(filtrosCompras(PARAMETROS_COMPRAS_VACIOS));
  });
});

// ─── R-13 (Registro) y la barra compacta ───

describe("R-13 · «Mis compras» primero, y la barra compacta", () => {
  it("con el alcance, los chips son «Mis compras · Todas» (en ese orden) y van antes que los de etapa", () => {
    const { alcance, ofrece } = alcanceInicial("comprador", 2, null);
    const conteos = { todas: 4, antes_oc: 1, por_aprobar: 2, oc_emitida: 1, recibidas: 1, cerradas: 1 };
    const h = html(createElement(BarraFiltrosCompras, propsBase({ alcance: { alcance, ofrece }, conteos })));
    const grupoAlcance = h.indexOf('aria-label="Alcance"');
    expect(grupoAlcance).toBeGreaterThan(-1);
    expect(h.indexOf("Mis compras")).toBeGreaterThan(grupoAlcance);
    expect(h.indexOf("Mis compras")).toBeLessThan(h.indexOf("Todas", h.indexOf("Mis compras")));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Mis compras/);
    expect(grupoAlcance).toBeLessThan(h.indexOf('aria-label="Etapa de la compra"'));
    // Elegir un chip escribe `mio` a mano.
    const onCambiar = vi.fn();
    const chip = buscar<Parameters<typeof FiltroAlcance>[0]>(arbolBarra(propsBase({ alcance: { alcance, ofrece }, onCambiar })).props.chips, FiltroAlcance);
    chip.props.onCambiar(false);
    expect(onCambiar).toHaveBeenCalledWith({ mio: false });
  });

  it("sin el alcance (admin, planner, comprador o gerente sin GM) no hay chips «Mis compras»", () => {
    for (const [rol, n] of [
      ["admin", 2],
      ["planner", 2],
      ["comprador", 0],
      ["gerente_compras", 0],
    ] as const) {
      expect(html(createElement(BarraFiltrosCompras, propsBase({ alcance: alcanceInicial(rol, n, true) }))), rol).not.toContain("Mis compras");
    }
  });

  it("a la vista: Buscar, Proveedor, Viaje activo y «Más filtros»; el resto, dentro de «Más filtros» (plegado)", () => {
    const viaje = createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {} });
    const h = html(createElement(BarraFiltrosCompras, propsBase({ viaje })));
    const panel = h.indexOf('role="group" aria-label="Más filtros"');
    const campos = h.slice(0, panel);
    const dentro = h.slice(panel);
    for (const t of [">Buscar<", ">Proveedor<", ">Viaje activo<", "Más filtros"]) expect(campos, t).toContain(t);
    for (const t of ["Por confirmar", "Con hitos vencidos", "Sin aprobación", ">Etapa<", ">Origen<", ">Marca<", ">Embarque<", "Entrega desde", "Entrega hasta", ">Género<", ">Mundo<", ">Línea<"]) {
      expect(dentro, t).toContain(t);
      expect(campos, t).not.toContain(t);
    }
    expect(h).not.toMatch(/<h[1-6][\s>]/);
  });

  it("el viaje activo compacto: «?» con `aria-expanded` y `aria-controls` hacia la explicación, plegada", () => {
    // UX 5 (T3): el «?» es la `Ayuda` del kit; la explicación va en su recuadro (`popover`), oculto hasta abrirse.
    const h = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {} }));
    const controla = h.match(/aria-controls="([^"]+)" aria-expanded="false" aria-label="Qué es: Viaje activo"/);
    expect(controla).not.toBeNull();
    expect(h).toMatch(new RegExp(`<div id="${controla![1]}" popover="auto" class="hidden [^"]*">[\\s\\S]*Las listas de Compras y de Viajes y embarques muestran solo este viaje`));
    expect(h).toMatch(/<label for="([^"]+)"[^>]*>Viaje activo<\/label>/);
    const idSelect = h.match(/<label for="([^"]+)"/)![1];
    expect(h).toMatch(new RegExp(`<select [^>]*id="${idSelect}"`));
    // La franja de Viajes y embarques no cambia.
    const franja = html(createElement(BarraViajeActiva, { valor: "todos", viajes: [], onCambiar: () => {} }));
    expect(franja).toContain('id="ayuda-viaje-activo"');
    expect(franja).not.toContain("Qué es: Viaje activo");
  });

  it("el panel pasa el viaje compacto a la barra, con el aviso de todos los viajes en el pie", () => {
    const panel = fuente(PANEL);
    expect(panel).toMatch(/viaje=\{\s*<BarraViajeActiva\s+compacta/);
    expect(panel).toContain("Mostrando las compras de todos los viajes, no solo las del viaje activo.");
    expect(panel).toContain("Compras registradas con su cronograma, ingresos confirmados e historial.");
  });
});

// ─── Arreglos de QA de la tanda 3 (puntos 1, 5, 7 y 9) ───

describe("QA tanda 3 · Registro en el primer tercio de una laptop de 768 px (punto 1, §4.3)", () => {
  // Medido en Chromium a 1366 × 768 con el menú lateral (admin y comprador con «Mis compras»): la primera fila de la tabla pasó de 307 px a
  // 255 px (tercio: 256). Estas son las piezas de ese presupuesto; si alguna crece, la primera compra vuelve a caer bajo el tercio.
  const panel = fuente(PANEL);
  const lista = panel.slice(panel.indexOf("// ── Lista ──"));

  it("la lista va con 12 px entre bloques y el párrafo pegado al título (sin quitar el párrafo de la ficha)", () => {
    expect(lista).toMatch(/return \(\s*<div className="space-y-3">/);
    expect(lista).toContain('<p className="text-sm text-tinta-suave">Compras registradas con su cronograma, ingresos confirmados e historial.</p>');
  });

  it("la barra: 8 px entre filas y la celda del viaje activo del mismo alto que un `Field` (sin el margen del párrafo plegado)", () => {
    const barra = fuente("src/components/compras/barra-filtros.tsx");
    expect(barra).toContain('<div className="space-y-2">\n        {avisos}');
    const h = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {} }));
    // La celda: etiqueta (20 px) + 4 px + selector, como `Field` (`mb-1`). Nada de `space-y` que deje margen bajo el selector.
    expect(h).toMatch(/^<div class="min-w-0"><div class="mb-1 flex items-end justify-between gap-2"><label/);
    expect(h).not.toContain("space-y");
  });

  it("«Más columnas» es un botón `xs` (24 px) con `-my-1`: la línea del conteo mide 16 px; en táctil sigue con 44 px", () => {
    expect(lista).toMatch(/variante="fantasma"\s+tamano="xs"\s+className="-my-1 ml-auto"\s+aria-pressed=\{verMasColumnas\}/);
    const clases = clasesBoton({ variante: "fantasma", tamano: "xs" });
    expect(clases).toContain("h-6");
    expect(clases).toContain("text-xs");
    expect(clases).toContain("tactil:min-h-11");
  });

  it("el presupuesto suma ≤ 256 px", () => {
    const px = {
      main: 24, // `py-6` del AppShell
      titulo: 32, // `text-2xl`
      parrafo: 20, // `text-sm`
      separacionLista: 12, // `space-y-3`
      chips: 26, // `text-xs` + `py-1` + borde
      separacionBarra: 8, // `space-y-2`
      campos: 20 + 4 + 40, // etiqueta + `mb-1` + `h-10`
      separacionBarra2: 8,
      pie: 16, // conteo `text-xs`; «Más columnas» 24 − 8
      separacionTabla: 12,
      bordeTabla: 1,
      encabezado: 32,
    };
    expect(Object.values(px).reduce((a, b) => a + b, 0)).toBe(255);
  });
});

describe("QA tanda 3 · «Más filtros» y el viaje activo alineados (punto 5)", () => {
  it("el error del viaje activo va fuera de la celda, a todo el ancho y después de los campos; la explicación flota: abrir el «?» no mueve nada", () => {
    const h = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {}, error: "No se pudo guardar." }));
    // UX 5 (T3): la explicación ya no es una fila de la rejilla, sino el recuadro `popover` de la `Ayuda`, dentro de la celda junto al «?».
    expect(h).toMatch(/<\/select><\/div><div class="order-last col-span-full">/);
    expect(h).not.toContain("<p id=");
    expect(h).toMatch(/<\/button><div id="[^"]+" popover="auto"/);
    expect(h).toMatch(/<div class="order-last col-span-full"><div[^>]*>[\s\S]*No se pudo guardar\./);
  });

  it("el «?» conserva sus 44 px en táctil y la etiqueta baja al pie de su fila; la rejilla del Registro alinea por abajo", () => {
    const h = html(createElement(BarraViajeActiva, { compacta: true, valor: "todos", viajes: [], onCambiar: () => {} }));
    expect(h).toMatch(/aria-label="Qué es: Viaje activo"[^>]*class="[^"]*h-5 w-5[^"]*tactil:h-11 tactil:w-11/);
    expect(arbolBarra(propsBase()).props.clasesCampos).toBe("grid grid-cols-2 items-end gap-3 md:grid-cols-4");
  });
});

describe("QA tanda 3 · vacío del Registro (punto 7, §3.1.4)", () => {
  it("el texto es «Ninguna compra con esos filtros.» (también con el viaje activo) y es el de la lista por defecto", () => {
    expect(TEXTO_VACIO_FILTROS).toBe("Ninguna compra con esos filtros.");
    expect(TEXTO_VACIO_FILTROS_VIAJE).toBe("Ninguna compra con esos filtros en el viaje activo.");
    expect(html(createElement(ListaCompras, { compras: [], enlace: () => "" }))).toContain(">Ninguna compra con esos filtros.<");
  });

  it("con filtros aparte del alcance el vacío trae «Quitar filtros» (el de la barra, con el foco a su primer control); sin ellos, no", () => {
    const panel = fuente(PANEL);
    expect(panel).toMatch(/const quitarEnVacio = hayFiltros \? \(/);
    expect(panel).toContain("<BotonQuitarFiltros hay onQuitar={() => cambiar(quitarFiltrosCompras(parametros))} idBarra={ID_BARRA_COMPRAS} />");
    // En los tres vacíos con filtros posibles: «Mis compras», con el viaje activo y sin él.
    expect(panel.match(/\{quitarEnVacio\}/g)).toHaveLength(2);
    expect(panel).toMatch(/\{viajeActivoFiltra \? TEXTO_VACIO_FILTROS_VIAJE : TEXTO_VACIO_FILTROS\}\s*\{quitarEnVacio\}/);
    expect(panel).toMatch(/Ver todas\s*<\/button>\s*\{quitarEnVacio\}/);
    // Y se pinta en la tabla vacía.
    const vacio = createElement("span", null, TEXTO_VACIO_FILTROS, createElement(BotonQuitarFiltros, { hay: true, onQuitar: () => {}, idBarra: "filtros-compras" }));
    expect(html(createElement(ListaCompras, { compras: [], enlace: () => "", vacio }))).toMatch(/Ninguna compra con esos filtros\.<button[^>]*>Quitar filtros<\/button>/);
    expect(hayFiltrosCompras({ ...PARAMETROS_COMPRAS_VACIOS, mio: true, todosLosViajes: true })).toBe(false);
  });
});

describe("QA tanda 3 · Por cerrar abre la compra en «Todas» y con todos los viajes (punto 9, AJ paso 13)", () => {
  const href = hrefCompraPorCerrar(COMPRA);

  it("`hrefCompra` lleva `mio=0` y `viaje=todos`, como los otros enlaces globales al Registro", () => {
    expect(href).toBe(`/compras/registro?mio=0&compra=${COMPRA}&viaje=todos`);
    const p = deUrl(href);
    expect(p).toMatchObject({ mio: false, compra: COMPRA, todosLosViajes: true });
    expect(`/compras/registro?${consultaCompras(p)}`).toBe(href);
  });

  it("al cerrar el detalle la lista queda en «Todas», con todos los viajes, y la compra (de otro GM) sigue en la lista", () => {
    const p = deUrl(href);
    const mio = alcanceTrasCerrarDetalle(p.mio, alcanceInicial("comprador", 2, p.mio).alcance, false);
    expect(mio).toBe(false);
    const lista = { ...p, compra: null, mio };
    expect(lista.todosLosViajes).toBe(true);
    expect(filtrosCompras(lista).viaje_id).toBeUndefined();
    const { visibles } = listaRegistro(COMPRAS, lista, alcanceInicial("comprador", 2, lista.mio).alcance);
    expect(visibles.map((c) => c.id)).toContain(COMPRAS[3].id);
  });
});
