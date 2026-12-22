import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { construirHojaLibro } from "../src/app/(app)/planificacion/proyeccion/descarga-libro";
import { ImportarCompras } from "../src/components/compras/importar-compras";
import { NuevaCompra } from "../src/components/compras/nueva-compra";
import {
  CAMPOS_COMPRAS,
  CATALOGO_PLANTILLA_VACIO,
  celdasTextoPlantilla,
  COLUMNAS_TEXTO_PLANTILLA,
  FILAS_TEXTO_PLANTILLA,
  hojaInstrucciones,
  hojaDestinos,
  hojaGml,
  hojaMarcas,
  hojasAgrupadores,
  leerCatalogoPlantilla,
  libroPlantillaCompras,
  NOMBRE_PLANTILLA_COMPRAS,
  plantillaCompras,
  textoPlantillaIncompleta,
  type CatalogoPlantilla,
} from "../src/components/compras/plantilla-compras";
import { lineasGuiaImportar, SECCION_GUIA_PLANTILLA } from "../src/components/compras/guia-importar";
import { textoCuandoCuentanEnFrase } from "../src/components/compras/vista-captura";
import { detectarMapeo } from "../src/components/importador/mapeo";
import { libroATabla } from "../src/lib/arbol/leer-archivo";
import type { ArbolRespuesta } from "../src/lib/arbol/tipos-api";
import type { OpcionesAgrupadoresApi } from "../src/lib/compras/agrupadores/tipos-api";
import { puedeImportar } from "../src/lib/compras/permisos";
import type { Hoja } from "../src/lib/proyeccion/excel";
import { arbolCaptura, arbolConNodoNoVigente, catalogoCaptura, marca, tiendasCaptura } from "./compras.captura.pantalla.fixture";
import { MARCA_M8, PROVEEDOR } from "./compras.fixture";

/**
 * Plantilla completa de «Importar compras» (pedido de Javier, 2026-12-11): COMPRAS con la cabecera de siempre, INSTRUCCIONES con una fila por
 * columna y las hojas de catálogo con los valores válidos; y la entrada «Subir desde Excel» en «Nueva compra». Datos SINTÉTICOS.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

/**
 * La cabecera de COMPRAS. 08n (R17, §4.7): sin AGRUPACION_MARCA (la agrupación sale de la marca); el importador la sigue aceptando en archivos
 * viejos (el campo `agrupacion_marca` queda en `CAMPOS_COMPRAS`).
 */
