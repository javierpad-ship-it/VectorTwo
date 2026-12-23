import type { Rol } from "@/lib/auth/roles";
import { serieAFechaIso } from "@/lib/arbol/leer-archivo";
import { leerFecha } from "@/lib/tiendas/fechas";
import { MENSAJE_RANGO_FECHA_PAGO, parteSchema, type FilaPagoImportacion } from "./esquemas";
import { etapaDeCompra } from "./etapas";
import {
  claveCompraImportacion,
  esBorradorPropio,
  indiceResoluciones,
  leerFechaCompra,
  proveedorDeFila,
  type CompraExistente,
  type EstadoImportacionCompras,
  type PayloadImportarCompra,
  type ResolucionProveedor,
  type ResultadoPrevisualizacion,
} from "./importar";
import { calcularFormaPago, leerMontoPago, modalidadDeTipos, propuestaConIgv, redondear2, type LineaParaValor } from "./pagos";
import { esPlanner } from "./permisos";
import { claveProveedor } from "./proveedores";
import { FECHA_MIN_PAGO, MAX_PARTES_PAGO, type EtapaCompra, type Moneda, type TipoPago } from "./tipos";
import type {
  AvisoPagosImportacionApi,
  CodigoAvisoPagosImportacion,
  CompraImportacionApi,
  FormaPagoApi,
  FormaPagoImportacionApi,
  PagosCompraImportacionApi,
  PagosImportacionApi,
  ResultadoPagosImportacion,
} from "./tipos-api";

/**
 * La hoja `PAGOS` del importador (ficha 08p, §3.7 y §15; `0067`). PURO y sin I/O: lee las filas, las junta por compra, decide qué se escribe y
 * arma el reporte. La vista previa y la aplicación usan la MISMA evaluación (`evaluarPagosImportacion`) con el estado recién leído; aplicar solo
 * corrige el reporte con lo que respondió la base (`reportePagosAplicado`).
 *
 *  - La compra se busca por `(PROVEEDOR, REFERENCIA)` normalizados, con las mismas resoluciones de proveedor que `COMPRAS`: una compra viva de
 *    Vector2 o una que crea este archivo. Si hay más de una viva, no se elige ninguna (`compra_ambigua`).
 *  - Una fila mala deja TODA la forma de pago de su compra sin escribir (la compra se importa igual, «sin forma de pago»): media forma de pago
 *    sería peor que ninguna. Se decide aquí porque la base, con `CP002` o `CP003`, desharía la compra entera.
 *  - Una compra que ya tiene partes nunca se toca: `pagos_sin_cambios` o `pagos_distintos`, con la misma comparación que la base
 *    (`compra_escribir_pagos_si_faltan`: casilla y partes `(tipo, fecha, monto)` con repeticiones; `PAGADO_EL` cuenta solo donde viene; la nota no).
 *  - `PAGADO_EL` solo de admin, planner o gerente de compras y con la OC emitida (la base lo repite leyendo `perfiles`).
 *  - `MONTO` se lee con la regla del editor (`leerMontoPago`: punto decimal, coma solo de miles) y cada parte pasa por `parteSchema`.
 */

// ─── Lo que va a la base ───

/** Una parte de `p_pagos`. `pagado_el` nulo = sin pagar; quién la marcó lo pone la base (el actor). */
export type PartePayloadImportar = { tipo: TipoPago; fecha: string; monto: number; nota: string | null; pagado_el: string | null };
/** `p_compra` de `importar_compra_con_pagos`. */
export type PayloadImportarCompraConPagos = PayloadImportarCompra & { pagos: PartePayloadImportar[]; pagos_con_igv: boolean };

/** Una forma de pago que se va a escribir. */
export type PlanPagosImportar = {
  clave: string;
  /** `importar`: con las líneas nuevas de la compra (`importar_compra_con_pagos`). `completar`: la compra existe y el archivo no le agrega líneas. */
  via: "importar" | "completar";
  /** `null` = la crea este archivo. */
  compra_id: string | null;
  /** La que se leyó (`p_pagos_revision` de `completar_pagos_compra`). */
  pagos_revision: number;
  con_igv: boolean;
  partes: PartePayloadImportar[];
};

