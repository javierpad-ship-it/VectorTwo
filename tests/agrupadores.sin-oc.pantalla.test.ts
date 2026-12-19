import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DetalleEmbarque } from "../src/components/compras/agrupadores/detalle-embarque";
import { DialogoFechas } from "../src/components/compras/agrupadores/dialogo-fechas";
import { ListaTarjetas } from "../src/components/compras/agrupadores/lista-tarjetas";
import { PieEmbarque } from "../src/components/compras/agrupadores/panel-por-cerrar";
import { PorIngresar } from "../src/components/compras/agrupadores/por-ingresar";
import { LeyendaColorMes, TarjetaEmbarque } from "../src/components/compras/agrupadores/tarjeta-embarque";
import { PARAMETROS_AGRUPADORES_VACIOS, type ParametrosAgrupadores } from "../src/components/compras/agrupadores/vista-agrupadores";
import { AYUDA_INGRESO_CD_Y_STOCK } from "../src/components/compras/agrupadores/vista-fechas";
import { textoEfecto } from "../src/components/compras/agrupadores/vista-mover-partir";
import {
  avisosLlegada,
  cabeceraPorCerrar,
  CODIGOS_OFRECEN_RECARGA,
  detallePaquete,
  objetivoDeGrupo,
  objetivoDePaquete,
  reaccionError,
  resumenSeleccion,
  claveGrupo,
  sePuedeCerrar,
  textoCompraLlegada,
  textoNoVencido,
  textoPaqueteCerrado,
  textoVencido,
  textoVistaReprogramar,
  TEXTO_PAQUETE_CERRADO,
  totalesDe,
  vistaAvisoLlegadas,
} from "../src/components/compras/agrupadores/vista-por-cerrar";
import {
  conteosPendiente,
  desgloseMarca,
  desgloseMes,
  filtrarTarjetas,
  opcionesMesIngreso,
  partesCabecera,
  pasaPendiente,
  porIngresarDetalle,
  posicionSinEmbarque,
  puedeValidar,
  resumenTarjetas,
  sinOcTarjeta,
  subtituloTarjeta,
  TEXTO_INSIGNIA_SIN_OC,
  TEXTO_LEYENDA_SIN_OC,
  TEXTO_INGRESO_PENDIENTE_SIN_OC,
  TEXTO_NADA_QUE_VALIDAR,
  textoConfirmarValidacion,
  textoEstadoTarjeta,
  textoPorIngresar,
} from "../src/components/compras/agrupadores/vista-tarjetas";
import { avisoConEnlace, AvisosCobertura, rotuloEnlace } from "../src/components/inicio/cobertura";
import type {
  AsignacionApi,
  BloqueoCierreApi,
  EfectoTarjetaApi,
  EmbarqueApi,
  EmbarqueDetalleApi,
  GrupoEmbarqueLlegadaApi,
  IngresoEmbarqueApi,
  PlanFechasApi,
  ResumenLlegadasApi,
} from "../src/lib/compras/agrupadores/tipos-api";
import type { AvisoCoberturaApi } from "../src/lib/cobertura/tipos-api";
import { asignacionApiL1Nov, embarqueApi261101, embarqueDetalleApi261101, EMBARQUE_AGR, PERFIL_AGR } from "./agrupadores.fixture";
import { grupo261101, ID_LLEGADAS } from "./llegadas.pantalla.fixture";

/**
 * 08o T2 (frontend): las tarjetas, el detalle, «Por cerrar», Mover o partir e Inicio muestran lo sin OC emitida (R-13 y la parte de pantalla
 * de R-2, R-5 a R-8, R-11, R-12 y R-14), con el tono claro del mes que pidió Javier. Casos sintéticos de la ficha (§6, datos comunes):
 * `261101` mixto (C-000031 OC 4512, 300 u, y C-000140 en negociación, 100 u, en nov-2026) y `270901` solo sin OC emitida (C-000141, OC 4530
 * en aprobación JPA, 7,000 u en ene-2027). Lógica pura y render estático, sin red ni navegador.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const sinHacer = async () => {};
const HOY = "2026-12-18";
const P = (op: Partial<ParametrosAgrupadores> = {}): ParametrosAgrupadores => ({ ...PARAMETROS_AGRUPADORES_VACIOS, ...op });

const ingreso = (op: Partial<IngresoEmbarqueApi> = {}): IngresoEmbarqueApi => ({ ...embarqueApi261101().ingreso, ...op });
const embarque = (op: Partial<EmbarqueApi> = {}, ing: Partial<IngresoEmbarqueApi> = {}): EmbarqueApi => ({ ...embarqueApi261101(), ...op, ingreso: ingreso(ing) });

/** 261101: 300 u firmes (OC 4512) + 100 u sin OC emitida (C-000140, en negociación), todo en nov-2026. */
const mixto = embarque(
  { codigo: "261101", proveedores: [{ id: "p-n", nombre: "Proveedor Norte" }], tipo: "local", viaje: null },
  {
    por_ingresar: 300,
    asignadas: 300,
    borrador: 100,
    por_mes: [{ mes: "2026-11", unidades: 300, posibles: 100, paquetes: [] }],
    por_marca: [
      { etiqueta: "ALFA", unidades: 300, posibles: 0 },
      { etiqueta: "BETA", unidades: 0, posibles: 100 },
    ],
    primer_mes: "2026-11",
    ocs: ["4512"],
    compras_sin_oc: [{ numero: "C-000140", numero_oc: null, etapa: "negociacion" }],
  },
);

