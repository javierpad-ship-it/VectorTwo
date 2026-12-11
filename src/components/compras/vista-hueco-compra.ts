import { z } from "zod";
import { limitaComprarASusGm, type Rol } from "@/lib/auth/roles";
import { ESTADOS_LLEGADA_POSIBLES, type FilaFlujoDetalleApi, type LlegadaApi, type Senal } from "@/lib/flujo/tipos-api";
import { peorSenal } from "@/lib/flujo/imi";
import type { MarcaFila } from "@/lib/marcas/tipos-api";
import { MAX_ENTREGAS } from "@/lib/compras/tipos";
import { mesCorto, nombreMes, unidades } from "./formato";
import { entregasDeBorrador, lineaVacia, mesPorDefecto, unidadDeMarca, type BorradorLinea, type CatalogoCaptura } from "./vista-captura";
import { enlaceFila } from "./vista-huecos";
import { MAX_VOLVER, RUTA_VOLVER } from "./filtros-compartidos";

/**
 * Recorrido «hueco → compra» (ficha 08i). Lógica PURA, sin React: el contrato de URL de la compra nueva con contexto de hueco (§3.1), el tono
 * del botón «Comprar» (§4.1), la línea propuesta (§4.2), la referencia del hueco leída de `GET /api/flujo/fila` y la estimación de lo que deja
 * la compra que se está armando (§4.3, la fórmula secuencial de `C_m` por componente y sobre todo el horizonte).
 *
 * El contexto viaja SOLO como ayuda de pantalla (decisión 349): no es un permiso, no se guarda y nunca llega al servidor. `POST /api/compras`
 * recibe el cuerpo de siempre y el servidor revalida todo. `volver` se valida contra una lista cerrada de dos rutas internas (Huecos y Flujo
 * mensual) para que no sirva de redirección abierta.
 */

// ─── Contrato de URL (§3.1) ───

/** Solo Huecos (`/compras`) y Flujo mensual (`/compras/flujo`), relativas, sin fragmento ni barra invertida. Viven en `filtros-compartidos.ts` (UX 3). */
export { MAX_VOLVER, RUTA_VOLVER };

const volverSchema = z
  .string()
  .max(MAX_VOLVER)
  .regex(RUTA_VOLVER)
  .refine((v) => !v.includes("//"));

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Cada campo se valida por separado (`safeParse`) y el que falla se descarta solo; sin `hueco_gml` válido no hay contexto. */
export const contextoHuecoSchema = z.object({
  hueco_gml: z.uuid(),
  hueco_agr: z.uuid().optional(),
  hueco_eq: z.uuid().optional(),
  hueco_meses: z.coerce.number().int().min(1).max(24).optional(),
  hueco_saldo: z.coerce.number().int().min(0).max(10_000_000).optional(),
  hueco_mes: z.string().regex(MES).optional(),
  /** 08j: el modo de la pantalla de origen; solo «0» (apagado) viaja. */
  hueco_sin_oc: z.literal("0").optional(),
  volver: volverSchema.optional(),
});

export type ContextoHueco = {
  /** `genero_mundo_linea.id` de la fila. */
  gml: string;
  /** `agrupaciones_marca.id`; `null` = caso B1 (sin saldo que medir). */
  agr: string | null;
  /** `equivalencias.id`, solo si el nodo es GMLE (lo limpia `normalizarContexto`). */
  eq: string | null;
  /** Los `N` meses del saldo con que se vio el hueco. */
  meses: number | null;
  /** El saldo que VIO la persona: solo para avisar «cambió desde que lo viste». */
  saldoVisto: number | null;
  /** El mes de necesidad que vio: solo prellena el mes mientras la fila no llegó (o si falla). */
  mesVisto: string | null;
  /** A dónde lleva «Volver al hueco» (ruta interna validada). */
  volver: string | null;
  /**
   * 08j: el modo de «Incluir compras sin OC» con que se vio el hueco (`hueco_sin_oc=0` = apagado). El recuadro lee la fila con ese modo, así que
   * «cambió desde que lo viste» compara cifras del mismo modo.
   */
  incluyeSinOc: boolean;
};

const CLAVES_HUECO = ["hueco_gml", "hueco_agr", "hueco_eq", "hueco_meses", "hueco_saldo", "hueco_mes", "hueco_sin_oc"] as const;

function campo<S extends z.ZodType>(schema: S, valor: string | null): z.infer<S> | null {
  if (valor === null) return null;
  const r = schema.safeParse(valor);
  return r.success ? (r.data as z.infer<S>) : null;
}

/**
 * Lee el contexto del hueco de la URL. `hueco_gml` ausente o inválido → sin contexto; `invalido = true` si el enlace traía algún `hueco_*`
 * (la pantalla avisa «El enlace del hueco no es válido»). Los demás campos inválidos se descartan sin error.
 */
export function leerContextoHueco(get: (k: string) => string | null): { contexto: ContextoHueco | null; invalido: boolean } {
  const s = contextoHuecoSchema.shape;
  const gml = campo(s.hueco_gml, get("hueco_gml"));
  if (gml === null) return { contexto: null, invalido: CLAVES_HUECO.some((k) => get(k) !== null) };
  return {
    contexto: {
      gml,
      agr: campo(s.hueco_agr, get("hueco_agr")) ?? null,
      eq: campo(s.hueco_eq, get("hueco_eq")) ?? null,
      meses: campo(s.hueco_meses, get("hueco_meses")) ?? null,
      saldoVisto: campo(s.hueco_saldo, get("hueco_saldo")) ?? null,
      mesVisto: campo(s.hueco_mes, get("hueco_mes")) ?? null,
      volver: campo(s.volver, get("volver")) ?? null,
      incluyeSinOc: campo(s.hueco_sin_oc, get("hueco_sin_oc")) !== "0",
    },
    invalido: false,
  };
}