export type EvaluacionPagosImportacion = {
  reporte: PagosImportacionApi;
  /** Una entrada por compra a escribir, en el orden de la hoja. */
  planes: PlanPagosImportar[];
};

export type OpcionesPagosImportacion = {
  usuario: { id: string; rol: Rol };
  carga_inicial: boolean;
  /** Hoy en Lima, `aaaa-mm-dd`. */
  hoy: string;
  resoluciones?: readonly ResolucionProveedor[];
  /** Las filas de `COMPRAS` (ya corregidas): para explicar por qué una compra del archivo no recibe sus pagos. */
  filas_compras?: readonly { proveedor: string; referencia: string }[];
};

/** `Importado de <archivo>`: el motivo del evento `definir_pagos` (y el del cambio de OC). */
export const motivoImportacion = (archivo: string | undefined): string => `Importado de ${archivo?.trim() || "archivo"}`;

export const payloadConPagos = (compra: PayloadImportarCompra, plan: PlanPagosImportar, motivo: string): PayloadImportarCompraConPagos => ({
  ...compra,
  // La carga inicial ya trae el suyo; en el importador normal `importar_compra` no lo lee y el evento de los pagos sí.
  motivo: compra.motivo ?? motivo,
  pagos: plan.partes,
  pagos_con_igv: plan.con_igv,
});

// ─── Lectura de celdas ───

const sinAcentosMayus = (t: string): string => t.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
/** Lo que venía en la celda, corto, para citarlo en un aviso. */
const cita = (t: string): string => `«${t.trim().length > 40 ? `${t.trim().slice(0, 40)}…` : t.trim()}»`;

const TIPOS: Readonly<Record<string, TipoPago>> = { ADELANTO: "adelanto", ANTICIPO: "adelanto", CONTADO: "contado", CREDITO: "credito", CUOTA: "credito" };

/** `TIPO`: ADELANTO o ANTICIPO, CONTADO, CREDITO (o CRÉDITO) o CUOTA. `null` si no es ninguno. */
export const leerTipoPago = (texto: string): TipoPago | null => TIPOS[sinAcentosMayus(texto)] ?? null;

/** `CON_IGV`: SI (o SÍ) o NO; vacío = `null`. */
export function leerConIgv(texto: string): boolean | null | "invalido" {
  const t = sinAcentosMayus(texto);
  if (t === "") return null;
  return t === "SI" ? true : t === "NO" ? false : "invalido";
}

const FORMATO_FECHA = "usa día/mes/año o aaaa-mm-dd";

/**
 * Una fecha de la hoja `PAGOS`. Como `leerFechaCompra`, salvo que un día real de cualquier año (1999, 2160) se devuelve en vez de darse por mal
 * escrito: así lo rechaza el rango, con su mensaje, y no el formato, que está bien.
 */
function leerFechaPago(texto: string): string | null | "invalida" {
  const f = leerFechaCompra(texto);
  if (f !== "invalida") return f;
  const t = texto.trim();
  return /^\d{5}(?:\.0+)?$/.test(t) ? (serieAFechaIso(Number(t)) ?? "invalida") : leerFecha(t);
}

