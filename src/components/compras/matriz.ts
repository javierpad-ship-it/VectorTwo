import {
  ETIQUETA_SENAL,
  senalDeCaracter,
  type FilaFlujoDetalleApi,
  type MesFlujoApi,
  type SerieFlujoApi,
  type Senal,
  type SubflujoApi,
} from "@/lib/flujo/tipos-api";
import { imi as textoImi, porcentaje, tonoImi, unidades, mesCorto } from "./formato";

/**
 * Modelo de la tabla de flujo mensual de UNA fila (ficha 08 §4.3): meses en columnas y magnitudes en filas, con la historia a la
 * izquierda (venta e ingresos reales del inventario), el mes `k'` en medio y el horizonte a la derecha. Es una función pura de la
 * respuesta de la API: no calcula nada del negocio (VPM, IMI, saldo y exceso vienen hechos); solo los acomoda y marca. El render está
 * en `tabla-matriz.tsx`.
 */

export type TonoCelda = "normal" | "alerta" | "marca" | "exito" | "suave";
export type CeldaMatriz = {
  texto: string;
  tono?: TonoCelda;
  ayuda?: string;
  /** Flecha del IMI fuera de rango (▼ bajo el mínimo, ▲ sobre el máximo) y su lectura para el lector de pantalla (informe de UX, A5). */
  indicador?: { simbolo: "▼" | "▲"; lectura: string };
  /** Celda del renglón «Señal»: se pinta como una franja de color y `texto` queda solo para el lector de pantalla (informe de UX, A4). */
  senal?: Senal;
};
export type ColumnaMatriz = { periodo: string; fase: "historia" | "k" | "horizonte" };
export type FilaMatriz = {
  clave: string;
  etiqueta: string;
  /**
   * Rótulo corto para el celular (UX 5, ficha `ux4-kit-y-accesibilidad.md` §3.8; decisión 446): se ve por debajo de 768 px, donde la columna
   * fija mide 120 px, y el completo queda en el título de la `Ayuda` del rótulo. Toda fila cuyo rótulo pase de `LARGO_ETIQUETA_CORTA` caracteres
   * la lleva, de ese largo como máximo sin contar el nombre de la marca. Sin ella, el rótulo completo se ve en todos los anchos.
   */
  etiquetaCorta?: string;
  ayuda?: string;
  /** Fila principal (más peso visual). */
  fuerte?: boolean;
  /**
   * Punto de color junto al nombre del renglón (rojo: saldo por comprar; azul: exceso). Sustituye a pintar todas sus cifras: el color queda
   * para lo excepcional (stock negativo, entregas vencidas).
   */
  punto?: "alerta" | "marca";
  celdas: CeldaMatriz[];
};

/** Largo máximo de un rótulo sin corta y de cada `etiquetaCorta` (sin contar la marca), §3.8. */
export const LARGO_ETIQUETA_CORTA = 20;

const VACIA: CeldaMatriz = { texto: "" };
const num = (n: number, tono?: TonoCelda): CeldaMatriz => ({ texto: unidades(n), tono });

/** Opciones de cuántos meses de historia (contando `k'`) se muestran a la izquierda. */
export const OPCIONES_HISTORIA = [1, 3, 6, 12] as const;
export type MesesHistoria = (typeof OPCIONES_HISTORIA)[number];

/** Columnas: los `n` últimos meses cerrados (con `k'` al final del bloque) y el horizonte. */
export function columnasDetalle(detalle: Pick<FilaFlujoDetalleApi, "meses" | "historia">, historia: number): ColumnaMatriz[] {
  const k = detalle.meses[0]?.periodo;
  if (!k) return [];
  const anteriores = detalle.historia.filter((h) => h.periodo < k).map((h) => h.periodo);
  // `slice(-0)` devolvería todo: con una sola columna de historia (solo `k'`) no queda ninguna anterior.
  const cuantos = Math.max(0, historia - 1);
  const previos = cuantos === 0 ? [] : anteriores.slice(-cuantos);
  return [
    ...previos.map<ColumnaMatriz>((periodo) => ({ periodo, fase: "historia" })),
    { periodo: k, fase: "k" },
    ...detalle.meses.slice(1).map<ColumnaMatriz>((m) => ({ periodo: m.periodo, fase: "horizonte" })),
  ];
}

