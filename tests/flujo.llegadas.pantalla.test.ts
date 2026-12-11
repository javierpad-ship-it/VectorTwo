import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ESTADOS_LLEGADA, ESTADOS_LLEGADA_POSIBLES, type CuadreLlegadasApi, type EstadoLlegada, type LlegadaApi, type TotalesLlegadasApi } from "../src/lib/flujo/tipos-api";
import { urlLlegadas } from "../src/lib/flujo/use-flujo";
import { DetalleFila } from "../src/components/compras/detalle-fila";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { TablaLlegadas } from "../src/components/compras/tabla-llegadas";
import { TotalesGrupo } from "../src/components/compras/totales-grupo";
import { columnasDetalle, columnasTotales, filasMatrizDetalle, filasMatrizTotales } from "../src/components/compras/matriz";
import {
  consultaFlujo,
  esGrupoLlegadas,
  filasDeLista,
  grupoAutomatico,
  grupoLlegadasAbierto,
  leerParametrosFlujo,
  llegadasAlCerrar,
  LLEGADAS_CERRADAS,
  nombreGrupoLlegadas,
  ORDEN_INICIAL,
  PARAMETROS_FLUJO_VACIOS,
  parametrosLlegadasGml,
  totalesPorGrupo,
  type FilaDeLista,
} from "../src/components/compras/vista-flujo";
import {
  agruparPorEstado,
  chipFueraHorizonte,
  chipsEstado,
  columnasOpcionales,
  filtrarLlegadas,
  INCLUIR_VACIO,
  listaIncluir,
  ordenarLlegadasVista,
  ORDEN_LLEGADAS_INICIAL,
  siguienteOrdenLlegadas,
  TEXTO_FILA_DE_OTRO,
  TEXTO_NO_CUADRA,
  TEXTO_SIN_GM,
  textoAlcance,
  textoCabeceraFila,
  textoCuadre,
  textoFechaLlegada,
  textoSinFila,
} from "../src/components/compras/vista-llegadas";
import { filaDenimEjemplo, flujoEjemplo } from "./flujo.fixture";

/** Pantalla de llegadas de Compras › Flujo (ficha 08h §4.5, T3b; decisiones 296 y 297): lógica pura y humo de render. */

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const L = "33333333-3333-4333-8333-333333333333";
const M2 = "44444444-4444-4444-8444-444444444444";
const GML = "55555555-5555-4555-8555-555555555555";
const AGR = "66666666-6666-4666-8666-666666666666";
const AGR2 = "77777777-7777-4777-8777-777777777777";

let n = 0;
function llegada(p: Partial<LlegadaApi> = {}): LlegadaApi {
  n += 1;
  const estado: EstadoLlegada = p.estado ?? "oc_sin_embarque";
  return {
    id: `ll-${n}`,
    compra_id: `c-${n}`,
    numero: `C-${String(n).padStart(6, "0")}`,
    numero_oc: null,
    proveedor: "Proveedor Norte",
    etapa: null,
    linea_id: `l-${n}`,
    entrega_id: `e-${n}`,
    tipo: "especifica",
    marca: "ALFA",
    agrupacion_marca: "RECONOCIDO",
    gml: "HOMBRE · URBANO · ZAPATILLAS",
    equivalencia: null,
    gml_id: GML,
    equivalencia_id: null,
    agrupacion_marca_id: AGR,
    tallas: "centrales",
    llegada_esperada: "2026-11",
    fecha_llegada: "2026-11",
    fecha_llegada_dia: null,
    unidades: 100,
    pendiente: estado === "recibida" || estado === "cancelada" ? 0 : (p.unidades ?? 100),
    firme: !ESTADOS_LLEGADA_POSIBLES.includes(estado) && estado !== "cancelada" && estado !== "desestimada",
    estado,
    embarque: null,
    paquete: null,
    vencida: false,
    fuera_horizonte: false,
    recibida: null,
    ...p,
  };
}

