import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FRONTERA_CONTACTO } from "@/lib/compras/contacto-proveedor";

/**
 * Ficha 08k, pruebas estáticas: una sola definición de «contacto para compras» (R15), la guarda en cada servicio de dentro y en ninguno de
 * fuera (R17) y el catálogo armado por un solo camino (R23).
 */

const RAIZ = path.resolve(__dirname, "..");
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function archivos(dir: string, filtro: (f: string) => boolean): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(path.join(RAIZ, dir))) {
    const rel = path.join(dir, nombre);
    if (statSync(path.join(RAIZ, rel)).isDirectory()) salida.push(...archivos(rel, filtro));
    else if (filtro(rel)) salida.push(rel.split(path.sep).join("/"));
  }
  return salida;
}

/** El cuerpo de una función de primer nivel (desde su declaración hasta la primera `}` en la columna 0). */
function cuerpoDe(src: string, nombre: string): string {
  const m = new RegExp(`^(?:export\\s+)?(?:async\\s+)?function\\s+${nombre}\\b`, "m").exec(src);
  if (!m) throw new Error(`no encuentro la función ${nombre}`);
  const desde = m.index;
  const fin = src.indexOf("\n}\n", desde);
  return src.slice(desde, fin < 0 ? src.length : fin + 2);
}

