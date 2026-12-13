import { describe, expect, it } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import {
  alcanceCobertura,
  claveMundo,
  calcularLineas,
  CLASE_BANDA,
  claseCeldaImi,
  FONDO_BANDA,
  rangoBanda,
  rotuloBanda,
  TEXTO_BANDA,
  PASTILLA_BANDA,
  PASTILLA_CERO,
  clasePastilla,
  contar,
  mesLargo,
  notaSinImi,
  notaSinImiCorta,
  textoBarraBandas,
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
  mundoVigente,
  opcionesMundo,
  textoAvisoLinea,
  textoFactor,
  textoImi,
  tituloAbreMesa,
  tituloCeldaImi,
  veCifrasPlan,
} from "@/components/inicio/vista-cobertura";
import {
  columnaAgrupacion,
  cruceVigente,
  filasTablaAgrupacion,
  lineasConRepartoDeGrupo,
  notaRepartoDeGrupo,
  opcionesCruce,
  textoConteoAgrupaciones,
  textoPctVentaAgrupacion,
} from "@/components/inicio/vista-cobertura";
import { indicadorPorAgrupacion, partesDeLineas, type CruceAgrupacion } from "@/lib/cobertura/calculo";
import { armarCobertura } from "@/lib/cobertura/insumos";
import { esGrupoLlegadas } from "@/components/compras/vista-flujo";
import { AG, conCompradores, entradaAg, OPCIONES_GHJ } from "./cobertura.agrupacion.fixture";
import { apiPantalla, linea, POSIBLES_A, sinCifrasPlan } from "./cobertura.pantalla.fixture";

/**
 * M16 · T2 (ficha 16 §4.3 y §4.4): lógica pura de la pantalla de Inicio. Formato y semáforo de la celda de IMI, filtros de la URL, jerarquía y
 * orden de la grilla (Σ end ÷ Σ avg en los subtotales) y enlaces a la Mesa y al Flujo por rol, con la excepción de la decisión 297.
 */

