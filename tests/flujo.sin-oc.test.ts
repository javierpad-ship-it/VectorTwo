import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CompraRegistro, EntregaRegistro, LineaRegistro } from "@/lib/compras/tipos";
import { aFilaDetalleApi, aSerieFlujoApi, aTotalesApi, calcularFlujo, resumenTarjeta, type FilaCalculada, type RegistrosCompras, type ResultadoFlujo } from "@/lib/flujo/modelo";
import { flujoQuerySchema, filaQuerySchema } from "@/lib/flujo/esquemas";
import { VERSION_METODO_FLUJO } from "@/lib/flujo/tipos";
import { hojaFiltrosFlujo, hojaFlujo, MAGNITUD_INGRESOS, MAGNITUD_POSIBLES } from "@/lib/flujo/excel";
import type { FlujoApi, LlegadasApi, ConciliacionApi } from "@/lib/flujo/tipos-api";
import { aFlujo, aHuecos, deFlujo, deHuecos, quitarFiltros } from "@/components/compras/filtros-compartidos";
import { consultaFlujo, filtrosFlujo, leerParametrosFlujo, PARAMETROS_FLUJO_VACIOS } from "@/components/compras/vista-flujo";
import { columnasDesdeK, filasMatrizResto, filasMatrizSubflujo, LARGO_ETIQUETA_CORTA, type FilaMatriz } from "@/components/compras/matriz";
import { aporteAlHueco, aporteConPosibles, hrefComprar, leerContextoHueco, referenciaHueco } from "@/components/compras/vista-hueco-compra";
import { REGLA_JH, claveCamisaLarga, claveDenim, cerradaDeFila, DEMANDA_CASO1, entrada, mapaDeStock, participaciones, stockMes, unirCompras } from "./flujo.soporte";
import { AGR_M8, EQ, K_PRIMA, MARCA_M8, NODO_M8, type RegistrosCompra } from "./compras.fixture";
import { catalogoHueco, contextoDenim, detalleHueco } from "./compras.hueco-compra.fixture";
import { flujoEjemplo } from "./flujo.fixture";

// La base y las fuentes falsas, como en `compras.handlers.test.ts` (P-7 a P-10 corren con el servicio REAL).
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso: cliente } = await import("./compras.fake-db");
  return { supabaseAdmin: () => cliente() };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }) };
});
vi.mock("@/lib/intercompany/servicio", async (original) => {
  const real = await original<typeof import("@/lib/intercompany/servicio")>();
  const falso = await import("./compras.fake-db");
  return {
    ...real,
    leerVigentes: async () => {
      falso.escenario.lecturas.reglas += 1;
      return { data: { reglas: [], marcas: [] }, respuesta: null };
    },
  };
});
vi.mock("@/lib/marcas/gml/estado", async () => {
  const falso = await import("./compras.fake-db");
  return {
    cargarEstadoGml: async () => {
      falso.escenario.lecturas.configuracion += 1;
      return { error: null, ...falso.estadoGmlFalso() };
    },
  };
});
vi.mock("@/lib/arbol/consultas", async (original) => {
  const real = await original<typeof import("@/lib/arbol/consultas")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerEquivalencias: async () => ({ data: falso.equivalenciasDelEscenario(), error: null }) };
});
vi.mock("@/lib/responsables/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return {
    leerAsignaciones: async () => ({ data: falso.escenario.asignaciones.map((a, i) => ({ id: `asig-${i}`, ...a })), error: null }),
    leerPerfiles: async () => ({ data: Object.values(falso.PERFILES).map((p) => ({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, activo: true })), error: null }),
  };
});
vi.mock("@/lib/tiendas/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return { leerTiendas: async () => ({ data: falso.tiendasFalsas(), error: null }) };
});
vi.mock("@/lib/proyeccion/contexto", async () => ({
  cargarContextoCalculo: async () => ({ data: { nodos: [], vigentes: [], agrupaciones: [], periodosClase: [], factores: [], hastaDefecto: "2026-09" }, respuesta: null }),
}));

import { GET as flujoGet } from "@/app/api/flujo/route";
import { GET as filaGet } from "@/app/api/flujo/fila/route";
import { GET as huecosGet } from "@/app/api/flujo/huecos/route";
import { GET as llegadasGet } from "@/app/api/flujo/llegadas/route";
import { GET as conciliacionGet } from "@/app/api/flujo/conciliacion/route";
import { contadores, reiniciarCaches } from "@/lib/flujo/cache";
import { excedeTopeDeLineas, type LineaHipotetica } from "@/lib/flujo/servicio";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { reiniciarEscenario, sembrar } from "./compras.fake-db";

/**
 * Ficha 08j («Las compras sin OC suman en el flujo», decisiones 468 a 474), pruebas P-1 a P-13. Casos sintéticos (marcas ALFA y JOHN
 * HOLDEN, proveedores y números inventados), con los mismos ayudantes que `flujo.llegadas.test.ts`. `k' = 2026-09`; horizonte `2026-10 … 2027-12`.
 */