/** Columnas de los subflujos y del resto: `k'` y el horizonte (no tienen historia por mes). */
export function columnasDesdeK(meses: readonly Pick<MesFlujoApi, "periodo">[]): ColumnaMatriz[] {
  return meses.map<ColumnaMatriz>((m, i) => ({ periodo: m.periodo, fase: i === 0 ? "k" : "horizonte" }));
}

/** `incluyeSinOc` (08j): el modo de «Incluir compras sin OC» de los totales (`datos.incluye_sin_oc`); ausente = encendido. */
export type ContextoMatriz = { imiMin: number; imiMax: number; incluyeSinOc?: boolean };

/**
 * 08j §5.1: la fila de las compras sin OC según el modo. Encendido, suman (tono normal); apagado, el rótulo y la ayuda de antes, en gris. Una sola
 * fuente para el detalle y los totales.
 */
export function filaPosibles(incluye: boolean): Pick<FilaMatriz, "etiqueta" | "etiquetaCorta" | "ayuda"> & { tono: TonoCelda | undefined } {
  return incluye
    ? {
        etiqueta: "Posibles (sin OC) · suman al stock y al IMI",
        etiquetaCorta: "Posibles (sin OC)",
        ayuda: "Compras antes de la OC que esperan llegar ese mes. Suman al stock, al IMI, al saldo y a la señal, pero no a «En camino». Apaga «Incluir compras sin OC» para ver el flujo solo con OC.",
        tono: undefined,
      }
    : {
        etiqueta: "Llegadas posibles (sin OC) · no suman al stock ni al IMI",
        etiquetaCorta: "Posibles (sin OC)",
        ayuda: "Compras antes de la OC que esperan llegar ese mes: informativas. No entran en el stock, el IMI, el saldo ni «En camino».",
        tono: "suave",
      };
}

/** 08j §5.1: la fila «Ingresos» de los totales. */
export const ETIQUETA_INGRESOS_CON_OC = "Ingresos (con OC)";
export const AYUDA_INGRESOS_CON_OC = "En el último mes publicado, lo que entró según el inventario; después, las entregas programadas de las compras con OC.";

/** Celda del renglón «Señal»: una franja de color por mes (sin la palabra repetida); el texto es para el lector de pantalla. */
const celdaSenal = (s: Senal, k: boolean): CeldaMatriz => (k ? VACIA : { texto: ETIQUETA_SENAL[s].toLowerCase(), senal: s });

/** Celda de IMI con la regla única de Compras (`tonoImi`): rojo y ▼ bajo el mínimo, azul y ▲ sobre el máximo, sin color en rango. */
function celdaImi(valor: number, rango: { min: number; max: number }, fueraDeRango: boolean | undefined, nota?: string): CeldaMatriz {
  const t = tonoImi(valor, rango, fueraDeRango);
  if (t.tono === null) return { texto: textoImi(valor), tono: nota ? "alerta" : undefined, ayuda: nota };
  return { texto: textoImi(valor), tono: t.tono, indicador: { simbolo: t.flecha!, lectura: t.lectura! }, ayuda: nota ?? `IMI ${t.lectura}.` };
}

const ayudaImi = (min: number, max: number) => `En rojo y con ▼ bajo el mínimo (${min}); en azul y con ▲ sobre el máximo (${max}).`;

