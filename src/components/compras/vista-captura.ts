import type { ArbolRespuesta } from "@/lib/arbol/tipos-api";
import { crearCompraSchema, editarCompraSchema, lineaCapturaSchema, type CrearCompraCuerpo, type EditarCompraCuerpo, type FormaPagoCuerpo, type LineaCapturaCuerpo } from "@/lib/compras/esquemas";
import {
  MAX_ENTREGAS,
  MAX_JUSTIFICACION_EXCESO,
  MAX_LINEAS_COMPRA,
  MAX_MOTIVO_EVENTO,
  MAX_NOTA_COMPRA,
  MAX_NOTA_LINEA,
  MAX_NUMERO_OC,
  MAX_REFERENCIA,
  MAX_UNIDADES_LINEA,
  PATRON_NUMERO_OC,
  type DestinoCompra,
  type Moneda,
  type TallasCompra,
} from "@/lib/compras/tipos";
import type {
  AvisoCapturaApi,
  AvisoEdicion,
  CodigoAvisoCaptura,
  CompraApi,
  ExcesoFilaApi,
  LineaCompraApi,
  RespuestaEdicionApi,
  VistaPreviaConfirmarApi,
} from "@/lib/compras/tipos-api";
import type { AgrupacionMarcaFila, MarcaFila } from "@/lib/marcas/tipos-api";
import type { TiendaFila } from "@/lib/tiendas/tipos-api";
import { MAX_DESCRIPCION_LINEA, MAX_MODELO_LINEA } from "@/lib/fotos/esquemas";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { dinero, imi, mesLargo, nombreMes, sumarMes, unidades } from "./formato";
import { MENSAJE_OC_INVALIDA } from "./vista-oc";

/**
 * Lógica pura de la captura manual, la edición y la confirmación de compras (ficha 08g §4, `0.13.1`): el estado del formulario de una línea
 * (texto de los controles) y su paso al cuerpo de la API, la entrega por defecto y la suma en vivo de «Partir en varias entregas», el resumen
 * de cada línea en dos renglones, los totales de la compra nueva, lo que no se puede tocar (entregas en un embarque, unidades recibidas) y los
 * textos de la vista previa de confirmar. Sin React: lo prueban los tests de vitest.
 *
 * La pantalla valida lo evidente para no gastar un viaje al servidor (campos vacíos, entregas que no suman, una marca que no se compra al
 * barrer); la regla 15 completa (GML activo, equivalencia del nodo, tienda activa, reparto vigente) la decide SIEMPRE el servidor.
 */

// ─── Catálogo para el formulario ───

/**
 * Un nodo del árbol (género · mundo · línea) con sus equivalencias, para la cascada del formulario. `vigente = false`: el nodo (o su género,
 * mundo o línea) está desactivado; solo se ofrece para no obligar a cambiar el producto de una línea vieja (`cascadaNodos` con `original`).
 */
export type NodoCaptura = {
  nodoId: string;
  generoId: string;
  genero: string;
  mundoId: string;
  mundo: string;
  lineaId: string;
  linea: string;
  gmle: boolean;
  vigente: boolean;
  equivalencias: { id: string; nombre: string; activa: boolean }[];
};

/** Los nodos del árbol de M1 con su nivel de planificación y si están vigentes (el árbol se lee con los inactivos). */
export function nodosCaptura(arbol: ArbolRespuesta | null): NodoCaptura[] {
  if (!arbol) return [];
  return arbol.generos.flatMap((g) =>
    g.mundos.flatMap((m) =>
      m.lineas.map((l) => ({
          nodoId: l.nodo_id,
          generoId: g.id,
          genero: g.nombre,
          mundoId: m.id,
          mundo: m.nombre,
          lineaId: l.linea_id,
          linea: l.nombre,
          gmle: l.nivel_planificacion === "GMLE",
          vigente: l.vigente,
          equivalencias: l.equivalencias.map((e) => ({ id: e.id, nombre: e.nombre, activa: e.activo })),
        })),
    ),
  );
}

export type Opcion = { id: string; nombre: string };

const ordenar = (xs: Opcion[]) => xs.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
const unicas = (pares: [string, string][]): Opcion[] => ordenar([...new Map(pares).entries()].map(([id, nombre]) => ({ id, nombre })));

export const MARCA_NO_VIGENTE = " (no vigente)";

/**
 * Género → mundo → línea en cascada: los mundos del género elegido y las líneas (nodos) de ese género y mundo, solo de los nodos vigentes.
 * `original`: el nodo que ya tiene la línea guardada; se ofrece aunque ya no esté vigente, marcado «(no vigente)», para poder editar el resto
 * de una línea vieja (el costo, por ejemplo) sin obligar a cambiar el producto.
 */
export function cascadaNodos(nodos: readonly NodoCaptura[], genero: string, mundo: string, original: string = "") {
  const ofrecidos = nodos.filter((n) => n.vigente || (original !== "" && n.nodoId === original));
  const delGenero = ofrecidos.filter((n) => n.generoId === genero);
  return {
    generos: unicas(ofrecidos.map((n) => [n.generoId, n.genero])),
    mundos: unicas(delGenero.map((n) => [n.mundoId, n.mundo])),
    lineas: ordenar(delGenero.filter((n) => n.mundoId === mundo).map((n) => ({ id: n.nodoId, nombre: n.vigente ? n.linea : `${n.linea}${MARCA_NO_VIGENTE}` }))),
  };
}

