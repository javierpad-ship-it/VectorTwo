import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES, puedeSerResponsableGm } from "../src/lib/auth/roles";
import { esActivo, hrefDe, NAV_SECTIONS, type NavLink } from "../src/lib/nav";
import {
  aFlujo,
  aHuecos,
  alcanceInicial,
  alcanceTrasCerrarDetalle,
  aRegistro,
  acortarVolver,
  AVISO_FILTRO_NO_ENCONTRADO,
  AVISO_LINEA_FUERA_DE_CASCADA,
  avisoSenalNoViaja,
  catalogoDeArbol,
  catalogoDeHuecos,
  deFlujo,
  deHuecos,
  deRegistro,
  escribirFiltrosCompartidos,
  FILTROS_COMPARTIDOS_VACIOS,
  hayFiltrosAparteDelAlcance,
  hrefConFiltros,
  leerFiltrosCompartidos,
  MAX_VOLVER,
  necesitaCombinaciones,
  normalizarCascada,
  PARAMETROS_QUE_NUNCA_VIAJAN,
  quitarFiltros,
  RUTA_VOLVER,
  type BarraFlujo,
  type BarraHuecos,
  type BarraRegistro,
  type CatalogoFiltros,
  type FiltrosCompartidos,
  type LecturaFiltros,
  type PantallaCompras,
} from "../src/components/compras/filtros-compartidos";
import { consultaHuecos, mesesDeSelector, PARAMETROS_HUECOS_VACIOS } from "../src/components/compras/vista-huecos";
import { MAX_VOLVER as MAX_VOLVER_08I, RUTA_VOLVER as RUTA_VOLVER_08I } from "../src/components/compras/vista-hueco-compra";
import { leerParametrosFlujo } from "../src/components/compras/vista-flujo";
import { leerParametrosCompras } from "../src/components/compras/vista-compras";

/**
 * UX 3 · T5: el módulo puro `filtros-compartidos.ts` (ficha `docs/modulos/ux3-filtros-y-menu.md`, §3). Cubre R-1 a R-6, la parte de funciones
 * de R-8 y R-17. Sin red ni Supabase; datos de ejemplo de la ficha (HOMBRE, MUJER, URBANO, CASUAL, DENIM, VALOR).
 */

const HOMBRE = "11111111-1111-4111-8111-111111111111";
const MUJER = "22222222-2222-4222-8222-222222222222";
const URBANO = "33333333-3333-4333-8333-333333333333";
const CASUAL = "44444444-4444-4444-8444-444444444444";
const DENIM = "55555555-5555-4555-8555-555555555555";
const POLO = "66666666-6666-4666-8666-666666666666";
const VALOR = "77777777-7777-4777-8777-777777777777";
/** Bien formado, pero en ningún catálogo (viene de otra pantalla o ya no tiene filas). */
const AJENO = "99999999-9999-4999-8999-999999999999";
const COMPRA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const getDe = (consulta: string) => {
  const q = new URLSearchParams(consulta);
  return (k: string) => q.get(k);
};
const claves = (consulta: string) => [...new URLSearchParams(consulta).keys()];
const lectura = (f: Partial<LecturaFiltros> = {}): LecturaFiltros => ({ ...FILTROS_COMPARTIDOS_VACIOS, porNombre: {}, alcanceViejo: false, ...f });
const PANTALLAS: PantallaCompras[] = ["huecos", "flujo", "registro"];

/** Árbol completo (Flujo y Registro): DENIM cuelga de HOMBRE · URBANO; POLO de MUJER · CASUAL. */
const ARBOL = catalogoDeArbol(
  [
    { generoId: HOMBRE, genero: "HOMBRE", mundoId: URBANO, mundo: "URBANO", lineaId: DENIM, linea: "DENIM" },
    { generoId: MUJER, genero: "MUJER", mundoId: CASUAL, mundo: "CASUAL", lineaId: POLO, linea: "POLO" },
  ],
  [{ id: VALOR, nombre: "VALOR" }],
);

/** Catálogo de Huecos con `ids` paralelos (§3.4.2), con un nodo sin nombre (`"—"`, id `null`). */
const CATALOGO_HUECOS = {
  generos: ["HOMBRE", "—"],
  mundos: ["URBANO", "—"],
  lineas: ["DENIM", "—"],
  agrupaciones: [{ id: VALOR, nombre: "VALOR" }],
  nodos: [
    { genero: 0, mundo: 0, linea: 0 },
    { genero: 1, mundo: 1, linea: 1 },
  ],
  ids: { generos: [HOMBRE, null], mundos: [URBANO, null], lineas: [DENIM, null] },
};
const HUECOS = catalogoDeHuecos(CATALOGO_HUECOS) as CatalogoFiltros;

