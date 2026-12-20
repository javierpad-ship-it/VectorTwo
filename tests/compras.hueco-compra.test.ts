import { describe, expect, it } from "vitest";
import { crearCompraSchema } from "../src/lib/compras/esquemas";
import { proyectarFila } from "../src/lib/flujo/imi";
import { subflujoIntercompany } from "../src/lib/intercompany/subflujo";
import { limitaComprarASusGm, ROLES, veSoloSusGmEnLlegadas } from "../src/lib/auth/roles";
import { cabeceraVacia, lineaVacia, validarLinea, validarNuevaCompra, type BorradorLinea } from "../src/components/compras/vista-captura";
import { consultaCompras, leerParametrosCompras, PARAMETROS_COMPRAS_VACIOS } from "../src/components/compras/vista-compras";
import {
  aporteAlHueco,
  aporteConPosibles,
  avisoMarcaFueraDelHueco,
  botonComprar,
  claveDeContexto,
  consultaContextoHueco,
  destinoVolver,
  entregasComoSaldo,
  estadoReferencia,
  hrefComprar,
  leerContextoHueco,
  lineaPropuesta,
  mensajeEnRecorrido,
  mesPropuesto,
  normalizarContexto,
  opcionesMarcaHueco,
  posiblesPorCompra,
  referenciaHueco,
  repartirComoSaldo,
  resumenPropuesta,
  RUTA_VOLVER,
  saldoCambio,
  simularSaldo,
  textoNecesidad,
  textosAporte,
  usarSaldo,
  type ContextoHueco,
} from "../src/components/compras/vista-hueco-compra";
import { AGR_M8, EQ, MARCA_M8, NODO_M8, PROVEEDOR } from "./compras.fixture";
import {
  catalogoHueco,
  contextoCamisa,
  contextoDenim,
  detalleHueco,
  FECHA_COMPRA,
  HUECO,
  K_HUECO,
  lineaHueco,
  llegadaPosible,
  SALDOS_R7,
  subflujoDe,
} from "./compras.hueco-compra.fixture";

/** 08p: la forma de pago de «Guardar» (obligatoria desde el borrador). */
const FORMA_PAGO = { pagos_con_igv: false, pagos: [{ tipo: "contado" as const, fecha: "2026-12-30", monto: 100 }] };

/** Ficha 08i (recorrido «hueco → compra»): reglas R-1 a R-12 sobre la lógica pura de `vista-hueco-compra.ts`. Datos sintéticos. */

const cat = catalogoHueco();
const lector = (q: string) => {
  const p = new URLSearchParams(q);
  return (k: string) => p.get(k);
};
const ID = { gml: NODO_M8.urbano, agr: AGR_M8.valor, eq: EQ.larga };
const ref = (op: Parameters<typeof detalleHueco>[0] = {}, n = 6) => referenciaHueco(detalleHueco(op), n);

describe("R-1 · el contexto no da permisos ni viaja a la API", () => {
  it("el cuerpo de «Guardar» con contexto es un CrearCompraCuerpo normal, idéntico al que se arma sin contexto, y sin hueco_* ni volver", () => {
    const { borrador } = lineaPropuesta(contextoDenim(), referenciaHueco(detalleHueco(), 6), cat, FECHA_COMPRA);
    const conContexto: BorradorLinea = { ...borrador, marca: HUECO.gama, unidades: "800" };
    const sinContexto: BorradorLinea = { ...lineaVacia(conContexto.mes), genero: conContexto.genero, mundo: conContexto.mundo, nodo: conContexto.nodo, marca: HUECO.gama, unidades: "800" };
    const a = validarLinea(conContexto, cat, { nueva: true });
    const b = validarLinea(sinContexto, cat, { nueva: true });
    expect(a.cuerpo).not.toBeNull();
    expect(a.cuerpo).toEqual(b.cuerpo);
    const cab = { ...cabeceraVacia(FECHA_COMPRA, ""), proveedorId: PROVEEDOR.norte };
    const cuerpo = validarNuevaCompra(cab, [a.cuerpo!], FORMA_PAGO).cuerpo;
    expect(cuerpo).toEqual(validarNuevaCompra(cab, [b.cuerpo!], FORMA_PAGO).cuerpo);
    expect(crearCompraSchema.safeParse(cuerpo).success).toBe(true);
    expect(JSON.stringify(cuerpo)).not.toMatch(/hueco|volver/);
  });
});

