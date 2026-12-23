import type { Cifras, CompraProformaApi, FilaProformaApi, FiltrosProforma, Importes, ProformaAgregada, ProformaInternaApi } from "@/lib/proformas/tipos-api";

/**
 * El ejemplo de la ficha 08q §7.1, todo inventado: tres proveedores, dos viajes y cuatro compras vivas (`C-000305` está cancelada, así que no
 * aparece aquí: la ruta nunca la devuelve). `filasProforma()` es lo que responde la API, ya en el orden de §5.3; `agregadaEjemplo()` es lo que
 * debe devolver `agregarProforma(filasProforma(), FILTROS_TODO)`, escrito a mano desde los cuadros de la ficha. Cada función devuelve una copia
 * nueva: una prueba puede cambiarla sin afectar a otra.
 */

const uuid = (grupo: string, n: number) => `${grupo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const HOY = "2026-12-23";

export const VIAJE = { v269901: uuid("8", 1), v269902: uuid("8", 2) };
export const PROVEEDOR = { norte: uuid("5", 1), delta: uuid("5", 2), hilados: uuid("5", 3) };
export const COMPRA = { c301: uuid("4", 301), c302: uuid("4", 302), c303: uuid("4", 303), c304: uuid("4", 304), c305: uuid("4", 305) };
export const LINEA = {
  c301_l1: uuid("3", 30101),
  c301_l2: uuid("3", 30102),
  c302_l1: uuid("3", 30201),
  c303_l1: uuid("3", 30301),
  c303_l2: uuid("3", 30302),
  c304_l1: uuid("3", 30401),
  c305_l1: uuid("3", 30501),
};

export const VIAJES = {
  v269901: { id: VIAJE.v269901, codigo: "269901", nombre: "Viaje de enero" },
  v269902: { id: VIAJE.v269902, codigo: "269902", nombre: "Viaje de febrero" },
} as const;
export const PROVEEDORES = {
  norte: { id: PROVEEDOR.norte, nombre: "Proveedor Norte", pais: "Panamá" },
  delta: { id: PROVEEDOR.delta, nombre: "Textiles Delta Ltd.", pais: "Estados Unidos" },
  hilados: { id: PROVEEDOR.hilados, nombre: "Hilados Andinos SAC", pais: "Perú" },
} as const;

const compra = (id: string, numero: string, resto: Partial<CompraProformaApi> = {}): CompraProformaApi => ({
  id,
  numero,
  numero_oc: null,
  referencia: null,
  fecha_compra: "2026-11-10",
  etapa: "oc_emitida",
  con_oc: true,
  carga_inicial: false,
  ...resto,
});
const C301 = () => compra(COMPRA.c301, "C-000301", { numero_oc: "4601", fecha_compra: "2026-10-05" });
const C302 = () => compra(COMPRA.c302, "C-000302", { fecha_compra: "2026-11-20", carga_inicial: true });
const C303 = () => compra(COMPRA.c303, "C-000303", { fecha_compra: "2026-12-10", etapa: "negociacion", con_oc: false });
const C304 = () => compra(COMPRA.c304, "C-000304", { numero_oc: "4602", fecha_compra: "2026-11-02" });

/**
 * Una línea suelta para armar otros casos (la L1 de `C-000304`, con otro id). Si cambias unidades o costo, cambia también `total`: aquí no se
 * calcula nada.
 */
export const filaProforma = (cambios: Partial<FilaProformaApi> = {}): FilaProformaApi => ({
  linea_id: uuid("3", 99901),
  compra: C304(),
  proveedor: { ...PROVEEDORES.hilados },
  viaje: null,
  foto_url: null,
  tipo: "especifica",
  genero: "HOMBRE",
  mundo: "CASUAL",
  linea: "POLO",
  equivalencia: null,
  agrupacion_marca: "RECONOCIDO",
  marca: "ALFA",
  tallas: "ambas",
  descripcion: null,
  modelo: null,
  moneda: "PEN",
  unidades: 50,
  costo_unitario: 20,
  total: 1000,
  entregas: [{ periodo: "2026-12", unidades: 50 }],
  ...cambios,
});

/** Las 6 líneas del ejemplo, en el orden de §5.3: `269902`, `269901` y «Sin viaje». */
export const filasProforma = (): FilaProformaApi[] => [
  filaProforma({
    linea_id: LINEA.c302_l1,
    compra: C302(),
    proveedor: { ...PROVEEDORES.delta },
    viaje: { ...VIAJES.v269902 },
    genero: "MUJER",
    agrupacion_marca: "PREMIUM",
    marca: "BETA",
    unidades: 200,
    costo_unitario: 44.2,
    total: 8840,
    entregas: [{ periodo: "2027-01", unidades: 200 }],
  }),
  filaProforma({
    linea_id: LINEA.c301_l1,
    compra: C301(),
    proveedor: { ...PROVEEDORES.norte },
    viaje: { ...VIAJES.v269901 },
    mundo: "URBANO",
    linea: "DENIM",
    moneda: "USD",
    unidades: 100,
    costo_unitario: 3.15,
    total: 315,
    entregas: [
      { periodo: "2026-11", unidades: 60 },
      { periodo: "2026-12", unidades: 40 },
    ],
  }),
  // 120 u con 20 canceladas: 100 netas y la llegada sin cantidad (R-8).
  filaProforma({
    linea_id: LINEA.c301_l2,
    compra: C301(),
    proveedor: { ...PROVEEDORES.norte },
    viaje: { ...VIAJES.v269901 },
    mundo: "URBANO",
    moneda: "USD",
    unidades: 100,
    costo_unitario: 3.25,
    total: 325,
    entregas: [{ periodo: "2026-11", unidades: null }],
  }),
  filaProforma({
    linea_id: LINEA.c303_l1,
    compra: C303(),
    proveedor: { ...PROVEEDORES.delta },
    viaje: { ...VIAJES.v269901 },
    genero: "MUJER",
    agrupacion_marca: "PREMIUM",
    marca: "BETA",
    moneda: "USD",
    unidades: 50,
    costo_unitario: 4,
    total: 200,
    entregas: [{ periodo: "2027-02", unidades: 50 }],
  }),
  filaProforma({
    linea_id: LINEA.c303_l2,
    compra: C303(),
    proveedor: { ...PROVEEDORES.delta },
    viaje: { ...VIAJES.v269901 },
    tipo: "barrer_marca",
    genero: null,
    mundo: null,
    linea: null,
    agrupacion_marca: "PREMIUM",
    marca: "BETA",
    moneda: "USD",
    unidades: 30,
    costo_unitario: null,
    total: null,
    entregas: [{ periodo: "2027-02", unidades: 30 }],
  }),
  filaProforma({ linea_id: LINEA.c304_l1 }),
];

export const proformaApi = (): ProformaInternaApi => ({ hoy: HOY, filas: filasProforma() });

export const FILTROS_TODO: FiltrosProforma = { viaje: null, proveedor_id: null, desde: null, hasta: null, q: "", incluir_sin_oc: true };

// ─── Lo que debe dar `agregarProforma(filasProforma(), FILTROS_TODO)` ───

const importe = (USD: number | null, PEN: number | null): Importes => ({ USD, PEN });
const cifras = (compras: number, proveedores: number, lineas: number, unidades: number, imp: Importes, resto: Partial<Cifras> = {}): Cifras => ({
  compras,
  proveedores,
  lineas,
  unidades,
  importe: imp,
  lineas_sin_costo: 0,
  sin_oc: { compras: 0, lineas: 0, unidades: 0, importe: importe(null, null) },
  ...resto,
});
/** Lo que `C-000303` aporta a cualquier bloque que la contenga: 80 u sin OC por US$ 200,00, con una línea sin costo. */
const conC303 = (): Partial<Cifras> => ({ lineas_sin_costo: 1, sin_oc: { compras: 1, lineas: 2, unidades: 80, importe: importe(200, null) } });

export const agregadaEjemplo = (): ProformaAgregada => ({
  filas: filasProforma(),
  lineas_en_total: 6,
  total: cifras(4, 3, 6, 530, importe(840, 9840), conC303()),
  en_viajes: cifras(3, 2, 5, 480, importe(840, 8840), conC303()),
  sin_viaje: cifras(1, 1, 1, 50, importe(null, 1000)),
  por_viaje: [
    {
      viaje: { ...VIAJES.v269902 },
      cifras: cifras(1, 1, 1, 200, importe(null, 8840)),
      proveedores: [{ proveedor: { ...PROVEEDORES.delta }, cifras: cifras(1, 1, 1, 200, importe(null, 8840)) }],
    },
    {
      viaje: { ...VIAJES.v269901 },
      cifras: cifras(2, 2, 4, 280, importe(840, null), conC303()),
      proveedores: [
        { proveedor: { ...PROVEEDORES.norte }, cifras: cifras(1, 1, 2, 200, importe(640, null)) },
        { proveedor: { ...PROVEEDORES.delta }, cifras: cifras(1, 1, 2, 80, importe(200, null), conC303()) },
      ],
    },
    {
      viaje: null,
      cifras: cifras(1, 1, 1, 50, importe(null, 1000)),
      proveedores: [{ proveedor: { ...PROVEEDORES.hilados }, cifras: cifras(1, 1, 1, 50, importe(null, 1000)) }],
    },
  ],
  por_proveedor: [
    {
      proveedor: { ...PROVEEDORES.hilados },
      cifras: cifras(1, 1, 1, 50, importe(null, 1000)),
      viajes: [{ viaje: null, cifras: cifras(1, 1, 1, 50, importe(null, 1000)) }],
    },
    {
      proveedor: { ...PROVEEDORES.norte },
      cifras: cifras(1, 1, 2, 200, importe(640, null)),
      viajes: [{ viaje: { ...VIAJES.v269901 }, cifras: cifras(1, 1, 2, 200, importe(640, null)) }],
    },
    {
      proveedor: { ...PROVEEDORES.delta },
      cifras: cifras(2, 1, 3, 280, importe(200, 8840), conC303()),
      viajes: [
        { viaje: { ...VIAJES.v269902 }, cifras: cifras(1, 1, 1, 200, importe(null, 8840)) },
        { viaje: { ...VIAJES.v269901 }, cifras: cifras(1, 1, 2, 80, importe(200, null), conC303()) },
      ],
    },
  ],
  avisos: { compras_carga_inicial: 1, compras_exterior_en_soles: 1, compras_en_soles_sin_pais: 0 },
  columnas: { foto: false, descripcion_modelo: false },
});
