import { ErrorApi } from "@/lib/api-client";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { claveCorreccion, type CorreccionImportar } from "@/lib/compras/esquemas";
import { claveProveedor } from "@/lib/compras/proveedores";
import type { CampoCorregible, CorreccionAplicadaApi, FilaOmitidaCompra, Mes, PorCorregirApi, ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { formatearNumero, mensajeError, plural } from "@/lib/formato";
import type { ErrorAltaRapidaMarcaApi, MarcaExistenteApi, MarcaParecidaApi } from "@/lib/marcas/tipos-api";
import { MOTIVOS_PROVEEDOR_POR_RESOLVER, type ResolucionImportacion } from "./vista-importar";

/**
 * Lo puro de la pantalla del importador que corrige (ficha 08n §4.2 a §4.5): el estado en memoria de las correcciones (una sola lista con las
 * resoluciones de proveedor de la 08k), su firma, el cuerpo que viaja, los textos del resumen, de «Aplicar», de las tarjetas y de la tabla, el
 * editor de entregas, el atajo de marca para la compra, la espera de 800 ms con «solo la respuesta más reciente» y el umbral de 2 000 filas.
 * Sin React ni navegador: lo prueban `tests/compras.pantalla.importar-correcciones.test.ts` (R23).
 */

// ─── Estado en memoria (§4.5) ───

/** Hasta cuántas filas la vista previa se rehace sola tras cada corrección (I9). Con más, [Revisar de nuevo (n)]. */
export const UMBRAL_PREVIA_AUTOMATICA = 2_000;
/** La espera antes de pedir la vista previa: varias correcciones seguidas van en una sola petición (decisión 548). */
export const ESPERA_PREVIA_MS = 800;

/** Una corrección hecha en pantalla, con lo que la pantalla necesita para mostrarla («Se usará BRISSA (VALOR) · 30 filas»). */
export type CorreccionPantalla = {
  campo: CampoCorregible;
  /** `claveCorreccion(cuerpo)`: la misma clave del grupo de `por_corregir` que resuelve. */
  clave: string;
  /** Lo que viaja en `correcciones`. */
  cuerpo: CorreccionImportar;
  /** Lo que se usará: «BRISSA (VALOR)», «2026-12», «HOMBRE · URBANO · DENIM», «sin embarque»… */
  texto: string;
  /** Lo que traía el archivo: «"BRISA"», «la fila 12». */
  antes: string;
  /** Las filas que esperaban esta corrección cuando se hizo (la tabla dice «Corregida: …» en ellas). */
  filas: readonly number[];
  /** El grupo de «por corregir» que resolvió, tal como era (para [Cambiar] cuando ya no aparece en la vista previa). No entra en la firma. */
  grupo?: PorCorregirApi;
};

/** La lista única del importador (§4.5): las resoluciones de proveedor de la 08k y las correcciones de la 08n. */
export type CorreccionImportacion = ({ campo: "proveedor" } & ResolucionImportacion) | CorreccionPantalla;

export const esDeProveedor = (c: CorreccionImportacion): c is { campo: "proveedor" } & ResolucionImportacion => c.campo === "proveedor";

/** Arma una corrección de pantalla con su clave. */
export function crearCorreccion(cuerpo: CorreccionImportar, datos: { texto: string; antes: string; filas: readonly number[] }): CorreccionPantalla {
  return { campo: cuerpo.campo, clave: claveCorreccion(cuerpo), cuerpo, texto: datos.texto, antes: datos.antes, filas: [...datos.filas] };
}

/** La clave de cada elemento de la lista: la del proveedor (como la API, `claveProveedor`) o la de la corrección. */
export const claveDe = (c: CorreccionImportacion): string => (esDeProveedor(c) ? `proveedor|${claveProveedor(c.nombre)}` : c.clave);

/** La lista con estas correcciones puestas: cada una reemplaza a la que ya hubiera en el mismo lugar (misma clave). */
export function conCorreccion(lista: readonly CorreccionImportacion[], nuevas: CorreccionImportacion | readonly CorreccionImportacion[]): CorreccionImportacion[] {
  const arr = Array.isArray(nuevas) ? nuevas : [nuevas as CorreccionImportacion];
  const claves = new Set(arr.map(claveDe));
  return [...lista.filter((c) => !claves.has(claveDe(c))), ...arr];
}

/** La lista sin la corrección de esa clave («Quitar corrección»: las filas vuelven a lo que dice el archivo). */
export const sinCorreccion = (lista: readonly CorreccionImportacion[], clave: string): CorreccionImportacion[] => lista.filter((c) => claveDe(c) !== clave);

export const resolucionesDe = (lista: readonly CorreccionImportacion[]): ResolucionImportacion[] =>
  lista.filter(esDeProveedor).map((c) => ({ nombre: c.nombre, proveedor: c.proveedor }));
export const correccionesDe = (lista: readonly CorreccionImportacion[]): CorreccionPantalla[] => lista.filter((c): c is CorreccionPantalla => !esDeProveedor(c));

/** JSON con las claves ordenadas (para que dos objetos iguales den la misma firma sin importar el orden en que se armaron). */
function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

/** La firma de un elemento: su clave y lo elegido. */
const firmaDe = (c: CorreccionImportacion): string => (esDeProveedor(c) ? `${claveDe(c)}=${c.proveedor.id}` : `${c.clave}=${canonico(c.cuerpo)}`);

/** Clave → firma de cada elemento (para contar las pendientes de revisar). */
export const firmasPorClave = (lista: readonly CorreccionImportacion[]): Record<string, string> => Object.fromEntries(lista.map((c) => [claveDe(c), firmaDe(c)]));

/**
 * §4.5: la firma de todas las correcciones (las de proveedor también), ordenada y canónica: no depende del orden en que se hicieron, y poner,
 * cambiar o quitar una la cambia. Entra en la firma de la vista previa: con otra firma hay que previsualizar de nuevo antes de aplicar.
 */
export const firmaCorrecciones = (lista: readonly CorreccionImportacion[]): string => lista.map(firmaDe).sort().join(";");

/** Lo que viaja en el cuerpo: las de proveedor en `resoluciones_proveedor` (como en la 08k) y las demás en `correcciones`; vacías no viajan. */
export function cuerpoImportar(lista: readonly CorreccionImportacion[]): { resoluciones_proveedor?: { nombre: string; proveedor_id: string }[]; correcciones?: CorreccionImportar[] } {
  const prov = resolucionesDe(lista);
  const corr = correccionesDe(lista);
  return {
    ...(prov.length > 0 ? { resoluciones_proveedor: prov.map((r) => ({ nombre: r.nombre, proveedor_id: r.proveedor.id })) } : {}),
    ...(corr.length > 0 ? { correcciones: corr.map((c) => c.cuerpo) } : {}),
  };
}

/** Cuántas correcciones cambiaron (puestas, cambiadas o quitadas) desde la vista previa vigente: el número de [Revisar de nuevo (n)]. */
export function pendientesDeRevisar(antes: Readonly<Record<string, string>>, ahora: Readonly<Record<string, string>>): number {
  const claves = new Set([...Object.keys(antes), ...Object.keys(ahora)]);
  let n = 0;
  for (const k of claves) if (antes[k] !== ahora[k]) n++;
  return n;
}

/** I9: con más de 2 000 filas la vista previa no se rehace sola. */
export const previaAutomatica = (filas: number): boolean => filas <= UMBRAL_PREVIA_AUTOMATICA;

export const textoRevisarDeNuevo = (n: number): string => `Revisar de nuevo (${formatearNumero(n)})`;

/** QA H5 de la 08n: la vista previa automática con estas correcciones falló (429, 413, 400…): su firma es la de ahora. */
export const previaNoSeRehizo = (firmaFallida: string | null, firmaActual: string): boolean => firmaFallida !== null && firmaFallida === firmaActual;

/** El texto sobre la vista previa desactualizada (hasta 2 000 filas): se está rehaciendo o, si falló, que no se pudo (el motivo sale arriba). */
export const textoPreviaRehaciendo = (fallo: boolean): string =>
  fallo
    ? "No se pudo rehacer la previsualización con tus correcciones (el motivo está arriba). Lo que ves no las incluye: pulsa «Previsualizar» para intentarlo de nuevo."
    : "Rehaciendo la previsualización con tus correcciones…";

/** §4.5: «Tienes 4 correcciones sin aplicar. Si sales, se pierden.» */
export const textoAvisoSalida = (n: number): string => `Tienes ${plural(n, "corrección sin aplicar", "correcciones sin aplicar")}. Si sales, se pierden.`;

// ─── Espera y «solo la más reciente» (§4.5, decisión 548) ───

type Reloj = { poner: (fn: () => void, ms: number) => unknown; quitar: (t: unknown) => void };
const RELOJ: Reloj = { poner: (fn, ms) => setTimeout(fn, ms), quitar: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };

/**
 * Junta varias peticiones seguidas en una sola: `programar(v)` espera `espera` ms y manda solo el último valor. `cancelar()` la descarta (otro
 * archivo, otra hoja). `pendiente()`: hay una esperando.
 */
export function crearProgramadorPrevia<T>(enviar: (v: T) => void, espera: number = ESPERA_PREVIA_MS, reloj: Reloj = RELOJ) {
  let t: unknown = null;
  return {
    programar(v: T) {
      if (t !== null) reloj.quitar(t);
      t = reloj.poner(() => {
        t = null;
        enviar(v);
      }, espera);
    },
    cancelar() {
      if (t !== null) reloj.quitar(t);
      t = null;
    },
    pendiente: () => t !== null,
  };
}

/** Turnos de las vistas previas: cada envío toma uno y, al volver, solo se pinta si sigue siendo el último (las anteriores se descartan). */
export function crearTurnos() {
  let n = 0;
  return { nuevo: () => ++n, vigente: (k: number) => k === n, invalidar: () => void n++ };
}

// ─── Textos del reporte (§4.2) ───

/** Las filas que se corrigen en pantalla: las de algún grupo de `por_corregir` y las que esperan su proveedor (08k). */
export function filasCorregiblesAqui(r: Pick<ReporteImportacionComprasApi, "omitidas" | "por_corregir">): Set<number> {
  const s = new Set<number>();
  for (const g of r.por_corregir ?? []) for (const f of g.filas) s.add(f);
  for (const o of r.omitidas) if (MOTIVOS_PROVEEDOR_POR_RESOLVER.has(o.motivo)) s.add(o.fila);
  return s;
}

/**
 * La línea del resumen: «12 filas con errores: 10 se corrigen aquí (en 4 correcciones) y 2 hay que corregirlas en el archivo.» Las
 * correcciones son los grupos de «Por corregir» más los proveedores por resolver. `null` sin filas con errores.
 */
export function textoResumenErrores(r: Pick<ReporteImportacionComprasApi, "omitidas" | "por_corregir" | "proveedores_por_resolver">): string | null {
  const total = new Set(r.omitidas.map((o) => o.fila)).size;
  if (total === 0) return null;
  const omitidas = new Set(r.omitidas.map((o) => o.fila));
  const aqui = [...filasCorregiblesAqui(r)].filter((f) => omitidas.has(f)).length;
  const archivo = total - aqui;
  const correcciones = (r.por_corregir ?? []).length + (r.proveedores_por_resolver ?? []).length;
  const cabeza = plural(total, "fila con errores", "filas con errores");
  const enCorrecciones = `(en ${plural(correcciones, "corrección", "correcciones")})`;
  if (aqui === 0) return `${cabeza}: ${total === 1 ? "hay que corregirla" : "hay que corregirlas"} en el archivo.`;
  if (archivo === 0) return `${cabeza}: ${total === 1 ? "se corrige aquí" : "todas se corrigen aquí"} ${enCorrecciones}.`;
  return `${cabeza}: ${formatearNumero(aqui)} se ${aqui === 1 ? "corrige" : "corrigen"} aquí ${enCorrecciones} y ${formatearNumero(archivo)} hay que ${archivo === 1 ? "corregirla" : "corregirlas"} en el archivo.`;
}

/** «Aplicar · 2 filas quedan fuera» (§4.2): todas las filas omitidas, de proveedores y de lo demás. Sin omitidas, «Aplicar». */
export function textoAplicarImportacion(r: Pick<ReporteImportacionComprasApi, "omitidas">): string {
  const n = new Set(r.omitidas.map((o) => o.fila)).size;
  if (n === 0) return "Aplicar";
  return `Aplicar · ${n === 1 ? "1 fila queda fuera" : `${formatearNumero(n)} filas quedan fuera`}`;
}

/** §3.1 (I2): «38 fechas se leyeron como su mes». */
export const textoFechasLeidas = (n: number): string => (n === 1 ? "1 fecha se leyó como su mes" : `${formatearNumero(n)} fechas se leyeron como su mes`);

const ETIQUETA_CAMPO: Record<CampoCorregible, string> = {
  marca: "marca",
  gml: "género, mundo y línea",
  llegada: "llegada",
  entregas: "entregas",
  viaje: "viaje",
  embarque: "embarque",
};

/** §4.5: «Se aplicaron 4 correcciones: marca "BRISA" → BRISSA (30 filas); …». `null` sin correcciones aplicadas. */
export function textoCorreccionesAplicadas(aplicadas: readonly CorreccionAplicadaApi[]): string | null {
  if (aplicadas.length === 0) return null;
  const partes = aplicadas.map((a) => `${ETIQUETA_CAMPO[a.campo]} ${a.antes} → ${a.despues} (${plural(a.filas, "fila", "filas")})`);
  return `Se ${aplicadas.length === 1 ? "aplicó 1 corrección" : `aplicaron ${formatearNumero(aplicadas.length)} correcciones`}: ${partes.join("; ")}.`;
}

/** El botón de cada control (§4.2 y §4.3). */
export const TEXTO_BOTON_CORREGIR: Record<CampoCorregible, string> = {
  marca: "Elegir marca",
  gml: "Elegir género, mundo y línea",
  llegada: "Poner el mes",
  entregas: "Editar entregas",
  viaje: "Elegir viaje",
  embarque: "Elegir embarque",
};

/** Si el grupo es de una fila (celda vacía, entregas) o de un texto (lote). */
export const esPorFila = (d: PorCorregirApi["donde"]): d is { fila: number; referencia: string; linea_ordinal: string } => "fila" in d;

/** El texto del archivo de un grupo de lote («BRISA», «HOMBRE · URBNO · DENIM», «EMB-PRUEBA»); vacío si es por fila. */
export function textoDelGrupo(g: Pick<PorCorregirApi, "donde">): string {
  const d = g.donde;
  if (esPorFila(d)) return "";
  const v = d.valor;
  if (typeof v === "string") return v;
  return [v.genero, v.mundo, v.linea, v.equivalencia].map((x) => x.trim()).filter((x) => x !== "").join(" · ");
}

const cuantasFilas = (n: number) => (n === 1 ? "1 fila" : `${formatearNumero(n)} filas`);

/**
 * El título de una tarjeta (§4.2): «La marca «BRISA» no existe · 30 filas», «"URBNO" no es un mundo (HOMBRE · URBNO · DENIM) · 8 filas», «El
 * embarque «EMB-PRUEBA» no existe · 12 filas de 2026-12».
 */
export function tituloGrupo(g: PorCorregirApi): string {
  const n = g.filas.length;
  const texto = textoDelGrupo(g);
  const filaN = esPorFila(g.donde) ? g.donde.fila : null;
  const alcance = cuantasFilas(n);
  if (g.motivo === "correccion_invalida") return `La corrección de ${ETIQUETA_CAMPO[g.campo]} ${filaN !== null ? `de la fila ${filaN}` : `para «${texto}»`} ya no vale · ${alcance}`;
  switch (g.campo) {
    case "marca":
      if (filaN !== null) return g.motivo === "agrupacion_desconocida" ? `La fila ${filaN} es por una agrupación que no existe` : `La fila ${filaN} no dice la marca`;
      return `La marca «${texto}» ${g.motivo === "marca_inactiva" ? "está desactivada" : "no existe"} · ${alcance}`;
    case "gml": {
      if (filaN !== null) return `La fila ${filaN} no dice el género, el mundo ni la línea`;
      const v = (g.donde as { valor: { genero: string; mundo: string; linea: string } }).valor;
      const pieza: Partial<Record<string, [string, string]>> = {
        genero_desconocido: [v.genero, "un género"],
        mundo_desconocido: [v.mundo, "un mundo"],
        linea_desconocida: [v.linea, "una línea"],
      };
      const p = pieza[g.motivo];
      return p ? `«${p[0].trim()}» no es ${p[1]} (${texto}) · ${alcance}` : `Género, mundo y línea por corregir (${texto}) · ${alcance}`;
    }
    case "llegada":
      return `LLEGADA «${texto}» no es un mes · ${alcance}`;
    case "entregas":
      return `Las entregas de la fila ${filaN ?? g.filas[0]} no se pueden leer`;
    case "viaje":
      return `El viaje «${texto}» ${g.motivo === "viaje_cancelado" ? "está cancelado" : "no existe"} · ${alcance}`;
    case "embarque": {
      const mes = g.campo === "embarque" ? g.mes : null;
      const que = g.motivo === "embarque_no_editable" ? "está cancelado o recibido" : g.motivo === "llegada_distinta_del_embarque" ? "es de otro mes" : "no existe";
      return `El embarque «${texto}» ${que} · ${alcance}${mes ? ` de ${mes}` : ""}`;
    }
  }
}

/**
 * Arriba de cada control, a qué filas aplica (§4.3): «Fila 1 · Textiles del Sur · PO-5001 · línea 1» o «30 filas con la marca «BRISA»».
 * `omitida`: la fila omitida (para el proveedor) cuando el grupo es de una fila.
 */
export function alcanceGrupo(g: PorCorregirApi, omitida?: Pick<FilaOmitidaCompra, "proveedor" | "referencia" | "linea_ordinal">): string {
  if (esPorFila(g.donde)) {
    const d = g.donde;
    return [`Fila ${d.fila}`, omitida?.proveedor, d.referencia || omitida?.referencia, `línea ${d.linea_ordinal || omitida?.linea_ordinal || "?"}`].filter((x) => x !== undefined && x !== "").join(" · ");
  }
  const texto = textoDelGrupo(g);
  const n = cuantasFilas(g.filas.length);
  switch (g.campo) {
    case "marca":
      return `${n} con la marca «${texto}»`;
    case "gml":
      return `${n} con «${texto}»`;
    case "llegada":
      return `${n} con LLEGADA «${texto}»`;
    case "viaje":
      return `${n} con el viaje «${texto}»`;
    case "embarque":
      return `${n} con el embarque «${texto}»${g.campo === "embarque" && g.mes ? ` que llegan en ${g.mes}` : ""}`;
    default:
      return n;
  }
}

/** «Se usará BRISSA (VALOR) · 30 filas» (§4.2). */
export const textoCorreccionHecha = (c: Pick<CorreccionPantalla, "texto" | "filas">): string => `Se usará ${c.texto} · ${cuantasFilas(c.filas.length)}`;

/** Fila → grupos de «por corregir» en que está (la columna «Corregir» de la tabla). */
export function gruposPorFila(porCorregir: readonly PorCorregirApi[]): Map<number, PorCorregirApi[]> {
  const m = new Map<number, PorCorregirApi[]>();
  for (const g of porCorregir) for (const f of g.filas) m.set(f, [...(m.get(f) ?? []), g]);
  return m;
}

/** Fila → correcciones hechas que la tocaban cuando se hicieron («Corregida: BRISSA»). */
export function correccionesPorFila(lista: readonly CorreccionImportacion[]): Map<number, CorreccionPantalla[]> {
  const m = new Map<number, CorreccionPantalla[]>();
  for (const c of correccionesDe(lista)) for (const f of c.filas) m.set(f, [...(m.get(f) ?? []), c]);
  return m;
}

/** Los grupos de lote de dos o más filas (las tarjetas de «Por corregir»), primero los de más filas (§4.2). */
export const gruposEnTarjeta = (porCorregir: readonly PorCorregirApi[]): PorCorregirApi[] =>
  porCorregir.filter((g) => g.filas.length >= 2).sort((a, b) => b.filas.length - a.filas.length || a.filas[0] - b.filas[0]);

/** Los campos que admiten una corrección por fila (§3.2): marca y GML. Llegada, viaje y embarque van solo por valor. */
export const admiteSoloEstaFila = (campo: CampoCorregible): boolean => campo === "marca" || campo === "gml";

/**
 * «Corregir solo esta fila» (§4.4): el mismo grupo, pero para una fila (`donde` por fila con su REFERENCIA y LINEA_ORDINAL). La corrección por
 * fila manda sobre la del lote en esa fila.
 */
export function grupoSoloFila<G extends PorCorregirApi>(g: G, fila: Pick<FilaOmitidaCompra, "fila" | "referencia" | "linea_ordinal">): G {
  const donde = { fila: fila.fila, referencia: fila.referencia.trim(), linea_ordinal: fila.linea_ordinal.trim() };
  return { ...g, donde, filas: [fila.fila], clave: claveCorreccion({ campo: g.campo, donde } as Pick<CorreccionImportar, "campo" | "donde">) };
}

/** La `donde` de una corrección a partir del grupo (el grupo y su corrección comparten clave). */
export const dondeDeGrupo = (g: PorCorregirApi) => g.donde as CorreccionImportar["donde"];

// ─── Marca (§4.3) ───

/**
 * M7: una marca creada con el mismo texto que trae el archivo no guarda corrección («BRISA → BRISA» sería ruido): basta con previsualizar de
 * nuevo y las filas entran solas. Un grupo por fila (celda vacía) siempre la guarda.
 */
export function debeGuardarCorreccionMarca(g: Pick<PorCorregirApi, "donde">, nombreMarca: string): boolean {
  if (esPorFila(g.donde)) return true;
  return normalizarNombre(textoDelGrupo(g)) !== normalizarNombre(nombreMarca);
}

/** «BRISSA (VALOR)»: el texto de una marca elegida. */
export const textoMarca = (m: { nombre: string; agrupacion?: { nombre: string } | null }): string => (m.agrupacion?.nombre ? `${m.nombre} (${m.agrupacion.nombre})` : m.nombre);

/** La corrección de marca de un grupo. */
export function correccionMarca(g: PorCorregirApi, marca: { id: string; nombre: string; agrupacion?: { nombre: string } | null }): CorreccionPantalla {
  const antes = esPorFila(g.donde) ? `la fila ${g.donde.fila}` : `«${textoDelGrupo(g)}»`;
  return crearCorreccion({ campo: "marca", donde: dondeDeGrupo(g) as Extract<CorreccionImportar, { campo: "marca" }>["donde"], marca_id: marca.id }, { texto: textoMarca(marca), antes, filas: g.filas });
}

/**
 * M3 (§4.3, §9 o): las otras filas de la misma compra (mismo PROVEEDOR y REFERENCIA) con MARCA vacía que fallan por la marca, para «Usar
 * BRISSA también en las otras 6 filas sin marca de PO-5005». Son los grupos de marca por fila de esas filas (sin la de `fila`).
 */
export function gruposAtajoCompra(fila: number, porCorregir: readonly PorCorregirApi[], omitidas: readonly Pick<FilaOmitidaCompra, "fila" | "proveedor" | "referencia">[]): PorCorregirApi[] {
  const porNumero = new Map(omitidas.map((o) => [o.fila, o]));
  const base = porNumero.get(fila);
  if (!base) return [];
  const misma = (o: Pick<FilaOmitidaCompra, "proveedor" | "referencia"> | undefined) => o !== undefined && claveProveedor(o.proveedor) === claveProveedor(base.proveedor) && o.referencia.trim() === base.referencia.trim();
  return porCorregir.filter((g) => g.campo === "marca" && esPorFila(g.donde) && g.donde.fila !== fila && g.motivo !== "agrupacion_desconocida" && misma(porNumero.get(g.donde.fila))).sort((a, b) => a.filas[0] - b.filas[0]);
}

/** «Usar BRISSA también en las otras 6 filas sin marca de PO-5005». */
export const textoAtajoCompra = (marca: string, n: number, referencia: string): string =>
  `Usar ${marca} también en ${n === 1 ? "la otra fila" : `las otras ${formatearNumero(n)} filas`} sin marca de ${referencia}`;

// ─── Editor de entregas (§4.3) ───

export type FilaEditorEntregas = { mes: string; unidades: string };

const entero = (t: string): number | null => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : null);

