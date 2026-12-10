import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compraApiC12 } from "./compras.fixture";
import { vistaTabla, vistaTarjetas } from "./registro.soporte";
import { ExternosSa, PasoAprobadores } from "../src/app/(app)/administracion/aprobadores/aprobadores-panel";
import { AvisoAprobacionesVista } from "../src/components/compras/aviso-aprobaciones";
import { DetalleCompra } from "../src/components/compras/detalle-compra";
import { VistaCorreoSa } from "../src/components/compras/dialogo-correo-sa";
import { DialogoRespuestaSa } from "../src/components/compras/dialogo-respuesta-sa";
import { LineaDePasos } from "../src/components/compras/linea-pasos";
import { ListaCompras } from "../src/components/compras/lista-compras";
import {
  avisoAprobacionJpa,
  avisoRevisionDistinta,
  avisosRespuestaSa,
  cuerpoRespuestaSa,
  errorExternoSa,
  errorFechaDeApi,
  estadoCorreoSa,
  externosElegibles,
  HREF_SA_POR_CORREO,
  isoALimaLocal,
  limaLocalAIso,
  textoBotonEnviarSa,
  dialogoTrasAprobarJpa,
  ESTILO_VISTA_PREVIA,
  htmlVistaPrevia,
  textoConfirmarQuitarExterno,
  textoCorreoSaDetalle,
  textoEnvioAutomatico,
  textoRespuestaHecha,
  textoSaPorCorreoInicio,
  textoTrasRespaldo,
  textoUltimoEnvio,
  vistaPreviaRespuestaSa,
} from "../src/components/compras/vista-correo-sa";
import { avisosAprobacion, avisosSinAprobador, botonesEtapa, lineaDePasos, notaEtapa, textoAprobadoresSa, textoCambioEtapa, textoSaPorCorreo } from "../src/components/compras/vista-etapas";
import type { AprobadoresApi, AprobadorExternoApi, CompraApi, CorreoSaApi, CorreoSaCompraApi, EtapaCambioApi, EnvioCorreoSaApi } from "../src/lib/compras/tipos-api";
import { instantePantalla } from "../src/lib/formato";