describe("R-2 · validación de la URL", () => {
  const q = `hueco_gml=${ID.gml}&hueco_agr=${ID.agr}&hueco_eq=${ID.eq}&hueco_meses=6&hueco_saldo=1200&hueco_mes=2027-01&volver=${encodeURIComponent("/compras?estado=falta")}`;

  it("uuid válido → contexto con todos sus campos; ida y vuelta por `consultaContextoHueco`", () => {
    const { contexto, invalido } = leerContextoHueco(lector(q));
    expect(invalido).toBe(false);
    expect(contexto).toEqual({ gml: ID.gml, agr: ID.agr, eq: ID.eq, meses: 6, saldoVisto: 1200, mesVisto: "2027-01", volver: "/compras?estado=falta", incluyeSinOc: true });
    expect(leerContextoHueco(lector(consultaContextoHueco(contexto!).toString())).contexto).toEqual(contexto);
  });

  it("`hueco_gml` ausente o inválido → sin contexto (inválido solo si el enlace traía algo del hueco)", () => {
    expect(leerContextoHueco(lector("nueva=1"))).toEqual({ contexto: null, invalido: false });
    expect(leerContextoHueco(lector(`hueco_gml=no-es-uuid&hueco_agr=${ID.agr}`))).toEqual({ contexto: null, invalido: true });
    expect(leerContextoHueco(lector(`hueco_agr=${ID.agr}`))).toEqual({ contexto: null, invalido: true });
  });

  it("cada campo inválido se descarta solo: meses fuera de 1–24, saldo negativo o no entero, mes 13, ids que no son uuid", () => {
    for (const [extra, campo] of [
      ["hueco_meses=0", "meses"],
      ["hueco_meses=25", "meses"],
      ["hueco_meses=6.5", "meses"],
      ["hueco_saldo=-1", "saldoVisto"],
      ["hueco_saldo=12.5", "saldoVisto"],
      ["hueco_saldo=10000001", "saldoVisto"],
      ["hueco_mes=2027-13", "mesVisto"],
      ["hueco_agr=x", "agr"],
      ["hueco_eq=x", "eq"],
    ] as const) {
      const c = leerContextoHueco(lector(`hueco_gml=${ID.gml}&${extra}`)).contexto;
      expect(c, extra).not.toBeNull();
      expect(c?.[campo], extra).toBeNull();
    }
  });

  it("`volver` acepta Huecos y Flujo mensual con su consulta; rechaza otros sitios, rutas, fragmentos y lo muy largo", () => {
    const acepta = (v: string) => leerContextoHueco(lector(`hueco_gml=${ID.gml}&volver=${encodeURIComponent(v)}`)).contexto?.volver === v;
    for (const v of ["/compras", "/compras?estado=falta&genero=HOMBRE", `/compras/flujo?gml=${ID.gml}&agr=${ID.agr}`]) expect(acepta(v), v).toBe(true);
    for (const v of ["//x.y", "/compras//x", "https://x.y", "javascript:alert(1)", "/usuarios", "/compras/registro", "/compras#x", "/compras?a=b#x", "/compras?\\x", `/compras?q=${"a".repeat(600)}`])
      expect(acepta(v), v).toBe(false);
    expect(RUTA_VOLVER.test("/compras/flujo")).toBe(true);
  });

  it("`normalizarContexto` quita la equivalencia en un nodo GML o si es de otro nodo", () => {
    expect(normalizarContexto(contextoDenim({ eq: EQ.larga }), cat).eq).toBeNull();
    expect(normalizarContexto(contextoCamisa({ eq: EQ.ternoX }), cat).eq).toBeNull();
    expect(normalizarContexto(contextoCamisa(), cat).eq).toBe(EQ.larga);
    // Un nodo que el catálogo no conoce queda tal cual: lo decide el servidor (B2).
    expect(normalizarContexto(contextoDenim({ gml: HUECO.vieja, eq: EQ.larga }), cat).eq).toBe(EQ.larga);
  });

  it("`hrefComprar` arma el contrato de URL y no escribe lo que no pasaría la validación", () => {
    const href = hrefComprar({ gml_id: ID.gml, equivalencia_id: null, agrupacion_marca_id: ID.agr }, { meses: 6, saldo: 1200, mes: "2027-01", volver: "/compras?estado=falta" });
    expect(href.startsWith("/compras/registro?nueva=1&")).toBe(true);
    const p = leerParametrosCompras(lector(href.split("?")[1]));
    expect(p.nueva).toBe(true);
    expect(p.hueco).toEqual({ gml: ID.gml, agr: ID.agr, eq: null, meses: 6, saldoVisto: 1200, mesVisto: "2027-01", volver: "/compras?estado=falta", incluyeSinOc: true });
    expect(href).not.toContain("hueco_sin_oc");
    const malo = hrefComprar({ gml_id: ID.gml, equivalencia_id: ID.eq, agrupacion_marca_id: ID.agr }, { meses: 30, saldo: -5, mes: null, volver: "https://x.y" });
    expect(malo).toContain(`hueco_eq=${ID.eq}`);
    expect(malo).not.toMatch(/hueco_meses|hueco_saldo|hueco_mes=|volver=/);
  });
});

describe("R-3 · «Comprar»", () => {
  it("`limitaComprarASusGm`: comprador sí; admin, planner y gerente no (y es otro predicado que el de las llegadas)", () => {
    expect(ROLES.filter(limitaComprarASusGm)).toEqual(["comprador"]);
    expect(limitaComprarASusGm).not.toBe(veSoloSusGmEnLlegadas);
  });

  it("visible siempre; primario solo en falta o quiebre y (rol no limitado o fila suya); el comprador fuera de sus GM, siempre secundario", () => {
    for (const rol of ROLES) for (const mia of [true, false]) for (const s of ["quiebre", "falta", "exceso", "al_dia", "sin_demanda", "sin_curva"] as const) {
      const b = botonComprar(rol, mia, s);
      expect(b.visible).toBe(true);
      const esperado = (s === "falta" || s === "quiebre") && (rol !== "comprador" || mia) ? "primario" : "secundario";
      expect(b.tono, `${rol} ${mia} ${s}`).toBe(esperado);
    }
  });
});