/** El contexto como parámetros de URL (para conservarlo al pasar de `?nueva=1` a `?compra=<id>`). */
export function consultaContextoHueco(c: ContextoHueco): URLSearchParams {
  const q = new URLSearchParams();
  q.set("hueco_gml", c.gml);
  if (c.agr) q.set("hueco_agr", c.agr);
  if (c.eq) q.set("hueco_eq", c.eq);
  if (c.meses !== null) q.set("hueco_meses", String(c.meses));
  if (c.saldoVisto !== null) q.set("hueco_saldo", String(c.saldoVisto));
  if (c.mesVisto) q.set("hueco_mes", c.mesVisto);
  if (!c.incluyeSinOc) q.set("hueco_sin_oc", "0");
  if (c.volver) q.set("volver", c.volver);
  return q;
}

/**
 * El enlace de «Comprar» (contrato reutilizable: lo usan Huecos y el Flujo, y lo usará «Comprar» de Pendientes, 08d P4). Lo que no pasaría la
 * validación (un `volver` fuera de la lista, un saldo fuera de rango) no se escribe. 08j: con `incluyeSinOc: false` (la pantalla de origen con
 * «Incluir compras sin OC» apagado) escribe `hueco_sin_oc=0`; encendido (o sin decirlo), nada.
 */
export function hrefComprar(
  f: { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string },
  op: { meses: number; saldo: number; mes: string | null; volver: string; incluyeSinOc?: boolean },
): string {
  const q = new URLSearchParams({ nueva: "1", hueco_gml: f.gml_id, hueco_agr: f.agrupacion_marca_id });
  if (f.equivalencia_id) q.set("hueco_eq", f.equivalencia_id);
  if (Number.isInteger(op.meses) && op.meses >= 1 && op.meses <= 24) q.set("hueco_meses", String(op.meses));
  const saldo = Math.round(op.saldo);
  if (saldo >= 0 && saldo <= 10_000_000) q.set("hueco_saldo", String(saldo));
  if (op.mes && MES.test(op.mes)) q.set("hueco_mes", op.mes);
  if (op.incluyeSinOc === false) q.set("hueco_sin_oc", "0");
  if (volverSchema.safeParse(op.volver).success) q.set("volver", op.volver);
  return `/compras/registro?${q.toString()}`;
}

/** El contexto con `eq = null` si el nodo es GML o si la equivalencia no es de ese nodo. Con un nodo desconocido, tal cual (decide el servidor). */
export function normalizarContexto(c: ContextoHueco, catalogo: Pick<CatalogoCaptura, "nodos">): ContextoHueco {
  if (c.eq === null) return c;
  const nodo = catalogo.nodos.find((n) => n.nodoId === c.gml);
  if (!nodo) return c;
  if (!nodo.gmle || !nodo.equivalencias.some((e) => e.id === c.eq)) return { ...c, eq: null };
  return c;
}

/**
 * La fila del flujo del contexto (para `GET /api/flujo/fila`), con el modo con que se vio el hueco (08j: `incluye_sin_oc: false` solo apagado);
 * `null` sin agrupación (B1).
 */
export function claveDeContexto(c: ContextoHueco): { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string; incluye_sin_oc?: boolean } | null {
  if (c.agr === null) return null;
  const clave = { gml_id: c.gml, equivalencia_id: c.eq, agrupacion_marca_id: c.agr };
  return c.incluyeSinOc ? clave : { ...clave, incluye_sin_oc: false };
}

/** Destino de «Volver al hueco»: `volver` tal cual; sin él, la fila (`enlaceFila`, con `sin_oc=0` si se vio así); sin agrupación, Huecos. */
export function destinoVolver(c: ContextoHueco): string {
  if (c.volver) return c.volver;
  const clave = claveDeContexto(c);
  if (clave === null) return c.incluyeSinOc ? "/compras" : "/compras?sin_oc=0";
  return enlaceFila(clave, c.incluyeSinOc ? "" : "sin_oc=0");
}

/**
 * El aviso a pintar según si el recorrido del hueco sigue vigente (08i §6 y R-11): el «Volver al hueco» de un aviso (`volver`) solo vale mientras
 * la URL conserva el contexto (`huecoVolver`, el destino vigente). Fuera del recorrido (volver a la lista, abrir otra compra…) se suelta; si sigue,
 * apunta al destino vigente. Devuelve el mismo objeto cuando no hay nada que cambiar (sin renders de más al usarla con `setState`).
 */
export function mensajeEnRecorrido<M extends { volver?: string }>(mensaje: M | null, huecoVolver: string | null): M | null {
  if (!mensaje?.volver) return mensaje;
  if (huecoVolver === null) return { ...mensaje, volver: undefined };
  return mensaje.volver === huecoVolver ? mensaje : { ...mensaje, volver: huecoVolver };
}

// ─── «Comprar» (§4.1) ───

export type TonoComprar = "primario" | "secundario";

/**
 * El botón «Comprar» (decisiones 350 y 356): por defecto se ve SIEMPRE; primario si la señal es falta o quiebre y quien mira no está limitado a
 * sus GM o la fila es suya (`mia`); si no, secundario. Es presentación: el botón no protege nada.
 */
export function botonComprar(rol: Rol, mia: boolean, senal: Senal): { visible: boolean; tono: TonoComprar } {
  const enFalta = senal === "falta" || senal === "quiebre";
  return { visible: true, tono: enFalta && (!limitaComprarASusGm(rol) || mia) ? "primario" : "secundario" };
}

// ─── Línea propuesta (§4.2) ───

/** El mes de llegada propuesto: el mayor entre el mes de necesidad y `mesPorDefecto(fecha)`; sin mes de necesidad, `mesPorDefecto`. */
export function mesPropuesto(mesNecesidad: string | null, fechaCompra: string): string {
  const minimo = mesPorDefecto(fechaCompra);
  if (mesNecesidad === null || !MES.test(mesNecesidad)) return minimo;
  if (minimo === "") return mesNecesidad;
  return mesNecesidad > minimo ? mesNecesidad : minimo;
}

