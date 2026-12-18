import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { avisoMesRequerido } from "../src/components/compras/agrupadores/modal-embarque";
import { textoUsarLlegada } from "../src/components/compras/corrector-llegada";
import { otrosEmbarques, quinceDelMes, textoCandidatoEmbarque } from "../src/components/compras/corrector-embarque";
import { valorInicialGml } from "../src/components/compras/corrector-gml";
import { COLUMNA_CORRECCIONES, libroCorregido, nombreArchivoCorregido, valorCeldaCorregida } from "../src/components/compras/descarga-corregido";
import { EditorEntregas } from "../src/components/compras/editor-entregas";
import { lineasGuiaImportar, PUNTOS_GUIA_IMPORTAR, SECCION_GUIA_PLANTILLA } from "../src/components/compras/guia-importar";
import { AvisoPreviaRehaciendo, GuiaImportar, ordenFocoGrupos, ReporteImportacionCompras } from "../src/components/compras/importar-compras";
import { CeldaCorregir, PorCorregirImportacion, TEXTO_CORRIGELO_EN_ARCHIVO, TEXTO_NADA_POR_CORREGIR, textoJuntoCon } from "../src/components/compras/por-corregir-importacion";
import { CAMPOS_COMPRAS, hojaInstrucciones } from "../src/components/compras/plantilla-compras";
import { compararAplicadoConPrevisto, textoAplicar } from "../src/components/compras/vista-importar";
import {
  accionErrorAltaMarca,
  conCorreccion,
  correccionMarca,
  crearCorreccion,
  crearProgramadorPrevia,
  crearTurnos,
  cuerpoImportar,
  debeGuardarCorreccionMarca,
  detallesParecida,
  entregasDelEditor,
  estadoEditorEntregas,
  firmaCorrecciones,
  firmasPorClave,
  gruposAtajoCompra,
  gruposEnTarjeta,
  inicialEditorEntregas,
  pendientesDeRevisar,
  previaAutomatica,
  previaNoSeRehizo,
  repartirIguales,
  sinCorreccion,
  textoAplicarImportacion,
  textoAtajoCompra,
  textoAvisoSalida,
  textoCorreccionesAplicadas,
  textoEntregas,
  textoPreviaRehaciendo,
  textoResumenErrores,
  textoRevisarDeNuevo,
  todoEnUnMes,
  UMBRAL_PREVIA_AUTOMATICA,
  ESPERA_PREVIA_MS,
  type CorreccionImportacion,
} from "../src/components/compras/vista-correcciones";
import { BotonesImportar } from "../src/components/importador/paso-mapeo";
import { TablaErrores } from "../src/components/importador/reporte";
import { creadasAlImportarPrimeroNuevas, textoAutoriaMarca } from "../src/components/marcas/autoria-marca";
import { ErrorApi } from "../src/lib/api-client";
import { armarPorCorregir, diagnosticarCorregibles } from "../src/lib/compras/correcciones-importar";
import type { FilaOmitidaCompra, MotivoOmisionCompra, PorCorregirApi, ReporteImportacionComprasApi } from "../src/lib/compras/tipos-api";
import type { MarcaParecidaApi } from "../src/lib/marcas/tipos-api";
import { reporteImportacionEjemplo } from "./compras.fixture";
import { catalogoAgrupadores08n, estado08n, fila08n, filas08n, MARCA_08N } from "./fixtures/compras-08n";

/**
 * 08n · R23 (pantalla del importador que corrige) y R16 (una sola guía). Funciones puras de `vista-correcciones.ts`, `descarga-corregido.ts` y
 * los textos de los correctores, más render estático (node) de las piezas nuevas. Datos SINTÉTICOS (`tests/fixtures/compras-08n.ts`).
 */