/** Las filas de la tabla principal de una fila del flujo (la «fila completa», con subflujos incluidos como en §0.9). */
export function filasMatrizDetalle(d: FilaFlujoDetalleApi, columnas: readonly ColumnaMatriz[], ctx: ContextoMatriz): FilaMatriz[] {
  const meses = new Map(d.meses.map((m) => [m.periodo, m]));
  const historia = new Map(d.historia.map((h) => [h.periodo, h]));
  const conc = new Map(d.conciliacion.filter((c) => c.marca_id === null).map((c) => [c.periodo, c]));
  const barrer = new Map(d.al_barrer.map((b) => [b.periodo, b]));
  const horizonte = columnas.filter((c) => c.fase === "horizonte");
  const primerMes = horizonte[0]?.periodo;
  const vencidas = d.entregas.filter((e) => e.vencida).reduce((a, e) => a + e.pendiente, 0);
  const sinCurva = d.avisos.includes("sin_curva");
  const inflado = d.avisos.includes("posible_doble_conteo");
  const nota = inflado ? `Puede estar inflado: ${unidades(d.resumen.posible_doble_conteo)} u por confirmar (posible doble conteo)` : undefined;

  const porColumna = (f: (c: ColumnaMatriz) => CeldaMatriz) => columnas.map(f);
  const filas: FilaMatriz[] = [];

  filas.push({
    clave: "demanda",
    etiqueta: "Venta real / demanda proyectada",
    etiquetaCorta: "Venta / demanda",
    ayuda: "Hasta el último mes publicado, la venta real en unidades; después, la demanda de la proyección cerrada (completa: no se le descuenta nada).",
    fuerte: true,
    celdas: porColumna((c) => {
      if (c.fase === "horizonte") return num(meses.get(c.periodo)?.demanda ?? 0);
      const h = historia.get(c.periodo);
      return h ? num(h.venta) : VACIA;
    }),
  });

  const marcasBarrer = new Map<string, string>();
  for (const b of d.al_barrer) for (const m of b.marcas) marcasBarrer.set(m.marca_id, m.marca);
  for (const [marcaId, marca] of marcasBarrer) {
    const demandaPrimera = meses.get(primerMes ?? "")?.demanda ?? 0;
    const unidadesPrimera = barrer.get(primerMes ?? "")?.marcas.find((m) => m.marca_id === marcaId)?.unidades ?? 0;
    const pct = demandaPrimera > 0 ? ` ${porcentaje(Math.round((unidadesPrimera / demandaPrimera) * 100))}` : "";
    filas.push({
      clave: `barrer-${marcaId}`,
      etiqueta: `de la cual al barrer (${marca}${pct})`,
      etiquetaCorta: `al barrer ${marca}`,
      ayuda: "Parte de la demanda que corresponde a una marca al barrer: informativa, no se resta.",
      celdas: porColumna((c) => (c.fase === "horizonte" ? num(barrer.get(c.periodo)?.marcas.find((m) => m.marca_id === marcaId)?.unidades ?? 0, "suave") : VACIA)),
    });
  }

  filas.push({
    clave: "ingreso_inferido",
    etiqueta: "Ingresos (inventario, meses cerrados)",
    etiquetaCorta: "Ingresos",
    ayuda: "Lo que realmente llegó: stock de fin de mes − stock del mes anterior + venta. Sale del inventario publicado, no de las compras.",
    celdas: porColumna((c) => {
      if (c.fase === "horizonte") return VACIA;
      const h = historia.get(c.periodo);
      return h && h.ingreso_inferido !== null ? num(h.ingreso_inferido) : VACIA;
    }),
  });
  filas.push({
    clave: "recepciones",
    etiqueta: "recepciones registradas",
    etiquetaCorta: "recepciones",
    ayuda: "Ingresos de compras que alguien confirmó en ese mes. La diferencia con el ingreso del inventario es la conciliación.",
    celdas: porColumna((c) => {
      if (c.fase === "horizonte") return VACIA;
      const x = conc.get(c.periodo);
      if (!x) return VACIA;
      if (x.avisos.includes("ingreso_sin_registrar")) return { texto: `${unidades(x.recepciones_registradas)} · ${unidades(x.sin_registrar)} sin registrar`, tono: "alerta", ayuda: `${unidades(x.sin_registrar)} u entraron al inventario sin una recepción registrada.` };
      if (x.avisos.includes("recepcion_sin_respaldo")) return { texto: `${unidades(x.recepciones_registradas)} · ${unidades(x.sin_respaldo)} sin respaldo`, tono: "alerta", ayuda: "Hay recepciones registradas que el inventario de ese mes no muestra." };
      return num(x.recepciones_registradas, "suave");
    }),
  });

  filas.push({
    clave: "entregas",
    etiqueta: "Entregas programadas (con OC)",
    etiquetaCorta: "Entregas",
    ayuda: "Lo que falta recibir de las compras confirmadas, en el mes en que llega, más los ingresos confirmados de meses sin publicar. Una entrega vencida se sigue esperando en el primer mes hasta que alguien confirme su ingreso.",
    celdas: porColumna((c) => {
      if (c.fase !== "horizonte") return VACIA;
      const m = meses.get(c.periodo);
      if (!m) return VACIA;
      if (c.periodo === primerMes && vencidas > 0) return { texto: `${unidades(m.ingresos)} · ${unidades(vencidas)} vencidas ⚠`, tono: "alerta", ayuda: `${unidades(vencidas)} u de entregas vencidas sin confirmar: si ya llegaron, se cuentan dos veces.` };
      return num(m.ingresos);
    }),
  });

  // 08h T3b: lo posible (compras antes de la OC) va en su propia fila. 08j: con «Incluir compras sin OC» suma al stock y al IMI de la columna
  // (tono normal); apagado, en gris y fuera.
  const posibles = new Map((d.posibles_por_mes ?? []).map((p) => [p.periodo, p.unidades]));
  const { tono: tonoPosibles, ...rotuloPosibles } = filaPosibles(d.incluye_sin_oc !== false);
  filas.push({
    clave: "posibles",
    ...rotuloPosibles,
    celdas: porColumna((c) => (c.fase === "horizonte" ? num(posibles.get(c.periodo) ?? 0, tonoPosibles) : VACIA)),
  });

  if (d.subflujos.length > 0) {
    const etiqueta = d.subflujos.map((s) => `${s.marca} ${porcentaje(s.pct_directo)}`).join(", ");
    filas.push({
      clave: "reposicion",
      etiqueta: `Reposición directa esperada (${etiqueta})`,
      etiquetaCorta: "Reposición directa",
      ayuda: "Lo que llega directo del intercompany sin pasar por una compra: el porcentaje directo de la regla × la demanda de la marca. Cuenta como ingreso esperado y el stock de la fila lo incluye.",
      celdas: porColumna((c) => {
        if (c.fase !== "horizonte") return VACIA;
        return num(d.subflujos.reduce((a, s) => a + (s.meses.find((m) => m.periodo === c.periodo)?.reposicion_esperada ?? 0), 0));
      }),
    });
  }

  filas.push({
    clave: "stock",
    etiqueta: "Stock fin de mes (cadena)",
    etiquetaCorta: "Stock fin de mes",
    ayuda: "Tiendas + CD. Proyectado: stock anterior + ingresos con OC + compras sin OC (si se incluyen) + reposición directa − demanda; puede ser negativo (quiebre).",
    fuerte: true,
    celdas: porColumna((c) => {
      if (c.fase === "horizonte") {
        const m = meses.get(c.periodo);
        if (!m) return VACIA;
        const tocado = inflado && primerMes !== undefined && c.periodo > primerMes;
        return { texto: unidades(m.stock_fin), tono: m.stock_fin < 0 || tocado ? "alerta" : undefined, ayuda: tocado ? nota : undefined };
      }
      const h = historia.get(c.periodo);
      return h ? num(h.stock_fin) : VACIA;
    }),
  });

  filas.push({
    clave: "vpm",
    etiqueta: "Venta promedio mensual (12 meses siguientes)",
    etiquetaCorta: "Venta prom. 12 m",
    ayuda: "Promedio de la demanda proyectada de los doce meses siguientes: es el denominador del IMI.",
    celdas: porColumna((c) => {
      const m = meses.get(c.periodo);
      if (c.fase === "historia" || !m || m.vpm === null) return VACIA;
      return { texto: textoImi(m.vpm), ayuda: m.extendido ? "Usa demanda repetida más allá del horizonte." : undefined };
    }),
  });
  filas.push({
    clave: "vpm_real",
    etiqueta: "Venta promedio real (últimos 12 meses)",
    etiquetaCorta: "Venta prom. real",
    ayuda: "Para comparar con el VPM proyectado en el último mes publicado.",
    celdas: porColumna((c) => (c.fase === "k" && d.resumen.vpm_real_k !== null ? { texto: textoImi(d.resumen.vpm_real_k), tono: "suave" } : VACIA)),
  });

  filas.push({
    clave: "imi",
    etiqueta: "IMI sin compras sugeridas (meses)",
    etiquetaCorta: "IMI (meses)",
    ayuda: `Meses de inventario: stock ÷ venta promedio mensual. ${ayudaImi(ctx.imiMin, ctx.imiMax)}`,
    fuerte: true,
    celdas: porColumna((c) => {
      const m = meses.get(c.periodo);
      if (c.fase === "historia" || !m) return VACIA;
      const tocado = inflado && c.fase === "horizonte" && primerMes !== undefined && c.periodo > primerMes;
      if (m.imi === null) return { texto: sinCurva ? "sin curva" : "—", tono: "suave" };
      return celdaImi(m.imi, { min: ctx.imiMin, max: ctx.imiMax }, m.fuera_de_rango, tocado ? nota : undefined);
    }),
  });
  filas.push({
    clave: "saldo",
    etiqueta: "Saldo por comprar (debe llegar)",
    etiquetaCorta: "Saldo por comprar",
    ayuda: "Lo que tiene que llegar en ese mes para cerrarlo con el IMI mínimo, contando lo ya sugerido en meses anteriores.",
    fuerte: true,
    punto: "alerta",
    celdas: porColumna((c) => (c.fase === "horizonte" ? num(meses.get(c.periodo)?.saldo ?? 0, (meses.get(c.periodo)?.saldo ?? 0) > 0 ? undefined : "suave") : VACIA)),
  });
  filas.push({
    clave: "exceso",
    // Con marcas aparte (subflujos), el exceso de la fila es la SUMA del de cada parte (resto + cada marca): una parte puede estar sobre su tope
    // mientras otra está en quiebre, y entonces se ve exceso con el stock de la fila en negativo. El rótulo lo dice para que no parezca un error.
    etiqueta: d.subflujos.length > 0 ? `Exceso (suma de las partes, sobre ${ctx.imiMax} meses)` : `Exceso (sobre ${ctx.imiMax} meses)`,
    etiquetaCorta: "Exceso",
    ayuda:
      d.subflujos.length > 0
        ? "Suma del exceso de cada parte de la fila (el resto y cada marca con reposición directa), cada una sobre su propio tope y con el stock sin sugerencias. No se compensa con la parte en quiebre: puede haber exceso aunque el stock de la fila sea negativo."
        : "Unidades por encima del tope (IMI máximo × venta promedio mensual), con el stock sin sugerencias.",
    punto: "marca",
    celdas: porColumna((c) => (c.fase === "horizonte" ? num(meses.get(c.periodo)?.exceso ?? 0, (meses.get(c.periodo)?.exceso ?? 0) > 0 ? undefined : "suave") : VACIA)),
  });
  // La señal va primera, como una franja bajo el encabezado de cada mes (informe de UX, A4).
  filas.unshift({
    clave: "senal",
    etiqueta: `Señal (IMI fuera de ${ctx.imiMin}–${ctx.imiMax})`,
    etiquetaCorta: "Señal",
    celdas: porColumna((c) => {
      const m = meses.get(c.periodo);
      return c.fase === "horizonte" && m ? celdaSenal(m.senal, false) : VACIA;
    }),
  });
  return filas;
}