/** 270901: solo sin OC emitida (C-000141, OC 4530 reservada, en aprobación JPA), 7,000 u en ene-2027. */
const soloSinOc = embarque(
  { id: EMBARQUE_AGR.e270301, codigo: "270901", nombre: "Contenedor Norte", periodo_llegada: "2027-01", proveedores: [{ id: "p-n", nombre: "Proveedor Norte" }], tipo: "local", viaje: null },
  {
    por_ingresar: 0,
    asignadas: 0,
    borrador: 7000,
    por_mes: [{ mes: "2027-01", unidades: 0, posibles: 7000, paquetes: [] }],
    por_marca: [{ etiqueta: "ALFA", unidades: 0, posibles: 7000 }],
    primer_mes: "2027-01",
    estado: "ingreso_pendiente",
    ocs: [],
    compras_sin_oc: [{ numero: "C-000141", numero_oc: "4530", etapa: "aprobacion_jpa" }],
  },
);

const firme = embarque();
const vacio = embarque({ id: EMBARQUE_AGR.e261201, codigo: "270301", nombre: "Planificado vacío", periodo_llegada: "2027-05" }, { por_ingresar: 0, asignadas: 0, borrador: 0, por_mes: [], por_marca: [], primer_mes: null, estado: "sin_pendientes", ocs: [] });

describe("R-13 · tarjetas: total, «de ellas N sin OC emitida» y desglose", () => {
  it("«Por ingresar»: la cifra grande es firme + sin OC emitida y debajo cuánto lo es; «todas sin OC emitida» si el firme es 0", () => {
    expect(textoPorIngresar(ingreso({ por_ingresar: 100, asignadas: 100, borrador: 7000 }))).toEqual({ cifra: "7,100 u", de: null, sinOc: "de ellas 7,000 sin OC emitida" });
    expect(textoPorIngresar(soloSinOc.ingreso)).toEqual({ cifra: "7,000 u", de: null, sinOc: "todas sin OC emitida" });
    // «de 15,000» sobre asignadas + sin OC emitida.
    expect(textoPorIngresar(ingreso({ por_ingresar: 3000, asignadas: 8000, borrador: 7000 })).de).toBe("de 15,000");
    expect(textoPorIngresar(firme.ingreso).sinOc).toBeNull();
  });

  it("por mes: un mes solo sin OC emitida nunca dice «0 u»; el mixto da el total y su parte sin OC emitida", () => {
    expect(desgloseMes(soloSinOc.ingreso)).toEqual(["ene-2027 · 7,000 u sin OC emitida"]);
    expect(desgloseMes(mixto.ingreso)).toEqual(["nov-2026 · 400 u (100 sin OC emitida)"]);
    expect(desgloseMes(ingreso({ por_mes: [{ mes: "2027-04", unidades: 0, posibles: 2400, paquetes: ["T2"] }] }))).toEqual(["abr-2027 · 2,400 u sin OC emitida (paquete T2)"]);
    for (const t of [...desgloseMes(soloSinOc.ingreso), ...desgloseMes(mixto.ingreso)]) expect(t).not.toMatch(/· 0 u/);
  });

  it("por marca: «(N sin OC emitida)» solo si la marca tiene; «otras» suma los dos", () => {
    expect(desgloseMarca(mixto.ingreso)).toEqual(["ALFA · 300 u", "BETA · 100 u sin OC emitida"]);
    const muchas = ingreso({
      por_marca: [
        { etiqueta: "ALFA", unidades: 500, posibles: 200 },
        { etiqueta: "BETA", unidades: 400, posibles: 0 },
        { etiqueta: "GAMA", unidades: 300, posibles: 0 },
        { etiqueta: "DELTA", unidades: 100, posibles: 100 },
        { etiqueta: "Otras", unidades: 50, posibles: 0 },
      ],
    });
    expect(desgloseMarca(muchas)).toEqual(["ALFA · 700 u (200 sin OC emitida)", "BETA · 400 u", "GAMA · 300 u", "otras 250 u (100 sin OC emitida)"]);
  });

  it("la cabecera: «(de ellas N sin OC emitida)» aparte del destacado; sin nada sin OC emitida, sin paréntesis", () => {
    const r = resumenTarjetas([mixto, soloSinOc, firme, vacio]);
    expect(r).toMatchObject({ conPendiente: 3, porIngresar: 7700, sinOc: 7100 });
    const c = partesCabecera(r, "2026-11");
    expect(c.destacado).toBe("3 embarques con pendiente · 7,700 u por ingresar");
    expect(c.aclaracion).toBe("(de ellas 7,100 sin OC emitida)");
    expect(partesCabecera(resumenTarjetas([firme]), "2026-11").aclaracion).toBeUndefined();
    expect(partesCabecera(resumenTarjetas([vacio]), "2026-11", "sin").aclaracion).toBeUndefined();
  });

  it("el subtítulo nombra las compras sin OC emitida con su etapa («por aprobar» en JPA y SA) y su OC si ya la tiene; hasta 3 con «+N»", () => {
    expect(subtituloTarjeta(mixto)).toEqual(["OC 4512", "Sin OC emitida: C-000140 (en negociación)", "Proveedor Norte", "Local"]);
    expect(subtituloTarjeta(soloSinOc)).toEqual(["Sin OC emitida: C-000141 (OC 4530, por aprobar)", "Proveedor Norte", "Local"]);
    const varias = embarque(
      {},
      {
        compras_sin_oc: [
          { numero: "C-000140", numero_oc: null, etapa: "negociacion" },
          { numero: "C-000141", numero_oc: "4530", etapa: "aprobacion_jpa" },
          { numero: "C-000142", numero_oc: null, etapa: "propuesta" },
          { numero: "C-000143", numero_oc: null, etapa: "aprobacion_sa" },
        ],
      },
    );
    expect(subtituloTarjeta(varias)[1]).toBe("Sin OC emitida: C-000140 (en negociación), C-000141 (OC 4530, por aprobar), C-000142 (en propuesta) +1");
  });
});