const id = (g: string, n: number) => `${g}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// ─── Constructores ───

const compra = (n: number, estado: CompraRegistro["estado"], extra: Partial<CompraRegistro> = {}): CompraRegistro => ({
  id: id("4", 500 + n),
  numero: `C-${String(500 + n).padStart(6, "0")}`,
  proveedor_id: id("5", 1),
  proveedor_nombre: "Proveedor Norte",
  origen: "comprador",
  estado,
  fecha_compra: "2026-09-20",
  moneda: "PEN",
  cancelada_at: null,
  revision: 1,
  numero_oc: estado === "borrador" ? null : `OC-${n}`,
  ...extra,
});

const linea = (n: number, unidades: number, extra: Partial<LineaRegistro> = {}): LineaRegistro => ({
  id: id("3", 500 + n),
  compra_id: id("4", 500 + n),
  tipo: "especifica",
  genero_mundo_linea_id: NODO_M8.urbano,
  equivalencia_id: null,
  marca_id: MARCA_M8.alfa,
  agrupacion_marca_id: null,
  tallas: "ambas",
  unidades,
  unidades_recibidas: 0,
  unidades_canceladas: 0,
  costo_unitario: 10,
  destino: "cd",
  tienda_id: null,
  alcance: {},
  activo: true,
  ...extra,
});

const entregaDe = (n: number, periodo: string, unidades: number): EntregaRegistro => ({ id: id("e", 500 + n), linea_id: id("3", 500 + n), periodo, unidades, origen: "manual" });

type Partes = RegistrosCompra;
const parte = (c: CompraRegistro, l: LineaRegistro, e: EntregaRegistro[]): Partes => ({ compras: [c], lineas: [l], entregas: e, repartos: [], recepciones: [] });

/** Una compra firme de 100 u en mar-2027 (para que «En camino» no sea cero). */
const FIRME = parte(compra(1, "confirmada"), linea(1, 100), [entregaDe(1, "2027-03", 100)]);
/** El borrador del caso: 300 u en `k'+2` (nov-2026), en etapa propuesta. */
const borrador = (periodo = "2026-11", extra: Partial<CompraRegistro> = {}) =>
  parte(compra(2, "borrador", { etapa: "propuesta", ...extra }), linea(2, 300), [entregaDe(2, periodo, 300)]);

const DENIM = { gml: NODO_M8.urbano, agr: AGR_M8.reconocido };
/** Stock de `k'` = 200 (CD 100 + tiendas 100) con demanda 150: S_oct = 50 y S_nov = −100 (quiebre en `k'+2`). */
const STOCK_CORTO = () => mapaDeStock(stockMes(K_PRIMA, [{ ...DENIM, cd: 100, tiendas: 100, venta: 150 }]));
const CERRADA = () => ({ filas: cerradaDeFila({ ...DENIM, demanda: DEMANDA_CASO1 }), version_metodo: 5, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } });

function calcular(compras: RegistrosCompras, incluyeSinOc: boolean): ResultadoFlujo {
  return calcularFlujo(entrada({ incluye_sin_oc: incluyeSinOc, compras, cerrada: CERRADA(), stock: STOCK_CORTO() }));
}
const filaDe = (res: ResultadoFlujo, clave: string): FilaCalculada => {
  const f = res.filas.find((x) => x.clave === clave);
  if (!f) throw new Error(`falta la fila ${clave}`);
  return f;
};
const suma = (xs: readonly number[]) => xs.reduce((a, x) => a + x, 0);
const meses = (f: FilaCalculada) => f.proyeccion.meses;
const enCamino = (f: FilaCalculada) => resumenTarjeta(f, 6).resumen.en_camino ?? 0;

// ─── P-1 a P-6: la aritmética ───

