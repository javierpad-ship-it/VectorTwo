import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CamposCabecera, camposCabecera } from "@/components/compras/formulario-cabecera";
import { cabeceraVacia } from "@/components/compras/vista-captura";
import { camposEmbarque } from "@/components/compras/agrupadores/modal-embarque";
import { camposProveedor } from "@/components/proveedores/formulario-proveedor";

/**
 * UX 10 · A5 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.11.2, §4.11.3 y §6.1, decisión 498): los cinco formularios que adoptan
 * el patrón de errores. R12 (sin «*» escrito en los rótulos) y el lugar del resumen en Nueva compra.
 */
const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const fuente = (r: string) => sinComentarios(readFileSync(path.join(RAIZ, r), "utf8"));
const html = (e: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(e);

const FORMULARIOS = [
  "src/components/compras/formulario-cabecera.tsx",
  "src/components/compras/nueva-compra.tsx",
  "src/components/compras/formulario-linea.tsx",
  "src/components/proveedores/formulario-proveedor.tsx",
  "src/components/compras/agrupadores/modal-embarque.tsx",
];

/** Rótulos con el «*» escrito: `label="Fecha*"`, `etiqueta="Proveedor*"`, `label={esEeuu ? "Estado *" …}` o un texto JSX «Marca o agrupación*». */
const ROTULO_CON_ASTERISCO = /(?:label|etiqueta)=(?:"[^"]*\*"|\{[^}]*"[^"]*\*"[^}]*\})|>[^<>{}]*\w\s?\*\s*</;