export type CodigoAvisoPropuesta = "nodo_no_vigente" | "sin_agrupacion" | "mes_adelantado";
export type AvisoPropuesta = { codigo: CodigoAvisoPropuesta; texto: string };

/** La agrupación del contexto si existe y está activa. */
export function agrupacionDelHueco(c: ContextoHueco, catalogo: Pick<CatalogoCaptura, "agrupaciones">): { id: string; nombre: string } | null {
  if (c.agr === null) return null;
  const a = catalogo.agrupaciones.find((x) => x.id === c.agr && x.activo);
  return a ? { id: a.id, nombre: a.nombre } : null;
}

/**
 * La línea que se propone desde el hueco (decisión 351), sobre `lineaVacia`: específica, con el GML (y la equivalencia si es GMLE y es suya y
 * está activa), «Marca» elegido y vacío (con la agrupación del hueco ya puesta por si se cambia a «Agrupación»), SIN unidades y con la llegada
 * en el mes de necesidad (el de la fila si ya llegó; si no, el que vio la persona) o en el primero permitido. Nunca un lote.
 */
export function lineaPropuesta(
  contexto: ContextoHueco,
  referencia: Pick<ReferenciaHueco, "mesNecesidad"> | null,
  catalogo: Pick<CatalogoCaptura, "nodos" | "agrupaciones">,
  fechaCompra: string,
): { borrador: BorradorLinea; avisos: AvisoPropuesta[] } {
  const avisos: AvisoPropuesta[] = [];
  const necesidad = referencia ? referencia.mesNecesidad : contexto.mesVisto;
  const mes = mesPropuesto(necesidad, fechaCompra);
  if (necesidad !== null && MES.test(necesidad) && necesidad < mes) {
    avisos.push({ codigo: "mes_adelantado", texto: `El hueco empieza en ${mesCorto(necesidad)}; lo más pronto que se propone es ${mesCorto(mes)}.` });
  }
  const b: BorradorLinea = { ...lineaVacia(mes), tipo: "especifica", quien: "marca", marca: "", unidades: "" };
  const nodo = catalogo.nodos.find((n) => n.nodoId === contexto.gml);
  if (nodo && nodo.vigente) {
    b.genero = nodo.generoId;
    b.mundo = nodo.mundoId;
    b.nodo = nodo.nodoId;
    if (nodo.gmle && contexto.eq && nodo.equivalencias.some((e) => e.id === contexto.eq && e.activa)) b.equivalencia = contexto.eq;
  } else {
    avisos.push({ codigo: "nodo_no_vigente", texto: "Esa línea ya no está vigente en el árbol: elige otra." });
  }
  const agr = agrupacionDelHueco(contexto, catalogo);
  if (agr) b.agrupacion = agr.id;
  else avisos.push({ codigo: "sin_agrupacion", texto: "Elige la marca." });
  return { borrador: b, avisos };
}

/** Las marcas activas para el selector: primero las de la agrupación del hueco (por su unidad de marca, la que cuenta), luego el resto. */
export function opcionesMarcaHueco(activas: readonly MarcaFila[], todas: readonly MarcaFila[], agrupacionId: string | null): { destacadas: MarcaFila[]; otras: MarcaFila[] } {
  if (agrupacionId === null) return { destacadas: [], otras: [...activas] };
  const destacadas: MarcaFila[] = [];
  const otras: MarcaFila[] = [];
  for (const m of activas) (agrupacionDeLaMarca(m.id, todas) === agrupacionId ? destacadas : otras).push(m);
  return { destacadas, otras };
}

/** La agrupación que cuenta para una marca: la de su unidad (la cabeza del conjunto), como en el flujo (`agrupacionDeMarca`). */
export function agrupacionDeLaMarca(marcaId: string, marcas: readonly MarcaFila[]): string | null {
  return unidadDeMarca(marcaId, marcas)?.agrupacion_marca_id ?? null;
}

/**
 * El aviso no bloqueante del formulario si la línea no cuenta para el hueco por su marca o su agrupación: «ALFA es RECONOCIDO: esta línea no
 * cuenta para el hueco de VALOR». `null` si cuenta o si todavía no se eligió.
 */
export function avisoMarcaFueraDelHueco(b: BorradorLinea, catalogo: Pick<CatalogoCaptura, "marcas" | "agrupaciones">, hueco: { id: string; nombre: string } | null): string | null {
  if (hueco === null || b.tipo !== "especifica") return null;
  if (b.quien === "marca") {
    if (b.marca === "") return null;
    const unidad = unidadDeMarca(b.marca, catalogo.marcas);
    if (!unidad || unidad.agrupacion_marca_id === hueco.id) return null;
    const nombre = catalogo.marcas.find((m) => m.id === b.marca)?.nombre ?? unidad.nombre;
    return `${nombre} es ${unidad.agrupacion_marca.nombre}: esta línea no cuenta para el hueco de ${hueco.nombre}.`;
  }
  if (b.agrupacion === "" || b.agrupacion === hueco.id) return null;
  const otra = catalogo.agrupaciones.find((a) => a.id === b.agrupacion)?.nombre ?? "Esa agrupación";
  return `${otra} no es la agrupación del hueco: esta línea no cuenta para el hueco de ${hueco.nombre}.`;
}

/** «Específica · HOMBRE · URBANO · DENIM · marca de VALOR por elegir · llega ene-27 · faltan las unidades» (la tarjeta de la línea propuesta). */
export function resumenPropuesta(b: BorradorLinea, catalogo: Pick<CatalogoCaptura, "nodos">, agrupacion: { nombre: string } | null): string {
  const partes = ["Específica"];
  const nodo = catalogo.nodos.find((n) => n.nodoId === b.nodo);
  if (nodo) {
    partes.push(`${nodo.genero} · ${nodo.mundo} · ${nodo.linea}`);
    const eq = nodo.equivalencias.find((e) => e.id === b.equivalencia);
    if (eq) partes.push(eq.nombre);
  } else partes.push("línea por elegir");
  partes.push(agrupacion ? `marca de ${agrupacion.nombre} por elegir` : "marca por elegir");
  if (b.mes) partes.push(`llega ${mesCorto(b.mes)}`);
  partes.push("faltan las unidades");
  return partes.join(" · ");
}

