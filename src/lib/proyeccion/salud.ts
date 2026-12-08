/**
 * 07k §3.2 (decisión 338): la SALUD de la proyección viva. Lo que antes bloqueaba «Cerrar» pasa a cinco chips que no bloquean nada. Las causas
 * salen de `motivoRechazoCerrar` de M7 con los argumentos que arma `cerrarProyeccion` (decisión 141, `causasDeCierre` de M14): aquí solo se
 * agrupan, nunca se reescribe una regla. Puro.
 */

export type SaludGrupo = "sin_decidir" | "meses" | "aprobaciones" | "mesa" | "al_dia";
export type SaludGravedad = "critico" | "aviso";

export type SaludApi = {
  grupo: SaludGrupo;
  gravedad: SaludGravedad;
  texto: string;
  /** Cuántas cosas lo componen (filas, tiendas, láminas…); `null` si no es un conteo. */
  cuantas: number | null;
  /** A dónde lleva el chip (sin enlace para quien no puede verlo). */
  enlace: string | null;
  /** Los códigos de M7 que lo componen. */
  codigos: string[];
};

/** Una causa como la devuelve `causasDeCierre` (`BloqueoCierreApi` de M14). */
export type CausaSalud = { codigo: string; mensaje: string; detalle?: Record<string, unknown> };

export type ExtrasSalud = {
  /** `proyecciones.calculo_incompleto`: el último cálculo no terminó. */
  calculoIncompleto: boolean;
  /** Registros decididos del año en curso por debajo de lo vendido (se avisan, no se rechazan: §5.3). */
  filasBajoVendido: number;
  /** Láminas aprobadas sin escribir en la viva (07j); `null` si no se pudo leer. */
  laminasSinEscribir: number | null;
  /** `k'` (`aaaa-mm`) y el corte de la proyección: si `k'` es posterior, el chip «Al día» ofrece avanzar el corte. */
  kPrima: string | null;
  hastaPeriodo: string;
};

const ORDEN: SaludGrupo[] = ["meses", "aprobaciones", "sin_decidir", "mesa", "al_dia"];
const GRAVEDAD: Record<SaludGrupo, SaludGravedad> = { sin_decidir: "aviso", meses: "critico", aprobaciones: "critico", mesa: "aviso", al_dia: "aviso" };
const TEXTO: Record<SaludGrupo, string> = {
  sin_decidir: "Filas sin decidir",
  meses: "Meses que no suman",
  aprobaciones: "Crecimientos o factor sin aprobar",
  mesa: "Láminas sin escribir",
  al_dia: "Al día",
};
const ENLACE: Record<SaludGrupo, string> = {
  sin_decidir: "/planificacion/proyeccion?pestana=por-linea&solo=sin_decidir",
  meses: "/planificacion/proyeccion?pestana=por-linea&solo=meses_descuadrados",
  aprobaciones: "/planificacion/curvas",
  mesa: "/planificacion/mesa",
  al_dia: "/planificacion/proyeccion",
};

/** Códigos del Niño que `motivoRechazoCerrar` devuelve (06e): van al chip de aprobaciones como `bloqueos_nino`. */
const CODIGOS_NINO = new Set(["anio_siguiente_atipico", "factor_faltante", "factor_desfasado", "factor_sin_confirmar", "factores_cambiados", "temporada_cambiada"]);

/** A qué chip va cada causa de M7 y con qué código de salud (§3.2). `null` = no es de salud (estado o cálculo en curso). */
export function grupoDeCausa(codigo: string): { grupo: SaludGrupo; codigo: string } | null {
  switch (codigo) {
    case "filas_sin_decidir":
    case "tiendas_sin_decidir":
      return { grupo: "sin_decidir", codigo };
    case "meses_descuadrados":
      return { grupo: "meses", codigo };
    case "crecimientos_sin_aprobar":
    case "crecimientos_cambiados":
      return { grupo: "aprobaciones", codigo };
    case "version_metodo":
      return { grupo: "aprobaciones", codigo: "metodo_viejo" };
    case "desactualizada":
      return { grupo: "al_dia", codigo };
    default:
      return CODIGOS_NINO.has(codigo) ? { grupo: "aprobaciones", codigo: "bloqueos_nino" } : null;
  }
}

const numeroDe = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

/** Cuántas cosas aporta una causa al conteo de su chip. */
function cuantasDeCausa(c: CausaSalud): number {
  const d = c.detalle ?? {};
  if (c.codigo === "filas_sin_decidir") return numeroDe(d.total_filas_sin_decidir) + numeroDe(d.total_filas_para_revision);
  if (c.codigo === "tiendas_sin_decidir") return Array.isArray(d.tiendas_sin_decidir) ? d.tiendas_sin_decidir.length : 0;
  if (c.codigo === "meses_descuadrados" && Array.isArray(d.meses_descuadrados)) {
    return d.meses_descuadrados.reduce((s: number, x: unknown) => s + numeroDe(x !== null && typeof x === "object" ? (x as { filas?: unknown }).filas : 0), 0);
  }
  return 0;
}

/**
 * Los chips que tienen algo, en orden fijo (lo crítico primero). `causas` = `causasDeCierre(args, motivos)`; `extras` = lo que la salud suma a las
 * causas del cierre. `conEnlaces = false` (el comprador, decisión 113) deja todos los enlaces en `null`.
 */
export function armarSalud(causas: readonly CausaSalud[], extras: ExtrasSalud, conEnlaces = true): SaludApi[] {
  const porGrupo = new Map<SaludGrupo, { codigos: Set<string>; cuantas: number; hayConteo: boolean }>();
  const sumar = (grupo: SaludGrupo, codigo: string, cuantas: number | null) => {
    let g = porGrupo.get(grupo);
    if (!g) {
      g = { codigos: new Set(), cuantas: 0, hayConteo: false };
      porGrupo.set(grupo, g);
    }
    g.codigos.add(codigo);
    if (cuantas !== null && cuantas > 0) {
      g.cuantas += cuantas;
      g.hayConteo = true;
    }
  };
  for (const c of causas) {
    const destino = grupoDeCausa(c.codigo);
    if (!destino) continue;
    sumar(destino.grupo, destino.codigo, cuantasDeCausa(c));
    if (c.codigo === "filas_sin_decidir" && numeroDe(c.detalle?.total_filas_para_revision) > 0) sumar("sin_decidir", "revision_cola_larga", null);
  }
  if (extras.filasBajoVendido > 0) sumar("sin_decidir", "filas_bajo_vendido", extras.filasBajoVendido);
  if (extras.calculoIncompleto) sumar("meses", "calculo_incompleto", null);
  if (extras.laminasSinEscribir !== null && extras.laminasSinEscribir > 0) sumar("mesa", "laminas_sin_escribir", extras.laminasSinEscribir);
  if (extras.kPrima !== null && extras.kPrima > extras.hastaPeriodo.slice(0, 7)) sumar("al_dia", "corte_atrasado", null);

  const salida: SaludApi[] = [];
  for (const grupo of ORDEN) {
    const g = porGrupo.get(grupo);
    if (!g) continue;
    salida.push({
      grupo,
      gravedad: GRAVEDAD[grupo],
      texto: TEXTO[grupo],
      cuantas: g.hayConteo ? g.cuantas : null,
      enlace: conEnlaces ? ENLACE[grupo] : null,
      codigos: [...g.codigos],
    });
  }
  return salida;
}

/** §3.3, lo barato que calcula el Flujo con lo que ya leyó: meses descuadrados, filas sin decidir y corte atrasado. */
export type SaludBarataApi = { meses_descuadrados: number; sin_decidir: number; corte_atrasado: boolean };