function totalesDe(ll: readonly LlegadaApi[], extra: Partial<TotalesLlegadasApi> = {}): TotalesLlegadasApi {
  const por_estado = Object.fromEntries(ESTADOS_LLEGADA.map((e) => [e, 0])) as Record<EstadoLlegada, number>;
  for (const l of ll) por_estado[l.estado] += l.unidades;
  const dentro = ll.filter((l) => !l.fuera_horizonte);
  const firme_pendiente = dentro.filter((l) => l.firme && l.pendiente > 0).reduce((a, l) => a + l.unidades, 0);
  const recibidas_sin_publicar = dentro.filter((l) => l.recibida?.mes_sin_publicar).reduce((a, l) => a + l.unidades, 0);
  const posibles = dentro.filter((l) => ESTADOS_LLEGADA_POSIBLES.includes(l.estado)).reduce((a, l) => a + l.unidades, 0);
  const por_confirmar = dentro.filter((l) => l.estado === "vencida_por_cerrar").reduce((a, l) => a + l.unidades, 0);
  return {
    por_estado,
    firme_pendiente,
    recibidas_sin_publicar,
    posibles,
    en_camino: firme_pendiente + recibidas_sin_publicar,
    por_confirmar,
    fuera_horizonte: { firmes: 0, posibles: 0 },
    sin_fila: { firmes: 0, posibles: 0, lotes: 0 },
    ...extra,
  };
}

const cuadreDe = (t: TotalesLlegadasApi, cuadra = true): CuadreLlegadasApi => ({ en_camino_totales: t.en_camino, por_confirmar_totales: t.por_confirmar, posibles_totales: t.posibles, cuadra });

describe("Llegadas: orden por columna", () => {
  const a = llegada({ fecha_llegada: "2026-12", estado: "en_transito", numero: "C-000003", proveedor: "Beta", unidades: 50 });
  const b = llegada({ fecha_llegada: "2026-11", estado: "negociacion", numero: "C-000002", proveedor: "Alfa", unidades: 300 });
  const c = llegada({ fecha_llegada: "2026-11", estado: "oc_sin_embarque", numero: "C-000001", proveedor: "Gamma", unidades: 120, embarque: { id: "e1", codigo: "261101", estado: "planificado" } });

  it("por defecto, fecha de llegada ascendente y, a igual mes, el orden del recorrido (borrador antes que OC emitida)", () => {
    expect(ORDEN_LLEGADAS_INICIAL).toEqual({ clave: "fecha", dir: "asc" });
    expect(ordenarLlegadasVista([a, c, b], ORDEN_LLEGADAS_INICIAL).map((x) => x.id)).toEqual([b.id, c.id, a.id]);
  });

  it("cada columna ordena al tocarla: primero ascendente y después descendente; el desempate es siempre el de por defecto", () => {
    let o = siguienteOrdenLlegadas(ORDEN_LLEGADAS_INICIAL, "unidades");
    expect(o).toEqual({ clave: "unidades", dir: "asc" });
    expect(ordenarLlegadasVista([a, b, c], o).map((x) => x.unidades)).toEqual([50, 120, 300]);
    o = siguienteOrdenLlegadas(o, "unidades");
    expect(o.dir).toBe("desc");
    expect(ordenarLlegadasVista([a, b, c], o).map((x) => x.unidades)).toEqual([300, 120, 50]);
    expect(ordenarLlegadasVista([a, b, c], { clave: "proveedor", dir: "asc" }).map((x) => x.proveedor)).toEqual(["Alfa", "Beta", "Gamma"]);
    expect(ordenarLlegadasVista([a, b, c], { clave: "estado", dir: "asc" }).map((x) => x.estado)).toEqual(["negociacion", "oc_sin_embarque", "en_transito"]);
    // Sin embarque va al final en ascendente.
    expect(ordenarLlegadasVista([a, b, c], { clave: "embarque", dir: "asc" })[0].id).toBe(c.id);
    const iguales = [llegada({ numero: "C-000009", unidades: 10 }), llegada({ numero: "C-000008", unidades: 10 })];
    expect(ordenarLlegadasVista(iguales, { clave: "unidades", dir: "desc" }).map((x) => x.numero)).toEqual(["C-000008", "C-000009"]);
  });

  it("la fecha muestra el día cuando se conoce y lo ordena dentro del mes", () => {
    expect(textoFechaLlegada({ fecha_llegada: "2026-11", fecha_llegada_dia: "2026-11-15" })).toBe("15-nov-26");
    expect(textoFechaLlegada({ fecha_llegada: "2026-11", fecha_llegada_dia: null })).not.toMatch(/^\d/);
    const x = llegada({ fecha_llegada: "2026-11", fecha_llegada_dia: "2026-11-20" });
    const y = llegada({ fecha_llegada: "2026-11", fecha_llegada_dia: "2026-11-03" });
    expect(ordenarLlegadasVista([x, y], ORDEN_LLEGADAS_INICIAL).map((z) => z.id)).toEqual([y.id, x.id]);
  });
});