/** La parte de una fila, o todo lo que está mal en ella (en una sola frase por problema). */
export function leerPartePago(f: FilaPagoImportacion, hoy: string): { ok: true; parte: PartePayloadImportar } | { ok: false; errores: string[] } {
  const errores: string[] = [];
  const tipo = leerTipoPago(f.tipo);
  if (tipo === null) errores.push(f.tipo.trim() === "" ? "Falta el TIPO: ADELANTO, CONTADO o CREDITO." : `El TIPO ${cita(f.tipo)} no existe: usa ADELANTO, CONTADO o CREDITO.`);
  const fecha = leerFechaPago(f.fecha);
  if (fecha === null) errores.push("Falta la FECHA probable de pago.");
  else if (fecha === "invalida") errores.push(`La FECHA ${cita(f.fecha)} no es válida: ${FORMATO_FECHA}.`);
  const m = leerMontoPago(f.monto);
  const monto = "error" in m ? null : m.valor;
  if ("error" in m) errores.push(m.error);
  else if (monto === null) errores.push("Falta el MONTO.");
  const pagado = leerFechaPago(f.pagado_el);
  if (pagado === "invalida") errores.push(`El PAGADO_EL ${cita(f.pagado_el)} no es una fecha válida: ${FORMATO_FECHA}.`);
  else if (pagado !== null && pagado > hoy) errores.push("El PAGADO_EL no puede ser una fecha futura.");
  else if (pagado !== null && pagado < FECHA_MIN_PAGO) errores.push(`El PAGADO_EL no puede ser anterior a ${FECHA_MIN_PAGO.slice(0, 4)}.`);

  // Los límites (rango de fecha, monto > 0 y con dos decimales, largo de la nota) son los MISMOS del editor: `parteSchema`, campo por campo.
  const forma = parteSchema.shape;
  // `fecha` ya es un día real: lo único que `parteSchema` le puede objetar es el rango.
  if (fecha !== null && fecha !== "invalida" && !forma.fecha.safeParse(fecha).success) errores.push(MENSAJE_RANGO_FECHA_PAGO);
  let montoFinal: number | null = null;
  if (monto !== null) {
    const r = forma.monto.safeParse(monto);
    if (r.success) montoFinal = r.data;
    else errores.push(r.error.issues[0].message);
  }
  const nota = forma.nota.safeParse(f.nota);
  if (!nota.success) errores.push(nota.error.issues[0].message);

  if (errores.length > 0 || tipo === null || fecha === null || montoFinal === null || !nota.success) return { ok: false, errores };
  return { ok: true, parte: { tipo, fecha, monto: montoFinal, nota: nota.data ?? null, pagado_el: pagado === "invalida" ? null : pagado } };
}

// ─── Comparación con lo guardado (espejo de `compra_escribir_pagos_si_faltan`) ───

type ParteComparable = { tipo: string; fecha: string; monto: number | string; pagado_el: string | null };

function contar(claves: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const k of claves) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}
const claveParte = (p: ParteComparable): string => `${p.tipo}|${p.fecha.slice(0, 10)}|${redondear2(Number(p.monto)).toFixed(2)}`;
const claveConPagado = (p: ParteComparable): string => `${claveParte(p)}|${p.pagado_el?.slice(0, 10) ?? ""}`;

/** ¿La forma de pago del archivo es la que ya está guardada? */
export function mismaFormaDePago(archivo: { con_igv: boolean; partes: readonly ParteComparable[] }, guardada: { con_igv: boolean; partes: readonly ParteComparable[] }): boolean {
  if (archivo.con_igv !== guardada.con_igv) return false;
  const a = contar(archivo.partes.map(claveParte));
  const g = contar(guardada.partes.map(claveParte));
  if (a.size !== g.size || [...a].some(([k, n]) => g.get(k) !== n)) return false;
  const gPagado = contar(guardada.partes.map(claveConPagado));
  return [...contar(archivo.partes.filter((p) => p.pagado_el !== null).map(claveConPagado))].every(([k, n]) => n <= (gPagado.get(k) ?? 0));
}

// ─── Evaluación ───

const formaDeReporte = (f: FormaPagoApi): FormaPagoImportacionApi | null =>
  f.modalidad === null ? null : { modalidad: f.modalidad, partes: f.partes, con_igv: f.con_igv, total: f.total_pagos, valor_para_pagar: f.valor_para_pagar, cuadre: f.cuadre };