describe("R-1 · lectura y escritura del contrato", () => {
  it("`mio` solo acepta `1` y `0`; cualquier otro texto es «sin elegir»", () => {
    for (const p of PANTALLAS) {
      expect(leerFiltrosCompartidos(getDe("mio=1"), p).mio).toBe(true);
      expect(leerFiltrosCompartidos(getDe("mio=0"), p).mio).toBe(false);
      for (const malo of ["mio=2", "mio=true", "mio=", "mio=1%26genero%3Dx", ""]) expect(leerFiltrosCompartidos(getDe(malo), p).mio).toBeNull();
    }
  });

  it("los ids solo se aceptan como UUID; fuera de Huecos, lo demás se ignora", () => {
    const f = leerFiltrosCompartidos(getDe(`genero=${HOMBRE}&mundo=URBANO&linea=${DENIM}x&agrupacion=../x`), "flujo");
    expect(f).toMatchObject({ genero: HOMBRE, mundo: null, linea: null, agrupacion: null, porNombre: {}, alcanceViejo: false });
    // En el Flujo y el Registro no hay compatibilidad por nombre ni `alcance`.
    expect(leerFiltrosCompartidos(getDe("alcance=mias&genero=MUJER"), "registro")).toMatchObject({ mio: null, genero: null, porNombre: {}, alcanceViejo: false });
  });

  it("en el Registro no existe `agrupacion`", () => {
    expect(leerFiltrosCompartidos(getDe(`agrupacion=${VALOR}`), "registro").agrupacion).toBeNull();
    expect(leerFiltrosCompartidos(getDe(`agrupacion=${VALOR}`), "flujo").agrupacion).toBe(VALOR);
    expect(leerFiltrosCompartidos(getDe(`agrupacion=${VALOR}`), "huecos").agrupacion).toBe(VALOR);
  });

  it("ida y vuelta con `escribirFiltrosCompartidos` estable, en el orden del contrato", () => {
    const casos: FiltrosCompartidos[] = [
      { mio: true, genero: HOMBRE, mundo: URBANO, linea: DENIM, agrupacion: VALOR },
      { mio: false, genero: null, mundo: CASUAL, linea: null, agrupacion: null },
      { mio: null, genero: MUJER, mundo: null, linea: POLO, agrupacion: VALOR },
    ];
    for (const f of casos) {
      const q = new URLSearchParams();
      escribirFiltrosCompartidos(q, f, { ofreceAlcance: true });
      const leido = leerFiltrosCompartidos(getDe(q.toString()), "huecos");
      expect({ mio: leido.mio, genero: leido.genero, mundo: leido.mundo, linea: leido.linea, agrupacion: leido.agrupacion }).toEqual(f);
      const q2 = new URLSearchParams();
      escribirFiltrosCompartidos(q2, leido, { ofreceAlcance: true });
      expect(q2.toString()).toBe(q.toString());
    }
    const q = new URLSearchParams();
    escribirFiltrosCompartidos(q, casos[0], { ofreceAlcance: true });
    expect(claves(q.toString())).toEqual(["mio", "genero", "mundo", "linea", "agrupacion"]);
  });

  it("con los valores por defecto no se escribe nada", () => {
    const q = new URLSearchParams();
    escribirFiltrosCompartidos(q, FILTROS_COMPARTIDOS_VACIOS, { ofreceAlcance: true });
    expect(q.toString()).toBe("");
  });

  it("`mio` no se escribe si la pantalla no ofrece el alcance", () => {
    const q = new URLSearchParams();
    escribirFiltrosCompartidos(q, { ...FILTROS_COMPARTIDOS_VACIOS, mio: true, genero: HOMBRE }, { ofreceAlcance: false });
    expect(q.toString()).toBe(`genero=${HOMBRE}`);
  });

  it("borra de la consulta lo que vale `null` y nunca escribe un id que no sea UUID", () => {
    const q = new URLSearchParams(`mio=1&genero=${HOMBRE}&mundo=${URBANO}`);
    escribirFiltrosCompartidos(q, { ...FILTROS_COMPARTIDOS_VACIOS, genero: "HOMBRE&x=1" }, { ofreceAlcance: true });
    expect(q.toString()).toBe("");
  });
});

describe("R-2 · compatibilidad de Huecos (enlaces viejos por nombre)", () => {
  it("`alcance=mias|todas` se traduce a `mio`; con los dos, manda `mio`", () => {
    expect(leerFiltrosCompartidos(getDe("alcance=mias"), "huecos")).toMatchObject({ mio: true, alcanceViejo: true });
    expect(leerFiltrosCompartidos(getDe("alcance=todas"), "huecos")).toMatchObject({ mio: false, alcanceViejo: true });
    expect(leerFiltrosCompartidos(getDe("alcance=mias&mio=0"), "huecos").mio).toBe(false);
    expect(leerFiltrosCompartidos(getDe("alcance=todas&mio=1"), "huecos").mio).toBe(true);
    expect(leerFiltrosCompartidos(getDe("alcance=otra"), "huecos")).toMatchObject({ mio: null, alcanceViejo: true });
  });

  it("los valores que no son UUID quedan aparte, por nombre, pendientes del catálogo", () => {
    const f = leerFiltrosCompartidos(getDe("genero=HOMBRE&mundo=%20urbano%20&linea=&agrupacion=valor"), "huecos");
    expect(f).toMatchObject({ genero: null, mundo: null, linea: null, agrupacion: null });
    expect(f.porNombre).toEqual({ genero: "HOMBRE", mundo: "urbano", agrupacion: "valor" });
  });

  it("un nombre conocido (sin distinguir mayúsculas) se cambia por su id; uno desconocido se descarta con aviso", () => {
    const f = leerFiltrosCompartidos(getDe("alcance=todas&genero=hombre&mundo=URBANO&linea=TERNO&agrupacion=Valor"), "huecos");
    const r = normalizarCascada(f, HUECOS, { cascada: false });
    expect(r.f).toMatchObject({ mio: false, genero: HOMBRE, mundo: URBANO, linea: null, agrupacion: VALOR, porNombre: {}, alcanceViejo: false });
    expect(r.quitados).toEqual(["linea"]);
    expect(r.avisos).toEqual([AVISO_FILTRO_NO_ENCONTRADO]);
    expect(r.cambio).toBe(true);
  });

  it("la consulta resultante ya no lleva nombres ni `alcance`", () => {
    const f = leerFiltrosCompartidos(getDe("alcance=mias&genero=HOMBRE&linea=DENIM&estado=falta"), "huecos");
    const r = normalizarCascada(f, HUECOS, { cascada: false });
    const q = new URLSearchParams();
    escribirFiltrosCompartidos(q, r.f, { ofreceAlcance: true });
    expect(q.toString()).toBe(`mio=1&genero=${HOMBRE}&linea=${DENIM}`);
    expect(q.has("alcance")).toBe(false);
  });

  it("solo `alcance` (sin nombres) también pide reescribir la URL una vez", () => {
    const r = normalizarCascada(leerFiltrosCompartidos(getDe("alcance=mias"), "huecos"), HUECOS, { cascada: false });
    expect(r).toMatchObject({ cambio: true, quitados: [], avisos: [] });
    expect(r.f.mio).toBe(true);
  });

  it("con el catálogo `null` (cargando o error) no se resuelve ni se reescribe nada", () => {
    const f = leerFiltrosCompartidos(getDe("alcance=todas&genero=HOMBRE&linea=TERNO"), "huecos");
    const r = normalizarCascada(f, null, { cascada: false });
    expect(r.f).toBe(f);
    expect(r).toMatchObject({ quitados: [], avisos: [], cambio: false });
    expect(r.f.porNombre).toEqual({ genero: "HOMBRE", linea: "TERNO" });
  });

  it("una respuesta sin `ids` paralelos no sirve para normalizar (no se descartan nombres con un aviso falso)", () => {
    const { ids: _ids, ...sinIds } = CATALOGO_HUECOS;
    void _ids;
    expect(catalogoDeHuecos(sinIds)).toBeNull();
    expect(catalogoDeHuecos({ ...CATALOGO_HUECOS, ids: { ...CATALOGO_HUECOS.ids, lineas: [DENIM] } })).toBeNull();
  });
});

