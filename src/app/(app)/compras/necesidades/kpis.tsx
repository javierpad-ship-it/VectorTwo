import { formatearNumero, plural } from "@/lib/formato";
import { textoContrafactual, textoPorcentaje, unidadesU, type KpisNecesidades } from "@/lib/necesidades/vista";

/**
 * Los cinco KPIs de Necesidades de compra (ficha 08l, §4.3). Salen de `kpisDe` (la única fórmula): respetan los filtros y la búsqueda, pero no
 * «Solo las que piden» ni «Mínimo por llegada». En el celular, dos por fila (§4.8). Presentacional. 08l2 (R44): debajo, cuánto sería el total sin
 * agotar las líneas de temporada (solo si hay alguna visible y la diferencia no es 0).
 */
export function KpisNecesidades({ kpis, anio, atenuado = false }: { kpis: KpisNecesidades; anio: number; atenuado?: boolean }) {
  const tarjetas: { titulo: string; cifra: string; nota?: string }[] = [
    { titulo: "Total sugerido", cifra: unidadesU(kpis.total) },
    { titulo: "Llegadas sugeridas", cifra: formatearNumero(kpis.llegadas) },
    { titulo: "Líneas que piden", cifra: formatearNumero(kpis.piden) },
    {
      titulo: "En quiebre sin solución",
      cifra: formatearNumero(kpis.enQuiebre),
      nota: [kpis.enQuiebre > 0 ? `${plural(kpis.mesesQuiebre, "mes", "meses")} en total` : null, kpis.quiebreNoPiden > 0 ? `incluye ${formatearNumero(kpis.quiebreNoPiden)} que no piden` : null]
        .filter(Boolean)
        .join(" · "),
    },
    { titulo: `Sugerido en pendientes ${anio}`, cifra: textoPorcentaje(kpis.pctPendientes), nota: "decisión pendiente o sin proyección" },
  ];
  const contrafactual = textoContrafactual(kpis.sinAgotar);
  const lista = (
    <ul aria-label="Resumen de lo sugerido" className={`grid grid-cols-2 gap-3 md:grid-cols-5${atenuado ? " opacity-60" : ""}`}>
      {tarjetas.map((t) => (
        <li key={t.titulo} className="rounded-xl border border-borde bg-superficie px-4 py-3 shadow-sm">
          <p className="text-xs font-medium text-tinta-suave">{t.titulo}</p>
          <p className="num mt-1 text-xl font-semibold text-tinta">{t.cifra}</p>
          {t.nota && <p className="mt-0.5 text-xs text-tinta-suave">{t.nota}</p>}
        </li>
      ))}
    </ul>
  );
  if (!contrafactual) return lista;
  return (
    <div className="space-y-1.5">
      {lista}
      <p className={`num text-xs text-tinta-suave${atenuado ? " opacity-60" : ""}`}>{contrafactual}.</p>
    </div>
  );
}