/** Las equivalencias que se ofrecen de un nodo: las activas y la que ya tiene la línea (marcada «(no vigente)» si se desactivó). */
export const equivalenciasOfrecidas = (n: NodoCaptura, original: string = ""): Opcion[] =>
  n.equivalencias.filter((e) => e.activa || e.id === original).map((e) => ({ id: e.id, nombre: e.activa ? e.nombre : `${e.nombre}${MARCA_NO_VIGENTE}` }));

/** Lo que el formulario necesita de los catálogos. `conReparto`: unidades de marca con reparto vigente (`null` = no se sabe: comprador). */
export type CatalogoCaptura = {
  nodos: readonly NodoCaptura[];
  marcas: readonly MarcaFila[];
  agrupaciones: readonly AgrupacionMarcaFila[];
  tiendas: readonly TiendaFila[];
  conReparto: ReadonlySet<string> | null;
};

/** La marca que cuenta (la cabeza si es miembro de un conjunto, 02b). */
export function unidadDeMarca(marcaId: string, marcas: readonly MarcaFila[]): MarcaFila | null {
  const m = marcas.find((x) => x.id === marcaId);
  if (!m) return null;
  return marcas.find((x) => x.id === m.unidad_marca_id) ?? m;
}

/** `true` si la marca (su unidad) se trabaja al barrer o mixta: admite un lote (regla 15). */
export function marcaAdmiteLote(marcaId: string, marcas: readonly MarcaFila[]): boolean {
  const u = unidadDeMarca(marcaId, marcas);
  return u !== null && (u.modalidad_efectiva === "barrido" || u.modalidad_efectiva === "mixta");
}

// ─── Estado del formulario de línea ───

export type TipoCaptura = "especifica" | "barrer_marca";

/** Una fila de «Partir en varias entregas». `asignadas` > 0: la entrega viaja en un embarque y su mes no cambia (08b §3.10). */
export type BorradorEntrega = { mes: string; unidades: string; asignadas: number; embarques: string[] };

export type BorradorLinea = {
  tipo: TipoCaptura;
  genero: string;
  mundo: string;
  nodo: string;
  equivalencia: string;
  quien: "marca" | "agrupacion";
  marca: string;
  agrupacion: string;
  alcanceGeneros: string[];
  alcanceMundos: string[];
  alcanceLineas: string[];
  tallas: TallasCompra;
  unidades: string;
  costo: string;
  /** Mes de llegada (`aaaa-mm`): la única entrega cuando no se parte; la primera cuando sí. */
  mes: string;
  partir: boolean;
  entregas: BorradorEntrega[];
  destino: DestinoCompra;
  tienda: string;
  nota: string;
  descripcion: string;
  modelo: string;
};

export function lineaVacia(mes: string): BorradorLinea {
  return {
    tipo: "especifica",
    genero: "",
    mundo: "",
    nodo: "",
    equivalencia: "",
    quien: "marca",
    marca: "",
    agrupacion: "",
    alcanceGeneros: [],
    alcanceMundos: [],
    alcanceLineas: [],
    tallas: "ambas",
    unidades: "",
    costo: "",
    mes,
    partir: false,
    entregas: [],
    destino: "cd",
    tienda: "",
    nota: "",
    descripcion: "",
    modelo: "",
  };
}

/** Número escrito por la persona: admite coma decimal y espacios de miles; `null` si está vacío o no es un número. */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const entero = (texto: string): number | null => {
  const n = leerNumero(texto);
  return n !== null && Number.isInteger(n) ? n : null;
};

/** Al pulsar «Partir en varias entregas»: la primera fila es el mes de llegada con todas las unidades; la segunda, el mes siguiente vacío. */
export function partirEntregas(b: BorradorLinea): BorradorLinea {
  if (b.partir) return b;
  const filas: BorradorEntrega[] = b.entregas.length > 0 ? b.entregas : [{ mes: b.mes, unidades: b.unidades, asignadas: 0, embarques: [] }, { mes: b.mes ? sumarMes(b.mes, 1) : "", unidades: "", asignadas: 0, embarques: [] }];
  return { ...b, partir: true, entregas: filas };
}

/** Volver a una sola entrega (solo si ninguna va en un embarque): todo en el mes de la primera. */
export function unirEntregas(b: BorradorLinea): BorradorLinea {
  if (b.entregas.some((e) => e.asignadas > 0)) return b;
  return { ...b, partir: false, mes: b.entregas[0]?.mes || b.mes, entregas: [] };
}

/** Las entregas tal como viajan, con los meses repetidos fundidos (R3) y en orden. */
export function entregasDeBorrador(b: BorradorLinea): { periodo: string; unidades: number }[] {
  const crudas = b.partir ? b.entregas.map((e) => ({ periodo: e.mes, unidades: entero(e.unidades) ?? 0 })) : [{ periodo: b.mes, unidades: entero(b.unidades) ?? 0 }];
  const porMes = new Map<string, number>();
  for (const e of crudas) porMes.set(e.periodo, (porMes.get(e.periodo) ?? 0) + e.unidades);
  return [...porMes.entries()].sort(([a], [z]) => (a < z ? -1 : a > z ? 1 : 0)).map(([periodo, u]) => ({ periodo, unidades: u }));
}