/**
 * 08j · La fila «posibles (sin OC)» de un componente (subflujo o resto): solo si alguna columna del horizonte trae `posibles` (con «Incluir
 * compras sin OC» encendido y una compra sin OC de esa parte). Sin ella, el stock del componente no cuadraba con lo que la tabla mostraba.
 * Con el interruptor apagado no sale: esas compras no suman al stock del componente (en la fila completa siguen en gris).
 */
function filaPosiblesComponente(
  meses: ReadonlyMap<string, Pick<MesFlujoApi, "posibles">>,
  columnas: readonly ColumnaMatriz[],
  rotulo: { etiqueta: string; etiquetaCorta: string },
): FilaMatriz[] {
  const de = (c: ColumnaMatriz) => (c.fase === "horizonte" ? (meses.get(c.periodo)?.posibles ?? 0) : 0);
  if (!columnas.some((c) => de(c) > 0)) return [];
  const { ayuda } = filaPosibles(true);
  return [{ clave: "posibles", ...rotulo, ayuda, celdas: columnas.map((c) => (c.fase === "horizonte" ? num(de(c)) : VACIA)) }];
}

/** Filas de un subflujo intercompany (o del resto de la fila): mismas magnitudes, con la reposición directa propia. */
export function filasMatrizSubflujo(s: SubflujoApi, columnas: readonly ColumnaMatriz[]): FilaMatriz[] {
  const meses = new Map(s.meses.map((m) => [m.periodo, m]));
  const f = (c: ColumnaMatriz) => meses.get(c.periodo);
  const hor = (g: (m: SubflujoApi["meses"][number]) => CeldaMatriz) => columnas.map((c) => (c.fase === "horizonte" && f(c) ? g(f(c)!) : VACIA));
  return [
    { clave: "senal", etiqueta: "señal", celdas: hor((m) => celdaSenal(m.senal, false)) },
    { clave: "demanda", etiqueta: `demanda ${s.marca} (${porcentaje(Math.round(s.part * 1000) / 10)})`, etiquetaCorta: `demanda ${s.marca}`, celdas: columnas.map((c) => (f(c) ? num(f(c)!.demanda) : VACIA)) },
    { clave: "reposicion", etiqueta: `reposición directa esperada (${porcentaje(s.pct_directo)})`, etiquetaCorta: "reposición directa", celdas: hor((m) => num(m.reposicion_esperada)) },
    { clave: "entregas", etiqueta: `entregas de ${s.marca} (compras)`, etiquetaCorta: `entregas ${s.marca}`, celdas: hor((m) => num(m.ingresos)) },
    ...filaPosiblesComponente(meses, columnas, { etiqueta: `posibles de ${s.marca} (sin OC)`, etiquetaCorta: `posibles ${s.marca}` }),
    { clave: "stock", etiqueta: `stock ${s.marca}`, celdas: columnas.map((c) => (f(c) ? num(f(c)!.stock_fin, f(c)!.stock_fin < 0 ? "alerta" : undefined) : VACIA)) },
    {
      clave: "imi",
      etiqueta: `IMI ${s.marca} (rango ${s.imi_min}–${s.imi_max})`,
      etiquetaCorta: `IMI ${s.marca}`,
      celdas: columnas.map((c) => {
        const m = f(c);
        if (!m) return VACIA;
        return m.imi === null ? { texto: "—", tono: "suave" as const } : celdaImi(m.imi, { min: s.imi_min, max: s.imi_max }, m.fuera_de_rango);
      }),
    },
    { clave: "saldo", etiqueta: `saldo ${s.marca} (debe llegar)`, etiquetaCorta: `saldo ${s.marca}`, punto: "alerta", celdas: hor((m) => num(m.saldo, m.saldo > 0 ? undefined : "suave")) },
  ];
}

