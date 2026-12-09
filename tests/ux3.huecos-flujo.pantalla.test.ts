import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArbolRespuesta } from "@/lib/arbol/tipos-api";
import type { FiltrosConciliacion, FiltrosFlujo, HuecosApi } from "@/lib/flujo/tipos-api";
import { AVISO_FILTRO_NO_ENCONTRADO, AVISO_LINEA_FUERA_DE_CASCADA, PARAMETROS_QUE_NUNCA_VIAJAN, textoGmAjeno } from "@/components/compras/filtros-compartidos";
import {
  aplanarTarjetas,
  catalogoHuecosLeido,
  enlaceFila,
  filtrarTarjetas,
  haciaFlujo,
  opcionesHuecos,
  PARAMETROS_HUECOS_VACIOS,
  resolverUrlHuecos,
} from "@/components/compras/vista-huecos";
import {
  catalogoFlujoLeido,
  consultaFlujo,
  filtrosConciliacion,
  filtrosFlujo,
  hrefHuecosDesdeFlujo,
  leerParametrosFlujo,
  PARAMETROS_FLUJO_VACIOS,
  resolverUrlFlujo,
} from "@/components/compras/vista-flujo";
import { HuecosPanel } from "@/app/(app)/compras/huecos-panel";
import { FlujoPanel } from "@/app/(app)/compras/flujo/flujo-panel";
import { flujoEjemplo, huecosEjemplo } from "./flujo.fixture";

/**
 * UX 3 · T7 (ficha `docs/modulos/ux3-filtros-y-menu.md`, §3.1 a §4.4): Huecos (`/compras`) y Flujo mensual (`/compras/flujo`) con el contrato
 * de URL común y la barra común. R-2, R-4 y R-6 integradas en las vistas (`resolverUrlHuecos`, `haciaFlujo`, `resolverUrlFlujo`,
 * `hrefHuecosDesdeFlujo`) y R-13 del Flujo, más el render de las dos pantallas (servidor, sin red: los hooks de lectura se sustituyen).
 */

// ─── Datos de prueba: el fixture de Huecos, que ya trae un id por nombre y «Mis…» = HOMBRE · URBANO (ux3.huecos-ids.test.ts) ───

const SIN_FILAS = "e0000000-0000-4000-8000-0000000000ff";
const HUECOS = huecosEjemplo();
const cat = HUECOS.catalogo;
const ID = {
  hombre: cat.ids.generos[cat.generos.indexOf("HOMBRE")]!,
  mujer: cat.ids.generos[cat.generos.indexOf("MUJER")]!,
  urbano: cat.ids.mundos[cat.mundos.indexOf("URBANO")]!,
  casual: cat.ids.mundos[cat.mundos.indexOf("CASUAL")]!,
  formal: cat.ids.mundos[cat.mundos.indexOf("FORMAL")]!,
  denim: cat.ids.lineas[cat.lineas.indexOf("DENIM")]!,
  camisa: cat.ids.lineas[cat.lineas.indexOf("CAMISA")]!,
  linea004: cat.ids.lineas[cat.lineas.indexOf("LINEA 004")]!,
  reconocido: cat.agrupaciones[0].id,
};
const CATALOGO_HUECOS = catalogoHuecosLeido({ datos: HUECOS, error: null });
const lector = (q: string) => {
  const u = new URLSearchParams(q);
  return (k: string) => u.get(k);
};

/** El árbol completo de M1 para el Flujo: HOMBRE › URBANO › DENIM, HOMBRE › FORMAL › CAMISA, MUJER › CASUAL › LINEA 004 (mismos ids). */
const ARBOL = {
  resumen: {},
  generos: [
    {
      id: ID.hombre,
      nombre: "HOMBRE",
      mundos: [
        { id: ID.urbano, nombre: "URBANO", lineas: [{ nodo_id: "n1", linea_id: ID.denim, nombre: "DENIM" }] },
        { id: ID.formal, nombre: "FORMAL", lineas: [{ nodo_id: "n2", linea_id: ID.camisa, nombre: "CAMISA" }] },
      ],
    },
    { id: ID.mujer, nombre: "MUJER", mundos: [{ id: ID.casual, nombre: "CASUAL", lineas: [{ nodo_id: "n3", linea_id: ID.linea004, nombre: "LINEA 004" }] }] },
  ],
} as unknown as ArbolRespuesta;
const AGRUPACIONES = [{ id: ID.reconocido, nombre: "RECONOCIDO" }];
const CATALOGO_FLUJO = catalogoFlujoLeido(ARBOL, null, AGRUPACIONES);

// ─── R-2: compatibilidad de Huecos, integrada en la vista ───

