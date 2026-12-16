import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CORTE_CONTACTO_PROVEEDOR,
  FRONTERA_CONTACTO,
  OPERACIONES_CONTACTO,
  compraExentaDeContacto,
  exigeContactoProveedor,
  exigirContactoProveedor,
  mensajeProveedorSinContacto,
  type OperacionContacto,
} from "@/lib/compras/contacto-proveedor";
import { ESTADOS_COMPRA, type EstadoCompra } from "@/lib/compras/tipos";

/** Ficha 08k: descriptor y mensajes (R10, R17), tabla de verdad (R17), corte y exención (R19) y frontera exhaustiva (R11). Todo inventado. */

const CORTE_MS = Date.parse(CORTE_CONTACTO_PROVEEDOR);
const iso = (ms: number) => new Date(ms).toISOString();
const NO_EXENTA = iso(CORTE_MS + 86_400_000);
const EXENTA = iso(CORTE_MS - 86_400_000);
const HILADOS = { id: "5b000000-0000-4000-8000-000000000001", nombre: "Hilados Sin Contacto" };

describe("R19 · el corte y la exención", () => {
  it("el corte es un ISO válido con zona y sin el marcador __", () => {
    expect(CORTE_CONTACTO_PROVEEDOR).not.toContain("__");
    expect(CORTE_CONTACTO_PROVEEDOR).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/);
    expect(Number.isFinite(CORTE_MS)).toBe(true);
  });

  // §2.4, paso 4: el corte no puede quedar en el futuro respecto del commit (con 48 h de holgura por el redondeo y el despliegue).
  // Activa desde la publicación de 0.35.7 · Contactos, cuando se fijó el corte.
  it("el corte no está más de 48 h en el futuro respecto de ahora", () => {
    const HOLGURA_MS = 48 * 3600 * 1000;
    expect(CORTE_MS - Date.now()).toBeLessThanOrEqual(HOLGURA_MS);
  });

  it("exenta un milisegundo antes del corte; en el corte y después, no", () => {
    expect(compraExentaDeContacto({ created_at: iso(CORTE_MS - 1) })).toBe(true);
    expect(compraExentaDeContacto({ created_at: iso(CORTE_MS) })).toBe(false);
    expect(compraExentaDeContacto({ created_at: iso(CORTE_MS + 1) })).toBe(false);
  });

  it("compara instantes, no textos: el mismo instante escrito con -05:00 da lo mismo que en Z", () => {
    const conZona = (ms: number) => {
      const d = new Date(ms - 5 * 3600 * 1000).toISOString().replace("Z", "-05:00");
      expect(Date.parse(d)).toBe(ms);
      return d;
    };
    expect(compraExentaDeContacto({ created_at: conZona(CORTE_MS - 1) })).toBe(true);
    expect(compraExentaDeContacto({ created_at: conZona(CORTE_MS) })).toBe(false);
    // Postgres devuelve `+00:00`: también se entiende.
    expect(compraExentaDeContacto({ created_at: iso(CORTE_MS - 1).replace("Z", "+00:00") })).toBe(true);
  });

  it("un created_at que no se entiende no exime", () => {
    expect(compraExentaDeContacto({ created_at: "" })).toBe(false);
    expect(compraExentaDeContacto({ created_at: "ayer" })).toBe(false);
  });
});

describe("R17 · exigeContactoProveedor: operación × estado × exenta", () => {
  const esperado = (op: OperacionContacto, estado: EstadoCompra, exenta: boolean): boolean => {
    if (exenta) return false;
    if (op === "emitir_oc") return estado === "borrador";
    return estado === "confirmada" || estado === "recibida";
  };

  it("las cuatro operaciones sobre compras existentes", () => {
    expect(OPERACIONES_CONTACTO).toEqual(["emitir_oc", "editar_cabecera", "guardar_linea", "quitar_linea"]);
  });

  for (const op of OPERACIONES_CONTACTO)
    for (const estado of ESTADOS_COMPRA)
      for (const exenta of [false, true])
        it(`${op} · ${estado} · ${exenta ? "exenta" : "no exenta"} → ${esperado(op, estado, exenta)}`, () => {
          expect(exigeContactoProveedor(op, { estado, created_at: exenta ? EXENTA : NO_EXENTA })).toBe(esperado(op, estado, exenta));
        });

  it("la etapa no cambia nada: emitir mira solo el borrador (las etapas de aprobación ya las cierra `en_aprobacion` antes)", () => {
    for (const etapa of ["negociacion", "aprobacion_jpa", "aprobacion_sa"]) {
      const compra = { estado: "borrador" as const, created_at: NO_EXENTA, etapa };
      expect(exigeContactoProveedor("emitir_oc", compra), etapa).toBe(true);
      expect(exigeContactoProveedor("guardar_linea", compra), etapa).toBe(false);
    }
  });
});