const RAIZ = path.join(__dirname, "..");
const leer = (f: string) => readFileSync(path.join(RAIZ, f), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

const omitida = (fila: number, motivo: MotivoOmisionCompra, extra: Partial<FilaOmitidaCompra> = {}): FilaOmitidaCompra => ({ fila, motivo, proveedor: "Proveedor Norte", referencia: `PO-${fila}`, linea_ordinal: "1", ...extra });

const marcaLote = (valor: string, filas: number[], extra: Partial<Extract<PorCorregirApi, { campo: "marca" }>> = {}): PorCorregirApi => ({
  campo: "marca",
  clave: `marca|${valor.toUpperCase()}`,
  donde: { valor },
  filas,
  motivo: "marca_desconocida",
  detalle: `La marca «${valor}» no existe.`,
  tipo_linea: "especifica",
  agrupacion_del_archivo: null,
  parecidas: [],
  existente_inactiva: null,
  ...extra,
});

const BRISSA = { id: MARCA_08N.brissa, nombre: "BRISSA", agrupacion: { id: "agr-valor", nombre: "VALOR" } };

/** Las omitidas y los grupos reales del archivo de §5.0, con el diagnóstico del servidor (sin correcciones). */
function previa08n() {
  const filas = filas08n();
  const cat = { estado: estado08n(), agrupadores: catalogoAgrupadores08n() };
  const omitidas: FilaOmitidaCompra[] = [];
  filas.forEach((f, i) => {
    const d = diagnosticarCorregibles(f, cat.estado, cat.agrupadores);
    if (d.fallas.length > 0) omitidas.push({ fila: i + 1, motivo: d.fallas[0].motivo, proveedor: f.proveedor, referencia: f.referencia, linea_ordinal: f.linea_ordinal });
  });
  const porCorregir = armarPorCorregir({ omitidas, filas, originales: filas, invalidas: new Map() }, cat);
  return { filas, omitidas, porCorregir };
}

describe("R23 · firma y cuerpo", () => {
  const marca1 = correccionMarca(marcaLote("BRISA", [1, 3]), BRISSA);
  const llegada = crearCorreccion({ campo: "llegada", donde: { valor: "diciembre" }, periodo: "2026-12" }, { texto: "2026-12", antes: "«diciembre»", filas: [35] });
  const proveedor: CorreccionImportacion = { campo: "proveedor", nombre: "Feria Sr", proveedor: { id: "p-1", nombre: "Feria Sur" } };

  it("firmaCorrecciones cambia al poner, cambiar o quitar una corrección y no depende del orden", () => {
    const base = firmaCorrecciones([]);
    const una = firmaCorrecciones([marca1]);
    expect(una).not.toBe(base);
    expect(firmaCorrecciones([marca1, llegada, proveedor])).toBe(firmaCorrecciones([proveedor, llegada, marca1]));
    const otra = correccionMarca(marcaLote("BRISA", [1, 3]), { id: MARCA_08N.brisaKids, nombre: "BRISA KIDS" });
    expect(firmaCorrecciones(conCorreccion([marca1], otra))).not.toBe(una);
    expect(conCorreccion([marca1], otra)).toHaveLength(1);
    expect(firmaCorrecciones(sinCorreccion([marca1, llegada], marca1.clave))).toBe(firmaCorrecciones([llegada]));
    // El texto que se muestra o las filas no cambian la firma (solo la clave y lo elegido).
    expect(firmaCorrecciones([{ ...marca1, texto: "otro", filas: [9] }])).toBe(una);
  });

  it("cuerpoImportar manda las de proveedor en resoluciones_proveedor y las demás en correcciones; vacías no viajan", () => {
    expect(cuerpoImportar([])).toEqual({});
    expect(cuerpoImportar([marca1, proveedor, llegada])).toEqual({
      resoluciones_proveedor: [{ nombre: "Feria Sr", proveedor_id: "p-1" }],
      correcciones: [
        { campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brissa },
        { campo: "llegada", donde: { valor: "diciembre" }, periodo: "2026-12" },
      ],
    });
  });
});

describe("R23 · resumen y «Aplicar»", () => {
  const reporte = (): Pick<ReporteImportacionComprasApi, "omitidas" | "por_corregir" | "proveedores_por_resolver"> => ({
    omitidas: [
      ...[1, 2, 3, 4, 5, 6].map((f) => omitida(f, "marca_desconocida")),
      omitida(7, "gml_desconocido" as MotivoOmisionCompra),
      omitida(8, "gml_desconocido" as MotivoOmisionCompra),
      omitida(9, "entregas_invalidas"),
      omitida(10, "proveedor_no_registrado"),
      omitida(11, "fecha_invalida"),
      omitida(12, "fecha_invalida"),
    ],
    por_corregir: [
      marcaLote("BRISA", [1, 2, 3, 4, 5, 6]),
      { campo: "gml", clave: "gml|X", donde: { valor: { genero: "HOMBRE", mundo: "URBNO", linea: "DENIM", equivalencia: "" } }, filas: [7, 8], motivo: "mundo_desconocido" as MotivoOmisionCompra, detalle: "", reconocido: { genero_id: null, mundo_id: null, linea_id: null }, sugerencias: [] },
      { campo: "entregas", clave: "entregas|fila:9", donde: { fila: 9, referencia: "PO-9", linea_ordinal: "1" }, filas: [9], motivo: "entregas_invalidas", detalle: "", unidades: 500, texto: { llegada: "", entregas: "2026-12-01;x" }, sugerencia: [], con_embarque: false },
    ],
    proveedores_por_resolver: [{ nombre: "Feria Sr", filas: 1, motivo: "no_registrado", proveedor: null, parecidos: [] }],
  });

  it("«12 filas con errores: 10 se corrigen aquí (en 4 correcciones) y 2 hay que corregirlas en el archivo.»", () => {
    expect(textoResumenErrores(reporte())).toBe("12 filas con errores: 10 se corrigen aquí (en 4 correcciones) y 2 hay que corregirlas en el archivo.");
    expect(textoResumenErrores({ omitidas: [], por_corregir: [], proveedores_por_resolver: [] })).toBeNull();
    expect(textoResumenErrores({ omitidas: [omitida(11, "fecha_invalida")], por_corregir: [], proveedores_por_resolver: [] })).toBe("1 fila con errores: hay que corregirla en el archivo.");
  });

  it("«Aplicar · 12 filas quedan fuera» suma las de proveedores y las demás; sin omitidas, «Aplicar». La 08k sigue igual", () => {
    expect(textoAplicarImportacion(reporte())).toBe("Aplicar · 12 filas quedan fuera");
    expect(textoAplicarImportacion({ omitidas: [omitida(1, "fecha_invalida"), omitida(2, "fecha_invalida")] })).toBe("Aplicar · 2 filas quedan fuera");
    expect(textoAplicarImportacion({ omitidas: [] })).toBe("Aplicar");
    expect(textoAplicar([{ filas: 3 }])).toBe("Aplicar · 3 filas quedan fuera por proveedores sin resolver");
    expect(leer("src/components/compras/importar-compras.tsx")).toContain("textoAplicar={previaVigente ? textoAplicarImportacion(previaVigente.reporte) : \"Aplicar\"}");
  });

  it("después de aplicar: «Se aplicaron 2 correcciones: …»", () => {
    expect(textoCorreccionesAplicadas([])).toBeNull();
    expect(
      textoCorreccionesAplicadas([
        { clave: "marca|BRISA", campo: "marca", antes: "BRISA", despues: "BRISSA", filas: 31 },
        { clave: "llegada|DICIEMBRE", campo: "llegada", antes: "diciembre", despues: "2026-12", filas: 1 },
      ]),
    ).toBe("Se aplicaron 2 correcciones: marca BRISA → BRISSA (31 filas); llegada diciembre → 2026-12 (1 fila).");
  });
});

describe("R23 · editor de entregas", () => {
  it("la suma en vivo, si cuadra y el primer problema", () => {
    const e = estadoEditorEntregas([{ mes: "2026-11", unidades: "300" }], 500, false);
    expect(e).toMatchObject({ suma: 300, cuadra: false, texto: "Suman 300 de 500 unidades." });
    expect(e.problema?.texto).toContain("tienen que sumar 500");
    expect(estadoEditorEntregas([{ mes: "2026-11", unidades: "300" }, { mes: "2026-12", unidades: "200" }], 500, false).problema).toBeNull();
    expect(estadoEditorEntregas([{ mes: "", unidades: "500" }], 500, false).problema).toMatchObject({ indice: 0, campo: "mes" });
    expect(estadoEditorEntregas([{ mes: "2026-12", unidades: "0" }], null, false).problema).toMatchObject({ campo: "unidades" });
    expect(estadoEditorEntregas([{ mes: "2026-11", unidades: "250" }, { mes: "2026-12", unidades: "250" }], 500, true).problema?.texto).toBe("Con embarque, la línea lleva una sola entrega.");
  });

  it("[Repartir en partes iguales]: el resto al primero; [Todo en un mes]; un mes repetido se funde", () => {
    const r = repartirIguales([{ mes: "2026-10", unidades: "" }, { mes: "2026-11", unidades: "" }, { mes: "2026-12", unidades: "" }], 500);
    expect(r.map((f) => f.unidades)).toEqual(["168", "166", "166"]);
    expect(repartirIguales([{ mes: "2026-11", unidades: "" }, { mes: "", unidades: "9" }], 10)).toEqual([{ mes: "2026-11", unidades: "10" }, { mes: "", unidades: "9" }]);
    expect(todoEnUnMes([{ mes: "", unidades: "1" }, { mes: "2026-12", unidades: "2" }], 500)).toEqual([{ mes: "2026-12", unidades: "500" }]);
    expect(entregasDelEditor([{ mes: "2026-12", unidades: "300" }, { mes: "2026-12", unidades: "200" }])).toEqual([{ periodo: "2026-12", unidades: 500 }]);
    expect(textoEntregas([{ periodo: "2026-11", unidades: 300 }, { periodo: "2026-12", unidades: 200 }])).toBe("2026-11:300;2026-12:200");
  });

  it("se abre con la sugerencia del servidor (2026-12 con 500) y, con embarque, un solo mes", () => {
    expect(inicialEditorEntregas({ sugerencia: [{ periodo: "2026-12", unidades: 500 }], con_embarque: false })).toEqual([{ mes: "2026-12", unidades: "500" }]);
    expect(inicialEditorEntregas({ sugerencia: [], con_embarque: false })).toEqual([{ mes: "", unidades: "" }]);
    expect(inicialEditorEntregas({ sugerencia: [{ periodo: "2026-11", unidades: null }, { periodo: "2026-12", unidades: null }], con_embarque: true })).toEqual([{ mes: "2026-11", unidades: "" }]);
  });

  it("render: [Usar estas entregas] con aria-disabled mientras no cuadra (y sin él cuando cuadra); unidades con teclado numérico", () => {
    const props = { titulo: "Entregas de la fila 2", alcance: "Fila 2 · Feria Sur · PO-5002 · línea 1", detalle: "", total: 500, conEmbarque: false, ocupado: false, onUsar: noop, onCerrar: noop };
    const mal = html(createElement(EditorEntregas, { ...props, inicial: [{ mes: "2026-11", unidades: "300" }] }));
    expect(mal).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Usar estas entregas<\/button>/);
    expect(mal).toContain("Suman 300 de 500 unidades.");
    expect(mal).toContain('inputMode="numeric"');
    expect(mal).toContain("text-alerta");
    const bien = html(createElement(EditorEntregas, { ...props, inicial: [{ mes: "2026-12", unidades: "500" }] }));
    expect(bien).not.toMatch(/aria-disabled="true"[^>]*>Usar estas entregas/);
    expect(bien).toContain("text-exito");
    const conEmbarque = html(createElement(EditorEntregas, { ...props, conEmbarque: true, inicial: [{ mes: "2026-12", unidades: "500" }] }));
    expect(conEmbarque).toContain("Con embarque, la línea lleva una sola entrega.");
    expect(conEmbarque).not.toContain("Repartir en partes iguales");
  });
});