describe("R-3 · regla de inicio («Mis…»)", () => {
  it("tabla de verdad: cuatro roles × combinaciones (0, 2) × `mio` (1, 0, ausente)", () => {
    for (const rol of ROLES) {
      const gm = puedeSerResponsableGm(rol);
      for (const combinaciones of [0, 2]) {
        for (const mio of [true, false, null] as const) {
          const r = alcanceInicial(rol, combinaciones, mio);
          const ofrece = gm && combinaciones > 0;
          expect(r.ofrece, `${rol} ${combinaciones} ${mio}`).toBe(ofrece);
          expect(r.alcance, `${rol} ${combinaciones} ${mio}`).toBe(!ofrece ? "todas" : mio === false ? "todas" : "mias");
          expect(necesitaCombinaciones(rol, mio), `${rol} ${mio}`).toBe(gm && mio === null);
        }
      }
    }
  });

  it("admin y planner nunca ofrecen alcance, aunque llegue `mio=1`, y nunca esperan combinaciones", () => {
    const sinGm = ROLES.filter((r) => !puedeSerResponsableGm(r));
    expect(sinGm.length).toBe(2);
    for (const rol of sinGm) {
      expect(alcanceInicial(rol, 2, true)).toEqual({ alcance: "todas", ofrece: false });
      expect(necesitaCombinaciones(rol, null)).toBe(false);
    }
  });

  it("comprador y gerente con combinaciones abren en «mias» sin `mio`; sin combinaciones, «todas»", () => {
    const conGm = ROLES.filter(puedeSerResponsableGm);
    expect(conGm.length).toBe(2);
    for (const rol of conGm) {
      expect(alcanceInicial(rol, 2, null)).toEqual({ alcance: "mias", ofrece: true });
      expect(alcanceInicial(rol, 2, false)).toEqual({ alcance: "todas", ofrece: true });
      expect(alcanceInicial(rol, 0, null)).toEqual({ alcance: "todas", ofrece: false });
      expect(alcanceInicial(rol, 0, true)).toEqual({ alcance: "todas", ofrece: false });
      expect(necesitaCombinaciones(rol, null)).toBe(true);
      expect(necesitaCombinaciones(rol, true)).toBe(false);
      expect(necesitaCombinaciones(rol, false)).toBe(false);
    }
  });

  it("al cerrar el detalle, `mio=0` solo si faltaba `mio`, el alcance era «mias» y la compra no es `mia` (apoyo de R-9)", () => {
    expect(alcanceTrasCerrarDetalle(null, "mias", false)).toBe(false);
    expect(alcanceTrasCerrarDetalle(null, "mias", true)).toBeNull();
    expect(alcanceTrasCerrarDetalle(null, "todas", false)).toBeNull();
    expect(alcanceTrasCerrarDetalle(true, "mias", false)).toBe(true);
    expect(alcanceTrasCerrarDetalle(false, "todas", false)).toBe(false);
  });
});