describe("R-4 · la línea propuesta", () => {
  it("nodo GML vigente y agrupación activa: específica, género/mundo/línea puestos, «Marca» vacía con la agrupación del hueco ya puesta, sin unidades", () => {
    const { borrador: b, avisos } = lineaPropuesta(contextoDenim(), null, cat, FECHA_COMPRA);
    const nodo = cat.nodos.find((n) => n.nodoId === NODO_M8.urbano)!;
    expect(b).toMatchObject({ tipo: "especifica", genero: nodo.generoId, mundo: nodo.mundoId, nodo: nodo.nodoId, equivalencia: "", quien: "marca", marca: "", agrupacion: AGR_M8.valor, unidades: "", partir: false, destino: "cd" });
    expect(avisos).toEqual([]);
    // «al cambiar a agrupación, viene la del hueco»: el formulario solo cambia `quien` y la agrupación ya está.
    const porAgrupacion = validarLinea({ ...b, quien: "agrupacion", unidades: "10" }, cat, { nueva: true }).cuerpo;
    expect(porAgrupacion?.tipo === "especifica" ? porAgrupacion.agrupacion_marca_id : null).toBe(AGR_M8.valor);
    expect(resumenPropuesta(b, cat, { nombre: "VALOR" })).toBe("Específica · HOMBRE · URBANO · DENIM · marca de VALOR por elegir · llega ene-27 · faltan las unidades");
  });

  it("las marcas de la agrupación del hueco salen primero (por su unidad de marca: el miembro de un conjunto de VALOR también)", () => {
    const activas = cat.marcas.filter((m) => m.activo);
    const g = opcionesMarcaHueco(activas, cat.marcas, AGR_M8.valor);
    expect(g.destacadas.map((m) => m.nombre)).toEqual(["GAMA", "BETA", "MIEMBRO"]);
    expect(g.otras.map((m) => m.nombre)).toEqual(["ALFA"]);
    expect(opcionesMarcaHueco(activas, cat.marcas, null).destacadas).toEqual([]);
  });

  it("GMLE: la equivalencia se pone si es suya y está activa; de otro nodo o inactiva, vacía", () => {
    expect(lineaPropuesta(contextoCamisa(), null, cat, FECHA_COMPRA).borrador.equivalencia).toBe(EQ.larga);
    expect(lineaPropuesta(contextoCamisa({ eq: EQ.ternoX }), null, cat, FECHA_COMPRA).borrador.equivalencia).toBe("");
    const inactiva = { ...cat, nodos: cat.nodos.map((n) => (n.nodoId === NODO_M8.camisa ? { ...n, equivalencias: n.equivalencias.map((e) => ({ ...e, activa: e.id !== EQ.larga })) } : n)) };
    expect(lineaPropuesta(contextoCamisa(), null, inactiva, FECHA_COMPRA).borrador.equivalencia).toBe("");
  });

  it("nodo no vigente o inexistente: género, mundo y línea vacíos con aviso; agrupación inactiva o ausente: sin grupo destacado y «Elige la marca»", () => {
    const noVigente = { ...cat, nodos: cat.nodos.map((n) => (n.nodoId === NODO_M8.urbano ? { ...n, vigente: false } : n)) };
    for (const c of [noVigente, cat]) {
      const r = lineaPropuesta(c === cat ? contextoDenim({ gml: HUECO.vieja }) : contextoDenim(), null, c, FECHA_COMPRA);
      expect(r.borrador).toMatchObject({ genero: "", mundo: "", nodo: "" });
      expect(r.avisos.map((a) => a.texto)).toContain("Esa línea ya no está vigente en el árbol: elige otra.");
    }
    for (const agr of [HUECO.vieja, null, AGR_M8.premium]) {
      const r = lineaPropuesta(contextoDenim({ agr }), null, cat, FECHA_COMPRA);
      expect(r.borrador.agrupacion).toBe("");
      expect(r.avisos.map((a) => a.codigo)).toContain("sin_agrupacion");
    }
  });

  it("nunca un lote ni unidades, con o sin referencia", () => {
    for (const r of [null, ref()]) {
      const b = lineaPropuesta(contextoDenim(), r, cat, FECHA_COMPRA).borrador;
      expect(b.tipo).toBe("especifica");
      expect(b.unidades).toBe("");
    }
  });

  it("el aviso no bloqueante del formulario: ALFA es RECONOCIDO y no cuenta para el hueco de VALOR", () => {
    const hueco = { id: AGR_M8.valor, nombre: "VALOR" };
    expect(avisoMarcaFueraDelHueco(lineaHueco({ marca: MARCA_M8.alfa, unidades: "1", mes: "2027-01" }), cat, hueco)).toBe("ALFA es RECONOCIDO: esta línea no cuenta para el hueco de VALOR.");
    expect(avisoMarcaFueraDelHueco(lineaHueco({ marca: HUECO.miembro, unidades: "1", mes: "2027-01" }), cat, hueco)).toBeNull();
    expect(avisoMarcaFueraDelHueco(lineaHueco({ quien: "agrupacion", agrupacion: AGR_M8.reconocido, unidades: "1", mes: "2027-01" }), cat, hueco)).toContain("RECONOCIDO no es la agrupación del hueco");
  });
});

describe("R-5 · mes propuesto", () => {
  it("el mayor entre el mes de necesidad y el mes siguiente a la compra", () => {
    expect(mesPropuesto("2027-01", FECHA_COMPRA)).toBe("2027-01");
    expect(mesPropuesto("2026-12", FECHA_COMPRA)).toBe("2027-01");
    expect(mesPropuesto(null, FECHA_COMPRA)).toBe("2027-01");
    expect(mesPropuesto("2027-08", FECHA_COMPRA)).toBe("2027-08");
  });

  it("si el hueco empieza antes del primer mes permitido, avisa; antes de llegar la fila manda `hueco_mes`, al llegar, `primer_mes_falta`", () => {
    const antes = lineaPropuesta(contextoDenim({ mesVisto: "2026-12" }), null, cat, FECHA_COMPRA);
    expect(antes.borrador.mes).toBe("2027-01");
    expect(antes.avisos.map((a) => a.texto)).toContain("El hueco empieza en dic-26; lo más pronto que se propone es ene-27.");
    expect(lineaPropuesta(contextoDenim({ mesVisto: "2027-03" }), null, cat, FECHA_COMPRA).borrador.mes).toBe("2027-03");
    expect(lineaPropuesta(contextoDenim({ mesVisto: "2027-03" }), ref({ saldos: [0, 0, 0, 0, 500, 0, 0, 0] }), cat, FECHA_COMPRA).borrador.mes).toBe("2027-05");
  });
});