describe("P-1 (reemplaza a R-20): con el interruptor encendido, un borrador suma al stock desde su mes", () => {
  const sin = calcular(unirCompras(FIRME), true);
  const con = calcular(unirCompras(FIRME, borrador()), true);
  const a = filaDe(sin, claveDenim);
  const b = filaDe(con, claveDenim);
  const i = 1; // k'+2 = nov-2026 (índice 0 = k'+1)

  it("S_m sube 300 desde k'+2 (antes, igual) y la señal de k'+2 deja de ser quiebre", () => {
    expect(meses(a)[i].periodo).toBe("2026-11");
    expect(meses(a)[i].senal).toBe("quiebre");
    expect(meses(b)[i].senal).not.toBe("quiebre");
    meses(a).forEach((m, j) => expect(meses(b)[j].stock - m.stock, m.periodo).toBeCloseTo(j < i ? 0 : 300, 6));
  });

  it("cambian el IMI y el saldo (Σ C_m baja); X_m no baja; lo mismo en los totales", () => {
    expect(meses(b)[i].imi).not.toBe(meses(a)[i].imi);
    expect(suma(meses(b).map((m) => m.saldo))).toBeLessThan(suma(meses(a).map((m) => m.saldo)));
    meses(a).forEach((m, j) => expect(meses(b)[j].exceso).toBeGreaterThanOrEqual(m.exceso));
    sin.totales.stock.forEach((s, j) => expect(con.totales.stock[j] - s).toBeCloseTo(j <= i ? 0 : 300, 6)); // totales: índice 0 = k'
    expect(suma(con.totales.saldo)).toBeLessThan(suma(sin.totales.saldo));
    expect(con.totales.senal[i + 1]).not.toBe("quiebre");
    expect(sin.totales.senal[i + 1]).toBe("quiebre");
  });

  it("NO cambian ingresos, «En camino», «Por confirmar» ni entregas; `posibles_por_mes[k'+2]` = 300 y el mes lo separa en `posibles`", () => {
    expect(meses(b).map((m) => m.ingresos)).toEqual(meses(a).map((m) => m.ingresos));
    expect(con.totales.ingresos).toEqual(sin.totales.ingresos);
    expect(enCamino(b)).toBe(enCamino(a));
    expect(enCamino(b)).toBe(100);
    expect(b.por_confirmar).toBe(a.por_confirmar);
    expect(con.por_confirmar).toEqual(sin.por_confirmar);
    expect(b.entregas).toEqual(a.entregas);
    expect(b.posibles_por_mes[i]).toBe(300);
    expect(meses(b)[i].posibles).toBe(300);
    expect(meses(a)[i].posibles).toBe(0);
    expect(con.incluye_sin_oc).toBe(true);
  });
});

describe("P-2: con el interruptor apagado, el mismo caso deja todas las cifras firmes como sin el borrador (R-20 literal)", () => {
  it("misma proyección, mismos totales firmes; los posibles solo se informan aparte", () => {
    const sin = calcular(unirCompras(FIRME), false);
    const con = calcular(unirCompras(FIRME, borrador()), false);
    const a = filaDe(sin, claveDenim);
    const b = filaDe(con, claveDenim);
    expect(b.proyeccion).toEqual(a.proyeccion);
    const { posibles: p1, ...firmesCon } = con.totales;
    const { posibles: p2, ...firmesSin } = sin.totales;
    expect(firmesCon).toEqual(firmesSin);
    expect(suma(p1)).toBe(300);
    expect(suma(p2)).toBe(0);
    expect(b.posibles_por_mes[1]).toBe(300);
    expect(meses(b).every((m) => m.posibles === 0)).toBe(true);
    expect(con.incluye_sin_oc).toBe(false);
  });
});

describe("P-3: una compra desestimada no cambia nada en ningún modo", () => {
  it("ni el stock ni `posibles_por_mes`", () => {
    const desestimada = parte(compra(3, "cancelada", { etapa: "desestimada", cancelada_at: "2026-10-05T12:00:00.000Z", numero_oc: null }), linea(3, 300), [entregaDe(3, "2026-11", 300)]);
    for (const modo of [true, false]) {
      const a = filaDe(calcular(unirCompras(FIRME), modo), claveDenim);
      const b = filaDe(calcular(unirCompras(FIRME, desestimada), modo), claveDenim);
      expect(b.proyeccion, String(modo)).toEqual(a.proyeccion);
      expect(b.posibles_por_mes.every((x) => x === 0), String(modo)).toBe(true);
    }
  });
});

describe("P-4: emitir la OC del borrador con el interruptor encendido", () => {
  it("S_m, IMI, saldo y señal no cambian; la cifra pasa de `posibles` a `ingresos` y «En camino» sube 300", () => {
    const antes = filaDe(calcular(unirCompras(FIRME, borrador()), true), claveDenim);
    const conOc = parte(compra(2, "confirmada", { etapa: "oc" }), linea(2, 300), [entregaDe(2, "2026-11", 300)]);
    const despues = filaDe(calcular(unirCompras(FIRME, conOc), true), claveDenim);
    meses(antes).forEach((m, j) => {
      const d = meses(despues)[j];
      expect(d.stock, m.periodo).toBeCloseTo(m.stock, 6);
      expect(d.imi, m.periodo).toBe(m.imi);
      expect(d.saldo, m.periodo).toBeCloseTo(m.saldo, 6);
      expect(d.senal, m.periodo).toBe(m.senal);
      expect(d.ingresos + d.posibles, m.periodo).toBeCloseTo(m.ingresos + m.posibles, 6);
    });
    expect(meses(antes)[1].posibles).toBe(300);
    expect(meses(despues)[1].posibles).toBe(0);
    expect(meses(despues)[1].ingresos - meses(antes)[1].ingresos).toBe(300);
    expect(enCamino(despues) - enCamino(antes)).toBe(300);
    expect(suma(despues.posibles_por_mes)).toBe(0);
  });
});

