import { describe, expect, it } from "vitest";
import {
  armarCorreoSa,
  avisoCorreoDesactualizado,
  CUERPO_PEGAR,
  destinatariosSa,
  escaparHtml,
  fechaHoraCorreo,
  mailtoDe,
  MAX_MAILTO,
  mesCorto,
  textoParaCopiar,
  unaLinea,
  unirY,
  type CompraCorreo,
  type DatosCorreoSa,
  type LineaCorreo,
} from "@/lib/compras/correo-sa";

/**
 * Correo SA-1 (ficha 08h §12.5, R-32, R-33, R-42): destinatarios sin repetir, asunto en una línea, texto y HTML con las MISMAS cifras, todo
 * valor de la base escapado, `mailto:` con tope y respaldo «Pega aquí». Puro: sin red ni base. Todo inventado.
 */

const especifica = (o: Partial<LineaCorreo> = {}): LineaCorreo => ({
  tipo: "especifica",
  marca: "ALFA",
  agrupacion_marca: null,
  ruta: "HOMBRE · URBANO · DENIM",
  unidades: 100,
  costo_unitario: 30,
  entregas: [{ periodo: "2026-12", unidades: 100 }],
  reparto: null,
  ...o,
});

const lote = (o: Partial<LineaCorreo> = {}): LineaCorreo => ({
  tipo: "barrer_marca",
  marca: "BETA",
  agrupacion_marca: null,
  ruta: null,
  unidades: 400,
  costo_unitario: 20,
  entregas: [
    { periodo: "2027-01", unidades: 150 },
    { periodo: "2026-12", unidades: 250 },
  ],
  reparto: { filas: [{ ruta: "HOMBRE · URBANO · POLO", unidades: 300 }, { ruta: "HOMBRE · URBANO · DENIM", unidades: 100 }] },
  ...o,
});

const compra = (lineas: LineaCorreo[], o: Partial<CompraCorreo> = {}): CompraCorreo => {
  const unidadesTot = lineas.reduce((a, l) => a + l.unidades, 0);
  const costo = lineas.every((l) => l.costo_unitario === null) ? null : lineas.reduce((a, l) => a + (l.costo_unitario ?? 0) * l.unidades, 0);
  return {
    id: "c0000000-0000-4000-8000-000000000001",
    numero: "C-000123",
    revision: 4,
    proveedor: { nombre: "Proveedor Norte" },
    moneda: "PEN",
    totales: { unidades: unidadesTot, costo },
    llegadas: { desde: "2026-12", hasta: "2027-01", entregas: 3 },
    lineas,
    ...o,
  };
};

const datos = (c: CompraCorreo, o: Partial<DatosCorreoSa> = {}): DatosCorreoSa => ({
  compra: c,
  para: ["Rosa Externa"],
  cc: ["Comprador Uno", "Jefa JPA"],
  comprador: "Comprador Uno",
  aprobacion_jpa: { nombre: "Jefa JPA", at: "2026-12-08T14:40:00Z", en_sustitucion: false },
  url_publica: "https://vector2.ejemplo.pe",
  origen: { tipo: "automatico" },
  ...o,
});