describe("R-6 · la referencia sale del servidor", () => {
  it("saldo del tramo (ignora `meses[0]`, que es k'), lo de después, la señal de los N meses y los posibles recortados", () => {
    const d = detalleHueco({ posibles: { "2027-01": 100, "2027-08": 50 } });
    d.meses[0] = { ...d.meses[0], saldo: 999 };
    d.meses[8] = { ...d.meses[8], senal: "quiebre" };
    const r = referenciaHueco(d, 6);
    expect(r.kPrima).toBe(K_HUECO);
    expect(r.periodos).toHaveLength(8);
    expect(r.saldoTramo).toBe(1200);
    expect(r.saldoDespues).toBe(900);
    expect(r.senal).toBe("falta");
    expect(r.posiblesTotalTramo).toBe(100);
    expect(r.porMes.filter((m) => m.saldo > 0).map((m) => m.periodo)).toEqual(["2027-01", "2027-02", "2027-04"]);
    expect(referenciaHueco(d, 8).senal).toBe("quiebre");
    // Con N más grande que el horizonte, se recorta.
    expect(referenciaHueco(d, 24).n).toBe(8);
  });

  it("con `hueco_saldo = 999 999` en la URL la cifra es la de la API y solo sale el aviso «cambió»", () => {
    const c = leerContextoHueco(lector(`hueco_gml=${ID.gml}&hueco_saldo=999999`)).contexto!;
    const r = ref();
    expect(r.saldoTramo).toBe(1200);
    expect(saldoCambio(c.saldoVisto, r.saldoTramo, r.n)).toEqual({ antes: 999_999, ahora: 1200 });
  });

  it("una fila sin curva no estima; los posibles se ocultan si la API los oculta (comprador fuera de sus GM)", () => {
    const sinCurva = referenciaHueco({ ...detalleHueco(), resumen: { ...detalleHueco().resumen, senal: "sin_curva" } }, 6);
    expect(sinCurva.senal).toBe("sin_curva");
    expect(sinCurva.sinEstimacion).toBe(true);
    const oculta = ref({ ocultas: true, posibles: { "2027-01": 600 } });
    expect(oculta.posiblesOcultos).toBe(true);
    expect(oculta.posiblesLista).toEqual([]);
    expect(oculta.posiblesTotalTramo).toBe(600);
  });

  it("las compras sin confirmar de la fila, una por compra; las firmes no entran", () => {
    const r = ref({
      llegadas: [
        llegadaPosible(HUECO.compraPosible1, "C-000081", "2027-01", 300),
        llegadaPosible(HUECO.compraPosible1, "C-000081", "2027-02", 100),
        llegadaPosible(HUECO.compraPosible2, "C-000082", "2027-04", 200, { marca: null }),
        { ...llegadaPosible(HUECO.compraPosible2, "C-000099", "2027-04", 50), firme: true, estado: "oc_sin_embarque" },
      ],
    });
    expect(posiblesPorCompra(r.posiblesLista)).toEqual([
      { compraId: HUECO.compraPosible1, numero: "C-000081", proveedor: "Proveedor Norte", marcas: "GAMA", meses: "ene-27, feb-27", unidades: 400 },
      { compraId: HUECO.compraPosible2, numero: "C-000082", proveedor: "Proveedor Norte", marcas: "VALOR", meses: "abr-27", unidades: 200 },
    ]);
  });
});