describe("R-4 · qué viaja de una pantalla a otra", () => {
  const base = { mio: true, genero: HOMBRE, mundo: URBANO, linea: DENIM, agrupacion: VALOR };

  it("Huecos → Flujo: compartidos y `estado` → `solo`, con los meses de Parámetros", () => {
    for (const estado of ["falta", "exceso", "por_confirmar"] as const) {
      expect(aFlujo(deHuecos({ ...base, estado, meses: null }, 6))).toBe(`mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}&solo=${estado}`);
      expect(aFlujo(deHuecos({ ...base, estado, meses: 6 }, 6))).toContain(`solo=${estado}`);
    }
    expect(aFlujo(deHuecos({ ...base, estado: "todos", meses: null }, 6))).not.toContain("solo=");
  });

  it("§3.2.1: con otros meses, «Falta» y «Exceso» no viajan y «Por confirmar» sí; `meses` nunca viaja", () => {
    expect(aFlujo(deHuecos({ ...base, estado: "falta", meses: 12 }, 6))).not.toContain("solo=");
    expect(aFlujo(deHuecos({ ...base, estado: "exceso", meses: 3 }, 6))).not.toContain("solo=");
    expect(aFlujo(deHuecos({ ...base, estado: "por_confirmar", meses: 12 }, 6))).toContain("solo=por_confirmar");
    expect(claves(aFlujo(deHuecos({ ...base, estado: "falta", meses: 12 }, 6)))).not.toContain("meses");
    expect(avisoSenalNoViaja({ estado: "falta", meses: 12 }, 6)).toBe("En el Flujo, “Falta” se mide a 6 meses (Parámetros); ese filtro no pasa.");
    expect(avisoSenalNoViaja({ estado: "exceso", meses: 12 }, 6)).toBe("En el Flujo, “Exceso” se mide a 6 meses (Parámetros); ese filtro no pasa.");
    expect(avisoSenalNoViaja({ estado: "por_confirmar", meses: 12 }, 6)).toBeNull();
    expect(avisoSenalNoViaja({ estado: "falta", meses: null }, 6)).toBeNull();
    expect(avisoSenalNoViaja({ estado: "todos", meses: 12 }, 6)).toBeNull();
  });

  it("Flujo → Huecos: compartidos y `solo` → `estado` (`quiebre` → `falta`)", () => {
    const traduccion = { falta: "falta", exceso: "exceso", quiebre: "falta", por_confirmar: "por_confirmar" } as const;
    for (const [solo, estado] of Object.entries(traduccion) as [keyof typeof traduccion, string][]) {
      expect(aHuecos(deFlujo({ ...base, pestana: "flujo", solo }))).toBe(`mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}&estado=${estado}`);
    }
  });

  it("desde Conciliación no viaja su `solo` (otro catálogo) ni la agrupación", () => {
    const p = leerParametrosFlujo(getDe(`pestana=conciliacion&solo=sin_registrar&genero=${HOMBRE}&agrupacion=${VALOR}&mio=1`));
    expect(aHuecos(deFlujo(p))).toBe(`mio=1&genero=${HOMBRE}`);
    expect(aHuecos(deFlujo({ ...base, pestana: "conciliacion", solo: "falta" }))).not.toMatch(/estado=|agrupacion=/);
  });

  it("Huecos o Flujo → Registro: `mio`, `genero`, `mundo`, `linea`; ni la agrupación ni la señal", () => {
    const esperado = `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}`;
    expect(aRegistro(deHuecos({ ...base, estado: "falta", meses: null }, 6))).toBe(esperado);
    expect(aRegistro(deFlujo({ ...base, pestana: "flujo", solo: "quiebre" }))).toBe(esperado);
  });

  it("Registro → Huecos o Flujo: `mio`, `genero`, `mundo`, `linea`; `marca` y el resto no", () => {
    const p = { ...leerParametrosCompras(getDe(`genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&marca=${VALOR}&proveedor=${VALOR}&etapa=propuesta`)), mio: false };
    expect(aHuecos(deRegistro(p))).toBe(`mio=0&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}`);
    expect(aFlujo(deRegistro(p))).toBe(`mio=0&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}`);
  });

  it("`mio` sin elegir no se escribe en el destino (el destino aplica su regla de inicio)", () => {
    expect(aFlujo(deHuecos({ ...base, mio: null, estado: "todos", meses: null }, 6))).not.toContain("mio=");
  });

  it("propiedad: con TODOS los parámetros a la vez, ningún parámetro de la lista «nunca» aparece en el destino", () => {
    const todo = new URLSearchParams({
      mio: "1",
      alcance: "mias",
      genero: HOMBRE,
      mundo: URBANO,
      linea: DENIM,
      agrupacion: VALOR,
      estado: "falta",
      meses: "6",
      solo: "quiebre",
      pestana: "flujo",
      gml: DENIM,
      agr: VALOR,
      eq: URBANO,
      historia: "6",
      periodo: "2026-10",
      llegadas: `genero:${HOMBRE}`,
      q: "texto & / raro",
      orden: "saldo",
      dir: "asc",
      compra: COMPRA,
      etapa: "propuesta",
      grupo: "antes_oc",
      sin_aprobacion: "1",
      proveedor: VALOR,
      origen: "importacion",
      desde: "2026-01",
      hasta: "2026-03",
      marca: VALOR,
      embarque: VALOR,
      por_confirmar: "1",
      hitos_vencidos: "1",
      importar: "1",
      nueva: "1",
      viaje: "todos",
      mas_columnas: "1",
      hueco_gml: DENIM,
      hueco_agr: VALOR,
      hueco_eq: URBANO,
      hueco_meses: "6",
      hueco_saldo: "100",
      hueco_mes: "2026-11",
      volver: "/compras?genero=x",
    }).toString();
    const get = getDe(todo);
    const compartidos = leerFiltrosCompartidos(get, "huecos");
    const desdeHuecos = deHuecos({ ...compartidos, estado: "falta", meses: 6 }, 6);
    const desdeFlujo = deFlujo(leerParametrosFlujo(get));
    const desdeRegistro = deRegistro({ ...leerParametrosCompras(get), mio: leerFiltrosCompartidos(get, "registro").mio });
    const permitidos = {
      huecos: ["mio", "genero", "mundo", "linea", "agrupacion", "estado"],
      flujo: ["mio", "genero", "mundo", "linea", "agrupacion", "solo"],
      registro: ["mio", "genero", "mundo", "linea"],
    };
    for (const origen of [desdeHuecos, desdeFlujo, desdeRegistro]) {
      for (const [destino, consulta] of [
        ["huecos", aHuecos(origen)],
        ["flujo", aFlujo(origen)],
        ["registro", aRegistro(origen)],
      ] as const) {
        const ks = claves(consulta);
        for (const nunca of PARAMETROS_QUE_NUNCA_VIAJAN) expect(ks, `${destino}: ${consulta}`).not.toContain(nunca);
        for (const k of ks) expect(permitidos[destino], `${destino}: ${k}`).toContain(k);
        expect(ks).not.toContain("meses");
        expect(ks).not.toContain("alcance");
      }
    }
  });
});