describe("R10 · R17 · exigirContactoProveedor devuelve un descriptor, no una respuesta HTTP", () => {
  it("con proveedor sin contacto y la compra no exenta: 409 proveedor_sin_contacto con id y nombre, sin datos de contacto", () => {
    const r = exigirContactoProveedor({ operacion: "emitir_oc", compra: { estado: "borrador", created_at: NO_EXENTA }, proveedor: { ...HILADOS, contacto_compras: false } });
    expect(r).toEqual({
      status: 409,
      codigo: "proveedor_sin_contacto",
      mensaje: "Hilados Sin Contacto no tiene un contacto con teléfono y correo. Complétalo y vuelve a emitir la OC.",
      detalle: { proveedor: HILADOS },
    });
    expect(r).not.toBeInstanceOf(Response);
    expect(JSON.stringify(r)).not.toMatch(/"telefono"|"correo"|@/);
  });

  it("en cabecera y líneas el mensaje es el de editar", () => {
    for (const operacion of ["editar_cabecera", "guardar_linea", "quitar_linea"] as const) {
      const r = exigirContactoProveedor({ operacion, compra: { estado: "confirmada", created_at: NO_EXENTA }, proveedor: { ...HILADOS, contacto_compras: false } });
      expect(r?.mensaje, operacion).toBe(mensajeProveedorSinContacto("Hilados Sin Contacto", "editar"));
    }
  });

  it("null si el proveedor tiene contacto, si la compra está exenta o si el estado no lo exige", () => {
    const sin = { ...HILADOS, contacto_compras: false };
    expect(exigirContactoProveedor({ operacion: "emitir_oc", compra: { estado: "borrador", created_at: NO_EXENTA }, proveedor: { ...HILADOS, contacto_compras: true } })).toBeNull();
    expect(exigirContactoProveedor({ operacion: "emitir_oc", compra: { estado: "borrador", created_at: EXENTA }, proveedor: sin })).toBeNull();
    expect(exigirContactoProveedor({ operacion: "guardar_linea", compra: { estado: "borrador", created_at: NO_EXENTA }, proveedor: sin })).toBeNull();
    expect(exigirContactoProveedor({ operacion: "quitar_linea", compra: { estado: "cancelada", created_at: NO_EXENTA }, proveedor: sin })).toBeNull();
  });

  it("los cuatro textos llevan el nombre del proveedor y ningún dato de contacto", () => {
    for (const momento of ["emitir_oc", "editar", "importar", "crear"] as const) {
      const m = mensajeProveedorSinContacto("Taller Ejemplo", momento);
      expect(m, momento).toContain("Taller Ejemplo");
      expect(m, momento).toContain("teléfono y correo");
    }
    expect(mensajeProveedorSinContacto("X", "crear")).toMatch(/^La compra quedó en borrador\./);
    expect(mensajeProveedorSinContacto("X", "importar")).toContain("no se importan");
  });
});

// ─── R11 · Frontera exhaustiva ───

const RAIZ = path.resolve(__dirname, "..");
const DIR_COMPRAS = path.join(RAIZ, "src/app/api/compras");

function rutas(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const p = path.join(dir, nombre);
    if (statSync(p).isDirectory()) salida.push(...rutas(p));
    else if (nombre === "route.ts") salida.push(p);
  }
  return salida;
}

const escrituras = (): string[] =>
  rutas(DIR_COMPRAS).flatMap((archivo) => {
    const ruta = "/" + path.relative(path.join(RAIZ, "src/app"), path.dirname(archivo)).split(path.sep).join("/");
    const texto = readFileSync(archivo, "utf8");
    return [...texto.matchAll(/^export\s+(?:async\s+function|const)\s+(POST|PUT|PATCH|DELETE)\b/gm)].map((m) => `${m[1]} ${ruta}`);
  });

describe("R11 · FRONTERA_CONTACTO cubre cada ruta de escritura de Compras exactamente una vez", () => {
  const enTabla = FRONTERA_CONTACTO.map((f) => `${f.metodo} ${f.ruta}`);
  const enArbol = escrituras();

  it("el árbol tiene rutas de escritura (la prueba mira donde debe)", () => {
    expect(enArbol.length).toBeGreaterThan(40);
    expect(enArbol).toContain("POST /api/compras/[id]/confirmar");
  });

  it("ninguna fila está dos veces", () => {
    expect(enTabla.filter((x, i) => enTabla.indexOf(x) !== i)).toEqual([]);
  });

  it("cada método de escritura del árbol está en la tabla", () => {
    expect(enArbol.filter((x) => !enTabla.includes(x)).sort()).toEqual([]);
  });

  it("la tabla no nombra rutas ni métodos que ya no existen", () => {
    expect(enTabla.filter((x) => !enArbol.includes(x)).sort()).toEqual([]);
  });

  it("el lado `dentro` lo tienen exactamente las seis rutas de §3.2", () => {
    expect(FRONTERA_CONTACTO.filter((f) => f.lado === "dentro").map((f) => `${f.metodo} ${f.ruta}`).sort()).toEqual(
      [
        "POST /api/compras/[id]/confirmar",
        "PATCH /api/compras/[id]",
        "POST /api/compras/[id]/lineas",
        "PATCH /api/compras/[id]/lineas/[lineaId]",
        "DELETE /api/compras/[id]/lineas/[lineaId]",
        "POST /api/compras/importar",
      ].sort(),
    );
  });

  it("cada entrada trae un motivo no vacío", () => {
    for (const f of FRONTERA_CONTACTO) expect(f.motivo.trim(), `${f.metodo} ${f.ruta}`).not.toBe("");
  });
});
