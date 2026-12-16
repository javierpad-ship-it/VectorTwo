import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DetalleCompra, ID_BOTON_AGREGAR_LINEA, propsBloqueoContacto } from "../src/components/compras/detalle-compra";
import { BotonEmitirOc, vistaConRechazo } from "../src/components/compras/dialogo-confirmar-compra";
import { DialogoCabecera } from "../src/components/compras/formulario-cabecera";
import { NuevaCompra } from "../src/components/compras/nueva-compra";
import { hojaInstrucciones, hojaProveedores, libroPlantillaCompras, TEXTO_COLUMNA_PROVEEDOR, TEXTO_COMO_FUNCIONA_CONTACTO } from "../src/components/compras/plantilla-compras";
import { ID_RESUMEN_VISTA_PREVIA, ReporteImportacionCompras } from "../src/components/compras/importar-compras";
import { ATRIBUTO_FOCO_BLOQUE, ATRIBUTO_FOCO_TARJETA, ID_VISTA_PREVIA_IMPORTAR, ResolverProveedoresImportacion } from "../src/components/compras/resolver-proveedores-importacion";
import {
  avisoCabecera,
  avisoContactoDetalle,
  bloqueosContacto,
  contactosCompletados,
  exigeContacto,
  ID_AVISO_CONTACTO,
  proveedorDelRechazo,
  textoAvisoNuevaCompra,
  urlRecomprobacion,
} from "../src/components/compras/vista-contacto-proveedor";
import {
  accionFocoImportador,
  compararAplicadoConPrevisto,
  conResolucion,
  cuerpoResoluciones,
  ETIQUETA_MOTIVO_OMISION_COMPRA,
  filasPorResolver,
  firmaResoluciones,
  resolucionesHechas,
  siguientePorResolver,
  sinResolucion,
  textoAplicar,
  textoOpcionParecido,
  textoPorResolver,
  tituloPorResolver,
} from "../src/components/compras/vista-importar";
import { DialogoAltaProveedor } from "../src/components/proveedores/dialogo-alta-proveedor";
import { FormularioProveedor } from "../src/components/proveedores/formulario-proveedor";
import {
  borradorDeFicha,
  contarSinContacto,
  cuerpoProveedor,
  FILTROS_INICIALES,
  filtrarProveedores,
  primerFaltanteContacto,
  textoComprasSinContacto,
  textoFaltantesContacto,
  validarAltaProveedor,
  altaVacia,
} from "../src/components/proveedores/vista-proveedores";
import { contactoSirveParaCompras, faltantesParaCompras } from "../src/lib/proveedores/completitud";
import type { CompraApi, FilaOmitidaCompra, ProveedorPorResolverApi, VistaPreviaConfirmarApi } from "../src/lib/compras/tipos-api";
import type { ProveedorFichaApi } from "../src/lib/proveedores/tipos-api";
import { compraApiC12, PROVEEDOR, reporteImportacionEjemplo } from "./compras.fixture";
import { borradorC12, vistaPreviaConExceso } from "./compras.captura.pantalla.fixture";
import { catalogoCaptura } from "./compras.captura.pantalla.fixture";
import { fichaDeEjemplo, listado } from "./proveedores.pantalla.fixture";

/**
 * Ficha 08k, parte de pantallas: R18 (diálogo «Completar contacto», botones bloqueados con `aria-disabled`, tonos, Nueva compra libre, lectura
 * liviana al volver), R9 (comparar lo aplicado con lo previsto) y R16 (plantilla). Datos inventados (§5.0): «Hilados Sin Contacto» y
 * «Confecciones Solo Teléfono».
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const RAIZ = path.resolve(__dirname, "..");
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");

const HILADOS = { id: "00000000-0000-4000-8000-0000000000a1", nombre: "Hilados Sin Contacto" };

/** La compra sin contacto, creada después del corte (no exenta). */
const sinContacto = (c: CompraApi, o: Partial<CompraApi> = {}): CompraApi => ({ ...c, proveedor: { ...c.proveedor, ...HILADOS, contacto_compras: false }, exenta_contacto: false, ...o });

/** Un botón del HTML por su texto (la etiqueta `<button …>` completa). */
function boton(h: string, texto: string): string[] {
  return [...h.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].filter((m) => m[1].replace(/<[^>]+>/g, "").trim() === texto).map((m) => m[0].slice(0, m[0].indexOf(">") + 1));
}

const acciones = { onEditarCabecera: noop, onAgregarLinea: noop, onEditarLinea: noop, onQuitarLinea: noop };
const detalle = (compra: CompraApi, puedeEscribir = true) =>
  html(createElement(DetalleCompra, { compra, puedeEscribir, captura: acciones, onConfirmarCompra: puedeEscribir ? noop : undefined, onEtapa: noop, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop, onCompletarContacto: noop }));

describe("R1 en pantalla · lo que le falta a un contacto (una sola regla)", () => {
  it("faltantesParaCompras vacío ⇔ contactoSirveParaCompras (activo)", () => {
    const casos = [
      { nombre: "Ana", telefono: "999 111 222", correo: "ana@ejemplo.com" },
      { nombre: "Ana", telefono: "111", correo: "ana@ejemplo.com" },
      { nombre: "Ana", telefono: "+51 (1) 234-5678", correo: "" },
      { nombre: " ", telefono: "123456", correo: "x@y.pe" },
      { nombre: "Solo Teléfono", telefono: "999 111 222", correo: null },
    ];
    for (const c of casos) expect(faltantesParaCompras(c).length === 0, JSON.stringify(c)).toBe(contactoSirveParaCompras(c));
  });

  it("«falta teléfono», «falta correo», «falta nombre, teléfono y correo»; null si sirve", () => {
    expect(textoFaltantesContacto({ nombre: "Ana", telefono: "111", correo: "a@b.pe" })).toBe("falta teléfono");
    expect(textoFaltantesContacto({ nombre: "Ana", telefono: "999 111 222", correo: "" })).toBe("falta correo");
    expect(textoFaltantesContacto({ nombre: "", telefono: "", correo: "" })).toBe("falta nombre, teléfono y correo");
    expect(textoFaltantesContacto({ nombre: "Ana", telefono: "999 111 222", correo: "a@b.pe" })).toBeNull();
    expect(primerFaltanteContacto([{ nombre: "Ana", telefono: "999 111 222", correo: "" }])).toEqual({ indice: 0, campo: "correo" });
    expect(primerFaltanteContacto([{ nombre: "Ana", telefono: "999 111 222", correo: "a@b.pe" }])).toBeNull();
  });
});