/** «Asignadas 600 de 600», «Faltan 100 u» o «Sobran 100 u» (la suma en vivo de las entregas partidas). */
export function cuadreEntregas(b: BorradorLinea): { asignadas: number; total: number; cuadra: boolean; texto: string } {
  const total = entero(b.unidades) ?? 0;
  const asignadas = b.partir ? b.entregas.reduce((a, e) => a + (entero(e.unidades) ?? 0), 0) : total;
  const diferencia = total - asignadas;
  const texto = diferencia === 0 ? `Asignadas ${unidades(asignadas)} de ${unidades(total)}` : diferencia > 0 ? `Faltan ${unidades(diferencia)} u` : `Sobran ${unidades(-diferencia)} u`;
  return { asignadas, total, cuadra: diferencia === 0 && total > 0, texto };
}

/** Lo que limita la edición de una línea guardada: lo ya recibido (R8) y si su saldo está cerrado. */
export type LimitesLinea = { recibidas: number; saldoCerrado: boolean };

export type ErroresLinea = Partial<Record<"nodo" | "equivalencia" | "marca" | "agrupacion" | "unidades" | "costo" | "mes" | "entregas" | "tienda" | "nota" | "descripcion" | "modelo" | "general", string>>;

/**
 * UX 10 · A5 (decisión 498): destino del error `nodo` («Elige el género, el mundo y la línea.»), el primer `Select` vacío **y habilitado** de la
 * cascada: Género; con género, Mundo; con mundo, Línea. Nunca el de un `Select` deshabilitado (Mundo sin género, Línea sin mundo): `focus()`
 * sobre él no hace nada. `base` es el `useId` del formulario.
 */
export function destinoNodo(b: Pick<BorradorLinea, "genero" | "mundo">, base: string): string {
  if (b.genero === "") return idCampo(base, "genero");
  if (b.mundo === "") return idCampo(base, "mundo");
  return idCampo(base, "linea");
}

/**
 * Los campos de la línea para el resumen de errores, en el orden de `ErroresLinea` en pantalla, con el `id` de cada control. `marca` apunta al
 * campo visible según el tipo de línea (los dos llevan el mismo `id`, y solo uno se pinta); `entregas`, al mes de la primera entrega.
 */
export function camposLinea(b: Pick<BorradorLinea, "genero" | "mundo">, base: string, { conMotivo = false }: { conMotivo?: boolean } = {}): CampoFormulario[] {
  const c = (clave: string, etiqueta: string, destino: string = idCampo(base, clave)): CampoFormulario => ({ clave, etiqueta, destino });
  return [
    c("nodo", "Género, mundo y línea", destinoNodo(b, base)),
    c("equivalencia", "Equivalencia"),
    c("marca", "Marca"),
    c("agrupacion", "Agrupación de marcas"),
    c("unidades", "Unidades"),
    c("costo", "Costo unitario"),
    c("mes", "Llegada esperada"),
    c("entregas", "Entregas"),
    c("tienda", "Tienda"),
    c("nota", "Nota de la línea"),
    c("descripcion", "Descripción"),
    c("modelo", "Modelo"),
    ...(conMotivo ? [c("motivo", "Motivo")] : []),
  ];
}

/**
 * Valida el formulario y arma el cuerpo de la línea (`LineaCapturaCuerpo`). `nueva`: la línea todavía no existe (lleva descripción y modelo,
 * D-08g-6). Los errores van por campo, con los textos de la ficha; si no hay ninguno, el cuerpo además pasa `lineaCapturaSchema`.
 */
