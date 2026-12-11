import { describe, expect, it } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import {
  alcanceCobertura,
  calcularLineas,
  claseCeldaImi,
  detalleLlegadas,
  enlaceFlujo,
  enlaceMesa,
  filasGrilla,
  filtrarLineas,
  FILTROS_COBERTURA_VACIOS,
  indiceMes,
  leerFiltrosCobertura,
  LINEAS_PARA_ABRIR,
  lineasDelAlcance,
  mesPantalla,
  opcionesMundo,
  textoAvisoLinea,
  textoFactor,
  textoImi,
  tituloAbreMesa,
  tituloCeldaImi,
  veCifrasPlan,
} from "@/components/inicio/vista-cobertura";
import { esGrupoLlegadas } from "@/components/compras/vista-flujo";
import { apiPantalla, linea, POSIBLES_A, sinCifrasPlan } from "./cobertura.pantalla.fixture";

/**
 * M16 · T2 (ficha 16 §4.3 y §4.4): lógica pura de la pantalla de Inicio. Formato y semáforo de la celda de IMI, filtros de la URL, jerarquía y
 * orden de la grilla (Σ end ÷ Σ avg en los subtotales) y enlaces a la Mesa y al Flujo por rol, con la excepción de la decisión 297.
 */

const P = { banda_min: 4, banda_max: 8 };
const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];
const get = (q: string) => {
  const p = new URLSearchParams(q);
  return (k: string) => p.get(k);
};

describe("formato y semáforo de la celda (§4.4, §5.6)", () => {
  it("mes corto de la app: dic-26, set-27; texto tal cual si no es aaaa-mm", () => {
    expect(mesPantalla("2026-12")).toBe("dic-26");
    expect(mesPantalla("2027-09")).toBe("set-27");
    expect(mesPantalla("2027")).toBe("2027");
  });

  it("IMI: «—» nulo, «sin venta» ∞, «99+» sobre el redondeado, y un decimal con el formato numérico de la app", () => {
    expect(textoImi(null)).toBe("—");
    expect(textoImi("inf")).toBe("sin venta");
    expect(textoImi(98.96)).toBe("99+");
    expect(textoImi(98.94)).toBe("98.9");
    expect(textoImi(3.96)).toBe("4.0");
    expect(textoImi(1.8)).toBe("1.8");
    expect(textoImi(0)).toBe("0.0");
  });

  it("C-5 en color: 3,96 sano; 8,04 sano; 8,05 sobrestock; 0,95 corto (no quiebre); 0,94 quiebre; ∞ sobrestock; nulo sin color", () => {
    expect(claseCeldaImi(3.96, P)).toBe("bg-exito-suave text-exito");
    expect(claseCeldaImi(8.04, P)).toBe("bg-exito-suave text-exito");
    expect(claseCeldaImi(8.05, P)).toBe("bg-marca-suave text-marca-oscura");
    expect(claseCeldaImi(0.95, P)).toBe("bg-aviso-suave text-aviso");
    expect(claseCeldaImi(0.94, P)).toBe("bg-quiebre-suave text-quiebre");
    expect(claseCeldaImi("inf", P)).toBe("bg-marca-suave text-marca-oscura");
    expect(claseCeldaImi(null, P)).toBe("");
  });

  it("tooltip de la celda y detalle de «Llega» (lo vencido solo si hay)", () => {
    expect(tituloCeldaImi("2026-12", 900, 500, 3)).toBe("dic-26: stock fin de mes 900 u · venta prom. 3 meses siguientes 500 u");
    expect(detalleLlegadas({ firmes: 1200, posibles: 800, vencidas_firmes: 100, vencidas_posibles: 50, suma: 2000 })).toBe(
      "Firmes 1,200 u · sin OC 800 u · de meses vencidos: 100 u con OC, 50 u sin OC"
    );
    expect(detalleLlegadas({ firmes: 1200, posibles: 0, vencidas_firmes: 0, vencidas_posibles: 0, suma: 1200 })).toBe("Firmes 1,200 u · sin OC 0 u");
    expect(textoFactor(0.7)).toBe("×0.70");
  });

  it("cada aviso de línea tiene su texto; la curva de grupo nombra el año siguiente", () => {
    for (const c of ["sin_plan", "cierre_menor_que_vendido", "apertura_sin_valor", "aprobacion_desactualizada", "curva_de_grupo", "curva_plana", "gml_inactivo"] as const) {
      expect(textoAvisoLinea(c, 2026).length, c).toBeGreaterThan(20);
    }
    expect(textoAvisoLinea("curva_de_grupo", 2026)).toContain("2027");
    expect(textoAvisoLinea("cierre_menor_que_vendido", 2026)).toContain("2026");
  });

  it("cifras del plan: se pintan si viajan; sin ellas (pregunta 3 = «no»), no", () => {
    const api = apiPantalla();
    expect(veCifrasPlan(api)).toBe(true);
    expect(veCifrasPlan(sinCifrasPlan(api))).toBe(false);
  });
});