// ─── Referencia del hueco (§4.3) ───

/** Un componente del saldo: la fila entera, o en una fila con subflujo (M13) cada marca con regla y el resto. */
export type ComponenteHueco = { clave: string; marcaId: string | null; nombre: string; saldos: number[] };

export type ReferenciaHueco = {
  ruta: string;
  agrupacion: string;
  responsable: string | null;
  mia: boolean;
  /** Último mes publicado (`meses[0]`). */
  kPrima: string;
  /** `k'+1 … H`. */
  periodos: string[];
  /** Los meses del tramo (`N`, recortado al horizonte). */
  n: number;
  componentes: ComponenteHueco[];
  conSubflujo: boolean;
  /** El saldo de la fila en cada mes del tramo. */
  porMes: { periodo: string; saldo: number }[];
  /** `Σ meses[1..n].saldo` (ignora `meses[0]`, que es `k'`). */
  saldoTramo: number;
  /** `Σ meses[n+1..H].saldo`. */
  saldoDespues: number;
  /** `resumen.primer_mes_falta` (recorre todo el horizonte). */
  mesNecesidad: string | null;
  /** `peorSenal(meses[1..n].senal)`; `sin_curva` si la fila no tiene curva. */
  senal: Senal;
  /** Sin curva o sin demanda: no se estima el aporte. */
  sinEstimacion: boolean;
  /** `resumen.en_camino`: lo firme en camino, ya descontado del saldo. */
  enCaminoFirme: number;
  /** `posibles_por_mes` recortado al tramo. */
  posiblesTramo: { periodo: string; unidades: number }[];
  posiblesTotalTramo: number;
  /** Las llegadas posibles (compras antes de la OC) de la fila; vacía si `llegadas_ocultas` (decisión 297). */
  posiblesLista: LlegadaApi[];
  posiblesOcultos: boolean;
  /**
   * 08j: el modo con que el servidor calculó la fila (`detalle.incluye_sin_oc`). Encendido, el saldo YA descuenta las compras sin OC: no se
   * simula aparte «con posibles» (`aporteConPosibles` da `null`, contaría dos veces).
   */
  incluyeSinOc: boolean;
};

const desdeK = (meses: readonly { periodo: string; saldo: number }[], kPrima: string, periodos: readonly string[]): number[] => {
  const porPeriodo = new Map<string, number>();
  for (const m of meses) if (m.periodo > kPrima) porPeriodo.set(m.periodo, m.saldo);
  return periodos.map((p) => porPeriodo.get(p) ?? 0);
};

/** La referencia del hueco desde el detalle de la fila (siempre del servidor) y los `n` meses con que se vio. */
export function referenciaHueco(detalle: FilaFlujoDetalleApi, n: number): ReferenciaHueco {
  const kPrima = detalle.meses[0]?.periodo ?? "";
  const horizonte = detalle.meses.slice(1).filter((m) => m.periodo > kPrima);
  const periodos = horizonte.map((m) => m.periodo);
  const tramo = Math.max(0, Math.min(n, periodos.length));
  const saldos = horizonte.map((m) => m.saldo);
  const conSubflujo = detalle.subflujos.length > 0;
  const componentes: ComponenteHueco[] = conSubflujo
    ? [
        ...detalle.subflujos.map((s) => ({ clave: `marca:${s.marca_id}`, marcaId: s.marca_id, nombre: s.marca, saldos: desdeK(s.meses, kPrima, periodos) })),
        { clave: "resto", marcaId: null, nombre: "Resto de la fila", saldos: desdeK(detalle.resto?.meses ?? [], kPrima, periodos) },
      ]
    : [{ clave: "fila", marcaId: null, nombre: "Fila", saldos }];
  const sinCurva = detalle.resumen.senal === "sin_curva" || detalle.avisos.includes("sin_curva");
  const senalTramo = horizonte.slice(0, tramo).map((m) => m.senal);
  const senal: Senal = sinCurva ? "sin_curva" : senalTramo.length === 0 ? "sin_demanda" : peorSenal(senalTramo);
  const posiblesTramo = detalle.posibles_por_mes.filter((p) => p.periodo > kPrima && periodos.indexOf(p.periodo) >= 0 && periodos.indexOf(p.periodo) < tramo);
  const ruta = `${detalle.genero} · ${detalle.mundo} · ${detalle.linea}${detalle.equivalencia ? ` › ${detalle.equivalencia}` : ""}`;
  return {
    ruta,
    agrupacion: detalle.agrupacion_marca,
    responsable: detalle.responsable?.nombre ?? null,
    mia: detalle.mia,
    kPrima,
    periodos,
    n: tramo,
    componentes,
    conSubflujo,
    porMes: horizonte.slice(0, tramo).map((m) => ({ periodo: m.periodo, saldo: m.saldo })),
    saldoTramo: saldos.slice(0, tramo).reduce((a, x) => a + x, 0),
    saldoDespues: saldos.slice(tramo).reduce((a, x) => a + x, 0),
    mesNecesidad: detalle.resumen.primer_mes_falta ?? null,
    senal,
    sinEstimacion: senal === "sin_curva" || senal === "sin_demanda",
    enCaminoFirme: detalle.resumen.en_camino,
    posiblesTramo,
    posiblesTotalTramo: posiblesTramo.reduce((a, p) => a + p.unidades, 0),
    posiblesLista: detalle.llegadas_ocultas ? [] : (detalle.llegadas ?? []).filter((l) => !l.firme && ESTADOS_LLEGADA_POSIBLES.includes(l.estado)),
    posiblesOcultos: detalle.llegadas_ocultas,
    incluyeSinOc: detalle.incluye_sin_oc !== false,
  };
}

