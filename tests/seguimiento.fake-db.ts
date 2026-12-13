import type { MaestrosDireccion } from "@/lib/direccion/contexto";
import { clienteFalso as clienteDireccion, base, reiniciar as reiniciarDireccion, sembrar, type Fila } from "./direccion.fake-db";
import { medirRpc } from "./proyeccion.fake-db";
import {
  BLOQUES,
  CATALOGO,
  EN_TRABAJO,
  filasSGA,
  hechosSGA,
  LINEA_DE_GML,
  publicadosHasta,
  REF,
  REF_ARCHIVADA,
  TIENDAS,
  TIENDAS_PLAN,
  ventaDe,
  Y,
  type Hecho,
} from "./seguimiento.fixture";

/**
 * Base falsa del seguimiento mensual (ficha 07i, §8). Envuelve la del tablero de dirección (tablas de M7 y `huella_proyeccion` como modelo) y le añade:
 *   - `venta_seguimiento(p)` como MODELO sobre hechos sintéticos (`ventaDe` del fixture: grupo "m" con `tiendas_mismas`, detalle por tienda y mes);
 *   - la tabla `revisiones_seguimiento`, de solo inserción (cualquier `update` o `delete` falla con `23001`, como el trigger), con los `check` de nota
 *     y de ámbito de la 0043;
 *   - las cargas publicadas (`cargas_venta_stock`).
 * Lo que solo SQL garantiza (agregación real, índices, privilegios) lo prueba el humo de `datos`.
 */

export { base, sembrar, type Fila };

export const estadoSeguimiento = {
  hechos: [] as Hecho[],
  llamadas: [] as Record<string, unknown>[],
  /** Si está, cada `venta_seguimiento` espera a esta promesa (para probar el semáforo compartido con M14). */
  esperaVenta: null as null | (() => Promise<void>),
  /** Hace fallar el próximo `venta_seguimiento` con ese error (una vez). */
  falloVenta: null as null | { code: string; message: string },
  /** Lecturas de `revisiones_seguimiento` (para comprobar que nunca se cachean). */
  lecturasRevisiones: 0,
  /** Tablas consultadas con `from` (para comprobar que un rechazo temprano no lee nada). */
  tablasLeidas: [] as string[],
  /** Quita el `linea_id` de ese GML en los maestros (un GML sin línea en el catálogo). */
  sinLineaId: null as string | null,
};

const tabla = (t: string): Fila[] => (base.tablas[t] ??= []);
const err = (code: string, message: string) => ({ code, message, details: null, hint: null });

export function reiniciar(): void {
  reiniciarDireccion();
  estadoSeguimiento.hechos = [];
  estadoSeguimiento.llamadas = [];
  estadoSeguimiento.esperaVenta = null;
  estadoSeguimiento.falloVenta = null;
  estadoSeguimiento.lecturasRevisiones = 0;
  estadoSeguimiento.tablasLeidas = [];
  estadoSeguimiento.sinLineaId = null;
  const previo = base.falloDeEscritura;
  base.falloDeEscritura = (t, modo, carga) => {
    if (t === "revisiones_seguimiento") {
      if (modo !== "insert") return err("23001", "revisiones_seguimiento es un registro inmutable");
      for (const f of Array.isArray(carga) ? carga : [carga]) {
        const nota = typeof f.nota === "string" ? f.nota : null;
        if (f.accion !== "ajustar" && (nota === null || nota.trim().length < 10)) {
          return err("23514", 'new row for relation "revisiones_seguimiento" violates check constraint "revisiones_seguimiento_nota_check"');
        }
        const nulo = (v: unknown) => v === null || v === undefined;
        const okAmbito =
          (f.ambito === "total" && nulo(f.genero_id) && nulo(f.mundo_id) && nulo(f.gml_id)) ||
          (f.ambito === "genero" && !nulo(f.genero_id) && nulo(f.mundo_id) && nulo(f.gml_id)) ||
          (f.ambito === "genero_mundo" && !nulo(f.genero_id) && !nulo(f.mundo_id) && nulo(f.gml_id)) ||
          (f.ambito === "gml" && nulo(f.genero_id) && nulo(f.mundo_id) && !nulo(f.gml_id));
        if (!okAmbito) return err("23514", 'new row for relation "revisiones_seguimiento" violates check constraint "revisiones_seguimiento_ambito_check"');
        if (!/^\d{4}-\d{2}-01$/.test(String(f.hasta_ventana))) return err("23514", 'violates check constraint "revisiones_seguimiento_hasta_ventana_dia_check"');
        // Default de la columna (la base falsa no conoce la tabla).
        f.activo ??= true;
      }
      return null;
    }
    return previo ? previo(t, modo, carga) : null;
  };
}