/**
 * Ficha 08h §12.6 (pantalla del agregado «Aprobación de SA por correo»): el aviso al aprobar JPA, «Correo a SA: …» en la lista y el detalle,
 * los botones según `puede`, la línea de pasos y el historial con «por correo», el diálogo de envío (vista previa en un iframe sin scripts),
 * el de respuesta (hora de Lima, nota obligatoria, errores con su límite), el aviso de Inicio y los externos en Administración.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

let n = 0;
function cambio(x: Partial<EtapaCambioApi>): EtapaCambioApi {
  n += 1;
  return { id: `ec-${n}`, accion: "crear", desde: null, hacia: "negociacion", motivo: null, en_sustitucion: false, sin_aprobacion: false, revision: 1, usuario_nombre: "Comprador Uno", rol: "comprador", created_at: "2026-12-01T15:00:00Z", ...x };
}

const PROPUESTA = cambio({ accion: "proponer", desde: "negociacion", hacia: "propuesta" });
const APROBO_JPA = cambio({ accion: "aprobar_jpa", desde: "propuesta", hacia: "aprobacion_jpa", usuario_nombre: "Javier JPA", rol: "admin", created_at: "2026-12-08T14:40:00Z" });

const SOFIA: AprobadorExternoApi = { id: "x-sofia", externo: true, perfil_id: null, nombre: "Sofía Aranda", email: "sofia@ejemplo.test", activo: true };

function correo(x: Partial<CorreoSaCompraApi> = {}): CorreoSaCompraApi {
  return { at: "2026-12-08T14:41:00Z", por: "Javier JPA", revision: 8, canal: "automatico", resultado: "enviado", envios: 1, ...x };
}

function enJpa(extra: Partial<CompraApi> = {}, puede: Partial<CompraApi["puede"]> = {}): CompraApi {
  const c = compraApiC12();
  return {
    ...c,
    estado: "borrador",
    confirmada_por: null,
    etapa: "aprobacion_jpa",
    etapa_desde: "2026-12-08T14:40:30Z",
    revision: 8,
    etapas: [cambio({}), PROPUESTA, APROBO_JPA],
    correo_sa: correo(),
    puede: { ...c.puede, confirmar: false, editar: false, ...puede },
    ...extra,
  };
}

function aprobadores(extra: Partial<AprobadoresApi> = {}): AprobadoresApi {
  return {
    jpa: [{ id: "a-jpa", externo: false, perfil_id: "p-jpa", nombre: "Javier JPA", email: "jpa@ejemplo.test", activo: true }],
    sa: [],
    externos_sa: [SOFIA],
    candidatos: [],
    ...extra,
  };
}

const CORREO_API: CorreoSaApi = {
  formato: "SA-1",
  revision: 8,
  servicio_configurado: false,
  para: [{ nombre: "Sofía Aranda", email: "sofia@ejemplo.test" }],
  cc: [
    { nombre: "Carla Quispe", email: "carla@ejemplo.test" },
    { nombre: "Javier JPA", email: "jpa@ejemplo.test" },
  ],
  asunto: "Vector2 · Aprobación SA · C-000012 · Proveedor & Cía · USD 3,000.00",
  texto: "Hola, Sofía Aranda:\n\nResponde OK para aprobar, o indica qué cambiar.",
  html: '<table><tr><td>Proveedor &amp; Cía &lt;b&gt;</td></tr></table>',
  mailto: "mailto:sofia%40ejemplo.test?cc=carla%40ejemplo.test&subject=Vector2&body=Pega%20aqu%C3%AD",
  cabe_en_enlace: false,
  texto_para_copiar: "Para: sofia@ejemplo.test\nCC: carla@ejemplo.test\nAsunto: Vector2\n\nHola",
  avisos: ["lineas_sin_costo"],
  ultimo_envio: { at: "2026-12-08T14:41:00Z", por: "Javier JPA", revision: 7, canal: "automatico", resultado: "fallido" },
};

describe("hora de Lima del OK de SA (datetime-local sin segundos ↔ ISO con zona)", () => {
  it("convierte ida y vuelta con -05:00 y rechaza lo que no es una fecha", () => {
    expect(limaLocalAIso("2026-12-08T10:32")).toBe("2026-12-08T10:32:00-05:00");
    expect(isoALimaLocal("2026-12-08T15:32:00Z")).toBe("2026-12-08T10:32");
    expect(isoALimaLocal(limaLocalAIso("2026-01-01T00:05") ?? "")).toBe("2026-01-01T00:05");
    for (const malo of ["", "2026-12-08", "2026-12-08T10:32:15", "2026-02-31T10:00", "2026-13-01T10:00", "ayer"]) expect(limaLocalAIso(malo), malo).toBeNull();
    expect(isoALimaLocal("no-es-fecha")).toBe("");
  });
});

describe("«Correo a SA: …» en la lista y el detalle", () => {
  it("sin enviar, falló o enviado hace N días; nada si la compra no espera a un SA externo", () => {
    expect(estadoCorreoSa(null, "2026-12-10")).toBeNull();
    expect(estadoCorreoSa(undefined, "2026-12-10")).toBeNull();
    expect(estadoCorreoSa(correo({ envios: 0, at: null, resultado: null, canal: null, por: null, revision: null }), "2026-12-10")).toMatchObject({ codigo: "sin_enviar", texto: "Correo a SA: sin enviar" });
    expect(estadoCorreoSa(correo({ resultado: "fallido" }), "2026-12-10")).toMatchObject({ codigo: "fallido", texto: "Correo a SA: falló", tono: "alerta" });
    expect(estadoCorreoSa(correo(), "2026-12-10")?.texto).toBe("Correo a SA: enviado hace 2 días");
    expect(estadoCorreoSa(correo({ resultado: "declarado", canal: "mailto" }), "2026-12-08")?.texto).toBe("Correo a SA: enviado hoy");
  });

  it("el detalle dice quién y cómo, y avisa si la compra cambió después del correo", () => {
    expect(textoCorreoSaDetalle(correo(), "2026-12-09", 8)).toEqual({ texto: "Correo a SA: enviado hace 1 día (por Javier JPA, automáticamente al aprobar JPA · rev. 8).", tono: "neutro" });
    const cambiada = textoCorreoSaDetalle(correo({ canal: "mailto", resultado: "declarado", por: "Pablo Ríos" }), "2026-12-09", 9);
    expect(cambiada?.tono).toBe("aviso");
    expect(cambiada?.texto).toContain("desde su correo");
    expect(cambiada?.texto).toContain("(rev. 8 → 9)");
    expect(textoCorreoSaDetalle(correo({ resultado: "fallido" }), "2026-12-09", 8)?.texto).toMatch(/^Correo a SA: último envío fallido/);
    expect(textoCorreoSaDetalle(correo({ envios: 0, resultado: null, at: null }), "2026-12-09", 8)?.texto).toMatch(/^Correo a SA: sin enviar/);
    expect(avisoRevisionDistinta(8, 8)).toBeNull();
    expect(avisoRevisionDistinta(null, 8)).toBeNull();
  });

  it("la lista muestra la segunda línea en texto, debajo del rótulo", () => {
    const h = html(createElement(ListaCompras, { compras: [enJpa({ correo_sa: correo({ resultado: "fallido" }) })], enlace: () => "#", hoy: "2026-12-10" }));
    // UX 5 (§3.9): la tabla y las tarjetas van las dos en el HTML; el estado del correo sale en cada una.
    for (const [vista, s] of [["tabla", vistaTabla(h)], ["tarjetas", vistaTarjetas(h)]] as const) expect(s, vista).toContain("Correo a SA: falló");
  });

  it("el detalle pinta el estado del correo y los botones de SA por correo según `puede`", () => {
    const c = enJpa({}, { enviar_sa_correo: true, registrar_sa_correo: true });
    const h = html(createElement(DetalleCompra, { compra: c, puedeEscribir: true, hoy: "2026-12-10", onEtapa: noop, aprobadores: aprobadores(), onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));
    for (const t of ["Correo a SA: enviado hace 2 días", "Registrar aprobación de SA (por correo)…", "Reenviar a SA…", "Registrar devolución de SA (por correo)…", "Sofía Aranda, por correo"]) expect(h, t).toContain(t);
    // El comprador (sin `puede`) ve el estado, sin los botones.
    const comprador = html(createElement(DetalleCompra, { compra: enJpa(), puedeEscribir: false, hoy: "2026-12-10", onEtapa: noop, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));
    expect(comprador).toContain("Correo a SA: enviado");
    expect(comprador).not.toContain("Registrar aprobación de SA");
    expect(comprador).not.toContain("Reenviar a SA");
  });
});

describe("botones, línea de pasos e historial", () => {
  it("«Enviar a SA por correo…» sin envío en la ronda; «Reenviar a SA…» con alguno; nada sin `puede`", () => {
    const sinEnvio = enJpa({ correo_sa: correo({ envios: 0, resultado: null, at: null }) }, { enviar_sa_correo: true, registrar_sa_correo: true });
    expect(botonesEtapa(sinEnvio).map((b) => b.texto)).toEqual(["Registrar aprobación de SA (por correo)…", "Enviar a SA por correo…", "Registrar devolución de SA (por correo)…"]);
    expect(textoBotonEnviarSa(enJpa())).toBe("Reenviar a SA…");
    expect(textoBotonEnviarSa({ correo_sa: null })).toBe("Enviar a SA por correo…");
    expect(botonesEtapa(enJpa()).some((b) => b.boton.startsWith("registrar_sa") || b.boton === "enviar_sa_correo")).toBe(false);
  });

  it("el paso «Aprobación SA» dice quién respondió por correo y quién lo registró; el historial también", () => {
    const aprobo = cambio({ accion: "aprobar_sa", desde: "aprobacion_jpa", hacia: "aprobacion_sa", usuario_nombre: "Jorge Paredes", rol: "planner", motivo: "OK por correo", por_correo: true, aprobador_nombre: "Sofía Aranda", respuesta_at: "2026-12-08T15:32:00Z" });
    const c = enJpa({ etapa: "aprobacion_sa", etapas: [cambio({}), PROPUESTA, APROBO_JPA, aprobo], correo_sa: null });
    const paso = lineaDePasos(c).pasos.find((p) => p.etapa === "aprobacion_sa");
    expect(paso?.quien).toBe("Sofía Aranda (por correo) · registró Jorge Paredes · 08-dic-26 10:32");
    expect(textoCambioEtapa(aprobo)).toBe("Aprobó SA: Sofía Aranda (por correo) · registró: Jorge Paredes: OK por correo");
    expect(textoCambioEtapa({ ...aprobo, accion: "devolver", motivo: "bajar el precio" })).toBe("Devolvió SA: Sofía Aranda (por correo) · registró: Jorge Paredes: bajar el precio");
    // Sin `por_correo`, como siempre.
    expect(textoCambioEtapa(APROBO_JPA)).toBe("Aprobada como JPA por Javier JPA");
    expect(html(createElement(LineaDePasos, { compra: c }))).toContain("Sofía Aranda (por correo) · registró Jorge Paredes");
  });

  it("una devolución de SA por correo dice que la devolvió SA y quién la registró", () => {
    const devolvio = cambio({ accion: "devolver", desde: "aprobacion_jpa", hacia: "negociacion", usuario_nombre: "Jorge Paredes", motivo: "bajar el precio", por_correo: true, aprobador_nombre: "Sofía Aranda", respuesta_at: "2026-12-08T15:32:00Z" });
    const l = lineaDePasos(enJpa({ etapa: "negociacion", etapas: [cambio({}), PROPUESTA, APROBO_JPA, devolvio], correo_sa: null }));
    expect(l.devuelta?.texto).toBe("Devuelta a negociación por SA, Sofía Aranda (por correo) · registró Jorge Paredes · 08-dic-26 10:32, desde Aprobación JPA");
    expect(l.devuelta?.motivo).toBe("bajar el precio");
  });

  it("la nota del detalle y Administración cuentan al SA externo", () => {
    expect(notaEtapa(enJpa(), aprobadores())).toContain("espera la aprobación de SA (Sofía Aranda, por correo)");
    const ambos = aprobadores({ sa: [{ id: "a-sa", externo: false, perfil_id: "p-sa", nombre: "Sub SA", activo: true }] });
    expect(textoAprobadoresSa(ambos)).toBe("Sub SA; o Sofía Aranda, por correo");
    expect(avisosSinAprobador(aprobadores())).toEqual([]);
    expect(avisosSinAprobador(aprobadores({ externos_sa: [] }))).toHaveLength(1);
    expect(avisosSinAprobador(aprobadores({ externos_sa: [{ ...SOFIA, activo: false }] }))).toHaveLength(1);
    expect(textoSaPorCorreo(aprobadores())).toMatch(/^SA aprueba por correo: Sofía Aranda\./);
    expect(textoSaPorCorreo(aprobadores({ externos_sa: [] }))).toBeNull();
  });
});

describe("aviso al aprobar como JPA (envio_correo_sa)", () => {
  const envio = (resultado: EnvioCorreoSaApi["resultado"], mensaje: string): EnvioCorreoSaApi => ({ resultado, para: ["Sofía Aranda"], cc: ["Carla Quispe", "Javier JPA"], mensaje });

  it("enviado: éxito con el mensaje de la API", () => {
    const a = avisoAprobacionJpa("C-000123", envio("enviado", "Se envió el correo a SA (Sofía Aranda) con copia a Carla Quispe y Javier JPA."), true);
    expect(a).toEqual({ tono: "exito", texto: "C-000123 quedó en Aprobación JPA. Se envió el correo a SA (Sofía Aranda) con copia a Carla Quispe y Javier JPA.", acciones: [] });
  });

  it("fallido: aviso (no error) con «Reenviar a SA…» y el respaldo; sin permiso, que avise al planner o al gerente", () => {
    const a = avisoAprobacionJpa("C-000123", envio("fallido", "el servicio de correo no respondió a tiempo"), true);
    expect(a.tono).toBe("aviso");
    expect(a.texto).toBe("C-000123 quedó en Aprobación JPA, pero el correo a SA no salió (el servicio de correo no respondió a tiempo). Usa «Reenviar a SA» o envíalo desde tu correo.");
    expect(a.acciones.map((x) => x.id)).toEqual(["enviar_sa", "respaldo_sa"]);
    const b = avisoAprobacionJpa("C-000123", envio("fallido", "el servicio de correo lo rechazó"), false);
    expect(b.texto).toContain("Avisa al planner o al gerente de compras para que lo reenvíe");
    expect(b.acciones).toEqual([]);
  });

  it("no_configurado: info con «Enviar a SA por correo…»; sin_sa_externo o sin dato: lo de siempre", () => {
    const a = avisoAprobacionJpa("C-000123", envio("no_configurado", "El envío automático está apagado: usa «Enviar a SA por correo…»."), true);
    expect(a.tono).toBe("info");
    expect(a.acciones).toEqual([{ id: "enviar_sa", texto: "Enviar a SA por correo…" }]);
    expect(avisoAprobacionJpa("C-000123", envio("no_configurado", "x"), false).acciones).toEqual([]);
    const sin = avisoAprobacionJpa("C-000123", envio("sin_sa_externo", "x"), true);
    expect(sin).toEqual({ tono: "exito", texto: "C-000123 quedó en Aprobación JPA: espera la aprobación de SA. Queda en el historial.", acciones: [] });
    expect(avisoAprobacionJpa("C-000123", undefined, true)).toEqual(sin);
  });
});

describe("diálogo «Enviar a SA»", () => {
  it("la vista previa va en un iframe con sandbox vacío y srcdoc (sin scripts ni red); Para, CC, asunto, avisos y último envío", () => {
    const h = html(createElement(VistaCorreoSa, { datos: CORREO_API, pestana: "html", onPestana: noop, onCopiarDestinatario: noop }));
    expect(h).toMatch(/<iframe[^>]*sandbox=""/);
    expect(h).toContain("srcDoc=");
    expect(h).not.toMatch(/allow-scripts|allow-same-origin/);
    for (const t of ["Sofía Aranda &lt;sofia@ejemplo.test&gt;", "Carla Quispe &lt;carla@ejemplo.test&gt;", "Javier JPA &lt;jpa@ejemplo.test&gt;", "Vector2 · Aprobación SA · C-000012", "El envío automático falló el 08-dic-26 09:41 (rev. 7).", "(rev. 7 → 8)", "Hay líneas sin costo unitario", "Copiar"]) expect(h, t).toContain(t);
    const texto = html(createElement(VistaCorreoSa, { datos: CORREO_API, pestana: "texto", onPestana: noop }));
    expect(texto).toContain("Responde OK para aprobar, o indica qué cambiar.");
    expect(texto).not.toContain("<iframe");
  });

  it("los textos del último envío y del respaldo", () => {
    expect(textoUltimoEnvio(null)).toBeNull();
    // QA n.º 7: «dd/MM HH:mm» en hora de Lima, como la ficha (§12.6).
    expect(textoUltimoEnvio({ at: "2026-12-08T14:41:00Z", por: "J", revision: 8, canal: "automatico", resultado: "enviado" })).toBe("Enviado automáticamente al aprobar JPA el 08-dic-26 09:41 (rev. 8).");
    expect(textoUltimoEnvio({ at: "2026-12-08T14:41:00Z", por: "Pablo", revision: 8, canal: "mailto", resultado: "declarado" })).toBe("Enviado por Pablo desde su correo (declarado) el 08-dic-26 09:41 (rev. 8).");
    expect(textoUltimoEnvio({ at: "2027-01-01T03:05:00Z", por: null, revision: null, canal: "reenvio", resultado: "fallido" })).toBe("El reenvío falló el 31-dic-26 22:05.");
    expect(instantePantalla("no es fecha")).toBe("no es fecha");
    expect(textoTrasRespaldo("mailto", false, true)).toContain("pégalo en el cuerpo (Ctrl+V)");
    expect(textoTrasRespaldo("mailto", false, false)).toContain("no dejó copiar");
    expect(textoTrasRespaldo("mailto", false, false)).toContain("pestaña «Texto»");
    expect(textoTrasRespaldo("mailto", true, false)).toContain("mensaje armado");
    expect(textoTrasRespaldo("copiar", true, true)).toMatch(/^Copiado/);
  });

  it("el diálogo usa el mailto como enlace, copia en el mismo clic y no usa confirm ni prompt", () => {
    const f = readFileSync("src/components/compras/dialogo-correo-sa.tsx", "utf8");
    expect(f).toContain("href={datos.mailto}");
    expect(f).toContain("onClick={abrirCorreo}");
    expect(f).toMatch(/function abrirCorreo[\s\S]*copiarTexto\(datos\.texto_para_copiar\)/);
    // QA n.º 5: si el portapapeles falla al abrir un correo largo, el diálogo pasa a la pestaña «Texto» (como «Copiar todo»).
    expect(f).toMatch(/function abrirCorreo[\s\S]*if \(!ok\) setPestana\("texto"\)[\s\S]*function copiarTodo/);
    // QA n.º 6: la vista previa usa el HTML con la hoja de estilo del iframe, sin abrir el sandbox.
    expect(f).toContain("srcDoc={htmlVistaPrevia(datos.html)}");
    expect(f).toContain('sandbox=""');
    expect(f).not.toContain("dangerouslySetInnerHTML");
    for (const archivo of ["src/components/compras/dialogo-correo-sa.tsx", "src/components/compras/dialogo-respuesta-sa.tsx", "src/app/(app)/administracion/aprobadores/aprobadores-panel.tsx"]) {
      expect(readFileSync(archivo, "utf8"), archivo).not.toMatch(/\b(window\.)?(confirm|prompt|alert)\(/);
    }
  });
});

describe("vista previa a 390 px (QA n.º 6) y diálogo tras aprobar JPA (pedido de Javier)", () => {
  it("la hoja de estilo va solo en el srcDoc del iframe: antes de </head>, sin tocar el contenido escapado ni abrir el sandbox", () => {
    const doc = '<!doctype html><html><head><meta charset="utf-8"></head><body><table><tr><td>Proveedor &amp; Cía &lt;script&gt;</td></tr></table></body></html>';
    const v = htmlVistaPrevia(doc);
    expect(v).toContain(`${ESTILO_VISTA_PREVIA}</head>`);
    expect(v.replace(ESTILO_VISTA_PREVIA, "")).toBe(doc);
    expect(v).toContain("Proveedor &amp; Cía &lt;script&gt;");
    expect(v).not.toMatch(/<script/i);
    expect(ESTILO_VISTA_PREVIA).toContain("overflow-x:hidden");
    expect(ESTILO_VISTA_PREVIA).toContain("@media (max-width:480px)");
    expect(ESTILO_VISTA_PREVIA).not.toMatch(/url\(|@import|<script/i);
    // Sin <head> (no debería pasar), la hoja va al principio.
    expect(htmlVistaPrevia("<p>x</p>")).toBe(`${ESTILO_VISTA_PREVIA}<p>x</p>`);
    const h = html(createElement(VistaCorreoSa, { datos: CORREO_API, pestana: "html", onPestana: noop }));
    expect(h).toMatch(/<iframe[^>]*sandbox=""/);
    expect(h).toContain("overflow-x:hidden");
    expect(h).toContain("Proveedor &amp;amp; Cía &amp;lt;b&amp;gt;");
  });

  it("tras aprobar JPA: apagado → diálogo normal; fallido → respaldo; enviado, sin SA o sin permiso → nada", () => {
    const env = (resultado: EnvioCorreoSaApi["resultado"]): EnvioCorreoSaApi => ({ resultado, para: [], cc: [], mensaje: "x" });
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("no_configurado"), puede: { enviar_sa_correo: true } })).toEqual({ tipo: "correoSa", modo: "normal" });
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("fallido"), puede: { enviar_sa_correo: true } })).toEqual({ tipo: "correoSa", modo: "respaldo" });
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("enviado"), puede: { enviar_sa_correo: true } })).toBeNull();
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("sin_sa_externo"), puede: { enviar_sa_correo: true } })).toBeNull();
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("no_configurado"), puede: { enviar_sa_correo: false } })).toBeNull();
    expect(dialogoTrasAprobarJpa({ envio_correo_sa: env("fallido"), puede: {} })).toBeNull();
    expect(dialogoTrasAprobarJpa({ puede: { enviar_sa_correo: true } })).toBeNull();
  });

  it("el registro abre ese diálogo tras aprobar JPA, mantiene el aviso y nunca dispara el mailto: solo", () => {
    const f = readFileSync("src/app/(app)/compras/registro/registro-panel.tsx", "utf8");
    expect(f).toMatch(/hecha === "aprobar_jpa"[\s\S]*avisoAprobacionJpa\([\s\S]*setMensaje\([\s\S]*setDialogo\(dialogoTrasAprobarJpa\(c\)\)/);
    expect(f).toMatch(/dialogo\?\.tipo === "correoSa"[\s\S]*modoInicial=\{dialogo\.modo\}/);
    expect(f).not.toMatch(/location(\.href)?\s*=|location\.assign|window\.open\(/);
    expect(f).not.toMatch(/["'`]mailto:|\.mailto\b/);
  });
});

describe("diálogo «Registrar aprobación / devolución de SA (por correo)»", () => {
  const AHORA = Date.parse("2026-12-08T16:00:00Z"); // 11:00 en Lima

  it("pide aprobador, fecha (no futura, no anterior a la aprobación JPA) y nota de 1 a 300", () => {
    const c = enJpa();
    const vacio = cuerpoRespuestaSa(c, { respuesta: "aprobar", aprobador_id: "", fecha: "", nota: "" }, AHORA);
    expect(vacio.cuerpo).toBeNull();
    expect(Object.keys(vacio.errores).sort()).toEqual(["aprobador_id", "fecha", "nota"]);
    expect(cuerpoRespuestaSa(c, { respuesta: "devolver", aprobador_id: "x", fecha: "2026-12-08T10:40", nota: "" }, AHORA).errores.nota).toBe("Escribe qué pidió cambiar SA.");
    expect(cuerpoRespuestaSa(c, { respuesta: "aprobar", aprobador_id: "x", fecha: "2026-12-08T11:06", nota: "ok" }, AHORA).errores.fecha).toBe("La fecha no puede ser posterior a ahora.");
    // 5 minutos de tolerancia de relojes, como la API.
    expect(cuerpoRespuestaSa(c, { respuesta: "aprobar", aprobador_id: "x", fecha: "2026-12-08T11:04", nota: "ok" }, AHORA).cuerpo).not.toBeNull();
    expect(cuerpoRespuestaSa(c, { respuesta: "aprobar", aprobador_id: "x", fecha: "2026-12-08T09:39", nota: "ok" }, AHORA).errores.fecha).toMatch(/^Es anterior a la aprobación JPA de esta ronda \(08-dic-26 09:40\)/);
    expect(cuerpoRespuestaSa(c, { respuesta: "aprobar", aprobador_id: "x", fecha: "2026-12-08T10:00", nota: "x".repeat(301) }, AHORA).errores.nota).toContain("300");
  });

  it("arma el cuerpo con la hora de Lima con zona, la revisión y la nota recortada", () => {
    expect(cuerpoRespuestaSa(enJpa(), { respuesta: "aprobar", aprobador_id: "x-sofia", fecha: "2026-12-08T10:32", nota: "  OK de Samuel  " }, AHORA)).toEqual({
      cuerpo: { revision: 8, respuesta: "aprobar", aprobador_id: "x-sofia", respuesta_at: "2026-12-08T10:32:00-05:00", nota: "OK de Samuel" },
      errores: {},
    });
  });

  it("los rechazos de fecha de la API marcan el campo con su límite en hora de Lima", () => {
    expect(errorFechaDeApi("compra_cambio", { causa: "futura" })).toBeNull();
    expect(errorFechaDeApi("fecha_respuesta_invalida", { causa: "futura", limite: "2026-12-08T16:05:00Z" })).toBe("No puede ser posterior al 08-dic-26 11:05 (hora de Lima).");
    expect(errorFechaDeApi("fecha_respuesta_invalida", { causa: "anterior_a_jpa", limite: "2026-12-08T14:36:00Z" })).toBe("Tiene que ser desde el 08-dic-26 09:36 (hora de Lima): es cuando JPA aprobó esta ronda.");
    expect(errorFechaDeApi("fecha_respuesta_invalida", { causa: "anterior_a_jpa", limite: "2026-12-08T14:36:00Z" })).not.toContain("no había");
    expect(errorFechaDeApi("fecha_respuesta_invalida", { causa: "anterior_a_jpa", limite: null })).toBe("Es anterior a la aprobación JPA de esta ronda.");
    expect(errorFechaDeApi("fecha_respuesta_invalida", null)).toBe("La fecha no puede ser posterior a ahora.");
  });

  it("vista previa del historial y avisos (sin envío, fallido, compra cambiada)", () => {
    expect(vistaPreviaRespuestaSa("aprobar", "Sofía Aranda", "2026-12-08T10:32")).toBe("Quedará: Aprobó SA: Sofía Aranda (por correo, 08/12/2026 10:32) · registró: tú");
    expect(vistaPreviaRespuestaSa("devolver", null, "")).toBe("Quedará: Devolvió SA: … (por correo) · registró: tú");
    // QA n.º 1: sin envío en la ronda es un AVISO (no bloquea), con el texto de la ficha §12.6.
    expect(avisosRespuestaSa(enJpa({ correo_sa: correo({ envios: 0, resultado: null, at: null }) }))).toEqual({
      sinEnvio: true,
      textos: ["No hay registro de un correo a SA en esta ronda; si se envió por fuera, dilo en la nota."],
    });
    expect(avisosRespuestaSa(enJpa({ correo_sa: correo({ resultado: "fallido" }) })).textos).toEqual(["El último correo a SA falló: comprueba que SA respondió a esta compra."]);
    expect(avisosRespuestaSa(enJpa({ revision: 9 })).textos).toEqual(["La compra cambió después del último correo (rev. 8 → 9)."]);
    expect(avisosRespuestaSa(enJpa())).toEqual({ sinEnvio: false, textos: [] });
    expect(textoRespuestaHecha("C-1", "aprobar", "Sofía")).toContain("quedó en Aprobación SA");
    expect(textoRespuestaHecha("C-1", "devolver", "Sofía")).toContain("volvió a Negociación");
  });

  it("se pinta con el externo preelegido, la fecha sin valor por defecto y el aviso sin envío con «Enviar a SA por correo…»", () => {
    const base = { externos: [SOFIA, { ...SOFIA, id: "x-off", nombre: "Inactivo", activo: false }], onHecho: noop, onRecargar: noop, onCerrar: noop };
    const h = html(createElement(DialogoRespuestaSa, { ...base, compra: enJpa({ correo_sa: correo({ envios: 0, resultado: null, at: null }) }), modo: "aprobar", onEnviarCorreo: noop }));
    for (const t of ["Registrar aprobación de SA (por correo) · C-000012", "Aprobador SA*", "Fecha y hora del correo de SA*", "Nota o evidencia*", "Hora de Lima", "Enviar a SA por correo…", "Quedará: Aprobó SA: Sofía Aranda"]) expect(h, t).toContain(t);
    expect(h).toMatch(/<option value="x-sofia" selected="">Sofía Aranda<\/option>/);
    expect(h).not.toContain("Inactivo");
    expect(h).toMatch(/type="datetime-local"[^>]*value=""/);
    const d = html(createElement(DialogoRespuestaSa, { ...base, compra: enJpa(), modo: "devolver" }));
    for (const t of ["Registrar devolución de SA (por correo)", "Qué pidió cambiar SA*", "Se pierden las aprobaciones de esta ronda"]) expect(d, t).toContain(t);
    expect(externosElegibles(base.externos).map((x) => x.id)).toEqual(["x-sofia"]);
  });
});

describe("Inicio y Administración", () => {
  it("Inicio cuenta las compras que esperan la respuesta de SA por correo", () => {
    const r = { mias: { jpa: 0, sa: 0 }, por_emitir: 0, por_etapa: {} as never, sa_por_correo: { esperando: 3, sin_enviar: 1, fallidos: 1 } };
    expect(textoSaPorCorreoInicio(r)).toBe("3 compras esperan la respuesta de SA por correo (1 con el correo fallido, 1 sin enviar)");
    expect(textoSaPorCorreoInicio({ sa_por_correo: { esperando: 1, sin_enviar: 0, fallidos: 0 } })).toBe("1 compra espera la respuesta de SA por correo");
    expect(textoSaPorCorreoInicio({ sa_por_correo: { esperando: 0, sin_enviar: 0, fallidos: 0 } })).toBeNull();
    expect(textoSaPorCorreoInicio({})).toBeNull();
    expect(avisosAprobacion(r)).toEqual([{ texto: "3 compras esperan la respuesta de SA por correo (1 con el correo fallido, 1 sin enviar)", enlace: HREF_SA_POR_CORREO }]);
    expect(html(createElement(AvisoAprobacionesVista, { resumen: r }))).toContain("esperan la respuesta de SA por correo");
  });

  it("el admin ve correos, «Quitar», el alta y el estado del envío; el gerente, solo los nombres", () => {
    const props = { soloLectura: false, ocupado: false, onAgregar: async () => true, onQuitar: noop };
    const conCuenta = { ...SOFIA, externo_con_cuenta: true };
    const admin = html(createElement(ExternosSa, { ...props, datos: aprobadores({ externos_sa: [conCuenta], envio_automatico: { encendido: false, remitente: null } }) }));
    for (const t of ["SA externos (aprueban por correo)", "sofia@ejemplo.test", "Quitar", "Agregar externo", "Ya tiene usuario: designa su usuario y quita el externo", "Envío automático: apagado", "lo abre en tu Outlook"]) expect(admin, t).toContain(t);
    const gerente = html(createElement(ExternosSa, { ...props, soloLectura: true, datos: aprobadores({ externos_sa: [{ ...SOFIA, email: undefined }] }) }));
    expect(gerente).toContain("Sofía Aranda");
    for (const t of ["@", "Quitar", "Agregar externo", "Envío automático"]) expect(gerente, t).not.toContain(t);
    // Dentro de la tarjeta SA, sin usuarios designados pero con un externo: no dice «Nadie designado».
    const tarjeta = html(createElement(PasoAprobadores, { paso: "sa", datos: aprobadores(), soloLectura: true, ocupado: false, onQuitar: noop, onAgregar: noop }));
    expect(tarjeta).toContain("SA aprueba por correo");
    expect(tarjeta).not.toContain("Nadie designado");
  });

  it("estado del envío automático, validación del alta y confirmación de la baja", () => {
    expect(textoEnvioAutomatico(undefined)).toBeNull();
    expect(textoEnvioAutomatico({ encendido: true, remitente: "Vector2 <compras@ejemplo.test>" })?.texto).toMatch(/^Envío automático: encendido \(remitente Vector2 <compras@ejemplo\.test>\)/);
    expect(textoEnvioAutomatico({ encendido: false, remitente: null })?.texto).toMatch(/^Envío automático: apagado\./);
    expect(errorExternoSa("", "")).toEqual({ nombre: "Escribe el nombre (al menos 2 caracteres).", email: "Escribe el correo." });
    expect(errorExternoSa("Sofía", "sofia@")).toEqual({ email: "Ese correo no es válido." });
    expect(errorExternoSa("Sofía Aranda", "Sofia@Ejemplo.test")).toEqual({});
    expect(textoConfirmarQuitarExterno(SOFIA, 1)).not.toContain("No queda nadie más");
    expect(textoConfirmarQuitarExterno(SOFIA, 0)).toContain("No queda nadie más en SA");
  });
});
