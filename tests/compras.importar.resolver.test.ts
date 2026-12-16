import { describe, expect, it } from "vitest";
import { resolucionesProveedorSchema, importarComprasSchema, MAX_RESOLUCIONES_PROVEEDOR, type FilaImportacionCompra } from "@/lib/compras/esquemas";
import { importarComprasConAgrupadoresSchema } from "@/lib/compras/agrupadores/esquemas";
import {
  argsImportarCompra,
  detalleProveedorNoRegistrado,
  detalleResolucionInvalida,
  indiceResoluciones,
  payloadImportarCompra,
  previsualizarImportacionCompras,
  proveedorDeFila,
  type EstadoImportacionCompras,
  type OpcionesImportacion,
} from "@/lib/compras/importar";
import type { ProveedorParaCompras } from "@/lib/compras/proveedores";
import { PROVEEDOR, filasImportacionEjemplo } from "./compras.fixture";
import { ACTOR, estadoImportacionBase } from "./compras.estado.fixture";

/** Ficha 08k (§3.4): resolver el proveedor de cada nombre del archivo, sin crear proveedores (R8, R20, R22), en la lógica pura. Inventado. */

const HILADOS = "5b000000-0000-4000-8000-000000000001";
const CERRADO = "5b000000-0000-4000-8000-000000000003";
const proveedores: ProveedorParaCompras[] = [
  { id: PROVEEDOR.norte, nombre: "Proveedor Norte", codigo: "PN", activo: true, es_intercompany: false, contacto_compras: true },
  { id: PROVEEDOR.feria, nombre: "Feria Sur", activo: true, es_intercompany: false, contacto_compras: true },
  { id: HILADOS, nombre: "Hilados Sin Contacto", activo: true, es_intercompany: false, contacto_compras: false },
  { id: CERRADO, nombre: "Taller Cerrado", activo: false, es_intercompany: false, contacto_compras: false },
];
const estado = (): EstadoImportacionCompras => ({ ...estadoImportacionBase(), proveedores });
const OPC: OpcionesImportacion = { carga_inicial: true, k_prima: "2026-09" };
const fila = (proveedor: string, referencia = "PO-1", ordinal = "1"): FilaImportacionCompra => ({ ...filasImportacionEjemplo()[0], proveedor, referencia, linea_ordinal: ordinal });
const previsualizar = (filas: FilaImportacionCompra[], opciones: OpcionesImportacion = OPC) => previsualizarImportacionCompras(filas, [], estado(), opciones);

describe("proveedorDeFila", () => {
  const sin = indiceResoluciones();

  it("sin resolución: el que se llama así (sin distinguir mayúsculas) o null; nunca lo crea", () => {
    expect(proveedorDeFila("proveedor norte", proveedores, sin)).toEqual({ tipo: "por_nombre", proveedor: proveedores[0] });
    expect(proveedorDeFila("Proveedor Nrte", proveedores, sin)).toEqual({ tipo: "por_nombre", proveedor: null });
  });

  it("con resolución manda el elegido, aunque el nombre exista; la clave no distingue mayúsculas ni bordes", () => {
    const idx = indiceResoluciones([{ nombre: " FERIA sur ", proveedor_id: PROVEEDOR.norte }]);
    expect(proveedorDeFila("Feria Sur", proveedores, idx)).toEqual({ tipo: "resuelto", proveedor: proveedores[0] });
  });

  it("una resolución hacia un inactivo o un id que no existe es inválida y se ignora: queda el que se llama así, o null", () => {
    expect(proveedorDeFila("X", proveedores, indiceResoluciones([{ nombre: "X", proveedor_id: CERRADO }]))).toEqual({ tipo: "resolucion_invalida", proveedor: null });
    expect(proveedorDeFila("X", proveedores, indiceResoluciones([{ nombre: "X", proveedor_id: "5d000000-0000-4000-8000-000000000999" }]))).toEqual({ tipo: "resolucion_invalida", proveedor: null });
    expect(proveedorDeFila("feria sur", proveedores, indiceResoluciones([{ nombre: "Feria Sur", proveedor_id: CERRADO }]))).toEqual({ tipo: "resolucion_invalida", proveedor: proveedores[1] });
  });
});

describe("textos de las omisiones", () => {
  it("dicen el nombre del archivo y qué hacer, en castellano llano", () => {
    expect(detalleProveedorNoRegistrado("Proveedor Nrte")).toBe("«Proveedor Nrte» no está en Proveedores: elige el proveedor correcto o créalo con su contacto (nombre, teléfono y correo).");
    expect(detalleResolucionInvalida("Proveedor Nrte")).toBe("El proveedor elegido para «Proveedor Nrte» ya no existe o está inactivo: vuelve a elegirlo.");
  });
});

