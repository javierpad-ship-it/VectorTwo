import { claveDeFila } from "@/lib/flujo/filas";
import type { TemporadasConfig } from "@/lib/marcas-barrer/tipos-api";

/**
 * Temporada de las GMLam de Necesidades de compra (ficha 08l2, R30 y R32). PURO: sin E/S ni reloj. Lo usan el servidor (`servicio.ts`, una vez
 * por `FlujoCalculado`) y el navegador (`vista.ts`, el rango de cada línea y el mes calendario de cada columna).
 *
 *   - R30: la temporada sale de la MARCA de la agrupación de estacionalidad (`FilaCerradaApi.temporada`, la que M7 guardó para la fila). Una
 *     GMLam con filas del Flujo de marcas distintas toma la que reúne MÁS DE LA MITAD de su venta proyectada por defecto del horizonte; si
 *     ninguna pasa de la mitad, todo el año (nunca corta compras).
 *   - R32: el rango de Necesidades de una temporada: el mes de inicio de la temporada global (Parámetros del Flujo) y el fin propio de
 *     Necesidades (`fin_verano` / `fin_invierno`).
 */

export const TEMPORADAS_NECESIDADES = ["verano", "invierno", "todo"] as const;
/** La temporada de una GMLam en Necesidades: `todo` = todo el año (la regla de la 08l, sin cambios). */
export type TemporadaNecesidades = (typeof TEMPORADAS_NECESIDADES)[number];
/** Por qué tiene esa temporada (R30). */
export type MotivoTemporada = "marca" | "mayoria" | "sin_mayoria";
/** Porcentaje entero (0–100) de la venta proyectada del horizonte por marca; suma 100. */
export type MezclaTemporada = { verano: number; invierno: number; todo: number };
export type TemporadaGmlam = { temporada: TemporadaNecesidades; motivo: MotivoTemporada; mezcla: MezclaTemporada | null };

/** El rango de meses (1–12) de una línea de temporada: desde el inicio global hasta el fin de Necesidades, ambos incluidos (R32). */
export type RangoTemporadaNecesidad = { inicio: number; fin: number };

/** Módulo 12 con el signo de Excel (el resultado toma el signo del divisor): `mod12(-3) = 9`. JavaScript da `-3 % 12 = -3`. */
export const mod12 = (x: number): number => ((x % 12) + 12) % 12;

/**
 * El promedio de tres meses, siempre ÷ 3 (como R1). Vive aquí para que `calculo.ts` conserve una sola división fuera del IMI (C-4 de la 08l
 * fija las líneas de `calculo.ts` que dividen): la venta baja de R36 la usa.
 */
export const promedio3 = (a: number, b: number, c: number): number => (a + b + c) / 3;

/** La marca de una fila de la proyección: `verano` o `invierno` tal cual; `todo_el_ano`, `null` u otra cosa, todo el año (R30, punto 1). */
export function marcaDe(t: string | null | undefined): TemporadaNecesidades {
  return t === "verano" || t === "invierno" ? t : "todo";
}

/** Una fila del Flujo: lo que usa R30 (`FilaCalculada` lo cumple). */
export type FilaFlujoTemporada = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  proyeccion: { meses: readonly { demanda: number }[] };
};

/** Un registro de la proyección: lo que usa R30 (`FilaCerradaApi` lo cumple). */
export type RegistroTemporada = { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string; temporada: string | null; tienda_id?: string | null };

/** Porcentajes enteros que suman 100: cada uno redondeado y la diferencia la absorbe el mayor. */
function porcentajes(p: Record<TemporadaNecesidades, number>, total: number): MezclaTemporada {
  const x: MezclaTemporada = { verano: Math.round((p.verano * 100) / total), invierno: Math.round((p.invierno * 100) / total), todo: Math.round((p.todo * 100) / total) };
  const mayor = TEMPORADAS_NECESIDADES.reduce((a, t) => (p[t] > p[a] ? t : a), "verano" as TemporadaNecesidades);
  x[mayor] += 100 - (x.verano + x.invierno + x.todo);
  return x;
}