describe("R-7 · estimación del aporte (N = 6; ene 300 · feb 200 · mar 0 · abr 700 · may–jul 0 · ago 900)", () => {
  const r = ref();
  const aporte = (lineas: BorradorLinea[], c: ContextoHueco = contextoDenim(), referencia = r) => aporteAlHueco(referencia, lineas, c, cat);
  const una = (u: number, mes: string, extra: Partial<BorradorLinea> = {}) => lineaHueco({ unidades: String(u), mes, ...extra });

  it("(a) 800 u en ene: quedan 400 desde abr; después, 900 desde ago", () => {
    const a = aporte([una(800, "2027-01")]);
    expect(a).toMatchObject({ aporta: 800, quedaTramo: 400, desdeTramo: "2027-04", quedaDespues: 900, desdeDespues: "2027-08", sobranteTramo: 0, cubreTramo: false });
    expect(textosAporte(a, r, true)).toEqual(["Esta compra aporta 800 u: en los próximos 6 meses quedaría un saldo de 400 u, desde abr-27.", "Después del tramo quedaría 900 u, desde ago-27."]);
  });

  it("(b) 1 500 u en ene: cubre el tramo y sobran 300, que bajan ago a 600", () => {
    const a = aporte([una(1500, "2027-01")]);
    expect(a).toMatchObject({ quedaTramo: 0, sobranteTramo: 300, quedaDespues: 600, desdeDespues: "2027-08", sobrante: 0, cubreTramo: true });
    expect(textosAporte(a, r, true)[0]).toContain("cubre el saldo de los próximos 6 meses y sobran 300 u. Al confirmar, el sistema calcula si excede el tope");
  });

  it("(c) 500 u en mar: llega tarde para ene y feb; abr queda en 200 ⇒ 700 desde ene", () => {
    expect(aporte([una(500, "2027-03")])).toMatchObject({ quedaTramo: 700, desdeTramo: "2027-01" });
  });

  it("(d) dos entregas (300 ene, 900 abr): quedan 200 en feb y el sobrante de 200 baja ago a 700", () => {
    const b = repartirComoSaldo(una(0, "2027-01"), [
      { periodo: "2027-01", unidades: 300 },
      { periodo: "2027-04", unidades: 900 },
    ]);
    expect(aporte([b])).toMatchObject({ aporta: 1200, quedaTramo: 200, desdeTramo: "2027-02", quedaDespues: 700 });
  });

  it("(e) 900 u en ago: el tramo queda intacto y cubre lo de después", () => {
    const a = aporte([una(900, "2027-08")]);
    expect(a).toMatchObject({ quedaTramo: 1200, quedaDespues: 0 });
    expect(textosAporte(a, r, true)[1]).toBe("Cubre también lo de después del tramo.");
  });

  it("(f) saldo 0 en el tramo y falta en ago: el texto lo dice y el mes propuesto es ago", () => {
    const f = ref({ saldos: [0, 0, 0, 0, 0, 0, 0, 900] });
    expect(textoNecesidad(f)).toBe("Sin saldo por comprar en los próximos 6 meses; hace falta desde ago-27, fuera de ese tramo");
    expect(lineaPropuesta(contextoDenim(), f, cat, FECHA_COMPRA).borrador.mes).toBe("2027-08");
    expect(textoNecesidad(r)).toBe("Hace falta desde ene-27");
    expect(textoNecesidad(ref({ saldos: [0, 0, 0, 0, 0, 0, 0, 0] }))).toBe("Sin saldo por comprar en el horizonte");
  });

  it("(g) una línea de ALFA (RECONOCIDO) en el hueco de VALOR no cuenta: «es de otra fila»", () => {
    const a = aporte([una(800, "2027-01", { marca: MARCA_M8.alfa })]);
    expect(a.aporta).toBe(0);
    expect(a.lineasQueNoCuentan).toEqual([{ indice: 0, motivo: "otra_fila", texto: "Línea 1 (ALFA · RECONOCIDO): es de otra fila" }]);
    expect(textosAporte(a, r, true)).toEqual(["Ninguna línea de esta compra cuenta para este hueco."]);
  });

  it("(h) una marca miembro de un conjunto cuya cabeza es de VALOR sí cuenta", () => {
    expect(aporte([una(800, "2027-01", { marca: HUECO.miembro })]).aporta).toBe(800);
  });

  it("(i) un lote al barrer no cuenta: se reparte al confirmar", () => {
    const a = aporte([una(800, "2027-01", { tipo: "barrer_marca", marca: HUECO.betaValor })]);
    expect(a.lineasQueNoCuentan).toEqual([{ indice: 0, motivo: "lote", texto: "Línea 1 (lote al barrer de BETA): se reparte al confirmar, no se estima aquí" }]);
  });

  it("(j) GMLE con otra equivalencia no cuenta; con la suya, sí", () => {
    const c = contextoCamisa();
    const linea = (eq: string) => una(800, "2027-01", { nodo: NODO_M8.camisa, equivalencia: eq });
    expect(aporte([linea(EQ.corta)], c).lineasQueNoCuentan[0]?.motivo).toBe("otra_fila");
    expect(aporte([linea(EQ.larga)], c).aporta).toBe(800);
  });

  it("(k) fila con subflujo GAMA: su línea baja solo su componente, una por agrupación solo el resto; la suma de componentes da el total", () => {
    const gama = [100, 100, 0, 0, 0, 0, 0, 400];
    const resto = [200, 100, 0, 700, 0, 0, 0, 500];
    const rs = ref({ subflujos: [subflujoDe(HUECO.gama, "GAMA", gama)], resto });
    expect(rs.conSubflujo).toBe(true);
    expect(rs.componentes.map((c) => c.clave)).toEqual([`marca:${HUECO.gama}`, "resto"]);
    const deGama = aporte([una(150, "2027-01")], contextoDenim(), rs);
    expect(deGama.porComponente[`marca:${HUECO.gama}`][0]).toBe(150);
    expect(deGama.porComponente.resto.every((x) => x === 0)).toBe(true);
    // GAMA: 150 en ene cubre ene (100) y 50 de feb ⇒ queda 50; resto intacto (300 en el tramo de ene–feb + 700 abr).
    expect(deGama.quedaTramo).toBe(50 + 300 + 700);
    const porAgr = aporte([una(250, "2027-01", { quien: "agrupacion", agrupacion: AGR_M8.valor })], contextoDenim(), rs);
    expect(porAgr.porComponente.resto[0]).toBe(250);
    expect(porAgr.quedaTramo).toBe(200 + 50 + 700);
    const total = rs.componentes.reduce((a, c) => a + simularSaldo(c.saldos, porAgr.porComponente[c.clave]).queda.slice(0, 6).reduce((x, y) => x + y, 0), 0);
    expect(total).toBe(porAgr.quedaTramo);
    // Sin compra, la suma de los componentes es el saldo de la fila (las mismas cifras).
    expect(gama.map((g, i) => g + resto[i])).toEqual(SALDOS_R7);
  });

  it("(l) una entrega con mes ≤ k' entra en k'+1 y se marca vencida; después del horizonte, no cuenta", () => {
    const a = aporte([una(300, "2026-11")]);
    expect(a.lineasVencidas).toEqual([0]);
    expect(a.porComponente.fila[0]).toBe(300);
    expect(a.quedaTramo).toBe(900);
    const fuera = aporte([una(300, "2027-12")]);
    expect(fuera.aporta).toBe(0);
    expect(fuera.lineasQueNoCuentan[0]?.motivo).toBe("fuera_horizonte");
  });

  it("(m) con «Incluir compras sin OC» apagado (08j), posibles de 600 u en ene: sin subflujo pasan por la misma fórmula; con subflujo, `null` (solo el total)", () => {
    const rp = ref({ posibles: { "2027-01": 600 }, incluyeSinOc: false });
    const sin = aporteConPosibles(rp, aporte([], contextoDenim(), rp));
    expect(sin).toMatchObject({ posibles: 600, quedaTramo: 600, desdeTramo: "2027-04", cubreTramo: false, posiblesCubrenSolos: false });
    const conLinea = aporteConPosibles(rp, aporte([una(600, "2027-04")], contextoDenim(), rp));
    expect(conLinea).toMatchObject({ quedaTramo: 0, cubreTramo: true });
    const rs = ref({ posibles: { "2027-01": 600 }, incluyeSinOc: false, subflujos: [subflujoDe(HUECO.gama, "GAMA", [100, 0, 0, 0, 0, 0, 0, 0])], resto: [200, 200, 0, 700, 0, 0, 0, 900] });
    expect(aporteConPosibles(rs, aporte([], contextoDenim(), rs))).toBeNull();
    // A3: las compras sin confirmar ya cubren el saldo por sí solas.
    const cubren = ref({ posibles: { "2027-01": 1200 }, incluyeSinOc: false });
    expect(aporteConPosibles(cubren, aporte([], contextoDenim(), cubren))?.posiblesCubrenSolos).toBe(true);
  });

  it("«Repartir como el saldo» y «Usar el saldo»: una entrega por mes con saldo; lo anterior al primer mes permitido se junta allí", () => {
    expect(entregasComoSaldo(r, FECHA_COMPRA)).toEqual([
      { periodo: "2027-01", unidades: 300 },
      { periodo: "2027-02", unidades: 200 },
      { periodo: "2027-04", unidades: 700 },
    ]);
    expect(entregasComoSaldo(r, "2027-02-10")).toEqual([
      { periodo: "2027-03", unidades: 500 },
      { periodo: "2027-04", unidades: 700 },
    ]);
    const b = repartirComoSaldo(lineaVacia("2027-01"), entregasComoSaldo(r, FECHA_COMPRA));
    expect(b).toMatchObject({ unidades: "1200", partir: true });
    expect(b.entregas.map((e) => [e.mes, e.unidades])).toEqual([
      ["2027-01", "300"],
      ["2027-02", "200"],
      ["2027-04", "700"],
    ]);
    expect(usarSaldo({ ...lineaVacia(""), partir: true, entregas: b.entregas }, 1200, "2027-01")).toMatchObject({ unidades: "1200", partir: false, entregas: [], mes: "2027-01" });
  });
});

