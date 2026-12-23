import {
  SIN_VIAJE,
  type AvisosProforma,
  type Cifras,
  type FilaProformaApi,
  type FiltrosProforma,
  type GrupoProveedor,
  type GrupoViaje,
  type Importes,
  type ProformaAgregada,
} from "./tipos-api";

/**
 * Filtra, ordena y suma las líneas de Proformas (ficha 08q §4.1, §5.3 y reglas R-2 a R-13). PURO y del navegador: sin reloj, sin base y sin
 * importar nada de servidor. Es el ÚNICO lugar que suma: la pantalla y el Excel leen de aquí. Soles y dólares van siempre en acumuladores
 * separados y nada los convierte (R-2); los totales suman, en centavos enteros, los totales de línea ya redondeados (R-3).
 */

// ─── Orden (R-10) ───

const comparador = new Intl.Collator("es", { sensitivity: "base", numeric: true });
const compararId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Por nombre; lo que no tiene (un lote al barrer no tiene género ni línea) va al final. */
const compararNombre = (a: string | null, b: string | null): number =>
  a === null || b === null ? Number(a === null) - Number(b === null) : comparador.compare(a, b);

/** Por código de mayor a menor (el más reciente primero) y «Sin viaje» al final. */
export function compararViajes(a: FilaProformaApi["viaje"], b: FilaProformaApi["viaje"]): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return comparador.compare(b.codigo, a.codigo) || compararId(a.id, b.id);
}

const compararProveedores = (a: FilaProformaApi["proveedor"], b: FilaProformaApi["proveedor"]): number =>
  comparador.compare(a.nombre, b.nombre) || compararId(a.id, b.id);

/** El orden de §5.3: viaje, proveedor, género, línea del árbol, marca, compra e id de la línea. */
export const compararFilas = (a: FilaProformaApi, b: FilaProformaApi): number =>
  compararViajes(a.viaje, b.viaje) ||
  compararProveedores(a.proveedor, b.proveedor) ||
  compararNombre(a.genero, b.genero) ||
  compararNombre(a.linea, b.linea) ||
  compararNombre(a.marca, b.marca) ||
  comparador.compare(a.compra.numero, b.compra.numero) ||
  compararId(a.linea_id, b.linea_id);

// ─── Filtros ───

const sinTildes = (t: string): string => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Las filas que pasan los filtros, en el orden en que llegan. `q`: cada palabra debe estar en alguno de los campos de búsqueda. */
export function filtrarProforma(filas: readonly FilaProformaApi[], f: FiltrosProforma): FilaProformaApi[] {
  const palabras = sinTildes(f.q).split(/\s+/).filter((p) => p !== "");
  return filas.filter((x) => {
    if (f.viaje !== null && (x.viaje?.id ?? SIN_VIAJE) !== f.viaje) return false;
    if (f.proveedor_id !== null && x.proveedor.id !== f.proveedor_id) return false;
    if (f.desde !== null && x.compra.fecha_compra < f.desde) return false;
    if (f.hasta !== null && x.compra.fecha_compra > f.hasta) return false;
    if (!f.incluir_sin_oc && !x.compra.con_oc) return false;
    if (palabras.length === 0) return true;
    // «OC 4601» se busca tal como se ve en pantalla.
    const oc = x.compra.numero_oc === null ? "" : `OC ${x.compra.numero_oc}`;
    const texto = sinTildes([x.proveedor.nombre, x.compra.numero, oc, x.marca ?? "", x.descripcion ?? "", x.modelo ?? ""].join("\n"));
    return palabras.every((p) => texto.includes(p));
  });
}

// ─── Cifras (R-2 a R-6) ───

type Suma = { compras: Set<string>; lineas: number; unidades: number; centavos: Importes };
type Acumulador = Suma & { proveedores: Set<string>; lineas_sin_costo: number; sin_oc: Suma };

const nuevaSuma = (): Suma => ({ compras: new Set(), lineas: 0, unidades: 0, centavos: { USD: null, PEN: null } });
const nuevoAcumulador = (): Acumulador => ({ ...nuevaSuma(), proveedores: new Set(), lineas_sin_costo: 0, sin_oc: nuevaSuma() });

function sumarEn(s: Suma, f: FilaProformaApi): void {
  s.compras.add(f.compra.id);
  s.lineas += 1;
  s.unidades += f.unidades;
  // Sin costo no es 0: la línea cuenta en unidades y no toca el importe (R-5).
  if (f.total !== null) s.centavos[f.moneda] = (s.centavos[f.moneda] ?? 0) + Math.round(f.total * 100);
}

function acumular(a: Acumulador, f: FilaProformaApi): void {
  sumarEn(a, f);
  a.proveedores.add(f.proveedor.id);
  if (f.total === null) a.lineas_sin_costo += 1;
  if (!f.compra.con_oc) sumarEn(a.sin_oc, f);
}