/** Con lo que se abre el editor: la sugerencia del servidor (en la captura de Javier, 2026-12 con 500) o una fila vacía. */
export function inicialEditorEntregas(g: Pick<Extract<PorCorregirApi, { campo: "entregas" }>, "sugerencia" | "con_embarque">): FilaEditorEntregas[] {
  const filas = g.sugerencia.map((s) => ({ mes: s.periodo, unidades: s.unidades === null ? "" : String(s.unidades) }));
  const salida = filas.length > 0 ? filas : [{ mes: "", unidades: "" }];
  return g.con_embarque ? salida.slice(0, 1) : salida;
}

export type EstadoEditorEntregas = {
  suma: number;
  /** La suma cuadra con las UNIDADES de la fila (o no se conocen). */
  cuadra: boolean;
  /** «Suman 300 de 500 unidades.» */
  texto: string;
  /** El primer problema (adonde va el foco al pulsar [Usar estas entregas]); `null` si se puede usar. */
  problema: { indice: number; campo: "mes" | "unidades"; texto: string } | null;
};

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** La suma en vivo, si cuadra y el primer problema (un mes vacío, unas unidades que no son un entero, la suma, el embarque). */
export function estadoEditorEntregas(filas: readonly FilaEditorEntregas[], total: number | null, conEmbarque: boolean): EstadoEditorEntregas {
  const suma = filas.reduce((a, f) => a + (entero(f.unidades) ?? 0), 0);
  const cuadra = total === null || suma === total;
  const texto = total === null ? `Suman ${formatearNumero(suma)} unidades.` : `Suman ${formatearNumero(suma)} de ${formatearNumero(total)} unidades.`;
  let problema: EstadoEditorEntregas["problema"] = null;
  for (const [i, f] of filas.entries()) {
    if (!MES_VALIDO.test(f.mes)) {
      problema = { indice: i, campo: "mes", texto: `Falta el mes de la entrega ${i + 1}.` };
      break;
    }
    const u = entero(f.unidades);
    if (u === null || u < 1) {
      problema = { indice: i, campo: "unidades", texto: `Las unidades de la entrega ${i + 1} tienen que ser un entero mayor que cero.` };
      break;
    }
  }
  if (!problema && conEmbarque && new Set(filas.map((f) => f.mes)).size > 1) problema = { indice: 1, campo: "mes", texto: "Con embarque, la línea lleva una sola entrega." };
  if (!problema && !cuadra) problema = { indice: 0, campo: "unidades", texto: `${texto.replace(/\.$/, "")}: tienen que sumar ${formatearNumero(total ?? 0)}.` };
  return { suma, cuadra, texto, problema };
}