describe("filtros de la URL (§4.4)", () => {
  it("lee género, mundo (solo con género), texto, mes y «mio»; ignora lo que no es válido", () => {
    expect(leerFiltrosCobertura(get(""))).toEqual(FILTROS_COBERTURA_VACIOS);
    expect(leerFiltrosCobertura(get("genero=infantil&mundo=NI%C3%91AS~x&q=polo&mes=2027-02&mio=1"))).toEqual({ genero: "infantil", mundo: "NIÑAS~x", q: "polo", mes: "2027-02", mio: true });
    expect(leerFiltrosCobertura(get("genero=otros&mundo=x&mes=2027-13&mio=2"))).toEqual(FILTROS_COBERTURA_VACIOS);
    expect(leerFiltrosCobertura(get("mio=0")).mio).toBe(false);
    expect(leerFiltrosCobertura(get(`q=${"a".repeat(300)}`)).q).toHaveLength(120);
  });

  it("mes del indicador: el de la URL si está en la grilla; si no, el primero", () => {
    const meses = ["2026-12", "2027-01"];
    expect(indiceMes(meses, null)).toBe(0);
    expect(indiceMes(meses, "2027-01")).toBe(1);
    expect(indiceMes(meses, "2028-01")).toBe(0);
  });

  it("«Mis GM»: comprador y gerente con GM abren en «Mis GM» (salvo mio=0); admin y planner siempre en «Todas», sin ofrecerlo", () => {
    expect(alcanceCobertura("comprador", true, null)).toEqual({ alcance: "mias", ofrece: true });
    expect(alcanceCobertura("gerente_compras", true, null)).toEqual({ alcance: "mias", ofrece: true });
    expect(alcanceCobertura("comprador", true, false)).toEqual({ alcance: "todas", ofrece: true });
    expect(alcanceCobertura("comprador", false, true)).toEqual({ alcance: "todas", ofrece: false });
    expect(alcanceCobertura("admin", true, true)).toEqual({ alcance: "todas", ofrece: false });
    expect(alcanceCobertura("planner", true, null)).toEqual({ alcance: "todas", ofrece: false });
  });

  it("género, mundo y texto (sin mayúsculas ni acentos; también el subgénero y los nombres de GML)", () => {
    const api = apiPantalla();
    const ids = (ls: LineaCoberturaApi[]) => ls.map((l) => l.lamina_id).sort();
    expect(ids(filtrarLineas(api.lineas, { genero: "mujer", mundo: null, q: "" }))).toEqual(["c", "e"]);
    const urbanoH = linea(api, "a").mundo_id!;
    expect(ids(filtrarLineas(api.lineas, { genero: "hombre", mundo: urbanoH, q: "" }))).toEqual(["a", "b", "d"]);
    expect(ids(filtrarLineas(api.lineas, { genero: null, mundo: null, q: "ninas" }))).toEqual(["f"]);
    expect(ids(filtrarLineas(api.lineas, { genero: null, mundo: null, q: "VESTIDOS" }))).toEqual(["f"]);
    expect(filtrarLineas(api.lineas, { genero: null, mundo: null, q: "zzz" })).toEqual([]);
  });

  it("opciones de mundo: por género; en Infantil «subgénero · mundo»", () => {
    const api = apiPantalla();
    expect(opcionesMundo(api.lineas, null)).toEqual([]);
    expect(opcionesMundo(api.lineas, "hombre").map((m) => m.label)).toEqual(["URBANO"]);
    expect(opcionesMundo(api.lineas, "infantil").map((m) => m.label)).toEqual(["NIÑAS · URBANO"]);
  });

  it("«Mis GM» deja solo las líneas mías", () => {
    const api = apiPantalla({ mias: ["a", "e"] });
    expect(lineasDelAlcance(api.lineas, "mias").map((l) => l.lamina_id)).toEqual(["a", "e"]);
    expect(lineasDelAlcance(api.lineas, "todas")).toHaveLength(api.lineas.length);
  });
});