const aImportes = (c: Importes): Importes => ({ USD: c.USD === null ? null : c.USD / 100, PEN: c.PEN === null ? null : c.PEN / 100 });

const aCifras = (a: Acumulador): Cifras => ({
  compras: a.compras.size,
  proveedores: a.proveedores.size,
  lineas: a.lineas,
  unidades: a.unidades,
  importe: aImportes(a.centavos),
  lineas_sin_costo: a.lineas_sin_costo,
  sin_oc: { compras: a.sin_oc.compras.size, lineas: a.sin_oc.lineas, unidades: a.sin_oc.unidades, importe: aImportes(a.sin_oc.centavos) },
});

// ─── Avisos (R-9 y R-13) ───

/** «Perú», «Peru», «PE»: sin mirar tildes ni mayúsculas (los mismos valores que el aviso del IGV de Pagos). */
const esPeru = (pais: string): boolean => ["peru", "pe", "per"].includes(sinTildes(pais).trim());

function avisosDe(filas: readonly FilaProformaApi[]): AvisosProforma {
  const cargaInicial = new Set<string>();
  const exteriorEnSoles = new Set<string>();
  const enSolesSinPais = new Set<string>();
  for (const f of filas) {
    if (f.compra.carga_inicial) cargaInicial.add(f.compra.id);
    if (f.moneda !== "PEN") continue;
    const pais = f.proveedor.pais?.trim() ?? "";
    if (pais === "") enSolesSinPais.add(f.compra.id);
    else if (!esPeru(pais)) exteriorEnSoles.add(f.compra.id);
  }
  return { compras_carga_inicial: cargaInicial.size, compras_exterior_en_soles: exteriorEnSoles.size, compras_en_soles_sin_pais: enSolesSinPais.size };
}

// ─── El agregado ───

const obtener = <V>(m: Map<string, V>, clave: string, crear: () => V): V => {
  const v = m.get(clave) ?? crear();
  m.set(clave, v);
  return v;
};

export function agregarProforma(filas: readonly FilaProformaApi[], filtros: FiltrosProforma): ProformaAgregada {
  const visibles = filtrarProforma(filas, filtros).sort(compararFilas);

  const total = nuevoAcumulador();
  const enViajes = nuevoAcumulador();
  const sinViaje = nuevoAcumulador();
  const porViaje = new Map<string, { viaje: FilaProformaApi["viaje"]; suma: Acumulador; proveedores: Map<string, { proveedor: FilaProformaApi["proveedor"]; suma: Acumulador }> }>();
  const porProveedor = new Map<string, { proveedor: FilaProformaApi["proveedor"]; suma: Acumulador; viajes: Map<string, { viaje: FilaProformaApi["viaje"]; suma: Acumulador }> }>();
  let conFoto = false;
  let conFicha = false;

  for (const f of visibles) {
    const claveViaje = f.viaje?.id ?? SIN_VIAJE;
    const v = obtener(porViaje, claveViaje, () => ({ viaje: f.viaje, suma: nuevoAcumulador(), proveedores: new Map() }));
    const p = obtener(porProveedor, f.proveedor.id, () => ({ proveedor: f.proveedor, suma: nuevoAcumulador(), viajes: new Map() }));
    const vp = obtener(v.proveedores, f.proveedor.id, () => ({ proveedor: f.proveedor, suma: nuevoAcumulador() }));
    const pv = obtener(p.viajes, claveViaje, () => ({ viaje: f.viaje, suma: nuevoAcumulador() }));
    for (const a of [total, f.viaje === null ? sinViaje : enViajes, v.suma, p.suma, vp.suma, pv.suma]) acumular(a, f);
    conFoto ||= f.foto_url !== null;
    conFicha ||= f.descripcion !== null || f.modelo !== null;
  }

  // Las filas ya vienen por viaje y proveedor: los grupos por viaje y los viajes de cada proveedor salen en orden de aparición.
  const viajes: GrupoViaje[] = [...porViaje.values()].map((v) => ({
    viaje: v.viaje,
    cifras: aCifras(v.suma),
    proveedores: [...v.proveedores.values()].map((p) => ({ proveedor: p.proveedor, cifras: aCifras(p.suma) })),
  }));
  const proveedores: GrupoProveedor[] = [...porProveedor.values()]
    .sort((a, b) => compararProveedores(a.proveedor, b.proveedor))
    .map((p) => ({ proveedor: p.proveedor, cifras: aCifras(p.suma), viajes: [...p.viajes.values()].map((v) => ({ viaje: v.viaje, cifras: aCifras(v.suma) })) }));

  return {
    filas: visibles,
    lineas_en_total: filas.length,
    total: aCifras(total),
    en_viajes: aCifras(enViajes),
    sin_viaje: aCifras(sinViaje),
    por_viaje: viajes,
    por_proveedor: proveedores,
    avisos: avisosDe(visibles),
    columnas: { foto: conFoto, descripcion_modelo: conFicha },
  };
}