describe("R-5 · el menú lleva los filtros entre las tres pantallas", () => {
  const links = NAV_SECTIONS.flatMap((s) => s.links);
  const link = (href: string): NavLink => {
    const l = links.find((x) => x.href === href && !x.pestana);
    if (!l) throw new Error(`sin entrada ${href}`);
    return l;
  };
  const HUECOS_LINK = link("/compras");
  const FLUJO_LINK = link("/compras/flujo");
  const REGISTRO_LINK = link("/compras/registro");
  const NECESIDADES_LINK = link("/compras/necesidades");
  const consultaLlena = `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}&estado=falta&solo=falta&meses=12&q=x&orden=saldo&dir=asc&gml=${DENIM}&agr=${VALOR}&compra=${COMPRA}&viaje=todos&marca=${VALOR}`;

  it("entre Huecos y Flujo: los compartidos con la agrupación y nada propio; la señal, solo con la regla de los meses", () => {
    const get = getDe(consultaLlena);
    const esperado = `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}`;
    // Huecos con `meses=12` propios: «Falta» se mide a otros meses y no pasa (§3.2.1).
    expect(hrefConFiltros(FLUJO_LINK, "/compras", get)).toBe(`/compras/flujo?${esperado}`);
    // Flujo → Huecos: `solo=falta` pasa como `estado=falta` (Huecos abre con los meses de Parámetros).
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", get)).toBe(`/compras?${esperado}&estado=falta`);
  });

  it("Cowork paso 4: HOMBRE · URBANO · «Falta» viaja ida y vuelta por el menú", () => {
    const huecos = `genero=${HOMBRE}&mundo=${URBANO}&estado=falta`;
    const alFlujo = hrefConFiltros(FLUJO_LINK, "/compras", getDe(huecos));
    expect(alFlujo).toBe(`/compras/flujo?genero=${HOMBRE}&mundo=${URBANO}&solo=falta`);
    const deVuelta = hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe(alFlujo.split("?")[1]));
    expect(deVuelta).toBe(`/compras?${huecos}`);
    // El quiebre del Flujo es «Falta» en Huecos; «Exceso» y «Por confirmar» pasan tal cual.
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe("solo=quiebre"))).toBe("/compras?estado=falta");
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("estado=exceso"))).toBe("/compras/flujo?solo=exceso");
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe("solo=por_confirmar"))).toBe("/compras?estado=por_confirmar");
    // «Por confirmar» no depende de los meses; un `meses` inválido es el de Parámetros (como `leerParametrosHuecos`).
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("estado=por_confirmar&meses=12"))).toBe("/compras/flujo?solo=por_confirmar");
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("estado=falta&meses=99"))).toBe("/compras/flujo?solo=falta");
    // El interruptor apagado viaja con la señal.
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("sin_oc=0&estado=falta"))).toBe("/compras/flujo?sin_oc=0&solo=falta");
  });

  it("«Próximos meses» igual al de Parámetros no se escribe: la señal sigue viajando por el menú", () => {
    expect(mesesDeSelector(6, 6)).toBeNull();
    expect(mesesDeSelector(12, 6)).toBe(12);
    expect(mesesDeSelector(6, null)).toBe(6);
    const consulta = consultaHuecos({ ...PARAMETROS_HUECOS_VACIOS, genero: HOMBRE, estado: "falta", meses: mesesDeSelector(6, 6) });
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe(consulta))).toBe(`/compras/flujo?genero=${HOMBRE}&solo=falta`);
  });

  it("la señal del menú: nunca desde Conciliación, nunca con el Registro y nunca un valor fuera del catálogo (M-12)", () => {
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe("pestana=conciliacion&solo=por_confirmar"))).toBe("/compras");
    expect(hrefConFiltros(REGISTRO_LINK, "/compras", getDe("estado=falta"))).toBe("/compras/registro");
    expect(hrefConFiltros(REGISTRO_LINK, "/compras/flujo", getDe("solo=falta"))).toBe("/compras/registro");
    expect(hrefConFiltros(HUECOS_LINK, "/compras/registro", getDe("estado=falta&solo=falta"))).toBe("/compras");
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("estado=todos"))).toBe("/compras/flujo");
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("estado=quiebre"))).toBe("/compras/flujo");
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe("solo=sin_registrar"))).toBe("/compras");
    expect(hrefConFiltros(HUECOS_LINK, "/compras/flujo", getDe(new URLSearchParams({ solo: "falta&x=1" }).toString()))).toBe("/compras");
  });

  it("hacia y desde el Registro: sin agrupación", () => {
    const get = getDe(consultaLlena);
    const esperado = `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}`;
    expect(hrefConFiltros(REGISTRO_LINK, "/compras", get)).toBe(`/compras/registro?${esperado}`);
    expect(hrefConFiltros(REGISTRO_LINK, "/compras/flujo", get)).toBe(`/compras/registro?${esperado}`);
    expect(hrefConFiltros(HUECOS_LINK, "/compras/registro", get)).toBe(`/compras?${esperado}`);
    expect(hrefConFiltros(FLUJO_LINK, "/compras/registro", get)).toBe(`/compras/flujo?${esperado}`);
  });

  it("no añade ningún parámetro fuera de los compartidos y la señal del destino (`estado` en Huecos, `solo` en Flujo)", () => {
    const get = getDe(consultaLlena);
    const base = ["mio", "genero", "mundo", "linea", "agrupacion"];
    for (const [l, desde, extra] of [
      [FLUJO_LINK, "/compras", ["solo"]],
      [HUECOS_LINK, "/compras/flujo", ["estado"]],
      [REGISTRO_LINK, "/compras", []],
      [HUECOS_LINK, "/compras/registro", []],
    ] as const) {
      const href = hrefConFiltros(l, desde, get);
      const ks = claves(href.split("?")[1] ?? "");
      for (const k of ks) expect([...base, ...extra]).toContain(k);
    }
  });

  it("hacia y desde Necesidades de compra (08l): compartidos con agrupación y el interruptor; nunca sus parámetros ni la señal", () => {
    const get = getDe(`${consultaLlena}&sin_oc=0&objetivo=7&reposicion=4&desde=2027-01&min_llegada=100&grupo=mujer`);
    const compartidos = `mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}`;
    expect(hrefConFiltros(NECESIDADES_LINK, "/compras", get)).toBe(`/compras/necesidades?${compartidos}&sin_oc=0`);
    expect(hrefConFiltros(NECESIDADES_LINK, "/compras/flujo", get)).toBe(`/compras/necesidades?${compartidos}&sin_oc=0`);
    const desdeNecesidades = getDe(`${consultaLlena}&objetivo=7&reposicion=4&desde=2027-01&min_llegada=100&grupo=mujer&solo_piden=0`);
    for (const l of [HUECOS_LINK, FLUJO_LINK]) {
      const href = hrefConFiltros(l, "/compras/necesidades", desdeNecesidades);
      for (const k of claves(href.split("?")[1] ?? "")) expect(["mio", "genero", "mundo", "linea", "agrupacion"]).toContain(k);
    }
    expect(hrefConFiltros(REGISTRO_LINK, "/compras/necesidades", desdeNecesidades)).toBe(`/compras/registro?mio=1&genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}`);
  });

  it("hacia la pantalla actual, desde otra ruta o hacia otra entrada: `hrefDe(link)` tal cual", () => {
    const get = getDe(consultaLlena);
    expect(hrefConFiltros(HUECOS_LINK, "/compras", get)).toBe(hrefDe(HUECOS_LINK));
    expect(hrefConFiltros(FLUJO_LINK, "/compras/flujo", get)).toBe(hrefDe(FLUJO_LINK));
    expect(hrefConFiltros(REGISTRO_LINK, "/compras/registro", get)).toBe(hrefDe(REGISTRO_LINK));
    for (const desde of ["/", "/compras/embarques", "/maestros/arbol", "/compras/flujo/otra", "/comprasx"]) {
      for (const l of [HUECOS_LINK, FLUJO_LINK, REGISTRO_LINK]) expect(hrefConFiltros(l, desde, get)).toBe(hrefDe(l));
    }
    expect(hrefConFiltros(NECESIDADES_LINK, "/compras/necesidades", get)).toBe(hrefDe(NECESIDADES_LINK));
    for (const otro of links.filter((l) => ![HUECOS_LINK, FLUJO_LINK, REGISTRO_LINK, NECESIDADES_LINK].includes(l))) {
      expect(hrefConFiltros(otro, "/compras", get)).toBe(hrefDe(otro));
      expect(hrefConFiltros(otro, "/compras/flujo", get)).toBe(hrefDe(otro));
    }
    // Sin filtros que llevar, el href es el de siempre.
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe(""))).toBe("/compras/flujo");
  });

  it("con valores inválidos en la URL no los copia (M-12)", () => {
    const get = getDe(
      new URLSearchParams({ mio: "2", genero: "HOMBRE", mundo: `${URBANO}&x=1`, linea: "/compras/registro?compra=1", agrupacion: "../../api" }).toString(),
    );
    expect(hrefConFiltros(FLUJO_LINK, "/compras", get)).toBe("/compras/flujo");
    expect(hrefConFiltros(REGISTRO_LINK, "/compras/flujo", get)).toBe("/compras/registro");
    // En Huecos, el `alcance` viejo ya validado sí vale como `mio`; los nombres no se copian.
    expect(hrefConFiltros(FLUJO_LINK, "/compras", getDe("alcance=todas&genero=HOMBRE"))).toBe("/compras/flujo?mio=0");
  });

  it("`esActivo` da lo mismo con o sin filtros: el destino es siempre la ruta de la entrada", () => {
    const get = getDe(consultaLlena);
    for (const [l, desde] of [
      [FLUJO_LINK, "/compras"],
      [HUECOS_LINK, "/compras/flujo"],
      [REGISTRO_LINK, "/compras/flujo"],
    ] as const) {
      const href = hrefConFiltros(l, desde, get);
      const ruta = href.split("?")[0];
      expect(ruta).toBe(l.href);
      for (const pathname of [desde, ruta]) expect(esActivo(pathname, { ...l, href: ruta })).toBe(esActivo(pathname, l));
    }
  });
});

