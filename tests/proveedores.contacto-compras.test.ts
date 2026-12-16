import { describe, expect, it } from "vitest";
import { camposFaltantes, contactoSirveParaCompras, MIN_DIGITOS_TELEFONO, tieneContactoParaCompras, type ContactoParaRegla } from "@/lib/proveedores/completitud";

/** R1 de la ficha 08k: qué es «contacto para compras», definido una sola vez en `completitud.ts`. Todo inventado. */

const valido: ContactoParaRegla = { nombre: "Nora Norte", telefono: "999 111 222", correo: "nora@norte.ejemplo.pe", activo: true };

describe("R1 · contactoSirveParaCompras", () => {
  it("el mínimo de dígitos del teléfono es 6", () => {
    expect(MIN_DIGITOS_TELEFONO).toBe(6);
  });

  it.each([
    ["teléfono en blanco", { telefono: "  " }],
    ["teléfono de 3 dígitos", { telefono: "111" }],
    ["teléfono de relleno", { telefono: "-" }],
    ["teléfono de 5 dígitos con símbolos", { telefono: "+1 (2) 3-45" }],
    ["teléfono nulo", { telefono: null }],
    ["correo nulo", { correo: null }],
    ["correo vacío", { correo: "" }],
    ["correo en blanco", { correo: "   " }],
    ["nombre en blanco", { nombre: " " }],
    ["contacto inactivo con todo lo demás lleno", { activo: false }],
  ] as const)("falso con %s", (_caso, cambio) => {
    expect(contactoSirveParaCompras({ ...valido, ...cambio })).toBe(false);
  });

  it.each(["999 111 222", "+51 (1) 234-5678", "123456"])("verdadero con el teléfono %s", (telefono) => {
    expect(contactoSirveParaCompras({ ...valido, telefono })).toBe(true);
  });

  it("activo ausente o nulo cuenta como activo", () => {
    const { activo: _a, ...sinActivo } = valido;
    void _a;
    expect(contactoSirveParaCompras(sinActivo)).toBe(true);
    expect(contactoSirveParaCompras({ ...valido, activo: null })).toBe(true);
  });

  it("los espacios alrededor no cuentan: nombre y correo se recortan", () => {
    expect(contactoSirveParaCompras({ ...valido, nombre: "  Nora  ", correo: "  nora@norte.ejemplo.pe " })).toBe(true);
  });
});

describe("R1 · tieneContactoParaCompras", () => {
  it("falso con la lista vacía", () => {
    expect(tieneContactoParaCompras([])).toBe(false);
  });

  it("verdadero si ALGUNO sirve, sea principal o no", () => {
    expect(tieneContactoParaCompras([{ ...valido, correo: null }, { ...valido, nombre: "Segundo" }])).toBe(true);
    expect(tieneContactoParaCompras([{ ...valido, correo: null }, { ...valido, telefono: "111" }])).toBe(false);
  });

  it("«Hilados Sin Contacto» y «Confecciones Solo Teléfono» dan falso; «Proveedor Norte» da verdadero", () => {
    const hilados: ContactoParaRegla[] = [];
    const soloTelefono: ContactoParaRegla[] = [{ nombre: "Sonia Solo", telefono: "988 777 666", correo: null, activo: true }];
    const norte: ContactoParaRegla[] = [valido];
    expect([hilados, soloTelefono, norte].map((c) => tieneContactoParaCompras(c))).toEqual([false, false, true]);
  });
});

describe("R1 · la ficha dice «contacto» con el mismo criterio", () => {
  const ficha = (contactos: ContactoParaRegla[]) => ({ pais: "Perú", identificacion: "20123456789", direccion: "Av. Ejemplo 123", contactos });

  it("con un contacto que sirve no falta nada; con uno incompleto o ninguno, falta «contacto»", () => {
    expect(camposFaltantes(ficha([valido]))).toEqual([]);
    expect(camposFaltantes(ficha([{ ...valido, correo: null }]))).toContain("contacto");
    expect(camposFaltantes(ficha([]))).toContain("contacto");
  });
});