describe("R-8 · saldo que cambió", () => {
  it("con la tolerancia de un redondeo por mes", () => {
    expect(saldoCambio(1500, 1200, 6)).toEqual({ antes: 1500, ahora: 1200 });
    expect(saldoCambio(1203, 1200, 6)).toBeNull();
    expect(saldoCambio(null, 1200, 6)).toBeNull();
  });
});

describe("R-9 · casos sin referencia", () => {
  const datos = detalleHueco();
  it("sin agrupación no se pide la fila (B1) y «Volver» va a Huecos", () => {
    expect(claveDeContexto(contextoDenim({ agr: null }))).toBeNull();
    expect(estadoReferencia({ conAgrupacion: false, datos: null, cargando: false, error: null, codigo: null })).toEqual({ tipo: "sin_agrupacion" });
    expect(destinoVolver(contextoDenim({ agr: null, volver: null }))).toBe("/compras");
  });

  it("404 fila_no_encontrada es B2; cualquier otro error (sin_cerrada, sin_mes, sin_proyeccion, desconocido, 500, red) es B3 con el mensaje de la API", () => {
    expect(estadoReferencia({ conAgrupacion: true, datos: null, cargando: false, error: "No encontramos esa fila en el flujo.", codigo: "fila_no_encontrada" })).toEqual({ tipo: "no_existe" });
    for (const codigo of ["sin_cerrada", "sin_mes", "sin_proyeccion", "codigo_futuro", null]) {
      expect(estadoReferencia({ conAgrupacion: true, datos: null, cargando: false, error: `mensaje ${codigo}`, codigo })).toEqual({ tipo: "sin_flujo", mensaje: `mensaje ${codigo}` });
    }
  });

  it("mientras carga, «cargando»; con la fila, «lista»", () => {
    expect(estadoReferencia({ conAgrupacion: true, datos: null, cargando: true, error: null, codigo: null })).toEqual({ tipo: "cargando" });
    expect(estadoReferencia({ conAgrupacion: true, datos, cargando: false, error: null, codigo: null })).toEqual({ tipo: "lista", detalle: datos });
  });
});

describe("R-10 · nunca bloquea", () => {
  it("ningún estado del recuadro cambia el cuerpo ni la validación de «Guardar»", () => {
    const cab = { ...cabeceraVacia(FECHA_COMPRA, ""), proveedorId: PROVEEDOR.norte };
    const linea = validarLinea(lineaHueco({ unidades: "1500", mes: "2027-01" }), cat, { nueva: true }).cuerpo!;
    // La validación de la compra no recibe el contexto ni la referencia: su firma es la cabecera, las líneas y (08p, opcional) la forma de pago.
    expect(validarNuevaCompra.length).toBe(2);
    const cuerpo = validarNuevaCompra(cab, [linea], FORMA_PAGO);
    expect(cuerpo.errores).toEqual({});
    // Aunque la compra sobre (cubre y sobran), las compras sin confirmar cubran o el saldo haya cambiado, la línea es la misma.
    const a = aporteAlHueco(ref({ posibles: { "2027-01": 1200 } }), [lineaHueco({ unidades: "1500", mes: "2027-01" })], contextoDenim({ saldoVisto: 5 }), cat);
    expect(a.sobranteTramo).toBeGreaterThan(0);
    expect(validarNuevaCompra(cab, [linea], FORMA_PAGO)).toEqual(cuerpo);
  });
});