describe("R-2 · Huecos lee los enlaces viejos y los reescribe una vez en la forma nueva", () => {
  it("`genero` por nombre (sin distinguir mayúsculas) y `alcance=todas` pasan a id y `mio=0`; la consulta nueva no lleva nombres ni `alcance`", () => {
    for (const nombre of ["HOMBRE", "hombre"]) {
      const r = resolverUrlHuecos(lector(`genero=${nombre}&alcance=todas&estado=falta`), CATALOGO_HUECOS);
      expect(r.parametros).toEqual({ ...PARAMETROS_HUECOS_VACIOS, mio: false, genero: ID.hombre, estado: "falta" });
      expect(r.avisos).toEqual([]);
      expect(r.reescribir).toBe(`mio=0&genero=${ID.hombre}&estado=falta`);
      expect(r.reescribir).not.toMatch(/alcance|HOMBRE|hombre/);
    }
  });

  it("un nombre desconocido se quita con el aviso informativo; lo demás se resuelve", () => {
    const r = resolverUrlHuecos(lector("genero=MARCIANO&mundo=URBANO&agrupacion=RECONOCIDO&alcance=mias"), CATALOGO_HUECOS);
    expect(r.parametros).toMatchObject({ mio: true, genero: null, mundo: ID.urbano, agrupacion: ID.reconocido });
    expect(r.avisos).toEqual([AVISO_FILTRO_NO_ENCONTRADO]);
    expect(r.reescribir).toBe(`mio=1&mundo=${ID.urbano}&agrupacion=${ID.reconocido}`);
  });

  it("con `alcance` y `mio` a la vez manda `mio`", () => {
    expect(resolverUrlHuecos(lector("alcance=mias&mio=0"), CATALOGO_HUECOS).parametros.mio).toBe(false);
    expect(resolverUrlHuecos(lector("alcance=todas&mio=1"), CATALOGO_HUECOS).parametros.mio).toBe(true);
  });

  it("con el catálogo `null` (cargando o tras un error) no se resuelve, no se avisa y no se reescribe", () => {
    expect(catalogoHuecosLeido({ datos: null, error: null })).toBeNull();
    expect(catalogoHuecosLeido({ datos: HUECOS, error: "No se pudo leer" })).toBeNull();
    const r = resolverUrlHuecos(lector("genero=MARCIANO&linea=DENIM&alcance=todas"), null);
    expect(r.parametros).toEqual({ ...PARAMETROS_HUECOS_VACIOS, mio: false });
    expect(r.avisos).toEqual([]);
    expect(r.reescribir).toBeNull();
  });

  it("una URL ya en la forma nueva no se reescribe", () => {
    expect(resolverUrlHuecos(lector(`mio=1&genero=${ID.hombre}&estado=exceso&meses=9`), CATALOGO_HUECOS).reescribir).toBeNull();
    expect(resolverUrlHuecos(lector(""), CATALOGO_HUECOS).reescribir).toBeNull();
  });
});

// ─── R-6: normalización, integrada en las vistas ───

describe("R-6 · normalización solo con el catálogo leído; un UUID sin filas se conserva", () => {
  it("Huecos: un UUID que no está en su catálogo se conserva, deja la lista vacía y no avisa ni reescribe", () => {
    const r = resolverUrlHuecos(lector(`linea=${SIN_FILAS}&genero=${ID.mujer}`), CATALOGO_HUECOS);
    expect(r.parametros).toMatchObject({ linea: SIN_FILAS, genero: ID.mujer });
    expect(r.avisos).toEqual([]);
    expect(r.reescribir).toBeNull();
    expect(filtrarTarjetas(aplanarTarjetas(HUECOS), r.parametros, "todas")).toEqual([]);
  });

  it("Huecos no aplica cascada (su catálogo es parcial): DENIM con MUJER se conserva", () => {
    const r = resolverUrlHuecos(lector(`genero=${ID.mujer}&linea=${ID.denim}`), CATALOGO_HUECOS);
    expect(r.parametros.linea).toBe(ID.denim);
    expect(r.reescribir).toBeNull();
  });

  it("Huecos: un nodo sin nombre (id `null`) nunca coincide con un filtro ni se ofrece como opción", () => {
    const ts = aplanarTarjetas({ ...HUECOS, catalogo: { ...cat, ids: { ...cat.ids, lineas: cat.lineas.map(() => null) } } });
    expect(ts.every((t) => t.linea_id === null)).toBe(true);
    expect(filtrarTarjetas(ts, { ...PARAMETROS_HUECOS_VACIOS, linea: ID.denim }, "todas")).toEqual([]);
    expect(opcionesHuecos(ts, { genero: null, mundo: null }).lineas).toEqual([]);
  });

  it("Flujo: con el árbol leído, la línea fuera de cascada se quita con aviso y la URL se reescribe sin ella", () => {
    const r = resolverUrlFlujo(lector(`genero=${ID.mujer}&linea=${ID.denim}&mio=1&q=x`), CATALOGO_FLUJO);
    expect(r.parametros).toMatchObject({ genero: ID.mujer, linea: null, mio: true, q: "x" });
    expect(r.avisos).toEqual([AVISO_LINEA_FUERA_DE_CASCADA]);
    expect(r.reescribir).toBe(`mio=1&genero=${ID.mujer}&q=x`);
  });

  it("Flujo: sin árbol (cargando o error) los ids van tal cual; un UUID que el árbol no tiene se conserva; un mundo nunca cae por el género", () => {
    expect(catalogoFlujoLeido(null, null, AGRUPACIONES)).toBeNull();
    expect(catalogoFlujoLeido(ARBOL, "falló", AGRUPACIONES)).toBeNull();
    const q = `genero=${ID.mujer}&linea=${ID.denim}`;
    expect(resolverUrlFlujo(lector(q), null)).toMatchObject({ parametros: { genero: ID.mujer, linea: ID.denim }, avisos: [], reescribir: null });
    const ausente = resolverUrlFlujo(lector(`genero=${SIN_FILAS}&agrupacion=${SIN_FILAS}&linea=${ID.denim}`), CATALOGO_FLUJO);
    expect(ausente).toMatchObject({ parametros: { genero: SIN_FILAS, agrupacion: SIN_FILAS, linea: ID.denim }, avisos: [], reescribir: null });
    expect(resolverUrlFlujo(lector(`genero=${ID.mujer}&mundo=${ID.urbano}`), CATALOGO_FLUJO)).toMatchObject({ parametros: { mundo: ID.urbano }, reescribir: null });
  });
});

