import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  comoHerencia,
  comoPase,
  disponibilidadCambioDeAnio,
  esEnPreparacionDeCambioDeAnio,
  esReintentable,
  fuentePlanAnterior,
  herenciaApi,
  kPrimaDeDatos,
  MENSAJES_CAMBIO_DE_ANIO,
  motivoRecalcular,
  nombreEnPreparacion,
  parametrosDeHerencia,
  pideRecalcular,
  previasDeHerencia,
  rechazoCambioDeAnio,
  ultimaHerenciaDe,
} from "@/lib/proyeccion/cambio-de-anio-reglas";
import { rechazoDestinoMesa } from "@/lib/proyeccion/viva-reglas";
import { cambioDeAnioSchema } from "@/lib/proyeccion/esquemas";
import { parametrosDe } from "@/lib/proyeccion/servicio-base";
import type { DecisionPrevia, DecisionTiendaPrevia, PreviasCalculo } from "@/lib/proyeccion/tipos";

/** 07k E3: reglas puras del cambio de año (`cambio-de-anio-reglas.ts`), el destino de la Mesa con viva de otro año y pruebas estáticas del orden. */

const previa = (o: Partial<DecisionPrevia>): DecisionPrevia => ({
  decidido: null,
  origen: null,
  nota: null,
  propuesta_al_decidir: null,
  crecimiento_pct: null,
  decidido_por_nombre: null,
  decidido_at: null,
  meses: null,
  curva_origen_usada: [],
  ...o,
});
const tienda = (o: Partial<DecisionTiendaPrevia>): DecisionTiendaPrevia => ({
  decidido: null,
  origen: null,
  nota: null,
  propuesta_al_decidir: null,
  rampa: [1, 1, 1],
  decidido_por_nombre: null,
  decidido_at: null,
  ...o,
});

describe("disponibilidad (§5.6.1)", () => {
  it("sin viva: no, sin año nuevo", () => {
    expect(disponibilidadCambioDeAnio(null, "2027-01")).toEqual({ disponible: false, anio_nuevo: null, motivo: MENSAJES_CAMBIO_DE_ANIO.sin_viva, en_preparacion_id: null });
  });
  it("k' en el año de la viva: no, «se abre cuando se publique enero»", () => {
    expect(disponibilidadCambioDeAnio({ anio_en_curso: 2026 }, "2026-12", "x")).toEqual({
      disponible: false,
      anio_nuevo: 2027,
      motivo: "La proyección 2027–2028 se abre cuando se publique enero de 2027.",
      en_preparacion_id: null,
    });
  });
  it("k' en Y+1: sí, con la en preparación si la hay", () => {
    expect(disponibilidadCambioDeAnio({ anio_en_curso: 2026 }, "2027-01", "prep")).toEqual({ disponible: true, anio_nuevo: 2027, motivo: null, en_preparacion_id: "prep" });
    expect(disponibilidadCambioDeAnio({ anio_en_curso: 2026 }, "2027-03").disponible).toBe(true);
  });
  it("sin meses publicados o con k' dos años por delante: no, con su motivo", () => {
    expect(disponibilidadCambioDeAnio({ anio_en_curso: 2026 }, null).motivo).toBe("Todavía no hay meses publicados en Venta y stock.");
    const salto = disponibilidadCambioDeAnio({ anio_en_curso: 2026 }, "2028-01");
    expect(salto.disponible).toBe(false);
    expect(salto.motivo).toContain("saltando un año");
  });
  it("la viva que salió de un cambio de año, con k' en su año: «ya está abierta»", () => {
    expect(disponibilidadCambioDeAnio({ anio_en_curso: 2027, copiada_de_id: "sal" }, "2027-01").motivo).toBe(
      "La proyección 2027–2028 ya está abierta y es la viva. La 2028–2029 se abre cuando se publique enero de 2028."
    );
  });
  it("k' de los datos del estado inicial: el último publicado que ya terminó", () => {
    expect(kPrimaDeDatos({ meses_publicados: ["2026-11", "2026-12", "2027-01", "2027-02"], ultimo_mes_cerrado: "2027-01" })).toBe("2027-01");
    expect(kPrimaDeDatos({ meses_publicados: ["2026-11"], ultimo_mes_cerrado: null })).toBeNull();
    expect(kPrimaDeDatos({ meses_publicados: [], ultimo_mes_cerrado: "2027-01" })).toBeNull();
  });
});