export function validarLinea(b: BorradorLinea, cat: CatalogoCaptura, op: { nueva: boolean; limites?: LimitesLinea }): { errores: ErroresLinea; cuerpo: LineaCapturaCuerpo | null } {
  const errores: ErroresLinea = {};
  const nodo = cat.nodos.find((n) => n.nodoId === b.nodo) ?? null;
  if (b.tipo === "especifica") {
    // Un nodo que ya no está vigente se acepta tal cual (es el de la línea guardada: la cascada no ofrece otros); decide el servidor.
    if (!nodo) errores.nodo = "Elige el género, el mundo y la línea.";
    else if (nodo.gmle && nodo.equivalencias.some((e) => e.activa) && b.equivalencia === "") errores.equivalencia = `${nodo.linea} se planifica por equivalencia: elige una.`;
    if (b.quien === "marca" && b.marca === "") errores.marca = "Elige la marca.";
    if (b.quien === "agrupacion" && b.agrupacion === "") errores.agrupacion = "Elige la agrupación de marcas.";
  } else {
    if (b.marca === "") errores.marca = "Elige la marca del lote.";
    else if (!marcaAdmiteLote(b.marca, cat.marcas)) errores.marca = `${unidadDeMarca(b.marca, cat.marcas)?.nombre ?? "Esa marca"} no se trabaja al barrer: usa una línea específica.`;
  }

  const total = entero(b.unidades);
  if (total === null || total < 1) errores.unidades = "Escribe las unidades: un número entero mayor que cero.";
  else if (total > MAX_UNIDADES_LINEA) errores.unidades = "Son demasiadas unidades para una línea.";
  else if (op.limites && total < op.limites.recibidas) errores.unidades = `${unidades(op.limites.recibidas)} u ya recibidas: no puede quedar por debajo.`;

  const costo = leerNumero(b.costo);
  if (b.costo.trim() !== "" && (costo === null || costo < 0)) errores.costo = "El costo debe ser un número mayor o igual que cero.";
  else if (costo !== null && costo > 1_000_000) errores.costo = "El costo es demasiado alto.";

  if (!b.partir) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.mes)) errores.mes = "Elige la llegada esperada.";
  } else {
    const vacia = b.entregas.findIndex((e) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.mes) || (entero(e.unidades) ?? 0) < 1);
    const cuadre = cuadreEntregas(b);
    if (b.entregas.length > MAX_ENTREGAS) errores.entregas = `Una línea admite hasta ${MAX_ENTREGAS} entregas.`;
    else if (vacia >= 0) errores.entregas = `Entrega ${vacia + 1}: elige el mes y escribe unidades enteras mayores que cero.`;
    else if (total !== null && total > 0 && !cuadre.cuadra) errores.entregas = cuadre.texto;
    else {
      for (const e of b.entregas.filter((x) => x.asignadas > 0)) {
        const mismas = b.entregas.filter((x) => x.mes === e.mes).reduce((a, x) => a + (entero(x.unidades) ?? 0), 0);
        if (mismas < e.asignadas) {
          errores.entregas = `La entrega de ${mesLargo(e.mes)} va en ${textoEmbarques(e.embarques)} con ${unidades(e.asignadas)} u: no puede bajar de eso. Para moverla, usa el embarque.`;
          break;
        }
      }
    }
  }

  if (b.destino === "tienda" && b.tienda === "") errores.tienda = "Elige la tienda de destino.";
  if (b.nota.trim().length > MAX_NOTA_LINEA) errores.nota = `La nota no puede superar ${MAX_NOTA_LINEA} caracteres.`;
  if (op.nueva && b.descripcion.trim().length > MAX_DESCRIPCION_LINEA) errores.descripcion = `La descripción no puede superar ${MAX_DESCRIPCION_LINEA} caracteres.`;
  if (op.nueva && b.modelo.trim().length > MAX_MODELO_LINEA) errores.modelo = `El modelo no puede superar ${MAX_MODELO_LINEA} caracteres.`;

  if (Object.keys(errores).length > 0) return { errores, cuerpo: null };

  const comun = {
    tallas: b.tallas,
    unidades: total as number,
    costo_unitario: costo,
    entregas: entregasDeBorrador(b),
    destino: b.destino,
    tienda_id: b.destino === "tienda" ? b.tienda : null,
    nota: b.nota.trim() === "" ? null : b.nota.trim(),
    ...(op.nueva ? { descripcion: b.descripcion.trim() === "" ? null : b.descripcion.trim(), modelo: b.modelo.trim() === "" ? null : b.modelo.trim() } : {}),
  };
  const alcance = { generos: b.alcanceGeneros, mundos: b.alcanceMundos, lineas: b.alcanceLineas };
  const hayAlcance = alcance.generos.length + alcance.mundos.length + alcance.lineas.length > 0;
  const cuerpo: LineaCapturaCuerpo =
    b.tipo === "especifica"
      ? {
          tipo: "especifica",
          genero_mundo_linea_id: b.nodo,
          equivalencia_id: nodo?.gmle && b.equivalencia !== "" ? b.equivalencia : null,
          marca_id: b.quien === "marca" ? b.marca : null,
          agrupacion_marca_id: b.quien === "agrupacion" ? b.agrupacion : null,
          ...comun,
        }
      : { tipo: "barrer_marca", marca_id: b.marca, alcance: hayAlcance ? alcance : null, ...comun };
  const v = lineaCapturaSchema.safeParse(cuerpo);
  if (!v.success) return { errores: { general: v.error.issues[0]?.message ?? "Revisa la línea." }, cuerpo: null };
  return { errores: {}, cuerpo };
}

/** `Embarque 261101` o `los embarques 261101 y 261102`. */
export function textoEmbarques(codigos: readonly string[]): string {
  if (codigos.length === 0) return "un embarque";
  if (codigos.length === 1) return `el embarque ${codigos[0]}`;
  return `los embarques ${codigos.slice(0, -1).join(", ")} y ${codigos[codigos.length - 1]}`;
}

/** El formulario de una línea guardada (editar en el detalle). Un lote de varias marcas no se edita aquí (M9a): devuelve `null`. */
export function borradorDeLinea(l: LineaCompraApi, nodos: readonly NodoCaptura[]): BorradorLinea | null {
  if (l.tipo === "barrer_mezcla") return null;
  const nodo = l.gml_id ? nodos.find((n) => n.nodoId === l.gml_id) : undefined;
  const entregas = [...l.entregas].sort((a, b) => (a.periodo < b.periodo ? -1 : a.periodo > b.periodo ? 1 : 0));
  const filas: BorradorEntrega[] = entregas.map((e) => {
    const asign = e.asignaciones ?? [];
    return { mes: e.periodo, unidades: String(e.unidades), asignadas: asign.reduce((a, x) => a + x.unidades, 0), embarques: [...new Set(asign.map((x) => x.embarque.codigo))] };
  });
  const partir = filas.length > 1 || filas.some((f) => f.asignadas > 0);
  return {
    ...lineaVacia(filas[0]?.mes ?? l.llegada_periodo),
    tipo: l.tipo,
    genero: nodo?.generoId ?? "",
    mundo: nodo?.mundoId ?? "",
    nodo: l.gml_id ?? "",
    equivalencia: l.equivalencia_id ?? "",
    quien: l.agrupacion_marca_id ? "agrupacion" : "marca",
    marca: l.marca_id ?? "",
    agrupacion: l.agrupacion_marca_id ?? "",
    alcanceGeneros: l.alcance?.generos ?? [],
    alcanceMundos: l.alcance?.mundos ?? [],
    alcanceLineas: l.alcance?.lineas ?? [],
    tallas: l.tallas,
    unidades: String(l.unidades),
    costo: l.costo_unitario === null ? "" : String(l.costo_unitario),
    partir,
    entregas: partir ? filas : [],
    destino: l.destino,
    tienda: l.tienda?.id ?? "",
    nota: l.nota ?? "",
  };
}

