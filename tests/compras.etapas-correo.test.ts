import { describe, expect, it } from "vitest";
import {
  argsRegistrarEnvioSa,
  argsRegistrarRespuestaSa,
  argsReservarEnvioSa,
  correoSaDeCompra,
  envioCorreoSaApi,
  envioDeEvento,
  enviosDeRonda,
  errorDeCorreoSa,
  FRENO_REENVIO_MS,
  interpretarResultadoEnvioSa,
  interpretarResultadoReservaSa,
  interpretarResultadoRespuestaSa,
  MOTIVOS_RESPUESTA_SA,
  nombreParaRegistro,
  notaValida,
  puedeCorreoSa,
  reenvioMuySeguido,
  resumenSaPorCorreo,
  revisionEnviada,
  validarEnvioSa,
  validarFechaRespuesta,
  type EnvioSaRegistrado,
} from "@/lib/compras/etapas-correo";

/** Reglas puras del correo a SA (ficha 08h §12, R-31, R-35 a R-41): ronda, freno, permisos, fecha de respuesta y argumentos de las funciones. */

const envio = (at: string, o: Partial<EnvioSaRegistrado> = {}): EnvioSaRegistrado => ({ at, por: "Planner Uno", revision: 1, canal: "automatico", resultado: "enviado", ...o });
const JPA = { estado: "borrador" as const, etapa: "aprobacion_jpa" as const };

describe("envíos de la ronda", () => {
  it("envioDeEvento lee canal, resultado y revisión del `despues`; sin catálogo → null", () => {
    expect(envioDeEvento({ created_at: "2026-12-08T15:00:00Z", usuario_nombre: "P", despues: { canal: "mailto", resultado: "declarado", revision: 3 } })).toEqual({ at: "2026-12-08T15:00:00Z", por: "P", revision: 3, canal: "mailto", resultado: "declarado" });
    expect(envioDeEvento({ created_at: "x", usuario_nombre: null, despues: { canal: "fax", resultado: "enviado" } })).toBeNull();
    expect(envioDeEvento({ created_at: "x", usuario_nombre: null, despues: null })).toBeNull();
  });

  it("la ronda empieza en etapa_desde; la revisión enviada ignora los fallidos", () => {
    const xs = [envio("2026-12-08T16:00:00Z", { resultado: "fallido" }), envio("2026-12-07T10:00:00Z"), envio("2026-12-08T16:30:00Z", { canal: "mailto", resultado: "declarado", revision: 2 }), envio("2026-12-08T17:00:00Z", { resultado: "fallido", revision: 3 })];
    const ronda = enviosDeRonda(xs, "2026-12-08T15:00:00Z");
    expect(ronda.map((e) => e.at)).toEqual(["2026-12-08T16:00:00Z", "2026-12-08T16:30:00Z", "2026-12-08T17:00:00Z"]);
    expect(revisionEnviada(ronda)).toBe(2);
    expect(revisionEnviada([envio("2026-12-08T16:00:00Z", { resultado: "fallido" })])).toBeNull();
  });

  it("correoSaDeCompra: null fuera de «Aprobación JPA» o sin externo; envios = 0 sin enviar; si no, el último de la ronda", () => {
    const c = { ...JPA, etapa_desde: "2026-12-08T15:00:00Z" };
    expect(correoSaDeCompra({ ...c, etapa: "aprobacion_sa" }, true, [])).toBeNull();
    expect(correoSaDeCompra(c, false, [])).toBeNull();
    expect(correoSaDeCompra(c, true, [])).toEqual({ at: null, por: null, revision: null, canal: null, resultado: null, envios: 0 });
    expect(correoSaDeCompra(c, true, [envio("2026-12-08T16:00:00Z"), envio("2026-12-08T17:00:00Z", { resultado: "fallido", canal: "reenvio" })])).toMatchObject({ envios: 2, canal: "reenvio", resultado: "fallido" });
  });
});