describe("R23 · la espera de 800 ms y solo la respuesta más reciente", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("tres correcciones seguidas van en una sola vista previa, con la última lista", () => {
    const enviar = vi.fn();
    const p = crearProgramadorPrevia<string[]>(enviar);
    p.programar(["a"]);
    vi.advanceTimersByTime(300);
    p.programar(["a", "b"]);
    vi.advanceTimersByTime(300);
    p.programar(["a", "b", "c"]);
    expect(p.pendiente()).toBe(true);
    vi.advanceTimersByTime(ESPERA_PREVIA_MS - 1);
    expect(enviar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(ESPERA_PREVIA_MS).toBe(800);
  });

  it("cancelar (otro archivo u otra hoja) descarta la que esperaba", () => {
    const enviar = vi.fn();
    const p = crearProgramadorPrevia<number>(enviar);
    p.programar(1);
    p.cancelar();
    vi.advanceTimersByTime(2_000);
    expect(enviar).not.toHaveBeenCalled();
    expect(p.pendiente()).toBe(false);
  });

  it("una respuesta vieja que llega tarde no se pinta", async () => {
    const turnos = crearTurnos();
    const pintadas: string[] = [];
    const pedir = async (nombre: string, ms: number) => {
      const t = turnos.nuevo();
      await new Promise((r) => setTimeout(r, ms));
      if (turnos.vigente(t)) pintadas.push(nombre);
    };
    const lenta = pedir("vieja", 1_000);
    const rapida = pedir("nueva", 100);
    await vi.advanceTimersByTimeAsync(1_000);
    await Promise.all([lenta, rapida]);
    expect(pintadas).toEqual(["nueva"]);
    turnos.invalidar();
    expect(turnos.vigente(2)).toBe(false);
  });

  it("el hook usa el programador y los turnos, y descarta la respuesta que no es la vigente", () => {
    const hook = leer("src/components/compras/use-importar-compras.ts");
    expect(hook).toContain("crearProgramadorPrevia");
    expect(hook).toMatch(/if \(!turnos\.vigente\(turno\)\) return;/);
    expect(hook).toContain("programador.programar({ lista, ep })");
  });
});