describe("jerarquía de la grilla (§4.4, §5.8)", () => {
  it("sin género: Total, y por género su fila, sus subtotales por mundo y las líneas de mayor a menor venta", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, true);
    const filas = filasGrilla(api.lineas, calc, api.meses.length, { genero: null, incluirPosibles: true });
    expect(filas.map((f) => `${f.nivel}:${f.titulo}`)).toEqual([
      "total:Total",
      "grupo:Hombre",
      "subtotal:URBANO",
      "linea:Polos",
      "linea:Shorts",
      "linea:Casacas",
      "grupo:Mujer",
      "subtotal:FEMENINO",
      "linea:Faldas",
      "linea:Blusas",
      "grupo:Infantil",
      "subtotal:NIÑAS · URBANO",
      "linea:Niñas urbano",
    ]);
    expect(filas[0].lineas).toBe(6);
    expect(filas[0].stock).toBe(api.lineas.reduce((s, l) => s + l.stock_ini, 0));
  });

  it("con género: la primera fila es su Total y no hay filas de género", () => {
    const api = apiPantalla();
    const ls = filtrarLineas(api.lineas, { genero: "mujer", mundo: null, q: "" });
    const filas = filasGrilla(ls, calcularLineas(api, true), api.meses.length, { genero: "mujer", incluirPosibles: true });
    expect(filas.map((f) => f.titulo)).toEqual(["Total Mujer", "FEMENINO", "Faldas", "Blusas"]);
  });

  it("C-3 en la grilla: A y D en un mundo dan dic-26 END 2 100, AVG 720 e IMI 2,9 (Σ end ÷ Σ avg, nunca el promedio de IMI)", () => {
    const api = apiPantalla();
    const ls = api.lineas.filter((l) => l.lamina_id === "a" || l.lamina_id === "d");
    const filas = filasGrilla(ls, calcularLineas(api, false), api.meses.length, { genero: "hombre", incluirPosibles: false });
    const sub = filas.find((f) => f.nivel === "subtotal")!;
    expect(sub.end[0]).toBeCloseTo(2100, 6);
    expect(sub.avg[0]).toBeCloseTo(720, 6);
    expect(textoImi(sub.imi[0])).toBe("2.9");
  });

  it("el interruptor «Incluir compras sin OC» cambia «Llega» y el stock proyectado; las dos series viajan siempre", () => {
    const api = apiPantalla();
    const a = linea(api, "a");
    const con = filasGrilla([a], calcularLineas(api, true), api.meses.length, { genero: "hombre", incluirPosibles: true }).find((f) => f.nivel === "linea")!;
    const sin = filasGrilla([a], calcularLineas(api, false), api.meses.length, { genero: "hombre", incluirPosibles: false }).find((f) => f.nivel === "linea")!;
    expect(con.llega.suma - sin.llega.suma).toBe(POSIBLES_A);
    expect(con.llega.posibles).toBe(POSIBLES_A);
    expect(sin.llega.posibles).toBe(POSIBLES_A);
    expect(con.end[1] - sin.end[1]).toBe(POSIBLES_A);
  });

  it("Infantil: subtotales «subgénero · mundo» ordenados por el orden del subgénero antes que por venta", () => {
    const api = apiPantalla();
    const f = linea(api, "f");
    const ninos: LineaCoberturaApi = { ...f, lamina_id: "g", titulo: "Niños urbano", subgenero: "NIÑOS", subgenero_orden: 3, venta: f.venta.map((x) => x * 10) };
    const ls = [ninos, f];
    const calc = calcularLineas({ ...api, lineas: ls }, true);
    const filas = filasGrilla(ls, calc, api.meses.length, { genero: "infantil", incluirPosibles: true });
    expect(filas.filter((x) => x.nivel === "subtotal").map((x) => x.titulo)).toEqual(["NIÑAS · URBANO", "NIÑOS · URBANO"]);
  });

  it(`subtotales abiertos con hasta ${LINEAS_PARA_ABRIR} líneas y plegados con más; lo elegido a mano manda`, () => {
    const api = apiPantalla();
    const a = linea(api, "a");
    const muchas = Array.from({ length: LINEAS_PARA_ABRIR + 1 }, (_, i) => ({ ...a, lamina_id: `a${i}`, titulo: `Polos ${i}` }));
    const calc = calcularLineas({ ...api, lineas: muchas }, true);
    const plegadas = filasGrilla(muchas, calc, api.meses.length, { genero: null, incluirPosibles: true });
    expect(plegadas.map((f) => f.nivel)).toEqual(["total", "grupo", "subtotal"]);
    expect(plegadas[2].abierto).toBe(false);
    expect(plegadas[2].lineas).toBe(LINEAS_PARA_ABRIR + 1);
    const abiertas = filasGrilla(muchas, calc, api.meses.length, { genero: null, incluirPosibles: true, abierto: () => true });
    expect(abiertas.filter((f) => f.nivel === "linea")).toHaveLength(LINEAS_PARA_ABRIR + 1);
    const pocas = filasGrilla(api.lineas, calcularLineas(api, true), api.meses.length, { genero: null, incluirPosibles: true, abierto: (clave, d) => (clave.includes("hombre") ? false : d) });
    expect(pocas.filter((f) => f.nivel === "linea").map((f) => f.titulo)).toEqual(["Faldas", "Blusas", "Niñas urbano"]);
  });

  it("sin líneas, ninguna fila", () => {
    const api = apiPantalla();
    expect(filasGrilla([], calcularLineas(api, true), api.meses.length, { genero: null, incluirPosibles: true })).toEqual([]);
  });
});