describe("P-5: con subflujo, el posible entra en el componente de su marca", () => {
  const CAMISA = { gml: NODO_M8.camisa, eq: EQ.larga, agr: AGR_M8.reconocido };
  const camisa = (compras: RegistrosCompras) =>
    calcularFlujo(
      entrada({
        incluye_sin_oc: true,
        compras,
        cerrada: { filas: cerradaDeFila({ ...CAMISA, demanda: DEMANDA_CASO1.map(() => 1200), partic: participaciones({ [MARCA_M8.jh]: 0.4 }) }), version_metodo: 5, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } },
        stock: mapaDeStock(stockMes(K_PRIMA, [{ ...CAMISA, cd: 1400, tiendas: 900, venta: 1200, marcas: { [MARCA_M8.jh]: { cd: 300, tiendas: 600, venta: 480 }, [MARCA_M8.alfa]: { cd: 1100, tiendas: 300, venta: 720 } } }])),
        reglas: [REGLA_JH],
      }),
    );
  const posibleJh = parte(compra(4, "borrador", { etapa: "negociacion" }), linea(4, 300, { genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ.larga, marca_id: MARCA_M8.jh }), [entregaDe(4, "2026-11", 300)]);

  it("sube el stock del componente JH (no el del resto) y los componentes suman el stock de la fila", () => {
    const a = filaDe(camisa(unirCompras()), claveCamisaLarga);
    const b = filaDe(camisa(unirCompras(posibleJh)), claveCamisaLarga);
    const jhA = a.proyeccion.subflujos[0].componente.meses;
    const jhB = b.proyeccion.subflujos[0].componente.meses;
    const restoA = a.proyeccion.resto!.meses;
    const restoB = b.proyeccion.resto!.meses;
    expect(jhB[1].posibles).toBe(300);
    expect(restoB[1].posibles).toBe(0);
    expect(jhB[1].stock - jhA[1].stock).toBeCloseTo(300, 6);
    restoA.forEach((m, j) => expect(restoB[j].stock).toBeCloseTo(m.stock, 6));
    meses(b).forEach((m, j) => expect(jhB[j].stock + restoB[j].stock, m.periodo).toBeCloseTo(m.stock, 6));
    expect(meses(b)[1].posibles).toBe(300);
    expect(meses(b)[1].ingresos).toBe(meses(a)[1].ingresos);
  });

  describe("Cowork: la matriz de cada componente muestra sus compras sin OC y cuadra su stock", () => {
    const NOMBRES = { nodos: {}, agrupaciones: {}, responsables: {}, marcas: { [MARCA_M8.jh]: "JOHN HOLDEN" } };
    /** Unidades de la celda (texto con separador de miles y sin decimales; «» = 0). */
    const cifra = (f: FilaMatriz | undefined, i: number): number => Number((f?.celdas[i]?.texto ?? "").replace(/[^\d-]/g, "") || 0);
    const detalle = (incluye: boolean) => {
      const res = calcularFlujo(
        entrada({
          incluye_sin_oc: incluye,
          compras: unirCompras(posibleJh),
          cerrada: { filas: cerradaDeFila({ ...CAMISA, demanda: DEMANDA_CASO1.map(() => 1200), partic: participaciones({ [MARCA_M8.jh]: 0.4 }) }), version_metodo: 5, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } },
          stock: mapaDeStock(stockMes(K_PRIMA, [{ ...CAMISA, cd: 1400, tiendas: 900, venta: 1200, marcas: { [MARCA_M8.jh]: { cd: 300, tiendas: 600, venta: 480 }, [MARCA_M8.alfa]: { cd: 1100, tiendas: 300, venta: 720 } } }])),
          reglas: [REGLA_JH],
        }),
      );
      return aFilaDetalleApi(filaDe(res, claveCamisaLarga), res, NOMBRES);
    };

    it("encendido: el mes del componente serializa `posibles` y su matriz trae «posibles de JOHN HOLDEN (sin OC)» entre entregas y stock", () => {
      const d = detalle(true);
      const jh = d.subflujos[0];
      expect(jh.meses[2].posibles).toBe(300);
      expect(jh.meses[0].posibles).toBeUndefined();
      const columnas = columnasDesdeK(jh.meses);
      const filas = filasMatrizSubflujo(jh, columnas);
      expect(filas.map((f) => f.clave)).toEqual(["senal", "demanda", "reposicion", "entregas", "posibles", "stock", "imi", "saldo"]);
      const posibles = filas.find((f) => f.clave === "posibles")!;
      expect(posibles.etiqueta).toBe("posibles de JOHN HOLDEN (sin OC)");
      expect(posibles.etiquetaCorta!.replace("JOHN HOLDEN", "").length).toBeLessThanOrEqual(LARGO_ETIQUETA_CORTA);
      expect(posibles.celdas[0].texto).toBe("");
      expect(cifra(posibles, 2)).toBe(300);
      // Cuadre mes a mes con lo que la tabla muestra: stock = stock anterior + reposición + entregas + posibles − demanda (± redondeo).
      const de = (clave: string) => filas.find((f) => f.clave === clave);
      for (let i = 1; i < columnas.length; i++) {
        const esperado = cifra(de("stock"), i - 1) + cifra(de("reposicion"), i) + cifra(de("entregas"), i) + cifra(posibles, i) - cifra(de("demanda"), i);
        expect(Math.abs(cifra(de("stock"), i) - esperado), columnas[i].periodo).toBeLessThanOrEqual(3);
      }
      // Sin la fila de posibles, el mes de la compra se descuadraba en 300 u.
      const sinPosibles = cifra(de("stock"), 1) + cifra(de("reposicion"), 2) + cifra(de("entregas"), 2) - cifra(de("demanda"), 2);
      expect(cifra(de("stock"), 2) - sinPosibles).toBeGreaterThanOrEqual(297);
      // El resto no tiene compras sin OC: sin fila.
      expect(filasMatrizResto(d.resto!.meses, columnasDesdeK(d.resto!.meses), { imiMin: 4, imiMax: 8 }).map((f) => f.clave)).not.toContain("posibles");
    });

    it("apagado: la compra sin OC no suma al componente, no se serializa y no sale la fila (la fila completa la sigue mostrando en gris)", () => {
      const d = detalle(false);
      const jh = d.subflujos[0];
      expect(jh.meses.every((m) => m.posibles === undefined)).toBe(true);
      expect(filasMatrizSubflujo(jh, columnasDesdeK(jh.meses)).map((f) => f.clave)).not.toContain("posibles");
      expect(d.posibles_por_mes.find((p) => p.periodo === "2026-11")?.unidades).toBe(300);
    });

    it("el resto también muestra los suyos cuando los tiene", () => {
      const meses = [
        { periodo: "2026-09", real: true, demanda: 10, ingresos: 0, ingreso_inferido: null, salida_inferida: null, recepciones_registradas: 0, stock_fin: 100, vpm: 10, imi: 10, objetivo_min: 40, tope: 80, saldo: 0, exceso: 0, senal: "al_dia" as const, fuera_de_rango: false, extendido: false },
        { periodo: "2026-10", real: false, demanda: 10, ingresos: 0, ingreso_inferido: null, salida_inferida: null, recepciones_registradas: null, stock_fin: 140, vpm: 10, imi: 14, objetivo_min: 40, tope: 80, saldo: 0, exceso: 60, senal: "exceso" as const, fuera_de_rango: true, extendido: false, posibles: 50 },
      ];
      const filas = filasMatrizResto(meses, columnasDesdeK(meses), { imiMin: 4, imiMax: 8 });
      expect(filas.map((f) => f.clave)).toEqual(["demanda", "posibles", "stock", "imi", "saldo"]);
      const p = filas[1];
      expect(p.etiqueta).toBe("posibles del resto (sin OC)");
      expect(p.celdas.map((c) => c.texto)).toEqual(["", "50"]);
    });
  });
});