// ─── R-4: qué viaja, integrado en las vistas ───

describe("R-4 · Huecos → Flujo y Flujo → Huecos con los botones de cabecera y «Ver flujo»", () => {
  const base = { ...PARAMETROS_HUECOS_VACIOS, mio: true, genero: ID.hombre, mundo: ID.urbano, linea: ID.denim, agrupacion: ID.reconocido };

  it("«Flujo mensual» lleva los compartidos y `estado` → `solo` con los meses de Parámetros; nunca `meses` ni `estado`", () => {
    for (const meses of [null, 6]) {
      const r = haciaFlujo({ ...base, estado: "falta", meses }, 6);
      expect(r.href).toBe(`/compras/flujo?mio=1&genero=${ID.hombre}&mundo=${ID.urbano}&linea=${ID.denim}&agrupacion=${ID.reconocido}&solo=falta`);
      expect(r.aviso).toBeNull();
    }
    expect(haciaFlujo(PARAMETROS_HUECOS_VACIOS, 6).href).toBe("/compras/flujo");
  });

  it("§3.2.1: con otros meses, «Falta» y «Exceso» no pasan y se avisa; «Por confirmar» pasa siempre", () => {
    const falta = haciaFlujo({ ...base, estado: "falta", meses: 12 }, 6);
    expect(falta.consulta).not.toContain("solo=");
    expect(falta.consulta).toContain(`genero=${ID.hombre}`);
    expect(falta.aviso).toBe("En el Flujo, “Falta” se mide a 6 meses (Parámetros); ese filtro no pasa.");
    expect(haciaFlujo({ ...base, estado: "exceso", meses: 3 }, 6).aviso).toContain("“Exceso”");
    const pc = haciaFlujo({ ...base, estado: "por_confirmar", meses: 12 }, 6);
    expect(pc.consulta).toContain("solo=por_confirmar");
    expect(pc.aviso).toBeNull();
    // Sin los meses de Parámetros todavía (cargando), la señal que depende de ellos no viaja y no se avisa.
    expect(haciaFlujo({ ...base, estado: "falta" }, null)).toMatchObject({ aviso: null });
    expect(haciaFlujo({ ...base, estado: "falta" }, null).consulta).not.toContain("solo=");
  });

  it("«Ver flujo» abre la fila con los filtros de la lista: «← Volver a la lista» vuelve a la lista filtrada", () => {
    const { consulta } = haciaFlujo({ ...base, estado: "falta", meses: null }, 6);
    const t = { gml_id: "f0000000-0000-4000-8000-000000000001", equivalencia_id: null, agrupacion_marca_id: ID.reconocido };
    const href = enlaceFila(t, consulta);
    expect(href.startsWith(`/compras/flujo?mio=1&genero=${ID.hombre}`)).toBe(true);
    const p = leerParametrosFlujo(lector(href.split("?")[1]));
    expect(p).toMatchObject({ mio: true, genero: ID.hombre, mundo: ID.urbano, linea: ID.denim, agrupacion: ID.reconocido, solo: "falta", fila: t });
    expect(consultaFlujo({ ...p, fila: null })).toBe(consulta);
    // Sin filtros, la fila sola (como antes).
    expect(enlaceFila(t)).toBe(`/compras/flujo?gml=${t.gml_id}&agr=${ID.reconocido}`);
  });

  it("«Huecos» del Flujo lleva compartidos y señal (`quiebre` → `falta`); desde Conciliación, ni su `solo` ni la agrupación; nunca lo propio", () => {
    const p = {
      ...PARAMETROS_FLUJO_VACIOS,
      mio: false,
      genero: ID.hombre,
      agrupacion: ID.reconocido,
      solo: "quiebre" as const,
      q: "denim",
      orden: { clave: "imi" as const, dir: "asc" as const },
      historia: 6 as const,
      llegadas: "no",
      fila: { gml_id: ID.denim, equivalencia_id: null, agrupacion_marca_id: ID.reconocido },
    };
    const href = hrefHuecosDesdeFlujo(p);
    expect(href).toBe(`/compras?mio=0&genero=${ID.hombre}&agrupacion=${ID.reconocido}&estado=falta`);
    const q = new URLSearchParams(href.split("?")[1]);
    for (const k of [...PARAMETROS_QUE_NUNCA_VIAJAN, "historia", "llegadas", "solo", "periodo"]) expect(q.has(k), k).toBe(false);
    const conc = hrefHuecosDesdeFlujo({ ...p, pestana: "conciliacion", solo: null, soloConciliacion: "sin_registrar" });
    expect(conc).toBe(`/compras?mio=0&genero=${ID.hombre}`);
    expect(hrefHuecosDesdeFlujo(PARAMETROS_FLUJO_VACIOS)).toBe("/compras");
  });

  it("ida y vuelta Huecos → Flujo → Huecos conserva compartidos y señal", () => {
    const desdeHuecos = { ...base, estado: "exceso" as const, meses: null };
    const flujo = leerParametrosFlujo(lector(haciaFlujo(desdeHuecos, 6).consulta));
    const vuelta = resolverUrlHuecos(lector(hrefHuecosDesdeFlujo(flujo).split("?")[1]), CATALOGO_HUECOS);
    expect(vuelta.parametros).toEqual(desdeHuecos);
  });
});