/** Los límites de una línea guardada para el formulario. */
export const limitesDeLinea = (l: LineaCompraApi, compra: Pick<CompraApi, "saldo_cerrado">): LimitesLinea => ({ recibidas: l.unidades_recibidas, saldoCerrado: compra.saldo_cerrado });

/** Por qué una línea no se puede quitar (el botón aparece deshabilitado con esta razón), o `null`. */
export function razonNoQuitar(l: LineaCompraApi, compra: Pick<CompraApi, "estado" | "lineas">): string | null {
  if (l.unidades_recibidas > 0 || l.recepciones.length > 0) return "Tiene ingresos registrados: no se puede quitar.";
  const embarques = [...new Set(l.entregas.flatMap((e) => (e.asignaciones ?? []).map((a) => a.embarque.codigo)))];
  if (embarques.length > 0) return `Va en ${textoEmbarques(embarques)}: sácala primero del embarque.`;
  if (compra.estado !== "borrador" && compra.lineas.length <= 1) return "Es la única línea: para dejar la compra sin líneas, cancélala.";
  return null;
}

/** «¿Quitar la línea 2 · 600 u? Deja de contar en el flujo. Queda en el historial.» */
export const textoConfirmarQuitarLinea = (numero: number, l: Pick<LineaCompraApi, "unidades">): string =>
  `¿Quitar la línea ${numero} · ${unidades(l.unidades)} u? Deja de contar en el flujo. Queda en el historial.`;

// ─── Resumen de línea y totales ───

const ETIQUETA_TALLAS: Record<TallasCompra, string> = { centrales: "centrales", extremas: "extremas", ambas: "ambas" };
const ETIQUETA_DESTINO: Record<DestinoCompra, string> = { cd: "CD", tienda: "Tienda", intercompany_directo: "Directo a la marca" };

/**
 * El resumen de una línea en dos renglones (ficha §4.1): «1 · Específica · HOMBRE · URBANO · DENIM · ALFA · ambas · 600 u · S/ 12,50 · llega
 * nov-2026 · CD» y «Entregas: nov 300 · dic 300».
 */
export function resumenLinea(numero: number, b: BorradorLinea, cat: CatalogoCaptura, moneda: Moneda): [string, string] {
  const partes: string[] = [String(numero)];
  if (b.tipo === "especifica") {
    partes.push("Específica");
    const nodo = cat.nodos.find((n) => n.nodoId === b.nodo);
    if (nodo) {
      partes.push(`${nodo.genero} · ${nodo.mundo} · ${nodo.linea}`);
      const eq = nodo.equivalencias.find((e) => e.id === b.equivalencia);
      if (eq) partes.push(eq.nombre);
    }
    const quien = b.quien === "marca" ? cat.marcas.find((m) => m.id === b.marca)?.nombre : cat.agrupaciones.find((a) => a.id === b.agrupacion)?.nombre;
    if (quien) partes.push(quien);
  } else {
    partes.push("Lote al barrer");
    const marca = cat.marcas.find((m) => m.id === b.marca)?.nombre;
    if (marca) partes.push(marca);
  }
  partes.push(ETIQUETA_TALLAS[b.tallas]);
  const total = entero(b.unidades) ?? 0;
  partes.push(`${unidades(total)} u`);
  const costo = leerNumero(b.costo);
  if (costo !== null) partes.push(dinero(moneda, costo));
  const entregas = entregasDeBorrador(b);
  if (entregas[0]) partes.push(`llega ${mesLargo(entregas[0].periodo)}`);
  const tienda = b.destino === "tienda" ? cat.tiendas.find((t) => t.id === b.tienda)?.codigo : undefined;
  partes.push(tienda ? `Tienda ${tienda}` : ETIQUETA_DESTINO[b.destino]);
  return [partes.join(" · "), `Entregas: ${entregas.map((e) => `${nombreMes(e.periodo)} ${unidades(e.unidades)}`).join(" · ")}`];
}

/** Total de unidades y de costo (en la moneda de la compra) de las líneas de una compra nueva. El costo es `null` si ninguna lo trae. */
export function totalesCaptura(lineas: readonly BorradorLinea[]): { unidades: number; costo: number | null } {
  let u = 0;
  let costo: number | null = null;
  for (const l of lineas) {
    const n = entero(l.unidades) ?? 0;
    u += n;
    const c = leerNumero(l.costo);
    if (c !== null) costo = (costo ?? 0) + c * n;
  }
  return { unidades: u, costo };
}

// ─── Cabecera ───

export type BorradorCabecera = {
  proveedorId: string;
  fecha: string;
  moneda: Moneda;
  oc: string;
  referencia: string;
  nota: string;
  /** Id del viaje, o `""` para «Sin viaje». Solo en la compra nueva. */
  viaje: string;
};

export const cabeceraVacia = (hoy: string, viaje: string): BorradorCabecera => ({ proveedorId: "", fecha: hoy, moneda: "PEN", oc: "", referencia: "", nota: "", viaje });

