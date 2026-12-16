import { CORTE_CONTACTO_PROVEEDOR } from "@/lib/compras/contacto-proveedor";
import { PROVEEDOR } from "./compras.fixture";
import { tablaDe } from "./compras.fake-db";

/**
 * Datos de la ficha 08k (§5.0) para las pruebas del contacto obligatorio. Se siembran con un ayudante (no en la siembra base) para que no
 * cambien los conteos de las pruebas que ya existen. Todo inventado.
 */

const uuid = (n: number) => `5b000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const PROV_SIN = {
  /** «Hilados Sin Contacto»: ningún contacto. */
  hilados: uuid(1),
  /** «Confecciones Solo Teléfono»: un contacto con nombre y teléfono, sin correo. */
  soloTelefono: uuid(2),
  /** «Taller Cerrado»: inactivo y sin contactos (R13 y resoluciones inválidas). */
  inactivo: uuid(3),
  /** «CD Intercompany JH» (`PROVEEDOR.cdJh`): intercompany y sin contactos (R14). */
  cdJh: PROVEEDOR.cdJh,
};

export const NOMBRE_SIN = {
  hilados: "Hilados Sin Contacto",
  soloTelefono: "Confecciones Solo Teléfono",
  inactivo: "Taller Cerrado",
  cdJh: "CD Intercompany JH",
};

/** Un instante claramente posterior al corte: la compra NO está exenta. */
export const DESPUES_DEL_CORTE = new Date(Date.parse(CORTE_CONTACTO_PROVEEDOR) + 5 * 24 * 3600 * 1000).toISOString();
/** Un instante anterior al corte: la compra está exenta. */
export const ANTES_DEL_CORTE = "2026-10-15T13:00:00.000Z";

const SELLO = "2026-01-01T00:00:00.000Z";
const proveedor = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  id,
  codigo: null,
  nombre,
  pais: null,
  ciudad: null,
  identificacion: null,
  es_intercompany: false,
  nota: null,
  activo: true,
  perfil_id: null,
  usuario_nombre: null,
  created_at: SELLO,
  updated_at: SELLO,
  ...extra,
});

/** Siembra los cuatro proveedores negativos de §5.0 en la base en memoria de `compras.fake-db.ts` (después de `reiniciarEscenario`). */
export function sembrarProveedoresSinContacto(): void {
  tablaDe("proveedores").push(
    proveedor(PROV_SIN.hilados, NOMBRE_SIN.hilados),
    proveedor(PROV_SIN.soloTelefono, NOMBRE_SIN.soloTelefono),
    proveedor(PROV_SIN.inactivo, NOMBRE_SIN.inactivo, { activo: false }),
    proveedor(PROV_SIN.cdJh, NOMBRE_SIN.cdJh, { codigo: "CDJH", es_intercompany: true }),
  );
  tablaDe("proveedor_contactos").push({
    id: uuid(101),
    proveedor_id: PROV_SIN.soloTelefono,
    nombre: "Sonia Solo",
    cargo: null,
    telefono: "988 777 666",
    correo: null,
    es_principal: true,
    orden: 0,
    activo: true,
    created_at: SELLO,
    updated_at: SELLO,
  });
}

/** Da a un proveedor un contacto que sirve para compras (simula que alguien lo completó en Proveedores). */
export function completarContacto(proveedorId: string): void {
  tablaDe("proveedor_contactos").push({
    id: `5c000000-0000-4000-8000-${String(tablaDe("proveedor_contactos").length + 1).padStart(12, "0")}`,
    proveedor_id: proveedorId,
    nombre: "Contacto Completado",
    cargo: null,
    telefono: "999 000 111",
    correo: "completado@proveedor.ejemplo.pe",
    es_principal: false,
    orden: 1,
    activo: true,
    created_at: SELLO,
    updated_at: SELLO,
  });
}

/** Quita todos los contactos de un proveedor (simula que alguien los borró). */
export function borrarContactos(proveedorId: string): void {
  const tabla = tablaDe("proveedor_contactos");
  for (let i = tabla.length - 1; i >= 0; i -= 1) if (tabla[i].proveedor_id === proveedorId) tabla.splice(i, 1);
}

/** Pasa una compra sembrada a otro proveedor y a un `created_at` dado (por defecto, después del corte: no exenta). */
export function moverCompra(compraId: string, proveedorId: string, createdAt: string = DESPUES_DEL_CORTE): void {
  const c = tablaDe("compras").find((x) => x.id === compraId);
  if (!c) throw new Error(`no existe la compra ${compraId}`);
  c.proveedor_id = proveedorId;
  c.created_at = createdAt;
}