/** Las compras sin confirmar de la fila, una por compra (número, proveedor, marcas, meses y unidades), para el recuadro. */
export function posiblesPorCompra(lista: readonly LlegadaApi[]): { compraId: string; numero: string; proveedor: string; marcas: string; meses: string; unidades: number }[] {
  const porCompra = new Map<string, { compraId: string; numero: string; proveedor: string; marcas: Set<string>; meses: Set<string>; unidades: number }>();
  for (const l of lista) {
    const c = porCompra.get(l.compra_id) ?? { compraId: l.compra_id, numero: l.numero, proveedor: l.proveedor, marcas: new Set<string>(), meses: new Set<string>(), unidades: 0 };
    c.marcas.add(l.marca ?? l.agrupacion_marca);
    c.meses.add(l.fecha_llegada);
    c.unidades += l.unidades;
    porCompra.set(l.compra_id, c);
  }
  return [...porCompra.values()].map((c) => ({
    compraId: c.compraId,
    numero: c.numero,
    proveedor: c.proveedor,
    marcas: [...c.marcas].join(", "),
    meses: [...c.meses].sort().map(mesCorto).join(", "),
    unidades: c.unidades,
  }));
}

/** «ene–jun» (o «ene» con un solo mes). */
export function rotuloTramo(r: Pick<ReferenciaHueco, "periodos" | "n">): string {
  if (r.n === 0) return "";
  const primero = r.periodos[0];
  const ultimo = r.periodos[r.n - 1];
  return primero === ultimo ? nombreMes(primero) : `${nombreMes(primero)}–${nombreMes(ultimo)}`;
}

/** «Hace falta desde ene-27», el caso A4 (falta fuera del tramo) o «Sin saldo por comprar en el horizonte». */
export function textoNecesidad(r: Pick<ReferenciaHueco, "mesNecesidad" | "saldoTramo" | "n" | "periodos">): string {
  if (r.mesNecesidad === null) return "Sin saldo por comprar en el horizonte";
  const fuera = r.saldoTramo <= 0 && (r.n === 0 || r.mesNecesidad > r.periodos[r.n - 1]);
  if (fuera) return `Sin saldo por comprar en los próximos ${r.n} meses; hace falta desde ${mesCorto(r.mesNecesidad)}, fuera de ese tramo`;
  return `Hace falta desde ${mesCorto(r.mesNecesidad)}`;
}

/**
 * «Hueco: 1 200 u desde ene-27» (la línea del recuadro plegado en el celular). Con `cambio` (el saldo cambió desde que lo viste, C1) termina en
 * «· cambió», para que se note sin desplegar.
 */
export function textoPlegado(r: ReferenciaHueco, cambio = false): string {
  const fin = cambio ? " · cambió" : "";
  if (r.sinEstimacion) return `Hueco: ${r.senal === "sin_curva" ? "sin curva" : "sin demanda"}${fin}`;
  if (r.saldoTramo > 0 && r.mesNecesidad) return `Hueco: ${unidades(r.saldoTramo)} u desde ${mesCorto(r.mesNecesidad)}${fin}`;
  return `Hueco: sin saldo en ${r.n} meses${fin}`;
}

/** El aviso «cambió desde que lo viste»: `null` si no venía el saldo visto o la diferencia cabe en un redondeo por mes (`n`). */
export function saldoCambio(visto: number | null, fresco: number, n: number): { antes: number; ahora: number } | null {
  if (visto === null) return null;
  return Math.abs(visto - fresco) <= n ? null : { antes: visto, ahora: fresco };
}

// ─── Estimación del aporte (§4.3, decisión 352) ───

/**
 * `C'_m = max(0, C_m − E_{m−1} − A_m)` y `E_m = max(0, E_{m−1} + A_m − C_m)` con `E_0 = 0`: sumar `A` al ingreso solo sube `S*` y baja el saldo
 * de los meses siguientes hasta agotarse (sale de `S*_m = max(obj_m, S*_{m−1} + I_m − D_m)`; `obj_m` no depende de los ingresos). Es exacta:
 * la prueba de invariante R-12 la ata a `proyectarFila`.
 */
export function simularSaldo(saldos: readonly number[], llegadas: readonly number[]): { queda: number[]; sobrante: number; sobrantes: number[] } {
  const queda: number[] = [];
  const sobrantes: number[] = [];
  let e = 0;
  for (let m = 0; m < saldos.length; m++) {
    const c = saldos[m];
    const a = llegadas[m] ?? 0;
    queda.push(Math.max(0, c - e - a));
    e = Math.max(0, e + a - c);
    sobrantes.push(e);
  }
  return { queda, sobrante: e, sobrantes };
}

export type MotivoNoCuenta = "otra_fila" | "lote" | "fuera_horizonte";

export type AporteHueco = {
  /** Unidades de las líneas que cuentan, dentro del horizonte. */
  aporta: number;
  quedaTramo: number;
  desdeTramo: string | null;
  quedaDespues: number;
  desdeDespues: string | null;
  /** El sobrante al cerrar el tramo (lo que baja el saldo de después). */
  sobranteTramo: number;
  /** El sobrante al final del horizonte (`E_H`), sumado sobre componentes. */
  sobrante: number;
  cubreTramo: boolean;
  /** Las líneas que cuentan. */
  lineasQueCuentan: number[];
  lineasQueNoCuentan: { indice: number; motivo: MotivoNoCuenta; texto: string }[];
  /** Líneas con alguna entrega en un mes ya publicado (`≤ k'`): se estiman en `k'+1`, «vencida». */
  lineasVencidas: number[];
  /** Lo que la compra suma a cada componente, por mes del horizonte (para sumar los posibles en `aporteConPosibles`). */
  porComponente: Record<string, number[]>;
};

