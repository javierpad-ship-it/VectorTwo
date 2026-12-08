import { describe, expect, it } from "vitest";
import {
  cambiosDesdeFoto,
  comoResultadoFoto,
  corteAtrasado,
  cubreDe,
  destinosDeEscritura,
  elegirProyeccionDeCompras,
  enTrabajoPorDefecto,
  MENSAJE_FOTO_SOLO_LECTURA,
  MENSAJES_VIVA,
  conSellosDeViva,
  mensajeSinProyeccion,
  proyeccionQueUsaComprasDeLista,
  rechazoAvanzarCorte,
  rechazoDeFoto,
  rechazoFoto,
  tipoFotoDe,
  totalesDeResumen,
  vivaDeLista,
  type ProyeccionElegible,
} from "@/lib/proyeccion/viva-reglas";

/** 07k (E1): las reglas puras de la proyección viva (§3.1 resolutor, R6, R13, R14, §3.4 fotos, §5.3 avanzar el corte). */

type P = ProyeccionElegible & { nombre?: string };
const p = (id: string, o: Partial<P> = {}): P => ({ id, estado: "en_trabajo", anio_en_curso: 2026, activo: true, updated_at: "2026-11-01T10:00:00Z", es_viva: false, foto_motivo: null, ...o });
const viva = (o: Partial<P> = {}) => ({ ...p("viva", { es_viva: true, ...o }), calculando: false, calculo_incompleto: false });

describe("cubreDe (regla 33 de M8)", () => {
  it("el año propio, el siguiente o ninguno", () => {
    expect(cubreDe(2026, 2026)).toBe("en_curso");
    expect(cubreDe(2026, 2027)).toBe("siguiente");
    expect(cubreDe(2026, 2028)).toBeNull();
    expect(cubreDe(2026, 2025)).toBeNull();
  });
});

describe("vivaDeLista", () => {
  it("solo la marcada, en trabajo y activa", () => {
    expect(vivaDeLista([p("a"), p("b", { es_viva: true })])?.id).toBe("b");
    expect(vivaDeLista([p("a"), p("b")])).toBeNull();
    expect(vivaDeLista([p("b", { es_viva: true, activo: false })])).toBeNull();
    expect(vivaDeLista([p("b", { es_viva: true, estado: "archivada" })])).toBeNull();
  });
});

describe("elegirProyeccionDeCompras (§3.1, R6, R14)", () => {
  const foto = p("foto", { estado: "archivada", foto_motivo: "mensual" });

  it("con viva al día: la viva, aunque haya foto de referencia", () => {
    const e = elegirProyeccionDeCompras({ anio: 2026, viva: viva(), fotoReferencia: foto, cerradas: [] });
    expect(e).toMatchObject({ fuente: "viva", motivo_foto: null, cubre: "en_curso" });
    expect(e?.proyeccion.id).toBe("viva");
  });

  it("R14: calculando o con el cálculo incompleto, la foto de referencia", () => {
    expect(elegirProyeccionDeCompras({ anio: 2026, viva: { ...viva(), calculando: true }, fotoReferencia: foto, cerradas: [] })).toMatchObject({
      fuente: "foto_referencia",
      motivo_foto: "calculando",
      proyeccion: { id: "foto" },
    });
    expect(elegirProyeccionDeCompras({ anio: 2027, viva: { ...viva(), calculo_incompleto: true }, fotoReferencia: foto, cerradas: [] })).toMatchObject({
      fuente: "foto_referencia",
      motivo_foto: "calculo_incompleto",
      cubre: "siguiente",
    });
  });

  it("R6: sin foto de referencia, la viva aunque esté calculando", () => {
    expect(elegirProyeccionDeCompras<P>({ anio: 2026, viva: { ...viva(), calculando: true }, fotoReferencia: null, cerradas: [] })).toMatchObject({ fuente: "viva", motivo_foto: null });
  });

  it("con viva que no cubre el año: null (404 sin_proyeccion), sin mirar las cerradas", () => {
    expect(elegirProyeccionDeCompras({ anio: 2028, viva: viva(), fotoReferencia: null, cerradas: [p("c", { estado: "cerrada", anio_en_curso: 2028 })] })).toBeNull();
  });

  it("sin viva (transición): la cerrada del año; si no, la del año anterior (cubre = siguiente); si no, null", () => {
    const c26 = p("c26", { estado: "cerrada" });
    const c25 = p("c25", { estado: "cerrada", anio_en_curso: 2025 });
    expect(elegirProyeccionDeCompras({ anio: 2026, viva: null, fotoReferencia: null, cerradas: [c26, c25] })).toMatchObject({ fuente: "cerrada_transicion", cubre: "en_curso", proyeccion: { id: "c26" } });
    expect(elegirProyeccionDeCompras({ anio: 2026, viva: null, fotoReferencia: null, cerradas: [c25] })).toMatchObject({ cubre: "siguiente", proyeccion: { id: "c25" } });
    expect(elegirProyeccionDeCompras({ anio: 2026, viva: null, fotoReferencia: null, cerradas: [p("t", { estado: "en_trabajo" })] })).toBeNull();
  });
});