describe("enlaces por rol (§4.1 y §4.4)", () => {
  it("el título abre la Mesa para admin, planner y gerente; para el comprador, el Flujo", () => {
    expect(ROLES.filter(tituloAbreMesa)).toEqual(["admin", "planner", "gerente_compras"]);
  });

  it("Mesa: grupo y lámina (los entiende `leerFiltrosUrl`); el año solo si no es el derivado", () => {
    const api = apiPantalla();
    expect(enlaceMesa(linea(api, "a"), api)).toBe("/planificacion/mesa?grupo=hombre&lamina=a");
    expect(enlaceMesa(linea(api, "f"), { ...api, anio_origen: "anterior" })).toBe("/planificacion/mesa?anio=2026&grupo=infantil&lamina=f");
  });

  it("un GML: género, mundo, línea y `llegadas=linea:<gml>` (formato que acepta el Flujo)", () => {
    const api = apiPantalla();
    const a = linea(api, "a");
    const e = enlaceFlujo(a, "admin");
    const q = new URLSearchParams(e.href.split("?")[1]);
    expect(e.href.startsWith("/compras/flujo?")).toBe(true);
    expect(q.get("genero")).toBe(a.gml[0].genero_id);
    expect(q.get("mundo")).toBe(a.gml[0].mundo_id);
    expect(q.get("linea")).toBe(a.gml[0].linea_id);
    expect(q.get("llegadas")).toBe(`linea:${a.gml[0].id}`);
    expect(esGrupoLlegadas(q.get("llegadas")!)).toBe(true);
    expect(q.get("mio")).toBeNull();
    expect(e).toMatchObject({ conLlegadas: true, excepcion: false, rotulo: "Ver llegadas en el Flujo" });
  });

  it("decisión 297: el comprador con una línea de GM ajeno va SIN `llegadas=`, en «Todas» y con el rótulo que lo explica; con la suya, con llegadas", () => {
    const api = apiPantalla({ mias: ["a"] });
    const ajena = enlaceFlujo(linea(api, "d"), "comprador");
    const q = new URLSearchParams(ajena.href.split("?")[1]);
    expect(q.get("llegadas")).toBeNull();
    expect(q.get("mio")).toBe("0");
    expect(ajena).toMatchObject({ conLlegadas: false, excepcion: true, rotulo: "Ver en el Flujo (las llegadas las ve su responsable)" });
    const mia = enlaceFlujo(linea(api, "a"), "comprador");
    expect(new URLSearchParams(mia.href.split("?")[1]).get("llegadas")).toBe(`linea:${linea(api, "a").gml[0].id}`);
    expect(mia.excepcion).toBe(false);
  });

  it("el gerente ve todas las llegadas (297 es solo del comprador), pero una línea ajena abre en «Todas»", () => {
    const api = apiPantalla({ mias: ["a"] });
    const e = enlaceFlujo(linea(api, "d"), "gerente_compras");
    const q = new URLSearchParams(e.href.split("?")[1]);
    expect(q.get("llegadas")).not.toBeNull();
    expect(q.get("mio")).toBe("0");
    expect(e.excepcion).toBe(false);
  });

  it("varios GML: el Flujo filtrado por género y mundo, sin línea ni llegadas; sin GML, el Flujo a secas", () => {
    const api = apiPantalla();
    const f = linea(api, "f");
    expect(f.gml.length).toBeGreaterThan(1);
    const q = new URLSearchParams(enlaceFlujo(f, "planner").href.split("?")[1]);
    expect(q.get("genero")).toBe(f.gml[0].genero_id);
    expect(q.get("mundo")).toBe(f.mundo_id);
    expect(q.get("linea")).toBeNull();
    expect(q.get("llegadas")).toBeNull();
    expect(enlaceFlujo({ ...f, gml: [] }, "admin").href).toBe("/compras/flujo");
  });
});