describe("Flujo · `mio` de tres estados al servidor y en la URL", () => {
  it("al servidor solo llega `mio=1` con el alcance EFECTIVO «mias», también sin `mio` en la URL (§3.4.3)", () => {
    const sinMio = leerParametrosFlujo(lector(`genero=${ID.hombre}`));
    expect(sinMio.mio).toBeNull();
    expect(filtrosFlujo(sinMio, "mias").mio).toBe(true);
    expect(filtrosFlujo(sinMio, "todas").mio).toBeUndefined();
    expect(filtrosFlujo({ ...sinMio, mio: true }, "todas").mio).toBeUndefined();
    expect((filtrosConciliacion(sinMio, "mias") as FiltrosConciliacion).mio).toBe(true);
  });

  it("la consulta escribe los compartidos primero; `mio=0` se conserva y `mio` se suelta si la pantalla no ofrece el alcance", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, mio: false, genero: ID.hombre, solo: "falta" as const, q: "x" };
    expect(consultaFlujo(p)).toBe(`mio=0&genero=${ID.hombre}&solo=falta&q=x`);
    expect(consultaFlujo(p, { ofreceAlcance: false })).toBe(`genero=${ID.hombre}&solo=falta&q=x`);
    expect(consultaFlujo({ ...p, pestana: "conciliacion", agrupacion: ID.reconocido })).toBe(`mio=0&genero=${ID.hombre}&pestana=conciliacion`);
  });
});

// ─── Render de las dos pantallas (servidor, sin red) ───

type Lectura<T> = { datos: T | null; cargando: boolean; error: string | null; codigo: null; setError: () => void; recargar: () => Promise<void> };
const lectura = <T,>(datos: T | null, error: string | null = null): Lectura<T> => ({ datos, cargando: false, error, codigo: null, setError: () => {}, recargar: () => Promise.resolve() });