const RESULTADOS: readonly ResultadoPagosImportacion[] = ["pagos_definidos", "pagos_completados", "pagos_sin_cambios", "pagos_distintos", "pagos_omitidos"];

function totalesDe(compras: readonly PagosCompraImportacionApi[]): PagosImportacionApi["totales"] {
  const t = Object.fromEntries(RESULTADOS.map((r) => [r, 0])) as PagosImportacionApi["totales"];
  for (const c of compras) t[c.resultado] += 1;
  return t;
}

const textoDistintos = (numero: string): string => `La compra ${numero} ya tiene otra forma de pago: no se cambió. Edítala en el detalle.`;

type FilaLeida = { fila: number; f: FilaPagoImportacion };
type Grupo = { clave: string; proveedor_id: string | null; proveedor: string; referencia: string; filas: FilaLeida[] };

/**
 * Qué hace la hoja `PAGOS` con cada compra. `resultado` es el plan FINAL de `COMPRAS` (ya sin las filas que omiten las columnas de agrupador), para
 * que una compra que no va a crearse no cuente. Orden de las comprobaciones de una compra encontrada: ambigua, filas y modalidad, `PAGADO_EL`,
 * igual a lo guardado, permiso del comprador, distinta de lo guardado y, si no tenía partes, se escribe.
 */