const indiceMes = (desde: string, mes: string): number => {
  const [a1, m1] = desde.split("-").map(Number);
  const [a2, m2] = mes.split("-").map(Number);
  return a2 * 12 + m2 - (a1 * 12 + m1);
};

function etiquetaLinea(b: BorradorLinea, catalogo: Pick<CatalogoCaptura, "marcas" | "agrupaciones">): string {
  if (b.tipo === "barrer_marca") return `lote al barrer de ${catalogo.marcas.find((m) => m.id === b.marca)?.nombre ?? "una marca"}`;
  if (b.quien === "marca") {
    const m = catalogo.marcas.find((x) => x.id === b.marca);
    const u = unidadDeMarca(b.marca, catalogo.marcas);
    return m ? `${m.nombre} · ${u?.agrupacion_marca.nombre ?? m.agrupacion_marca.nombre}` : "marca por elegir";
  }
  return catalogo.agrupaciones.find((a) => a.id === b.agrupacion)?.nombre ?? "agrupación por elegir";
}

function resumirSimulacion(r: Pick<ReferenciaHueco, "periodos" | "n" | "componentes">, llegadas: Record<string, number[]>) {
  const H = r.periodos.length;
  const quedaPorMes = new Array<number>(H).fill(0);
  let sobrante = 0;
  let sobranteTramo = 0;
  for (const comp of r.componentes) {
    const sim = simularSaldo(comp.saldos, llegadas[comp.clave] ?? []);
    for (let m = 0; m < H; m++) quedaPorMes[m] += sim.queda[m] ?? 0;
    sobrante += sim.sobrante;
    sobranteTramo += r.n > 0 ? (sim.sobrantes[r.n - 1] ?? 0) : 0;
  }
  const primero = (desde: number, hasta: number) => {
    for (let m = desde; m < hasta; m++) if (quedaPorMes[m] > 0) return r.periodos[m];
    return null;
  };
  const quedaTramo = quedaPorMes.slice(0, r.n).reduce((a, x) => a + x, 0);
  return {
    quedaTramo,
    desdeTramo: primero(0, r.n),
    quedaDespues: quedaPorMes.slice(r.n).reduce((a, x) => a + x, 0),
    desdeDespues: primero(r.n, H),
    sobranteTramo,
    sobrante,
    cubreTramo: quedaTramo <= 0,
  };
}

/**
 * Lo que dejaría la compra en el hueco (decisión 352): por componente y sobre todo el horizonte (`k'+1 … H`). Cuentan solo las líneas
 * ESPECÍFICAS de la misma fila (mismo nodo, misma equivalencia si es GMLE y agrupación igual a la del hueco, directa o la de la unidad de la
 * marca), con cualquier destino. Una línea por marca cuya unidad es la de un subflujo va a ese componente; las demás de la fila, al resto. Las
 * entregas con mes `≤ k'` entran en `k'+1` (vencidas); las de después de `H` no cuentan. Los lotes no se estiman (se reparten al confirmar).
 */
export function aporteAlHueco(
  r: Pick<ReferenciaHueco, "kPrima" | "periodos" | "n" | "componentes" | "conSubflujo">,
  lineas: readonly BorradorLinea[],
  contexto: ContextoHueco,
  catalogo: Pick<CatalogoCaptura, "marcas" | "agrupaciones" | "nodos">,
): AporteHueco {
  const H = r.periodos.length;
  const porComponente: Record<string, number[]> = Object.fromEntries(r.componentes.map((c) => [c.clave, new Array<number>(H).fill(0)]));
  const nodoHueco = catalogo.nodos.find((n) => n.nodoId === contexto.gml);
  const noCuentan: AporteHueco["lineasQueNoCuentan"] = [];
  const cuentan: number[] = [];
  const vencidas: number[] = [];
  let aporta = 0;
  const marcasSubflujo = new Set(r.componentes.filter((c) => c.marcaId !== null).map((c) => c.marcaId as string));

  lineas.forEach((b, indice) => {
    const etiqueta = etiquetaLinea(b, catalogo);
    if (b.tipo !== "especifica") {
      noCuentan.push({ indice, motivo: "lote", texto: `Línea ${indice + 1} (${etiqueta}): se reparte al confirmar, no se estima aquí` });
      return;
    }
    const pideEquivalencia = nodoHueco ? nodoHueco.gmle : contexto.eq !== null;
    const mismaEquivalencia = !pideEquivalencia || b.equivalencia === (contexto.eq ?? "");
    const agrupacion = b.quien === "marca" ? agrupacionDeLaMarca(b.marca, catalogo.marcas) : b.agrupacion;
    if (b.nodo !== contexto.gml || !mismaEquivalencia || contexto.agr === null || agrupacion !== contexto.agr) {
      noCuentan.push({ indice, motivo: "otra_fila", texto: `Línea ${indice + 1} (${etiqueta}): es de otra fila` });
      return;
    }
    const unidad = b.quien === "marca" ? unidadDeMarca(b.marca, catalogo.marcas)?.id ?? null : null;
    const clave = !r.conSubflujo ? "fila" : unidad !== null && marcasSubflujo.has(unidad) ? `marca:${unidad}` : "resto";
    const serie = porComponente[clave];
    let alguna = false;
    let vencida = false;
    for (const e of entregasDeBorrador(b)) {
      if (!MES.test(e.periodo) || e.unidades <= 0 || H === 0) continue;
      let i = indiceMes(r.periodos[0], e.periodo);
      if (e.periodo <= r.kPrima) {
        i = 0;
        vencida = true;
      }
      if (i < 0 || i >= H || !serie) continue;
      serie[i] += e.unidades;
      aporta += e.unidades;
      alguna = true;
    }
    if (vencida) vencidas.push(indice);
    if (alguna) cuentan.push(indice);
    else noCuentan.push({ indice, motivo: "fuera_horizonte", texto: `Línea ${indice + 1} (${etiqueta}): llega después del horizonte del flujo` });
  });

  return { aporta, ...resumirSimulacion(r, porComponente), lineasQueCuentan: cuentan, lineasQueNoCuentan: noCuentan, lineasVencidas: vencidas, porComponente };
}