const estado: {
  url: string;
  ruta: string;
  huecos: Lectura<HuecosApi>;
  flujo: Lectura<ReturnType<typeof flujoEjemplo>>;
  arbol: ArbolRespuesta | null;
  errorArbol: string | null;
  mis: { combinaciones: { genero_id: string; mundo_id: string }[]; cargando: boolean };
  pedidas: { flujo: { filtros: FiltrosFlujo; activo: boolean }[]; conciliacion: { filtros: FiltrosConciliacion; activo: boolean }[] };
} = {
  url: "",
  ruta: "/compras",
  huecos: lectura<HuecosApi>(null),
  flujo: lectura<ReturnType<typeof flujoEjemplo>>(null),
  arbol: null,
  errorArbol: null,
  mis: { combinaciones: [], cargando: false },
  pedidas: { flujo: [], conciliacion: [] },
};

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(estado.url),
  usePathname: () => estado.ruta,
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  redirect: () => {},
}));
vi.mock("@/lib/flujo/use-flujo", async (original) => {
  const real = await original<typeof import("@/lib/flujo/use-flujo")>();
  return {
    ...real,
    useHuecos: (_meses?: number | null, activo = true) => (activo ? estado.huecos : lectura(null)),
    useFlujo: (filtros: FiltrosFlujo, activo = true) => {
      estado.pedidas.flujo.push({ filtros, activo });
      return activo ? estado.flujo : lectura(null);
    },
    useConciliacion: (filtros: FiltrosConciliacion, activo: boolean) => {
      estado.pedidas.conciliacion.push({ filtros, activo });
      return lectura(null);
    },
    useFilaFlujo: () => lectura(null),
    useLlegadas: () => lectura(null),
  };
});
vi.mock("@/lib/arbol/use-arbol", () => ({
  useArbol: () => ({ arbol: estado.arbol, cargando: false, actualizando: false, alDia: estado.arbol !== null, error: estado.errorArbol, setError: () => {}, recargar: () => Promise.resolve() }),
}));
// UX 6 (§3.3.3): las agrupaciones del Flujo salen de la caché de catálogos (`useAgrupacionesMarca`).
vi.mock("@/lib/catalogos/use-catalogo", () => ({
  useCatalogo: (clave: string | null) => ({
    datos: clave === "agrupaciones_marca" ? AGRUPACIONES.map((a) => ({ ...a, activo: true })) : null,
    cargando: false,
    actualizando: false,
    alDia: true,
    error: null,
    codigo: null,
    setError: () => {},
    recargar: () => Promise.resolve(),
  }),
}));
vi.mock("@/lib/use-coleccion", () => ({
  useColeccion: () => ({ datos: AGRUPACIONES.map((a) => ({ ...a, activo: true })), cargando: false, error: null, setError: () => {}, recargar: () => Promise.resolve() }),
}));
vi.mock("@/lib/responsables/use-mis-combinaciones", () => ({ useMisCombinaciones: () => estado.mis }));

const PERFIL = "00000000-0000-4000-8000-0000000000c1";
const decodificar = (h: string) => h.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const huecosHtml = (rol: Parameters<typeof HuecosPanel>[0]["rol"], url = "") => {
  estado.url = url;
  estado.ruta = "/compras";
  return decodificar(renderToStaticMarkup(createElement(HuecosPanel, { rol })));
};
const flujoHtml = (rol: Parameters<typeof FlujoPanel>[0]["rol"], url = "") => {
  estado.url = url;
  estado.ruta = "/compras/flujo";
  return decodificar(renderToStaticMarkup(createElement(FlujoPanel, { rol, perfilId: PERFIL })));
};
/** Los chips de un grupo (`role="group"` con su `aria-label`), en orden, con si están pulsados. */
function chips(html: string, etiqueta: string): { texto: string; pulsado: boolean }[] {
  const i = html.indexOf(`aria-label="${etiqueta}"`);
  if (i < 0) return [];
  const grupo = html.slice(i, html.indexOf("</div>", i));
  return [...grupo.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)/g)].map((m) => ({ texto: m[2], pulsado: m[1] === "true" }));
}
/** La opción elegida de un selector por su etiqueta visible. */
function elegida(html: string, etiqueta: string): string | null {
  const i = html.indexOf(`>${etiqueta}</span>`);
  if (i < 0) return null;
  const select = html.slice(i, html.indexOf("</select>", i));
  return /<option value="[^"]*" selected="">([^<]*)<\/option>/.exec(select)?.[1] ?? null;
}

beforeEach(() => {
  estado.huecos = lectura(HUECOS);
  estado.flujo = lectura(flujoEjemplo());
  estado.arbol = ARBOL;
  estado.errorArbol = null;
  estado.mis = { combinaciones: [], cargando: false };
  estado.pedidas = { flujo: [], conciliacion: [] };
});