/** El resto de la fila (lo que no es de ninguna marca con subflujo), con el rango general. */
export function filasMatrizResto(meses: readonly MesFlujoApi[], columnas: readonly ColumnaMatriz[], ctx: ContextoMatriz): FilaMatriz[] {
  const idx = new Map(meses.map((m) => [m.periodo, m]));
  const cel = (c: ColumnaMatriz, g: (m: MesFlujoApi) => CeldaMatriz) => {
    const m = idx.get(c.periodo);
    return m ? g(m) : VACIA;
  };
  return [
    { clave: "demanda", etiqueta: "demanda del resto", etiquetaCorta: "demanda resto", celdas: columnas.map((c) => cel(c, (m) => num(m.demanda))) },
    ...filaPosiblesComponente(idx, columnas, { etiqueta: "posibles del resto (sin OC)", etiquetaCorta: "posibles resto" }),
    { clave: "stock", etiqueta: "stock del resto", etiquetaCorta: "stock resto", celdas: columnas.map((c) => cel(c, (m) => num(m.stock_fin, m.stock_fin < 0 ? "alerta" : undefined))) },
    { clave: "imi", etiqueta: `IMI del resto (rango ${ctx.imiMin}–${ctx.imiMax})`, etiquetaCorta: "IMI resto", celdas: columnas.map((c) => cel(c, (m) => (m.imi === null ? { texto: "—", tono: "suave" as const } : celdaImi(m.imi, { min: ctx.imiMin, max: ctx.imiMax }, m.fuera_de_rango)))) },
    { clave: "saldo", etiqueta: "saldo del resto (debe llegar)", etiquetaCorta: "saldo resto", punto: "alerta", celdas: columnas.map((c) => (c.fase === "horizonte" ? cel(c, (m) => num(m.saldo, m.saldo > 0 ? undefined : "suave")) : VACIA)) },
  ];
}