export type AporteConPosibles = { posibles: number; quedaTramo: number; desdeTramo: string | null; quedaDespues: number; cubreTramo: boolean; posiblesCubrenSolos: boolean };

/**
 * La misma simulación sumando los posibles del tramo (compras sin confirmar). En una fila SIN subflujo basta `posibles_por_mes`; en una fila
 * CON subflujo no se pueden atribuir a un componente (`LlegadaApi` no trae `marca_id`) y devuelve `null`: la pantalla muestra solo su total.
 * 08j: con «Incluir compras sin OC» encendido (`r.incluyeSinOc`) el saldo ya las descuenta y devuelve `null` (sumarlas otra vez contaría dos veces).
 */
export function aporteConPosibles(
  r: Pick<ReferenciaHueco, "periodos" | "n" | "componentes" | "conSubflujo" | "posiblesTramo" | "posiblesTotalTramo" | "saldoTramo" | "incluyeSinOc">,
  aporte: Pick<AporteHueco, "porComponente">,
): AporteConPosibles | null {
  if (r.incluyeSinOc || r.conSubflujo || r.posiblesTotalTramo <= 0) return null;
  const H = r.periodos.length;
  const posibles = new Array<number>(H).fill(0);
  for (const p of r.posiblesTramo) {
    const i = r.periodos.indexOf(p.periodo);
    if (i >= 0 && i < r.n) posibles[i] += p.unidades;
  }
  const base = aporte.porComponente.fila ?? new Array<number>(H).fill(0);
  const con = resumirSimulacion(r, { fila: base.map((a, i) => a + posibles[i]) });
  const solos = resumirSimulacion(r, { fila: posibles });
  return { posibles: r.posiblesTotalTramo, quedaTramo: con.quedaTramo, desdeTramo: con.desdeTramo, quedaDespues: con.quedaDespues, cubreTramo: con.cubreTramo, posiblesCubrenSolos: r.saldoTramo > 0 && solos.cubreTramo };
}

/** Los textos de «Con esta compra (estimado)». */
export function textosAporte(a: AporteHueco, r: Pick<ReferenciaHueco, "n" | "saldoDespues" | "saldoTramo">, hayLineas: boolean): string[] {
  if (!hayLineas) return ["Agrega una línea para ver cuánto cubre del saldo."];
  if (a.lineasQueCuentan.length === 0) return ["Ninguna línea de esta compra cuenta para este hueco."];
  const salida: string[] = [];
  const cabeza = `Esta compra aporta ${unidades(a.aporta)} u`;
  if (a.quedaTramo > 0) salida.push(`${cabeza}: en los próximos ${r.n} meses quedaría un saldo de ${unidades(a.quedaTramo)} u${a.desdeTramo ? `, desde ${mesCorto(a.desdeTramo)}` : ""}.`);
  else if (a.sobranteTramo > 0)
    salida.push(`${cabeza}: cubre el saldo de los próximos ${r.n} meses y sobran ${unidades(a.sobranteTramo)} u. Al confirmar, el sistema calcula si excede el tope y puede pedir justificación.`);
  else salida.push(`${cabeza}: cubre el saldo de los próximos ${r.n} meses.`);
  if (r.saldoDespues > 0) {
    salida.push(a.quedaDespues > 0 ? `Después del tramo quedaría ${unidades(a.quedaDespues)} u${a.desdeDespues ? `, desde ${mesCorto(a.desdeDespues)}` : ""}.` : "Cubre también lo de después del tramo.");
  }
  return salida;
}

// ─── «Repartir como el saldo» (§4.2) ───

/**
 * Una entrega por mes con saldo del tramo, con esas unidades; los meses anteriores a `mesPorDefecto(fecha)` se juntan en el primero permitido.
 * Respeta el tope de entregas por línea (las que sobren se suman a la última).
 */
export function entregasComoSaldo(r: Pick<ReferenciaHueco, "porMes">, fechaCompra: string): { periodo: string; unidades: number }[] {
  const minimo = mesPorDefecto(fechaCompra);
  const porMes = new Map<string, number>();
  for (const m of r.porMes) {
    if (m.saldo <= 0) continue;
    const periodo = minimo !== "" && m.periodo < minimo ? minimo : m.periodo;
    porMes.set(periodo, (porMes.get(periodo) ?? 0) + m.saldo);
  }
  const lista = [...porMes.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([periodo, u]) => ({ periodo, unidades: u }));
  if (lista.length <= MAX_ENTREGAS) return lista;
  const dentro = lista.slice(0, MAX_ENTREGAS);
  dentro[MAX_ENTREGAS - 1] = { ...dentro[MAX_ENTREGAS - 1], unidades: lista.slice(MAX_ENTREGAS - 1).reduce((a, x) => a + x.unidades, 0) };
  return dentro;
}

/** Aplica «Repartir como el saldo» al formulario: «Partir en varias entregas» con esas entregas (una sola, sin partir). */
export function repartirComoSaldo(b: BorradorLinea, entregas: readonly { periodo: string; unidades: number }[]): BorradorLinea {
  if (entregas.length === 0) return b;
  const total = entregas.reduce((a, e) => a + e.unidades, 0);
  if (entregas.length === 1) return { ...b, unidades: String(total), mes: entregas[0].periodo, partir: false, entregas: [] };
  return { ...b, unidades: String(total), mes: entregas[0].periodo, partir: true, entregas: entregas.map((e) => ({ mes: e.periodo, unidades: String(e.unidades), asignadas: 0, embarques: [] })) };
}

/** «Usar el saldo»: ese número en una sola entrega (en el mes que ya tiene la línea, o el propuesto). */
export function usarSaldo(b: BorradorLinea, saldo: number, mes: string): BorradorLinea {
  return { ...b, unidades: String(saldo), partir: false, entregas: [], mes: b.mes || mes };
}