describe("R-6 · normalización solo con el catálogo leído (decisión 405)", () => {
  it("con catálogo `null` devuelve lo mismo, sin quitados y con `cambio = false`", () => {
    const f = lectura({ genero: HOMBRE, mundo: CASUAL, linea: DENIM });
    for (const cascada of [true, false]) expect(normalizarCascada(f, null, { cascada })).toEqual({ f, quitados: [], avisos: [], cambio: false });
  });

  it("un UUID bien formado ausente del catálogo se conserva, en las tres pantallas", () => {
    const f = lectura({ genero: AJENO, mundo: AJENO, linea: AJENO, agrupacion: AJENO });
    for (const [catalogo, cascada] of [
      [HUECOS, false],
      [ARBOL, true],
      [catalogoDeArbol([]), true],
    ] as const) {
      const r = normalizarCascada(f, catalogo, { cascada });
      expect(r.f).toMatchObject({ genero: AJENO, mundo: AJENO, linea: AJENO, agrupacion: AJENO });
      expect(r).toMatchObject({ quitados: [], avisos: [], cambio: false });
    }
    // Una línea conocida con un género que esta pantalla no conoce: no se puede afirmar que esté fuera de cascada.
    expect(normalizarCascada(lectura({ genero: AJENO, linea: DENIM }), ARBOL, { cascada: true }).f.linea).toBe(DENIM);
  });

  it("con `cascada` y el catálogo leído, una línea fuera de la cascada se quita y se informa; sin `cascada` (Huecos), no", () => {
    const f = lectura({ genero: MUJER, mundo: CASUAL, linea: DENIM });
    const r = normalizarCascada(f, ARBOL, { cascada: true });
    expect(r.f).toMatchObject({ genero: MUJER, mundo: CASUAL, linea: null });
    expect(r).toMatchObject({ quitados: ["linea"], avisos: [AVISO_LINEA_FUERA_DE_CASCADA], cambio: true });

    const enHuecos = normalizarCascada(f, ARBOL, { cascada: false });
    expect(enHuecos.f).toMatchObject({ linea: DENIM });
    expect(enHuecos.cambio).toBe(false);

    // Dentro de la cascada no se toca; solo con el género (o solo con el mundo) también se mira.
    expect(normalizarCascada(lectura({ genero: HOMBRE, mundo: URBANO, linea: DENIM }), ARBOL, { cascada: true }).cambio).toBe(false);
    expect(normalizarCascada(lectura({ genero: MUJER, linea: DENIM }), ARBOL, { cascada: true }).f.linea).toBeNull();
    expect(normalizarCascada(lectura({ mundo: URBANO, linea: DENIM }), ARBOL, { cascada: true }).f.linea).toBe(DENIM);
    // Sin género ni mundo, la línea sola se conserva.
    expect(normalizarCascada(lectura({ linea: POLO }), ARBOL, { cascada: true }).f.linea).toBe(POLO);
  });

  it("un mundo nunca se quita por el género", () => {
    const r = normalizarCascada(lectura({ genero: HOMBRE, mundo: CASUAL }), ARBOL, { cascada: true });
    expect(r.f).toMatchObject({ genero: HOMBRE, mundo: CASUAL });
    expect(r.cambio).toBe(false);
  });

  it("los ids `null` del catálogo de Huecos nunca coinciden con un filtro", () => {
    expect(HUECOS.generos).toContainEqual({ id: null, nombre: "—" });
    // El nombre de reemplazo `"—"` no resuelve a nada: se descarta con aviso.
    const r = normalizarCascada(leerFiltrosCompartidos(getDe("genero=%E2%80%94&linea=%E2%80%94"), "huecos"), HUECOS, { cascada: false });
    expect(r.f).toMatchObject({ genero: null, linea: null });
    expect(r.quitados).toEqual(["genero", "linea"]);
    expect(r.avisos).toEqual([AVISO_FILTRO_NO_ENCONTRADO]);
    // Los nodos sin nombre tampoco cuentan para la cascada.
    expect(HUECOS.nodos).toContainEqual({ genero: null, mundo: null, linea: null });
  });

  it("la entrada no se muta", () => {
    const f = lectura({ genero: MUJER, mundo: CASUAL, linea: DENIM, porNombre: { agrupacion: "VALOR" } });
    const copia = structuredClone(f);
    normalizarCascada(f, ARBOL, { cascada: true });
    expect(f).toEqual(copia);
  });
});