const CABECERA_NORMAL = ["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "OC", "LINEA_ORDINAL", "TIPO", "GENERO", "MUNDO", "LINEA", "EQUIVALENCIA", "MARCA", "TALLAS", "UNIDADES", "COSTO_UNITARIO", "MONEDA", "LLEGADA", "ENTREGAS", "DESTINO", "ALCANCE", "VIAJE", "EMBARQUE", "PAQUETE", "NOTA"];
const CABECERA_CARGA_INICIAL = [...CABECERA_NORMAL.slice(0, 17), "RECIBIDAS", ...CABECERA_NORMAL.slice(17)];

const MARCAS = [
  marca(MARCA_M8.alfa, "ALFA", { tratamiento_especial: true, modalidad_tratamiento: "por_gml", modalidad_efectiva: "por_gml" }),
  marca(MARCA_M8.beta, "BETA", { tratamiento_especial: true, modalidad_tratamiento: "barrido", modalidad_efectiva: "barrido" }),
  marca(MARCA_M8.gamma, "GAMMA", { activo: false }),
  marca(MARCA_M8.delta, "DELTA", { conjunto_marca_id: MARCA_M8.beta, unidad_marca_id: MARCA_M8.beta }),
];

const AGRUPADORES: OpcionesAgrupadoresApi = {
  viajes: [
    { id: "v1", codigo: "261101", nombre: "Feria Sur", estado: "abierto", fecha_inicio: "2026-11-01" },
    { id: "v2", codigo: "261001", nombre: "Feria Vieja", estado: "cerrado", fecha_inicio: "2026-10-01" },
    { id: "v3", codigo: "260901", nombre: "Feria Cancelada", estado: "cancelado", fecha_inicio: "2026-09-01" },
  ],
  embarques: [
    { id: "e1", codigo: "E-2612", nombre: "Embarque Diciembre", tipo: "importacion", estado: "planificado", periodo_llegada: "2026-12", viaje_id: "v1", revision: 1 },
    { id: "e2", codigo: "E-2611", nombre: "Embarque Recibido", tipo: "importacion", estado: "recibido", periodo_llegada: "2026-11", viaje_id: "v1", revision: 1 },
    { id: "e3", codigo: "L-2701", nombre: "Local Enero", tipo: "local", estado: "en_transito", periodo_llegada: "2027-01", viaje_id: null, revision: 1 },
  ],
  paquetes: [
    { id: "p1", embarque_id: "e1", codigo: "P1", nombre: "Paquete Uno", estado: "abierto", periodo_ingreso: null },
    { id: "p2", embarque_id: "e2", codigo: "P9", nombre: "Paquete del recibido", estado: "abierto", periodo_ingreso: null },
  ],
  asignables: [],
  puertos: [],
};

const catalogoCompleto = (): CatalogoPlantilla => ({
  arbol: arbolCaptura(),
  marcas: MARCAS,
  tiendas: tiendasCaptura(),
  proveedores: [
    { nombre: "Proveedor Norte", moneda: "USD", activo: true, contacto_compras: true },
    { nombre: "Proveedor Sur", moneda: null, activo: true, contacto_compras: false },
    { nombre: "Proveedor Dormido", moneda: "PEN", activo: false, contacto_compras: true },
  ],
  agrupadores: AGRUPADORES,
});

const columna = (h: Hoja, i: number) => h.slice(1).map((f) => f[i]);
/** Las filas de la tabla de columnas de INSTRUCCIONES (desde la cabecera COLUMNA). */
const tablaColumnas = (h: Hoja): Hoja => h.slice(h.findIndex((f) => f[0] === "COLUMNA") + 1);

describe("plantilla de compras: el libro", () => {
  it("trae COMPRAS primero (la cabecera de siempre y la fila de ejemplo), PAGOS (08p E2), INSTRUCCIONES y una hoja por catálogo", () => {
    for (const ci of [false, true]) {
      const { hojas, faltan } = libroPlantillaCompras({ cargaInicial: ci, catalogo: catalogoCompleto() });
      // 08n (R17): sin la hoja AGRUPACIONES, que solo servía para la columna AGRUPACION_MARCA.
      expect(Object.keys(hojas)).toEqual(["COMPRAS", "PAGOS", "INSTRUCCIONES", "GML", "MARCAS", "PROVEEDORES", "DESTINOS", "VIAJES", "EMBARQUES", "PAQUETES"]);
      expect(hojas.COMPRAS[0]).not.toContain("AGRUPACION_MARCA");
      expect(faltan).toEqual([]);
      const { columnas, fila } = plantillaCompras(ci);
      expect(hojas.COMPRAS).toEqual([columnas, fila]);
      expect(hojas.COMPRAS[0]).toEqual(ci ? CABECERA_CARGA_INICIAL : CABECERA_NORMAL);
    }
    expect(NOMBRE_PLANTILLA_COMPRAS).toBe("plantilla-compras.xlsx");
  });

  it("el archivo escrito se lee como antes: el importador abre COMPRAS por defecto y la detecta columna por columna", () => {
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: catalogoCompleto() });
    const libro = XLSX.utils.book_new();
    for (const [nombre, filas] of Object.entries(hojas)) XLSX.utils.book_append_sheet(libro, construirHojaLibro(XLSX, filas), nombre);
    const leido = XLSX.read(XLSX.write(libro, { bookType: "xlsx", type: "array" }), { type: "array" });
    const tabla = libroATabla(XLSX.utils, leido);
    expect(tabla.hoja).toBe("COMPRAS");
    expect(tabla.hojas).toContain("INSTRUCCIONES");
    expect(tabla.columnas).toEqual(CABECERA_NORMAL);
    expect(tabla.filas).toHaveLength(1);
    const mapeo = detectarMapeo(tabla.columnas, CAMPOS_COMPRAS) as Record<string, string>;
    // Todo campo queda mapeado salvo AGRUPACION_MARCA (08n: solo en archivos viejos) y RECIBIDAS (solo en la carga inicial).
    expect(CAMPOS_COMPRAS.filter((c) => mapeo[c.campo] === "").map((c) => c.campo)).toEqual(["agrupacion_marca", "recibidas"]);
  });

  it("sin catálogo, igual trae COMPRAS e INSTRUCCIONES, con la nota de lo que no se pudo leer", () => {
    const { hojas, faltan } = libroPlantillaCompras({ cargaInicial: false, catalogo: CATALOGO_PLANTILLA_VACIO });
    expect(Object.keys(hojas)).toEqual(["COMPRAS", "PAGOS", "INSTRUCCIONES"]);
    expect(faltan).toEqual(["arbol", "marcas", "proveedores", "tiendas", "agrupadores"]);
    expect(hojas.COMPRAS[0]).toEqual(CABECERA_NORMAL);
    const texto = hojas.INSTRUCCIONES.flat().join("\n");
    expect(texto).toContain("AVISO: al descargar no se pudieron leer");
    expect(texto).toContain("hoja GML");
    expect(tablaColumnas(hojas.INSTRUCCIONES).map((f) => f[0])).toEqual(CABECERA_NORMAL);
  });

  it("un catálogo que falla (o viene con otra forma) solo quita su hoja", () => {
    const roto = { ...catalogoCompleto(), marcas: null, arbol: { generos: null } as unknown as ArbolRespuesta };
    const { hojas, faltan } = libroPlantillaCompras({ cargaInicial: false, catalogo: roto });
    expect(faltan).toEqual(["arbol", "marcas"]);
    expect(Object.keys(hojas)).toEqual(["COMPRAS", "PAGOS", "INSTRUCCIONES", "PROVEEDORES", "DESTINOS", "VIAJES", "EMBARQUES", "PAQUETES"]);
    expect(textoPlantillaIncompleta(faltan)).toContain("géneros, mundos y líneas (hoja GML); marcas (hoja MARCAS)");
  });

  it("leerCatalogoPlantilla nunca rechaza: lo que falla queda en null", async () => {
    const c = await leerCatalogoPlantilla({
      arbol: async () => arbolCaptura(),
      marcas: async () => {
        throw new Error("sin conexión");
      },
      tiendas: () => Promise.reject(new Error("403")),
      proveedores: async () => [],
      agrupadores: async () => AGRUPADORES,
    });
    expect(c.marcas).toBeNull();
    expect(c.tiendas).toBeNull();
    expect(c.arbol?.generos).toHaveLength(2);
    expect(c.proveedores).toEqual([]);
  });
});