describe("Llegadas: chips por estado, fuera del horizonte y sin fila", () => {
  const ll = [
    llegada({ estado: "negociacion", unidades: 800 }),
    llegada({ estado: "oc_sin_embarque", unidades: 300 }),
    llegada({ estado: "en_transito", unidades: 200 }),
    llegada({ estado: "vencida_por_cerrar", unidades: 40, vencida: true }),
    llegada({ estado: "oc_sin_embarque", unidades: 70, fuera_horizonte: true }),
  ];
  const t = totalesDe(ll, { fuera_horizonte: { firmes: 70, posibles: 0 } });

  it("un solo chip para lo posible («Posibles (sin OC)», 08j), después un chip por estado firme en el orden del recorrido", () => {
    const chips = chipsEstado(ll, "todas");
    expect(chips.map((c) => c.id)).toEqual(["posibles", "oc_sin_embarque", "en_transito", "vencida_por_cerrar"]);
    expect(chips.filter((c) => c.etiqueta === "Borrador")).toEqual([]);
    expect(chips[0]).toMatchObject({ etiqueta: "Posibles (sin OC)", posible: true, unidades: 800 });
    expect(chips[1]).toMatchObject({ etiqueta: "OC emitida · sin embarque", posible: false, unidades: 370 });
    // El elegido sigue visible aunque haya quedado en cero.
    expect(chipsEstado(ll, "cancelada").map((c) => c.id)).toContain("cancelada");
    expect(chipsEstado([llegada()], "todas").map((c) => c.id)).not.toContain("posibles");
  });

  it("el número de cada chip es la suma de las filas que filtra, también con un borrador posterior al horizonte", () => {
    const tarde = llegada({ estado: "negociacion", unidades: 250, fecha_llegada: "2027-12", llegada_esperada: "2027-12", fuera_horizonte: true });
    const todas = [...ll, tarde];
    const chips = chipsEstado(todas, "todas");
    for (const c of chips) expect(c.unidades, c.id).toBe(filtrarLlegadas(todas, c.id).reduce((a, l) => a + l.unidades, 0));
    expect(chips.find((c) => c.id === "posibles")?.unidades).toBe(1050);
    const fuera = chipFueraHorizonte(todas, "todas");
    expect(fuera?.unidades).toBe(320);
    expect(fuera?.unidades).toBe(filtrarLlegadas(todas, "fuera_horizonte").reduce((a, l) => a + l.unidades, 0));
    // El cuadre usa solo lo de dentro y lo dice.
    const tt = totalesDe(todas, { fuera_horizonte: { firmes: 70, posibles: 250 } });
    expect(tt.posibles).toBe(800);
    expect(textoCuadre(tt, cuadreDe(tt)).texto).toContain("El cuadre usa solo lo de dentro del horizonte: 320 u de fuera del horizonte no entran");
  });

  it("los chips filtran: un estado, los posibles o los de fuera del horizonte", () => {
    expect(filtrarLlegadas(ll, "todas")).toHaveLength(5);
    expect(filtrarLlegadas(ll, "oc_sin_embarque")).toHaveLength(2);
    expect(filtrarLlegadas(ll, "posibles").map((l) => l.estado)).toEqual(["negociacion"]);
    expect(filtrarLlegadas(ll, "fuera_horizonte").map((l) => l.unidades)).toEqual([70]);
  });

  it("«Fuera del horizonte» es un chip aparte solo si hay algo fuera", () => {
    expect(chipFueraHorizonte(ll, "todas")).toMatchObject({ etiqueta: "Fuera del horizonte", unidades: 70 });
    expect(chipFueraHorizonte([llegada()], "todas")).toBeNull();
  });

  it("«Sin fila» avisa los lotes cuya marca no tiene agrupación, fuera del cuadre", () => {
    expect(textoSinFila(t)).toBeNull();
    const s = textoSinFila({ sin_fila: { firmes: 120, posibles: 30, lotes: 2 } });
    expect(s).toContain("Sin fila: 120 u firmes y 30 u posibles de 2 lotes");
    expect(s).toContain("No entran en el cuadre");
  });

  it("agrupar por estado: subtotales en el orden del recorrido", () => {
    const g = agruparPorEstado(ordenarLlegadasVista(ll, ORDEN_LLEGADAS_INICIAL));
    expect(g.map((x) => [x.estado, x.unidades])).toEqual([
      ["negociacion", 800],
      ["oc_sin_embarque", 370],
      ["en_transito", 200],
      ["vencida_por_cerrar", 40],
    ]);
    expect(g[0].posible).toBe(true);
  });

  it("Agrupación y GML aparecen solo si el grupo trae más de una", () => {
    expect(columnasOpcionales(ll)).toEqual({ agrupacion: false, gml: false });
    expect(columnasOpcionales([...ll, llegada({ agrupacion_marca_id: AGR2 })])).toEqual({ agrupacion: true, gml: false });
    expect(columnasOpcionales([...ll, llegada({ gml_id: M2 })])).toEqual({ agrupacion: false, gml: true });
  });

  it("los chips apagados se piden a la API con `incluir`", () => {
    expect(listaIncluir(INCLUIR_VACIO)).toEqual([]);
    // 08h: el chip «Desestimadas y canceladas» pide las dos.
    expect(listaIncluir({ canceladas: true, recibidas: true })).toEqual(["desestimadas", "canceladas", "recibidas"]);
    expect(listaIncluir({ canceladas: true, recibidas: false })).toEqual(["desestimadas", "canceladas"]);
    expect(urlLlegadas({ fila: { gml_id: GML, equivalencia_id: null, agrupacion_marca_id: AGR }, incluir: ["canceladas"] })).toBe(`/api/flujo/llegadas?agrupacion_marca_id=${AGR}&gml_id=${GML}&incluir=canceladas`);
    const u = urlLlegadas({ filtros: { genero_id: G, mio: true }, grupo: `mundo:${G}|${M}` });
    expect(u).toContain(`genero_id=${G}`);
    expect(u).toContain("mio=1");
    expect(decodeURIComponent(u)).toContain(`grupo=mundo:${G}|${M}`);
    expect(u).not.toContain("incluir");
  });
});