/**
 * El renglón fijo del formulario: «Hueco: saldo ene–jun 1 200 u (con lo firme en camino ya descontado) · hace falta desde ene-27». 08j: con las
 * compras sin OC sumando, «(con lo con OC en camino y las compras sin OC ya descontados)».
 */
export function textoReferenciaLinea(r: ReferenciaHueco): string {
  const necesidad = r.mesNecesidad ? ` · hace falta desde ${mesCorto(r.mesNecesidad)}` : "";
  return `Hueco: saldo ${rotuloTramo(r)} ${unidades(r.saldoTramo)} u (${textoDescuentaSaldo(r.incluyeSinOc, "renglon")})${necesidad}`;
}

/**
 * Lo que el saldo del recuadro ya descuenta (08j §5.2), según el modo: «ya descuenta lo con OC en camino y las compras sin OC» o, apagado, el
 * texto de antes («ya descuenta lo firme en camino»). `renglon` = la variante del renglón fijo del formulario.
 */
export function textoDescuentaSaldo(incluyeSinOc: boolean, forma: "recuadro" | "renglon" = "recuadro"): string {
  if (forma === "renglon") return incluyeSinOc ? "con lo con OC en camino y las compras sin OC ya descontados" : "con lo firme en camino ya descontado";
  return incluyeSinOc ? "ya descuenta lo con OC en camino y las compras sin OC" : "ya descuenta lo firme en camino";
}

/** Si las compras sin OC ya están restadas del saldo del recuadro (08j §5.2): una sola fuente para el título, el total y las notas. */
export const notaRestadasSinOc = (incluyeSinOc: boolean): string => (incluyeSinOc ? "ya restadas del saldo" : "no restadas del saldo");

/** El título de la lista de compras sin OC del recuadro (08j §5.2), según si ya están restadas del saldo. */
export const tituloComprasSinOc = (incluyeSinOc: boolean): string => `Compras sin OC para esta fila (${notaRestadasSinOc(incluyeSinOc)}):`;

/**
 * El total de las compras sin OC del tramo cuando la lista no se muestra (el comprador en una fila que no es de sus GM, decisión 297): «600 u en
 * compras sin OC (ya restadas del saldo).», con el mismo vocabulario y la misma nota que `tituloComprasSinOc`.
 */
export const textoTotalComprasSinOc = (u: number, incluyeSinOc: boolean): string => `${unidades(u)} u en compras sin OC (${notaRestadasSinOc(incluyeSinOc)}).`;

/** Con el interruptor apagado (`aporteConPosibles` solo existe así): qué quedaría si también se confirmaran las compras sin OC del tramo. */
export function textoSiSeConfirmaran(c: Pick<AporteConPosibles, "posibles" | "quedaTramo" | "cubreTramo">, n: number): string {
  return `Si también se confirmaran las compras sin OC (${unidades(c.posibles)} u), quedaría ${unidades(c.quedaTramo)} u en los próximos ${n} meses${c.cubreTramo ? ": revisa que no estés duplicando." : "."}`;
}

/** El aviso de cuando las compras sin OC del tramo cubren el saldo por sí solas (interruptor apagado). */
export const textoSinOcCubrenSolas = (n: number): string => `Las compras sin OC de esta fila ya cubren el saldo de los próximos ${n} meses: revisa que no estés duplicando.`;

/** Fila con subflujo e interruptor apagado: las compras sin OC no se reparten por marca, solo se dice su total. */
export const textoSinOcSubflujo = (u: number): string => `En una fila con subflujo las compras sin OC no se estiman por marca: se muestra solo su total (${unidades(u)} u).`;

// ─── Estado de la referencia (§4.4, casos B) ───

export const CODIGO_FILA_NO_ENCONTRADA = "fila_no_encontrada";

export type EstadoReferencia =
  | { tipo: "sin_agrupacion" }
  | { tipo: "cargando" }
  | { tipo: "no_existe" }
  | { tipo: "sin_flujo"; mensaje: string }
  | { tipo: "lista"; detalle: FilaFlujoDetalleApi };

/**
 * Qué muestra el recuadro: sin agrupación válida no se pide la fila (B1); `404 fila_no_encontrada` es B2; cualquier otro error (otro 404 como
 * `sin_proyeccion` o `sin_mes`, un 5xx, la red) es B3 con el mensaje de la API tal cual. Ninguno bloquea la captura.
 */
export function estadoReferencia(l: { conAgrupacion: boolean; datos: FilaFlujoDetalleApi | null; cargando: boolean; error: string | null; codigo: string | null }): EstadoReferencia {
  if (!l.conAgrupacion) return { tipo: "sin_agrupacion" };
  if (l.error !== null) return l.codigo === CODIGO_FILA_NO_ENCONTRADA ? { tipo: "no_existe" } : { tipo: "sin_flujo", mensaje: l.error };
  if (l.datos) return { tipo: "lista", detalle: l.datos };
  return { tipo: "cargando" };
}

export const TEXTO_SIN_AGRUPACION = "El saldo se mide por agrupación de marca: elige una para verlo.";
export const TEXTO_FILA_NO_EXISTE = "Este hueco ya no está en el flujo de hoy: la compra sigue, sin referencia.";
export const TEXTO_CALCULANDO = "Calculando la referencia del hueco…";
export const TEXTO_ENLACE_INVALIDO = "El enlace del hueco no es válido: completa la compra a mano.";
export const TEXTO_HUECO_NO_CAMBIA = "Desde ya suma en el flujo como compra sin OC y el hueco baja; con «Incluir compras sin OC» apagado, el hueco solo cambia cuando tenga OC.";

/** El último mes del tramo (para «Después de jun»). */
export const ultimoMesDelTramo = (r: Pick<ReferenciaHueco, "periodos" | "n">): string | null => (r.n > 0 ? r.periodos[r.n - 1] : null);