describe("errores de la 0056 → respuesta", () => {
  it("cada código con su status, su código estable y su texto en castellano", () => {
    expect(rechazoCambioDeAnio("HA001")).toMatchObject({ status: 500, codigo: "payload_invalido" });
    expect(rechazoCambioDeAnio("PV001")).toMatchObject({ status: 500, codigo: "payload_invalido" });
    expect(rechazoCambioDeAnio("HA002", "anio_no_disponible: el ultimo mes")).toMatchObject({ status: 409, codigo: "anio_no_disponible" });
    expect(rechazoCambioDeAnio("HA002", "no_es_cambio_de_anio: la saliente")).toMatchObject({ status: 409, codigo: "datos_cambiaron", mensaje: MENSAJES_CAMBIO_DE_ANIO.datos_cambiaron });
    expect(rechazoCambioDeAnio("PV002", "anio_no_disponible: ya hay una referencia")).toMatchObject({ status: 409, codigo: "anio_no_disponible" });
    expect(rechazoCambioDeAnio("HA003")).toMatchObject({ status: 409, codigo: "calculo_en_curso" });
    expect(rechazoCambioDeAnio("PV004")).toMatchObject({ status: 409, codigo: "calculo_en_curso" });
    expect(rechazoCambioDeAnio("PV003")).toMatchObject({ status: 409, codigo: "datos_cambiaron" });
    expect(rechazoCambioDeAnio("PV005")).toEqual({ status: 409, codigo: "viva_cambio", mensaje: MENSAJES_CAMBIO_DE_ANIO.viva_cambio });
    expect(rechazoCambioDeAnio("PV006")).toMatchObject({ status: 500, codigo: "poscondicion" });
    expect(rechazoCambioDeAnio("23505")).toBeNull();
    expect(rechazoCambioDeAnio(undefined)).toBeNull();
  });
  it("el cruce de candados con otra escritura de la viva (40P01, 55P03): 409 operacion_cruzada con su texto", () => {
    for (const c of ["40P01", "55P03"]) {
      expect(rechazoCambioDeAnio(c, "deadlock detected")).toEqual({
        status: 409,
        codigo: "operacion_cruzada",
        mensaje: "Otra operación sobre la proyección viva se cruzó con el cambio de año. No cambió nada: vuelve a intentarlo.",
      });
    }
  });
  it("se reintentan PV005, PV003 y el cruce de candados; solo PV005 y PV003 obligan a recalcular", () => {
    const codigos = ["PV005", "PV003", "40P01", "55P03", "PV004", "PV002", "HA003", undefined];
    expect(codigos.map(esReintentable)).toEqual([true, true, true, true, false, false, false, false]);
    expect(codigos.map(pideRecalcular)).toEqual([true, true, false, false, false, false, false, false]);
  });
});

describe("D1: las decisiones que hereda el cálculo del año nuevo", () => {
  const previas: PreviasCalculo = {
    filas: new Map([
      ["A#2026", previa({ decidido: 100, origen: "manual" })],
      ["A#2027", previa({ decidido: 500, origen: "manual", nota: "Comité", crecimiento_pct: 8, decidido_por_nombre: "Javier" })],
      ["B#2027", previa({ crecimiento_pct: 12 })],
      ["C#2027", previa({ decidido: 300, origen: "propuesta", crecimiento_pct: null })],
      ["T|g||a#2027", previa({ decidido: 40, origen: "manual" })],
    ]),
    tiendas: new Map([
      ["t1#2026", tienda({ decidido: 1000, origen: "manual" })],
      ["t1#2027", tienda({ decidido: 2000, origen: "manual" })],
      ["t2#2027", tienda({ rampa: [0.5, 0.8, 1] })],
    ]),
  };
  it("solo las del año nuevo, solo las decididas y sin el % de crecimiento; las tiendas del año nuevo con su rampa", () => {
    const h = previasDeHerencia(previas, 2027);
    expect([...h.filas.keys()]).toEqual(["A#2027", "C#2027", "T|g||a#2027"]);
    expect(h.filas.get("A#2027")).toEqual(previa({ decidido: 500, origen: "manual", nota: "Comité", crecimiento_pct: null, decidido_por_nombre: "Javier" }));
    expect([...h.tiendas.keys()]).toEqual(["t1#2027", "t2#2027"]);
    expect(h.tiendas.get("t2#2027")?.rampa).toEqual([0.5, 0.8, 1]);
  });
  it("no toca las previas originales", () => {
    previasDeHerencia(previas, 2027);
    expect(previas.filas.get("A#2027")?.crecimiento_pct).toBe(8);
    expect(previas.filas.size).toBe(5);
  });
});