describe("R-11 · «Volver al hueco» y limpieza del contexto", () => {
  const hueco = contextoDenim();
  const compra = "40000000-0000-4000-8000-000000000123";

  it("tras guardar, la URL tiene `compra=<id>` y el mismo contexto (sobrevive a una recarga)", () => {
    const q = consultaCompras({ ...PARAMETROS_COMPRAS_VACIOS, nueva: false, compra, hueco });
    const p = leerParametrosCompras(lector(q));
    expect(p.compra).toBe(compra);
    expect(p.hueco).toEqual(hueco);
  });

  it("volver a la lista, abrir otra compra, el importador o «Nueva compra» lo quitan; en la lista se ignora", () => {
    const desde = { ...PARAMETROS_COMPRAS_VACIOS, compra, hueco };
    for (const siguiente of [
      { ...desde, compra: null, hueco: null },
      { ...desde, compra: "40000000-0000-4000-8000-000000000124", hueco: null },
      { ...desde, importar: true, compra: null, hueco: null },
      { ...desde, nueva: true, compra: null, importar: false, hueco: null },
    ]) {
      expect(consultaCompras(siguiente)).not.toMatch(/hueco_|volver=/);
    }
    // Aunque alguien olvide limpiar, en la lista el contexto ni se escribe ni se lee.
    expect(consultaCompras({ ...desde, compra: null })).not.toMatch(/hueco_/);
    expect(leerParametrosCompras(lector(`hueco_gml=${ID.gml}`)).hueco).toBeNull();
  });

  it("el aviso de la compra creada pierde «Volver al hueco» al salir del recorrido (estado del mensaje, no solo la URL)", () => {
    const destino = destinoVolver(hueco);
    const creado = { tono: "exito" as const, texto: "C-000099 quedó en Negociación.", volver: destino };
    /** Lo que pinta el panel: el contexto sale de la URL (como `huecoVolver`) y el aviso pasa por `mensajeEnRecorrido`. */
    const pintado = (p: typeof PARAMETROS_COMPRAS_VACIOS, m: typeof creado | null = creado) => {
      const leido = leerParametrosCompras(lector(consultaCompras(p)));
      return mensajeEnRecorrido(m, leido.hueco ? destinoVolver(leido.hueco) : null);
    };
    // Recién guardada (la única transición que conserva el contexto): el botón está y lleva al hueco; sin cambios, el mismo objeto.
    const enDetalle = { ...PARAMETROS_COMPRAS_VACIOS, compra, hueco };
    expect(pintado(enDetalle)).toBe(creado);
    expect(pintado(enDetalle)?.volver).toBe(destino);
    // «← Volver a la lista», abrir otra compra, el importador, «Nueva compra» o el atrás del navegador a la lista: el aviso queda, el botón no.
    for (const siguiente of [
      { ...enDetalle, compra: null, hueco: null },
      { ...enDetalle, compra: "40000000-0000-4000-8000-000000000124", hueco: null },
      { ...enDetalle, importar: true, compra: null, hueco: null },
      { ...enDetalle, nueva: true, compra: null, importar: false, hueco: null },
      { ...enDetalle, compra: null },
    ]) {
      const m = pintado(siguiente);
      expect(m?.texto).toBe(creado.texto);
      expect(m?.volver).toBeUndefined();
    }
    // Defensa en profundidad: soltarlo en la transición (`mensajeEnRecorrido(m, null)`) deja el estado sin `volver`; volver a entrar no lo revive.
    const soltado = mensajeEnRecorrido(creado, null);
    expect(soltado).toEqual({ ...creado, volver: undefined });
    expect(pintado(enDetalle, soltado)?.volver).toBeUndefined();
    // Los avisos sin `volver` y la ausencia de aviso pasan tal cual.
    const otro: { tono: "exito"; texto: string; volver?: string } = { tono: "exito", texto: "Ingreso confirmado." };
    expect(mensajeEnRecorrido(otro, null)).toBe(otro);
    expect(mensajeEnRecorrido(otro, destino)).toBe(otro);
    expect(mensajeEnRecorrido(null, destino)).toBeNull();
  });

  it("destino: `volver` tal cual; sin él (o inválido, que se descarta al leer), la fila; sin agrupación, Huecos", () => {
    expect(destinoVolver(hueco)).toBe("/compras?estado=falta");
    expect(destinoVolver({ ...hueco, volver: null })).toBe(`/compras/flujo?gml=${ID.gml}&agr=${ID.agr}`);
    const c = leerContextoHueco(lector(`hueco_gml=${ID.gml}&hueco_agr=${ID.agr}&volver=${encodeURIComponent("https://x.y")}`)).contexto!;
    expect(destinoVolver(c)).toBe(`/compras/flujo?gml=${ID.gml}&agr=${ID.agr}`);
    expect(destinoVolver(normalizarContexto(contextoCamisa({ volver: null }), cat))).toBe(`/compras/flujo?gml=${NODO_M8.camisa}&agr=${ID.agr}&eq=${EQ.larga}`);
  });
});

// ─── R-12 · invariante contra `proyectarFila` ───

