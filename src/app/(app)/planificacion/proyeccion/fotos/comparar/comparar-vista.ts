import { CLAVE_FUERA, aniosComunes } from "@/lib/proyeccion/comparar";
import { diaMesCorto } from "@/lib/proyeccion/comparar-excel";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { ComparacionApi, FilaComparacionApi, FotoApi, LadoComparacionApi, ListaFotosApi, NivelComparacion } from "@/lib/proyeccion/tipos-viva";
import { etiquetaTipoFoto } from "@/lib/proyeccion/viva-vista";

/**
 * 07k E2a (§12.5.5, §12.5.6, §12.5.8): lo que decide la pantalla Comparar sin React. PURO: estado de la URL, la consulta a
 * `GET /api/proyeccion/fotos/comparar`, migas, bajar un nivel, orden de la tabla, opciones de A y B y los enlaces desde Fotos y desde M14.
 * Toda la comparación la arma el servidor; aquí solo se navega y se ordena lo que ya llegó.
 */

export const RUTA_COMPARAR = "/planificacion/proyeccion/fotos/comparar";
export const API_COMPARAR = "/api/proyeccion/fotos/comparar";

export const NIVELES: readonly NivelComparacion[] = ["total", "genero", "genero_mundo", "gml", "fila"];

/** Todo lo que la pantalla guarda en la URL (§12.5.6: «Todo en la URL, para compartir el enlace»). `null` = el default del servidor. */
export type EstadoComparar = {
  a: string | null;
  b: string | null;
  anio: number | null;
  nivel: NivelComparacion;
  genero_id: string | null;
  mundo_id: string | null;
  gml_id: string | null;
  solo_cambios: boolean;
};

export const ESTADO_COMPARAR_VACIO: EstadoComparar = { a: null, b: null, anio: null, nivel: "total", genero_id: null, mundo_id: null, gml_id: null, solo_cambios: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: string | null | undefined): string | null => (v && UUID.test(v) ? v : null);

/**
 * La URL de la página → estado. Lo que no es válido se descarta (queda el default del servidor) en vez de provocar un `400`: un `nivel` desconocido
 * vuelve a `total` y `fila` sin `gml_id` baja a `gml` (la API exige la línea para ver sus filas).
 */
export function leerEstadoComparar(p: { get(nombre: string): string | null }): EstadoComparar {
  const nivelUrl = p.get("nivel");
  const gml = uuid(p.get("gml_id"));
  let nivel: NivelComparacion = NIVELES.includes(nivelUrl as NivelComparacion) ? (nivelUrl as NivelComparacion) : "total";
  if (nivel === "fila" && gml === null) nivel = "gml";
  const anio = p.get("anio");
  return {
    a: uuid(p.get("a")),
    b: uuid(p.get("b")),
    anio: anio && /^\d{4}$/.test(anio) ? Number(anio) : null,
    nivel,
    genero_id: uuid(p.get("genero_id")),
    mundo_id: uuid(p.get("mundo_id")),
    gml_id: gml,
    solo_cambios: p.get("solo_cambios") === "1",
  };
}

/** Estado → consulta (la misma para la página y para la API). Solo lleva lo que no es default, en un orden fijo. */
export function consultaComparar(e: EstadoComparar): string {
  const q = new URLSearchParams();
  if (e.a) q.set("a", e.a);
  if (e.b) q.set("b", e.b);
  if (e.anio !== null) q.set("anio", String(e.anio));
  if (e.nivel !== "total") q.set("nivel", e.nivel);
  if (e.genero_id) q.set("genero_id", e.genero_id);
  if (e.mundo_id) q.set("mundo_id", e.mundo_id);
  if (e.gml_id) q.set("gml_id", e.gml_id);
  if (e.solo_cambios) q.set("solo_cambios", "1");
  return q.toString();
}

const conConsulta = (base: string, q: string) => (q ? `${base}?${q}` : base);

export const urlApiComparar = (e: EstadoComparar): string => conConsulta(API_COMPARAR, consultaComparar(e));
export const urlPaginaComparar = (e: EstadoComparar): string => conConsulta(RUTA_COMPARAR, consultaComparar(e));

/** Enlace a Comparar desde otra pantalla (Fotos, M14, la cabecera de la viva). Lo que no llega queda en el default del servidor. */
export function urlComparar(p: Partial<EstadoComparar> = {}): string {
  return urlPaginaComparar({ ...ESTADO_COMPARAR_VACIO, ...p });
}

// ─── Navegar por el árbol ───