describe("Llegadas: cuadre y cabecera", () => {
  it("la línea de cuadre lleva las cifras de los totales", () => {
    const ll = [llegada({ unidades: 318 }), llegada({ estado: "recibida", unidades: 18, recibida: { periodo: "2026-10", cerrada: false, mes_sin_publicar: true } })];
    const t = totalesDe(ll);
    const c = textoCuadre({ ...t, por_confirmar: 40 }, { ...cuadreDe(t), por_confirmar_totales: 40 });
    expect(c.cuadra).toBe(true);
    expect(c.texto).toBe("En camino 336 u = firmes por llegar 318 + recibidas en mes sin publicar 18 · Por confirmar 40 u = vencidas por cerrar 40");
  });

  it("si no cuadra, el aviso en vez de las cifras", () => {
    const t = totalesDe([llegada()]);
    expect(textoCuadre(t, cuadreDe(t, false))).toEqual({ cuadra: false, texto: TEXTO_NO_CUADRA });
    expect(TEXTO_NO_CUADRA).toBe("Las llegadas no cuadran con los totales: recarga");
  });

  it("cabecera de la fila: firme por recibir y posibles (sin OC), un texto que vale en los dos modos (08j)", () => {
    expect(textoCabeceraFila({ firme_pendiente: 1200, posibles: 800 })).toMatch(/^Firme por recibir: 1.200 u · Posibles \(sin OC\): 800 u$/);
  });
});