describe("R-41 · freno de reenvío", () => {
  const ahora = Date.parse("2026-12-08T16:00:00Z");
  it("un enviado por el servicio hace menos de 10 min frena; a los 10 min ya no; un fallido o un declarado no frenan", () => {
    expect(reenvioMuySeguido([envio("2026-12-08T15:55:00Z")], ahora)).toBe(true);
    expect(reenvioMuySeguido([envio("2026-12-08T15:51:00Z", { canal: "reenvio" })], ahora)).toBe(true);
    expect(reenvioMuySeguido([envio(new Date(ahora - FRENO_REENVIO_MS).toISOString())], ahora)).toBe(false);
    expect(reenvioMuySeguido([envio("2026-12-08T15:59:00Z", { resultado: "fallido" })], ahora)).toBe(false);
    expect(reenvioMuySeguido([envio("2026-12-08T15:59:00Z", { canal: "mailto", resultado: "declarado" })], ahora)).toBe(false);
  });
});

describe("R-31 y R-36 · permisos", () => {
  it("gestores (admin, planner, gerente) en «Aprobación JPA» con externo; el comprador nunca; sin externo, nadie", () => {
    for (const rol of ["admin", "planner", "gerente_compras"] as const) expect(puedeCorreoSa(JPA, { rol }, true)).toEqual({ enviar_sa_correo: true, registrar_sa_correo: true });
    expect(puedeCorreoSa(JPA, { rol: "comprador" }, true)).toEqual({ enviar_sa_correo: false, registrar_sa_correo: false });
    expect(puedeCorreoSa(JPA, { rol: "planner" }, false)).toEqual({ enviar_sa_correo: false, registrar_sa_correo: false });
    expect(puedeCorreoSa({ estado: "borrador", etapa: "propuesta" }, { rol: "planner" }, true).enviar_sa_correo).toBe(false);
    expect(puedeCorreoSa({ estado: "confirmada", etapa: "oc_emitida" }, { rol: "admin" }, true).registrar_sa_correo).toBe(false);
  });
});

describe("validaciones previas (mismo orden que la 0054)", () => {
  it("validarEnvioSa: compra_cambio → no_espera_sa → sin_sa_externo", () => {
    expect(validarEnvioSa({ revision: 2, ...JPA }, 1, false)).toBe("compra_cambio");
    expect(validarEnvioSa({ revision: 2, estado: "borrador", etapa: "negociacion" }, 2, false)).toBe("no_espera_sa");
    expect(validarEnvioSa({ revision: 2, ...JPA }, 2, false)).toBe("sin_sa_externo");
    expect(validarEnvioSa({ revision: 2, ...JPA }, 2, true)).toBeNull();
  });

  it("validarFechaRespuesta: futura (5 min de tolerancia) y anterior a JPA (al minuto); NO depende del envío (QA n.º 1)", () => {
    const ctx = { ahora_ms: Date.parse("2026-12-08T18:00:00Z"), etapa_desde: "2026-12-08T15:00:40Z" };
    expect(validarFechaRespuesta("2026-12-08T18:05:00Z", ctx)).toBeNull();
    expect(validarFechaRespuesta("2026-12-08T18:05:01Z", ctx)).toEqual({ causa: "futura", limite: "2026-12-08T18:05:00.000Z" });
    expect(validarFechaRespuesta("2026-12-08T14:59:59Z", ctx)).toEqual({ causa: "anterior_a_jpa", limite: "2026-12-08T15:00:00.000Z" });
    // El caso de Javier: el correo salió desde su Outlook a las 10:00 sin pasar por Vector2, Samuel respondió OK a las 10:30 y se anota a las 11:00.
    expect(validarFechaRespuesta("2026-12-08T10:30:00-05:00", { ahora_ms: Date.parse("2026-12-08T16:00:00Z"), etapa_desde: "2026-12-08T14:55:00Z" })).toBeNull();
    expect(validarFechaRespuesta("2026-12-08T15:00:00Z", ctx)).toBeNull();
    expect(validarFechaRespuesta("2026-12-08T10:55:00-05:00", ctx)).toBeNull();
    expect(validarFechaRespuesta("no", ctx)?.causa).toBe("futura");
  });

  it("notaValida: 1 a 300 recortada", () => {
    expect(notaValida("  ")).toBe(false);
    expect(notaValida(null)).toBe(false);
    expect(notaValida("OK")).toBe(true);
    expect(notaValida("x".repeat(301))).toBe(false);
  });
});