describe("R-8 · «Quitar filtros» (funciones)", () => {
  const huecos = { mio: true, genero: HOMBRE, mundo: URBANO, linea: DENIM, agrupacion: VALOR, estado: "falta" as const, meses: 12 };
  const flujo = {
    ...leerParametrosFlujo(getDe(`genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&agrupacion=${VALOR}&solo=quiebre&mio=1&q=jean&orden=ruta&dir=asc&historia=6`)),
    mio: true as boolean | null,
  };
  const registroViajeTodos = {
    ...leerParametrosCompras(
      getDe(
        `genero=${HOMBRE}&mundo=${URBANO}&linea=${DENIM}&marca=${VALOR}&proveedor=${VALOR}&embarque=${VALOR}&etapa=propuesta&grupo=antes_oc&sin_aprobacion=1&origen=importacion&desde=2026-01&hasta=2026-03&por_confirmar=1&hitos_vencidos=1&q=oc&viaje=todos&orden=costo&dir=desc&mas_columnas=1`,
      ),
    ),
    mio: false as boolean | null,
    viajeId: VALOR,
  };

  it("Huecos: suelta género, mundo, línea, agrupación y estado; no toca el alcance ni los meses", () => {
    const r = quitarFiltros("huecos", huecos);
    expect(r).toEqual({ mio: true, genero: null, mundo: null, linea: null, agrupacion: null, estado: "todos", meses: 12 });
    expect(hayFiltrosAparteDelAlcance("huecos", r)).toBe(false);
  });

  it("Flujo: suelta los filtros de la barra; no toca el alcance, la pestaña, el orden, la búsqueda ni la historia", () => {
    const r = quitarFiltros("flujo", flujo);
    expect(r).toMatchObject({ mio: true, pestana: "flujo", genero: null, mundo: null, linea: null, agrupacion: null, solo: null, soloConciliacion: null });
    expect(r.orden).toEqual(flujo.orden);
    expect(r.q).toBe("jean");
    expect(r.historia).toBe(6);
    expect(hayFiltrosAparteDelAlcance("flujo", r)).toBe(false);
    const conc = quitarFiltros("flujo", { ...flujo, pestana: "conciliacion" as const, soloConciliacion: "sin_registrar" as const });
    expect(conc).toMatchObject({ pestana: "conciliacion", soloConciliacion: null, mio: true });
  });

  it("Registro: suelta los filtros; conserva el alcance, el orden, las columnas y el viaje (`viaje=todos` o un id)", () => {
    const r = quitarFiltros("registro", registroViajeTodos);
    expect(r).toMatchObject({
      mio: false,
      todosLosViajes: true,
      viajeId: VALOR,
      orden: { clave: "costo", dir: "desc" },
      masColumnas: true,
      genero: null,
      mundo: null,
      linea: null,
      marca: null,
      proveedor: null,
      embarque: null,
      etapas: [],
      grupo: null,
      sinAprobacion: false,
      origen: null,
      desde: null,
      hasta: null,
      porConfirmar: false,
      hitosVencidos: false,
      q: "",
    });
    expect(hayFiltrosAparteDelAlcance("registro", r)).toBe(false);
  });

  it("`hayFiltrosAparteDelAlcance` es falso si solo cambió el alcance (o lo que no es filtro)", () => {
    const vacioH: BarraHuecos & { mio: boolean | null; meses: number | null } = { mio: null, genero: null, mundo: null, linea: null, agrupacion: null, estado: "todos", meses: null };
    for (const mio of [true, false, null]) expect(hayFiltrosAparteDelAlcance("huecos", { ...vacioH, mio, meses: 12 })).toBe(false);
    expect(hayFiltrosAparteDelAlcance("huecos", { ...vacioH, estado: "exceso" })).toBe(true);
    expect(hayFiltrosAparteDelAlcance("huecos", { ...vacioH, agrupacion: VALOR })).toBe(true);

    const vacioF = { ...leerParametrosFlujo(getDe("")), mio: null as boolean | null };
    for (const mio of [true, false, null]) expect(hayFiltrosAparteDelAlcance("flujo", { ...vacioF, mio, q: "jean", historia: 6 as const })).toBe(false);
    expect(hayFiltrosAparteDelAlcance("flujo", { ...vacioF, solo: "falta" })).toBe(true);
    // La agrupación no es filtro de Conciliación.
    expect(hayFiltrosAparteDelAlcance("flujo", { ...vacioF, pestana: "conciliacion", agrupacion: VALOR })).toBe(false);
    expect(hayFiltrosAparteDelAlcance("flujo", { ...vacioF, pestana: "conciliacion", mundo: URBANO })).toBe(true);

    const vacioR = { ...leerParametrosCompras(getDe("")), mio: null as boolean | null };
    for (const mio of [true, false, null]) {
      expect(hayFiltrosAparteDelAlcance("registro", { ...vacioR, mio, todosLosViajes: true, masColumnas: true, orden: { clave: "costo", dir: "asc" } })).toBe(false);
    }
    expect(hayFiltrosAparteDelAlcance("registro", { ...vacioR, q: "  " })).toBe(false);
    expect(hayFiltrosAparteDelAlcance("registro", { ...vacioR, q: "oc" })).toBe(true);
    expect(hayFiltrosAparteDelAlcance("registro", { ...vacioR, hitosVencidos: true })).toBe(true);
  });

  it("los parámetros de hoy del Flujo y del Registro encajan en su barra (para delegar sin cambiar firmas)", () => {
    const f: BarraFlujo = leerParametrosFlujo(getDe(`genero=${HOMBRE}`));
    const r: BarraRegistro = leerParametrosCompras(getDe(`marca=${VALOR}`));
    expect(hayFiltrosAparteDelAlcance("flujo", f)).toBe(true);
    expect(hayFiltrosAparteDelAlcance("registro", r)).toBe(true);
  });

  it("Viajes y embarques no cambió: su «Quitar filtros» sigue soltando `mio`", () => {
    const fuente = readFileSync(path.join(__dirname, "../src/components/compras/agrupadores/filtros-embarques.tsx"), "utf8");
    expect(fuente).toMatch(/onCambiar\(\{\s*\.\.\.PARAMETROS_AGRUPADORES_VACIOS,\s*pestana: parametros\.pestana,\s*mio: false\s*\}\)/);
    expect(fuente).not.toContain("filtros-compartidos");
  });
});

