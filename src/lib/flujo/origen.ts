import type { Mes } from "@/lib/compras/tipos";
import { conSellosDeViva, type FuenteCompras } from "@/lib/proyeccion/viva-reglas";
import { claveDeFila, type FilaCerradaFlujo } from "./filas";

/**
 * 07k §3.3 y §4.4: los sellos que el Flujo pone sobre la proyección viva, con lo que ya leyó (sin consultas extra). Puro.
 *   - `cambio_vs_foto_u` de cada fila: Δ de la demanda del horizonte entre la viva y su foto de referencia;
 *   - `sin_decidir` de cada fila: algún registro base de la viva es una propuesta que hoy bloquearía el cierre (`filaBloqueaCierre`);
 *   - la salud barata: meses que no suman, filas sin decidir y corte atrasado.
 */

/** Lo que el sello lee de una fila de la proyección (`FilaCerradaApi` lo cumple; `sin_decidir` y `descuadrada` los pone M7 al armarla). */
export type FilaParaSellos = FilaCerradaFlujo & { sin_decidir?: boolean; descuadrada?: boolean };

const mesDe = (anio: number, i: number): Mes => `${String(anio).padStart(4, "0")}-${String(i + 1).padStart(2, "0")}`;

/** Demanda del horizonte por clave de fila del Flujo (`gml|equivalencia|agrupación`), sumando base y tiendas como `filasFlujo`. */
export function demandaDelHorizontePorClave(filas: readonly FilaCerradaFlujo[], periodos: ReadonlySet<Mes>): Map<string, number> {
  const salida = new Map<string, number>();
  for (const f of filas) {
    const clave = claveDeFila(f);
    let suma = salida.get(clave) ?? 0;
    if (f.meses) {
      for (let i = 0; i < 12; i++) if (periodos.has(mesDe(f.anio, i))) suma += Number(f.meses[i]) || 0;
    }
    salida.set(clave, suma);
  }
  return salida;
}

/** Δ (viva − foto) por clave, redondeado; solo las claves con alguna diferencia. Sin foto, vacío (R6: la viva no cambió desde la referencia). */
export function cambiosVsFotoPorClave(viva: readonly FilaCerradaFlujo[], foto: readonly FilaCerradaFlujo[] | null, periodos: readonly Mes[]): Map<string, number> {
  const salida = new Map<string, number>();
  if (foto === null) return salida;
  const set = new Set(periodos);
  const a = demandaDelHorizontePorClave(viva, set);
  const b = demandaDelHorizontePorClave(foto, set);
  for (const clave of new Set([...a.keys(), ...b.keys()])) {
    const d = Math.round((a.get(clave) ?? 0) - (b.get(clave) ?? 0));
    if (d !== 0) salida.set(clave, d);
  }
  return salida;
}

/** Δ (viva − foto) del total por año (`Σ total` de las filas activas leídas, base y tiendas). */
export function cambioVsFotoPorAnio(viva: readonly FilaCerradaFlujo[], foto: readonly FilaCerradaFlujo[] | null): { anio: number; delta_u: number }[] {
  if (foto === null) return [];
  const suma = (filas: readonly FilaCerradaFlujo[]) => {
    const t = new Map<number, number>();
    for (const f of filas) t.set(f.anio, (t.get(f.anio) ?? 0) + (Number(f.total) || 0));
    return t;
  };
  const a = suma(viva);
  const b = suma(foto);
  return [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y).map((anio) => ({ anio, delta_u: Math.round((a.get(anio) ?? 0) - (b.get(anio) ?? 0)) }));
}

/** Claves del Flujo con algún registro base sin decidir que bloquearía el cierre. Vacío antes del paso (`cerrada_transicion`: `conSellosDeViva`). */
export function clavesSinDecidir(filas: readonly FilaParaSellos[], fuente: FuenteCompras): Set<string> {
  const salida = new Set<string>();
  if (!conSellosDeViva(fuente)) return salida;
  for (const f of filas) if (f.tienda_id === null && f.sin_decidir === true) salida.add(claveDeFila(f));
  return salida;
}

export const SALUD_BARATA_VACIA = { meses_descuadrados: 0, sin_decidir: 0, corte_atrasado: false } as const;

/**
 * §3.3, `salud_barata`: cuántos registros no suman sus meses, cuántas filas base están sin decidir y si `k'` pasó el corte. Todo en cero antes del
 * paso (`cerrada_transicion`: `conSellosDeViva`), como el Flujo de siempre.
 */
export function saludBarata(
  filas: readonly FilaParaSellos[],
  hastaPeriodo: Mes,
  kPrima: Mes | null,
  fuente: FuenteCompras
): { meses_descuadrados: number; sin_decidir: number; corte_atrasado: boolean } {
  if (!conSellosDeViva(fuente)) return { ...SALUD_BARATA_VACIA };
  let descuadrados = 0;
  let sinDecidir = 0;
  for (const f of filas) {
    if (f.descuadrada === true) descuadrados += 1;
    if (f.tienda_id === null && f.sin_decidir === true) sinDecidir += 1;
  }
  return { meses_descuadrados: descuadrados, sin_decidir: sinDecidir, corte_atrasado: kPrima !== null && kPrima > hastaPeriodo.slice(0, 7) };
}