describe("la proyección en preparación", () => {
  it("nombre y parámetros: los de trabajo de la viva, sin lo que deja el cálculo ni el objetivo global", () => {
    expect(nombreEnPreparacion(2027)).toBe("Proyección 2027–2028 (en preparación)");
    const p = parametrosDe({
      crecimiento_pct_defecto: 4,
      umbral_avance: 0.4,
      rampa_maduracion: [0.6, 1],
      factores_usados: [{ anio: 2026 }],
      bloques: { 2026: {} },
      crecimiento_objetivo_pct: 9,
      crecimiento_resto_usado: { pct: 4, origen: "provisional" },
      ediciones: [{ por: "x" }],
    });
    const h = parametrosDeHerencia(p);
    expect(h).toMatchObject({ crecimiento_pct_defecto: 4, umbral_avance: 0.4, rampa_maduracion: [0.6, 1], factores_usados: [], bloques: {} });
    expect(h).not.toHaveProperty("crecimiento_objetivo_pct");
    expect(h).not.toHaveProperty("crecimiento_resto_usado");
    expect(h).not.toHaveProperty("ediciones");
  });

  it("la última herencia anotada: la más nueva con accion heredar", () => {
    const eventos = [
      { id: "p", resumen: { accion: "pasar" } },
      { id: "h2", resumen: { accion: "heredar", revision_saliente: 4, revision_nueva: 9, saliente_id: "s" } },
      { id: "h1", resumen: { accion: "heredar", revision_saliente: 1, revision_nueva: 2, saliente_id: "s" } },
    ];
    expect(ultimaHerenciaDe(eventos)).toEqual({ evento_id: "h2", revision_saliente: 4, revision_nueva: 9, saliente_id: "s" });
    expect(ultimaHerenciaDe([])).toBeNull();
    expect(ultimaHerenciaDe([{ id: "x", resumen: null }])).toBeNull();
  });

  it("cuándo se recalcula antes de heredar", () => {
    const nueva = { hasta_periodo: "2027-01-01", calculado_at: "2027-02-15T10:00:00Z", calculo_incompleto: false };
    const herencia = { evento_id: "h", revision_saliente: 4, revision_nueva: 9, saliente_id: "s" };
    const base = { nueva, kPrima: "2027-01", salienteId: "s", herencia, revisionSaliente: 4, revisionNueva: 9, desactualizada: [] as string[] };
    expect(motivoRecalcular(base)).toBeNull();
    // La huella de entrada del cálculo: venta publicada, crecimientos o factores cambiados después de calcular → se recalcula.
    expect(motivoRecalcular({ ...base, desactualizada: ["cargas_nuevas"] })).toBe("desactualizada");
    expect(motivoRecalcular({ ...base, desactualizada: ["crecimientos_cambiados", "factores_cambiados"] })).toBe("desactualizada");
    expect(motivoRecalcular({ ...base, nueva: { ...nueva, calculado_at: null } })).toBe("sin_calcular");
    expect(motivoRecalcular({ ...base, nueva: { ...nueva, calculo_incompleto: true } })).toBe("sin_calcular");
    expect(motivoRecalcular({ ...base, kPrima: "2027-02" })).toBe("corte");
    expect(motivoRecalcular({ ...base, herencia: null })).toBe("sin_herencia");
    expect(motivoRecalcular({ ...base, salienteId: "otra" })).toBe("sin_herencia");
    expect(motivoRecalcular({ ...base, revisionSaliente: 5 })).toBe("viva_cambio");
    expect(motivoRecalcular({ ...base, revisionNueva: 10 })).toBe("nueva_cambio");
  });
});