describe("R-2 · solo sin OC emitida = con pendiente (chips, mes de ingreso, orden y búsqueda)", () => {
  const lista = [firme, soloSinOc, vacio];
  it("«Con pendiente» lo incluye y «Sin pendiente» no; el chip lo cuenta", () => {
    expect(pasaPendiente(soloSinOc, "con")).toBe(true);
    expect(pasaPendiente(soloSinOc, "sin")).toBe(false);
    expect(conteosPendiente(lista, P(), PERFIL_AGR.c1, false)).toEqual({ con: 2, sin: 1, cancelados: 0, todos: 3 });
  });

  it("el selector «Mes de ingreso» ofrece su mes y lo filtra; la tarjeta «Sin embarque» va después de él", () => {
    expect(opcionesMesIngreso(lista, null)).toEqual(["2026-11", "2027-01"]);
    expect(filtrarTarjetas(lista, P({ mesIngreso: "2027-01" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["270901"]);
    expect(posicionSinEmbarque(lista)).toBe(2);
  });

  it("la búsqueda en el navegador lo encuentra por el número de la compra sin OC emitida o por su OC reservada", () => {
    expect(filtrarTarjetas(lista, P({ q: "4530" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["270901"]);
    expect(filtrarTarjetas(lista, P({ q: "c-000141" }), PERFIL_AGR.c1, false).map((e) => e.codigo)).toEqual(["270901"]);
  });
});

describe("color (pedido de Javier): lo sin OC emitida en el tono claro del mismo color del mes", () => {
  it("toda sin OC emitida: `data-sin-oc=\"todo\"`, el color de su mes, la insignia «Sin OC emitida» y los textos de los recuadros en tinta", () => {
    expect(sinOcTarjeta(soloSinOc.ingreso)).toBe("todo");
    const h = html(createElement(TarjetaEmbarque, { embarque: soloSinOc, href: "/e", hoy: HOY }));
    expect(h).toMatch(/^<div [^>]*data-color-mes="5"[^>]*data-sin-oc="todo"/);
    expect(h).toMatch(/data-insignia-sin-oc=""><span class="[^"]*bg-mes-claro text-tinta[^"]*">Sin OC emitida<\/span>/);
    expect(TEXTO_INSIGNIA_SIN_OC).toBe("Sin OC emitida");
    expect(h).toContain("todas sin OC emitida");
    expect(h.match(/group-data-\[sin-oc=todo\]:text-tinta/g)!.length).toBeGreaterThanOrEqual(3);
    expect(h).toContain("ene-2027 · 7,000 u <span class=\"whitespace-nowrap rounded bg-mes-claro px-1 text-tinta\" data-parte-sin-oc=\"\">sin OC emitida</span>");
    expect(h).not.toContain("no cuentan");
  });

  it("mixta: el color normal del mes (sin insignia) y, en «Por mes» y «Por marca», la parte sin OC emitida en el tono claro", () => {
    expect(sinOcTarjeta(mixto.ingreso)).toBe("parte");
    const h = html(createElement(TarjetaEmbarque, { embarque: mixto, href: "/e", hoy: HOY }));
    expect(h).toMatch(/^<div [^>]*data-color-mes="[1-5]"[^>]*data-sin-oc="parte"/);
    expect(h).not.toContain("data-insignia-sin-oc");
    expect(h).toContain("de ellas 100 sin OC emitida");
    expect(h).toContain("nov-2026 · 400 u <span class=\"whitespace-nowrap rounded bg-mes-claro px-1 text-tinta\" data-parte-sin-oc=\"\">(100 sin OC emitida)</span>");
    expect(h).toContain("BETA · 100 u <span class=\"whitespace-nowrap rounded bg-mes-claro px-1 text-tinta\" data-parte-sin-oc=\"\">sin OC emitida</span>");
  });

  it("sin nada sin OC emitida la tarjeta no cambia (sin `data-sin-oc`); cancelada, tampoco", () => {
    expect(html(createElement(TarjetaEmbarque, { embarque: firme, href: "/e", hoy: HOY }))).not.toContain("data-sin-oc");
    const cancelado = embarque({ estado: "cancelado" }, { estado: "cancelado", por_ingresar: 0, borrador: 0, por_mes: [] });
    expect(html(createElement(TarjetaEmbarque, { embarque: cancelado, href: "/e", hoy: HOY }))).not.toContain("data-sin-oc");
  });

  it("la leyenda suma «Tono claro = sin OC emitida.» con la muestra de los cinco tonos claros (decorativa), en Embarques y en «Por cerrar»", () => {
    const l = html(createElement(LeyendaColorMes));
    expect(TEXTO_LEYENDA_SIN_OC).toBe("Tono claro = sin OC emitida.");
    expect(l).toContain(TEXTO_LEYENDA_SIN_OC);
    for (const n of ["1", "2", "3", "4", "5"]) expect(l).toContain(`bg-mes-${n}-claro`);
    expect(l.match(/aria-hidden="true"/g)).toHaveLength(2);
    const lista = html(createElement(ListaTarjetas, { embarques: [soloSinOc], enlace: () => "/e", hrefSinEmbarque: "/s", vacio: { titulo: "x" }, hoy: HOY }));
    expect(lista).toContain(TEXTO_LEYENDA_SIN_OC);
  });

  describe("la paleta clara en globals.css (sin sexto color: uno por cada color del mes)", () => {
    const CSS = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    const raiz = CSS.match(/:root \{([^}]*)\}/)![1];
    const hex = (nombre: string) => {
      const v = raiz.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6});`));
      if (!v) throw new Error(`falta --${nombre}`);
      return v[1];
    };
    const lum = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contraste = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const tono = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      const t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (t * 60 + 360) % 360;
    };

    it.each(["1", "2", "3", "4", "5"])("mes-%s-claro: el texto oscuro encima ≥ 4,5:1 (AA), el color del mes ≥ 3:1, más oscuro que el suave y del mismo tono", (n) => {
      const claro = hex(`mes-${n}-claro`);
      expect(contraste(hex("tinta"), claro)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(hex(`mes-${n}`), claro)).toBeGreaterThanOrEqual(3);
      expect(lum(claro)).toBeLessThan(lum(hex(`mes-${n}-suave`)));
      expect(lum(claro)).toBeGreaterThan(lum(hex(`mes-${n}`)));
      expect(Math.abs(tono(claro) - tono(hex(`mes-${n}`)))).toBeLessThan(8);
    });

    it("expuestos a Tailwind; cada `data-color-mes` fija su `--mes-claro` y una tarjeta toda sin OC emitida lleva banda y recuadros claros con el título en tinta", () => {
      const claros = ["1", "2", "3", "4", "5"].map((n) => hex(`mes-${n}-claro`).toLowerCase());
      expect(new Set(claros).size).toBe(5);
      for (const n of ["1", "2", "3", "4", "5"]) {
        expect(CSS).toContain(`--color-mes-${n}-claro: var(--mes-${n}-claro);`);
        expect(CSS).toMatch(new RegExp(`\\[data-color-mes="${n}"\\] \\{[^}]*--mes-claro: var\\(--mes-${n}-claro\\);`));
      }
      expect(CSS).toContain("--color-mes-claro: var(--mes-claro);");
      const regla = /\[data-sin-oc="todo"\] \{([^}]*)\}/.exec(CSS);
      expect(regla).not.toBeNull();
      for (const d of ["--mes-suave: var(--mes-claro);", "--mes-banda: var(--mes-claro);", "--mes-tinta: var(--tinta);"]) expect(regla![1]).toContain(d);
      // Va después de las reglas de cada color (misma especificidad: gana la última).
      expect(CSS.indexOf('[data-sin-oc="todo"] {')).toBeGreaterThan(CSS.indexOf('[data-color-mes="neutro"] {'));
    });
  });
});

describe("QA 08o · H1: toda sin OC emitida no dice «(Por recibir)»; la mixta, sí", () => {
  it("textoEstadoTarjeta: firme 0 y algo sin OC emitida ⇒ «Ingreso pendiente» a secas; mixta y firme ⇒ «Ingreso pendiente (Por recibir)»", () => {
    expect(TEXTO_INGRESO_PENDIENTE_SIN_OC).toBe("Ingreso pendiente");
    expect(textoEstadoTarjeta(soloSinOc.ingreso)).toBe("Ingreso pendiente");
    expect(textoEstadoTarjeta({ ...mixto.ingreso, estado: "ingreso_pendiente" })).toBe("Ingreso pendiente (Por recibir)");
    expect(textoEstadoTarjeta({ ...firme.ingreso, estado: "ingreso_pendiente" })).toBe("Ingreso pendiente (Por recibir)");
    // Los otros estados no cambian aunque todo sea sin OC emitida.
    expect(textoEstadoTarjeta({ ...soloSinOc.ingreso, estado: "ingreso_vencido" })).toBe("Ingreso vencido");
    expect(textoEstadoTarjeta({ ...soloSinOc.ingreso, estado: "retrasado", en_cd_desde: "2026-03-12" })).toBe("Retrasado · en CD desde 12-mar-26");
  });

  it("la tarjeta toda sin OC emitida lleva «Ingreso pendiente» junto a la pastilla «Sin OC emitida», sin «(Por recibir)»; la mixta lo conserva", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: soloSinOc, href: "/e", hoy: HOY }));
    expect(h).toMatch(/data-estado-tarjeta="ingreso_pendiente"><span class="[^"]*">Ingreso pendiente<\/span>/);
    expect(h).not.toContain("(Por recibir)");
    expect(h).toContain("data-insignia-sin-oc");
    const m = html(createElement(TarjetaEmbarque, { embarque: { ...mixto, ingreso: { ...mixto.ingreso, estado: "ingreso_pendiente" } }, href: "/e", hoy: HOY }));
    expect(m).toContain("Ingreso pendiente (Por recibir)");
  });

  it("el bloque «Por ingresar» del detalle, igual", () => {
    const det = (ing: IngresoEmbarqueApi): EmbarqueDetalleApi => ({ ...embarqueDetalleApi261101(), ingreso: ing, asignaciones: [], paquetes: [], validaciones: [], cierre: null });
    const h = html(createElement(PorIngresar, { embarque: det(soloSinOc.ingreso) }));
    expect(h).toMatch(/data-estado-tarjeta="ingreso_pendiente"><span class="[^"]*">Ingreso pendiente<\/span>/);
    expect(h).not.toContain("(Por recibir)");
    expect(html(createElement(PorIngresar, { embarque: det({ ...mixto.ingreso, estado: "ingreso_pendiente" }) }))).toContain("Ingreso pendiente (Por recibir)");
  });
});

describe("QA 08o · H2: la pastilla sin OC emitida va en una sola pieza y con el paréntesis pegado", () => {
  it("tarjeta: «(100 sin OC emitida)» dentro de la pastilla, con `whitespace-nowrap` y sin espacios junto al paréntesis", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: mixto, href: "/e", hoy: HOY }));
    const pastillas = [...h.matchAll(/<span class="([^"]*)" data-parte-sin-oc="">([^<]*)<\/span>/g)];
    expect(pastillas.length).toBeGreaterThanOrEqual(2);
    for (const [, clase, texto] of pastillas) {
      expect(clase.split(" ")).toContain("whitespace-nowrap");
      expect(texto).not.toMatch(/\(\s|\s\)/);
    }
    expect(pastillas.map((p) => p[2])).toContain("(100 sin OC emitida)");
    // Nada del paréntesis queda fuera de la pastilla.
    expect(h).not.toContain("(<span");
    expect(h).not.toContain("</span>)");
  });

  it("detalle (sin color de mes): el mismo texto, pegado, sin pastilla", () => {
    const det: EmbarqueDetalleApi = { ...embarqueDetalleApi261101(), ingreso: mixto.ingreso, asignaciones: [], paquetes: [], validaciones: [], cierre: null };
    const h = html(createElement(PorIngresar, { embarque: det }));
    expect(h).toContain('<span data-parte-sin-oc="">(100 sin OC emitida)</span>');
    expect(h).not.toContain("bg-mes-claro");
  });
});

describe("§5.2 · detalle del embarque", () => {
  const asig = (op: Omit<Partial<AsignacionApi>, "compra"> & { compra?: Partial<AsignacionApi["compra"]> }): AsignacionApi => {
    const base = asignacionApiL1Nov();
    return { ...base, ...op, compra: { ...base.compra, ...(op.compra ?? {}) } };
  };
  const detalle270901 = (): EmbarqueDetalleApi => ({
    ...embarqueDetalleApi261101(),
    ...soloSinOc,
    paquetes: [],
    asignaciones: [asig({ id: "a-141", paquete_id: null, pendiente: 7000, unidades: 7000, compra: { id: "c-141", numero: "C-000141", numero_oc: "4530", estado: "borrador" } })],
    validaciones: [],
    cierre: null,
  });
  const props = { opciones: null, viajes: [], asignables: [], perfilId: PERFIL_AGR.c1, codigosEmbarque: [], codigosPaquete: [], hrefViaje: (id: string) => `/v/${id}`, onRecargar: sinHacer, onMensaje: noop };

  it("«Por ingresar» marca C-000141 con su etapa y el paquete dice «(todas sin OC emitida)»", () => {
    const g = porIngresarDetalle(detalle270901());
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ titulo: "Sin paquete", unidades: 7000, posibles: 7000, ocs: [{ oc: "C-000141 (OC 4530)", sinOc: { etapa: "aprobacion_jpa" }, unidades: 7000 }] });
    const h = html(createElement(PorIngresar, { embarque: detalle270901() }));
    expect(h).toContain("C-000141 (OC 4530)");
    expect(h).toContain("Sin OC emitida · por aprobar");
    expect(h).toContain("7,000 u (todas sin OC emitida)");
    expect(h).not.toContain("OC C-000141");
    // El detalle no lleva color de mes (UX 12): la parte sin OC emitida va como texto.
    expect(h).not.toContain("bg-mes");
    // Cada compra enlaza a su ficha en Registro para verla, editarla o confirmarla (pedido de Javier del 2026-12-18).
    expect(h).toMatch(/<a [^>]*href="\/compras\/registro\?compra=c-141"[^>]*>C-000141 \(OC 4530\)<\/a>/);
  });

  it("R-11: [Validar] no se ofrece si el firme es 0 y hay algo sin OC emitida; el vacío y el mixto, sí", () => {
    expect(puedeValidar(soloSinOc)).toBe(false);
    expect(puedeValidar(vacio)).toBe(true);
    expect(puedeValidar(mixto)).toBe(true);
    const h = html(createElement(DetalleEmbarque, { ...props, embarque: detalle270901(), rol: "planner" }));
    expect(h).not.toContain("Validar contra Por recibir");
    expect(h).toContain(TEXTO_NADA_QUE_VALIDAR);
    expect(TEXTO_NADA_QUE_VALIDAR).toBe("Nada con OC emitida que validar contra Por recibir.");
    const mixtoDetalle: EmbarqueDetalleApi = { ...embarqueDetalleApi261101(), ingreso: mixto.ingreso };
    const m = html(createElement(DetalleEmbarque, { ...props, embarque: mixtoDetalle, rol: "planner" }));
    expect(m).toContain("Validar contra Por recibir");
    expect(m).not.toContain(TEXTO_NADA_QUE_VALIDAR);
  });

  it("el modal de validar confirma solo lo firme y dice que lo sin OC emitida no se valida", () => {
    expect(textoConfirmarValidacion(mixto)).toBe("Confirmas que el embarque 261101 coincide con Por recibir: 300 u por ingresar (nov-2026 300). Las 100 u sin OC emitida no están en Por recibir y no se validan.");
    expect(textoConfirmarValidacion(firme)).toBe("Confirmas que el embarque 261101 coincide con Por recibir: 300 u por ingresar (nov-2026 300).");
  });

  it("R-7: el paquete cerrado con lo sin OC emitida pendiente dice «Cerrado sin mover stock (quedan 100 u sin OC emitida)»", () => {
    expect(textoPaqueteCerrado({ quedan_posibles: 100 })).toBe("Cerrado sin mover stock (quedan 100 u sin OC emitida)");
    expect(textoPaqueteCerrado({ quedan_posibles: 0 })).toBe(TEXTO_PAQUETE_CERRADO);
    const base = embarqueDetalleApi261101();
    const cierre = { at: "2026-12-04T15:00:00.000Z", por: { perfil_id: PERFIL_AGR.pl, nombre: "P" }, quedan_posibles: 100 };
    const e: EmbarqueDetalleApi = { ...base, paquetes: [{ ...base.paquetes[0], cierre }, base.paquetes[1]] };
    expect(html(createElement(DetalleEmbarque, { ...props, embarque: e, rol: "planner" }))).toContain("Cerrado sin mover stock (quedan 100 u sin OC emitida)");
  });

  it("el diálogo de fechas explica las dos variantes (solo el Ingreso CD, o el ingreso al stock que sigue al CD)", () => {
    const h = html(createElement(DialogoFechas, { embarque: detalle270901(), onAplicado: noop, onCerrar: noop }));
    expect(AYUDA_INGRESO_CD_Y_STOCK[0]).toBe("Si cambias solo el Ingreso CD y el Ingreso al stock está fijado, el mes de ingreso no cambia, ni tampoco el flujo.");
    expect(AYUDA_INGRESO_CD_Y_STOCK[1]).toBe("Si el Ingreso al stock está sin fijar (o lo igualas al Ingreso CD), sigue al CD: el mes cambia y las unidades, con OC emitida o sin ella, se mueven en el flujo.");
    for (const t of AYUDA_INGRESO_CD_Y_STOCK) expect(h).toContain(t);
  });
});

describe("§5.3 · «Por cerrar» con lo sin OC emitida", () => {
  const bloqueoAprobacion: BloqueoCierreApi = {
    motivo: "sin_oc_vencido",
    texto: "La compra C-000141 está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala.",
    compras: [{ id: "c-141", numero: "C-000141", fecha_compra: "2026-09-10", mes_llegada: "2026-11" }],
  };
  /** 270901 vencido: 7,000 u sin OC emitida en nov-2026, todo bloqueado. */
  const g270901 = (): GrupoEmbarqueLlegadaApi => {
    const base = grupo261101();
    return {
      ...base,
      id: "e-270901",
      rotulo: "Embarque 270901",
      embarque: { ...soloSinOc, ingreso: { ...soloSinOc.ingreso, estado: "ingreso_vencido" } },
      vencido: 0,
      vencido_posibles: 7000,
      paquetes: [{ paquete: null, meses: ["2026-11"], vencido: 0, vencido_posibles: 7000, compras: [{ id: "c-141", numero: "C-000141", numero_oc: "4530", proveedor: "Proveedor Norte", unidades: 7000, sin_oc: true, etapa: "aprobacion_jpa" }], estimado: false, desalineadas: 0, fija_paquete: null, estado_embarque_despues: null, bloqueo_cierre: bloqueoAprobacion }],
      no_vencido: [],
      compras: [{ id: "c-141", numero: "C-000141", numero_oc: "4530", proveedor: "Proveedor Norte", unidades: 7000, sin_oc: true, etapa: "aprobacion_jpa" }],
      borradores_excluidos: 1,
      bloqueo_cierre: bloqueoAprobacion,
    };
  };
  /** 261101 mixto: 300 firmes + 100 sin OC emitida (C-000140), con el paquete T1 solo firme (se sigue cerrando). */
  const g261101 = (): GrupoEmbarqueLlegadaApi => {
    const base = grupo261101();
    const bloqueo: BloqueoCierreApi = {
      motivo: "sin_oc_vencido",
      texto: "La compra C-000140 está en negociación: no puede haber llegado. Reprográmala. Para mover solo esa compra, usa Partir ingreso… en el detalle del embarque; después cierra el resto.",
      compras: [{ id: "c-140", numero: "C-000140", fecha_compra: "2026-10-01", mes_llegada: "2026-11" }],
    };
    return {
      ...base,
      vencido_posibles: 100,
      paquetes: [{ ...base.paquetes[0], vencido_posibles: 100, compras: [...base.paquetes[0].compras, { id: "c-140", numero: "C-000140", numero_oc: null, proveedor: "Proveedor Norte", unidades: 100, sin_oc: true, etapa: "negociacion" }], bloqueo_cierre: bloqueo }, base.paquetes[1]],
      bloqueo_cierre: bloqueo,
    };
  };
  const pie = (g: GrupoEmbarqueLlegadaApi, puedeCerrar = true, abierto = false) =>
    html(createElement(PieEmbarque, { g, puedeCerrar, marcado: false, onMarcar: noop, abierto, onAbrir: noop, ocupado: false, pidiendo: null, onCerrar: noop, onReprogramar: noop }));

  it("R-5: «Vencido: 400 u (de ellas 100 sin OC emitida)» o «Vencido: 7,000 u sin OC emitida»; la cabecera y los totales con lo sin OC emitida", () => {
    expect(textoVencido(g261101())).toBe("Vencido: 400 u (de ellas 100 sin OC emitida)");
    expect(textoVencido(g270901())).toBe("Vencido: 7,000 u sin OC emitida");
    expect(textoVencido(grupo261101())).toBe("Vencido: 300 u");
    const t = totalesDe([g261101(), g270901()]);
    expect(t).toEqual({ llegadas: 2, embarques: 2, compras: 0, unidades: 300, unidades_posibles: 7100 });
    expect(cabeceraPorCerrar("2026-11", "2026-12", t).cifra).toBe("2 llegadas · 7,400 u (de ellas 7,100 sin OC emitida)");
    expect(detallePaquete(g270901().paquetes[0])).toBe("nov-2026 · 7,000 u sin OC emitida");
    expect(textoNoVencido({ mes: "2027-01", unidades: 200, posibles: 100, paquetes: [] })).toBe("300 u (de ellas 100 sin OC emitida) llegan ene-2027: no se cierran");
    expect(textoCompraLlegada(g270901().compras[0])).toBe("C-000141 · OC 4530 · Proveedor Norte · 7,000 u · sin OC emitida (por aprobar)");
    expect(textoCompraLlegada({ numero: "C-000140", numero_oc: null, proveedor: "Proveedor Norte", unidades: 100, sin_oc: true, etapa: "negociacion" })).toBe("C-000140 · Proveedor Norte · 100 u · sin OC emitida (en negociación)");
  });

  it("R-5: la alerta da el total «de ellas N sin OC emitida»; si todo es sin OC emitida pide reprogramar (no se cierra)", () => {
    const r: ResumenLlegadasApi = { estado: "ok", k_prima: "2026-11", periodo_actual: "2026-12", llegadas: 3, embarques: 2, compras: 1, unidades: 550, unidades_posibles: 300 };
    const v = vistaAvisoLlegadas(r);
    expect(v.tipo === "aviso" && v.detalle).toBe("3 llegadas con ingreso anterior a diciembre 2026 (2 embarques y 1 compra sin embarque · 850 u, de ellas 300 sin OC emitida). El stock está cargado hasta noviembre 2026: ciérralas si ya llegaron (no mueve stock) o reprográmalas si no.");
    const solo = vistaAvisoLlegadas({ ...r, llegadas: 1, embarques: 1, compras: 0, unidades: 0, unidades_posibles: 7000 });
    expect(solo.tipo === "aviso" && solo.detalle).toBe("1 llegada con ingreso anterior a diciembre 2026 (1 embarque · 7,000 u sin OC emitida). El stock está cargado hasta noviembre 2026: reprográmala: lo que no tiene la OC emitida no se cierra.");
    const sinNada = vistaAvisoLlegadas({ ...r, unidades_posibles: 0 });
    expect(sinNada.tipo === "aviso" && sinNada.detalle).toContain("· 550 u).");
  });

  it("R-6: con el bloqueo `sin_oc_vencido` no hay [Cerrar] ni casilla: sale su texto con el enlace a la compra, sin el aviso de borradores, y [Reprogramar] sigue", () => {
    expect(sePuedeCerrar(g270901())).toBe(false);
    const h = pie(g270901());
    expect(h).toContain('data-bloqueo-cierre="sin_oc_vencido"');
    expect(h).toContain(bloqueoAprobacion.texto);
    expect(h).toContain("Abrir C-000141");
    expect(h).not.toContain(">Cerrar<");
    expect(h).not.toContain("para cerrar en bloque");
    expect(h).toContain(">Reprogramar<");
    expect(h).toContain("Vencido: <span class=\"num\">7,000 u sin OC emitida</span>");
    expect(h).not.toContain("compra sin OC emitida: no se cierra");
    expect(avisosLlegada(g270901())).toEqual([]);
    // Sin bloqueo, el aviso de borradores sigue como en 08e.
    expect(avisosLlegada(grupo261101())).toHaveLength(1);
  });

  it("R-6: «Cerrar seleccionados» ignora el embarque bloqueado; un paquete del mismo embarque sin nada sin OC emitida se sigue cerrando", () => {
    const sel = resumenSeleccion([g261101(), g270901()], new Set([claveGrupo(g261101()), claveGrupo(g270901())]));
    expect(sel.n).toBe(0);
    const h = pie(g261101(), true, true);
    // «Sin paquete» (con C-000140) bloqueado; T1 (solo C-000031) con [Cerrar paquete].
    expect(h.match(/Cerrar paquete/g)).toHaveLength(1);
    expect(h).toContain("C-000140 · Proveedor Norte · 100 u · sin OC emitida (en negociación)");
    expect(h).toContain("Partir ingreso…");
  });

  it("R-8: un paquete solo sin OC emitida se reprograma (sin [Cerrar paquete]); la vista previa cuenta lo sin OC emitida", () => {
    const g = g270901();
    g.paquetes = [{ ...g.paquetes[0], paquete: { id: ID_LLEGADAS.t1, codigo: "T1", nombre: "Bolsos", ingreso_propio: false, fecha_ingreso: null } }];
    const h = pie(g, true, true);
    expect(h).toContain("Reprogramar paquete");
    expect(h).not.toContain("Cerrar paquete");
    const o = objetivoDeGrupo(g270901());
    expect(o).toMatchObject({ unidades: 7000, posibles: 7000 });
    const p = g.paquetes[0];
    if (!p.paquete) throw new Error("sin paquete");
    expect(objetivoDePaquete(g, { ...p, paquete: p.paquete })).toMatchObject({ unidades: 7000, posibles: 7000 });
    const plan = { movimientos: [], meses: [{ de: "2026-11", a: "2027-01", unidades: 7000 }] } as unknown as PlanFechasApi;
    expect(textoVistaReprogramar(o, plan)).toBe("Embarque 270901 · 7,000 u sin OC emitida de nov-2026 → ene-2027.");
    const mixtoPlan = { movimientos: [], meses: [{ de: "2026-11", a: "2026-12", unidades: 400 }] } as unknown as PlanFechasApi;
    expect(textoVistaReprogramar(objetivoDeGrupo(g261101()), mixtoPlan)).toBe("Embarque 261101 · 400 u (de ellas 100 sin OC emitida) de nov-2026 → dic-2026. T2 no cambia.");
  });

  it("R-13: ante `409 sin_oc_vencido` se ofrece «Recargar»", () => {
    expect(CODIGOS_OFRECEN_RECARGA).toContain("sin_oc_vencido");
    expect(reaccionError("sin_oc_vencido")).toBe("ofrecer");
  });
});

describe("R-14 · Mover o partir: la vista previa cuenta lo sin OC emitida", () => {
  const efecto = (op: Partial<EfectoTarjetaApi>): EfectoTarjetaApi => ({ embarque_id: null, codigo: null, por_ingresar_antes: 0, por_ingresar_despues: 0, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [], validacion_caduca: false, ...op });
  it("«261101: por ingresar 400 → 300 u (de ellas 100 → 0 sin OC emitida)»; mover una compra sin OC emitida ya no es «0 → 0»", () => {
    const e = [efecto({ codigo: "261101", por_ingresar_antes: 300, por_ingresar_despues: 300, posibles_antes: 100, posibles_despues: 0 }), efecto({ codigo: "270301", posibles_antes: 0, posibles_despues: 100 })];
    expect(textoEfecto(e)).toBe("261101: por ingresar 400 → 300 u (de ellas 100 → 0 sin OC emitida) · 270301: 0 → 100 u (de ellas 0 → 100 sin OC emitida)");
    expect(textoEfecto([efecto({ codigo: "261101", por_ingresar_antes: 700, por_ingresar_despues: 0 })])).toBe("261101: por ingresar 700 → 0 u");
  });
});

describe("R-12 · Inicio: lo sin OC emitida vencido en embarques enlaza a «Por cerrar»", () => {
  const avisos: AvisoCoberturaApi[] = [
    { codigo: "vencidas_firmes_al_primer_mes", texto: "300 u de compras con OC …", unidades: 300, enlace: "/compras/agrupadores?pestana=por-cerrar" },
    { codigo: "vencidas_posibles_en_embarques", texto: "100 u de compras sin OC emitida en embarques tenían que llegar en meses ya cerrados: reprográmalas en Por cerrar.", unidades: 100, enlace: "/compras/agrupadores?pestana=por-cerrar" },
    { codigo: "vencidas_posibles_al_primer_mes", texto: "50 u de compras sin OC …", unidades: 50, enlace: "/compras/registro" },
  ];
  it("cada aviso con su rótulo; el de embarques, para todos los roles (reprogramar es de los cuatro)", () => {
    expect(rotuloEnlace(avisos[1])).toBe("Reprogramar en «Por cerrar»");
    expect(rotuloEnlace(avisos[0])).toBe("Revisar en «Por cerrar»");
    expect(rotuloEnlace(avisos[2])).toBe("Ir a Registro de compras");
    expect(avisoConEnlace(avisos[1], false)).toBe(true);
    expect(avisoConEnlace(avisos[0], false)).toBe(false);
    const h = html(createElement(AvisosCobertura, { avisos, meses: ["2026-12"], rol: "comprador" }));
    expect(h).toContain("Reprogramar en «Por cerrar»");
    expect(h).not.toContain("Revisar en «Por cerrar»");
    expect(h).toContain("Ir a Registro de compras");
    expect(html(createElement(AvisosCobertura, { avisos, meses: ["2026-12"], rol: "planner" }))).toContain("Revisar en «Por cerrar»");
  });
});