describe("plantilla de compras: INSTRUCCIONES", () => {
  it("una fila por cada columna de COMPRAS, en el mismo orden, con obligatoria/opcional, qué poner, formato y ejemplo", () => {
    for (const ci of [false, true]) {
      const { hojas } = libroPlantillaCompras({ cargaInicial: ci, catalogo: catalogoCompleto() });
      const tabla = tablaColumnas(hojas.INSTRUCCIONES);
      expect(hojas.INSTRUCCIONES.find((f) => f[0] === "COLUMNA")).toEqual(["COLUMNA", "OBLIGATORIA", "QUÉ PONER", "FORMATO", "EJEMPLO"]);
      expect(tabla.map((f) => f[0])).toEqual(hojas.COMPRAS[0]);
      for (const f of tabla) {
        expect(f, String(f[0])).toHaveLength(5);
        expect(String(f[1]), String(f[0])).toMatch(/^(Obligatoria|Opcional)/);
        expect(String(f[2]).length, String(f[0])).toBeGreaterThan(5);
        expect(String(f[3]).length, String(f[0])).toBeGreaterThan(2);
      }
      const de = (c: string) => tabla.find((f) => f[0] === c) ?? [];
      for (const c of ["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "LINEA_ORDINAL", "UNIDADES"]) expect(de(c)[1], c).toBe("Obligatoria");
      expect(de("GENERO")[1]).toBe("Obligatoria en ESPECIFICA");
      expect(de("NOTA")[1]).toBe("Opcional");
      // Sale de CAMPOS y sus hint.
      for (const campo of CAMPOS_COMPRAS) {
        const fila = tabla.find((f) => f[0] === campo.alias[0]);
        if (!fila) continue;
        expect(String(fila[2])).toContain(campo.etiqueta);
        if (campo.hint) expect(String(fila[2])).toContain(campo.hint);
      }
      expect(de("PROVEEDOR")[4]).toBe("Proveedor Norte");
      expect(de("LLEGADA")[4]).toBe("2026-11");
      expect(de("ENTREGAS")[4]).toBe("2026-11:300;2026-12:200");
      expect(tabla.some((f) => f[0] === "RECIBIDAS")).toBe(ci);
    }
  });

  it("arriba, cómo funciona: una fila por línea, PROVEEDOR+REFERENCIA, LINEA_ORDINAL, reimportar no duplica y Negociación a nombre de quien importa", () => {
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: catalogoCompleto() });
    const arriba = hojas.INSTRUCCIONES.slice(0, hojas.INSTRUCCIONES.findIndex((f) => f[0] === "COLUMNA")).flat().join("\n");
    // 08n (R16): arriba, «CÓMO LLENAR EL ARCHIVO» con la guía; «CÓMO FUNCIONA» se conserva debajo.
    expect(hojas.INSTRUCCIONES[0]).toEqual([SECCION_GUIA_PLANTILLA]);
    expect(hojas.INSTRUCCIONES.some((f) => f[0] === "CÓMO FUNCIONA")).toBe(true);
    for (const t of ["una fila por cada línea de compra", "PROVEEDOR + REFERENCIA identifican la compra", "LINEA_ORDINAL numera las líneas", "Reimportar el mismo archivo no duplica nada", `entran en Negociación, a nombre de quien importa: ${textoCuandoCuentanEnFrase()}`, "RECIBIDAS no va"])
      expect(arriba, t).toContain(t);
    expect(arriba).toContain("GML, MARCAS, PROVEEDORES, DESTINOS, VIAJES, EMBARQUES y PAQUETES");
    expect(arriba).not.toContain("AVISO");
    const ci = libroPlantillaCompras({ cargaInicial: true, catalogo: catalogoCompleto() }).hojas.INSTRUCCIONES.flat().join("\n");
    expect(ci).toContain("sin pasar por JPA ni SA");
    expect(ci).not.toContain("RECIBIDAS no va");
  });
});