describe("R23 · más de 2 000 filas: [Revisar de nuevo (n)]", () => {
  it("hasta 2 000 filas se rehace sola; con más, no", () => {
    expect(UMBRAL_PREVIA_AUTOMATICA).toBe(2_000);
    expect(previaAutomatica(2_000)).toBe(true);
    expect(previaAutomatica(2_001)).toBe(false);
    expect(leer("src/components/compras/use-importar-compras.ts")).toMatch(/function pedirPrevia\([^)]*\) \{\s*if \(!automatica\) return;/);
  });

  it("[Revisar de nuevo (n)] cuenta las puestas, cambiadas y quitadas desde la vista previa vigente", () => {
    const a = correccionMarca(marcaLote("BRISA", [1]), BRISSA);
    const b = crearCorreccion({ campo: "llegada", donde: { valor: "diciembre" }, periodo: "2026-12" }, { texto: "2026-12", antes: "", filas: [35] });
    const c = crearCorreccion({ campo: "viaje", donde: { valor: "V-1" }, viaje_id: null }, { texto: "sin viaje", antes: "", filas: [40] });
    const antes = firmasPorClave([a, b]);
    const cambiada = correccionMarca(marcaLote("BRISA", [1]), { id: MARCA_08N.brisaKids, nombre: "BRISA KIDS" });
    expect(pendientesDeRevisar(antes, firmasPorClave([a, b]))).toBe(0);
    expect(pendientesDeRevisar(antes, firmasPorClave([cambiada, c]))).toBe(3);
    expect(textoRevisarDeNuevo(3)).toBe("Revisar de nuevo (3)");
  });

  it("QA H5: si la vista previa automática falla, deja de decir «Rehaciendo…» y Aplicar sigue deshabilitado", () => {
    const firma = "archivo|mapeo|no|marca:BRISA|e0";
    expect(previaNoSeRehizo(null, firma)).toBe(false);
    expect(previaNoSeRehizo(firma, firma)).toBe(true);
    // Otra corrección cambia la firma: se vuelve a pedir y otra vez dice «Rehaciendo…».
    expect(previaNoSeRehizo(firma, `${firma}|marca:BRISOL`)).toBe(false);

    expect(html(createElement(AvisoPreviaRehaciendo, { fallo: false }))).toContain("Rehaciendo la previsualización con tus correcciones…");
    const fallo = html(createElement(AvisoPreviaRehaciendo, { fallo: true }));
    expect(fallo).not.toContain("Rehaciendo");
    expect(fallo).toContain(textoPreviaRehaciendo(true));
    expect(textoPreviaRehaciendo(true)).toBe("No se pudo rehacer la previsualización con tus correcciones (el motivo está arriba). Lo que ves no las incluye: pulsa «Previsualizar» para intentarlo de nuevo.");
    expect(fallo).toContain('aria-live="polite"');

    // El hook anota la firma que falló solo al previsualizar, la limpia al volver a pedir y la pantalla pinta el aviso con ella.
    const hook = leer("src/components/compras/use-importar-compras.ts");
    expect(hook).toMatch(/if \(turnos\.vigente\(turno\)\) \{\s*setError\(textoErrorImportar\(e\)\);\s*if \(modo === "previsualizar"\) setFirmaFallida\(firmaCon\(lista, ep\)\);/);
    expect(hook).toContain('if (modo === "previsualizar") setFirmaFallida(null);');
    expect(hook).toContain("const noSeRehizo = previaNoSeRehizo(firmaFallida, firmaActual);");
    expect(leer("src/components/compras/importar-compras.tsx")).toContain("{desactualizada && imp.automatica && <AvisoPreviaRehaciendo fallo={imp.noSeRehizo} />}");
    // La vista previa sigue sin ser la vigente (la firma no cambió al fallar): Aplicar deshabilitado.
    const botones = html(createElement(BotonesImportar, { mapeoCompleto: true, enviando: null, previaVigente: false, previaDesactualizada: true, aplicado: false, onEnviar: noop, textoAplicar: "Aplicar" }));
    expect(botones).toMatch(/<button[^>]*disabled=""[^>]*>Aplicar<\/button>/);
  });

  it("«Aplicar» queda deshabilitado sin una vista previa vigente (la firma ya cambió)", () => {
    const h = html(createElement(BotonesImportar, { mapeoCompleto: true, enviando: null, previaVigente: false, previaDesactualizada: true, aplicado: false, onEnviar: noop, textoAplicar: "Aplicar" }));
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Aplicar<\/button>/);
  });
});

describe("R23 · aviso al salir", () => {
  it("«Tienes 4 correcciones sin aplicar. Si sales, se pierden.» con la guardia de salida mientras haya correcciones sin aplicar", () => {
    expect(textoAvisoSalida(4)).toBe("Tienes 4 correcciones sin aplicar. Si sales, se pierden.");
    expect(textoAvisoSalida(1)).toBe("Tienes 1 corrección sin aplicar. Si sales, se pierden.");
    const src = leer("src/components/compras/importar-compras.tsx");
    expect(src).toContain("useGuardiaSalida(imp.sinAplicar > 0)");
    expect(src).toContain("mensaje={textoAvisoSalida(imp.sinAplicar)}");
    expect(leer("src/components/compras/use-importar-compras.ts")).toContain("const sinAplicar = final === null ? correcciones.length : 0;");
  });
});

