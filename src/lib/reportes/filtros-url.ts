/**
 * UX 6 (§3.5.2): los filtros del reporte GMLE que van en la URL (`agrupacion`, `genero`, `mundo`, `nivel`, `anomalia`, `genericas=1` y
 * `solo_anomalias=1`). El texto del buscador e «Incluir inactivos» quedan en memoria. Funciones puras: el panel lee con `filtrosGmleDeUrl` y
 * escribe con `cambiosUrlGmle` (con `replace`).
 */
import { ANOMALIAS_GMLE } from "./tipos-api";
import { FILTROS_VACIOS, type FiltroAnomalia, type FiltrosGmle } from "./filtros";

/** Los filtros que viajan en la URL (todos menos el texto e «Incluir inactivos»). */
export type FiltrosGmleUrl = Omit<FiltrosGmle, "texto" | "incluirInactivos">;

/** Lee los filtros de la URL; un valor que no se reconoce vale como vacío (la URL la escribe cualquiera). */
export function filtrosGmleDeUrl(valor: (clave: string) => string | null): FiltrosGmleUrl {
  const nivel = valor("nivel");
  const anomalia = valor("anomalia");
  return {
    agrupacion: valor("agrupacion") ?? FILTROS_VACIOS.agrupacion,
    genero: valor("genero") ?? FILTROS_VACIOS.genero,
    mundo: valor("mundo") ?? FILTROS_VACIOS.mundo,
    nivel: nivel === "GML" || nivel === "GMLE" ? nivel : FILTROS_VACIOS.nivel,
    anomalia: anomalia !== null && (ANOMALIAS_GMLE as readonly string[]).includes(anomalia) ? (anomalia as FiltroAnomalia) : FILTROS_VACIOS.anomalia,
    soloGenericas: valor("genericas") === "1",
    soloAnomalias: valor("solo_anomalias") === "1",
  };
}

/** Los cambios de URL de un cambio de filtros: lo vacío (o la anomalía «todas», o un interruptor apagado) se borra. */
export function cambiosUrlGmle(cambio: Partial<FiltrosGmle>): Record<string, string | null> {
  const c: Record<string, string | null> = {};
  if (cambio.agrupacion !== undefined) c.agrupacion = cambio.agrupacion || null;
  if (cambio.genero !== undefined) c.genero = cambio.genero || null;
  if (cambio.mundo !== undefined) c.mundo = cambio.mundo || null;
  if (cambio.nivel !== undefined) c.nivel = cambio.nivel || null;
  if (cambio.anomalia !== undefined) c.anomalia = cambio.anomalia === "todas" ? null : cambio.anomalia;
  if (cambio.soloGenericas !== undefined) c.genericas = cambio.soloGenericas ? "1" : null;
  if (cambio.soloAnomalias !== undefined) c.solo_anomalias = cambio.soloAnomalias ? "1" : null;
  return c;
}
