import { estado as base, reiniciarRegistro, sembrar, type Fila } from "./proyeccion.fake-db";
import { estadoRol, reiniciar } from "./direccion.fake-db";
import { relojDePrueba } from "./direccion.soporte";
import {
  AM_A,
  AM_B,
  G_HOMBRE,
  G_MUJER,
  G_NINO,
  L1_HU,
  L1_MU,
  L2_HU,
  L2_MU,
  LN_ABRIGO,
  LN_DENIM,
  LN_POLO,
  MARCA_W,
  MARCA_X,
  MARCA_X2,
  MARCA_Z,
  M_FORMAL,
  M_URBANO,
  P_EN_TRABAJO,
  TIENDAS,
  reiniciarNino,
  sembrarCaso,
  sembrarProyeccion,
} from "./direccion.fixture";

/**
 * REND 1 (§6.1, P0): el escenario de la base falsa del tablero de dirección para las respuestas de referencia de `GET /api/direccion/{bloqueos,
 * tablero,opciones,estado}`. Es el caso de §6.1 de la ficha 14 más los maestros DE VERDAD (los que `leerMaestros` y `leerNinoDeHoy` leen, sin
 * simularlos) y una viva en trabajo para `bloqueos` con la salud. Sintético.
 */

const id = (prefijo: string, n: number) => `${prefijo}-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const AG_INV = id("b1000000", 1);
export const AG_VER = id("b1000000", 2);
export const AG_TODO = id("b1000000", 3);
export const AHORA_DIRECCION = new Date("2026-11-10T15:00:00.000Z");

export function sembrarMaestrosDireccion(): void {
  sembrar("generos", [
    { id: G_HOMBRE, codigo: "H", nombre: "HOMBRE", orden: 1, activo: true },
    { id: G_MUJER, codigo: "M", nombre: "MUJER", orden: 2, activo: true },
    { id: G_NINO, codigo: "N", nombre: "NIÑO", orden: 3, activo: true },
  ]);
  sembrar("mundos", [
    { id: M_URBANO, codigo: "U", nombre: "URBANO", orden: 1, activo: true },
    { id: M_FORMAL, codigo: "F", nombre: "FORMAL", orden: 2, activo: true },
  ]);
  sembrar("lineas", [
    { id: LN_DENIM, codigo: "D", nombre: "DENIM", temporada: "todo_el_ano", activo: true },
    { id: LN_ABRIGO, codigo: "A", nombre: "ABRIGO", temporada: "invierno", activo: true },
    { id: LN_POLO, codigo: "P", nombre: "POLO", temporada: "verano", activo: true },
  ]);
  sembrar("genero_mundo_linea", [
    { id: L1_HU, genero_id: G_HOMBRE, mundo_id: M_URBANO, linea_id: LN_DENIM, nivel_planificacion: "GML", activo: true },
    { id: L2_HU, genero_id: G_HOMBRE, mundo_id: M_URBANO, linea_id: LN_ABRIGO, nivel_planificacion: "GML", activo: true },
    { id: L1_MU, genero_id: G_MUJER, mundo_id: M_URBANO, linea_id: LN_DENIM, nivel_planificacion: "GML", activo: true },
    { id: L2_MU, genero_id: G_MUJER, mundo_id: M_URBANO, linea_id: LN_POLO, nivel_planificacion: "GML", activo: true },
  ]);
  sembrar("agrupaciones_estacionalidad", [
    { id: AG_INV, codigo: "INV", nombre: "Invierno", temporada: "invierno", orden: 1, activo: true },
    { id: AG_VER, codigo: "VER", nombre: "Verano", temporada: "verano", orden: 2, activo: true },
    { id: AG_TODO, codigo: "TOD", nombre: "Todo el año", temporada: "todo_el_ano", orden: 3, activo: true },
  ]);
  const equivalencias: Fila[] = [];
  [L1_HU, L2_HU, L1_MU, L2_MU].forEach((nodo, i) => {
    for (let n = 1; n <= 6; n++) equivalencias.push({ id: id("b2000000", i * 10 + n), codigo: `E${i}${n}`, nombre: `Equivalencia ${i}-${n}`, genero_mundo_linea_id: nodo, agrupacion_estacionalidad_id: [AG_INV, AG_VER, AG_TODO, null][(i + n) % 4], es_generica: false, activo: n !== 6 });
  });
  sembrar("equivalencias", equivalencias);
  sembrar("agrupaciones_marca", [
    { id: AM_A, codigo: "A", nombre: "AM-A", orden: 1, activo: true },
    { id: AM_B, codigo: "B", nombre: "AM-B", orden: 2, activo: true },
  ]);
  sembrar("marcas", [
    { id: MARCA_X, codigo: "X", nombre: "Marca X", agrupacion_marca_id: AM_A, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCA_X2, codigo: "X2", nombre: "Marca X2", agrupacion_marca_id: AM_A, conjunto_marca_id: MARCA_X, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCA_W, codigo: "W", nombre: "Marca W", agrupacion_marca_id: AM_A, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCA_Z, codigo: "Z", nombre: "Marca Z", agrupacion_marca_id: AM_B, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
  ]);
  sembrar(
    "tiendas",
    TIENDAS.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre, tipo: t.tipo === "Tienda" ? "Tienda" : "Centro de Distribución", activo: true, fecha_apertura: t.fecha_apertura, fecha_cierre: t.fecha_cierre, zona: null, venta_esperada_promedio: null, tienda_referencia_id: null, razon_social: null }))
  );
  sembrar("periodos_atipicos", [
    { id: id("b3000000", 1), desde: "2023-03-01", hasta: "2023-08-01", alcance: "temporadas", temporadas: ["invierno"], motivo: "nino", descripcion: "Niño sintético", activo: true },
    { id: id("b3000000", 2), desde: "2026-04-01", hasta: "2026-08-01", alcance: "temporadas", temporadas: ["invierno"], motivo: "nino", descripcion: "Niño sintético", activo: true },
  ]);
  sembrar("factores_volumen_atipico", [{ anio: 2026, temporada: "invierno", ratio_calculado: 0.7, ratio_aplicado: 0.7, huella_cargas: "x", huella_composicion: "y", calculado_at: "2026-10-01T15:00:00.000Z", parcial: true }]);
}

/** El caso de §6.1 de la ficha 14, los maestros de verdad y una viva en trabajo (P_EN_TRABAJO) para `bloqueos`. */
export function montarDireccion(rol: "admin" | "planner" = "admin"): void {
  reiniciar();
  reiniciarNino();
  estadoRol.rol = rol;
  estadoRol.perfil = { id: "a0000008-0000-4000-8000-000000000001", email: "admin@example.com", nombre: "Admin A.", activo: true };
  relojDePrueba.hoy = "2026-11-10";
  sembrarCaso();
  sembrarMaestrosDireccion();
  sembrarProyeccion({ id: P_EN_TRABAJO, nombre: "Proyección 2026–2027 viva", estado: "en_trabajo", creada: "2026-11-08T15:00:00.000Z" });
  const viva = (base.tablas.proyecciones ?? []).find((p) => p.id === P_EN_TRABAJO) as Fila;
  Object.assign(viva, { es_viva: true, foto_motivo: null, calculo_incompleto: false });
  sembrar("proyeccion_revision", [{ proyeccion_id: P_EN_TRABAJO, revision: 4, cambiada_at: "2026-11-08T15:00:00.000Z" }]);
  reiniciarRegistro();
}