/** [Repartir en partes iguales] entre los meses escritos; el resto, al primero (§4.3). Las filas sin mes no cambian. */
export function repartirIguales(filas: readonly FilaEditorEntregas[], total: number): FilaEditorEntregas[] {
  const conMes = filas.map((f, i) => ({ f, i })).filter(({ f }) => f.mes !== "");
  if (conMes.length === 0) return [...filas];
  const base = Math.floor(total / conMes.length);
  const resto = total - base * conMes.length;
  const primero = conMes[0].i;
  return filas.map((f, i) => (f.mes === "" ? f : { ...f, unidades: String(i === primero ? base + resto : base) }));
}

/** [Todo en un mes]: una sola entrega con todas las unidades, en el primer mes escrito (o vacío para elegirlo). */
export function todoEnUnMes(filas: readonly FilaEditorEntregas[], total: number | null): FilaEditorEntregas[] {
  const mes = filas.find((f) => f.mes !== "")?.mes ?? "";
  return [{ mes, unidades: total === null ? (filas[0]?.unidades ?? "") : String(total) }];
}

/** Lo que viaja en la corrección: un mes repetido se funde en una sola entrega. */
export function entregasDelEditor(filas: readonly FilaEditorEntregas[]): { periodo: Mes; unidades: number }[] {
  const m = new Map<string, number>();
  for (const f of filas) m.set(f.mes, (m.get(f.mes) ?? 0) + (entero(f.unidades) ?? 0));
  return [...m].map(([periodo, unidades]) => ({ periodo, unidades }));
}