describe("la en preparación es de solo lectura para las rutas de escritura", () => {
  const viva = { id: "v", es_viva: true, anio_en_curso: 2026 };
  const prep = { estado: "en_trabajo", es_viva: false, foto_motivo: null, anio_en_curso: 2027, copiada_de_id: "v" };
  it("en trabajo, sin es_viva ni foto, copiada de la viva y del año siguiente: sí", () => {
    expect(esEnPreparacionDeCambioDeAnio(prep, viva)).toBe(true);
  });
  it("la viva, una foto, una copia del mismo año, una copia de algo que no es la viva o una sin copia: no", () => {
    expect(esEnPreparacionDeCambioDeAnio({ ...prep, es_viva: true }, viva)).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio({ ...prep, estado: "archivada", foto_motivo: "cierre_anio" }, viva)).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio({ ...prep, anio_en_curso: 2026 }, viva)).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio(prep, { ...viva, es_viva: false })).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio(prep, { ...viva, id: "otra" })).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio({ ...prep, copiada_de_id: null }, null)).toBe(false);
    expect(esEnPreparacionDeCambioDeAnio(prep, null)).toBe(false);
  });
});

describe("lo que devuelven las funciones SQL", () => {
  const herenciaSql = {
    herencia_evento_id: "ev",
    saliente_id: "s",
    nueva_id: "n",
    anio_nuevo: 2027,
    k: "2027-01",
    revision_saliente: 4,
    revision_nueva: 9,
    heredadas: 7,
    no_heredadas: [
      { objetivo: "registro", clave: "|g||a", tienda_id: null, motivo: "sin_fila", decidido: 300, decidido_nueva: null },
      { objetivo: "total_tienda", clave: null, tienda_id: "t1", motivo: "decidido_distinto", decidido: 900, decidido_nueva: 800 },
    ],
    bajo_vendido: [{ objetivo: "registro", clave: "|h||a", tienda_id: null, decidido: 10, vendido: 12 }],
    por_motivo: { sin_fila: 1, decidido_distinto: 1 },
  };
  it("comoHerencia lee la salida de registrar_herencia_anio y herenciaApi le pone nombre", () => {
    const h = comoHerencia(herenciaSql);
    expect(h).toMatchObject({ herencia_evento_id: "ev", anio_nuevo: 2027, k: "2027-01", revision_saliente: 4, heredadas: 7, por_motivo: { sin_fila: 1, decidido_distinto: 1 } });
    expect(h?.no_heredadas[1]).toEqual({ objetivo: "total_tienda", clave: null, tienda_id: "t1", motivo: "decidido_distinto", decidido: 900, decidido_nueva: 800 });
    const api = herenciaApi(h as NonNullable<typeof h>, (x) => (x.objetivo === "total_tienda" ? `Tienda ${x.tienda_id}` : `Fila ${x.clave}`));
    expect(api.no_heredadas.map((x) => x.nombre)).toEqual(["Fila |g||a", "Tienda t1"]);
    expect(api.bajo_vendido).toEqual([{ objetivo: "registro", clave: "|h||a", tienda_id: null, decidido: 10, vendido: 12, nombre: "Fila |h||a" }]);
  });
  it("comoHerencia y comoPase: null si no tienen la forma", () => {
    expect(comoHerencia(null)).toBeNull();
    expect(comoHerencia({ anio_nuevo: 2027 })).toBeNull();
    expect(comoPase([])).toBeNull();
    expect(comoPase({ viva_id: "v" })).toBeNull();
    expect(comoPase({ viva_id: "v", foto_cierre_id: "s", foto_referencia_id: "f", nombre_foto: "Cierre 2026–2027", repetida: true })).toEqual({
      viva_id: "v",
      foto_cierre_id: "s",
      foto_referencia_id: "f",
      nombre_foto: "Cierre 2026–2027",
      repetida: true,
    });
  });
});