describe("Huecos en pantalla", () => {
  it("el comprador con GM abre en «Mis líneas», primero y a la izquierda del estado (R-13, §4.1)", () => {
    const h = huecosHtml("comprador");
    expect(chips(h, "Alcance")).toEqual([
      { texto: "Mis líneas", pulsado: true },
      { texto: "Todas", pulsado: false },
    ]);
    expect(h.indexOf('aria-label="Alcance"')).toBeLessThan(h.indexOf('aria-label="Estado"'));
    const mias = aplanarTarjetas(HUECOS).filter((t) => t.mia).length;
    expect(h).toContain(`${mias} tarjetas de ${HUECOS.tarjetas.length}`);
  });

  it("admin y planner no ven chips de alcance aunque llegue `mio=1` (decisión 406), y ven todo", () => {
    for (const rol of ["admin", "planner"] as const) {
      const h = huecosHtml(rol, "mio=1");
      expect(chips(h, "Alcance")).toEqual([]);
      expect(h).toContain(`${HUECOS.tarjetas.length} tarjetas`);
    }
  });

  it("un enlace viejo por nombre filtra ya en el primer pintado (el selector muestra el nombre y solo hay tarjetas de ese género)", () => {
    const h = huecosHtml("comprador", "genero=MUJER&alcance=todas");
    expect(elegida(h, "Género")).toBe("MUJER");
    expect(chips(h, "Alcance")[1]).toEqual({ texto: "Todas", pulsado: true });
    const mujer = aplanarTarjetas(HUECOS).filter((t) => t.genero === "MUJER").length;
    expect(h).toContain(`${mujer} tarjetas de ${HUECOS.tarjetas.length}`);
    expect(h).not.toContain(AVISO_FILTRO_NO_ENCONTRADO);
  });

  it("tras un error de lectura no se resuelve ni se avisa nada (405): el nombre no filtra y no aparece el aviso", () => {
    estado.huecos = lectura(HUECOS, "No se pudo leer");
    const h = huecosHtml("admin", "genero=MARCIANO");
    expect(h).toContain("No se pudo leer");
    expect(h).not.toContain(AVISO_FILTRO_NO_ENCONTRADO);
    expect(elegida(h, "Género")).toBe("Todos");
  });

  it("un id sin tarjetas se conserva: «(sin filas en esta pantalla)», «Ninguna tarjeta con ese filtro» y «Quitar filtros»", () => {
    const h = huecosHtml("admin", `linea=${SIN_FILAS}`);
    expect(elegida(h, "Línea")).toBe("(sin filas en esta pantalla)");
    expect(h).toContain("Ninguna tarjeta con ese filtro");
    expect(h).not.toMatch(/ya no existe/i);
    expect(h).toContain(">Quitar filtros<");
  });

  it("con «Mis líneas» y un GM ajeno, el vacío lo nombra y ofrece «Ver todas» (§3.1.1)", () => {
    const h = huecosHtml("comprador", `genero=${ID.mujer}&mundo=${ID.casual}`);
    expect(h).toContain(textoGmAjeno("MUJER", "CASUAL"));
    expect(h).toContain(">Ver todas<");
  });

  it("«Flujo mensual» y «Ver flujo» llevan los filtros; con otros meses, el aviso va junto al botón y «Falta» no pasa", () => {
    const igual = huecosHtml("comprador", `genero=${ID.hombre}&mundo=${ID.urbano}&estado=falta`);
    expect(igual).toContain(`href="/compras/flujo?genero=${ID.hombre}&mundo=${ID.urbano}&solo=falta"`);
    expect(igual).toMatch(new RegExp(`href="/compras/flujo\\?genero=${ID.hombre}&mundo=${ID.urbano}&solo=falta&gml=[0-9a-f-]+&agr=`));
    expect(igual).not.toContain("se mide a");
    const otros = huecosHtml("comprador", `genero=${ID.hombre}&estado=falta&meses=12`);
    expect(otros).toContain(`href="/compras/flujo?genero=${ID.hombre}"`);
    expect(otros).toContain("En el Flujo, “Falta” se mide a 6 meses (Parámetros); ese filtro no pasa.");
    expect(otros.indexOf(">Flujo mensual<")).toBeLessThan(otros.indexOf("se mide a 6 meses"));
    expect(otros.indexOf("se mide a 6 meses")).toBeLessThan(otros.indexOf('aria-label="Alcance"'));
  });

  it("«Quitar filtros» solo aparece si hay algo aparte del alcance (R-8)", () => {
    expect(huecosHtml("comprador", "mio=0")).not.toContain(">Quitar filtros<");
    expect(huecosHtml("comprador", "mio=0&estado=exceso")).toContain(">Quitar filtros<");
  });
});