export function evaluarPagosImportacion(
  filas: readonly FilaPagoImportacion[],
  resultado: Pick<ResultadoPrevisualizacion, "compras">,
  estado: Pick<EstadoImportacionCompras, "proveedores" | "compras" | "igv_pct">,
  opciones: OpcionesPagosImportacion,
): EvaluacionPagosImportacion {
  const avisos: AvisoPagosImportacionApi[] = [];
  const compras: PagosCompraImportacionApi[] = [];
  const planes: PlanPagosImportar[] = [];
  const resoluciones = indiceResoluciones(opciones.resoluciones);
  const cache = new Map<string, { id: string | null; nombre: string }>();
  const proveedorDe = (nombre: string): { id: string | null; nombre: string } => {
    const k = claveProveedor(nombre);
    const previo = cache.get(k);
    if (previo) return previo;
    const p = proveedorDeFila(nombre, estado.proveedores, resoluciones).proveedor;
    const nuevo = { id: p?.id ?? null, nombre: p?.nombre ?? nombre.trim() };
    cache.set(k, nuevo);
    return nuevo;
  };

  const grupos = new Map<string, Grupo>();
  let conDatos = 0;
  filas.forEach((f, i) => {
    if (Object.values(f).every((v) => v.trim() === "")) return;
    conDatos += 1;
    const fila = i + 1;
    const falta = [f.proveedor.trim() === "" ? "PROVEEDOR" : null, f.referencia.trim() === "" ? "REFERENCIA" : null].filter((x) => x !== null);
    if (falta.length > 0) {
      avisos.push({ fila, codigo: "pago_invalido", texto: `Falta ${falta.join(" y ")}: no se sabe de qué compra es este pago.`, proveedor: f.proveedor.trim(), referencia: f.referencia.trim() });
      return;
    }
    const p = proveedorDe(f.proveedor);
    const clave = claveCompraImportacion({ proveedor: p.nombre, referencia: f.referencia });
    const g = grupos.get(clave);
    if (g) g.filas.push({ fila, f });
    else grupos.set(clave, { clave, proveedor_id: p.id, proveedor: p.nombre, referencia: f.referencia.trim(), filas: [{ fila, f }] });
  });
  if (grupos.size === 0) return { reporte: { filas: conDatos, totales: totalesDe([]), compras, avisos }, planes };

  // Compras de Vector2 por la misma clave (las canceladas aparte: solo para explicar por qué no reciben pagos).
  const nombrePorId = new Map(estado.proveedores.map((p) => [p.id, p.nombre]));
  const vivas = new Map<string, CompraExistente[]>();
  const canceladas = new Map<string, CompraExistente>();
  for (const c of estado.compras) {
    if (c.referencia === null) continue;
    const clave = claveCompraImportacion({ proveedor: nombrePorId.get(c.proveedor_id) ?? c.proveedor_id, referencia: c.referencia });
    if (c.estado === "cancelada") canceladas.set(clave, c);
    else vivas.set(clave, [...(vivas.get(clave) ?? []), c]);
  }
  const planDe = new Map(resultado.compras.map((c) => [c.clave, c]));
  const enCompras = new Set((opciones.filas_compras ?? []).map((f) => claveCompraImportacion({ proveedor: proveedorDe(f.proveedor).nombre, referencia: f.referencia })));

  for (const g of grupos.values()) {
    const avisar = (fila: number, codigo: CodigoAvisoPagosImportacion, texto: string) => avisos.push({ fila, codigo, texto, proveedor: g.proveedor, referencia: g.referencia });
    const primera = g.filas[0].fila;
    const encontradas = vivas.get(g.clave) ?? [];
    const plan = planDe.get(g.clave);

    if (encontradas.length === 0 && !plan) {
      const cancelada = canceladas.get(g.clave);
      const texto =
        g.proveedor_id === null
          ? `El proveedor ${cita(g.proveedor)} no está en Proveedores.`
          : enCompras.has(g.clave)
            ? "Su compra no entra con este archivo: revisa sus filas en la hoja COMPRAS."
            : cancelada
              ? `La compra ${cancelada.numero} está cancelada: no recibe forma de pago.`
              : "No hay ninguna compra con ese proveedor y esa referencia, ni en este archivo ni en Vector2.";
      for (const { fila } of g.filas) avisar(fila, "pago_sin_compra", texto);
      continue;
    }

    const existente = encontradas.length === 1 ? encontradas[0] : null;
    const base = {
      clave: g.clave,
      proveedor: g.proveedor,
      referencia: g.referencia,
      compra: existente ? { id: existente.id, numero: existente.numero } : null,
      moneda: encontradas.length > 1 ? null : (existente?.moneda ?? plan?.moneda ?? null),
      filas: g.filas.map((x) => x.fila),
    };
    const omitir = () => compras.push({ ...base, resultado: "pagos_omitidos", forma_pago: null, con_igv_propuesto: false, partes_pagadas: 0 });

    if (encontradas.length > 1) {
      avisar(primera, "compra_ambigua", `Hay ${encontradas.length} compras con ese proveedor y esa referencia (${encontradas.map((c) => c.numero).sort().join(", ")}): completa la forma de pago en el detalle de la que corresponda.`);
      omitir();
      continue;
    }

    // 1. Filas: cada una con todos sus problemas. `CON_IGV` vale en cualquiera, pero todas las que lo traen dicen lo mismo.
    let hayErrores = false;
    let conIgvArchivo: { valor: boolean; fila: number } | null = null;
    const leidas: { fila: number; parte: PartePayloadImportar }[] = [];
    g.filas.forEach(({ fila, f }, i) => {
      const r = leerPartePago(f, opciones.hoy);
      const errores = r.ok ? [] : [...r.errores];
      const igv = leerConIgv(f.con_igv);
      if (igv === "invalido") errores.push(`CON_IGV ${cita(f.con_igv)} no se entiende: usa SI o NO.`);
      else if (igv !== null) {
        if (conIgvArchivo === null) conIgvArchivo = { valor: igv, fila };
        else if (conIgvArchivo.valor !== igv) errores.push(`CON_IGV dice ${igv ? "SI" : "NO"} y en la fila ${conIgvArchivo.fila} dice ${conIgvArchivo.valor ? "SI" : "NO"}: la compra lleva un solo valor.`);
      }
      if (i === MAX_PARTES_PAGO) errores.push(`Una compra admite hasta ${MAX_PARTES_PAGO} partes de pago y aquí vienen ${g.filas.length}.`);
      if (errores.length > 0) {
        hayErrores = true;
        avisar(fila, "pago_invalido", errores.join(" "));
      }
      if (r.ok) leidas.push({ fila, parte: r.parte });
    });
    if (hayErrores) {
      omitir();
      continue;
    }
    const partes = leidas.map((x) => x.parte);
    if (modalidadDeTipos(partes.map((p) => p.tipo)) === "no_admitida") {
      avisar(primera, "modalidad_no_admitida", "Una compra no puede mezclar contado con crédito: usa adelanto, contado, crédito, adelanto + contado o adelanto + crédito.");
      omitir();
      continue;
    }

    // 2. `PAGADO_EL`: quién y en qué etapa. Una compra nueva solo nace con la OC emitida en la carga inicial.
    const etapa: EtapaCompra = existente ? etapaDeCompra(existente) : opciones.carga_inicial ? "oc_emitida" : "negociacion";
    const pagadas = leidas.filter((x) => x.parte.pagado_el !== null);
    if (pagadas.length > 0 && (!esPlanner(opciones.usuario.rol) || etapa !== "oc_emitida")) {
      const texto = !esPlanner(opciones.usuario.rol)
        ? "No puedes importar pagos ya hechos: lo hacen el administrador, el planner o el gerente de compras."
        : `${existente ? `La compra ${existente.numero}` : "La compra"} no tiene la OC emitida: todavía no puede tener pagos hechos.`;
      for (const { fila } of pagadas) avisar(fila, "pagado_no_admitido", texto);
      omitir();
      continue;
    }

    // 3. La casilla: la del archivo; si no viene, la guardada (compra con partes) o la propuesta por la moneda, como el editor.
    const guardadas = existente?.pagos ?? [];
    const moneda: Moneda = existente?.moneda ?? plan?.moneda ?? "PEN";
    const delArchivo = (conIgvArchivo as { valor: boolean } | null)?.valor ?? null;
    const conIgvPropuesto = delArchivo === null && guardadas.length === 0;
    const conIgv = delArchivo ?? (guardadas.length > 0 ? existente?.pagos_con_igv === true : propuestaConIgv(moneda));
    const lineas: LineaParaValor[] = [...(existente?.lineas_valor ?? []), ...lineasDelPlan(plan)];
    const forma = calcularFormaPago({ partes: partes.map((p, i) => ({ id: String(i), ...p })), con_igv: conIgv, igv_pct: estado.igv_pct ?? null, lineas, etapa, moneda, hoy: opciones.hoy });
    const entrada = { ...base, forma_pago: formaDeReporte(forma), con_igv_propuesto: conIgvPropuesto, partes_pagadas: pagadas.length };

    if (existente && guardadas.length > 0 && mismaFormaDePago({ con_igv: conIgv, partes }, { con_igv: existente.pagos_con_igv === true, partes: guardadas })) {
      compras.push({ ...entrada, resultado: "pagos_sin_cambios" });
      continue;
    }
    if (existente && !esPlanner(opciones.usuario.rol) && !esBorradorPropio(existente, opciones.usuario.id)) {
      avisar(primera, "pagos_sin_permiso", `La compra ${existente.numero} no es tuya o ya no está en borrador: no puedes completar su forma de pago.`);
      omitir();
      continue;
    }
    if (existente && guardadas.length > 0) {
      avisar(primera, "pagos_distintos", textoDistintos(existente.numero));
      compras.push({ ...entrada, resultado: "pagos_distintos" });
      continue;
    }

    // 4. Se escribe. No cuadrar solo avisa (decisión 572).
    const noCuadra = forma.avisos.find((a) => a.codigo === "pagos_no_cuadran");
    if (noCuadra) avisar(primera, "pagos_no_cuadran", noCuadra.texto);
    compras.push({ ...entrada, resultado: existente ? "pagos_completados" : "pagos_definidos" });
    planes.push({ clave: g.clave, via: plan ? "importar" : "completar", compra_id: existente?.id ?? null, pagos_revision: existente?.pagos_revision ?? 0, con_igv: conIgv, partes });
  }
  avisos.sort((a, b) => a.fila - b.fila);
  return { reporte: { filas: conDatos, totales: totalesDe(compras), compras, avisos }, planes };
}