describe("formatos", () => {
  it("mes corto con «set», fecha y hora de Lima, «A, B y C»", () => {
    expect(mesCorto("2026-09")).toBe("set-26");
    expect(mesCorto("2026-11-01")).toBe("nov-26");
    expect(fechaHoraCorreo("2026-12-08T14:40:00Z")).toBe("08/12/2026 09:40");
    expect(fechaHoraCorreo("no es fecha")).toBe("no es fecha");
    expect(unirY([])).toBe("");
    expect(unirY(["A"])).toBe("A");
    expect(unirY(["A", "B", "C"])).toBe("A, B y C");
  });

  it("unaLinea quita saltos, controles y separadores de línea Unicode; escaparHtml cubre & < > \" '", () => {
    expect(unaLinea("a\r\nBcc: x@y.pe b\u0000c")).toBe("a Bcc: x@y.pe b c");
    expect(escaparHtml(`<a href="x" onclick='y'>&</a>`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  });
});

describe("destinatariosSa (§12.5.1, decisión 371)", () => {
  const creador = { id: "p1", nombre: "Comprador Uno", email: "C1@Ejemplo.pe", activo: true };
  const jpa = { id: "p2", nombre: "Jefa JPA", email: "jpa@ejemplo.pe", activo: true };

  it("Para = externos sin repetir (minúsculas); CC = creador y JPA; Responder a = JPA", () => {
    const d = destinatariosSa({ externos: [{ nombre: "Rosa", email: "Rosa@Externo.pe" }, { nombre: "Rosa bis", email: "rosa@externo.pe " }, { nombre: "Luis", email: "luis@externo.pe" }], creador, aprobador_jpa: jpa });
    expect(d.para).toEqual([{ nombre: "Rosa", email: "rosa@externo.pe" }, { nombre: "Luis", email: "luis@externo.pe" }]);
    expect(d.cc).toEqual([{ nombre: "Comprador Uno", email: "c1@ejemplo.pe" }, { nombre: "Jefa JPA", email: "jpa@ejemplo.pe" }]);
    expect(d.responder_a).toEqual([{ nombre: "Jefa JPA", email: "jpa@ejemplo.pe" }]);
    expect(d.avisos).toEqual([]);
  });

  it("creador = JPA va una sola vez en CC; un CC que ya está en Para no se repite", () => {
    expect(destinatariosSa({ externos: [{ nombre: "R", email: "r@x.pe" }], creador: jpa, aprobador_jpa: jpa }).cc).toEqual([{ nombre: "Jefa JPA", email: "jpa@ejemplo.pe" }]);
    expect(destinatariosSa({ externos: [{ nombre: "R", email: "jpa@ejemplo.pe" }], creador, aprobador_jpa: jpa }).cc.map((x) => x.email)).toEqual(["c1@ejemplo.pe"]);
  });

  it("creador inactivo o eliminado: no va y avisa creador_sin_usuario; JPA sin correo: sin Responder a", () => {
    const d = destinatariosSa({ externos: [{ nombre: "R", email: "r@x.pe" }], creador: { ...creador, activo: false }, aprobador_jpa: { ...jpa, email: null } });
    expect(d.cc).toEqual([]);
    expect(d.responder_a).toEqual([]);
    expect(d.avisos).toEqual(["creador_sin_usuario"]);
    expect(destinatariosSa({ externos: [], creador: null, aprobador_jpa: jpa }).avisos).toEqual(["creador_sin_usuario"]);
  });
});

describe("armarCorreoSa (§12.5.2 a §12.5.4, R-32, R-33)", () => {
  it("asunto en una línea con número, proveedor y total; saludo con el único SA; instrucción con «responde a todos»", () => {
    const a = armarCorreoSa(datos(compra([especifica()])));
    expect(a.asunto).toBe("Vector2 · Aprobación SA · C-000123 · Proveedor Norte · S/ 3,000.00");
    const t = a.texto.split("\n");
    expect(t[0]).toBe("Hola, Rosa Externa:");
    expect(t[3]).toBe("Responde OK para aprobar, o indica qué cambiar (responde a todos: así le llega a Comprador Uno y a Jefa JPA).");
    expect(a.texto).toContain("COMPRA C-000123 · rev. 4");
    expect(a.texto).toContain("Aprobó JPA: Jefa JPA · 08/12/2026 09:40");
    expect(a.texto).toContain("Llegada esperada: dic-26 a ene-27 (3 entregas)");
    expect(a.texto).toContain("Ver en Vector2 (para el equipo; pide usuario): https://vector2.ejemplo.pe/compras/registro?compra=c0000000-0000-4000-8000-000000000001");
    expect(a.texto).toContain("Ref. Vector2: C-000123 · rev. 4 · formato SA-1 · enviado automáticamente al aprobar JPA el 08/12/2026 09:40");
    expect(a.avisos).toEqual([]);
  });

  it("dos SA → «Hola:»; sin CC no hay paréntesis; preparado por alguien lo dice en la referencia; sustitución marcada", () => {
    const a = armarCorreoSa(
      datos(compra([especifica()]), { para: ["Rosa", "Luis"], cc: [], origen: { tipo: "preparado", por: "Planner Uno", at: "2026-12-09T13:05:00Z" }, aprobacion_jpa: { nombre: "Gerente", at: "2026-12-08T14:40:00Z", en_sustitucion: true } }),
    );
    expect(a.texto.startsWith("Hola:\n")).toBe(true);
    expect(a.texto).toContain("Responde OK para aprobar, o indica qué cambiar.\n");
    expect(a.texto).toContain("preparado por Planner Uno el 09/12/2026 08:05");
    expect(a.texto).toContain("Aprobó JPA: Gerente · 08/12/2026 09:40 · en sustitución");
  });

  it("un lote repartido entra al resumen por GML con su reparto; las llegadas se suman por mes en orden; texto y HTML con las mismas cifras", () => {
    const a = armarCorreoSa(datos(compra([especifica(), lote()]), { compra: compra([especifica(), lote()], { llegadas: { desde: "2026-12", hasta: "2026-12", entregas: 1 } }) }));
    expect(a.texto).toContain("RESUMEN POR GML (2)");
    expect(a.texto).toContain("- HOMBRE · URBANO · DENIM: 200 u · S/ 5,000.00");
    expect(a.texto).toContain("- HOMBRE · URBANO · POLO: 300 u · S/ 6,000.00");
    expect(a.texto).toContain("2. BETA · lote en 2 GML (HOMBRE · URBANO · POLO 300 u; HOMBRE · URBANO · DENIM 100 u)");
    expect(a.texto).toContain("   400 u × S/ 20.00 = S/ 8,000.00 · llega dic-26 250 u, ene-27 150 u");
    expect(a.texto).toContain("Total de la compra: 500 u · S/ 11,000.00");
    expect(a.texto).toContain("Llegada esperada: dic-26 (1 entrega)");
    for (const cifra of ["S/ 5,000.00", "S/ 6,000.00", "S/ 8,000.00", "500 u · S/ 11,000.00", "dic-26 250 u"]) expect(a.html, cifra).toContain(cifra);
  });

  it("con una sola GML no hay resumen; un lote sin reparto y una línea sin costo dejan su aviso y lo dicen en el total", () => {
    const sinResumen = armarCorreoSa(datos(compra([especifica()])));
    expect(sinResumen.texto).not.toContain("RESUMEN POR GML");
    const a = armarCorreoSa(datos(compra([especifica({ costo_unitario: null }), lote({ reparto: null })])));
    expect(a.avisos.sort()).toEqual(["lineas_sin_costo", "lote_sin_reparto"]);
    expect(a.texto).toContain("BETA · lote sin reparto");
    expect(a.texto).toContain("100 u × costo sin definir");
    expect(a.texto).toContain("Total de la compra: 500 u · S/ 8,000.00 (sin costo en 1 línea)");
    const todoSinCosto = armarCorreoSa(datos(compra([especifica({ costo_unitario: null })])));
    expect(todoSinCosto.asunto.endsWith("· costo sin definir")).toBe(true);
  });

  it("en dólares: USD con dos decimales", () => {
    expect(armarCorreoSa(datos(compra([especifica({ costo_unitario: 18.45 })], { moneda: "USD" }))).asunto).toContain("USD 1,845.00");
  });

  it("R-42 · inyección: un proveedor o nombre con saltos, «Bcc:», HTML o comillas no rompe el asunto ni el HTML", () => {
    const malo = `Norte\r\nBcc: espia@x.pe <script>alert(1)</script> "' <img src=x onerror=y> <style>a{background:url(x)}</style>`;
    const a = armarCorreoSa(
      datos(compra([especifica({ marca: `<b>ALFA</b>`, ruta: `<a href="javascript:x">R</a>` })], { proveedor: { nombre: malo }, numero: "C-1\nX" }), { para: ["<i>Rosa</i>\nBcc: x"], comprador: "Juan & \"Pepe\"" }),
    );
    expect(a.asunto).not.toMatch(/[\r\n]/);
    expect(a.asunto.startsWith("Vector2 · Aprobación SA · C-1 X · Norte Bcc: espia@x.pe")).toBe(true);
    // Solo las etiquetas de la plantilla; ninguna con manejadores, `url(` ni `javascript:` (lo malo queda como texto escapado).
    const PERMITIDAS = new Set(["!doctype", "html", "head", "meta", "title", "body", "table", "tr", "td", "th", "p", "div", "strong", "h2", "a", "br"]);
    for (const tag of a.html.match(/<[^>]+>/g) ?? []) {
      const nombre = (/^<\/?([!a-z0-9]+)/i.exec(tag)?.[1] ?? "").toLowerCase();
      expect(PERMITIDAS.has(nombre), tag).toBe(true);
      expect(tag, tag).not.toMatch(/\son\w+\s*=|url\(|javascript:/i);
    }
    expect(a.html).not.toMatch(/<script|<img|<link|<style|<iframe/i);
    expect(a.html).toContain("&lt;script&gt;");
    expect(a.html).toContain("Juan &amp; &quot;Pepe&quot;");
    // Un solo enlace, el de Vector2.
    expect(a.html.match(/<a /g)).toHaveLength(1);
    expect(a.html).toContain('href="https://vector2.ejemplo.pe/compras/registro?compra=c0000000-0000-4000-8000-000000000001"');
    // El texto plano no lleva saltos dentro de un valor: la línea del proveedor sigue siendo una.
    expect(a.texto.split("\n").filter((l) => l.startsWith("Proveedor: "))).toHaveLength(1);
  });

  it("hallazgo M1: sin URL_PUBLICA (url_publica nula) el correo va SIN enlace, en texto y en HTML; el resto igual", () => {
    const d = datos(compra([especifica()]));
    const con = armarCorreoSa(d);
    const sin = armarCorreoSa({ ...d, url_publica: null });
    expect(sin.html).not.toMatch(/<a |href=/);
    expect(sin.texto).not.toContain("Ver en Vector2");
    expect(sin.html).not.toContain("Ver en Vector2");
    expect(sin.texto).toContain("Ref. Vector2:");
    expect(sin.asunto).toBe(con.asunto);
    expect(con.texto.replace(/Ver en Vector2[^\n]*\n\n/, "")).toBe(sin.texto);
  });

  it("es determinista: los mismos datos dan el mismo correo", () => {
    const d = datos(compra([especifica(), lote()]));
    expect(armarCorreoSa(d)).toEqual(armarCorreoSa(d));
  });
});

describe("mailtoDe y textoParaCopiar (§12.5.5)", () => {
  const armar = (n: number) => armarCorreoSa(datos(compra(Array.from({ length: n }, (_, i) => especifica({ ruta: `HOMBRE · URBANO · GML ${i + 1}`, unidades: 10 + i })))));

  it("con 1 línea cabe: el cuerpo completo con saltos CRLF; con 3 (unos 2 100 caracteres, §12.5.2) y 50 no: el cuerpo «Pega aquí» y cabe_en_enlace = false", () => {
    const a = armar(1);
    const m = mailtoDe({ para: ["rosa@externo.pe"], cc: ["c1@ejemplo.pe", "jpa@ejemplo.pe"], asunto: a.asunto, texto: a.texto });
    expect(m.cabe_en_enlace).toBe(true);
    expect(m.mailto.length).toBeLessThanOrEqual(MAX_MAILTO);
    expect(m.mailto.startsWith("mailto:rosa@externo.pe?cc=c1@ejemplo.pe,jpa@ejemplo.pe&subject=")).toBe(true);
    expect(new URL(m.mailto).searchParams.get("body")).toBe(a.texto.replace(/\n/g, "\r\n"));
    const tresSa = ["rosa.externa@proveedor-externo.pe", "luis.externo@proveedor-externo.pe", "ana.externa@proveedor-externo.pe"];
    for (const n of [3, 50]) {
      const g = armar(n);
      const r = mailtoDe({ para: tresSa, cc: ["comprador.uno@ejemplo.pe", "jefa.jpa@ejemplo.pe"], asunto: g.asunto, texto: g.texto });
      expect(r.cabe_en_enlace, `${n}`).toBe(false);
      // El respaldo sí cabe aun con 3 SA y 2 CC.
      expect(r.mailto.length, `${n}`).toBeLessThan(MAX_MAILTO);
      expect(new URL(r.mailto).searchParams.get("body")).toBe(CUERPO_PEGAR);
    }
    expect(mailtoDe({ para: ["r@x.pe"], cc: [], asunto: "A", texto: "B" }).mailto).not.toContain("cc=");
  });

  it("R-42 · & ? # % y saltos en el asunto o el texto no agregan parámetros ni cortan el enlace", () => {
    const m = mailtoDe({ para: ["rosa@externo.pe"], cc: [], asunto: "A & B ? C # D % E\r\nBcc: x@y.pe", texto: "uno & dos=3?\n#cuatro %20" });
    const u = new URL(m.mailto);
    expect([...u.searchParams.keys()]).toEqual(["subject", "body"]);
    expect(u.searchParams.get("subject")).toBe("A & B ? C # D % E Bcc: x@y.pe");
    expect(u.searchParams.get("body")).toBe("uno & dos=3?\r\n#cuatro %20");
    expect(u.hash).toBe("");
  });

  it("textoParaCopiar: Para, CC, Asunto, línea en blanco y el texto", () => {
    expect(textoParaCopiar({ para: ["a@x.pe", "b@x.pe"], cc: ["c@x.pe"], asunto: "Asunto\n", texto: "Hola" })).toBe("Para: a@x.pe, b@x.pe\nCC: c@x.pe\nAsunto: Asunto\n\nHola");
  });
});

describe("avisoCorreoDesactualizado (R-39)", () => {
  it("solo si hubo un envío con otra revisión", () => {
    expect(avisoCorreoDesactualizado(null, 3)).toBeNull();
    expect(avisoCorreoDesactualizado(3, 3)).toBeNull();
    expect(avisoCorreoDesactualizado(8, 9)).toEqual({ de: 8, a: 9 });
  });
});

describe("R-37 · la forma de pago en el correo (08p E2)", () => {
  const partes = [
    { tipo: "adelanto" as const, parte: 1, partes_del_tipo: 1, fecha: "2026-12-20", monto: 1000, nota: null },
    { tipo: "credito" as const, parte: 1, partes_del_tipo: 2, fecha: "2027-01-30", monto: 1270, nota: "Letra a 30 días" },
    { tipo: "credito" as const, parte: 2, partes_del_tipo: 2, fecha: "2027-02-28", monto: 1270, nota: null },
  ];
  const con = (o: Partial<CompraCorreo> = {}) => armarCorreoSa(datos(compra([especifica()], { pagos: partes, forma_pago: { modalidad: "adelanto_credito", con_igv: true, total_pagos: 3540 }, ...o })));

  it("con partes: una fila por parte con tipo, fecha, monto y nota, y el total, iguales en texto y HTML", () => {
    const a = con();
    expect(a.texto).toContain(
      "FORMA DE PAGO: Adelanto + crédito · con IGV\n- Adelanto · 20/12/2026 · S/ 1,000.00\n- Crédito 1 de 2 · 30/01/2027 · S/ 1,270.00 · Letra a 30 días\n- Crédito 2 de 2 · 28/02/2027 · S/ 1,270.00\nTotal de pagos: S/ 3,540.00\n",
    );
    for (const x of ["Forma de pago", "Adelanto + crédito · con IGV", "Crédito 1 de 2", "30/01/2027", "S/ 1,270.00", "Letra a 30 días", "Total de pagos: S/ 3,540.00"]) expect(a.html, x).toContain(x);
    expect(a.texto).not.toContain("Sin forma de pago");
  });

  it("sin partes: «Sin forma de pago» en los dos", () => {
    const a = con({ pagos: [], forma_pago: { modalidad: null, con_igv: false, total_pagos: 0 } });
    expect(a.texto).toContain("\nSin forma de pago\n");
    expect(a.html).toContain("Sin forma de pago");
    expect(a.html).not.toContain("Total de pagos");
  });

  it("la nota la escribe un usuario: escapada en el HTML y en una sola línea en el texto", () => {
    const a = con({ pagos: [{ ...partes[0], nota: `<img src=x onerror=alert(1)>\r\nBcc: x@x.pe "y"` }] });
    expect(a.html).not.toContain("<img");
    expect(a.html).toContain("&lt;img src=x onerror=alert(1)&gt; Bcc: x@x.pe &quot;y&quot;");
    expect(a.texto.split("\n").find((l) => l.startsWith("- Adelanto"))).toContain("Bcc: x@x.pe");
  });
});