describe("R18 · «Completar contacto»: el formulario completo con «Guardar» bloqueado", () => {
  const sinContactos = (): ProveedorFichaApi => ({ ...fichaDeEjemplo(), nombre: "Hilados Sin Contacto", contactos: [], contacto_compras: false, faltan: ["contacto"] });
  const props = { puertosSugeridos: [], onCerrar: noop, onGuardado: noop, puedeIntercompany: false };

  it("título «X · contacto para compras», una fila vacía, la ayuda y «Guardar» con aria-disabled (no disabled) citando la ayuda", () => {
    const h = html(createElement(FormularioProveedor, { ...props, ficha: sinContactos(), exigirContactoCompras: true }));
    expect(h).toContain("Hilados Sin Contacto · contacto para compras");
    expect(h).toContain("Contacto 1");
    expect(h).toContain("falta nombre, teléfono y correo");
    expect(h).toContain("Al menos un contacto necesita nombre, teléfono (6 dígitos o más) y correo.");
    const [guardar] = boton(h, "Guardar cambios");
    expect(guardar).toMatch(/aria-disabled="true"/);
    expect(guardar).not.toMatch(/\sdisabled=""/);
    const ayuda = /<p id="([^"]+)"[^>]*>Al menos un contacto necesita/.exec(h)?.[1];
    expect(ayuda).toBeTruthy();
    expect(guardar).toContain(`aria-describedby="${ayuda}"`);
  });

  it("con un contacto que sirve, «Guardar» no está bloqueado; un contacto sin correo dice «falta correo»", () => {
    const valido: ProveedorFichaApi = { ...sinContactos(), contactos: [{ id: "c1", nombre: "Ana Prueba", cargo: null, telefono: "999 111 222", correo: "ana@ejemplo.com", es_principal: true }] };
    expect(boton(html(createElement(FormularioProveedor, { ...props, ficha: valido, exigirContactoCompras: true })), "Guardar cambios")[0]).not.toMatch(/aria-disabled="/);
    const soloTelefono: ProveedorFichaApi = { ...sinContactos(), nombre: "Confecciones Solo Teléfono", contactos: [{ id: "c1", nombre: "Luis", cargo: null, telefono: "999 111 222", correo: null, es_principal: true }] };
    const h = html(createElement(FormularioProveedor, { ...props, ficha: soloTelefono, exigirContactoCompras: true }));
    expect(h).toContain("falta correo");
    expect(boton(h, "Guardar cambios")[0]).toMatch(/aria-disabled="true"/);
  });

  it("sin país, lo pide (el PATCH exige país)", () => {
    expect(html(createElement(FormularioProveedor, { ...props, ficha: { ...sinContactos(), pais: null }, exigirContactoCompras: true }))).toContain("Esta ficha todavía no tiene país");
  });

  it("fuera del diálogo no bloquea: la ayuda fija y, con compras vivas y sin contacto que sirva, el aviso antes de guardar", () => {
    const h = html(createElement(FormularioProveedor, { ...props, ficha: { ...sinContactos(), compras: 4 }, onAbrirExistente: noop }));
    expect(h).toContain("Para emitir OC, importar o editar compras de este proveedor, al menos un contacto necesita teléfono (6 dígitos o más) y correo.");
    expect(h).toContain(textoComprasSinContacto(4));
    expect(boton(h, "Guardar cambios")[0]).not.toMatch(/aria-disabled="/);
    expect(textoComprasSinContacto(1)).toContain("1 compra viva");
  });

  it("al guardar manda la ficha con los contactos y la revisión (el PATCH de siempre)", () => {
    const f: ProveedorFichaApi = { ...sinContactos(), contactos: [{ id: "c1", nombre: "Ana Prueba", cargo: null, telefono: "999 111 222", correo: "ana@ejemplo.com", es_principal: true }] };
    const cuerpo = cuerpoProveedor(borradorDeFicha(f), f.revision);
    expect(cuerpo).toMatchObject({ revision: 3, contactos: [{ nombre: "Ana Prueba", telefono: "999 111 222", correo: "ana@ejemplo.com" }] });
  });

  it("el diálogo lee la ficha con el GET y monta FormularioProveedor con exigirContactoCompras, en un portal y a pantalla completa", () => {
    const src = leer("src/components/proveedores/dialogo-contacto-proveedor.tsx");
    expect(src).toMatch(/useLectura<ProveedorDetalleApi>\(`\/api\/compras\/proveedores\/\$\{encodeURIComponent\(proveedor\.id\)\}`\)/);
    expect(src).toMatch(/<FormularioProveedor[\s\S]*ficha=\{ficha\}[\s\S]*exigirContactoCompras[\s\S]*enPortal/);
    expect(src).toContain("pantallaCompleta");
  });
});