describe("R23 · «Descargar archivo corregido» (libroCorregido)", () => {
  const archivo = {
    columnas: ["PROVEEDOR", "REFERENCIA", "LINEA_ORDINAL", "MARCA", "UNIDADES", "LLEGADA", "EMBARQUE"],
    filas: [
      { PROVEEDOR: "Proveedor Norte", REFERENCIA: "PO-5001", LINEA_ORDINAL: "1", MARCA: "BRISA", UNIDADES: "500", LLEGADA: "2026-12", EMBARQUE: "" },
      { PROVEEDOR: "Feria Sur", REFERENCIA: "PO-5002", LINEA_ORDINAL: "1", MARCA: "ALFA", UNIDADES: "500", LLEGADA: "2026-12-01", EMBARQUE: "EMB-NUEVO" },
      { PROVEEDOR: "Feria Sur", REFERENCIA: "PO-5003", LINEA_ORDINAL: "1", MARCA: "ALFA", UNIDADES: "10", LLEGADA: "2026-12", EMBARQUE: "" },
    ],
  };
  const mapeo = Object.fromEntries(CAMPOS_COMPRAS.map((c) => [c.campo, archivo.columnas.includes(c.alias[0]) ? c.alias[0] : ""])) as Parameters<typeof libroCorregido>[0]["mapeo"];

  it("escribe las celdas del servidor y la columna CORRECCIONES; agrega ENTREGAS y PAQUETE si el archivo no las traía", () => {
    const h = libroCorregido({
      archivo,
      mapeo,
      campos: CAMPOS_COMPRAS,
      celdas: [
        { fila: 1, campo: "marca", valor: "BRISSA" },
        { fila: 2, campo: "llegada", valor: "" },
        { fila: 2, campo: "entregas", valor: "2026-11:300;2026-12:200" },
        { fila: 2, campo: "embarque", valor: "EMB-261201" },
        { fila: 2, campo: "paquete", valor: "PQ-2701" },
      ],
    });
    expect(h[0]).toEqual([...archivo.columnas, "ENTREGAS", "PAQUETE", COLUMNA_CORRECCIONES]);
    const col = (n: string) => h[0].indexOf(n);
    expect(h[1][col("MARCA")]).toBe("BRISSA");
    expect(h[1][col(COLUMNA_CORRECCIONES)]).toBe("MARCA: BRISA → BRISSA");
    expect(h[2][col("LLEGADA")]).toBe("");
    expect(h[2][col("ENTREGAS")]).toBe("2026-11:300;2026-12:200");
    expect(h[2][col("PAQUETE")]).toBe("PQ-2701");
    expect(h[2][col(COLUMNA_CORRECCIONES)]).toBe("LLEGADA: 2026-12-01 → (vacía); ENTREGAS: (vacía) → 2026-11:300;2026-12:200; EMBARQUE: EMB-NUEVO → EMB-261201; PAQUETE: (vacía) → PQ-2701");
    // La fila sin cambios queda igual, con CORRECCIONES vacía.
    expect(h[3]).toEqual([...archivo.columnas.map((c) => archivo.filas[2][c as keyof (typeof archivo.filas)[2]]), "", "", ""]);
  });

  it("lo que viene de la base va con celdaSegura (un nombre que empieza por = no se lee como fórmula)", () => {
    const h = libroCorregido({ archivo, mapeo, campos: CAMPOS_COMPRAS, celdas: [{ fila: 1, campo: "marca", valor: "=HIPERVINCULO(1)" }] });
    const col = h[0].indexOf("MARCA");
    expect(h[1][col]).toBe("'=HIPERVINCULO(1)");
    expect(String(h[1][h[0].indexOf(COLUMNA_CORRECCIONES)])).not.toMatch(/^[=+\-@]/);
  });

  it("QA H6: un código de VIAJE, EMBARQUE o PAQUETE que empieza por `-` va tal cual y se reconoce al reimportar (R9); lo demás sigue con celdaSegura", () => {
    const h = libroCorregido({
      archivo,
      mapeo,
      campos: CAMPOS_COMPRAS,
      celdas: [
        { fila: 1, campo: "embarque", valor: "-261201" },
        { fila: 1, campo: "marca", valor: "-MARCA" },
        { fila: 2, campo: "embarque", valor: "=1+1" },
        { fila: 3, campo: "paquete", valor: "-PQ-1" },
      ],
    });
    const col = (n: string) => h[0].indexOf(n);
    expect(h[1][col("EMBARQUE")]).toBe("-261201");
    expect(h[1][col("MARCA")]).toBe("'-MARCA");
    expect(h[2][col("EMBARQUE")]).toBe("'=1+1"); // no es un código válido: sigue neutralizado
    expect(h[3][col("PAQUETE")]).toBe("-PQ-1");
    expect(valorCeldaCorregida("viaje", "-2612")).toBe("-2612");
    expect(valorCeldaCorregida("viaje", "-26 12")).toBe("'-26 12");
    expect(valorCeldaCorregida("proveedor", "-X")).toBe("'-X");

    // Reimportar: con la celda tal cual, el embarque «-261201» se reconoce; con el apóstrofo, no.
    const base = catalogoAgrupadores08n();
    const cat = { ...base, embarques: [...base.embarques, { id: "e0000000-0000-4000-8000-000000000777", codigo: "-261201", estado: "planificado" as const, viaje_id: null, periodo_llegada: "2026-12", nombre: "Con guion" }] };
    const fallaEmbarque = (embarque: string) => diagnosticarCorregibles(fila08n({ embarque, llegada: "2026-12" }), estado08n(), cat).fallas.some((f) => f.campo === "embarque");
    expect(fallaEmbarque(String(h[1][col("EMBARQUE")]))).toBe(false);
    expect(fallaEmbarque("'-261201")).toBe(true);
  });

  it("una columna que no existe y cuyo valor nuevo es vacío no se agrega; el nombre es <archivo>-corregido.xlsx", () => {
    const h = libroCorregido({ archivo, mapeo, campos: CAMPOS_COMPRAS, celdas: [{ fila: 1, campo: "paquete", valor: "" }] });
    expect(h[0]).not.toContain("PAQUETE");
    expect(nombreArchivoCorregido("compras dic.xlsx")).toBe("compras dic-corregido.xlsx");
  });
});

