import { u, geometriaTiendas, type LaminaViva } from "./vista";

const CLASE_SERIE = { anterior: "fill-borde", cierre: "fill-marca/45", siguiente: "fill-marca" } as const;

/** Gráfico por tienda (§4.4.4): barras `Y−1` real / cierre `Y` / `Y+1` por tienda y la apertura solo con `Y+1`, con los ajustes en vivo. */
export function GraficoTiendas({ viva, anio }: { viva: Pick<LaminaViva, "tiendas" | "aperturas">; anio: number }) {
  const g = geometriaTiendas(viva);
  if (g.grupos.length === 0) return null;
  const leyenda = [
    { serie: "anterior" as const, texto: `${anio - 1} real` },
    { serie: "cierre" as const, texto: `Cierre ${anio}` },
    { serie: "siguiente" as const, texto: String(anio + 1) },
  ];
  return (
    <figure className="space-y-2">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${g.ancho} ${g.alto}`} className="h-56 w-full min-w-[32rem]" role="img" aria-label={`Unidades por tienda: ${anio - 1} real, cierre ${anio} y ${anio + 1}`}>
          {g.ticks.map((t) => (
            <g key={t.valor}>
              <line x1={44} x2={g.ancho - 8} y1={t.y} y2={t.y} className="stroke-borde" strokeWidth={0.5} />
              <text x={40} y={t.y + 3} textAnchor="end" className="fill-tinta-suave text-[9px]">
                {u(t.valor)}
              </text>
            </g>
          ))}
          {g.grupos.map((gr) => (
            <g key={gr.clave}>
              {gr.barras.map((b) => (
                <rect key={b.serie} x={b.x} y={b.y} width={b.ancho} height={Math.max(0, b.alto)} className={CLASE_SERIE[b.serie]}>
                  <title>{`${gr.rotulo} · ${leyenda.find((l) => l.serie === b.serie)?.texto}: ${u(b.valor)}`}</title>
                </rect>
              ))}
              <text x={gr.x} y={g.base + 14} textAnchor="middle" className={`text-[9px] ${gr.apertura ? "fill-marca-oscura" : "fill-tinta-suave"}`}>
                {gr.rotulo}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="flex flex-wrap gap-3 text-xs text-tinta-suave">
        {leyenda.map((l) => (
          <span key={l.serie} className="inline-flex items-center gap-1.5">
            <svg width="10" height="10" aria-hidden>
              <rect width="10" height="10" className={CLASE_SERIE[l.serie]} />
            </svg>
            {l.texto}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
