import { describe, expect, it } from "vitest";
import { cambioVsFotoPorAnio } from "@/lib/flujo/origen";
import type { FilaCerradaFlujo } from "@/lib/flujo/filas";
import { agregarProyeccion, compararAgregados, type ArbolComparar, type FilaParaComparar } from "@/lib/proyeccion/comparar";
import { conteosResumen, type FilaParaResumen } from "@/lib/proyeccion/resumen";
import { vigenteDe } from "@/lib/proyeccion/tipos";
import { cambiosDesdeFoto, totalesDeResumen } from "@/lib/proyeccion/viva-reglas";

/**
 * PRO-07 / XLS-07: el «cambio desde la foto» por año sale de tres sitios y los tres tienen que medir lo mismo con las mismas filas:
 *   - la cabecera de Proyección y la lista de Fotos: `resumen.totales[año].total` guardado (`totalesDeResumen` + `cambiosDesdeFoto`), que
 *     `refrescarResumen` rehace con `conteosResumen` tras cada escritura de la app;
 *   - Comparar: la suma de las filas en vivo (`agregarProyeccion` + `compararAgregados`);
 *   - la línea de origen del Flujo: la suma en vivo de `total` de las filas que lee el Flujo (`cambioVsFotoPorAnio`).
 * Las tres suman `coalesce(decidido, propuesto)` de los registros activos de las filas activas, base y tiendas. Si el `resumen` guardado no se rehízo
 * (una edición por fuera de la app), la cabecera y Fotos se quedan con la cifra vieja y Comparar y el Flujo ven la nueva. Cifras inventadas.
 */

const Y = 2030;

type Registro = { anio: number; decidido: number | null; propuesto: number | null; activo: boolean };
type Fila = { clave: string; gml_id: string; agrupacion_marca_id: string; tienda_id: string | null; activo: boolean; registros: Registro[] };

const fila = (clave: string, tienda_id: string | null, registros: Registro[], activo = true): Fila => ({ clave, gml_id: `gml-${clave}`, agrupacion_marca_id: "am-1", tienda_id, activo, registros });
const reg = (anio: number, decidido: number | null, propuesto: number | null, activo = true): Registro => ({ anio, decidido, propuesto, activo });

/** Lo que guarda `refrescarResumen` (filas activas, registros activos, `vigente = decidido ?? propuesto`), envuelto como el jsonb `resumen`. */
function resumenGuardado(filas: readonly Fila[]): unknown {
  const paraResumen: FilaParaResumen[] = filas
    .filter((f) => f.activo)
    .map((f) => ({
      clave: f.clave,
      tienda_id: f.tienda_id,
      registros: f.registros
        .filter((r) => r.activo)
        .map((r) => ({ anio: r.anio, bloque: "mismas" as const, subbloque: null, vigente: vigenteDe(r.decidido, r.propuesto), decidido: r.decidido, avisos: [] })),
    }));
  return { totales: conteosResumen(paraResumen, Y).totales };
}

/** Lo que lee Comparar. */
const paraComparar = (filas: readonly Fila[]): FilaParaComparar[] =>
  filas.map((f) => ({
    clave: f.clave,
    gml_id: f.gml_id,
    equivalencia_id: null,
    agrupacion_marca_id: f.agrupacion_marca_id,
    tienda_id: f.tienda_id,
    activo: f.activo,
    proyeccion_fila_anios: f.registros.map((r) => ({ ...r, meses: null })),
  }));

/** Lo que lee el Flujo (`armarFilasCerradas`: filas activas, registros activos, `total = vigente`). */
const paraFlujo = (filas: readonly Fila[]): FilaCerradaFlujo[] =>
  filas
    .filter((f) => f.activo)
    .flatMap((f) =>
      f.registros
        .filter((r) => r.activo)
        .map((r) => ({ gml_id: f.gml_id, equivalencia_id: null, agrupacion_marca_id: f.agrupacion_marca_id, tienda_id: f.tienda_id, anio: r.anio, total: vigenteDe(r.decidido, r.propuesto) ?? 0, meses: null }))
    );

const ARBOL_VACIO: ArbolComparar = { generos: new Map(), mundos: new Map(), gml: new Map(), equivalencias: new Map(), agrupaciones: new Map(), tiendas: new Map() };