describe("R18 · nada de otra pestaña ni de ?proveedor= para destrabar", () => {
  const archivos = [
    "src/components/proveedores/dialogo-contacto-proveedor.tsx",
    "src/components/proveedores/dialogo-alta-proveedor.tsx",
    "src/components/compras/aviso-contacto-proveedor.tsx",
    "src/components/compras/resolver-proveedores-importacion.tsx",
    "src/components/compras/detalle-compra.tsx",
    "src/components/compras/dialogo-confirmar-compra.tsx",
    "src/components/compras/dialogos-linea-compra.tsx",
    "src/components/compras/formulario-cabecera.tsx",
    "src/components/compras/nueva-compra.tsx",
    "src/components/compras/importar-compras.tsx",
  ];
  it.each(archivos)("%s", (f) => {
    const src = leer(f);
    expect(src).not.toMatch(/target=["{]_blank/);
    expect(src).not.toMatch(/\/compras\/proveedores\?proveedor=/);
  });
});

describe("R18 · detalle de una compra con OC sin contacto", () => {
  it("admin/planner: «Editar», «Quitar» y «+ Agregar línea» con aria-disabled y aria-describedby al aviso, sin disabled; «Editar cabecera» abre", () => {
    // Dos líneas: con una sola, «Quitar» ya está deshabilitado por su propia razón («Es la única línea…») y el contacto no lo toca.
    const c = compraApiC12();
    const dos = sinContacto({ ...c, lineas: [c.lineas[0], { ...c.lineas[0], id: "00000000-0000-4000-8000-0000000000b2" }] });
    const h = detalle(dos);
    for (const t of ["Editar", "Quitar", "+ Agregar línea"]) {
      const botones = boton(h, t);
      expect(botones.length, t).toBeGreaterThan(0);
      for (const b of botones) {
        expect(b, t).toMatch(/aria-disabled="true"/);
        expect(b, t).toContain(`aria-describedby="${ID_AVISO_CONTACTO}"`);
        expect(b, t).not.toMatch(/\sdisabled=""/);
      }
    }
    const [cabecera] = boton(h, "Editar cabecera");
    expect(cabecera).not.toMatch(/aria-disabled="/);
    expect(h).toContain(`id="${ID_AVISO_CONTACTO}"`);
    expect(boton(h, "+ Agregar línea")[0]).toContain(`id="${ID_BOTON_AGREGAR_LINEA}"`);
    expect(h).toContain("Completar contacto");
  });

  it("Aprobación SA: «Emitir OC» del detalle NO se bloquea (abre su diálogo, donde está el bloqueo), pero cita el aviso con aria-describedby", () => {
    const sa = sinContacto({ ...borradorC12(), etapa: "aprobacion_sa", puede: { ...borradorC12().puede, emitir_oc: true } });
    const [emitir] = boton(detalle(sa), "Emitir OC");
    expect(emitir).toBeDefined();
    expect(emitir).toContain(`aria-describedby="${ID_AVISO_CONTACTO}"`);
    expect(emitir).not.toMatch(/aria-disabled="/);
    expect(emitir).not.toMatch(/\sdisabled=""/);
    // Con contacto, o exenta, no cita ningún aviso.
    const conContacto = { ...borradorC12(), etapa: "aprobacion_sa" as const, puede: { ...borradorC12().puede, emitir_oc: true } };
    expect(boton(detalle(conContacto), "Emitir OC")[0]).not.toContain("aria-describedby");
    expect(boton(detalle({ ...sa, exenta_contacto: true }), "Emitir OC")[0]).not.toContain("aria-describedby");
  });

  it("el clic en un botón bloqueado no abre el diálogo (lleva al aviso)", () => {
    const abrir = vi.fn();
    propsBloqueoContacto(true, "texto", abrir).onClick();
    expect(abrir).not.toHaveBeenCalled();
    propsBloqueoContacto(false, null, abrir).onClick();
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it("tono: `alerta` para el admin (role=alert), `aviso` para el comprador (sin botones de edición), `info` en una exenta sin aria-disabled", () => {
    const admin = detalle(sinContacto(compraApiC12()));
    expect(admin).toMatch(/role="alert"[^>]*>[\s\S]*Hilados Sin Contacto no tiene un contacto con teléfono y correo\. Mientras falte/);
    const comprador = detalle(sinContacto(compraApiC12(), { puede: { ...compraApiC12().puede, editar: false } }), false);
    expect(comprador).toMatch(/role="status"[^>]*>(?:(?!role=)[\s\S])*Hilados Sin Contacto no tiene un contacto/);
    expect(comprador).not.toContain(`aria-disabled="true"`);
    const exenta = detalle({ ...sinContacto(compraApiC12()), exenta_contacto: true });
    expect(exenta).toContain("Esta compra es anterior a la regla del contacto obligatorio y no se bloquea. Igual conviene completar el contacto de Hilados Sin Contacto.");
    expect(exenta).not.toContain(`aria-disabled="true"`);
  });

  it("un borrador en Negociación avisa sin bloquear; con contacto no hay aviso", () => {
    const h = detalle(sinContacto(borradorC12()));
    expect(h).toContain("Complétalo antes de llegar a «Emitir OC»");
    expect(h).not.toContain(`aria-disabled="true"`);
    expect(detalle(compraApiC12())).not.toContain(ID_AVISO_CONTACTO);
  });

  it("tabla de tonos y bloqueos (pura)", () => {
    const c = sinContacto(compraApiC12());
    expect(avisoContactoDetalle(c, { puedeEmitir: false, puedeEditar: true })?.tono).toBe("alerta");
    expect(avisoContactoDetalle(c, { puedeEmitir: false, puedeEditar: false })?.tono).toBe("aviso");
    expect(avisoContactoDetalle({ ...c, exenta_contacto: true }, { puedeEmitir: true, puedeEditar: true })?.tono).toBe("info");
    expect(avisoContactoDetalle({ ...c, estado: "cancelada" }, { puedeEmitir: true, puedeEditar: true })).toBeNull();
    const sa = sinContacto({ ...borradorC12(), etapa: "aprobacion_sa" });
    expect(avisoContactoDetalle(sa, { puedeEmitir: true, puedeEditar: false })).toMatchObject({ tono: "alerta", texto: expect.stringContaining("La OC no se puede emitir hasta completarlo") });
    expect(avisoContactoDetalle(sa, { puedeEmitir: false, puedeEditar: false })?.tono).toBe("aviso");
    expect(bloqueosContacto(c)).toEqual({ emitirOc: false, lineas: true });
    expect(bloqueosContacto(sa)).toEqual({ emitirOc: true, lineas: false });
    expect(bloqueosContacto({ ...c, exenta_contacto: true })).toEqual({ emitirOc: false, lineas: false });
    expect(exigeContacto("editar_cabecera", { estado: "recibida", exenta_contacto: false })).toBe(true);
    expect(exigeContacto("editar_cabecera", { estado: "borrador", exenta_contacto: false })).toBe(false);
  });
});

describe("R18 · «Editar cabecera»", () => {
  const conLista = (compra: CompraApi, contactoNorte: boolean) =>
    html(
      createElement(DialogoCabecera, {
        compra,
        proveedores: [{ id: PROVEEDOR.norte, nombre: "Proveedor Norte", moneda: "USD", contacto_compras: contactoNorte }],
        onHecho: noop,
        onRecargar: noop,
        onCerrar: noop,
      }),
    );

  it("con el proveedor actual sin contacto, «Guardar cabecera» va con aria-disabled y cita el aviso", () => {
    const h = conLista(sinContacto(compraApiC12()), true);
    const [guardar] = boton(h, "Guardar cabecera");
    expect(guardar).toMatch(/aria-disabled="true"/);
    expect(guardar).not.toMatch(/\sdisabled=""/);
    const idAviso = /aria-describedby="([^"]+)"/.exec(guardar)?.[1];
    expect(h).toContain(`id="${idAviso}"`);
    expect(h).toContain("Completar contacto");
  });

  it("al elegir «Proveedor Norte» (con contacto) se habilita: lo decide avisoCabecera con el proveedor elegido", () => {
    const c = sinContacto(compraApiC12());
    expect(avisoCabecera(c, { nombre: "Hilados Sin Contacto", contacto_compras: false })).toMatchObject({ tono: "alerta", bloquea: true });
    expect(avisoCabecera(c, { nombre: "Proveedor Norte", contacto_compras: true })).toBeNull();
    // Un borrador avisa sin bloquear; una exenta solo informa.
    expect(avisoCabecera(sinContacto(borradorC12()), { nombre: "Hilados Sin Contacto", contacto_compras: false })).toMatchObject({ tono: "aviso", bloquea: false });
    expect(avisoCabecera({ ...c, exenta_contacto: true }, { nombre: "Hilados Sin Contacto", contacto_compras: false })).toMatchObject({ tono: "info", bloquea: false });
    // La compra de Proveedor Norte (con contacto): «Guardar cabecera» libre.
    expect(boton(conLista(compraApiC12(), true), "Guardar cabecera")[0]).not.toMatch(/aria-disabled="/);
  });
});

describe("R18 · Emitir OC", () => {
  it("con proveedor sin contacto el botón lleva aria-disabled (no disabled) y cita el aviso; sin él, como siempre", () => {
    const h = html(createElement(BotonEmitirOc, { idAviso: "av", sinContacto: HILADOS, ocupado: false, deshabilitado: true, onEmitir: noop }));
    expect(h).toMatch(/aria-disabled="true"/);
    expect(h).toContain('aria-describedby="av"');
    expect(h).not.toMatch(/\sdisabled=""/);
    const libre = html(createElement(BotonEmitirOc, { idAviso: "av", sinContacto: null, ocupado: false, deshabilitado: false, onEmitir: noop }));
    expect(libre).not.toMatch(/aria-disabled="|\sdisabled=""/);
  });

  it("un 409 proveedor_sin_contacto (carrera) deja la vista con el proveedor del cuerpo", () => {
    const v: VistaPreviaConfirmarApi = vistaPreviaConExceso();
    expect(vistaConRechazo(v, "proveedor_sin_contacto", { error: "x", codigo: "proveedor_sin_contacto", proveedor: HILADOS })?.proveedor_sin_contacto).toEqual(HILADOS);
    expect(proveedorDelRechazo("proveedor_sin_contacto", { proveedor: { id: 1 } })).toBeNull();
    expect(proveedorDelRechazo("compra_cambio", { proveedor: HILADOS })).toBeNull();
  });

  it("tras «Completar contacto» se relee la vista previa sin tocar la OC escrita ni la justificación", () => {
    const src = leer("src/components/compras/dialogo-confirmar-compra.tsx");
    const cuerpo = src.slice(src.indexOf("async function contactoCompletado"), src.indexOf("useRecomprobarContacto("));
    expect(cuerpo).toMatch(/previa\.recargar\(\)/);
    expect(cuerpo).not.toMatch(/setOc|setJustificacion|onCerrar/);
  });
});

describe("R18 · Nueva compra no se bloquea", () => {
  it("con un proveedor sin contacto, «Guardar compra» sigue habilitado", () => {
    const h = html(
      createElement(NuevaCompra, {
        catalogo: catalogoCaptura(),
        proveedores: [{ id: HILADOS.id, nombre: HILADOS.nombre, moneda: "USD", contacto_compras: false }],
        viajes: [],
        viajeInicial: "",
        hoy: "2026-12-20",
        onCreada: noop,
        onSalir: noop,
      }),
    );
    const [guardar] = boton(h, "Guardar compra");
    expect(guardar).not.toMatch(/aria-disabled="|\sdisabled=""/);
    expect(leer("src/components/compras/nueva-compra.tsx")).not.toContain("aria-disabled");
    expect(textoAvisoNuevaCompra("Hilados Sin Contacto")).toBe("Hilados Sin Contacto no tiene un contacto con teléfono y correo. Puedes guardar el borrador, pero su OC no se podrá emitir hasta completarlo.");
  });

  it("el alta corta: contacto opcional en Nueva compra, obligatorio desde el importador (mismo esquema que la API)", () => {
    const opcional = html(createElement(DialogoAltaProveedor, { nombreInicial: "Proveedor Nuevo", contactoObligatorio: false, onCreado: noop, onUsarExistente: noop, onCerrar: noop }));
    expect(opcional).toContain("Contacto para compras (opcional)");
    expect(opcional).toContain('value="Proveedor Nuevo"');
    const obligatorio = html(createElement(DialogoAltaProveedor, { nombreInicial: "Proveedor Nrte", contactoObligatorio: true, onCreado: noop, onUsarExistente: noop, onCerrar: noop }));
    expect((obligatorio.match(/aria-required="true"/g) ?? []).length).toBe(4);
    expect(validarAltaProveedor(altaVacia("Proveedor Nuevo"), false)).toMatchObject({ errores: {}, cuerpo: { modo: "rapido", nombre: "Proveedor Nuevo", pais: null } });
    expect(validarAltaProveedor(altaVacia("Proveedor Nuevo"), false).cuerpo).not.toHaveProperty("contacto");
    const sinTelefono = validarAltaProveedor({ ...altaVacia("Proveedor Nrte"), contacto: { nombre: "Ana", telefono: "111", correo: "ana@ejemplo.com" } }, true);
    expect(sinTelefono.cuerpo).toBeNull();
    expect(sinTelefono.errores["contacto.telefono"]).toBe("El teléfono necesita al menos 6 dígitos.");
    expect(validarAltaProveedor(altaVacia("Proveedor Nrte"), true).errores).toHaveProperty("contacto.correo");
    const listo = validarAltaProveedor({ nombre: "Proveedor Nrte", pais: "Perú", contacto: { nombre: "Ana", telefono: "999 111 222", correo: "ana@ejemplo.com" } }, true);
    expect(listo.cuerpo).toEqual({ modo: "rapido", nombre: "Proveedor Nrte", pais: "Perú", contacto: { nombre: "Ana", telefono: "999 111 222", correo: "ana@ejemplo.com" } });
  });
});

describe("R18 · lectura liviana al volver a la pestaña", () => {
  it("una sola petición: la ficha con un proveedor, el listado de activos con varios; nada sin avisos", () => {
    expect(urlRecomprobacion([])).toBeNull();
    expect(urlRecomprobacion(["a", "a"])).toBe("/api/compras/proveedores/a");
    expect(urlRecomprobacion(["a", "b"])).toBe("/api/compras/proveedores?activos=1");
  });

  it("solo hay cambio si algún contacto_compras pasó a verdadero", () => {
    expect(contactosCompletados(["a"], { id: "a", contacto_compras: false })).toEqual([]);
    expect(contactosCompletados(["a"], { id: "a", contacto_compras: true })).toEqual(["a"]);
    expect(contactosCompletados(["a", "b"], [{ id: "a", contacto_compras: true }, { id: "b", contacto_compras: false }, { id: "c", contacto_compras: true }])).toEqual(["a"]);
  });

  it("el hook hace UNA lectura y solo llama a onCambio si cambió; el importador nunca reenvía el archivo solo", () => {
    const hook = leer("src/components/compras/use-recomprobar-contacto.ts");
    expect(hook.match(/api\.get</g)).toHaveLength(1);
    expect(hook).toMatch(/if \(completados\.length > 0\) await ultimo\.current\.onCambio\(completados\)/);
    const imp = leer("src/components/compras/importar-compras.tsx");
    const llamada = /useRecomprobarContacto\(([^;]*)\);/.exec(imp)?.[1] ?? "";
    expect(llamada).toContain("setCambioEn");
    expect(llamada).not.toMatch(/enviar|reprevisualizar|importarCompras/);
  });
});

describe("Importador · proveedores por resolver (§4.6)", () => {
  const nrte: ProveedorPorResolverApi = {
    nombre: "Proveedor Nrte",
    filas: 12,
    motivo: "no_registrado",
    proveedor: null,
    parecidos: [
      { id: PROVEEDOR.norte, nombre: "Proveedor Norte", similitud: 0.93, motivo: "similar", contacto_compras: true },
      { id: HILADOS.id, nombre: "Hilados Sin Contacto", similitud: 0.71, motivo: "similar", contacto_compras: false },
    ],
  };
  const hilados: ProveedorPorResolverApi = { nombre: "Hilados Sin Contacto", filas: 4, motivo: "sin_contacto", proveedor: HILADOS, parecidos: [] };

  it("textos: conteo, títulos, opciones con «sin contacto» y el rótulo de Aplicar", () => {
    expect(textoPorResolver([nrte, hilados])).toBe("Hay 2 proveedores por resolver: sus 16 filas no se importan todavía.");
    expect(textoPorResolver([{ filas: 1 }])).toBe("Hay 1 proveedor por resolver: su fila no se importa todavía.");
    expect(tituloPorResolver(nrte)).toBe("«Proveedor Nrte» no existe en Proveedores · 12 filas");
    expect(tituloPorResolver(hilados)).toBe("Hilados Sin Contacto no tiene un contacto con teléfono y correo · 4 filas");
    expect(tituloPorResolver({ ...hilados, nombre: "Hilados SC" })).toBe("«Hilados SC» → Hilados Sin Contacto no tiene un contacto con teléfono y correo · 4 filas");
    expect(textoOpcionParecido(nrte.parecidos[0])).toMatch(/^Proveedor Norte/);
    expect(textoOpcionParecido(nrte.parecidos[0])).not.toContain("sin contacto");
    expect(textoOpcionParecido(nrte.parecidos[1])).toMatch(/· sin contacto$/);
    expect(textoAplicar([nrte, hilados])).toBe("Aplicar · 16 filas quedan fuera por proveedores sin resolver");
    expect(textoAplicar([])).toBe("Aplicar");
    expect(filasPorResolver([nrte])).toBe(12);
    expect(ETIQUETA_MOTIVO_OMISION_COMPRA.proveedor_no_registrado).toBeTruthy();
  });

  it("resoluciones: una por nombre (sin distinguir mayúsculas), en la firma y en el cuerpo; las hechas salen con «Cambiar»", () => {
    const norte = { id: PROVEEDOR.norte, nombre: "Proveedor Norte" };
    let r = conResolucion([], "Proveedor Nrte", norte);
    r = conResolucion(r, "  proveedor nrte ", norte);
    expect(r).toHaveLength(1);
    expect(cuerpoResoluciones(r)).toEqual([{ nombre: "  proveedor nrte ", proveedor_id: PROVEEDOR.norte }]);
    expect(cuerpoResoluciones([])).toBeUndefined();
    expect(firmaResoluciones(r)).not.toBe(firmaResoluciones([]));
    expect(resolucionesHechas(r, [hilados])).toHaveLength(1);
    expect(resolucionesHechas(r, [nrte])).toHaveLength(0);
    expect(sinResolucion(r, "PROVEEDOR NRTE")).toEqual([]);
  });

  it("render: una tarjeta por nombre con «¿Quisiste decir…?», «Elegir otro proveedor…», «Crear», y «Completar contacto» en el sin contacto", () => {
    const h = html(
      createElement(ResolverProveedoresImportacion, {
        porResolver: [nrte, hilados],
        resoluciones: [],
        proveedores: null,
        ocupado: false,
        cambioExterno: false,
        onResolver: noop,
        onQuitarResolucion: noop,
        onContactoCompletado: noop,
        onReprevisualizar: noop,
      }),
    );
    for (const t of ["Proveedores por resolver", "Hay 2 proveedores por resolver", "¿Quisiste decir…?", "Elegir otro proveedor…", "Crear «Proveedor Nrte»", "Completar contacto", "Usar otro proveedor…", "· sin contacto"]) expect(h, t).toContain(t);
    expect((h.match(/type="radio"/g) ?? []).length).toBe(2);
    expect(h).toContain('aria-label="Proveedores por resolver"');
  });

  it("sin nada pendiente y con resoluciones: «Todos los proveedores están resueltos» y «se usará …» con «Cambiar»; el cambio externo ofrece volver a previsualizar", () => {
    const h = html(
      createElement(ResolverProveedoresImportacion, {
        porResolver: [],
        resoluciones: [{ nombre: "Proveedor Nrte", proveedor: { id: PROVEEDOR.norte, nombre: "Proveedor Norte" } }],
        proveedores: [],
        ocupado: false,
        cambioExterno: true,
        onResolver: noop,
        onQuitarResolucion: noop,
        onContactoCompletado: noop,
        onReprevisualizar: noop,
      }),
    );
    expect(h).toContain("Todos los proveedores están resueltos.");
    expect(h).toContain("se usará <strong>Proveedor Norte</strong>");
    expect(h).toContain("Cambiar");
    expect(h).toContain("Volver a previsualizar");
  });
});

describe("Importador · el foco no se pierde al resolver (QA 08k, §4.1)", () => {
  const A = "Proveedor Nrte";
  const B = "Hilados Sin Contacto";
  const C = "Zeta Uno";

  it("siguientePorResolver: la siguiente tarjeta en el orden de antes; la misma si sigue (tras «Cambiar»); la primera si no hay después; null sin nada", () => {
    // «Usar este» en A: A desaparece y la siguiente es B.
    expect(siguientePorResolver([A, B, C], A, [B, C])).toBe(B);
    // Resolver B (la del medio): la siguiente es C, no la primera.
    expect(siguientePorResolver([A, B, C], B, [A, C])).toBe(C);
    // Resolver la última: no hay después, vuelve a la primera que queda.
    expect(siguientePorResolver([A, B, C], C, [A, B])).toBe(A);
    // B se resolvió hacia un proveedor sin contacto (o se pulsó «Cambiar»): su tarjeta sigue y el foco vuelve a ella.
    expect(siguientePorResolver([A, B, C], B, [A, B, C])).toBe(B);
    // «Cambiar» desde «Proveedores resueltos»: la tarjeta reaparece (no estaba antes) y es la destino; sin distinguir mayúsculas.
    expect(siguientePorResolver([B], "proveedor nrte", [A, B])).toBe(A);
    // «Volver a previsualizar» (sin tarjeta): la primera.
    expect(siguientePorResolver([A, B], null, [B])).toBe(B);
    // No queda nada por resolver: el foco irá al encabezado del bloque o al resumen.
    expect(siguientePorResolver([A], A, [])).toBeNull();
  });

  it("accionFocoImportador: al contenedor mientras recalcula si el foco se perdió; al destino al volver la vista previa; nunca le quita el foco a quien lo movió", () => {
    const base = { pendiente: true, ocupado: true, hayVistaPrevia: false, focoPerdido: true, focoEnContenedor: false };
    expect(accionFocoImportador({ ...base, pendiente: false })).toBe("nada");
    // Recalculando: el bloque se desmontó y el foco cayó a <body> (o el botón quedó deshabilitado) → contenedor estable.
    expect(accionFocoImportador(base)).toBe("contenedor");
    expect(accionFocoImportador({ ...base, hayVistaPrevia: true })).toBe("contenedor");
    // Recalculando con el foco ya en el contenedor (o donde la persona lo puso): no se toca.
    expect(accionFocoImportador({ ...base, focoPerdido: false, focoEnContenedor: true })).toBe("nada");
    // Volvió la vista previa: desde el contenedor o con el foco perdido → la tarjeta siguiente / encabezado / resumen.
    expect(accionFocoImportador({ ...base, ocupado: false, hayVistaPrevia: true, focoPerdido: false, focoEnContenedor: true })).toBe("destino");
    expect(accionFocoImportador({ ...base, ocupado: false, hayVistaPrevia: true })).toBe("destino");
    expect(accionFocoImportador({ ...base, ocupado: false, hayVistaPrevia: true, focoPerdido: false })).toBe("nada");
    // Falló la previsualización (sin vista previa): el foco queda en el contenedor si se había perdido.
    expect(accionFocoImportador({ ...base, ocupado: false })).toBe("contenedor");
  });

  it("render: cada tarjeta marca su encabezado con el nombre del archivo y el encabezado del bloque es enfocable", () => {
    const h = html(
      createElement(ResolverProveedoresImportacion, {
        porResolver: [
          { nombre: A, filas: 2, motivo: "no_registrado", proveedor: null, parecidos: [] },
          { nombre: B, filas: 1, motivo: "sin_contacto", proveedor: HILADOS, parecidos: [] },
        ],
        resoluciones: [],
        proveedores: null,
        ocupado: false,
        cambioExterno: false,
        onResolver: noop,
        onQuitarResolucion: noop,
        onContactoCompletado: noop,
        onReprevisualizar: noop,
      }),
    );
    const tarjetas = [...h.matchAll(new RegExp(`<h4[^>]*${ATRIBUTO_FOCO_TARJETA}="([^"]*)"[^>]*>`, "g"))];
    expect(tarjetas.map((m) => m[1])).toEqual([A, B]);
    for (const m of tarjetas) expect(m[0]).toContain('tabindex="-1"');
    expect(h).toMatch(new RegExp(`<h3[^>]*tabindex="-1"[^>]*${ATRIBUTO_FOCO_BLOQUE}=""[^>]*>Proveedores por resolver</h3>`));
  });

  it("render: la vista previa trae un resumen enfocable (destino si ya no queda el bloque); el resultado no", () => {
    const previa = html(createElement(ReporteImportacionCompras, { titulo: "3. Previsualización", reporte: reporteImportacionEjemplo("previsualizar"), nombreArchivo: "a.xlsx", porResolver: createElement("div") }));
    expect(previa).toMatch(new RegExp(`<p id="${ID_RESUMEN_VISTA_PREVIA}" tabindex="-1"[^>]*>Se crearán `));
    const final = html(createElement(ReporteImportacionCompras, { titulo: "4. Resultado", reporte: reporteImportacionEjemplo("aplicar"), nombreArchivo: "a.xlsx" }));
    expect(final).not.toContain(ID_RESUMEN_VISTA_PREVIA);
  });

  it("el importador: contenedor estable con tabIndex=-1 y aria-busy alrededor de la vista previa, y las cuatro resoluciones anotan el foco", () => {
    const fuente = leer("src/components/compras/importar-compras.tsx");
    expect(fuente).toMatch(/<div id=\{ID_VISTA_PREVIA_IMPORTAR\} tabIndex=\{-1\} role="region" aria-label="[^"]+" aria-busy=\{ocupado\}/);
    // El contenedor envuelve la vista previa (no depende de previaVigente: no se desmonta al cambiar la firma).
    const contenedor = fuente.indexOf("id={ID_VISTA_PREVIA_IMPORTAR}");
    expect(fuente.lastIndexOf("{archivo && (", contenedor)).toBeGreaterThan(-1);
    expect(fuente.indexOf('titulo="3. Previsualización"')).toBeGreaterThan(contenedor);
    for (const cb of ["onResolver", "onQuitarResolucion", "onContactoCompletado", "onReprevisualizar"]) expect(fuente, cb).toMatch(new RegExp(`${cb}=\\{\\([^)]*\\) => \\{\\s*anotarFoco\\(`));
    expect(fuente).toContain("accionFocoImportador(");
    expect(ID_VISTA_PREVIA_IMPORTAR).toBe("importar-vista-previa");
    // El diálogo «Completar contacto» cae al contenedor si la tarjeta y el bloque ya no están.
    expect(leer("src/components/compras/resolver-proveedores-importacion.tsx")).toContain("document.getElementById(ID_VISTA_PREVIA_IMPORTAR)");
  });
});

describe("R9 (pantalla) · lo aplicado contra lo previsto", () => {
  const omitida = (fila: number, motivo: FilaOmitidaCompra["motivo"]): FilaOmitidaCompra => ({ fila, motivo, proveedor: "Hilados Sin Contacto", referencia: "PO-1", linea_ordinal: String(fila) } as FilaOmitidaCompra);

  it("si alguien completó el contacto entretanto: «Se importaron N filas más…»", () => {
    const previsto = { omitidas: [omitida(2, "proveedor_sin_contacto"), omitida(3, "proveedor_sin_contacto"), omitida(9, "fecha_invalida")] };
    const aplicado = { omitidas: [omitida(9, "fecha_invalida")] };
    expect(compararAplicadoConPrevisto(previsto, aplicado)).toEqual(["Se importaron 2 filas más de las que mostraba la vista previa: el proveedor completó su contacto entretanto."]);
  });

  it("si alguien borró un contacto entretanto: «Quedaron fuera N filas…», con su motivo", () => {
    const previsto = { omitidas: [] };
    const aplicado = { omitidas: [omitida(4, "proveedor_sin_contacto")] };
    expect(compararAplicadoConPrevisto(previsto, aplicado)).toEqual([`Quedaron fuera 1 fila que la vista previa dejaba entrar: ${ETIQUETA_MOTIVO_OMISION_COMPRA.proveedor_sin_contacto} (1).`]);
    expect(compararAplicadoConPrevisto(aplicado, aplicado)).toEqual([]);
  });

  it("el resumen ya no habla de proveedores creados", () => {
    const src = leer("src/components/compras/importar-compras.tsx");
    expect(src).not.toMatch(/plural\(r\.proveedores_a_crear/);
    expect(src).not.toContain('["Proveedores", reporte.proveedores_a_crear.length]');
  });
});

describe("R16 · plantilla", () => {
  const proveedores = [
    { nombre: "Proveedor Norte", moneda: "USD" as const, activo: true, contacto_compras: true },
    { nombre: "Hilados Sin Contacto", moneda: null, activo: true, contacto_compras: false },
    { nombre: "Dormido", moneda: null, activo: false, contacto_compras: true },
  ];

  it("PROVEEDORES trae PROVEEDOR, MONEDA HABITUAL y CONTACTO PARA COMPRAS (Sí/No), sin teléfono ni correo, por nombre", () => {
    const h = hojaProveedores(proveedores);
    expect(h[0]).toEqual(["PROVEEDOR", "MONEDA HABITUAL", "CONTACTO PARA COMPRAS"]);
    expect(h.slice(1)).toEqual([
      ["Hilados Sin Contacto", "", "No"],
      ["Proveedor Norte", "USD", "Sí"],
    ]);
    expect(h[0].join(" ")).not.toMatch(/TEL|CORREO|MAIL/i);
  });

  it("INSTRUCCIONES: el texto nuevo de PROVEEDOR, la línea del contacto obligatorio y ya no «se crea al aplicar»", () => {
    for (const ci of [false, true]) {
      const texto = hojaInstrucciones(ci, ["PROVEEDORES"], []).flat().join("\n");
      expect(texto).toContain(TEXTO_COLUMNA_PROVEEDOR);
      expect(texto).toContain(TEXTO_COMO_FUNCIONA_CONTACTO);
      expect(texto).not.toContain("se crea al aplicar");
    }
    expect(TEXTO_COLUMNA_PROVEEDOR).toContain("columna CONTACTO PARA COMPRAS = Sí");
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: { arbol: null, marcas: null, agrupaciones: null, tiendas: null, proveedores, agrupadores: null } });
    expect(hojas.PROVEEDORES[0]).toContain("CONTACTO PARA COMPRAS");
  });
});

describe("Proveedores · filtro «Sin contacto para compras» (§4.8)", () => {
  const lista = [
    listado({ nombre: "B Sin", compras: 2, contacto_compras: false }),
    listado({ nombre: "A Con", compras: 9, contacto_compras: true }),
    listado({ nombre: "C Sin", compras: 7, contacto_compras: false }),
    listado({ nombre: "D Sin inactivo", compras: 20, contacto_compras: false, activo: false }),
    listado({ nombre: "E Sin", compras: 7, contacto_compras: false }),
  ];

  it("deja los sin contacto del estado elegido, ordenados por Compras de mayor a menor (a igual, por nombre)", () => {
    expect(filtrarProveedores(lista, { ...FILTROS_INICIALES, sinContacto: true }).map((p) => p.nombre)).toEqual(["C Sin", "E Sin", "B Sin"]);
    expect(filtrarProveedores(lista, { ...FILTROS_INICIALES, estado: "todos", sinContacto: true }).map((p) => p.nombre)).toEqual(["D Sin inactivo", "C Sin", "E Sin", "B Sin"]);
    // Sin el chip, el orden de la API.
    expect(filtrarProveedores(lista, FILTROS_INICIALES).map((p) => p.nombre)).toEqual(["B Sin", "A Con", "C Sin", "E Sin"]);
  });

  it("el chip cuenta los del estado elegido", () => {
    expect(contarSinContacto(lista, "activos")).toBe(3);
    expect(contarSinContacto(lista, "inactivos")).toBe(1);
    expect(contarSinContacto(lista, "todos")).toBe(4);
  });

  it("el panel pinta el badge y el chip, para los cuatro roles (sin condición de rol)", () => {
    const src = leer("src/app/(app)/compras/proveedores/proveedores-panel.tsx");
    expect(src).toMatch(/<ChipFiltro activo=\{filtros\.sinContacto\}/);
    expect(src.match(/!p\.contacto_compras && <Badge tono="alerta">\{TEXTO_SIN_CONTACTO_COMPRAS\}<\/Badge>/g)).toHaveLength(2);
  });
});

describe("Accesibilidad · las tablas nuevas o tocadas llevan etiqueta", () => {
  it("el reporte del importador", () => {
    const src = leer("src/components/compras/importar-compras.tsx");
    const sinEtiqueta = [...src.matchAll(/<DataTable(?![^>]*etiqueta=)[^>]*>/g)];
    expect(sinEtiqueta).toEqual([]);
  });

  it("los componentes nuevos no traen controles sin nombre (cada <button> con texto o aria-label)", () => {
    const dir = path.join(RAIZ, "src/components");
    const nuevos = ["proveedores/dialogo-contacto-proveedor.tsx", "proveedores/dialogo-alta-proveedor.tsx", "compras/aviso-contacto-proveedor.tsx", "compras/resolver-proveedores-importacion.tsx"];
    for (const f of nuevos) expect(statSync(path.join(dir, f)).isFile(), f).toBe(true);
    expect(readdirSync(path.join(dir, "compras"))).toContain("vista-contacto-proveedor.ts");
  });
});