/** PRNG con semilla fija (mulberry32): las 200 series son siempre las mismas. */
function semilla(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Serie = { demanda: number[]; n: number; stock: number; ingresos: number[]; rango: { imi_min: number; imi_max: number } };

/** `C_m` de una serie, y el de la misma serie con las llegadas `A` sumadas a los ingresos (la estimación debe coincidir con este). */
function conLlegadas(s: Serie, llegadas: readonly number[]) {
  const antes = proyectarFila({ demanda: s.demanda, n: s.n, stock_inicial: s.stock, ingresos: s.ingresos, rango: s.rango }).map((m) => m.compra);
  const despues = proyectarFila({ demanda: s.demanda, n: s.n, stock_inicial: s.stock, ingresos: s.ingresos.map((x, i) => x + (llegadas[i] ?? 0)), rango: s.rango }).map((m) => m.compra);
  return { antes, despues, estimado: simularSaldo(antes, llegadas).queda };
}

const cuadra = (a: readonly number[], b: readonly number[]) => {
  expect(a.length).toBe(b.length);
  a.forEach((x, i) => expect(x, `mes ${i}`).toBeCloseTo(b[i], 6));
};

const demandaPlana = (n: number, d: number) => Array.from({ length: n + 12 }, () => d);

describe("R-12 · la estimación coincide con el flujo (invariante contra proyectarFila)", () => {
  const rango = { imi_min: 4, imi_max: 8 };

  it("stock inicial negativo y meses en quiebre", () => {
    const s: Serie = { demanda: demandaPlana(10, 150), n: 10, stock: -400, ingresos: new Array(10).fill(0), rango };
    const r = conLlegadas(s, [0, 800, 0, 0, 300]);
    expect(r.antes[0]).toBeGreaterThan(0);
    cuadra(r.despues, r.estimado);
  });

  it("llegadas en k'+1 (incluidas las de meses ≤ k' trasladadas allí)", () => {
    const s: Serie = { demanda: demandaPlana(8, 200), n: 8, stock: 500, ingresos: [100, 0, 0, 300, 0, 0, 0, 0], rango };
    const r = conLlegadas(s, [1500]);
    cuadra(r.despues, r.estimado);
    // La estimación de la pantalla ubica lo vencido en k'+1: la misma serie de llegadas.
    const a = aporteAlHueco(ref(), [lineaHueco({ unidades: "1500", mes: "2026-10" })], contextoDenim(), cat);
    expect(a.porComponente.fila[0]).toBe(1500);
  });

  it("varias llegadas con un sobrante que cruza meses sin saldo y demanda cero en algún mes", () => {
    const demanda = [300, 0, 0, 250, 400, 0, 100, 600, ...new Array(12).fill(200)];
    const s: Serie = { demanda, n: 8, stock: 900, ingresos: [0, 0, 200, 0, 0, 0, 0, 0], rango };
    const r = conLlegadas(s, [2500, 0, 0, 100, 0, 0, 900]);
    expect(r.antes.some((c) => c === 0)).toBe(true);
    cuadra(r.despues, r.estimado);
  });

  it("componentes: dos subflujos y un resto; la suma de los `queda` por componente es el saldo de la fila recalculado", () => {
    const n = 9;
    const demanda = Array.from({ length: n + 12 }, (_, i) => 1000 + 50 * Math.sin(i));
    const comp = [
      { parte: 0.3, pct: 40, stock: 200, ingresos: [0, 300, 0, 0, 0, 0, 0, 0, 0], llegadas: [0, 0, 900, 0, 0, 0, 0, 0, 0] },
      { parte: 0.2, pct: 0, stock: -50, ingresos: new Array(n).fill(0), llegadas: [400, 0, 0, 0, 400, 0, 0, 0, 0] },
    ];
    const restoParte = 1 - comp.reduce((a, c) => a + c.parte, 0);
    const resto = { stock: 600, ingresos: [0, 0, 0, 500, 0, 0, 0, 0, 0], llegadas: [0, 1200, 0, 0, 0, 0, 0, 0, 0] };
    const sub = (c: (typeof comp)[number], conA: boolean) =>
      subflujoIntercompany({ demanda, parte: c.parte, stock_inicial: c.stock, ingresos: c.ingresos.map((x, i) => x + (conA ? c.llegadas[i] : 0)), regla: { ...rango, pct_directo: c.pct }, meses: n }).map((m) => m.compra);
    const rest = (conA: boolean) =>
      proyectarFila({ demanda: demanda.map((d) => d * restoParte), n, stock_inicial: resto.stock, ingresos: resto.ingresos.map((x, i) => x + (conA ? resto.llegadas[i] : 0)), rango }).map((m) => m.compra);
    const filaDespues = Array.from({ length: n }, (_, i) => sub(comp[0], true)[i] + sub(comp[1], true)[i] + rest(true)[i]);
    const estimado = Array.from(
      { length: n },
      (_, i) => simularSaldo(sub(comp[0], false), comp[0].llegadas).queda[i] + simularSaldo(sub(comp[1], false), comp[1].llegadas).queda[i] + simularSaldo(rest(false), resto.llegadas).queda[i],
    );
    cuadra(filaDespues, estimado);
  });

  it("200 series aleatorias con semilla fija", () => {
    const azar = semilla(8_2026);
    for (let k = 0; k < 200; k++) {
      const n = 1 + Math.floor(azar() * 18);
      const demanda = Array.from({ length: n + 12 }, () => (azar() < 0.15 ? 0 : Math.round(azar() * 800)));
      const s: Serie = {
        demanda,
        n,
        stock: Math.round(azar() * 6000) - 1500,
        ingresos: Array.from({ length: n }, () => (azar() < 0.3 ? Math.round(azar() * 1500) : 0)),
        rango: { imi_min: 1 + Math.floor(azar() * 5), imi_max: 8 },
      };
      const llegadas = Array.from({ length: n }, () => (azar() < 0.35 ? Math.round(azar() * 3000) : 0));
      const r = conLlegadas(s, llegadas);
      cuadra(r.despues, r.estimado);
    }
  });
});