export type ErroresCabecera = Partial<Record<"proveedor" | "fecha" | "oc" | "referencia" | "nota" | "lineas" | "pagos" | "general", string>>;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function erroresCabecera(c: BorradorCabecera, conOc: boolean): ErroresCabecera {
  const e: ErroresCabecera = {};
  if (c.proveedorId === "") e.proveedor = "Elige el proveedor o créalo.";
  if (!FECHA.test(c.fecha)) e.fecha = "Elige la fecha de compra.";
  if (conOc && c.oc.trim() !== "" && (c.oc.trim().length > MAX_NUMERO_OC || !PATRON_NUMERO_OC.test(c.oc.trim()))) e.oc = MENSAJE_OC_INVALIDA;
  if (c.referencia.trim().length > MAX_REFERENCIA) e.referencia = `La referencia no puede superar ${MAX_REFERENCIA} caracteres.`;
  if (c.nota.trim().length > MAX_NOTA_COMPRA) e.nota = `La nota no puede superar ${MAX_NOTA_COMPRA} caracteres.`;
  return e;
}

const textoONulo = (t: string): string | null => (t.trim() === "" ? null : t.trim());

/**
 * Cuerpo de `POST /api/compras` desde la cabecera, las líneas ya validadas y la forma de pago (08p: obligatoria desde el borrador; sin ella,
 * `errores.pagos` = «Indica la forma de pago.»).
 */
export function validarNuevaCompra(
  c: BorradorCabecera,
  lineas: readonly LineaCapturaCuerpo[],
  formaPago: FormaPagoCuerpo | null = null,
): { errores: ErroresCabecera; cuerpo: CrearCompraCuerpo | null } {
  const errores = erroresCabecera(c, true);
  if (lineas.length === 0) errores.lineas = "Agrega al menos una línea.";
  else if (lineas.length > MAX_LINEAS_COMPRA) errores.lineas = `Una compra admite hasta ${MAX_LINEAS_COMPRA} líneas.`;
  if (formaPago === null || formaPago.pagos.length === 0) errores.pagos = "Indica la forma de pago.";
  if (Object.keys(errores).length > 0 || formaPago === null) return { errores, cuerpo: null };
  const cuerpo: CrearCompraCuerpo = {
    proveedor_id: c.proveedorId,
    fecha_compra: c.fecha,
    moneda: c.moneda,
    numero_oc: textoONulo(c.oc),
    referencia: textoONulo(c.referencia),
    nota: textoONulo(c.nota),
    viaje_id: c.viaje === "" ? null : c.viaje,
    lineas: [...lineas],
    pagos_con_igv: formaPago.pagos_con_igv,
    pagos: formaPago.pagos,
  };
  const v = crearCompraSchema.safeParse(cuerpo);
  if (!v.success) return { errores: { general: v.error.issues[0]?.message ?? "Revisa la compra." }, cuerpo: null };
  return { errores: {}, cuerpo };
}

/** La cabecera de una compra guardada para «Editar cabecera». */
export const cabeceraDeCompra = (c: Pick<CompraApi, "proveedor" | "fecha_compra" | "moneda" | "referencia" | "nota" | "numero_oc">): BorradorCabecera => ({
  proveedorId: c.proveedor.id,
  fecha: c.fecha_compra,
  moneda: c.moneda,
  oc: c.numero_oc ?? "",
  referencia: c.referencia ?? "",
  nota: c.nota ?? "",
  viaje: "",
});

/** «Editar cabecera»: solo viajan los campos que cambian, con la revisión vista y el motivo (obligatorio si la compra no es borrador, R6). */
export function validarEdicionCabecera(
  compra: Pick<CompraApi, "proveedor" | "fecha_compra" | "moneda" | "referencia" | "nota" | "estado" | "revision">,
  c: BorradorCabecera,
  motivo: string,
): { errores: ErroresCabecera & { motivo?: string }; cuerpo: EditarCompraCuerpo | null } {
  const errores: ErroresCabecera & { motivo?: string } = erroresCabecera(c, false);
  const pideMotivo = compra.estado !== "borrador";
  if (pideMotivo && motivo.trim() === "") errores.motivo = "Escribe el motivo del cambio: la compra ya está confirmada.";
  if (motivo.trim().length > MAX_MOTIVO_EVENTO) errores.motivo = `El motivo no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`;
  if (Object.keys(errores).length > 0) return { errores, cuerpo: null };
  const cuerpo: EditarCompraCuerpo = { revision: compra.revision };
  if (c.proveedorId !== compra.proveedor.id) cuerpo.proveedor_id = c.proveedorId;
  if (c.fecha !== compra.fecha_compra) cuerpo.fecha_compra = c.fecha;
  if (c.moneda !== compra.moneda) cuerpo.moneda = c.moneda;
  if (textoONulo(c.referencia) !== (compra.referencia ?? null)) cuerpo.referencia = textoONulo(c.referencia);
  if (textoONulo(c.nota) !== (compra.nota ?? null)) cuerpo.nota = textoONulo(c.nota);
  if (Object.keys(cuerpo).length === 1) return { errores: { general: "No cambiaste nada de la cabecera." }, cuerpo: null };
  if (motivo.trim() !== "") cuerpo.motivo = motivo.trim();
  const v = editarCompraSchema.safeParse(cuerpo);
  if (!v.success) return { errores: { general: v.error.issues[0]?.message ?? "Revisa la cabecera." }, cuerpo: null };
  return { errores: {}, cuerpo };
}