describe("argumentos de las funciones SQL (sin correos en el registro)", () => {
  it("argsRegistrarEnvioSa: para y cc con nombres sin «@» (máx. 20)", () => {
    const a = argsRegistrarEnvioSa("c1", 3, { canal: "automatico", resultado: "enviado", formato: "SA-1", para: ["rosa@externo.pe", "  Luis  Pérez "], cc: Array.from({ length: 25 }, (_, i) => `N${i}`), mensaje_id: "m1" }, { perfil_id: "p2", nombre: "Jefa" });
    expect(a).toMatchObject({ p_compra: "c1", p_revision: 3, p_actor: { perfil_id: "p2", nombre: "Jefa" } });
    expect(a.p_detalle.para).toEqual(["rosa", "Luis Pérez"]);
    expect(a.p_detalle.cc).toHaveLength(20);
    expect(JSON.stringify(a)).not.toContain("@");
    expect(nombreParaRegistro("@x.pe")).toBe("Sin nombre");
    expect(nombreParaRegistro("   ")).toBe("Sin nombre");
  });

  it("argsRegistrarRespuestaSa recorta la nota", () => {
    expect(argsRegistrarRespuestaSa("c1", { revision: 2, respuesta: "devolver", aprobador_id: "a1", respuesta_at: "2026-12-08T15:00:00-05:00", nota: "  Bajar 50 u " }, { perfil_id: "p1", nombre: "P" })).toEqual({
      p_compra: "c1",
      p_revision: 2,
      p_respuesta: "devolver",
      p_aprobador: "a1",
      p_respuesta_at: "2026-12-08T15:00:00-05:00",
      p_nota: "Bajar 50 u",
      p_actor: { perfil_id: "p1", nombre: "P" },
    });
  });

  it("argsReservarEnvioSa y interpretarResultadoReservaSa: ok con intento; sin intento_id no hay reserva; motivos del freno y del tope", () => {
    expect(argsReservarEnvioSa("c1", 4, "reenvio", { perfil_id: "p1", nombre: "P" })).toEqual({ p_compra: "c1", p_revision: 4, p_canal: "reenvio", p_actor: { perfil_id: "p1", nombre: "P" } });
    expect(interpretarResultadoReservaSa({ ok: true, intento_id: "i1" })).toEqual({ ok: true, intento_id: "i1" });
    expect(interpretarResultadoReservaSa({ ok: true })).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoReservaSa({ ok: false, motivo: "reenvio_muy_seguido", detalle: { desde: "x" } })).toEqual({ ok: false, motivo: "reenvio_muy_seguido", etapa: null });
    expect(interpretarResultadoReservaSa({ ok: false, motivo: "demasiados_fallos" })).toMatchObject({ motivo: "demasiados_fallos" });
    expect(interpretarResultadoReservaSa({ ok: false, motivo: "no_espera_sa", detalle: { etapa: "negociacion" } })).toEqual({ ok: false, motivo: "no_espera_sa", etapa: "negociacion" });
    expect(interpretarResultadoReservaSa({ ok: false, motivo: "otro" })).toMatchObject({ motivo: "desconocido" });
    expect(interpretarResultadoReservaSa(null)).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoEnvioSa({ ok: false, motivo: "intento_invalido" })).toMatchObject({ ok: false, motivo: "intento_invalido" });
  });

  it("interpretar resultados: ok, motivos del catálogo, desconocido y la fecha con mínimo o máximo", () => {
    expect(interpretarResultadoEnvioSa({ ok: true, evento_id: "e1", revision: 4 })).toEqual({ ok: true, evento_id: "e1", revision: 4 });
    expect(interpretarResultadoEnvioSa({ ok: false, motivo: "no_espera_sa", detalle: { etapa: "aprobacion_sa" } })).toEqual({ ok: false, motivo: "no_espera_sa", etapa: "aprobacion_sa" });
    expect(interpretarResultadoEnvioSa("x")).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoRespuestaSa({ ok: false, motivo: "fecha_respuesta_invalida", detalle: { causa: "anterior_a_jpa", minimo: "2026-12-08T15:00:00+00:00" } })).toEqual({
      ok: false,
      motivo: "fecha_respuesta_invalida",
      etapa: null,
      fecha: { causa: "anterior_a_jpa", limite: "2026-12-08T15:00:00+00:00" },
    });
    expect(interpretarResultadoRespuestaSa({ ok: false, motivo: "fecha_respuesta_invalida", detalle: { causa: "futura", maximo: "M" } })).toMatchObject({ fecha: { causa: "futura", limite: "M" } });
    expect(interpretarResultadoRespuestaSa({ ok: true, revision: 5, etapa: "aprobacion_sa", revision_enviada: 4 })).toEqual({ ok: true, revision: 5, etapa: "aprobacion_sa", revision_enviada: 4 });
  });
});