const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8 };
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

  it("color con las cuatro bandas sobre el valor real: 3,96 bajo; 8,04 exceso; 8,05 exceso; 1,95 quiebre; 1,94 quiebre; ∞ exceso; nulo sin color", () => {
    expect(claseCeldaImi(3.96, P)).toBe("bg-aviso-suave text-aviso");
    expect(claseCeldaImi(8.04, P)).toBe(CLASE_BANDA.exceso);
    expect(claseCeldaImi(8.05, P)).toBe(CLASE_BANDA.exceso);
    expect(claseCeldaImi(1.95, P)).toBe("bg-quiebre-suave text-quiebre");
    expect(claseCeldaImi(1.94, P)).toBe("bg-quiebre-suave text-quiebre");
    expect(claseCeldaImi(0.94, P)).toBe("bg-quiebre-suave text-quiebre");
    expect(claseCeldaImi("inf", P)).toBe(CLASE_BANDA.exceso);
    expect(claseCeldaImi(null, P)).toBe("");
  });

  it("bordes exactos en la celda con el valor real: 1,99 rojo y 2 naranja; 3,99 naranja y 4 verde; 8 verde y 8,01 exceso (los dos se ven 8,0)", () => {
    const bajo = "bg-aviso-suave text-aviso";
    const sano = "bg-exito-suave text-exito";
    const quiebre = "bg-quiebre-suave text-quiebre";
    expect([1.99, 2, 3.99, 4, 8, 8.01, 8.1].map((x) => claseCeldaImi(x, P))).toEqual([quiebre, bajo, bajo, sano, sano, CLASE_BANDA.exceso, CLASE_BANDA.exceso]);
    expect([1.99, 3.99, 8.01].map(textoImi)).toEqual(["2.0", "4.0", "8.0"]);
  });

  it("las dos bandas rojas se distinguen sin depender del tono: el exceso va rayado (celda y barra) con el texto del quiebre (AA)", () => {
    expect(CLASE_BANDA.quiebre).not.toContain("repeating-linear-gradient");
    expect(CLASE_BANDA.exceso).toMatch(/^bg-\[repeating-linear-gradient\(135deg,var\(--color-quiebre-suave\)[^\]]*var\(--color-superficie\)[^\]]*\)\] shadow-\[inset_3px_0_0_var\(--color-quiebre\)\] text-quiebre$/);
    expect(FONDO_BANDA.quiebre).toBe("bg-quiebre");
    expect(FONDO_BANDA.exceso).toMatch(/^bg-\[repeating-linear-gradient\(135deg,var\(--color-quiebre\)/);
    expect(new Set(Object.values(CLASE_BANDA)).size).toBe(4);
    expect(new Set(Object.values(FONDO_BANDA)).size).toBe(4);
    // Cifra grande de las tarjetas del resumen, sobre blanco: «bajo» en `aviso` (ámbar, 5,0:1).
    expect(TEXTO_BANDA).toEqual({ quiebre: "text-quiebre", bajo: "text-aviso", sano: "text-exito", exceso: "text-quiebre" });
  });

  it("pastillas del indicador: fondo suave de cada banda con texto AA; el exceso en su propio rosa, con la franja roja; un 0,0 neutro", () => {
    expect(PASTILLA_BANDA).toEqual({
      quiebre: "bg-quiebre-suave text-quiebre",
      bajo: "bg-aviso-suave text-alerta",
      sano: "bg-exito-suave text-exito",
      exceso: "bg-exceso-suave shadow-[inset_3px_0_0_var(--color-quiebre)] text-quiebre",
    });
    expect(clasePastilla(12.5, "quiebre")).toBe(PASTILLA_BANDA.quiebre);
    expect(clasePastilla(0, "exceso")).toBe(PASTILLA_CERO);
    expect(clasePastilla(0.04, "bajo")).toBe(PASTILLA_CERO);
    expect(clasePastilla(0.05, "bajo")).toBe(PASTILLA_BANDA.bajo);
  });

  it("textos del indicador: mes largo, chips de conteo, nota corta de «Líneas» y texto alternativo de la barra", () => {
    expect(mesLargo("2026-12")).toBe("Diciembre 2026");
    expect(mesLargo("2027-09")).toBe("Setiembre 2027");
    expect(mesLargo("2027")).toBe("2027");
    expect(contar(2, "comprador", "compradores")).toBe("2 compradores");
    expect(contar(1, "comprador", "compradores")).toBe("1 comprador");
    expect(contar(3, "género", "géneros")).toBe("3 géneros");
    expect(notaSinImiCorta({ sin_imi: 1 })).toBe("+1 s/c ni v.");
    expect(notaSinImiCorta({ sin_imi: 0 })).toBeNull();
    expect(notaSinImi({ sin_imi: 2 })).toBe("+2 sin stock ni venta");
    const pct = { quiebre: 15.2, bajo: 11.4, sano: 27.1, exceso: 46.3 };
    expect(textoBarraBandas({ lineas: 210, sin_imi: 2, pct }, P)).toBe(
      "Distribución de 210 líneas con IMI · 2 sin stock ni venta: Quiebre (< 2) 15.2 %, Bajo (2–4) 11.4 %, Sano (4–8) 27.1 %, Exceso (> 8) 46.3 %."
    );
    const nada = { quiebre: null, bajo: null, sano: null, exceso: null };
    expect(textoBarraBandas({ lineas: 0, sin_imi: 0, pct: nada }, P)).toBe("Sin líneas con IMI en el mes.");
    expect(textoBarraBandas({ lineas: 0, sin_imi: 3, pct: nada }, P)).toBe("Sin líneas con IMI en el mes (3 sin stock ni venta).");
  });

  it("rótulos de banda con los parámetros: «Quiebre < 2», «Bajo 2–4», «Sano 4–8», «Exceso > 8»", () => {
    expect((["quiebre", "bajo", "sano", "exceso"] as const).map((b) => rotuloBanda(b, P))).toEqual(["Quiebre < 2", "Bajo 2–4", "Sano 4–8", "Exceso > 8"]);
    expect(rangoBanda("bajo", { banda_quiebre: 1, banda_min: 3, banda_max: 6 })).toBe("1–3");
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
    const gen = "00000000-0000-4000-8000-000000000903";
    const mun = "00000000-0000-4000-8000-000000000801";
    expect(leerFiltrosCobertura(get(`genero=infantil&mundo=${gen}~${mun}&q=polo&mes=2027-02&mio=1`))).toEqual({ genero: "infantil", mundo: `${gen}~${mun}`, q: "polo", mes: "2027-02", mio: true, cruce: null, bandas: [] });
    expect(leerFiltrosCobertura(get(`genero=hombre&mundo=${mun}`)).mundo).toBe(mun);
    expect(leerFiltrosCobertura(get("genero=hombre&mundo=varios")).mundo).toBe("varios");
    expect(leerFiltrosCobertura(get(`genero=infantil&mundo=${gen}~varios`)).mundo).toBe(`${gen}~varios`);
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

  it("opciones de mundo: por género; en Infantil «subgénero · mundo» con la clave `<genero_id>~<mundo_id>`, solo ids", () => {
    const api = apiPantalla();
    const f = linea(api, "f");
    expect(opcionesMundo(api.lineas, null)).toEqual([]);
    expect(opcionesMundo(api.lineas, "hombre")).toEqual([{ id: linea(api, "a").mundo_id, label: "URBANO" }]);
    expect(opcionesMundo(api.lineas, "infantil")).toEqual([{ id: `${f.gml[0].genero_id}~${f.mundo_id}`, label: "NIÑAS · URBANO" }]);
    expect(claveMundo({ ...f, mundo_id: null })).toBe(`${f.gml[0].genero_id}~varios`);
    expect(claveMundo({ ...f, gml: [] })).toBe(`sin~${f.mundo_id}`);
    expect(claveMundo({ ...linea(api, "a"), mundo_id: null })).toBe("varios");
  });

  it("la clave no depende de los nombres: renombrar el subgénero o el mundo no cambia el filtro", () => {
    const api = apiPantalla();
    const f = linea(api, "f");
    const clave = opcionesMundo(api.lineas, "infantil")[0].id;
    const renombrada = { ...f, subgenero: "NIÑAS (nuevo nombre)", mundo: "CIUDAD" };
    expect(claveMundo(renombrada)).toBe(clave);
    expect(filtrarLineas([renombrada], { genero: "infantil", mundo: clave, q: "" })).toHaveLength(1);
  });

  it("enlace viejo (con el nombre del subgénero) o mundo sin opción: no falla, cae en «Todos»", () => {
    const api = apiPantalla();
    const mun = linea(api, "f").mundo_id!;
    expect(leerFiltrosCobertura(get(`genero=infantil&mundo=${encodeURIComponent(`NIÑAS~${mun}`)}`)).mundo).toBeNull();
    expect(leerFiltrosCobertura(get(`genero=hombre&mundo=URBANO`)).mundo).toBeNull();
    expect(leerFiltrosCobertura(get(`genero=hombre&mundo=${mun}~${mun}`)).mundo).toBeNull();
    const opciones = opcionesMundo(api.lineas, "infantil");
    expect(mundoVigente(opciones[0].id, opciones)).toBe(opciones[0].id);
    expect(mundoVigente(`00000000-0000-4000-8000-000000000999~${mun}`, opciones)).toBeNull();
    expect(mundoVigente(null, opciones)).toBeNull();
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
    const GEN_NINOS = "00000000-0000-4000-8000-000000000904";
    const ninos: LineaCoberturaApi = {
      ...f,
      lamina_id: "g",
      titulo: "Niños urbano",
      subgenero: "NIÑOS",
      subgenero_orden: 3,
      gml: f.gml.map((g) => ({ ...g, genero_id: GEN_NINOS })),
      venta: f.venta.map((x) => x * 10),
    };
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

describe("16c · tarjeta por agrupación de marca: cruce, opciones, chip y claves (A-17, R-A11)", () => {
  const api = conCompradores(armarCobertura(entradaAg(OPCIONES_GHJ)).api);
  const ags = api.agrupaciones ?? [];
  const partes = partesDeLineas(api.lineas, api.meses, api.anio, api.parametros, true);
  const de = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables]));
  const cruces: Record<"ninguno" | "genero" | "comprador", CruceAgrupacion> = {
    ninguno: { tipo: "ninguno" },
    genero: { tipo: "genero" },
    comprador: { tipo: "comprador", responsablesDe: (id) => de.get(id) ?? [], responsables: api.responsables },
  };
  const tabla = (c: keyof typeof cruces, ps = partes) => indicadorPorAgrupacion(ps, ags, 0, api.parametros, cruces[c]);

  it("`cruce` en la URL: genero y comprador; otro valor o ausente → null («—»)", () => {
    expect(leerFiltrosCobertura(get("cruce=genero")).cruce).toBe("genero");
    expect(leerFiltrosCobertura(get("cruce=comprador")).cruce).toBe("comprador");
    for (const q of ["", "cruce=", "cruce=mundo", "cruce=GENERO", "cruce=ninguno"]) expect(leerFiltrosCobertura(get(q)).cruce, q).toBeNull();
    expect(FILTROS_COBERTURA_VACIOS.cruce).toBeNull();
  });

  it("opciones: sin agrupaciones (sin proyección) no hay selector; «Comprador» solo con compradores en el alcance; cruce=comprador sin ellos cae en «—»", () => {
    expect(opcionesCruce(false, true)).toEqual([]);
    expect(opcionesCruce(true, false)).toEqual(["ninguno", "genero"]);
    expect(opcionesCruce(true, true)).toEqual(["ninguno", "genero", "comprador"]);
    expect(cruceVigente("comprador", opcionesCruce(true, false))).toBe("ninguno");
    expect(cruceVigente("comprador", opcionesCruce(true, true))).toBe("comprador");
    expect(cruceVigente("genero", opcionesCruce(false, false))).toBe("ninguno");
    expect(cruceVigente(null, opcionesCruce(true, true))).toBe("ninguno");
    expect([columnaAgrupacion("ninguno"), columnaAgrupacion("genero"), columnaAgrupacion("comprador")]).toEqual(["Agrupación", "Agrupación › Género", "Agrupación › Comprador"]);
  });

  it("chip: «2 agrupaciones», «2 agrupaciones · 3 géneros», «2 agrupaciones · 2 compradores» (sin «Sin responsable»); con «Mis GM» cuenta solo las visibles", () => {
    expect(textoConteoAgrupaciones(tabla("ninguno").filas, "ninguno")).toBe("2 agrupaciones");
    expect(textoConteoAgrupaciones(tabla("genero").filas, "genero")).toBe("2 agrupaciones · 3 géneros");
    expect(textoConteoAgrupaciones(tabla("comprador").filas, "comprador")).toBe("2 agrupaciones · 2 compradores");
    // «Mis GM» con solo J (Mujer, sin comprador): AG-2 no tiene partes y no sale.
    const soloJ = partes.filter((x) => x.lamina_id === "j");
    const r = tabla("genero", soloJ);
    expect(r.filas.map((f) => f.id)).toEqual([AG.A1]);
    expect(textoConteoAgrupaciones(r.filas, "genero")).toBe("1 agrupación · 1 género");
    expect(textoConteoAgrupaciones(tabla("comprador", soloJ).filas, "comprador")).toBe("1 agrupación · 0 compradores");
  });

  it("filas para la tabla: «Todas» primero (total), cada agrupación con su «% de la venta» y las subfilas con `padre`; claves únicas `${padre}|${sub}`", () => {
    const sin = filasTablaAgrupacion(tabla("ninguno"));
    expect(sin.map((f) => [f.clave, f.nombre, f.nivel ?? null, f.extra ?? null])).toEqual([
      ["a:todas", "Todas las agrupaciones", "total", null],
      [`a:${AG.A1}`, "AG-1", null, "54.5% de la venta"],
      [`a:${AG.A2}`, "AG-2", null, "45.5% de la venta"],
    ]);
    const com = filasTablaAgrupacion(tabla("comprador"));
    const claves = com.map((f) => f.clave);
    expect(new Set(claves).size).toBe(claves.length);
    // Ana bajo AG-1 y bajo AG-2: dos claves distintas.
    const ana = com.filter((f) => f.nombre === "Ana");
    expect(ana.map((f) => f.clave)).toEqual([`a:${AG.A1}|c:${api.responsables[0].id}`, `a:${AG.A2}|c:${api.responsables[0].id}`]);
    for (const f of com.filter((x) => x.nivel === "sub")) expect(f.clave.startsWith(`${f.padre}|`)).toBe(true);
    expect(com.find((f) => f.nivel === "sub" && f.padre === "a:todas")).toBeUndefined();
    expect(com.filter((f) => f.nombre === "Sin responsable").map((f) => f.padre)).toEqual([`a:${AG.A1}`]);
    const gen = filasTablaAgrupacion(tabla("genero"));
    expect(gen.filter((f) => f.padre === `a:${AG.A2}`).map((f) => f.nombre)).toEqual(["Hombre", "Infantil"]);
  });

  it("«% de la venta»: un decimal, «< 0.1%» si es menor y nada si «Todas» no tiene venta", () => {
    expect(textoPctVentaAgrupacion(54.545)).toBe("54.5% de la venta");
    expect(textoPctVentaAgrupacion(0.04)).toBe("< 0.1% de la venta");
    expect(textoPctVentaAgrupacion(0)).toBe("0.0% de la venta");
    expect(textoPctVentaAgrupacion(null)).toBeNull();
  });

  it("nota de reparto (I3): cuenta las líneas del alcance en `reparto_de_grupo`; singular y plural; nada sin ellas", () => {
    const ls = [{ lamina_id: "g" }, { lamina_id: "h" }, { lamina_id: "j" }];
    expect(lineasConRepartoDeGrupo(ls, undefined)).toBe(0);
    expect(lineasConRepartoDeGrupo(ls, [])).toBe(0);
    expect(lineasConRepartoDeGrupo(ls, ["h", "x"])).toBe(1);
    expect(lineasConRepartoDeGrupo(ls.slice(0, 1), ["h"])).toBe(0);
    expect(notaRepartoDeGrupo(0)).toBeNull();
    expect(notaRepartoDeGrupo(1)).toBe(
      "1 línea no tiene venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género, o, sin eso, con su stock y sus llegadas."
    );
    expect(notaRepartoDeGrupo(3)).toMatch(/^3 líneas no tienen venta proyectada por agrupación:/);
  });
});