const GUARDA = /\b(exigirContactoProveedorFresco|exigirContactoProveedor|exigeContactoProveedor)\s*\(/;

describe("R15 · una sola definición de «contacto para compras»", () => {
  const codigo = archivos("src", (f) => /\.(ts|tsx)$/.test(f));

  it("fuera de completitud.ts nadie decide con teléfono y correo en una misma condición", () => {
    const ofensores: string[] = [];
    for (const f of codigo) {
      if (f === "src/lib/proveedores/completitud.ts") continue;
      for (const [i, linea] of sinComentarios(leer(f)).split("\n").entries()) {
        if (/telefono/.test(linea) && /correo/.test(linea) && /&&|\|\|/.test(linea)) ofensores.push(`${f}:${i + 1}`);
      }
    }
    expect(ofensores).toEqual([]);
  });

  it("los dígitos del teléfono solo se cuentan en completitud.ts (y en el esquema del alta, que valida la entrada con la misma constante)", () => {
    const permitidos = new Set(["src/lib/proveedores/completitud.ts", "src/lib/proveedores/esquemas.ts"]);
    const ofensores = codigo.filter((f) => !permitidos.has(f) && /\bdigitosDeTelefono\s*\(|\.match\(\/\[0-9\]\/g\)/.test(sinComentarios(leer(f))));
    expect(ofensores).toEqual([]);
  });

  it("contacto-proveedor.ts reexporta la regla de completitud.ts, no la redefine", () => {
    const src = sinComentarios(leer("src/lib/compras/contacto-proveedor.ts"));
    expect(src).toMatch(/from "@\/lib\/proveedores\/completitud"/);
    expect(src).not.toMatch(/function\s+contactoSirveParaCompras|const\s+contactoSirveParaCompras/);
  });
});

describe("R17 · la guarda está en cada servicio de dentro y en ninguno de fuera", () => {
  const servicio = sinComentarios(leer("src/lib/compras/servicio.ts"));
  const importar = sinComentarios(leer("src/lib/compras/importar.ts"));
  const puro = sinComentarios(leer("src/lib/compras/contacto-proveedor.ts"));

  it("editarCompra, guardarLinea, quitarLinea y planConfirmar (que usa confirmarCompra) llaman a la guarda fresca", () => {
    for (const nombre of ["editarCompra", "guardarLinea", "quitarLinea", "planConfirmar"]) expect(cuerpoDe(servicio, nombre), nombre).toMatch(/exigirContactoProveedorFresco\s*\(/);
    expect(cuerpoDe(servicio, "confirmarCompra")).toMatch(/planConfirmar\s*\(/);
  });

  it("la guarda fresca lee los contactos y pasa por exigirContactoProveedor (que solo lee si la operación lo exige)", () => {
    const fresca = cuerpoDe(servicio, "exigirContactoProveedorFresco");
    expect(fresca).toMatch(/exigeContactoProveedor\s*\(/);
    expect(fresca).toMatch(/leerContactosParaCompras\s*\(/);
    expect(fresca).toMatch(/exigirContactoProveedor\s*\(/);
  });

  it("exigeContactoProveedor consulta compraExentaDeContacto antes que nada; exigirContactoProveedor pasa por exigeContactoProveedor", () => {
    const exige = cuerpoDe(puro, "exigeContactoProveedor");
    const primera = exige.split("\n").slice(1).find((l) => l.trim() !== "");
    expect(primera).toMatch(/compraExentaDeContacto\s*\(/);
    expect(cuerpoDe(puro, "exigirContactoProveedor")).toMatch(/exigeContactoProveedor\s*\(/);
  });

  it("previsualizarImportacionCompras (vía importarCompras) mira contacto_compras y la exención de la compra existente", () => {
    expect(cuerpoDe(servicio, "importarCompras")).toMatch(/previsualizarImportacionCompras\s*\(/);
    const previa = cuerpoDe(importar, "previsualizarImportacionCompras");
    expect(previa).toMatch(/compraExentaDeContacto\s*\(/);
    expect(previa).toMatch(/\.contacto_compras/);
    expect(previa).toMatch(/proveedor_sin_contacto/);
  });

  it("ningún servicio de las rutas de fuera llama a la guarda", () => {
    const ofensores: string[] = [];
    for (const fila of FRONTERA_CONTACTO.filter((f) => f.lado === "fuera")) {
      const archivo = `src/app${fila.ruta}/route.ts`;
      const ruta = sinComentarios(leer(archivo));
      for (const m of ruta.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@\/lib\/([^"]+)"/g)) {
        const modulo = m[2];
        if (!/servicio/.test(modulo)) continue;
        const nombres = m[1].split(",").map((x) => x.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim()).filter(Boolean);
        if (modulo === "compras/servicio") {
          for (const n of nombres) {
            if (!new RegExp(`function\\s+${n}\\b`).test(servicio)) continue;
            if (GUARDA.test(cuerpoDe(servicio, n))) ofensores.push(`${fila.metodo} ${fila.ruta} → ${n}`);
          }
        } else {
          const rel = `src/lib/${modulo}.ts`;
          if (GUARDA.test(sinComentarios(leer(rel)))) ofensores.push(`${fila.metodo} ${fila.ruta} → ${rel}`);
        }
      }
    }
    expect(ofensores).toEqual([]);
  });

  it("crearCompra (fuera) no bloquea: solo avisa", () => {
    const crear = cuerpoDe(servicio, "crearCompra");
    expect(crear).not.toMatch(GUARDA);
    expect(crear).toMatch(/proveedor_sin_contacto/);
  });
});

describe("R23 · el catálogo lleva contacto_compras por un solo camino", () => {
  const servicio = sinComentarios(leer("src/lib/compras/servicio.ts"));

  it("catalogoCaptura arma los proveedores con proveedoresParaCompras y estadoImportacion los hereda", () => {
    expect(cuerpoDe(servicio, "catalogoCaptura")).toMatch(/proveedores:\s*proveedoresParaCompras\(/);
    expect(cuerpoDe(servicio, "estadoImportacion")).not.toMatch(/\bproveedores\s*:/);
  });

  it("en servicio.ts no queda otro `proveedores: … .map(` que arme proveedores a mano", () => {
    expect(servicio.match(/proveedores:\s*[\w.]+\.map\(/g) ?? []).toEqual([]);
  });

  it("contacto_compras es obligatorio en ProveedorParaCompras, CompraApi.proveedor y ProveedorListadoApi", () => {
    expect(leer("src/lib/compras/proveedores.ts")).toMatch(/ProveedorParaCompras\s*=\s*ProveedorRegistro\s*&\s*\{\s*contacto_compras:\s*boolean\s*\}/);
    expect(leer("src/lib/compras/tipos-api.ts")).toMatch(/contacto_compras:\s*boolean/);
    expect(leer("src/lib/proveedores/tipos-api.ts")).toMatch(/contacto_compras:\s*boolean/);
  });
});