describe("R23 · marca: M7 (crear con el mismo texto) y M3 (las filas sin marca de la compra)", () => {
  it("M7: crear la marca con el mismo texto del archivo no guarda corrección; con otro nombre o en una fila vacía, sí", () => {
    const g = marcaLote("brisa ", [1, 3]);
    expect(debeGuardarCorreccionMarca(g, "BRISA")).toBe(false);
    expect(debeGuardarCorreccionMarca(g, "BRISSA")).toBe(true);
    const vacia: PorCorregirApi = { ...marcaLote("", [51]), clave: "marca|fila:51", donde: { fila: 51, referencia: "PO-5005", linea_ordinal: "1" }, motivo: "falta_marca" as MotivoOmisionCompra };
    expect(debeGuardarCorreccionMarca(vacia, "BRISA")).toBe(true);
  });

  it("M7: la marca creada sube la época (la vista previa anterior deja de valer) y pide una vista previa nueva aunque no haya corrección", () => {
    const hook = leer("src/components/compras/use-importar-compras.ts");
    expect(hook).toMatch(/function maestroCreado\(nuevas: readonly CorreccionPantalla\[\] = \[\]\) \{\s*const ep = epoca \+ 1;/);
    expect(hook).toContain("pedirPrevia(siguientes, ep);");
    expect(hook).toContain("|e${ep}");
    const corrector = leer("src/components/compras/corrector-marca.tsx");
    expect(corrector).toContain("ctx.onMaestroCreado(correcciones(m, debeGuardarCorreccionMarca(grupo, m.nombre)));");
  });

  it("M3: el atajo genera una corrección por fila solo para las filas de esa compra con MARCA vacía (filas 51 a 53)", () => {
    const { omitidas, porCorregir } = previa08n();
    // Las tres filas de PO-5005 forman un grupo por fila cada una.
    for (const f of [51, 52, 53]) expect(porCorregir.some((g) => g.campo === "marca" && "fila" in g.donde && g.donde.fila === f), String(f)).toBe(true);
    const otras = gruposAtajoCompra(51, porCorregir, omitidas);
    expect(otras.map((g) => g.filas[0])).toEqual([52, 53]);
    const correcciones = otras.map((g) => correccionMarca(g, BRISSA));
    expect(correcciones.map((c) => c.cuerpo)).toEqual([
      { campo: "marca", donde: { fila: 52, referencia: "PO-5005", linea_ordinal: "2" }, marca_id: MARCA_08N.brissa },
      { campo: "marca", donde: { fila: 53, referencia: "PO-5005", linea_ordinal: "3" }, marca_id: MARCA_08N.brissa },
    ]);
    expect(textoAtajoCompra("BRISSA", 2, "PO-5005")).toBe("Usar BRISSA también en las otras 2 filas sin marca de PO-5005");
    // Una fila con marca escrita (lote «BRISA») no ofrece el atajo.
    expect(gruposAtajoCompra(1, porCorregir, omitidas)).toEqual([]);
  });

  it("el lote «BRISA» es una tarjeta (31 filas, la primera) y las filas 38 a 47 no esperan nada", () => {
    const { porCorregir } = previa08n();
    const tarjetas = gruposEnTarjeta(porCorregir);
    expect(tarjetas[0].filas).toHaveLength(31);
    expect(tarjetas.every((g) => g.filas.length >= 2)).toBe(true);
    for (let f = 38; f <= 47; f++) expect(porCorregir.some((g) => g.filas.includes(f)), String(f)).toBe(false);
  });
});

describe("R23 · alta rápida de marca y parecidas", () => {
  const parecida = (extra: Partial<MarcaParecidaApi> = {}): MarcaParecidaApi => ({
    id: "m1",
    nombre: "BRISSA",
    codigo: "BRISSA",
    agrupacion: { id: "a", nombre: "VALOR" },
    activo: true,
    cuenta_como: null,
    admite_lote: true,
    similitud: 0.92,
    motivo: "similar",
    ...extra,
  });

  it("lo que se dice de cada parecida", () => {
    expect(detallesParecida(parecida(), false)).toEqual(["VALOR"]);
    expect(detallesParecida(parecida({ cuenta_como: "ALFA", admite_lote: false }), true)).toEqual(["VALOR", "cuenta como ALFA", "no admite UNA_MARCA"]);
    expect(detallesParecida(parecida({ admite_lote: false }), false)).toEqual(["VALOR"]);
    expect(detallesParecida(parecida({ motivo: "mismo_codigo", activo: false }), false)).toEqual(["VALOR", "mismo código, otro nombre", "desactivada: pide a un planner que la reactive"]);
  });

  it("409 marca_existente activa se usa; desactivada, se explica; marca_parecida abre la lista; lo demás se explica", () => {
    const existente = { id: "m1", nombre: "BRISSA", agrupacion: { id: "a", nombre: "VALOR" }, activo: true };
    const e409 = (codigo: string, cuerpo: object) => new ErrorApi("mensaje de la API", 409, codigo, { error: "mensaje de la API", codigo, ...cuerpo });
    expect(accionErrorAltaMarca(e409("marca_existente", { marca: existente }))).toMatchObject({ tipo: "usar", marca: existente });
    expect(accionErrorAltaMarca(e409("marca_existente", { marca: { ...existente, activo: false } }))).toEqual({ tipo: "error", mensaje: "mensaje de la API" });
    expect(accionErrorAltaMarca(e409("marca_parecida", { parecidas: [parecida()] }))).toMatchObject({ tipo: "parecidas", parecidas: [parecida()] });
    expect(accionErrorAltaMarca(e409("codigo_en_uso", { marca: existente }))).toMatchObject({ tipo: "error" });
    expect(accionErrorAltaMarca(e409("marca_generica", {}))).toMatchObject({ tipo: "error" });
    expect(accionErrorAltaMarca(new Error("sin conexión"))).toMatchObject({ tipo: "error" });
  });

  it("el diálogo manda POST /api/marcas/alta-rapida con nombre, agrupación y confirmar_parecida; la agrupación sale de los datos", () => {
    const src = leer("src/components/compras/dialogo-alta-marca.tsx");
    expect(src).toContain('export const URL_ALTA_RAPIDA_MARCA = "/api/marcas/alta-rapida";');
    expect(src).toContain("api.post<MarcaFila>(URL_ALTA_RAPIDA_MARCA, cuerpo)");
    expect(src).toContain("confirmar_parecida: true");
    expect(src).toContain("useAgrupacionesMarca(true)");
    expect(src).not.toMatch(/PREMIUM|RECONOCIDO|MID VALUE|ULTRA LOW/);
    expect(src).toContain("No, es una marca nueva");
  });
});

describe("R23 · correctores: textos y elecciones", () => {
  it("llegada: «Usar 2026-12 para las 8 filas con LLEGADA «diciembre»»", () => {
    expect(textoUsarLlegada("2026-12", 8, "diciembre")).toBe("Usar 2026-12 para las 8 filas con LLEGADA «diciembre»");
    expect(textoUsarLlegada("", 1, "dic")).toBe("Usar el mes para la fila con LLEGADA «dic»");
  });

  it("GML: se abre con lo que el archivo trajo bien", () => {
    const nodos = [{ nodoId: "n1", generoId: "g1", genero: "HOMBRE", mundoId: "m1", mundo: "URBANO", lineaId: "l1", linea: "DENIM", gmle: false, vigente: true, equivalencias: [] }];
    expect(valorInicialGml({ genero_id: "g1", mundo_id: null, linea_id: null }, nodos)).toEqual({ genero: "g1", mundo: "", nodo: "", equivalencia: "" });
    expect(valorInicialGml({ genero_id: "g1", mundo_id: "m1", linea_id: "l1" }, nodos)).toEqual({ genero: "g1", mundo: "m1", nodo: "n1", equivalencia: "" });
    expect(valorInicialGml({ genero_id: null, mundo_id: "m1", linea_id: null }, nodos)).toEqual({ genero: "", mundo: "", nodo: "", equivalencia: "" });
  });

  it("embarque: candidatos con paquete, otros asignables sin cancelados ni recibidos, Ingreso CD el 15 y el aviso del mes en el modal", () => {
    expect(textoCandidatoEmbarque({ codigo: "EMB-261201", mes_destino: "2027-01", paquete: { id: "p", codigo: "PQ-2701" } })).toBe("EMB-261201 · paquete PQ-2701, ingreso 2027-01");
    expect(textoCandidatoEmbarque({ codigo: "EMB-261201", mes_destino: "2026-12", paquete: null })).toBe("EMB-261201 · ingreso 2026-12");
    const e = (id: string, estado: "planificado" | "en_transito" | "recibido" | "cancelado", periodo: string) => ({ id, codigo: id, nombre: id, tipo: "importacion" as const, estado, periodo_llegada: periodo, viaje_id: null, revision: 1 });
    expect(otrosEmbarques([e("B", "planificado", "2026-12"), e("A", "en_transito", "2026-11"), e("C", "recibido", "2026-10"), e("D", "cancelado", "2026-10"), e("E", "planificado", "2026-12")], [{ id: "E" }]).map((x) => x.id)).toEqual(["A", "B"]);
    expect(quinceDelMes("2026-12")).toBe("2026-12-15");
    expect(quinceDelMes(null)).toBeNull();
    expect(avisoMesRequerido({ mes: "2026-12", filas: 12 }, { llegada: "2026-11-20", ingreso: "" })).toBe("Las 12 filas llegan en 2026-12: el ingreso al stock tiene que caer en ese mes o no entrarán.");
    expect(avisoMesRequerido({ mes: "2026-12", filas: 1 }, { llegada: "2026-11-20", ingreso: "2026-12-02" })).toBeNull();
    expect(avisoMesRequerido(null, { llegada: "2026-11-20", ingreso: "" })).toBeNull();
  });

  it("viaje y embarque: los modales se abren prellenados (inicial) y el de embarque con mesRequerido; nada en otra pestaña", () => {
    const viaje = leer("src/components/compras/corrector-viaje.tsx");
    const embarque = leer("src/components/compras/corrector-embarque.tsx");
    expect(viaje).toMatch(/<ModalViaje[\s\S]*inicial=\{\{ codigo: grupo\.crear\.codigo/);
    expect(embarque).toMatch(/<ModalEmbarque[\s\S]*mesRequerido=\{grupo\.mes \?/);
    expect(viaje).toContain("useOpciones(true)");
    expect(embarque).toContain("useOpciones(true)");
    for (const f of [viaje, embarque]) expect(f).not.toMatch(/target=["{]_blank/);
  });
});

describe("R23 · «Por corregir» y la columna «Corregir»", () => {
  const lote = marcaLote("BRISA", [1, 3, 4]);
  const porFila: PorCorregirApi = { campo: "entregas", clave: "entregas|fila:2", donde: { fila: 2, referencia: "PO-5002", linea_ordinal: "1" }, filas: [2], motivo: "entregas_invalidas", detalle: "", unidades: 500, texto: { llegada: "", entregas: "x" }, sugerencia: [], con_embarque: false };

  it("una tarjeta por grupo de dos o más filas con su botón de 44 px; las hechas con [Cambiar] y [Quitar corrección]", () => {
    const hecha = correccionMarca(marcaLote("ALFAA", [9, 10]), BRISSA);
    const h = html(createElement(PorCorregirImportacion, { porCorregir: [lote, porFila], correcciones: [hecha], descartadas: [], ocupado: false, onAbrir: noop, onQuitar: noop }));
    expect(h).toContain("Por corregir (1)");
    expect(h).toContain("La marca «BRISA» no existe · 3 filas");
    expect(h).toMatch(/class="[^"]*min-h-11[^"]*"[^>]*>Elegir marca</);
    expect(h).toContain("Se usará BRISSA (VALOR) · 2 filas");
    expect(h).toContain("Quitar corrección");
    expect(h).toContain('data-foco-grupo="marca|BRISA"');
    const nada = html(createElement(PorCorregirImportacion, { porCorregir: [porFila], correcciones: [hecha], descartadas: [], ocupado: false, onAbrir: noop, onQuitar: noop }));
    expect(nada).toContain(TEXTO_NADA_POR_CORREGIR);
    expect(html(createElement(PorCorregirImportacion, { porCorregir: [], correcciones: [], descartadas: [], ocupado: false, onAbrir: noop, onQuitar: noop }))).toBe("");
  });

  it("la celda: el botón del campo, «Se corrige junto con N filas más», «Corregir solo esta fila» (marca y GML), «Corregida: X»; sin nada, «Corrígelo en el archivo»", () => {
    const fila = omitida(3, "marca_desconocida");
    const h = html(createElement(CeldaCorregir, { fila, grupos: [lote], hechas: [], ocupado: false, onAbrir: noop }));
    expect(h).toContain("Elegir marca");
    expect(h).toContain(textoJuntoCon(2));
    expect(textoJuntoCon(29)).toBe("Se corrige junto con 29 filas más");
    expect(h).toContain("Corregir solo esta fila");
    expect(h).toContain('data-foco-grupo="fila:3"');
    const hecha = { ...correccionMarca(lote, BRISSA), grupo: lote };
    const con = html(createElement(CeldaCorregir, { fila, grupos: [lote], hechas: [hecha], ocupado: false, onAbrir: noop }));
    expect(con).toContain("Corregida: BRISSA (VALOR)");
    expect(con).toContain(">Cambiar<");
    const entregas = html(createElement(CeldaCorregir, { fila: omitida(2, "entregas_invalidas"), grupos: [porFila], hechas: [], ocupado: false, onAbrir: noop }));
    expect(entregas).toContain("Editar entregas");
    expect(entregas).not.toContain("Corregir solo esta fila");
    expect(html(createElement(CeldaCorregir, { fila: omitida(11, "fecha_invalida"), grupos: [], hechas: [], ocupado: false, onAbrir: noop }))).toContain(TEXTO_CORRIGELO_EN_ARCHIVO);
    expect(html(createElement(CeldaCorregir, { fila: omitida(12, "proveedor_no_registrado"), grupos: [], hechas: [], ocupado: false, onAbrir: noop }))).toContain("Proveedores por resolver");
  });

  it("el foco tras corregir sigue el orden de la pantalla: tarjetas y después las filas con algo que corregir", () => {
    expect(ordenFocoGrupos([lote, porFila], [omitida(1, "marca_desconocida"), omitida(2, "entregas_invalidas"), omitida(11, "fecha_invalida")])).toEqual(["marca|BRISA", "fila:1", "fila:2"]);
  });

  it("el reporte: resumen de errores, «Por corregir», la columna «Corregir», el chip «Se corrigen aquí», «corregida» y las fechas en una línea", () => {
    const base = reporteImportacionEjemplo("previsualizar");
    const reporte: ReporteImportacionComprasApi = {
      ...base,
      omitidas: [omitida(1, "marca_desconocida"), omitida(3, "marca_desconocida"), omitida(4, "marca_desconocida"), omitida(11, "fecha_invalida")],
      por_corregir: [lote],
      proveedores_por_resolver: [],
      lineas: base.lineas.map((l, i) => (i === 0 ? { ...l, corregida: ["marca"] } : l)),
      avisos: [{ fila: 7, aviso: "fecha_leida_como_mes" }, { fila: 8, aviso: "fecha_leida_como_mes" }],
      resumen: { fechas_leidas_como_mes: 2 },
    };
    const h = html(createElement(ReporteImportacionCompras, { titulo: "3. Previsualización", reporte, nombreArchivo: "a.xlsx", porResolver: createElement("div"), correccion: { correcciones: [], ocupado: false, onAbrir: noop, onQuitar: noop } }));
    expect(h).toContain("4 filas con errores: 3 se corrigen aquí (en 1 corrección) y 1 hay que corregirla en el archivo.");
    expect(h).toContain("Por corregir (1)");
    expect(h).toContain(">Corregir<");
    expect(h).toContain("Se corrigen aquí");
    expect(h).toContain(">corregida<");
    expect(h).toContain("2 fechas se leyeron como su mes: revisa que sea el correcto (la fecha venía en otra forma, como 15/12/2026 o dic-26).");
    // QA H4: el aviso no culpa a Excel (sale también con formas como 15/12/2026 o dic-26 escritas a mano).
    expect(h).not.toContain("Excel había cambiado");
    expect(h).not.toMatch(/Fila 7: una fecha se leyó como su mes/);
    // Sin `correccion` (el resultado), la tabla es la de siempre.
    const final = html(createElement(ReporteImportacionCompras, { titulo: "4. Resultado", reporte: { ...reporte, modo: "aplicar" }, nombreArchivo: "a.xlsx" }));
    expect(final).not.toContain(">Corregir<");
    expect(final).not.toContain("Por corregir");
  });

  it("TablaErrores sin las props nuevas no cambia (los demás importadores)", () => {
    const props = { errores: [omitida(1, "fecha_invalida")], todas: [omitida(1, "fecha_invalida")], aplicado: false, nombreArchivo: "a.csv", columnasFila: [], etiquetas: { fecha_invalida: "Fecha inválida" }, motivosCorregibles: new Set(["fecha_invalida"]) };
    const sin = html(createElement(TablaErrores<FilaOmitidaCompra>, props));
    expect(sin).not.toContain("Corregir");
    expect(sin).toContain("Estas filas NO se cargarán.");
    const con = html(createElement(TablaErrores<FilaOmitidaCompra>, { ...props, columnaAccion: { titulo: "Corregir", render: () => "x" }, filtroExtra: { id: "aqui", label: "Se corrigen aquí", pasa: () => true }, aviso: "otro aviso" }));
    expect(con).toContain("Corregir");
    expect(con).toContain("Se corrigen aquí");
    expect(con).toContain("otro aviso");
  });
});

describe("R18 (pantalla) · lo aplicado contra lo previsto, con cualquier motivo", () => {
  it("las filas que la vista previa dejaba fuera por otro motivo y entraron al aplicar se cuentan con un texto general", () => {
    const previsto = { omitidas: [omitida(1, "marca_desconocida"), omitida(3, "marca_desconocida"), omitida(9, "fecha_invalida")] };
    const aplicado = { omitidas: [omitida(9, "fecha_invalida")] };
    expect(compararAplicadoConPrevisto(previsto, aplicado)).toEqual(["Se importaron 2 filas más de las que mostraba la vista previa: lo que les faltaba se creó o se corrigió entretanto."]);
  });

  it("con proveedores y otros motivos a la vez, un texto para cada uno (el de la 08k no cambia)", () => {
    const previsto = { omitidas: [omitida(1, "proveedor_sin_contacto"), omitida(2, "marca_desconocida")] };
    expect(compararAplicadoConPrevisto(previsto, { omitidas: [] })).toEqual([
      "Se importaron 1 fila más de las que mostraba la vista previa: el proveedor completó su contacto entretanto.",
      "Se importaron 1 fila más de las que mostraba la vista previa: lo que les faltaba se creó o se corrigió entretanto.",
    ]);
  });
});

describe("R16 · una sola guía", () => {
  it("el texto de guia-importar.ts aparece igual en INSTRUCCIONES y en el plegable de la pantalla", () => {
    const hoja = hojaInstrucciones(false, [], []).map((f) => String(f[0] ?? ""));
    expect(hoja[0]).toBe(SECCION_GUIA_PLANTILLA);
    for (const l of lineasGuiaImportar()) expect(hoja, l).toContain(l);
    const pantalla = html(createElement(GuiaImportar));
    expect(pantalla).toContain("¿Cómo lleno el archivo?");
    expect(pantalla).toContain("<details");
    const decodificar = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const textoPantalla = decodificar(pantalla);
    for (const p of PUNTOS_GUIA_IMPORTAR) {
      expect(textoPantalla, p.texto).toContain(p.texto);
      for (const s of p.sub ?? []) expect(textoPantalla, s).toContain(s);
    }
  });

  it("menciona MARCA sin agrupación, las dos formas de LLEGADA y ENTREGAS y el aviso del formato de Excel; no dice «M8»", () => {
    const todo = lineasGuiaImportar().join("\n");
    expect(todo).toContain("La agrupación sale de la marca: no la escribas.");
    expect(todo).toContain("LLEGADA, si llega todo junto");
    expect(todo).toContain("ENTREGAS, si llega en partes");
    expect(todo).toContain("formato Texto");
    expect(todo).not.toContain("M8");
    expect(PUNTOS_GUIA_IMPORTAR).toHaveLength(13);
  });

  it("la pantalla del importador pinta la guía bajo el título", () => {
    expect(leer("src/components/compras/importar-compras.tsx")).toMatch(/<div className="space-y-3">\s*<GuiaImportar \/>/);
  });
});

describe("Maestros › Marcas · lo creado al importar (§4.6)", () => {
  const m = (nombre: string, origen: "maestros" | "carga_venta" | "importador_compras" | null, creada_at: string | null = null, creada_por: string | null = null) => ({ nombre, origen, creada_at, creada_por });

  it("la línea de autoría según el origen; sin origen, nada", () => {
    expect(textoAutoriaMarca(m("BRISA", "importador_compras", "2026-12-16T15:00:00Z", "C1"))).toBe("Creada al importar compras · C1 · 16-dic-26");
    expect(textoAutoriaMarca(m("ALFA", "maestros"))).toBe("Creada en Maestros");
    expect(textoAutoriaMarca(m("BETA", "carga_venta"))).toBe("Creada al cargar la venta");
    expect(textoAutoriaMarca(m("VIEJA", null))).toBeNull();
    expect(textoAutoriaMarca(m("SIN AUTOR", "importador_compras"))).toBe("Creada al importar compras");
  });

  it("el chip «Creadas al importar» deja las del importador, de la más nueva a la más vieja", () => {
    const lista = [m("A", "importador_compras", "2026-12-10T10:00:00Z"), m("B", "maestros", "2026-12-17T10:00:00Z"), m("C", "importador_compras", "2026-12-16T10:00:00Z"), m("D", null)];
    expect(creadasAlImportarPrimeroNuevas(lista).map((x) => x.nombre)).toEqual(["C", "A"]);
    const tabla = leer("src/app/(app)/maestros/marcas/marcas-tabla.tsx");
    expect(tabla).toContain("{ id: FILTRO_CREADAS_AL_IMPORTAR, label: ETIQUETA_CREADAS_AL_IMPORTAR, conteo: conteo.alImportar }");
  });
});