describe("previsualizar con nombres sin resolver", () => {
  it("un nombre desconocido → proveedor_no_registrado, por resolver con parecidos (sin el propio, con contacto_compras) y sin plan", () => {
    const r = previsualizar([fila("Proveedor Nrte"), fila("Proveedor Nrte", "PO-1", "2")]);
    expect(r.reporte.omitidas.map((o) => [o.fila, o.motivo, o.detalle])).toEqual([
      [1, "proveedor_no_registrado", detalleProveedorNoRegistrado("Proveedor Nrte")],
      [2, "proveedor_no_registrado", detalleProveedorNoRegistrado("Proveedor Nrte")],
    ]);
    expect(r.compras).toEqual([]);
    expect(r.reporte.proveedores_a_crear).toEqual([]);
    expect(r.reporte.proveedores_por_resolver).toHaveLength(1);
    const [p] = r.reporte.proveedores_por_resolver;
    expect(p).toMatchObject({ nombre: "Proveedor Nrte", filas: 2, motivo: "no_registrado", proveedor: null });
    expect(p.parecidos[0]).toMatchObject({ id: PROVEEDOR.norte, nombre: "Proveedor Norte", contacto_compras: true });
    expect(p.parecidos.map((x) => x.id)).not.toContain(CERRADO);
  });

  it("un proveedor sin contacto: por resolver como sin_contacto con su proveedor, y sus parecidos no lo incluyen a él mismo", () => {
    const r = previsualizar([fila("Hilados Sin Contacto")]);
    expect(r.reporte.omitidas.map((o) => o.motivo)).toEqual(["proveedor_sin_contacto"]);
    const [p] = r.reporte.proveedores_por_resolver;
    expect(p).toMatchObject({ nombre: "Hilados Sin Contacto", filas: 1, motivo: "sin_contacto", proveedor: { id: HILADOS, nombre: "Hilados Sin Contacto" } });
    expect(p.parecidos.map((x) => x.id)).not.toContain(HILADOS);
  });

  it("los nombres por resolver salen en el orden del archivo, uno por nombre (sin distinguir mayúsculas)", () => {
    const r = previsualizar([fila("Zeta Uno", "A"), fila("Hilados Sin Contacto", "B"), fila("zeta uno", "C"), fila("Alfa Dos", "D")]);
    expect(r.reporte.proveedores_por_resolver.map((p) => [p.nombre, p.filas])).toEqual([
      ["Zeta Uno", 2],
      ["Hilados Sin Contacto", 1],
      ["Alfa Dos", 1],
    ]);
  });

  it("una resolución inválida → resolucion_invalida y el nombre vuelve a quedar por resolver", () => {
    const r = previsualizar([fila("Proveedor Nrte")], { ...OPC, resoluciones: [{ nombre: "Proveedor Nrte", proveedor_id: CERRADO }] });
    expect(r.reporte.omitidas.map((o) => [o.motivo, o.detalle])).toEqual([["resolucion_invalida", detalleResolucionInvalida("Proveedor Nrte")]]);
    expect(r.reporte.proveedores_por_resolver).toEqual([expect.objectContaining({ nombre: "Proveedor Nrte", motivo: "no_registrado", proveedor: null })]);
  });

  describe("QA 08k · la resolución inválida se decide después de clasificar la fila", () => {
    const INEXISTENTE = "5d000000-0000-4000-8000-000000000999";

    it("una fila `igual` no se omite por una resolución que ya no vale (§3.4)", () => {
      const huella = previsualizar([fila("Proveedor Norte")]).compras[0].lineas[0].linea.huella_importacion;
      const conLinea: EstadoImportacionCompras = {
        ...estado(),
        lineas_existentes: [{ clave: "PROVEEDOR NRTE|PO-1|1", huella, compra_id: "c0000000-0000-4000-8000-000000000001", compra_numero: "C-0001", compra_estado: "borrador" }],
      };
      const r = previsualizarImportacionCompras([fila("Proveedor Nrte")], [], conLinea, { ...OPC, resoluciones: [{ nombre: "Proveedor Nrte", proveedor_id: CERRADO }] });
      expect(r.reporte.omitidas).toEqual([]);
      expect(r.reporte.totales).toMatchObject({ iguales: 1, nuevas: 0, omitidas: 0 });
      expect(r.reporte.lineas.map((l) => l.clasificacion)).toEqual(["igual"]);
      expect(r.reporte.proveedores_por_resolver).toEqual([]);
      expect(r.compras).toEqual([]);
    });

    it("si el nombre del archivo es un proveedor que existe (con contacto), se ignora la resolución y la fila entra con él", () => {
      const r = previsualizar([fila("Feria Sur")], { ...OPC, resoluciones: [{ nombre: "Feria Sur", proveedor_id: INEXISTENTE }] });
      expect(r.reporte.omitidas).toEqual([]);
      expect(r.reporte.proveedores_por_resolver).toEqual([]);
      expect(r.compras.map((c) => [c.proveedor_id, c.lineas[0].clave])).toEqual([[PROVEEDOR.feria, "FERIA SUR|PO-1|1"]]);
    });

    it("si el nombre del archivo es un proveedor sin contacto, la tarjeta vuelve como sin_contacto con ese proveedor, no como no_registrado", () => {
      const r = previsualizar([fila("Hilados Sin Contacto")], { ...OPC, resoluciones: [{ nombre: "Hilados Sin Contacto", proveedor_id: CERRADO }] });
      expect(r.reporte.omitidas.map((o) => o.motivo)).toEqual(["proveedor_sin_contacto"]);
      expect(r.reporte.proveedores_por_resolver).toEqual([expect.objectContaining({ nombre: "Hilados Sin Contacto", motivo: "sin_contacto", proveedor: { id: HILADOS, nombre: "Hilados Sin Contacto" } })]);
    });

    it("una fila con error propio sale con ese motivo, no con resolucion_invalida, y no queda por resolver", () => {
      const r = previsualizar([{ ...fila("Proveedor Nrte"), fecha_compra: "" }], { ...OPC, resoluciones: [{ nombre: "Proveedor Nrte", proveedor_id: CERRADO }] });
      expect(r.reporte.omitidas.map((o) => o.motivo)).toEqual(["fecha_requerida"]);
      expect(r.reporte.proveedores_por_resolver).toEqual([]);
    });
  });

  it("una resolución hacia un proveedor sin contacto → proveedor_sin_contacto", () => {
    const r = previsualizar([fila("Proveedor Nrte")], { ...OPC, resoluciones: [{ nombre: "Proveedor Nrte", proveedor_id: HILADOS }] });
    expect(r.reporte.omitidas.map((o) => o.motivo)).toEqual(["proveedor_sin_contacto"]);
    expect(r.reporte.proveedores_por_resolver[0]).toMatchObject({ motivo: "sin_contacto", proveedor: { id: HILADOS } });
  });
});