describe("R-17 · `volver` corto", () => {
  const relleno = (n: number) => "x".repeat(n);
  const larga = (extra: Record<string, string>) =>
    new URLSearchParams({ genero: HOMBRE, mundo: URBANO, linea: DENIM, agrupacion: VALOR, solo: "falta", ...extra }).toString();

  it("las constantes de 08i son las del módulo común (no se duplican)", () => {
    expect(RUTA_VOLVER_08I).toBe(RUTA_VOLVER);
    expect(MAX_VOLVER_08I).toBe(MAX_VOLVER);
  });

  it("si cabe, no quita nada", () => {
    const c = larga({ q: "jean", orden: "ruta", dir: "asc", historia: "6" });
    expect(acortarVolver(c, "/compras/flujo")).toBe(`/compras/flujo?${c}`);
    expect(acortarVolver("", "/compras")).toBe("/compras");
    expect(acortarVolver("?mio=1", "/compras")).toBe("/compras?mio=1");
  });

  it("quita en orden `q`, `llegadas`, `orden`/`dir` e `historia`, y solo hasta caber", () => {
    const llegadas = `linea:${HOMBRE}|${URBANO}|${DENIM}`;
    // Solo `q` sobra.
    const soloQ = acortarVolver(larga({ q: relleno(500), llegadas, orden: "ruta", dir: "asc", historia: "6" }), "/compras/flujo");
    expect(soloQ).not.toBeNull();
    expect(claves(soloQ!.split("?")[1])).toEqual(["genero", "mundo", "linea", "agrupacion", "solo", "llegadas", "orden", "dir", "historia"]);

    // `q` y `llegadas` no bastan: cae también `orden`/`dir`, pero no `historia`.
    const ordenLargo = acortarVolver(larga({ q: relleno(100), llegadas, orden: relleno(420), dir: "asc", historia: "6" }), "/compras/flujo");
    expect(ordenLargo).not.toBeNull();
    expect(claves(ordenLargo!.split("?")[1])).toEqual(["genero", "mundo", "linea", "agrupacion", "solo", "historia"]);

    // Hasta `historia`.
    const todo = acortarVolver(larga({ q: relleno(100), orden: relleno(100), dir: "asc", historia: relleno(500) }), "/compras/flujo");
    expect(todo).toBe(`/compras/flujo?${larga({})}`);
  });

  it("si aun así no cabe, `null`; y lo que devuelve siempre pasa `RUTA_VOLVER` y el tope", () => {
    expect(acortarVolver(larga({ mundo: relleno(700), q: "a" }), "/compras/flujo")).toBeNull();
    const casos = [
      larga({ q: "texto con espacios # y \\ barra", llegadas: "no" }),
      larga({ q: relleno(700) }),
      larga({ historia: relleno(580) }),
      "genero=" + encodeURIComponent("//evil.example"),
      "",
    ];
    for (const c of casos) {
      for (const ruta of ["/compras", "/compras/flujo"] as const) {
        const v = acortarVolver(c, ruta);
        if (v === null) continue;
        expect(v.length).toBeLessThanOrEqual(MAX_VOLVER);
        expect(v).toMatch(RUTA_VOLVER);
        expect(v.includes("//")).toBe(false);
        expect(v.startsWith(ruta)).toBe(true);
      }
    }
  });
});