describe("P-6: un posible vencido (entrega ≤ k') suma en k'+1", () => {
  it("entra en oct-2026 y sube el stock desde allí", () => {
    const a = filaDe(calcular(unirCompras(FIRME), true), claveDenim);
    const b = filaDe(calcular(unirCompras(FIRME, borrador("2026-08")), true), claveDenim);
    expect(b.posibles_por_mes[0]).toBe(300);
    expect(meses(b)[0].posibles).toBe(300);
    meses(a).forEach((m, j) => expect(meses(b)[j].stock - m.stock, m.periodo).toBeCloseTo(300, 6));
  });
});

// ─── P-7 a P-10: el servicio y la API ───

const URL_BASE = "http://localhost/api";
const get = (ruta: string, consulta = "") => new NextRequest(`${URL_BASE}${ruta}${consulta}`);
const leer = async <T>(r: Response) => (await r.json()) as { data: T; error?: string };

/** Un borrador nuevo de 5 000 u de ALFA · DENIM en dic-2026 (compra C-000777, inventada). */
const BORRADOR_GRANDE = {
  compras: [compra(77, "borrador", { etapa: "propuesta", fecha_compra: "2026-10-14" })],
  lineas: [linea(77, 5000)],
  entregas: [entregaDe(77, "2026-12", 5000)],
  repartos: [],
  recepciones: [],
};
const HIPOTETICA: LineaHipotetica = {
  fila: 1,
  fecha_compra: "2026-10-14",
  tipo: "especifica",
  genero_mundo_linea_id: NODO_M8.urbano,
  equivalencia_id: null,
  marca_id: MARCA_M8.alfa,
  agrupacion_marca_id: null,
  destino: "cd",
  unidades: 5000,
  entregas: [{ periodo: "2026-12", unidades: 5000 }],
  repartos: [],
  recibidas: [],
};