describe("proyeccionQueUsaComprasDeLista (M14 y 07i)", () => {
  const publicados = ["2026-09", "2026-10", "2026-11"];
  it("con viva: la viva (aunque haya cerradas y una en trabajo más reciente)", () => {
    const lista = [p("t", { updated_at: "2026-12-01T00:00:00Z" }), p("viva", { es_viva: true }), p("c", { estado: "cerrada" })];
    expect(proyeccionQueUsaComprasDeLista(lista, publicados, "2026-12-07")).toMatchObject({ ultimoPublicado: "2026-11", usaCompras: { id: "viva" } });
  });
  it("sin viva: la cerrada de siempre; sin meses publicados, ninguna", () => {
    const lista = [p("t"), p("c", { estado: "cerrada" })];
    expect(proyeccionQueUsaComprasDeLista(lista, publicados, "2026-12-07").usaCompras?.id).toBe("c");
    expect(proyeccionQueUsaComprasDeLista(lista, [], "2026-12-07")).toEqual({ ultimoPublicado: null, usaCompras: null });
  });
});

describe("R13: destinos de la Mesa y la «en trabajo» por defecto eligen la viva", () => {
  const preparacion = p("prep", { anio_en_curso: 2027, updated_at: "2026-12-05T00:00:00Z" });
  const otra = p("otra", { updated_at: "2026-12-04T00:00:00Z" });

  it("destinosDeEscritura: con viva, solo la viva de ese año (una en preparación nunca)", () => {
    const lista = [preparacion, otra, p("viva", { es_viva: true })];
    expect(destinosDeEscritura(lista, 2026).map((x) => x.id)).toEqual(["viva"]);
    expect(destinosDeEscritura(lista, 2027)).toEqual([]);
  });

  it("destinosDeEscritura: sin viva, la regla de antes (en trabajo del año, la modificada más recientemente primero)", () => {
    const lista = [p("a", { updated_at: "2026-12-01T10:00:00Z" }), p("c", { updated_at: "2026-12-01T12:00:00Z" }), p("x", { estado: "cerrada" }), p("i", { activo: false })];
    expect(destinosDeEscritura(lista, 2026).map((x) => x.id)).toEqual(["c", "a"]);
  });

  it("enTrabajoPorDefecto: la viva (filtrando año si se pide); sin viva, la en trabajo más reciente", () => {
    expect(enTrabajoPorDefecto([preparacion, otra, p("viva", { es_viva: true })])?.id).toBe("viva");
    expect(enTrabajoPorDefecto([preparacion, p("viva", { es_viva: true })], 2027)).toBeNull();
    expect(enTrabajoPorDefecto([otra, preparacion])?.id).toBe("prep");
    expect(enTrabajoPorDefecto([otra, preparacion], 2026)?.id).toBe("otra");
  });
});

describe("fotos (§3.4)", () => {
  it("tipoFotoDe: la cerrada anterior se muestra como mensual", () => {
    expect(tipoFotoDe("cerrada_anterior")).toBe("mensual");
    expect(tipoFotoDe("mensual")).toBe("mensual");
    expect(tipoFotoDe("manual")).toBe("manual");
    expect(tipoFotoDe("aprobacion")).toBe("aprobacion");
    expect(tipoFotoDe("cierre_anio")).toBe("cierre_anio");
    expect(tipoFotoDe(null)).toBeNull();
    expect(tipoFotoDe("otra")).toBeNull();
  });

  it("rechazoFoto: 409 archivada con «Es una foto: solo lectura.»", () => {
    expect(rechazoFoto({ foto_motivo: "mensual" })).toEqual({ status: 409, codigo: "archivada", mensaje: MENSAJE_FOTO_SOLO_LECTURA });
    expect(rechazoFoto({ foto_motivo: null })).toBeNull();
    expect(rechazoFoto({})).toBeNull();
  });

  it("rechazoDeFoto: FT001 a FT004 a 409 con su código; otro SQLSTATE, null", () => {
    expect(rechazoDeFoto("FT001")).toMatchObject({ status: 409, codigo: "calculo_en_curso" });
    expect(rechazoDeFoto("FT002")).toMatchObject({ status: 409, codigo: "no_es_viva" });
    expect(rechazoDeFoto("FT003")).toMatchObject({ status: 409, codigo: "payload_invalido" });
    expect(rechazoDeFoto("FT004")).toMatchObject({ status: 409, codigo: "nombre_repetido", mensaje: MENSAJES_VIVA.nombre_repetido });
    expect(rechazoDeFoto("23505")).toBeNull();
    expect(rechazoDeFoto(undefined)).toBeNull();
  });

  it("comoResultadoFoto: exige foto_id; lo demás con valores por defecto", () => {
    expect(comoResultadoFoto({ foto_id: "f", repetida: true, reutilizada: false, huella: "h", anio: 2026, periodo: "2026-11-01" })).toEqual({
      foto_id: "f",
      repetida: true,
      reutilizada: false,
      huella: "h",
      anio: 2026,
      periodo: "2026-11-01",
    });
    expect(comoResultadoFoto({ foto_id: "f" })).toEqual({ foto_id: "f", repetida: false, reutilizada: false, huella: null, anio: null, periodo: null });
    expect(comoResultadoFoto({ repetida: true })).toBeNull();
    expect(comoResultadoFoto(null)).toBeNull();
    expect(comoResultadoFoto([])).toBeNull();
  });
});