describe("R12 · los cinco formularios adoptan el resumen de errores", () => {
  it.each(FORMULARIOS)("%s: importa y pinta `ResumenErrores`, llama a `fallo(` al fallar la validación y no tiene rótulos con «*»", (r) => {
    const t = fuente(r);
    expect(t).toContain('import { ResumenErrores } from "@/components/ui/resumen-errores";');
    expect(t).toMatch(/<ResumenErrores ref=\{refResumen\} items=\{visibles\(/);
    expect(t).toContain("useFocoAlFallar()");
    expect(t).toMatch(/fallo\([^)]*campos\);\s*return;/);
    expect(t).not.toMatch(ROTULO_CON_ASTERISCO);
  });

  it("también sin «*» escrito en `campos-pais-region.tsx` y en los contactos del proveedor", () => {
    for (const r of ["src/components/proveedores/campos-pais-region.tsx", "src/components/proveedores/contactos.tsx"]) expect(fuente(r), r).not.toMatch(ROTULO_CON_ASTERISCO);
  });

  it("los obligatorios de cada formulario llevan `obligatorio`", () => {
    const cuenta = (r: string) => fuente(r).match(/\bobligatorio\b(?!=\{false\})/g)?.length ?? 0;
    expect(cuenta("src/components/compras/formulario-cabecera.tsx")).toBeGreaterThanOrEqual(4); // Proveedor, Fecha, Moneda y Motivo
    // 08n: Género, Mundo, Línea y Equivalencia viven en `SelectorGml` (extraído de `formulario-linea.tsx` sin cambiar su comportamiento).
    expect(cuenta("src/components/compras/formulario-linea.tsx") + cuenta("src/components/compras/selector-gml.tsx")).toBeGreaterThanOrEqual(9);
    expect(cuenta("src/components/compras/agrupadores/modal-embarque.tsx")).toBeGreaterThanOrEqual(2); // Nombre e Ingreso CD
    expect(fuente("src/components/proveedores/formulario-proveedor.tsx")).toContain('<Field label="Nombre" obligatorio');
    expect(fuente("src/components/proveedores/campos-pais-region.tsx")).toContain('<Field label="País" obligatorio');
  });

  it("el formulario de proveedor ya no dice «Revisa los campos marcados en rojo.» y usa la constante de la leyenda", () => {
    const t = fuente("src/components/proveedores/formulario-proveedor.tsx");
    expect(t).not.toContain("Revisa los campos marcados en rojo.");
    expect(t).toContain("descripcion={`${TEXTO_OBLIGATORIOS} La ficha y los contactos se guardan juntos.`}");
  });

  it("embarque: errores por campo (`issue.path[0]`) en vez de solo el primero como aviso del `Modal`", () => {
    const t = fuente("src/components/compras/agrupadores/modal-embarque.tsx");
    expect(t).toContain("for (const issue of valida.error.issues) anotar(CAMPO_DE_CUERPO[String(issue.path[0]");
    expect(t).not.toContain("valida.error.issues[0]?.message");
  });
});

describe("Nueva compra: un solo lugar de errores, sobre «Guardar compra»", () => {
  const t = fuente("src/components/compras/nueva-compra.tsx");

  it("el resumen y el `AlertaErrorCompra` van antes de la barra de «Guardar compra», y el `AlertaErrorCompra` ya no está arriba del formulario", () => {
    const resumen = t.indexOf("<ResumenErrores");
    const alerta = t.indexOf("<AlertaErrorCompra");
    const barra = t.indexOf('<span className="font-semibold">Total:</span>');
    const cabecera = t.indexOf('<Card titulo="Cabecera">');
    expect(resumen).toBeGreaterThan(cabecera);
    expect(alerta).toBeGreaterThan(cabecera);
    expect(resumen).toBeLessThan(barra);
    expect(alerta).toBeLessThan(barra);
    expect(t.match(/<AlertaErrorCompra/g)).toHaveLength(1);
    // `general` entra en el resumen: ya no hay un `Alert` suelto con `validacion.errores.general`.
    expect(t).not.toContain("validacion.errores.general");
  });

  it("`LeyendaObligatorios` después del párrafo de la cabecera", () => {
    expect(t.indexOf("<LeyendaObligatorios")).toBeGreaterThan(t.indexOf("Nace en Negociación."));
    expect(t.indexOf("<LeyendaObligatorios")).toBeLessThan(t.indexOf('<Card titulo="Cabecera">'));
  });

  it("el destino de «Líneas» es el botón principal del vacío, con `aria-describedby` al mensaje mientras falla", () => {
    expect(t.match(/id=\{idLineas\}/g)).toHaveLength(2);
    expect(t.match(/aria-describedby=\{errorLineas \? idMensajeLineas : undefined\}/g)).toHaveLength(2);
    expect(t).toContain('<p id={idMensajeLineas} className="text-xs font-medium text-alerta">');
  });
});

describe("CamposCabecera con errores", () => {
  it("errores = { proveedor, fecha }: dos `aria-invalid=\"true\"` con sus `id`", () => {
    const h = html(
      createElement(CamposCabecera, {
        base: "cab",
        valor: cabeceraVacia("2026-12-04", ""),
        onCambiar: () => {},
        proveedores: [],
        errores: { proveedor: "Elige el proveedor o créalo.", fecha: "Elige la fecha de compra." },
        conOc: true,
        viajes: null,
      })
    );
    const invalidos = [...h.matchAll(/<input [^>]*aria-invalid="true"[^>]*>/g)].map((m) => m[0]);
    expect(invalidos).toHaveLength(2);
    expect(invalidos.some((i) => i.includes('id="cab-proveedor"'))).toBe(true);
    expect(invalidos.some((i) => i.includes('id="cab-fecha"'))).toBe(true);
    expect(h).toContain("Elige el proveedor o créalo.");
    expect(h).toContain("Elige la fecha de compra.");
  });

  it("los campos del resumen apuntan a los mismos `id` que pinta la cabecera", () => {
    const campos = camposCabecera("cab", { conOc: true });
    expect(campos.map((c) => c.clave)).toEqual(["proveedor", "fecha", "oc", "referencia", "nota"]);
    const h = html(createElement(CamposCabecera, { base: "cab", valor: cabeceraVacia("2026-12-04", ""), onCambiar: () => {}, proveedores: [], errores: {}, conOc: true, viajes: null }));
    for (const c of campos) expect(h, c.clave).toContain(`id="${c.destino}"`);
    expect(camposCabecera("cab", { conOc: false, conMotivo: true }).map((c) => c.clave)).toEqual(["proveedor", "fecha", "referencia", "nota", "motivo"]);
  });
});

describe("campos de los otros formularios", () => {
  it("proveedor: los de la ficha y, por contacto, sus cuatro campos", () => {
    const c = camposProveedor("p", 1);
    expect(c[0]).toEqual({ clave: "nombre", etiqueta: "Nombre", destino: "p-nombre" });
    expect(c.find((x) => x.clave === "contactos.0.correo")).toEqual({ clave: "contactos.0.correo", etiqueta: "Contacto 1 · Correo", destino: "p-contactos.0.correo" });
    expect(c.find((x) => x.clave === "contactos")?.destino).toBeNull();
  });

  it("embarque: sin código ni fechas al editar; sin arribo en uno local", () => {
    const crear = camposEmbarque("e", { edita: false, esLocal: false }).map((c) => c.clave);
    expect(crear).toContain("codigo");
    expect(crear).toContain("llegada");
    expect(crear).toContain("arribo");
    expect(camposEmbarque("e", { edita: false, esLocal: true }).map((c) => c.clave)).not.toContain("arribo");
    const editar = camposEmbarque("e", { edita: true, esLocal: false }).map((c) => c.clave);
    expect(editar).not.toContain("codigo");
    expect(editar).not.toContain("llegada");
    expect(editar[0]).toBe("nombre");
  });
});