describe("servicio y API con `sin_oc` (P-7 a P-10)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
    reiniciarEscenario();
    reiniciarCaches();
    reiniciarCacheCatalogo();
    sembrar(BORRADOR_GRANDE);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("P-7: `leerLlegadas` y `leerConciliacion` responden igual con `sin_oc=0` y con `sin_oc=1`", async () => {
    const l0 = await leer<LlegadasApi>(await llegadasGet(get("/flujo/llegadas", "?sin_oc=0")));
    const l1 = await leer<LlegadasApi>(await llegadasGet(get("/flujo/llegadas", "?sin_oc=1")));
    expect(l0.data).toEqual(l1.data);
    expect(l1.data.totales.posibles).toBeGreaterThan(0);
    const c0 = await leer<ConciliacionApi>(await conciliacionGet(get("/flujo/conciliacion", "?sin_oc=0")));
    const c1 = await leer<ConciliacionApi>(await conciliacionGet(get("/flujo/conciliacion", "?sin_oc=1")));
    expect(c0.data).toEqual(c1.data);
  });

  it("P-8: los dos modos con la misma huella dan 2 cálculos y 1 lectura de compras; repetirlos no recalcula; VERSION_METODO_FLUJO = 8", async () => {
    const encendido = await leer<FlujoApi>(await flujoGet(get("/flujo")));
    const apagado = await leer<FlujoApi>(await flujoGet(get("/flujo", "?sin_oc=0")));
    expect(encendido.data.datos.incluye_sin_oc).toBe(true);
    expect(apagado.data.datos.incluye_sin_oc).toBe(false);
    expect(apagado.data.datos.huella).toBe(encendido.data.datos.huella);
    expect(contadores.calculos).toBe(2);
    expect(contadores).toMatchObject({ compras: 1, cerrada: 1, stock: 13 });
    // La misma clave sirve a Huecos y al detalle del mismo modo.
    await huecosGet(get("/flujo/huecos", "?sin_oc=0"));
    await huecosGet(get("/flujo/huecos"));
    await filaGet(get("/flujo/fila", `?gml_id=${NODO_M8.urbano}&agrupacion_marca_id=${AGR_M8.reconocido}&sin_oc=0`));
    await flujoGet(get("/flujo", "?sin_oc=1"));
    expect(contadores.calculos).toBe(2);
    expect(contadores.compras).toBe(1);
    // El borrador grande cambia el stock de DENIM solo con el interruptor encendido.
    const denim = (f: FlujoApi) => f.filas.find((x) => x.gml_id === NODO_M8.urbano && x.agrupacion_marca_id === AGR_M8.reconocido)!;
    expect(denim(encendido.data).serie.stock).not.toEqual(denim(apagado.data).serie.stock);
    expect(denim(encendido.data).serie.posibles).toEqual(denim(apagado.data).serie.posibles);
    expect(VERSION_METODO_FLUJO).toBe(8);
  });

  it("P-8: el detalle de la fila sale con el modo pedido", async () => {
    const q = `?gml_id=${NODO_M8.urbano}&agrupacion_marca_id=${AGR_M8.reconocido}`;
    const on = await leer<{ incluye_sin_oc: boolean; meses: { periodo: string; stock_fin: number; ingresos: number }[] }>(await filaGet(get("/flujo/fila", q)));
    const off = await leer<{ incluye_sin_oc: boolean; meses: { periodo: string; stock_fin: number; ingresos: number }[] }>(await filaGet(get("/flujo/fila", `${q}&sin_oc=0`)));
    expect(on.data.incluye_sin_oc).toBe(true);
    expect(off.data.incluye_sin_oc).toBe(false);
    const dic = (d: typeof on.data) => d.meses.find((m) => m.periodo === "2026-12")!;
    expect(dic(on.data).stock_fin - dic(off.data).stock_fin).toBe(5000);
    expect(dic(on.data).ingresos).toBe(dic(off.data).ingresos);
  });

  it("P-9: `excedeTopeDeLineas` calcula solo con OC: confirmar un borrador que ya está en la fila da el mismo exceso que sin él (no cuenta dos veces)", async () => {
    const conBorrador = await excedeTopeDeLineas(supabaseAdmin(), [HIPOTETICA]);
    expect(conBorrador.respuesta).toBeNull();
    reiniciarEscenario();
    reiniciarCaches();
    reiniciarCacheCatalogo();
    const sinBorrador = await excedeTopeDeLineas(supabaseAdmin(), [HIPOTETICA]);
    expect(sinBorrador.respuesta).toBeNull();
    expect(sinBorrador.data!.length).toBeGreaterThan(0);
    expect(conBorrador.data).toEqual(sinBorrador.data);
  });

  it("P-10: `sin_oc` distinto de 0 o 1 → 400 con el mensaje de zod", async () => {
    for (const [ruta, consulta] of [
      ["/flujo", "?sin_oc=x"],
      ["/flujo/huecos", "?sin_oc=2"],
      ["/flujo/fila", `?gml_id=${NODO_M8.urbano}&agrupacion_marca_id=${AGR_M8.reconocido}&sin_oc=si`],
    ] as const) {
      const handler = ruta === "/flujo" ? flujoGet : ruta === "/flujo/huecos" ? huecosGet : filaGet;
      const r = await handler(get(ruta, consulta));
      expect(r.status, `${ruta}${consulta}`).toBe(400);
      expect((await leer<unknown>(r)).error).toContain("sin_oc debe ser 1 o 0.");
    }
  });
});