/** Totales de la lista (`FlujoApi.totales`): la serie ya sin las filas sin curva en el IMI. `periodos` = `[k', k'+1 … H]`. */
export function columnasTotales(periodos: readonly string[]): ColumnaMatriz[] {
  return periodos.map<ColumnaMatriz>((periodo, i) => ({ periodo, fase: i === 0 ? "k" : "horizonte" }));
}

export function filasMatrizTotales(s: SerieFlujoApi, columnas: readonly ColumnaMatriz[], ctx: ContextoMatriz): FilaMatriz[] {
  const horizonte = (g: (i: number) => CeldaMatriz) => columnas.map((c, i) => (c.fase === "horizonte" ? g(i) : VACIA));
  const filas: FilaMatriz[] = [
    // La señal va primera, como una franja bajo el encabezado de cada mes (informe de UX, A4).
    { clave: "senal", etiqueta: "Señal", celdas: horizonte((i) => { const sn = senalDeCaracter(s.senal[i] ?? ""); return sn ? celdaSenal(sn, false) : VACIA; }) },
    { clave: "demanda", etiqueta: "Venta real / demanda proyectada", etiquetaCorta: "Venta / demanda", fuerte: true, celdas: columnas.map((_, i) => num(s.demanda[i] ?? 0)) },
    {
      clave: "ingresos",
      etiqueta: ETIQUETA_INGRESOS_CON_OC,
      ayuda: AYUDA_INGRESOS_CON_OC,
      celdas: columnas.map((_, i) => num(s.ingresos[i] ?? 0)),
    },
  ];
  // 08h T3b: solo si hay algo posible. 08j: encendido suma al stock y al IMI (tono normal); apagado, en gris y fuera.
  if (s.posibles && s.posibles.some((v) => v > 0)) {
    const p = s.posibles;
    const { tono, ...rotulo } = filaPosibles(ctx.incluyeSinOc !== false);
    filas.push({ clave: "posibles", ...rotulo, celdas: horizonte((i) => num(p[i] ?? 0, tono)) });
  }
  if (s.reposicion) filas.push({ clave: "reposicion", etiqueta: "Reposición directa esperada", etiquetaCorta: "Reposición directa", celdas: horizonte((i) => num(s.reposicion![i] ?? 0)) });
  filas.push(
    { clave: "stock", etiqueta: "Stock fin de mes (cadena)", etiquetaCorta: "Stock fin de mes", fuerte: true, celdas: columnas.map((_, i) => num(s.stock[i] ?? 0, (s.stock[i] ?? 0) < 0 ? "alerta" : undefined)) },
    {
      clave: "imi",
      etiqueta: "IMI en meses (sin las filas sin curva)",
      etiquetaCorta: "IMI (meses)",
      ayuda: `Meses de inventario del conjunto mostrado. ${ayudaImi(ctx.imiMin, ctx.imiMax)}`,
      celdas: columnas.map((_, i) => {
        const v = s.imi[i];
        if (v === null || v === undefined) return { texto: "—", tono: "suave" as const };
        return celdaImi(v, { min: ctx.imiMin, max: ctx.imiMax }, s.fuera_de_rango[i] === "1");
      }),
    },
    { clave: "saldo", etiqueta: "Saldo por comprar (suma de las filas)", etiquetaCorta: "Saldo por comprar", fuerte: true, punto: "alerta", celdas: horizonte((i) => num(s.saldo[i] ?? 0, (s.saldo[i] ?? 0) > 0 ? undefined : "suave")) },
    {
      clave: "exceso",
      // Como el saldo, es la suma de las filas: el exceso de unas NO se compensa con el quiebre de otras, así que puede haber exceso con el stock del conjunto en negativo.
      etiqueta: `Exceso (suma de las filas, sobre ${ctx.imiMax} meses)`,
      etiquetaCorta: "Exceso",
      ayuda: "Suma del exceso de cada fila sobre su propio tope. No se compensa con las filas en quiebre: puede haber exceso aunque el stock del conjunto sea negativo.",
      punto: "marca",
      celdas: horizonte((i) => num(s.exceso[i] ?? 0, (s.exceso[i] ?? 0) > 0 ? undefined : "suave")),
    },
  );
  return filas;
}

/** Cabecera de columna: `oct-26`. */
export const encabezadoColumna = (c: ColumnaMatriz): string => mesCorto(c.periodo);