/** El motivo de una edición de línea o de quitarla: obligatorio fuera del borrador (R6). `null` si está bien. */
export function errorMotivo(estado: CompraApi["estado"], motivo: string): string | null {
  if (motivo.trim().length > MAX_MOTIVO_EVENTO) return `El motivo no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`;
  if (estado !== "borrador" && motivo.trim() === "") return "Escribe el motivo del cambio: la compra ya está confirmada.";
  return null;
}

/** Los meses que se ofrecen como llegada: desde el mes de la compra hasta tres años después, más los que ya trae la línea. */
export function mesesLlegada(fechaCompra: string, extra: readonly string[] = []): string[] {
  const desde = FECHA.test(fechaCompra) ? fechaCompra.slice(0, 7) : null;
  const meses = new Set<string>(extra.filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)));
  if (desde) for (let i = 0; i <= 36; i++) meses.add(sumarMes(desde, i));
  return [...meses].sort();
}

/** El mes de llegada por defecto de una línea nueva: el mes siguiente al de la compra. */
export const mesPorDefecto = (fechaCompra: string): string => (FECHA.test(fechaCompra) ? sumarMes(fechaCompra.slice(0, 7), 1) : "");

/** 08h (§2.9): la ayuda del campo «Llegada esperada» de la línea. */
export const AYUDA_LLEGADA_ESPERADA = "Obligatoria desde la negociación: el mes en que se espera que llegue. Se puede repartir en varios meses.";

/**
 * 08h (§2.9): el mes con que nace la única entrega de una línea nueva. Si la cabecera de «Nueva compra» tiene «Llegada esperada (todas las
 * líneas)» y es un mes que el formulario ofrece, ese; si no, el mes siguiente al de la compra. No se guarda aparte: solo prellena.
 */
export function mesInicialLinea(fechaCompra: string, llegadaComun: string): string {
  return llegadaComun !== "" && mesesLlegada(fechaCompra).includes(llegadaComun) ? llegadaComun : mesPorDefecto(fechaCompra);
}

// ─── Avisos y errores de la API ───

const ETIQUETA_AVISO_CAPTURA: Record<CodigoAvisoCaptura, string> = {
  sin_reparto: "Sin reparto aprobado: el borrador se guarda, pero no se podrá confirmar hasta aprobarlo en Marcas al barrer.",
  miembro_resuelto: "La marca es parte de un conjunto: se registró con la marca cabeza.",
  directo_con_regla: "Directo a la marca: la regla intercompany del nodo ya reparte una parte directo.",
  directo_sin_regla: "Directo a la marca sin regla intercompany para ese nodo.",
  entrega_pasada: "Alguna entrega es de un mes ya cerrado: quedará vencida hasta confirmar su ingreso.",
  viaje_no_asignado: "La compra se guardó, pero no se pudo asignar al viaje: asígnalo desde el detalle.",
  exceso_no_evaluado: "No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual.",
  proveedor_sin_contacto: "La compra quedó en borrador. El proveedor no tiene un contacto con teléfono y correo: complétalo antes de emitir la OC.",
};

/** «Línea 2: BETA no tiene reparto aprobado…» (el detalle de la API si lo trae; si no, el texto del aviso). */
export function textoAvisoCaptura(a: AvisoCapturaApi): string {
  const texto = a.detalle ?? ETIQUETA_AVISO_CAPTURA[a.aviso];
  return a.linea === null ? texto : `Línea ${a.linea + 1}: ${texto}`;
}

/** Avisos de una línea guardada desde el detalle (la API los numera 0): sin el «Línea 1:» que confundiría. */
export const textoAvisoDeLinea = (a: AvisoCapturaApi): string => a.detalle ?? ETIQUETA_AVISO_CAPTURA[a.aviso];

export const TEXTO_AVISO_EDICION: Record<AvisoEdicion, string> = {
  vuelve_a_confirmada: "La compra tenía todo recibido y ahora queda saldo pendiente: vuelve a «Confirmada».",
  reparto_actualizado: "El lote se repartió con el reparto vigente de hoy.",
  recepciones_reclasificadas: "Los ingresos ya registrados pasan a contar en la nueva línea de producto.",
  moneda_sin_conversion: "Cambiaste la moneda: los costos no se convierten, revisa los costos unitarios.",
  clave_otro_proveedor: "La compra tenía líneas importadas: si reimportas el archivo original con el proveedor anterior se crearán líneas nuevas.",
};

/** Los avisos de una edición (de la compra y de la línea) en texto. */
export function textosRespuestaEdicion(r: Pick<RespuestaEdicionApi, "avisos_edicion" | "detalle_avisos" | "avisos">): string[] {
  const salida = r.avisos_edicion.map((a) => {
    if (a === "reparto_actualizado" && r.detalle_avisos.reparto_actualizado) {
      const { de, a: hacia } = r.detalle_avisos.reparto_actualizado;
      return de === null ? `El lote se repartió con la versión ${hacia} del reparto.` : `El lote se repartió con la versión ${hacia} (antes tenía la ${de}).`;
    }
    return TEXTO_AVISO_EDICION[a];
  });
  return [...salida, ...r.avisos.map(textoAvisoDeLinea)];
}

/** El índice de la línea que rechazó la API en `POST /api/compras` (`detalle.linea`), o `null`. */
export function lineaDelError(detalle: Record<string, unknown> | null | undefined): number | null {
  const d = detalle?.detalle;
  if (d && typeof d === "object" && "linea" in d && typeof (d as { linea: unknown }).linea === "number") return (d as { linea: number }).linea;
  return null;
}