describe("P-10: zod de `sin_oc`", () => {
  it("sin `sin_oc` → true; «1» → true; «0» → false; «x» → error", () => {
    expect(flujoQuerySchema.parse({}).sin_oc).toBe(true);
    expect(flujoQuerySchema.parse({ sin_oc: "1" }).sin_oc).toBe(true);
    expect(flujoQuerySchema.parse({ sin_oc: "0" }).sin_oc).toBe(false);
    expect(flujoQuerySchema.safeParse({ sin_oc: "x" }).success).toBe(false);
    const fila = { gml_id: NODO_M8.urbano, agrupacion_marca_id: AGR_M8.reconocido };
    expect(filaQuerySchema.parse(fila).sin_oc).toBe(true);
    expect(filaQuerySchema.parse({ ...fila, sin_oc: "0" }).sin_oc).toBe(false);
  });
});

// ─── P-11: la vista ───

const lector = (q: string) => {
  const p = new URLSearchParams(q);
  return (k: string) => p.get(k);
};

describe("P-11: el interruptor en la URL, entre pantallas y en «Comprar»", () => {
  it("`consultaFlujo` escribe `sin_oc=0` solo apagado; `filtrosFlujo` lo manda a la API solo apagado; leer y escribir es ida y vuelta", () => {
    expect(PARAMETROS_FLUJO_VACIOS.incluyeSinOc).toBe(true);
    expect(consultaFlujo(PARAMETROS_FLUJO_VACIOS)).toBe("");
    const apagado = { ...PARAMETROS_FLUJO_VACIOS, incluyeSinOc: false };
    expect(consultaFlujo(apagado)).toBe("sin_oc=0");
    expect(leerParametrosFlujo(lector("sin_oc=0")).incluyeSinOc).toBe(false);
    expect(leerParametrosFlujo(lector("sin_oc=1")).incluyeSinOc).toBe(true);
    expect(leerParametrosFlujo(lector("")).incluyeSinOc).toBe(true);
    expect(filtrosFlujo(apagado).incluye_sin_oc).toBe(false);
    expect("incluye_sin_oc" in filtrosFlujo(PARAMETROS_FLUJO_VACIOS)).toBe(false);
  });

  it("`deFlujo` → `aHuecos` → `deHuecos` → `aFlujo` lo conserva; encendido no se escribe", () => {
    const apagado = { ...PARAMETROS_FLUJO_VACIOS, incluyeSinOc: false };
    const huecos = aHuecos(deFlujo(apagado));
    expect(huecos).toBe("sin_oc=0");
    const vuelta = aFlujo(deHuecos({ mio: null, genero: null, mundo: null, linea: null, agrupacion: null, estado: "todos", meses: null, incluyeSinOc: lector(huecos)("sin_oc") !== "0" }, 6));
    expect(vuelta).toBe("sin_oc=0");
    expect(aHuecos(deFlujo(PARAMETROS_FLUJO_VACIOS))).toBe("");
  });

  it("«Quitar filtros» en el Flujo no toca el interruptor", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, incluyeSinOc: false, genero: NODO_M8.urbano, solo: "falta" as const };
    const limpio = quitarFiltros("flujo", p);
    expect(limpio.incluyeSinOc).toBe(false);
    expect(limpio.genero).toBeNull();
    expect(consultaFlujo(limpio)).toBe("sin_oc=0");
  });

  it("`hrefComprar` escribe `hueco_sin_oc=0` solo apagado y el contexto lo lee; `aporteConPosibles` da null encendido", () => {
    const fila = { gml_id: NODO_M8.urbano, equivalencia_id: null, agrupacion_marca_id: AGR_M8.reconocido };
    const op = { meses: 6, saldo: 1200, mes: "2027-01", volver: "/compras" };
    const apagado = hrefComprar(fila, { ...op, incluyeSinOc: false });
    expect(apagado).toContain("hueco_sin_oc=0");
    expect(hrefComprar(fila, { ...op, incluyeSinOc: true })).not.toContain("hueco_sin_oc");
    expect(hrefComprar(fila, op)).not.toContain("hueco_sin_oc");
    expect(leerContextoHueco(lector(apagado.split("?")[1])).contexto?.incluyeSinOc).toBe(false);
    const cat = catalogoHueco();
    const on = referenciaHueco(detalleHueco({ posibles: { "2027-01": 600 } }), 6);
    expect(aporteConPosibles(on, aporteAlHueco(on, [], contextoDenim(), cat))).toBeNull();
    const off = referenciaHueco(detalleHueco({ posibles: { "2027-01": 600 }, incluyeSinOc: false }), 6);
    expect(aporteConPosibles(off, aporteAlHueco(off, [], contextoDenim(), cat))).not.toBeNull();
  });
});

// ─── P-12: el Excel ───