/** Hacia dónde baja un clic en la fila (§12.5.6), o `null` si no baja (nivel `fila` o el grupo «Fuera del árbol de hoy»). */
export function destinoAlBajar(e: EstadoComparar, f: Pick<FilaComparacionApi, "clave_nivel">): EstadoComparar | null {
  if (f.clave_nivel === CLAVE_FUERA) return null;
  switch (e.nivel) {
    case "total":
      return { ...e, nivel: "genero", genero_id: null, mundo_id: null, gml_id: null };
    case "genero":
      return { ...e, nivel: "genero_mundo", genero_id: f.clave_nivel, mundo_id: null, gml_id: null };
    case "genero_mundo": {
      const [g, m] = f.clave_nivel.split(".");
      if (!uuid(g) || !uuid(m)) return null;
      return { ...e, nivel: "gml", genero_id: g, mundo_id: m, gml_id: null };
    }
    case "gml":
      return uuid(f.clave_nivel) ? { ...e, nivel: "fila", gml_id: f.clave_nivel } : null;
    case "fila":
      return null;
  }
}

/** Qué se ve al bajar desde cada nivel (para el texto oculto del botón: «, ver por género»). */
export const TEXTO_AL_BAJAR: Record<NivelComparacion, string | null> = {
  total: "ver por género",
  genero: "ver por mundo",
  genero_mundo: "ver sus líneas",
  gml: "ver sus filas",
  fila: null,
};

export type Miga = { texto: string; destino: EstadoComparar | null };

/**
 * Las migas (§12.5.6: Total › Género › Género × mundo › Línea › Fila). Con nombre del catálogo de hoy (`ruta` de la respuesta) cuando hay filtro; la
 * última es donde se está (`destino = null`). Cambiar de miga conserva A, B, año y «Solo lo que cambió».
 */
export function migasComparar(e: EstadoComparar, ruta: ComparacionApi["ruta"] | null): Miga[] {
  const base: EstadoComparar = { ...e, genero_id: null, mundo_id: null, gml_id: null };
  const nivel = NIVELES.indexOf(e.nivel);
  const g = ruta?.genero ?? null;
  const m = ruta?.mundo ?? null;
  const l = ruta?.gml ?? null;
  const items: { texto: string; estado: EstadoComparar }[] = [{ texto: "Total", estado: { ...base, nivel: "total" } }];
  if (nivel >= 1) items.push({ texto: "Géneros", estado: { ...base, nivel: "genero" } });
  if (nivel >= 2) items.push(g ? { texto: g.nombre, estado: { ...base, nivel: "genero_mundo", genero_id: g.id } } : { texto: "Género × mundo", estado: { ...base, nivel: "genero_mundo" } });
  if (nivel >= 3) {
    const conGenero = { ...base, genero_id: g?.id ?? null };
    items.push(m ? { texto: m.nombre, estado: { ...conGenero, nivel: "gml", mundo_id: m.id } } : { texto: "Líneas", estado: { ...conGenero, nivel: "gml" } });
  }
  if (nivel >= 4) items.push({ texto: l?.nombre ?? "Filas", estado: { ...base, nivel: "fila", genero_id: g?.id ?? null, mundo_id: m?.id ?? null, gml_id: l?.id ?? e.gml_id } });
  return items.map((it, i) => ({ texto: it.texto, destino: i === items.length - 1 ? null : it.estado }));
}

// ─── Orden de la tabla ───

export type ClaveOrdenComparar = "nombre" | "total_a" | "total_b" | "delta_u" | "delta_pct";
export type OrdenComparar = { clave: ClaveOrdenComparar; dir: "asc" | "desc" };

/** Por defecto, como la API: |Δ u| de mayor a menor. La columna «Δ u» ordena por magnitud. */
export const ORDEN_COMPARAR_DEFECTO: OrdenComparar = { clave: "delta_u", dir: "desc" };

const CLAVES_ORDEN: readonly ClaveOrdenComparar[] = ["nombre", "total_a", "total_b", "delta_u", "delta_pct"];
export const esClaveOrdenComparar = (c: string): c is ClaveOrdenComparar => (CLAVES_ORDEN as readonly string[]).includes(c);

/** Pulsar la misma columna invierte el sentido; otra columna empieza en descendente (el nombre, de la A a la Z). */
export function siguienteOrdenComparar(actual: OrdenComparar, clave: ClaveOrdenComparar): OrdenComparar {
  if (actual.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: clave === "nombre" ? "asc" : "desc" };
}

const valorOrden = (f: FilaComparacionApi, clave: ClaveOrdenComparar): number | string | null => {
  if (clave === "nombre") return f.nombre;
  if (clave === "delta_u") return Math.abs(f.delta_u);
  return f[clave];
};