describe("R22 · claves canónicas y plan por id", () => {
  const resuelto = () => previsualizar([fila("Proveedor Nrte")], { ...OPC, resoluciones: [{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }] });

  it("la clave usa el nombre del proveedor elegido; el archivo corregido da la misma clave y la misma huella", () => {
    const a = resuelto();
    const b = previsualizar([fila("Proveedor Norte")]);
    expect(a.compras[0].lineas[0].clave).toBe("PROVEEDOR NORTE|PO-1|1");
    expect(a.compras[0].lineas[0].clave).toBe(b.compras[0].lineas[0].clave);
    expect(a.compras[0].lineas[0].linea.huella_importacion).toBe(b.compras[0].lineas[0].linea.huella_importacion);
    expect(a.compras[0].clave).toBe(b.compras[0].clave);
  });

  it("ningún plan lleva un proveedor nuevo y los argumentos nunca mandan proveedor_nombre", () => {
    for (const r of [resuelto(), previsualizar(filasImportacionEjemplo())]) {
      for (const c of r.compras) {
        expect(c.proveedor_es_nuevo).toBe(false);
        expect(typeof c.proveedor_id).toBe("string");
        expect(payloadImportarCompra(c)).not.toHaveProperty("proveedor_nombre");
        expect(argsImportarCompra(c, ACTOR).p_compra).not.toHaveProperty("proveedor_nombre");
      }
    }
  });
});

describe("R20 · el esquema de resoluciones", () => {
  const base = { modo: "previsualizar", carga_inicial: false, filas: [fila("Proveedor Nrte")] };

  it("es opcional y está en los dos esquemas del importador", () => {
    expect(importarComprasSchema.safeParse(base).success).toBe(true);
    const con = { ...base, resoluciones_proveedor: [{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }] };
    expect(importarComprasSchema.parse(con).resoluciones_proveedor).toEqual(con.resoluciones_proveedor);
    expect(importarComprasConAgrupadoresSchema.parse(con).resoluciones_proveedor).toEqual(con.resoluciones_proveedor);
  });

  it("rechaza nombres repetidos sin distinguir mayúsculas ni bordes, ids que no son uuid, nombres vacíos y más del tope", () => {
    const r = (x: unknown) => resolucionesProveedorSchema.safeParse(x).success;
    expect(r([{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }, { nombre: " PROVEEDOR NRTE", proveedor_id: PROVEEDOR.feria }])).toBe(false);
    expect(r([{ nombre: "Proveedor Nrte", proveedor_id: "norte" }])).toBe(false);
    expect(r([{ nombre: "   ", proveedor_id: PROVEEDOR.norte }])).toBe(false);
    expect(r(Array.from({ length: MAX_RESOLUCIONES_PROVEEDOR + 1 }, (_, i) => ({ nombre: `P${i}`, proveedor_id: PROVEEDOR.norte })))).toBe(false);
    expect(r(Array.from({ length: MAX_RESOLUCIONES_PROVEEDOR }, (_, i) => ({ nombre: `P${i}`, proveedor_id: PROVEEDOR.norte })))).toBe(true);
  });
});