/**
 * R30: la temporada de cada GMLam (`${gml_id}|${agrupacion_marca_id}`).
 *
 *   1. Marca de cada fila del Flujo: la `temporada` de sus registros (misma `claveDeFila`), con preferencia por los de la cadena (`tienda_id`
 *      nulo): las filas de tienda no cambian la marca de su fila. Sin registro (fila sin proyección), todo el año.
 *   2. Peso de cada fila: `Σ max(0, demanda)` de la proyección por defecto del Flujo (no depende de la base pedida).
 *   3. Con peso: la marca con `2 × P_t > P`; única marca con peso → `marca`; si hay otras → `mayoria` con mezcla; ninguna → todo, `sin_mayoria`.
 *   4. Sin peso: la marca de las filas si todas coinciden (`marca`); si no, todo (`sin_mayoria`, sin mezcla).
 */
export function temporadasPorGmlam(filas: readonly FilaFlujoTemporada[], registros: readonly RegistroTemporada[]): Map<string, TemporadaGmlam> {
  const marcaFila = new Map<string, { marca: TemporadaNecesidades; cadena: boolean }>();
  for (const r of registros) {
    const k = claveDeFila(r);
    const cadena = r.tienda_id === null || r.tienda_id === undefined;
    const previo = marcaFila.get(k);
    if (!previo || (cadena && !previo.cadena)) marcaFila.set(k, { marca: marcaDe(r.temporada), cadena });
  }
  const acum = new Map<string, { peso: Record<TemporadaNecesidades, number>; marcas: Set<TemporadaNecesidades> }>();
  for (const f of filas) {
    const clave = `${f.gml_id}|${f.agrupacion_marca_id}`;
    const marca = marcaFila.get(claveDeFila(f))?.marca ?? "todo";
    let peso = 0;
    for (const m of f.proyeccion.meses) if (Number.isFinite(m.demanda) && m.demanda > 0) peso += m.demanda;
    const a = acum.get(clave) ?? { peso: { verano: 0, invierno: 0, todo: 0 }, marcas: new Set<TemporadaNecesidades>() };
    a.peso[marca] += peso;
    a.marcas.add(marca);
    acum.set(clave, a);
  }
  const salida = new Map<string, TemporadaGmlam>();
  for (const [clave, a] of acum) {
    const total = a.peso.verano + a.peso.invierno + a.peso.todo;
    if (total > 0) {
      const conPeso = TEMPORADAS_NECESIDADES.filter((t) => a.peso[t] > 0);
      const ganadora = TEMPORADAS_NECESIDADES.find((t) => 2 * a.peso[t] > total);
      if (ganadora && conPeso.length === 1) salida.set(clave, { temporada: ganadora, motivo: "marca", mezcla: null });
      else if (ganadora) salida.set(clave, { temporada: ganadora, motivo: "mayoria", mezcla: porcentajes(a.peso, total) });
      else salida.set(clave, { temporada: "todo", motivo: "sin_mayoria", mezcla: porcentajes(a.peso, total) });
    } else if (a.marcas.size === 1) salida.set(clave, { temporada: [...a.marcas][0], motivo: "marca", mezcla: null });
    else salida.set(clave, { temporada: "todo", motivo: "sin_mayoria", mezcla: null });
  }
  return salida;
}

/** R32: el rango de Necesidades de una temporada: el inicio global (`temporadas.*.desde_mes`) y el fin propio. */
export function rangoNecesidades(t: "verano" | "invierno", temporadas: TemporadasConfig, fines: { fin_verano: number; fin_invierno: number }): RangoTemporadaNecesidad {
  return { inicio: temporadas[t].desde_mes, fin: t === "verano" ? fines.fin_verano : fines.fin_invierno };
}

/** El mes calendario (1–12) de la columna `t`, con `mes0` el de la columna 0 (R32). */
export const mesDeColumna = (mes0: number, t: number): number => mod12(mes0 - 1 + t) + 1;

/** R32: ¿el mes calendario `mes` está en el rango (inicio y fin incluidos)? */
export const enRango = (mes: number, r: RangoTemporadaNecesidad): boolean => mod12(mes - r.inicio) <= mod12(r.fin - r.inicio);

/** Los meses fuera de temporada de un rango, en orden desde el mes siguiente al fin (vacío si `fin = inicio − 1`). */
export function mesesFuera(r: RangoTemporadaNecesidad): number[] {
  const salida: number[] = [];
  for (let k = 1; k <= 12; k++) {
    const m = mod12(r.fin - 1 + k) + 1;
    if (enRango(m, r)) break;
    salida.push(m);
  }
  return salida;
}