/**
 * Las filas en el orden pedido. «Fuera del árbol de hoy» siempre al final (I5) y los Δ % vacíos (A = 0) al final en cualquier sentido; empate por nombre
 * (`es`) y clave, determinista. No cambia el arreglo recibido.
 */
export function ordenarFilasComparar(filas: readonly FilaComparacionApi[], orden: OrdenComparar): FilaComparacionApi[] {
  const signo = orden.dir === "asc" ? 1 : -1;
  return [...filas].sort((x, y) => {
    const fuera = Number(x.clave_nivel === CLAVE_FUERA) - Number(y.clave_nivel === CLAVE_FUERA);
    if (fuera !== 0) return fuera;
    const vx = valorOrden(x, orden.clave);
    const vy = valorOrden(y, orden.clave);
    if (vx === null && vy !== null) return 1;
    if (vy === null && vx !== null) return -1;
    if (vx !== null && vy !== null && vx !== vy) {
      const c = typeof vx === "string" && typeof vy === "string" ? vx.localeCompare(vy, "es") : (vx as number) - (vy as number);
      if (c !== 0) return c * signo;
    }
    return x.nombre.localeCompare(y.nombre, "es") || (x.clave_nivel < y.clave_nivel ? -1 : x.clave_nivel > y.clave_nivel ? 1 : 0);
  });
}

// ─── Selectores de A y B ───

export type GrupoOpcionLado = "viva" | "fotos" | "archivo";
export type OpcionLado = { id: string; texto: string; grupo: GrupoOpcionLado };

export const ETIQUETA_GRUPO_LADO: Record<GrupoOpcionLado, string> = { viva: "Proyección viva", fotos: "Fotos", archivo: "Archivo anterior" };

/** Lista de fotos (`GET /api/proyeccion/fotos`, de a 50 con `?cursor=`). */
export const API_FOTOS = "/api/proyeccion/fotos";
/** Páginas de fotos que leen los selectores de A y B (QA E2a H5): 10 × 50 = 500 fotos, de sobra para años de fotos mensuales y manuales. */
export const MAX_PAGINAS_FOTOS_COMPARAR = 10;
/** El texto de un lado pedido en la URL que no está en lo leído (ni llegó la comparación con su nombre): el selector lo sigue mostrando. */
export const TEXTO_LADO_DEL_ENLACE = "La elegida en el enlace";

/**
 * Las fotos para los selectores de A y B (QA E2a H5): sigue `siguiente` hasta `max` páginas, en orden (la API ya las da de la más nueva a la más
 * vieja). El archivo anterior llega solo en la primera página. Devuelve el `siguiente` que quedó (no `null` si se cortó en el tope).
 */
export async function leerFotosParaComparar(leer: (url: string) => Promise<ListaFotosApi>, max = MAX_PAGINAS_FOTOS_COMPARAR): Promise<ListaFotosApi> {
  const primera = await leer(API_FOTOS);
  const fotos = [...primera.fotos];
  let siguiente = primera.siguiente;
  for (let pagina = 1; pagina < max && siguiente; pagina++) {
    const r = await leer(`${API_FOTOS}?cursor=${encodeURIComponent(siguiente)}`);
    fotos.push(...r.fotos);
    siguiente = r.siguiente;
  }
  return { fotos, archivadas: primera.archivadas, siguiente };
}

/**
 * Las opciones de A y B (§12.5.6: «la viva, las fotos y el archivo»): la viva, las fotos leídas (hasta `MAX_PAGINAS_FOTOS_COMPARAR` páginas) y el
 * archivo anterior. Los lados de la comparación que no estén entre ellas (una foto más vieja que llegó por enlace) se suman a su grupo, para que el
 * selector muestre siempre lo que se está comparando; y si la comparación todavía no llegó (o falló), los ids de la URL (`pedidos`) que no estén se
 * suman a Fotos con `TEXTO_LADO_DEL_ENLACE` (un `select` con un valor sin opción mostraría otra cosa).
 */