/**
 * Cómo cuenta en el flujo una compra antes de su OC (ficha 08i §3.4; 08j §5.3, decisión 473): UNA sola constante, que usan `textoCompraCreada`,
 * la ayuda de «Nueva compra», el aviso fijo del recuadro del hueco y el importador. Desde 08j suma como compra sin OC (por defecto; el Flujo
 * tiene el interruptor «Incluir compras sin OC»); con la OC pasa a contar como firme. Ningún otro archivo de `src/components/compras` escribe
 * este texto (R-13).
 */
const cuandoCuenta = (plural: boolean): string => `Hasta que se emita su OC, ${plural ? "suman en el flujo como compras sin OC" : "suma en el flujo como compra sin OC"}`;
export const TEXTO_CUANDO_CUENTA = cuandoCuenta(false);
/** La variante en plural de la misma fuente (el importador habla de «las compras nuevas»). */
export const TEXTO_CUANDO_CUENTAN = cuandoCuenta(true);

const enFrase = (t: string): string => `${t.charAt(0).toLowerCase()}${t.slice(1)}`;
/** `TEXTO_CUANDO_CUENTA` en mitad de una frase (con minúscula inicial). */
export const textoCuandoCuentaEnFrase = (): string => enFrase(TEXTO_CUANDO_CUENTA);
/** `TEXTO_CUANDO_CUENTAN` en mitad de una frase (con minúscula inicial). */
export const textoCuandoCuentanEnFrase = (): string => enFrase(TEXTO_CUANDO_CUENTAN);

/** «C-000123 quedó en Negociación. Cuando esté lista, envíala a aprobación: hasta que se emita su OC, suma en el flujo como compra sin OC.» */
export const textoCompraCreada = (numero: string): string => `${numero} quedó en Negociación. Cuando esté lista, envíala a aprobación: ${textoCuandoCuentaEnFrase()}.`;

// ─── Confirmar ───

/** «Al confirmar, C-000123 entra al flujo: 1 200 u entre nov-2026 y ene-2027.» */
export function textoEntraAlFlujo(numero: string, v: Pick<VistaPreviaConfirmarApi, "unidades" | "llegadas">): string {
  const cuando = v.llegadas === null ? "" : v.llegadas.desde === v.llegadas.hasta ? ` en ${mesLargo(v.llegadas.desde)}` : ` entre ${mesLargo(v.llegadas.desde)} y ${mesLargo(v.llegadas.hasta)}`;
  return `Al confirmar, ${numero} entra al flujo: ${unidades(v.unidades)} u${cuando}.`;
}

/** «HOMBRE · URBANO · DENIM × RECONOCIDO · nov-2026 · IMI 15,1 · 1 127 u sobre el tope». */
export const textoExcesoFila = (f: Pick<ExcesoFilaApi, "fila" | "periodo" | "imi" | "exceso">): string =>
  `${f.fila} · ${mesLargo(f.periodo)} · IMI ${imi(f.imi)} · ${unidades(f.exceso)} u sobre el tope`;

/** El número (desde 1) de una línea de la compra por su id; `null` si ya no está. */
export const numeroDeLinea = (compra: Pick<CompraApi, "lineas">, lineaId: string): number | null => {
  const i = compra.lineas.findIndex((l) => l.id === lineaId);
  return i < 0 ? null : i + 1;
};

/** «La línea 2 (BETA al barrer) no tiene reparto aprobado en Marcas al barrer: apruébalo o cámbiala a específica». */
export function textoSinReparto(compra: Pick<CompraApi, "lineas">, s: { linea_id: string; marca: string }): string {
  const n = numeroDeLinea(compra, s.linea_id);
  return `${n === null ? "Una línea" : `La línea ${n}`} (${s.marca} al barrer) no tiene reparto aprobado en Marcas al barrer: apruébalo o cámbiala a específica.`;
}

/** «La línea 2 se repartirá con la versión 3 (el borrador tenía la 2)». */
export function textoRepartoActualizado(compra: Pick<CompraApi, "lineas">, r: { linea_id: string; de: number | null; a: number }): string {
  const n = numeroDeLinea(compra, r.linea_id);
  const quien = n === null ? "Un lote" : `La línea ${n}`;
  return r.de === null ? `${quien} se repartirá con la versión ${r.a} (el borrador no tenía reparto).` : `${quien} se repartirá con la versión ${r.a} (el borrador tenía la ${r.de}).`;
}

/** Qué pide el botón «Confirmar compra»: bloqueado si hay lotes sin reparto; justificación (1 a 300) si la compra sube el exceso. */
export function estadoConfirmar(v: Pick<VistaPreviaConfirmarApi, "excede_tope" | "sin_reparto"> | null, justificacion: string): { habilitado: boolean; pideJustificacion: boolean; error: string | null } {
  if (v === null) return { habilitado: false, pideJustificacion: false, error: null };
  if (v.sin_reparto.length > 0) return { habilitado: false, pideJustificacion: false, error: null };
  const pide = v.excede_tope.length > 0;
  const t = justificacion.trim();
  if (pide && t === "") return { habilitado: false, pideJustificacion: true, error: null };
  if (t.length > MAX_JUSTIFICACION_EXCESO) return { habilitado: false, pideJustificacion: pide, error: `La justificación no puede superar ${MAX_JUSTIFICACION_EXCESO} caracteres.` };
  return { habilitado: true, pideJustificacion: pide, error: null };
}