describe("I4: de dónde sale el plan anterior", () => {
  const viva = { id: "viva", anio_en_curso: 2026 };
  const cierre = { id: "cierre", anio_en_curso: 2026 };
  const cerrada = { id: "cerrada", anio_en_curso: 2025 };
  it("calculando 2027: la viva de 2026 (antes del pase) o su foto cierre_anio (después); calculando 2026: la cerrada de 2025", () => {
    expect(fuentePlanAnterior(2027, { viva, cierreAnio: null, cerrada: null })?.id).toBe("viva");
    expect(fuentePlanAnterior(2027, { viva: { id: "nueva", anio_en_curso: 2027 }, cierreAnio: cierre, cerrada: null })?.id).toBe("cierre");
    expect(fuentePlanAnterior(2026, { viva, cierreAnio: null, cerrada })?.id).toBe("cerrada");
    expect(fuentePlanAnterior(2026, { viva, cierreAnio: null, cerrada: null })).toBeNull();
  });
});

describe("§3.4: la Mesa con una viva de otro año (los códigos que quedaron para E3)", () => {
  const viva = { id: "v", nombre: "Proyección 2026–2027", anio_en_curso: 2026 };
  it("sin viva no rechaza (modo de transición: la regla de estado de siempre)", () => {
    expect(rechazoDestinoMesa({ proyeccionId: "x", viva: null, anioMesa: 2026 })).toBeNull();
  });
  it("otra proyección que no es la viva (p. ej. la en preparación): 409 proyeccion_no_editable", () => {
    expect(rechazoDestinoMesa({ proyeccionId: "prep", viva, anioMesa: null })).toMatchObject({ status: 409, codigo: "proyeccion_no_editable", mensaje: "La mesa escribe solo en la proyección viva («Proyección 2026–2027»). Vuelve a cargar." });
  });
  it("la viva de 2026 con la mesa ya en 2027 (enero publicado, año sin abrir): 409 sin_viva_del_anio; del mismo año, pasa", () => {
    expect(rechazoDestinoMesa({ proyeccionId: "v", viva, anioMesa: 2027 })).toEqual({
      status: 409,
      codigo: "sin_viva_del_anio",
      mensaje: "La proyección viva es de 2026 y la mesa es de 2027: abre 2027–2028 en Proyección para escribir la mesa.",
    });
    expect(rechazoDestinoMesa({ proyeccionId: "v", viva, anioMesa: 2026 })).toBeNull();
    expect(rechazoDestinoMesa({ proyeccionId: "v", viva, anioMesa: null })).toBeNull();
  });
});

describe("esquema de la ruta", () => {
  it("simular sí o no; abrir exige confirmacion: true; nada más", () => {
    expect(cambioDeAnioSchema.safeParse({ simular: true }).success).toBe(true);
    expect(cambioDeAnioSchema.safeParse({ simular: true, confirmacion: true }).success).toBe(true);
    expect(cambioDeAnioSchema.safeParse({ simular: false, confirmacion: true }).success).toBe(true);
    expect(cambioDeAnioSchema.safeParse({ simular: false }).success).toBe(false);
    expect(cambioDeAnioSchema.safeParse({ simular: "no" }).success).toBe(false);
    expect(cambioDeAnioSchema.safeParse({ simular: true, extra: 1 }).success).toBe(false);
  });
});

// ─── Estáticas ───