/** Las líneas que este archivo agrega a la compra, en lo que mira el valor para pagar. */
const lineasDelPlan = (plan: ResultadoPrevisualizacion["compras"][number] | undefined): LineaParaValor[] =>
  (plan?.lineas ?? []).map((l) => ({ activo: true, unidades: l.linea.unidades, unidades_canceladas: 0, costo_unitario: l.linea.costo_unitario }));

/**
 * `forma_pago` de cada compra de `compras_a_crear`: la del archivo si se escribe o ya estaba; la guardada si la compra existente ya tenía otra (o
 * el archivo no trae sus pagos), con el cuadre recalculado con las líneas nuevas; `null` si queda sin forma de pago.
 */
export function formasDePagoDelReporte(
  comprasACrear: readonly CompraImportacionApi[],
  resultado: Pick<ResultadoPrevisualizacion, "compras">,
  estado: Pick<EstadoImportacionCompras, "compras" | "igv_pct">,
  evaluacion: EvaluacionPagosImportacion,
  hoy: string,
): CompraImportacionApi[] {
  const deHoja = new Map(evaluacion.reporte.compras.map((c) => [c.clave, c]));
  const planDe = new Map(resultado.compras.map((c) => [c.clave, c]));
  const porId = new Map(estado.compras.map((c) => [c.id, c]));
  return comprasACrear.map((c) => {
    const h = deHoja.get(c.clave);
    if (h && (h.resultado === "pagos_definidos" || h.resultado === "pagos_completados")) return { ...c, forma_pago: h.forma_pago };
    const existente = c.existente ? porId.get(c.existente.compra_id) : undefined;
    if (!existente || (existente.pagos ?? []).length === 0) return { ...c, forma_pago: null };
    const forma = calcularFormaPago({
      partes: (existente.pagos ?? []).map((p, i) => ({ id: String(i), ...p })),
      con_igv: existente.pagos_con_igv === true,
      igv_pct: estado.igv_pct ?? null,
      lineas: [...(existente.lineas_valor ?? []), ...lineasDelPlan(planDe.get(c.clave))],
      etapa: etapaDeCompra(existente),
      moneda: existente.moneda ?? c.moneda,
      hoy,
    });
    return { ...c, forma_pago: formaDeReporte(forma) };
  });
}