const deltaComparar = (foto: readonly Fila[], viva: readonly Fila[], anio: number): number =>
  Math.round(
    compararAgregados({ a: agregarProyeccion(paraComparar(foto)), b: agregarProyeccion(paraComparar(viva)), anio, nivel: "total", filtro: {}, soloCambios: false, arbol: ARBOL_VACIO }).totales
      .delta_u
  );

const deltaCabecera = (resumenViva: unknown, resumenFoto: unknown) => cambiosDesdeFoto(totalesDeResumen(resumenViva), totalesDeResumen(resumenFoto));

const FOTO: Fila[] = [
  fila("a", null, [reg(Y, 1000, 900), reg(Y + 1, null, 1100)]),
  fila("b", null, [reg(Y, null, 400), reg(Y + 1, 450, 430)]),
  fila("t", "tienda-1", [reg(Y, 30, null), reg(Y + 1, null, 35)]),
  fila("inactiva", null, [reg(Y, 999, 999), reg(Y + 1, 999, 999)], false),
  fila("reg-inactivo", null, [reg(Y, 777, 777, false), reg(Y + 1, 50, 50)]),
];

/** La viva después de decisiones hechas en la app: «b» 2030 decidido (400 → 520) y la tienda 2031 decidida (35 → 40). */
const VIVA: Fila[] = [
  FOTO[0],
  fila("b", null, [reg(Y, 520, 400), reg(Y + 1, 450, 430)]),
  fila("t", "tienda-1", [reg(Y, 30, null), reg(Y + 1, 40, 35)]),
  FOTO[3],
  FOTO[4],
];

describe("cambio desde la foto: cabecera y Fotos (resumen), Comparar y Flujo miden lo mismo", () => {
  it("con el resumen al día, las tres cifras coinciden en cada año", () => {
    const cabecera = deltaCabecera(resumenGuardado(VIVA), resumenGuardado(FOTO));
    expect(cabecera).toEqual([
      { anio: Y, delta_u: 120 },
      { anio: Y + 1, delta_u: 5 },
    ]);
    expect(cambioVsFotoPorAnio(paraFlujo(VIVA), paraFlujo(FOTO))).toEqual(cabecera);
    for (const { anio, delta_u } of cabecera) expect(deltaComparar(FOTO, VIVA, anio)).toBe(delta_u);
  });

  it("los totales por año también coinciden (la cifra de la lista de Fotos y el total de Comparar)", () => {
    const resumen = totalesDeResumen(resumenGuardado(FOTO));
    const comparar = compararAgregados({ a: agregarProyeccion(paraComparar(FOTO)), b: agregarProyeccion(paraComparar(FOTO)), anio: Y, nivel: "total", filtro: {}, soloCambios: false, arbol: ARBOL_VACIO });
    expect(resumen.get(Y)).toBe(1430);
    expect(comparar.totales.total_a).toBe(1430);
    expect(resumen.get(Y + 1)).toBe(1635);
  });

  it("una edición de filas sin rehacer el resumen desalinea solo la cabecera y Fotos, solo en el año editado", () => {
    const resumenAntes = resumenGuardado(VIVA);
    // Edición por fuera de la app (sin `refrescarResumen`): «a» 2030 pasa a decidido = vendido + 2 × nov (inventado: 1000 → 1060).
    const editada: Fila[] = [fila("a", null, [reg(Y, 1060, 900), reg(Y + 1, null, 1100)]), ...VIVA.slice(1)];

    const cabeceraVieja = deltaCabecera(resumenAntes, resumenGuardado(FOTO));
    const flujo = cambioVsFotoPorAnio(paraFlujo(editada), paraFlujo(FOTO));
    expect(cabeceraVieja.find((c) => c.anio === Y)?.delta_u).toBe(120);
    expect(flujo.find((c) => c.anio === Y)?.delta_u).toBe(180);
    expect(deltaComparar(FOTO, editada, Y)).toBe(180);
    // El año que no se tocó coincide en todas.
    expect(cabeceraVieja.find((c) => c.anio === Y + 1)?.delta_u).toBe(5);
    expect(flujo.find((c) => c.anio === Y + 1)?.delta_u).toBe(5);

    // Rehacer el resumen desde las filas (lo que hace `refrescarResumen`) las vuelve a alinear.
    expect(deltaCabecera(resumenGuardado(editada), resumenGuardado(FOTO))).toEqual(flujo);
  });
});