/** Maestros del caso (lo que `leerMaestros` devolvería), del catálogo y las tiendas del fixture. */
export function maestrosSeguimiento(tiendas = TIENDAS): MaestrosDireccion {
  const generos = [...CATALOGO.genero].map(([id, nombre]) => ({ id, nombre, es_resto: false }));
  const mundos = [...CATALOGO.mundo].map(([id, nombre]) => ({ id, nombre }));
  const nodos = [...CATALOGO.gml].map(([id, n]) => ({ id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: id === estadoSeguimiento.sinLineaId ? "" : (LINEA_DE_GML.get(id) ?? ""), nombre: n.linea, activo: true }));
  const agrupacionesMarca = [...CATALOGO.agrupacionMarca].map(([id, nombre]) => ({ id, nombre }));
  const lista = tiendas.map((t) => ({ ...t, activa: true }));
  return {
    generos,
    mundos,
    nodos,
    agrupacionesMarca,
    unidadesMarca: [],
    tiendas: lista,
    huella: "maestros-seguimiento",
    tablero: {
      tiendas: new Map(lista.map((t) => [t.id, t])),
      generosMatriz: new Set(generos.map((g) => g.id)),
      nombres: {
        genero: CATALOGO.genero,
        mundo: CATALOGO.mundo,
        linea: new Map(nodos.map((n) => [n.id, n.nombre])),
        agrupacionMarca: CATALOGO.agrupacionMarca,
        marca: new Map(),
      },
    },
  };
}

/** Lo que leen las pruebas a través del `vi.mock` de `leerMaestros` (cambiar `tiendas` simula que una tienda cerró). */
export const maestrosDePrueba = { tiendas: TIENDAS };

const parametros = (bloques = BLOQUES) => ({ bloques: { [Y]: bloques }, umbral_avance: 0.3 });

/**
 * Siembra el caso SG-A: la cerrada «Cierre sep 2026» (`REF`, la que usa Compras), una archivada elegible (`REF_ARCHIVADA`, corte agosto), una en trabajo
 * de 2026, las seis filas con su registro de 2026 (más un registro de 2027 y una fila inactiva, que no deben entrar), el registro de tienda de R511 y
 * las cargas publicadas de enero de 2025 a `hasta`.
 */