describe("Llegadas: textos por rol (decisión 297)", () => {
  it("quien ve todo no lleva texto; el comprador ve «Solo tus GM: 3 de 4 filas»; sin GM, el aviso para pedirlos", () => {
    expect(textoAlcance({ filas_incluidas: 4, filas_ocultas: 0, sin_gm: false })).toBeNull();
    expect(textoAlcance({ filas_incluidas: 3, filas_ocultas: 1, sin_gm: false })).toBe("Solo tus GM: 3 de 4 filas");
    expect(textoAlcance({ filas_incluidas: 0, filas_ocultas: 5, sin_gm: true })).toBe(TEXTO_SIN_GM);
    expect(TEXTO_SIN_GM).toBe("No tienes GM asignados: pide a un planner que te asigne combinaciones");
  });

  it("en el detalle de una fila que no es suya, la tabla lo dice y la matriz se sigue viendo", () => {
    const d = filaDenimEjemplo();
    d.llegadas = [];
    d.llegadas_ocultas = true;
    const h = renderToStaticMarkup(createElement(DetalleFila, { detalle: d, parametros: { imi_min: 4, imi_max: 8 }, historia: 3, onHistoria: () => {} }));
    expect(h).toContain(TEXTO_FILA_DE_OTRO);
    expect(h).toContain("Flujo mensual de");
    expect(h).not.toContain("Firme por recibir");
  });
});