describe("plantilla de compras: catálogos (solo activos)", () => {
  it("GML: los nodos vigentes; un GMLE lleva una fila por equivalencia activa y la genérica deja EQUIVALENCIA vacía", () => {
    const arbol = arbolConNodoNoVigente();
    // CAMISA (GMLE) suma la genérica «sin equivalencia» y una equivalencia desactivada.
    const camisa = arbol.generos[0].mundos[0].lineas[0];
    camisa.equivalencias.push(
      { id: "eq-gen", codigo: "SIN_EQUIVALENCIA", nombre: "SIN EQUIVALENCIA", es_generica: true, activo: true, agrupacion_estacionalidad: null },
      { id: "eq-off", codigo: "MANGA TRES CUARTOS", nombre: "MANGA TRES CUARTOS", es_generica: false, activo: false, agrupacion_estacionalidad: null },
    );
    const h = hojaGml(arbol);
    expect(h[0]).toEqual(["GENERO", "MUNDO", "LINEA", "EQUIVALENCIA", "COMO SE PLANIFICA"]);
    const filas = h.slice(1).map((f) => f.slice(0, 4).join(" · "));
    expect(filas).toContain("HOMBRE · FORMAL · CAMISA · MANGA CORTA");
    expect(filas).toContain("HOMBRE · FORMAL · CAMISA · MANGA LARGA");
    expect(filas).toContain("HOMBRE · FORMAL · CAMISA · ");
    expect(filas).toContain("HOMBRE · URBANO · DENIM · ");
    expect(filas).toContain("MUJER · CASUAL · SANDALIA · ");
    expect(filas.join("\n")).not.toContain("TERNO");
    expect(filas.join("\n")).not.toContain("TRES CUARTOS");
    expect(filas.join("\n")).not.toContain("SIN EQUIVALENCIA");
  });

  it("MARCAS: las activas con código, agrupación, la marca con la que cuentan y si admiten UNA_MARCA", () => {
    const h = hojaMarcas(MARCAS);
    // 08n (R17): la agrupación es informativa, para que nadie la tome por una columna que hay que llenar.
    expect(h[0]).toEqual(["MARCA", "CODIGO", "AGRUPACIÓN DE LA MARCA (informativa)", "CUENTA COMO", "ADMITE UNA_MARCA"]);
    expect(columna(h, 0)).toEqual(["ALFA", "BETA", "DELTA"]);
    expect(h.find((f) => f[0] === "BETA")?.[4]).toBe("Sí");
    expect(h.find((f) => f[0] === "ALFA")?.[4]).toBe("No");
    expect(h.find((f) => f[0] === "DELTA")?.slice(2)).toEqual(["RECONOCIDO", "BETA", "Sí"]);
  });

  it("MARCAS sin la configuración de planificación (lo que recibe el comprador): ADMITE UNA_MARCA va vacía, no «No»", () => {
    const h = hojaMarcas(MARCAS.map((m) => ({ ...m, modalidad_efectiva: null, unidad_marca_id: m.id })));
    expect(h.slice(1).map((f) => f[4])).toEqual(["", "", ""]);
  });

  it("PROVEEDORES, DESTINOS y agrupadores: solo lo activo y asignable", () => {
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: catalogoCompleto() });
    expect(columna(hojas.PROVEEDORES, 0)).toEqual(["Proveedor Norte", "Proveedor Sur"]);
    expect(hojas.AGRUPACIONES).toBeUndefined();
    const destinos = hojaDestinos(catalogoCaptura().tiendas);
    expect(columna(destinos, 0)).toEqual(["CD", "DIRECTO", "T01", "T02"]);
    const ag = hojasAgrupadores(AGRUPADORES);
    expect(columna(ag.VIAJES, 0)).toEqual(["261001", "261101"]);
    expect(ag.VIAJES.find((f) => f[0] === "261001")?.[2]).toContain("cerrado");
    expect(ag.EMBARQUES.slice(1)).toEqual([
      ["E-2612", "Embarque Diciembre", "2026-12", "261101", "importación", "planificado"],
      ["L-2701", "Local Enero", "2027-01", "", "local", "en tránsito"],
    ]);
    expect(ag.PAQUETES.slice(1)).toEqual([["P1", "Paquete Uno", "E-2612"]]);
  });

  it("un nombre que empieza por = o - no se escribe como fórmula (celdaSegura)", () => {
    const h = hojaMarcas([marca(MARCA_M8.alfa, "=HIPERVINCULO(1)")]);
    expect(h[1][0]).toBe("'=HIPERVINCULO(1)");
  });
});