// ─── Resultado de aplicar ───

export type ResultadoAplicacionPagos = { clave: string; ok: true; resultado: ResultadoPagosImportacion } | { clave: string; ok: false; texto: string };

export const TEXTO_PAGOS_COMPRA_NO_APLICADA = "La compra no se aplicó, así que su forma de pago tampoco: corrígela y vuelve a importar el archivo.";
export const TEXTO_PAGOS_NO_GUARDADOS = "No pudimos guardar esta forma de pago: vuelve a importar el archivo o complétala en el detalle de la compra.";

/**
 * Los `{ ok: false, motivo }` de `completar_pagos_compra` (`0067`), dichos para quien importa. Los textos de `MENSAJE_ERROR_PAGO` hablan del
 * editor («recarga la compra», «escribe el motivo») y aquí no sirven. El caso habitual es `pagos_cambio`: dos personas aplican el mismo archivo.
 */
const TEXTO_MOTIVO_COMPLETAR: Readonly<Record<string, string>> = {
  pagos_cambio: "Otra persona acaba de guardar la forma de pago de esta compra y no la cambiamos. Vuelve a previsualizar el archivo para ver cómo quedó.",
  compra_cancelada: "La compra se canceló mientras importabas: ya no recibe forma de pago.",
  solo_borrador_propio: "Esta compra ya no es un borrador tuyo, así que no puedes darle forma de pago. Pídeselo a un planner.",
  sin_permiso: "Tu usuario ya no puede cambiar la forma de pago de las compras. Pídeselo a un planner.",
  motivo_requerido: "Esta compra ya tiene la OC emitida y su forma de pago necesita un motivo: complétala en el detalle de la compra.",
  no_encontrada: "Esta compra ya no existe en Vector2: vuelve a previsualizar el archivo.",
  datos_invalidos: "No se entendió si los pagos llevan IGV: escribe SI o NO en CON_IGV y vuelve a importar el archivo.",
};
/** El texto de un motivo de `completar_pagos_compra`; `null` si no es uno de los suyos. */
export const textoMotivoCompletar = (motivo: unknown): string | null => (typeof motivo === "string" && Object.hasOwn(TEXTO_MOTIVO_COMPLETAR, motivo) ? TEXTO_MOTIVO_COMPLETAR[motivo] : null);