export function sembrarCaso(o: { hasta?: string; conEnTrabajo?: boolean } = {}): void {
  sembrar("proyecciones", [
    { id: REF, anio_en_curso: Y, nombre: "Cierre sep 2026", estado: "cerrada", hasta_periodo: `${Y}-09-01`, parametros: parametros(), resumen: { version_metodo: 6 }, cerrada_at: "2026-10-05T15:00:00.000Z", cerrada_por_nombre: "Planner P.", created_at: "2026-10-01T15:00:00.000Z", updated_at: "2026-10-05T15:00:00.000Z" },
    { id: REF_ARCHIVADA, anio_en_curso: Y, nombre: "Cierre ago 2026", estado: "archivada", hasta_periodo: `${Y}-08-01`, parametros: parametros(), resumen: { version_metodo: 6 }, cerrada_at: "2026-09-05T15:00:00.000Z", cerrada_por_nombre: "Planner P.", created_at: "2026-09-01T15:00:00.000Z", updated_at: "2026-09-05T15:00:00.000Z" },
    ...(o.conEnTrabajo === false ? [] : [{ id: EN_TRABAJO, anio_en_curso: Y, nombre: "Trabajo dic 2026", estado: "en_trabajo", hasta_periodo: `${Y}-10-01`, parametros: parametros(), created_at: "2026-11-01T15:00:00.000Z", updated_at: "2026-11-20T15:00:00.000Z" }]),
  ]);
  for (const f of filasSGA()) {
    sembrar("proyeccion_filas", [
      { id: f.id, proyeccion_id: REF, clave: f.clave, tienda_id: f.tienda_id, gml_id: f.gml_id, equivalencia_id: null, agrupacion_marca_id: f.agrupacion_marca_id, nivel_proyectado: "GML", temporada: "todo_el_anio", curva: f.curva, factores_mes: null },
    ]);
    const g = f.registro;
    sembrar("proyeccion_fila_anios", [
      { fila_id: f.id, anio: Y, bloque: g.bloque, subbloque: g.subbloque, vendido: g.vendido, propuesto: g.propuesto, decidido: g.decidido, origen: g.decidido === null ? null : "propuesta", metodo: g.metodo, meses: g.meses, origen_meses: g.origen_meses },
      // El de 2027 (otro año: no entra en el seguimiento de 2026).
      { fila_id: f.id, anio: Y + 1, bloque: g.bloque, subbloque: g.subbloque, vendido: 0, propuesto: 9999, decidido: null, origen: null, metodo: "avance", meses: Array.from({ length: 12 }, () => 833), origen_meses: Array.from({ length: 12 }, () => "proyectado") },
    ]);
  }
  // Una fila inactiva con su registro de 2026: no entra.
  sembrar("proyeccion_filas", [{ id: "70000000-0000-4000-8000-000000000099", proyeccion_id: REF, clave: "b|inactiva", tienda_id: null, gml_id: filasSGA()[0].gml_id, equivalencia_id: null, agrupacion_marca_id: filasSGA()[0].agrupacion_marca_id, nivel_proyectado: "GML", temporada: "todo_el_anio", curva: filasSGA()[0].curva, factores_mes: null, activo: false }]);
  sembrar("proyeccion_fila_anios", [{ fila_id: "70000000-0000-4000-8000-000000000099", anio: Y, bloque: "mismas", vendido: 1, propuesto: 5000, decidido: null, origen: null, metodo: "avance", meses: Array.from({ length: 12 }, () => 400), origen_meses: Array.from({ length: 12 }, (_, i) => (i < 9 ? "real" : "proyectado")) }]);
  for (const t of TIENDAS_PLAN) sembrar("proyeccion_tiendas", [{ proyeccion_id: REF, tienda_id: t.tienda_id, anio: Y, bloque: t.bloque, subbloque: t.subbloque, fecha_usada: t.fecha_usada, rampa: t.rampa }]);
  publicar(o.hasta ?? "2026-11");
  estadoSeguimiento.hechos = hechosSGA();
}

/** Publica (o republica con otro id) las cargas de enero de 2025 a `hasta`. `version` cambia los ids (otra huella). */
export function publicar(hasta: string, version = 1): void {
  base.tablas.cargas_venta_stock = [...publicadosHasta(hasta)].sort().map((m) => ({ id: `c-${m}-v${version}`, periodo: `${m}-01`, estado: "publicada" }));
}

/** Republica un mes concreto (otra carga para ese mes: cambia la huella de la ventana si el mes está en ella). */
export function republicar(mes: string): void {
  for (const c of tabla("cargas_venta_stock")) if (String(c.periodo).startsWith(mes)) c.id = `${String(c.id)}-r`;
}

export function clienteFalso() {
  const d = clienteDireccion();
  return {
    from: (t: string) => {
      estadoSeguimiento.tablasLeidas.push(t);
      if (t === "revisiones_seguimiento") estadoSeguimiento.lecturasRevisiones += 1;
      return d.from(t);
    },
    rpc: (nombre: string, args: Record<string, unknown>) => {
      if (nombre !== "venta_seguimiento") return d.rpc(nombre, args);
      const p = (args.p ?? {}) as { gml_ids: string[] | null; tiendas_mismas: string[] | null; por_mes: boolean };
      estadoSeguimiento.llamadas.push(JSON.parse(JSON.stringify(p)));
      const fallo = estadoSeguimiento.falloVenta;
      if (fallo) {
        estadoSeguimiento.falloVenta = null;
        return medirRpc(nombre, Promise.resolve({ data: null, error: err(fallo.code, fallo.message) }));
      }
      const cargas = Object.fromEntries(tabla("cargas_venta_stock").map((c) => [String(c.periodo).slice(0, 7), String(c.id)]));
      const responder = () => ({ data: ventaDe(estadoSeguimiento.hechos, { tiendasMismas: p.tiendas_mismas, gmlIds: p.gml_ids, porMes: p.por_mes, cargas }), error: null });
      const espera = estadoSeguimiento.esperaVenta;
      return medirRpc(nombre, espera ? espera().then(responder) : Promise.resolve(responder()));
    },
  };
}