const RAIZ = process.cwd();
function archivos(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta));
  }
  return salida;
}
const fuente = (ruta: string) => readFileSync(join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("estáticas del cambio de año", () => {
  const SRC = archivos(join(RAIZ, "src")).filter((f) => !f.endsWith("database.types.ts"));
  it("solo el servicio del cambio de año llama a registrar_herencia_anio y pasar_viva", () => {
    expect(SRC.filter((f) => /rpc\(\s*["'](registrar_herencia_anio|pasar_viva)["']/.test(sinComentarios(fuente(f))))).toEqual(["src/lib/proyeccion/servicio-cambio-de-anio.ts"]);
  });

  it("orden: la revisión de la viva se lee antes del cálculo, y la herencia antes del pase", () => {
    const t = sinComentarios(fuente("src/lib/proyeccion/servicio-cambio-de-anio.ts"));
    const i = t.indexOf("async function preparar(");
    const cuerpo = t.slice(i, t.indexOf("\n}\n", i));
    const rev = cuerpo.indexOf("leerRevision(d, viva.id)");
    expect(rev).toBeGreaterThan(-1);
    expect(rev).toBeLessThan(cuerpo.indexOf("crearEnPreparacion("));
    expect(rev).toBeLessThan(cuerpo.indexOf("recalcularEnPreparacion("));
    expect(cuerpo.indexOf("heredar(")).toBeGreaterThan(cuerpo.indexOf("recalcularEnPreparacion("));
    const confirmar = t.slice(t.indexOf("export async function confirmarCambioDeAnio("));
    expect(confirmar.indexOf("preparar(d, actor, forzar)")).toBeGreaterThan(-1);
    expect(confirmar.indexOf("preparar(d, actor, forzar)")).toBeLessThan(confirmar.indexOf('rpc("pasar_viva"'));
  });

  it("un solo reintento por petición: confirmar no encadena prepararConReintento y repite a lo sumo una vez", () => {
    const t = sinComentarios(fuente("src/lib/proyeccion/servicio-cambio-de-anio.ts"));
    const confirmar = t.slice(t.indexOf("export async function confirmarCambioDeAnio("), t.indexOf("export async function cambiarDeAnio("));
    expect(confirmar).not.toContain("prepararConReintento(");
    expect(confirmar).toContain("intento < 2");
    expect(fuente("src/app/api/proyeccion/cambio-de-anio/route.ts")).toMatch(/export const maxDuration = 300;/);
  });

  it("cada ruta de escritura bajo /api/proyeccion/proyecciones/[id] rechaza la en preparación (después del guard)", () => {
    const dir = join(RAIZ, "src/app/api/proyeccion/proyecciones/[id]");
    const rutas = archivos(dir).filter((f) => f.endsWith("route.ts"));
    const sinCheck: string[] = [];
    let conEscritura = 0;
    for (const r of rutas) {
      const t = sinComentarios(fuente(r));
      for (const m of t.matchAll(/export async function (POST|PUT|PATCH|DELETE)\(([^)]*)\)\s*\{([\s\S]*?)\n\}/g)) {
        if (!m[2].includes("params")) continue; // sin id (p. ej. el 410 de crecimientos)
        conEscritura++;
        const cuerpo = m[3];
        const guard = cuerpo.search(/require(Planner|User|Admin)\(/);
        const check = cuerpo.indexOf("rechazoEnPreparacion(");
        if (guard < 0 || check < 0 || check < guard) sinCheck.push(`${r} ${m[1]}`);
      }
    }
    expect(conEscritura).toBeGreaterThanOrEqual(17);
    expect(sinCheck).toEqual([]);
  });

  it("crear desde la ruta pública sigue sin copiar de otro año; el único camino de año + 1 es crearEnPreparacion, con herencia", () => {
    const s = sinComentarios(fuente("src/lib/proyeccion/servicio.ts"));
    const crear = s.slice(s.indexOf("export async function crearProyeccion("), s.indexOf("export async function crearEnPreparacion("));
    expect(crear).toContain('"copia_otro_anio"');
    expect(crear).not.toContain("herencia");
    const prep = s.slice(s.indexOf("export async function crearEnPreparacion("), s.indexOf("export async function recalcularEnPreparacion("));
    expect(prep).toContain("copiada_de_id: viva.id");
    expect(prep).toContain("herencia: true");
    expect(prep).toContain("eliminarProyeccionDb(d, ins.data.id)");
    expect(s).toMatch(/o\.herencia \? previasDeHerencia\(aPrevias\(f\.data, t\.data\), Y\)/);
  });

  it("la Mesa: proyeccionEditable aplica el destino con viva", () => {
    expect(sinComentarios(fuente("src/lib/mesa/servicio-simular.ts"))).toContain("rechazoDestinoMesa(");
  });
});