const RESULTADO_DE_BASE: Readonly<Record<string, ResultadoPagosImportacion>> = {
  definidos: "pagos_definidos",
  completados: "pagos_completados",
  sin_cambios: "pagos_sin_cambios",
  distintos: "pagos_distintos",
};
/** La clave `pagos` de `importar_compra_con_pagos` y `completar_pagos_compra`; `null` si no se entiende. */
export const resultadoDeBase = (v: unknown): ResultadoPagosImportacion | null => (typeof v === "string" ? (RESULTADO_DE_BASE[v] ?? null) : null);

/**
 * El reporte de `aplicar`: el de la vista previa corregido con lo que respondió la base. Normalmente es el mismo; cambia si entre medio alguien
 * definió los pagos (`pagos_sin_cambios`, `pagos_distintos`) o si no se pudo escribir (`pago_no_aplicado`). Una compra del plan sin respuesta
 * cuenta como no aplicada. `numeros`: las compras creadas o ampliadas por este archivo.
 */
export function reportePagosAplicado(
  evaluacion: EvaluacionPagosImportacion,
  respuestas: readonly ResultadoAplicacionPagos[],
  numeros: ReadonlyMap<string, { id: string; numero: string }>,
): PagosImportacionApi {
  const enPlan = new Set(evaluacion.planes.map((p) => p.clave));
  const porClave = new Map(respuestas.map((r) => [r.clave, r]));
  let avisos = [...evaluacion.reporte.avisos];
  const compras = evaluacion.reporte.compras.map((c): PagosCompraImportacionApi => {
    const compra = c.compra ?? numeros.get(c.clave) ?? null;
    if (!enPlan.has(c.clave)) return { ...c, compra };
    const r = porClave.get(c.clave) ?? { clave: c.clave, ok: false as const, texto: TEXTO_PAGOS_NO_GUARDADOS };
    if (r.ok && r.resultado === c.resultado) return { ...c, compra };
    // Ya no se escribió lo que decía la vista previa: el aviso del cuadre de esa forma de pago tampoco vale.
    avisos = avisos.filter((a) => !(a.codigo === "pagos_no_cuadran" && c.filas.includes(a.fila)));
    const aviso = { fila: c.filas[0], proveedor: c.proveedor, referencia: c.referencia };
    if (!r.ok) {
      avisos.push({ ...aviso, codigo: "pago_no_aplicado", texto: r.texto });
      return { ...c, compra, resultado: "pagos_omitidos", forma_pago: null, con_igv_propuesto: false, partes_pagadas: 0 };
    }
    if (r.resultado === "pagos_distintos") avisos.push({ ...aviso, codigo: "pagos_distintos", texto: textoDistintos(compra?.numero ?? "") });
    return { ...c, compra, resultado: r.resultado };
  });
  avisos.sort((a, b) => a.fila - b.fila);
  return { filas: evaluacion.reporte.filas, totales: totalesDe(compras), compras, avisos };
}