describe("entradas a la plantilla en pantalla", () => {
  it("el importador: «Descargar plantilla (Excel)» y el texto dice que trae instrucciones y los valores válidos", () => {
    const h = html(createElement(ImportarCompras, { onAplicado: noop }));
    expect(h).toContain("Descargar plantilla (Excel)");
    expect(h).toContain("INSTRUCCIONES");
    expect(h).toContain("valores válidos");
  });

  const nueva = (extra: Partial<Parameters<typeof NuevaCompra>[0]> = {}) =>
    html(createElement(NuevaCompra, { catalogo: catalogoCaptura(), proveedores: [{ id: PROVEEDOR.norte, nombre: "Proveedor Norte", moneda: "USD", contacto_compras: true }], viajes: [], viajeInicial: "", hoy: "2026-12-04", onCreada: noop, onSalir: noop, ...extra }));

  it("Nueva compra ofrece «Subir desde Excel» y «Descargar plantilla» solo si se le pasa la vía del importador", () => {
    const con = nueva({ subirExcel: { onSubir: noop } });
    expect(con).toContain("Subir desde Excel");
    expect(con).toContain("Descargar plantilla");
    expect(con).toMatch(/class="[^"]*tactil:min-h-11[^"]*"[^>]*>Subir desde Excel</);
    const sin = nueva();
    expect(sin).not.toContain("Subir desde Excel");
    expect(sin).not.toContain("Descargar plantilla");
    expect(nueva({ subirExcel: null })).not.toContain("Subir desde Excel");
  });

  it("el Registro solo la pasa a quien puede importar (puedeImportar(rol, false)) y lleva al importador", () => {
    const fuente = readFileSync(path.join(__dirname, "../src/app/(app)/compras/registro/registro-panel.tsx"), "utf8");
    expect(fuente).toContain("const puedeImportarCompras = puedeImportar(rol, false);");
    expect(fuente).toMatch(/subirExcel=\{puedeImportarCompras \? \{ onSubir: \(\) => irA\(\{ \.\.\.parametros, nueva: false, importar: true/);
    for (const rol of ["admin", "planner", "comprador"] as const) expect(puedeImportar(rol, false), rol).toBe(true);
  });
});

describe("08n · R17 · la plantilla sin AGRUPACION_MARCA, con la guía y LLEGADA y ENTREGAS en formato Texto", () => {
  /** El libro como lo escribe la descarga (`use-plantilla-compras.ts`): COMPRAS con las celdas de texto creadas de antemano. */
  function libroEscrito(ci = false) {
    const { hojas } = libroPlantillaCompras({ cargaInicial: ci, catalogo: catalogoCompleto() });
    const libro = XLSX.utils.book_new();
    for (const [nombre, filas] of Object.entries(hojas)) {
      const hoja = construirHojaLibro(XLSX, filas);
      if (nombre === "COMPRAS") celdasTextoPlantilla(XLSX.utils, hoja, filas[0].map(String));
      XLSX.utils.book_append_sheet(libro, hoja, nombre);
    }
    return { hojas, libro };
  }

  it("CAMPOS_COMPRAS: MARCA dice que la agrupación sale de la marca; AGRUPACION_MARCA queda solo para archivos viejos", () => {
    const marcaCampo = CAMPOS_COMPRAS.find((c) => c.campo === "marca");
    const agrupacion = CAMPOS_COMPRAS.find((c) => c.campo === "agrupacion_marca");
    expect(marcaCampo?.hint).toContain("La agrupación sale de la marca");
    expect(marcaCampo?.hint).not.toContain("no las dos");
    expect(agrupacion?.hint).toContain("Columna vieja: si viene, manda MARCA");
    expect(plantillaCompras(false).columnas).not.toContain("AGRUPACION_MARCA");
    expect(plantillaCompras(false).fila).toHaveLength(plantillaCompras(false).columnas.length);
  });

  it("INSTRUCCIONES: VIAJE y EMBARQUE ya no exigen que el código exista; LLEGADA y ENTREGAS hablan de las fechas; ejemplos con números", () => {
    const tabla = tablaColumnas(hojaInstrucciones(false, ["GML"], []));
    const de = (c: string) => String((tabla.find((f) => f[0] === c) ?? [])[2] ?? "");
    for (const c of ["VIAJE", "EMBARQUE"]) {
      expect(de(c), c).toContain("Si no existe, al previsualizar lo eliges o lo creas");
      expect(de(c), c).not.toMatch(/tiene que existir|debe existir/);
    }
    expect(de("LLEGADA")).toMatch(/fecha/);
    expect(de("ENTREGAS")).toMatch(/fecha/);
    // I3: los ejemplos van con números (2026-12), nunca con el nombre del mes.
    for (const c of ["LLEGADA", "ENTREGAS"]) expect(String((tabla.find((f) => f[0] === c) ?? [])[4]), c).toMatch(/^2026-\d{2}/);
  });

  it("la guía va arriba, igual que en la pantalla (R16 lo comprueba contra el plegable)", () => {
    const h = hojaInstrucciones(false, [], []);
    expect(h[0]).toEqual([SECCION_GUIA_PLANTILLA]);
    expect(h.slice(1, 1 + lineasGuiaImportar().length).map((f) => f[0])).toEqual(lineasGuiaImportar());
  });

  it("COMPRAS trae celdas vacías de texto (t «s», z «@») en LLEGADA y ENTREGAS para FILAS_TEXTO_PLANTILLA filas", () => {
    expect(FILAS_TEXTO_PLANTILLA).toBe(2000);
    expect([...COLUMNAS_TEXTO_PLANTILLA]).toEqual(["LLEGADA", "ENTREGAS"]);
    const { hojas, libro } = libroEscrito();
    const hoja = libro.Sheets.COMPRAS;
    const cab = hojas.COMPRAS[0].map(String);
    for (const col of COLUMNAS_TEXTO_PLANTILLA) {
      const c = cab.indexOf(col);
      for (const r of [2, 500, FILAS_TEXTO_PLANTILLA]) {
        const celda = hoja[XLSX.utils.encode_cell({ r, c })];
        expect(celda, `${col}${r}`).toMatchObject({ t: "s", v: "", z: "@" });
      }
      // La fila de ejemplo conserva su valor, también como texto.
      expect(hoja[XLSX.utils.encode_cell({ r: 1, c })]).toMatchObject({ t: "s", z: "@" });
    }
    // Las demás columnas no se tocan.
    expect(hoja[XLSX.utils.encode_cell({ r: 2, c: cab.indexOf("UNIDADES") })]).toBeUndefined();
    expect(XLSX.utils.decode_range(hoja["!ref"] ?? "A1").e.r).toBe(FILAS_TEXTO_PLANTILLA);
  });

  it("escrito y releído (SheetJS): las celdas siguen con formato Texto, la lectura no cambia (una fila) y «2026-12» escrito ahí queda texto", () => {
    const { libro } = libroEscrito();
    const bytes = XLSX.write(libro, { bookType: "xlsx", type: "array" });
    const leido = XLSX.read(bytes, { type: "array", cellNF: true });
    const hoja = leido.Sheets.COMPRAS;
    const cab = CABECERA_NORMAL;
    const llegada = cab.indexOf("LLEGADA");
    expect(hoja[XLSX.utils.encode_cell({ r: 2, c: llegada })]?.z).toBe("@");
    const tabla = libroATabla(XLSX.utils, XLSX.read(bytes, { type: "array" }));
    expect(tabla.columnas).toEqual(CABECERA_NORMAL);
    expect(tabla.filas).toHaveLength(1);

    // Lo que haría quien escribe «2026-12» en una celda de texto: queda texto y se relee como «2026-12», no como una fecha.
    hoja[XLSX.utils.encode_cell({ r: 2, c: llegada })] = { t: "s", v: "2026-12", z: "@" };
    hoja[XLSX.utils.encode_cell({ r: 2, c: 0 })] = { t: "s", v: "Proveedor Norte" };
    const otra = XLSX.read(XLSX.write(leido, { bookType: "xlsx", type: "array" }), { type: "array" });
    const celda = otra.Sheets.COMPRAS[XLSX.utils.encode_cell({ r: 2, c: llegada })];
    expect(celda.t).toBe("s");
    const releida = libroATabla(XLSX.utils, otra);
    expect(releida.filas).toHaveLength(2);
    expect(releida.filas[1].LLEGADA).toBe("2026-12");
  });

  it("la carga inicial también lleva LLEGADA y ENTREGAS en Texto (RECIBIDAS corre las columnas)", () => {
    const { hojas, libro } = libroEscrito(true);
    const c = hojas.COMPRAS[0].map(String).indexOf("ENTREGAS");
    expect(libro.Sheets.COMPRAS[XLSX.utils.encode_cell({ r: 3, c })]).toMatchObject({ t: "s", z: "@" });
  });
});