describe("Flujo en pantalla", () => {
  const ultimaLista = () => estado.pedidas.flujo.at(-1)!;

  it("comprador sin `mio` mientras sus combinaciones no llegan: «Cargando…» y no se pide el flujo (§4.2)", () => {
    estado.mis = { combinaciones: [], cargando: true };
    const h = flujoHtml("comprador");
    expect(h).toContain("Cargando…");
    expect(estado.pedidas.flujo.every((l) => !l.activo)).toBe(true);
    expect(chips(h, "Alcance")).toEqual([]);
    // Con `mio=0` no hay nada que esperar: «Todas» no depende de las combinaciones.
    estado.pedidas.flujo = [];
    flujoHtml("comprador", "mio=0");
    expect(ultimaLista()).toMatchObject({ activo: true, filtros: { mio: undefined } });
  });

  it("comprador con GM: abre en «Mis líneas» (pregunta 3), con «Mis líneas · Todas» primero y antes de «Mostrar solo» (R-13)", () => {
    estado.mis = { combinaciones: HUECOS.mis_combinaciones, cargando: false };
    const h = flujoHtml("gerente_compras");
    expect(ultimaLista()).toMatchObject({ activo: true, filtros: { mio: true } });
    expect(chips(h, "Alcance")).toEqual([
      { texto: "Mis líneas", pulsado: true },
      { texto: "Todas", pulsado: false },
    ]);
    expect(h.indexOf('aria-label="Alcance"')).toBeLessThan(h.indexOf('aria-label="Mostrar solo"'));
    expect(h.indexOf('aria-label="Mostrar solo"')).toBeLessThan(h.indexOf(">Género</span>"));
    // «Todas» elegido a mano manda.
    const todas = flujoHtml("comprador", "mio=0");
    expect(ultimaLista().filtros.mio).toBeUndefined();
    expect(chips(todas, "Alcance")[1]).toEqual({ texto: "Todas", pulsado: true });
  });

  it("admin y planner no esperan, no ven el alcance y un `mio=1` de la URL no llega al servidor", () => {
    for (const rol of ["admin", "planner"] as const) {
      estado.pedidas.flujo = [];
      const h = flujoHtml(rol, "mio=1");
      expect(ultimaLista()).toMatchObject({ activo: true, filtros: { mio: undefined } });
      expect(chips(h, "Alcance")).toEqual([]);
    }
  });

  it("Conciliación espera igual y recibe el alcance efectivo", () => {
    estado.mis = { combinaciones: [], cargando: true };
    flujoHtml("comprador", "pestana=conciliacion");
    expect(estado.pedidas.conciliacion.at(-1)!.activo).toBe(false);
    estado.mis = { combinaciones: HUECOS.mis_combinaciones, cargando: false };
    flujoHtml("comprador", "pestana=conciliacion");
    expect(estado.pedidas.conciliacion.at(-1)).toMatchObject({ activo: true, filtros: { mio: true } });
  });

  it("el botón «Huecos» lleva los filtros que tocan (§3.2.2 punto 2)", () => {
    const h = flujoHtml("admin", `genero=${ID.hombre}&solo=quiebre&q=denim&orden=imi&dir=asc`);
    expect(h).toContain(`href="/compras?genero=${ID.hombre}&estado=falta"`);
    expect(h.indexOf(">Huecos<")).toBeLessThan(h.indexOf(">Excel<"));
  });

  it("un id que el árbol no tiene se conserva y se muestra como «(sin filas en esta pantalla)»; «Quitar filtros» no suelta el alcance", () => {
    estado.flujo = lectura({ ...flujoEjemplo(), filas: [] });
    const h = flujoHtml("admin", `agrupacion=${SIN_FILAS}`);
    expect(elegida(h, "Agrupación de marca")).toBe("(sin filas en esta pantalla)");
    expect(ultimaLista().filtros.agrupacion_marca_id).toBe(SIN_FILAS);
    expect(h).toContain("Ninguna fila con ese filtro");
    expect(h).toContain(">Quitar filtros<");
    estado.mis = { combinaciones: HUECOS.mis_combinaciones, cargando: false };
    estado.flujo = lectura(flujoEjemplo());
    expect(flujoHtml("comprador", "mio=0")).not.toContain(">Quitar filtros<");
  });

  it("con «Mis líneas» y un GM ajeno, el vacío lo nombra con los nombres del árbol y ofrece «Ver todas»", () => {
    estado.mis = { combinaciones: HUECOS.mis_combinaciones, cargando: false };
    estado.flujo = lectura({ ...flujoEjemplo(), filas: [] });
    const h = flujoHtml("comprador", `genero=${ID.mujer}&mundo=${ID.casual}`);
    expect(h).toContain(textoGmAjeno("MUJER", "CASUAL"));
    expect(h).toContain(">Ver todas<");
  });
});

// ─── Arreglos de QA de la tanda 3 (puntos 4, 6 y 8) ───