describe("avanzar el corte (§5.3)", () => {
  const base = { esViva: true, hastaActual: "2026-09-01", hastaPedido: null, kPrima: "2026-11", anioEnCurso: 2026 };
  it("por defecto hasta k'", () => expect(rechazoAvanzarCorte(base)).toBeNull());
  it("a un mes intermedio", () => expect(rechazoAvanzarCorte({ ...base, hastaPedido: "2026-10" })).toBeNull());
  it("no es la viva → no_es_viva", () => expect(rechazoAvanzarCorte({ ...base, esViva: false })?.codigo).toBe("no_es_viva"));
  it("sin meses publicados → sin_mes", () => expect(rechazoAvanzarCorte({ ...base, kPrima: null })?.codigo).toBe("sin_mes"));
  it("más allá de k' → hasta_periodo_sin_cargar", () => expect(rechazoAvanzarCorte({ ...base, hastaPedido: "2026-12" })?.codigo).toBe("hasta_periodo_sin_cargar"));
  it("otro año (lo resuelve el cambio de año) → hasta_fuera_de_rango", () =>
    expect(rechazoAvanzarCorte({ ...base, kPrima: "2027-01", hastaPedido: "2027-01" })?.codigo).toBe("hasta_fuera_de_rango"));
  it("igual o anterior al corte → ya_al_dia", () => {
    expect(rechazoAvanzarCorte({ ...base, hastaActual: "2026-11-01" })?.codigo).toBe("ya_al_dia");
    expect(rechazoAvanzarCorte({ ...base, hastaPedido: "2026-08" })?.codigo).toBe("ya_al_dia");
  });
  it("todos los rechazos son 409", () => {
    for (const r of [rechazoAvanzarCorte({ ...base, esViva: false }), rechazoAvanzarCorte({ ...base, kPrima: null }), rechazoAvanzarCorte({ ...base, hastaPedido: "2026-12" })]) expect(r?.status).toBe(409);
  });
  it("corteAtrasado", () => {
    expect(corteAtrasado("2026-09-01", "2026-11")).toBe(true);
    expect(corteAtrasado("2026-11-01", "2026-11")).toBe(false);
    expect(corteAtrasado("2026-11-01", null)).toBe(false);
  });
});

describe("totales y cambios desde la foto", () => {
  it("totalesDeResumen lee resumen.totales[año].total e ignora lo raro", () => {
    const t = totalesDeResumen({ totales: { "2026": { total: 787829 }, "2027": { total: 1010895.4 }, otro: { total: 1 }, "2028": { total: "x" } } });
    expect([...t.entries()]).toEqual([
      [2026, 787829],
      [2027, 1010895.4],
    ]);
    expect(totalesDeResumen(null).size).toBe(0);
    expect(totalesDeResumen({ totales: null }).size).toBe(0);
  });

  it("cambiosDesdeFoto: Δ redondeado por año, en orden, con los años de las dos", () => {
    const vivaT = new Map([
      [2026, 787829],
      [2027, 1010895],
    ]);
    const fotoT = new Map([
      [2026, 771112],
      [2027, 946455.4],
      [2025, 10],
    ]);
    expect(cambiosDesdeFoto(vivaT, fotoT)).toEqual([
      { anio: 2025, delta_u: -10 },
      { anio: 2026, delta_u: 16717 },
      { anio: 2027, delta_u: 64440 },
    ]);
  });
});

describe("404 sin_proyeccion y sellos del Flujo según haya viva", () => {
  it("sin viva pide cerrar la proyección del año; con viva dice que la viva no cubre los meses", () => {
    expect(mensajeSinProyeccion(null)).toBe(MENSAJES_VIVA.sin_proyeccion);
    expect(mensajeSinProyeccion(null, 2027)).toContain("Cierra la del año");
    expect(mensajeSinProyeccion({ anio_en_curso: 2026 })).toBe("La proyección viva (2026) no cubre los meses que mira Compras. Revísala en Proyección.");
    expect(mensajeSinProyeccion({ anio_en_curso: 2026 }, 2028)).toBe("La proyección viva (2026) no cubre 2028. Revísala en Proyección.");
    expect(mensajeSinProyeccion({ anio_en_curso: 2026 })).not.toContain("Cierra");
  });

  it("los sellos existen con la viva o su foto; no antes del paso ni sin fuente", () => {
    expect(conSellosDeViva("viva")).toBe(true);
    expect(conSellosDeViva("foto_referencia")).toBe(true);
    expect(conSellosDeViva("cerrada_transicion")).toBe(false);
    expect(conSellosDeViva(null)).toBe(false);
    expect(conSellosDeViva(undefined)).toBe(false);
  });
});