describe("P-12: Excel con el modo y con la magnitud de posibles", () => {
  const res = calcular(unirCompras(FIRME, borrador()), true);
  const base = flujoEjemplo();
  const denim = filaDe(res, claveDenim);
  const filaBase = base.filas.find((f) => f.gml_id === NODO_M8.urbano && f.agrupacion_marca_id === AGR_M8.reconocido) ?? base.filas[0];
  const flujo: FlujoApi = {
    ...base,
    datos: { ...base.datos, periodos: res.periodos, incluye_sin_oc: res.incluye_sin_oc },
    filas: [{ ...filaBase, gml_id: NODO_M8.urbano, equivalencia_id: null, agrupacion_marca_id: AGR_M8.reconocido, serie: aSerieFlujoApi(denim) }],
    totales: aTotalesApi(res.totales),
  };

  it("FILTROS trae `compras_sin_oc` según el modo del FlujoApi exportado", () => {
    expect(hojaFiltrosFlujo(flujo)).toContainEqual(["compras_sin_oc", "suman (con OC y sin OC)"]);
    expect(hojaFiltrosFlujo({ ...flujo, datos: { ...flujo.datos, incluye_sin_oc: false } })).toContainEqual(["compras_sin_oc", "no suman (solo con OC)"]);
  });

  it("FLUJO: «Ingresos (con OC)» y «Posibles (sin OC)»; el stock (fila y TOTAL) cuadra mes a mes con stock anterior + ingresos + posibles + reposición − demanda", () => {
    const hoja = hojaFlujo(flujo);
    for (const quien of ["fila", "TOTAL"] as const) {
      const propias = hoja.filter((f) => (quien === "TOTAL" ? f[0] === "TOTAL" : f[0] !== "TOTAL" && f[0] !== "GÉNERO"));
      const por = (m: string) => (propias.find((x) => x[5] === m)?.slice(6) ?? []).map((c) => (typeof c === "number" ? c : 0));
      const titulos = propias.map((x) => x[5]);
      expect(titulos.indexOf(MAGNITUD_POSIBLES), quien).toBe(titulos.indexOf(MAGNITUD_INGRESOS) + 1);
      const [d, ing, pos, rep, st] = [por("Venta real / demanda"), por(MAGNITUD_INGRESOS), por(MAGNITUD_POSIBLES), por("Reposición directa esperada"), por("Stock fin de mes (cadena)")];
      expect(pos[2], quien).toBe(300); // nov-2026 (índice 0 = k')
      for (let i = 1; i < st.length; i++) expect(Math.abs(st[i] - (st[i - 1] + ing[i] + pos[i] + (rep[i] ?? 0) - d[i])), `${quien} ${i}`).toBeLessThanOrEqual(2);
    }
  });
});

// ─── P-13: los textos ───

const RAIZ = path.resolve(__dirname, "..");
function archivosDe(dir: string): string[] {
  const abs = path.join(RAIZ, dir);
  return readdirSync(abs).flatMap((n) => {
    const p = path.join(abs, n);
    return statSync(p).isDirectory() ? archivosDe(path.join(dir, n)) : /\.(ts|tsx)$/.test(n) ? [path.join(dir, n)] : [];
  });
}

describe("P-13: ningún texto de compras dice que lo sin OC no cuenta en el flujo", () => {
  it("no queda «no cuenta en el flujo» ni «(no suman)» en src/components/compras (salvo el lote sin reparto, que es otra cosa)", () => {
    for (const f of archivosDe("src/components/compras")) {
      const lineas = readFileSync(path.join(RAIZ, f), "utf8").split("\n");
      lineas.forEach((l, i) => {
        expect(l, `${f}:${i + 1}`).not.toContain("(no suman)");
        // El lote confirmado sin reparto vigente sigue sin contar (no es una compra sin OC; decisión 468 no lo toca).
        if (/sin reparto vigente/i.test(l)) return;
        expect(l, `${f}:${i + 1}`).not.toMatch(/no cuenta en el flujo/i);
      });
    }
  });

  it("la fila apagada de la matriz y `ayudaPosibles(false)` son los únicos que dicen que no suman", async () => {
    const { ayudaPosibles } = await import("@/components/compras/posibles");
    const { filaPosibles } = await import("@/components/compras/matriz");
    expect(ayudaPosibles(false)).toBe("compras antes de la OC: no suman al stock ni al IMI");
    expect(ayudaPosibles(true)).toBe("compras antes de la OC: suman al stock y al IMI, no a «En camino»");
    expect(filaPosibles(false).etiqueta).toBe("Llegadas posibles (sin OC) · no suman al stock ni al IMI");
    expect(filaPosibles(true).etiqueta).toBe("Posibles (sin OC) · suman al stock y al IMI");
    const conNoSuman = archivosDe("src/components/compras").filter((f) => /no suman al stock/.test(readFileSync(path.join(RAIZ, f), "utf8")));
    expect(conNoSuman.sort()).toEqual([path.join("src/components/compras", "matriz.ts"), path.join("src/components/compras", "posibles.tsx")]);
  });
});