/** «2026-11:300;2026-12:200» o «2026-12» (lo que se reescribe en la fila). */
export const textoEntregas = (e: readonly { periodo: Mes; unidades: number }[]): string => (e.length === 1 ? e[0].periodo : e.map((x) => `${x.periodo}:${x.unidades}`).join(";"));

// ─── Alta rápida de marca (§3.3, §4.3) ───

/** Qué hace el diálogo de alta tras una respuesta de error de `POST /api/marcas/alta-rapida`. */
export type AccionErrorAltaMarca =
  | { tipo: "usar"; marca: MarcaExistenteApi; aviso: string }
  | { tipo: "parecidas"; parecidas: MarcaParecidaApi[]; aviso: string }
  | { tipo: "error"; mensaje: string };

/**
 * `409 marca_existente` activa: se usa esa y se dice («BRISSA ya existe (VALOR): se usará esa.»); desactivada, se explica y se conserva lo
 * escrito. `409 marca_parecida`: la lista «¿Es alguna de estas?» dentro del mismo diálogo. Lo demás (`codigo_en_uso`, `marca_generica`,
 * `agrupacion_inactiva`, `marca_cambio`, `429`, `404`, `400`, sin conexión) se explica con el mensaje de la API y se conserva lo escrito.
 */
export function accionErrorAltaMarca(e: unknown): AccionErrorAltaMarca {
  if (e instanceof ErrorApi && e.status === 409 && e.cuerpo) {
    const cuerpo = e.cuerpo as Partial<ErrorAltaRapidaMarcaApi> & { marca?: MarcaExistenteApi; parecidas?: MarcaParecidaApi[] };
    if (e.codigo === "marca_existente" && cuerpo.marca) return cuerpo.marca.activo ? { tipo: "usar", marca: cuerpo.marca, aviso: e.message } : { tipo: "error", mensaje: e.message };
    if (e.codigo === "marca_parecida" && Array.isArray(cuerpo.parecidas)) return { tipo: "parecidas", parecidas: cuerpo.parecidas, aviso: e.message };
  }
  return { tipo: "error", mensaje: mensajeError(e) };
}

/** Lo que se dice de una marca parecida: su agrupación, «cuenta como ALFA», «no admite UNA_MARCA», «mismo código, otro nombre» o «desactivada». */
export function detallesParecida(p: MarcaParecidaApi, conLote: boolean): string[] {
  const d = [p.agrupacion.nombre];
  if (p.cuenta_como) d.push(`cuenta como ${p.cuenta_como}`);
  if (conLote && !p.admite_lote) d.push("no admite UNA_MARCA");
  if (p.motivo === "mismo_codigo") d.push("mismo código, otro nombre");
  if (!p.activo) d.push("desactivada: pide a un planner que la reactive");
  return d;
}