describe("errores y textos para la pantalla", () => {
  it("cada motivo con su status y un mensaje en castellano", () => {
    expect(errorDeCorreoSa("reenvio_muy_seguido")).toMatchObject({ status: 429, codigo: "reenvio_muy_seguido" });
    expect(errorDeCorreoSa("correo_no_configurado")).toMatchObject({ status: 409 });
    expect(errorDeCorreoSa("sin_permiso", { que: "registrar" }).mensaje).toContain("registran la respuesta");
    expect(errorDeCorreoSa("no_espera_sa", { etapa: "oc_emitida" }).mensaje).toContain("«OC emitida»");
    expect(errorDeCorreoSa("no_encontrada")).toMatchObject({ status: 404, codigo: "compra_no_encontrada" });
    expect(errorDeCorreoSa("fecha_respuesta_invalida", { fecha: { causa: "anterior_a_jpa", limite: "2026-12-08T14:40:00Z" } })).toMatchObject({
      status: 400,
      detalle: { causa: "anterior_a_jpa", limite: "2026-12-08T14:40:00Z" },
      mensaje: expect.stringContaining("(08/12/2026 09:40)"),
    });
    for (const m of ["sin_sa_externo", "no_es_aprobador", "aprobador_inactivo", "externo_con_cuenta", "compra_cambio", "transicion_invalida"] as const) expect(errorDeCorreoSa(m).status, m).toBe(409);
    expect(errorDeCorreoSa("demasiados_fallos")).toMatchObject({ status: 429, codigo: "demasiados_fallos", mensaje: expect.stringContaining("desde tu correo") });
    expect(errorDeCorreoSa("intento_invalido")).toMatchObject({ status: 500, codigo: "error_interno" });
    // QA n.º 1: anotar el OK ya no exige un envío registrado.
    expect(MOTIVOS_RESPUESTA_SA as readonly string[]).not.toContain("sin_envio_sa");
    expect(errorDeCorreoSa("desconocido").status).toBe(500);
  });

  it("envioCorreoSaApi: nombres, sin correos, una frase para cada resultado", () => {
    expect(envioCorreoSaApi({ resultado: "enviado" }, ["Rosa"], ["C1", "JPA"]).mensaje).toBe("Se envió el correo a SA (Rosa) con copia a C1 y JPA.");
    expect(envioCorreoSaApi({ resultado: "fallido", codigo: "tiempo_agotado" }, ["Rosa"], []).mensaje).toContain("no respondió a tiempo");
    expect(envioCorreoSaApi({ resultado: "sin_sa_externo" }, ["X"], ["Y"])).toMatchObject({ para: [], cc: [] });
    expect(envioCorreoSaApi({ resultado: "no_configurado" }, ["Rosa"], []).resultado).toBe("no_configurado");
    expect(envioCorreoSaApi({ resultado: "fallido", codigo: "preparacion" }, ["Rosa"], []).mensaje).toBe("no se pudo preparar el correo");
    expect(envioCorreoSaApi({ resultado: "fallido", codigo: "demasiados_fallos" }, ["Rosa"], []).mensaje).toContain("última hora");
  });

  it("resumenSaPorCorreo: solo gestores y con externo; cuenta las sin envío y las fallidas", () => {
    const base = { ...JPA, etapa_desde: "2026-12-08T15:00:00Z" };
    const compras = [
      { ...base, envios: [] },
      { ...base, envios: [envio("2026-12-08T16:00:00Z", { resultado: "fallido" })] },
      { ...base, envios: [envio("2026-12-08T16:00:00Z")] },
      { ...base, etapa: "negociacion" as const, envios: [] },
    ];
    expect(resumenSaPorCorreo(compras, true, true)).toEqual({ esperando: 3, sin_enviar: 1, fallidos: 1 });
    expect(resumenSaPorCorreo(compras, true, false)).toEqual({ esperando: 0, sin_enviar: 0, fallidos: 0 });
    expect(resumenSaPorCorreo(compras, false, true)).toEqual({ esperando: 0, sin_enviar: 0, fallidos: 0 });
  });
});