describe("Llegadas: apertura de la sección (decisión 296)", () => {
  const fila = (g: string, m: string, l: string, genero: string, mundo: string, linea: string): FilaDeLista => {
    const base = flujoEjemplo().filas[0];
    return { clave: `${g}|${m}|${l}|${Math.random()}`, fila: base, genero, mundo, linea, generoId: g, mundoId: m, lineaId: l, equivalencia: null, agrupacion: "X", ruta: `${genero} · ${mundo} · ${linea}` };
  };
  const zap = [fila(G, M, L, "HOMBRE", "URBANO", "ZAPATILLAS"), fila(G, M, L, "HOMBRE", "URBANO", "ZAPATILLAS")];
  const hombre = [...zap, fila(G, M2, L, "HOMBRE", "FORMAL", "ZAPATILLAS")];

  it("se abre sola cuando los filtros dejan un único GML, género · mundo o género", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, genero: G, mundo: M, linea: L };
    expect(grupoAutomatico(p, zap)).toEqual({ grupo: `linea:${G}|${M}|${L}`, nombre: "HOMBRE · URBANO · ZAPATILLAS" });
    expect(grupoAutomatico({ ...p, linea: null }, [...zap, fila(G, M, M2, "HOMBRE", "URBANO", "POLO")])).toEqual({ grupo: `mundo:${G}|${M}`, nombre: "HOMBRE · URBANO" });
    expect(grupoAutomatico({ ...p, mundo: null, linea: null }, hombre)).toEqual({ grupo: `genero:${G}`, nombre: "HOMBRE" });
  });

  it("decisión 297 (ficha 16 §4.4): para el comprador no se abre sola si ninguna fila es de sus GM; con una suya, sí", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, genero: G, mundo: M, linea: L };
    const conMia = (f: FilaDeLista, mia: boolean): FilaDeLista => ({ ...f, fila: { ...f.fila, mia } });
    const ajenas = zap.map((f) => conMia(f, false));
    // Comprador sin GM o con la línea de otro responsable: la sección queda cerrada (y «Cerrar» no tiene nada que dejar cerrado).
    expect(grupoAutomatico(p, ajenas, true)).toBeNull();
    expect(grupoLlegadasAbierto({ ...p, llegadas: null }, ajenas, true)).toBeNull();
    expect(llegadasAlCerrar(p, ajenas, true)).toBeNull();
    // Quien ve todas (planner, gerente, admin) la sigue viendo abrirse sola.
    expect(grupoAutomatico(p, ajenas, false)).toEqual({ grupo: `linea:${G}|${M}|${L}`, nombre: "HOMBRE · URBANO · ZAPATILLAS" });
    // Comprador con una fila suya en el grupo: se abre sola (el servidor le muestra solo las suyas).
    expect(grupoAutomatico(p, [conMia(zap[0], true), ajenas[1]], true)).toEqual({ grupo: `linea:${G}|${M}|${L}`, nombre: "HOMBRE · URBANO · ZAPATILLAS" });
    // Elegida a mano en los totales (`?llegadas=`), se abre igual: el servidor dice por qué no hay llegadas.
    const grupo = `linea:${G}|${M}|${L}`;
    expect(grupoLlegadasAbierto({ ...p, llegadas: grupo }, ajenas, true)).toEqual({ grupo, nombre: "HOMBRE · URBANO · ZAPATILLAS" });
  });

  it("no se abre sola sin filtro de árbol, sin filas o con varios géneros", () => {
    expect(grupoAutomatico(PARAMETROS_FLUJO_VACIOS, zap)).toBeNull();
    expect(grupoAutomatico({ ...PARAMETROS_FLUJO_VACIOS, genero: G }, [])).toBeNull();
    expect(grupoAutomatico({ ...PARAMETROS_FLUJO_VACIOS, linea: L }, [...zap, fila(M2, M, L, "MUJER", "URBANO", "ZAPATILLAS")])).toBeNull();
  });

  it("el grupo elegido va en la URL como `?llegadas=` y manda sobre el automático; «Cerrar» lo quita o la deja cerrada", () => {
    const grupo = `mundo:${G}|${M2}`;
    const p = leerParametrosFlujo((k) => new URLSearchParams(`genero=${G}&llegadas=${encodeURIComponent(grupo)}`).get(k));
    expect(p.llegadas).toBe(grupo);
    expect(leerParametrosFlujo((k) => new URLSearchParams(consultaFlujo(p)).get(k))).toEqual(p);
    expect(grupoLlegadasAbierto(p, hombre)).toEqual({ grupo, nombre: "HOMBRE · FORMAL" });
    // Con filtros que la abrirían sola, «Cerrar» la deja cerrada a mano; sin ellos, solo quita el grupo.
    expect(llegadasAlCerrar(p, hombre)).toBe(LLEGADAS_CERRADAS);
    expect(grupoLlegadasAbierto({ ...p, llegadas: LLEGADAS_CERRADAS }, hombre)).toBeNull();
    expect(llegadasAlCerrar(PARAMETROS_FLUJO_VACIOS, hombre)).toBeNull();
    // Basura en la URL: se ignora.
    expect(leerParametrosFlujo((k) => new URLSearchParams("llegadas=genero:x").get(k)).llegadas).toBeNull();
    expect(leerParametrosFlujo((k) => new URLSearchParams(`pestana=conciliacion&llegadas=genero:${G}`).get(k)).llegadas).toBeNull();
  });

  it("el grupo de llegadas tiene la misma forma que valida el servidor", () => {
    for (const ok of [`genero:${G}`, `mundo:${G}|${M}`, `linea:${L}`, `linea:${G}|${M}|${L}`]) expect(esGrupoLlegadas(ok), ok).toBe(true);
    for (const malo of ["genero:", `mundo:${G}`, `linea:${G}|${M}`, `otro:${G}`, "genero:no-uuid"]) expect(esGrupoLlegadas(malo), malo).toBe(false);
    expect(nombreGrupoLlegadas(`genero:${M2}`, hombre)).toBe("el grupo elegido");
  });

  it("los totales «Por línea» son por GML y cada grupo lleva su clave de llegadas y sus posibles", () => {
    const conPosibles = hombre.map((f, i) => ({ ...f, fila: { ...f.fila, resumen: { ...f.fila.resumen, posibles: i === 0 ? 80 : undefined } } }));
    const lineas = totalesPorGrupo(conPosibles, "linea");
    // La misma línea del árbol (ZAPATILLAS) en dos mundos son dos GML.
    expect(lineas).toHaveLength(2);
    expect(lineas.map((g) => g.grupoLlegadas).sort()).toEqual([`linea:${G}|${M2}|${L}`, `linea:${G}|${M}|${L}`].sort());
    expect(totalesPorGrupo(conPosibles, "genero")[0]).toMatchObject({ grupoLlegadas: `genero:${G}`, posibles: 80 });
    expect(totalesPorGrupo(conPosibles, "mundo").map((g) => g.grupoLlegadas)).toContain(`mundo:${G}|${M}`);
  });

  it("«Ver las llegadas del GML» filtra la lista a su GML (todas sus agrupaciones) y abre su sección", () => {
    const nodos = [{ generoId: G, genero: "HOMBRE", mundoId: M, mundo: "URBANO", lineaId: L, linea: "ZAPATILLAS" }];
    const base = { ...PARAMETROS_FLUJO_VACIOS, agrupacion: AGR, fila: { gml_id: GML, equivalencia_id: null, agrupacion_marca_id: AGR } };
    const d = { gml_id: GML, genero: "HOMBRE", mundo: "URBANO", linea: "ZAPATILLAS" };
    expect(parametrosLlegadasGml(base, d, nodos)).toMatchObject({ fila: null, genero: G, mundo: M, linea: L, agrupacion: null, llegadas: `linea:${G}|${M}|${L}` });
    expect(parametrosLlegadasGml(base, d, [])).toMatchObject({ fila: null, agrupacion: AGR, llegadas: `linea:${GML}` });
  });
});