export function opcionesLados(args: {
  viva: Pick<ProyeccionApi, "id" | "anio_en_curso" | "anio_siguiente"> | null;
  fotos: readonly Pick<FotoApi, "id" | "nombre" | "motivo_db" | "foto_tomada_at">[];
  archivadas: readonly Pick<ProyeccionApi, "id" | "nombre" | "estado" | "anio_en_curso" | "anio_siguiente">[];
  lados: readonly LadoComparacionApi[];
  pedidos?: readonly (string | null)[];
}): OpcionLado[] {
  const salida: OpcionLado[] = [];
  const vistos = new Set<string>();
  const sumar = (o: OpcionLado) => {
    if (vistos.has(o.id)) return;
    vistos.add(o.id);
    salida.push(o);
  };
  if (args.viva) sumar({ id: args.viva.id, texto: `Proyección viva ${args.viva.anio_en_curso}–${args.viva.anio_siguiente}`, grupo: "viva" });
  for (const f of args.fotos) {
    const fecha = diaMesCorto(f.foto_tomada_at);
    sumar({ id: f.id, texto: [f.nombre, etiquetaTipoFoto(f.motivo_db), fecha].filter(Boolean).join(" · "), grupo: "fotos" });
  }
  for (const p of args.archivadas) sumar({ id: p.id, texto: `${p.nombre} · ${p.estado === "cerrada" ? "cerrada" : "archivada"} · ${p.anio_en_curso}–${p.anio_siguiente}`, grupo: "archivo" });
  for (const l of args.lados) {
    const grupo: GrupoOpcionLado = l.tipo === "viva" ? "viva" : l.tipo === "archivo" ? "archivo" : "fotos";
    sumar({ id: l.id, texto: l.nombre, grupo });
  }
  for (const id of args.pedidos ?? []) if (id) sumar({ id, texto: TEXTO_LADO_DEL_ENLACE, grupo: "fotos" });
  const orden: GrupoOpcionLado[] = ["viva", "fotos", "archivo"];
  return orden.flatMap((g) => salida.filter((o) => o.grupo === g));
}

// ─── Enlaces desde otras pantallas ───

/** ¿Tienen un año en común (`{Y, Y+1}` de cada una)? «Comparar con la viva» solo aparece si sí (§12.5.5). */
export const tienenAnioComun = (x: { anio_en_curso: number }, y: { anio_en_curso: number }): boolean => aniosComunes(x, y).length > 0;

/** Fotos (§12.5.5): «Comparar con la viva» (`a` = la foto o la del archivo, `b` = la viva), o `null` sin viva o sin año en común. */
export function urlCompararConViva(p: { id: string; anio_en_curso: number }, viva: { id: string; anio_en_curso: number } | null): string | null {
  if (viva === null || p.id === viva.id || !tienenAnioComun(p, viva)) return null;
  return urlComparar({ a: p.id, b: viva.id });
}

/** Fotos (§12.5.5): «Comparar dos fotos», activo con exactamente dos marcadas; `a` = la más vieja (por `foto_tomada_at`, empate por id). */
export function urlCompararDosFotos(marcadas: readonly Pick<FotoApi, "id" | "foto_tomada_at">[]): string | null {
  if (marcadas.length !== 2) return null;
  const [x, y] = [...marcadas].sort((p, q) => (p.foto_tomada_at < q.foto_tomada_at ? -1 : p.foto_tomada_at > q.foto_tomada_at ? 1 : p.id < q.id ? -1 : 1));
  return urlComparar({ a: x.id, b: y.id });
}

/**
 * M14 (§12.5.8): «Ver qué cambió desde lo aprobado» solo si la comparada es la foto de la última aprobación (`motivo = aprobada` y es una foto);
 * `a` = esa foto y `b` queda en el default (la viva). `null` en otro caso.
 */
export function urlCambiosDesdeAprobado(comparada: { id: string; motivo: "aprobada" | "elegida"; foto_motivo?: string | null } | null): string | null {
  if (!comparada || comparada.motivo !== "aprobada" || !comparada.foto_motivo) return null;
  return urlComparar({ a: comparada.id });
}

// ─── Errores ───

/**
 * La salida que se ofrece junto al error de la API: con `400 anio_no_comun`, volver al año por defecto; con un `404` o un `409 en_preparacion` de un
 * lado elegido, volver a la comparación por defecto (foto de referencia frente a la viva). `null` si no hay nada mejor que «Reintentar» (`sin_viva`,
 * `sin_fotos`, red).
 */
export function salidaDeErrorComparar(codigo: string | null, e: EstadoComparar): { texto: string; destino: EstadoComparar } | null {
  if (codigo === "anio_no_comun" && e.anio !== null) return { texto: "Usar el año por defecto", destino: { ...e, anio: null } };
  if (codigo === "sin_viva" || codigo === "sin_fotos") return null;
  if ((codigo === "en_preparacion" || codigo === null || codigo === "anio_no_comun") && (e.a !== null || e.b !== null)) {
    return { texto: "Volver a la comparación por defecto", destino: ESTADO_COMPARAR_VACIO };
  }
  return null;
}