describe("QA tanda 3 · la URL reescrita lleva `mio` solo si la pantalla ofrece el alcance (punto 4)", () => {
  it("Huecos: un planner con `?alcance=mias` termina sin `mio`; un comprador con GM, con `mio=1`", () => {
    const sin = resolverUrlHuecos(lector("alcance=mias&genero=MUJER"), CATALOGO_HUECOS, { ofreceAlcance: false });
    expect(sin.reescribir).toBe(`genero=${ID.mujer}`);
    expect(sin.reescribir).not.toContain("mio");
    expect(resolverUrlHuecos(lector("alcance=mias"), CATALOGO_HUECOS, { ofreceAlcance: false }).reescribir).toBe("");
    expect(resolverUrlHuecos(lector("alcance=mias&genero=MUJER"), CATALOGO_HUECOS, { ofreceAlcance: true }).reescribir).toBe(`mio=1&genero=${ID.mujer}`);
  });

  it("Flujo: la línea fuera de cascada se quita sin escribir `mio` si el alcance no se ofrece", () => {
    const q = `genero=${ID.mujer}&linea=${ID.denim}&mio=1`;
    expect(resolverUrlFlujo(lector(q), CATALOGO_FLUJO, { ofreceAlcance: false }).reescribir).toBe(`genero=${ID.mujer}`);
    expect(resolverUrlFlujo(lector(q), CATALOGO_FLUJO, { ofreceAlcance: true }).reescribir).toBe(`mio=1&genero=${ID.mujer}`);
  });

  it("los paneles pasan si se ofrece el alcance (Huecos: rol y GM; Flujo: rol y GM, o todavía cargando)", () => {
    const huecos = readFileSync("src/app/(app)/compras/huecos-panel.tsx", "utf8");
    expect(huecos).toContain("resolverUrlHuecos((k) => search.get(k), catalogo, { ofreceAlcance: alcanceInicial(rol, combinaciones.length, null).ofrece })");
    const flujo = readFileSync("src/app/(app)/compras/flujo/flujo-panel.tsx", "utf8");
    // UX 6 (§3.3.3): la normalización espera un árbol `alDia`.
    expect(flujo).toContain("resolverUrlFlujo((k) => search.get(k), arbol.alDia ? catalogo : null, { ofreceAlcance: puedeSerResponsableGm(rol) && (mis.cargando || mis.combinaciones.length > 0) })");
  });
});

describe("QA tanda 3 · el «Quitar filtros» del estado vacío lleva el foco a la barra (punto 6)", () => {
  it("Huecos: el vacío usa `BotonQuitarFiltros` con el id de su barra, y la barra tiene esa fila de campos", () => {
    const h = huecosHtml("admin", `linea=${SIN_FILAS}`);
    expect(h).toContain("Ninguna tarjeta con ese filtro");
    expect(h).toContain('id="filtros-huecos-campos"');
    // Dos «Quitar filtros»: el del pie de la barra y el del vacío.
    expect(h.match(/>Quitar filtros</g)).toHaveLength(2);
    const fuente = readFileSync("src/app/(app)/compras/huecos-panel.tsx", "utf8");
    expect(fuente).toContain("<BotonQuitarFiltros hay={hayFiltros} onQuitar={quitar} idBarra={ID_BARRA_HUECOS} />");
    expect(fuente).toContain("id={ID_BARRA_HUECOS}");
  });

  it("Flujo: igual, con el id de la barra del Flujo", () => {
    estado.flujo = lectura({ ...flujoEjemplo(), filas: [] });
    const h = flujoHtml("admin", `agrupacion=${SIN_FILAS}`);
    expect(h).toContain('id="filtros-flujo-campos"');
    expect(h.match(/>Quitar filtros</g)).toHaveLength(2);
    const fuente = readFileSync("src/app/(app)/compras/flujo/flujo-panel.tsx", "utf8");
    expect(fuente).toContain("<BotonQuitarFiltros hay={hayFiltrosBarra} onQuitar={quitar} idBarra={ID_BARRA_FLUJO} />");
    expect(fuente).not.toMatch(/<Button[^>]*onClick=\{quitar\}/);
  });
});

describe("QA tanda 3 · Flujo: «…» solo mientras el árbol carga; tras un error, «(sin filas en esta pantalla)» (punto 8)", () => {
  const ultimaLista = () => estado.pedidas.flujo.at(-1)!;
  it("cargando el árbol, un id ausente se muestra como «…»", () => {
    estado.arbol = null;
    const h = flujoHtml("admin", `genero=${SIN_FILAS}`);
    expect(elegida(h, "Género")).toBe("…");
  });

  it("con el árbol en error, ya no se espera: «(sin filas en esta pantalla)», y el id se conserva", () => {
    estado.arbol = null;
    estado.errorArbol = "No se pudo leer el árbol.";
    const h = flujoHtml("admin", `genero=${SIN_FILAS}&agrupacion=${SIN_FILAS}`);
    expect(elegida(h, "Género")).toBe("(sin filas en esta pantalla)");
    expect(elegida(h, "Agrupación de marca")).toBe("(sin filas en esta pantalla)");
    expect(ultimaLista().filtros.genero_id).toBe(SIN_FILAS);
  });
});