describe("Llegadas: humo de render", () => {
  const ll = [
    llegada({ estado: "negociacion", unidades: 800, marca: "BETA" }),
    llegada({ estado: "en_transito", unidades: 200, numero_oc: "OC-77", embarque: { id: "e-9", codigo: "261105", estado: "en_transito" }, paquete: { id: "p-1", codigo: "261105-A" } }),
    llegada({ estado: "vencida_por_cerrar", unidades: 40, vencida: true, tipo: "barrer_marca" }),
  ];
  const t = totalesDe(ll);
  const props = { datos: { llegadas: ll, totales: t, cuadre: cuadreDe(t) }, incluir: INCLUIR_VACIO, onIncluir: () => {}, etiqueta: "Llegadas" };

  it("la tabla trae las columnas, los chips, el cuadre, los enlaces a la compra y al embarque y las tarjetas del celular", () => {
    const h = renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "grupo" }));
    for (const x of ["Marca", "Proveedor", "Fecha de llegada", "Estado", "Unidades", "Compra", "Embarque / paquete", "Negociación", "posible", "Posibles (sin OC)", "Desestimadas y canceladas", "Recibidas", "En camino", "vencida", "OC OC-77", "Embarque 261105", "P 261105-A", "Lote de una marca"]) expect(h, x).toContain(x);
    expect(h).toContain("/compras/registro?compra=");
    expect(h).toContain("/compras/agrupadores?embarque=e-9");
    expect(h).toContain("md:hidden");
    expect(h).not.toContain(">Agrupación<");
    expect(h).not.toContain("Agrupar por estado");
  });

  it("la de una fila ofrece agrupar por estado y sus tarjetas del celular traen el pendiente; sin cuadre, el aviso", () => {
    const h = renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "fila", agrupable: true, datos: { ...props.datos, cuadre: cuadreDe(t, false) } }));
    expect(h).toContain("Agrupar por estado");
    expect(h).toContain("pendiente 200 u");
    expect(renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "grupo" }))).not.toContain("pendiente 200 u");
    expect(h).toContain(TEXTO_NO_CUADRA);
  });

  it("vacía: el texto de la fila o del grupo", () => {
    const vacio = totalesDe([]);
    expect(renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "fila", datos: { llegadas: [], totales: vacio, cuadre: cuadreDe(vacio) } }))).toContain("Ninguna compra espera llegadas en esta fila.");
    expect(renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "grupo", datos: { llegadas: [], totales: vacio, cuadre: cuadreDe(vacio) } }))).toContain("Ninguna compra espera llegadas en este grupo.");
  });

  it("muestra 50 llegadas y «Mostrar más»", () => {
    const muchas = Array.from({ length: 60 }, () => llegada());
    const tt = totalesDe(muchas);
    const h = renderToStaticMarkup(createElement(TablaLlegadas, { ...props, contexto: "grupo", datos: { llegadas: muchas, totales: tt, cuadre: cuadreDe(tt) } }));
    expect(h).toContain("Mostrar más (10 restantes)");
  });

  it("columna «Posibles» en gris con su ayuda según el modo (08j), en la lista de filas y en los totales; los totales abren las llegadas con un clic", () => {
    const flujo = flujoEjemplo();
    const filas = filasDeLista(flujo.filas, flujo.catalogo);
    const lista = renderToStaticMarkup(createElement(ListaFilas, { filas, parametros: { imi_min: 4, imi_max: 8, meses_tarjeta: 6 }, orden: ORDEN_INICIAL, onOrdenar: () => {}, enlace: () => "#" }));
    expect(lista).toContain("Posibles");
    expect(lista).toContain("compras antes de la OC: suman al stock y al IMI, no a «En camino»");
    // UX 7 (§3.4.2): el encabezado es el disparador de la `Ayuda` de la columna (sin `title` ni `sr-only`) y su recuadro lleva la definición.
    expect(lista).toMatch(/<button [^>]*popoverTarget="[^"]*"[^>]*><span class="text-tinta-suave">Posibles<\/span><\/button><div [^>]*popover="auto"[^>]*><p class="font-medium">Posibles<\/p><div class="mt-1">compras antes de la OC: suman al stock y al IMI, no a «En camino»<\/div><\/div>/);
    expect(lista).not.toContain('title="Posibles: ');
    const apagada = renderToStaticMarkup(createElement(ListaFilas, { filas, parametros: { imi_min: 4, imi_max: 8, meses_tarjeta: 6 }, orden: ORDEN_INICIAL, onOrdenar: () => {}, enlace: () => "#", incluyeSinOc: false }));
    expect(apagada).toContain("compras antes de la OC: no suman al stock ni al IMI");
    const tot = renderToStaticMarkup(createElement(TotalesGrupo, { filas, rango: { imi_min: 4, imi_max: 8 }, meses: 6, onElegir: () => {} }));
    expect(tot).toContain("compras antes de la OC: suman al stock y al IMI, no a «En camino»");
    expect(renderToStaticMarkup(createElement(TotalesGrupo, { filas, rango: { imi_min: 4, imi_max: 8 }, meses: 6, onElegir: () => {}, incluyeSinOc: false }))).toContain("compras antes de la OC: no suman al stock ni al IMI");
    expect(tot).toContain("Ver las llegadas de");
  });

  it("la matriz de la fila lleva la fila de posibles (gris con el interruptor apagado, normal encendido); la de los totales, solo si hay posibles", () => {
    const d = { ...filaDenimEjemplo(), incluye_sin_oc: false };
    d.posibles_por_mes = d.posibles_por_mes.map((p, i) => ({ ...p, unidades: i === 1 ? 800 : 0 }));
    const columnas = columnasDetalle(d, 3);
    const filas = filasMatrizDetalle(d, columnas, { imiMin: 4, imiMax: 8 });
    const claves = filas.map((f) => f.clave);
    expect(claves.indexOf("posibles")).toBe(claves.indexOf("entregas") + 1);
    const fila = filas.find((f) => f.clave === "posibles");
    expect(fila?.etiqueta).toContain("Llegadas posibles (sin OC)");
    expect(fila?.celdas.some((c) => c.texto === "800" && c.tono === "suave")).toBe(true);
    // 08j: encendido, la fila se llama «Posibles (sin OC) · suman al stock y al IMI» y va en tono normal.
    const encendida = filasMatrizDetalle({ ...d, incluye_sin_oc: true }, columnas, { imiMin: 4, imiMax: 8 }).find((f) => f.clave === "posibles");
    expect(encendida?.etiqueta).toBe("Posibles (sin OC) · suman al stock y al IMI");
    expect(encendida?.celdas.some((c) => c.texto === "800" && c.tono === undefined)).toBe(true);
    // El stock no cambia con los posibles.
    const sin = filasMatrizDetalle(filaDenimEjemplo(), columnas, { imiMin: 4, imiMax: 8 });
    expect(filas.find((f) => f.clave === "stock")?.celdas).toEqual(sin.find((f) => f.clave === "stock")?.celdas);

    const flujo = flujoEjemplo();
    const cols = columnasTotales(flujo.datos.periodos);
    expect(filasMatrizTotales(flujo.totales, cols, { imiMin: 4, imiMax: 8 }).map((f) => f.clave)).not.toContain("posibles");
    const conPosibles = { ...flujo.totales, posibles: flujo.datos.periodos.map((_, i) => (i === 2 ? 50 : 0)) };
    expect(filasMatrizTotales(conPosibles, cols, { imiMin: 4, imiMax: 8 }).map((f) => f.clave)).toEqual(["senal", "demanda", "ingresos", "posibles", "stock", "imi", "saldo", "exceso"]);
  });
});
