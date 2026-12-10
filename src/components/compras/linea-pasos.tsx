import type { CompraApi } from "@/lib/compras/tipos-api";
import { lineaDePasos, textoCambioEtapa, type EstadoPaso } from "./vista-etapas";
import { instantePantalla } from "@/lib/formato";

const MARCA: Record<EstadoPaso, string> = { hecho: "✓", actual: "●", pendiente: "○", sin_aprobacion: "–", omitido: "×" };
const TEXTO_ESTADO: Record<EstadoPaso, string> = { hecho: "hecho", actual: "etapa actual", pendiente: "pendiente", sin_aprobacion: "sin aprobación", omitido: "no se hizo" };

const CLASE_MARCA: Record<EstadoPaso, string> = {
  hecho: "border-exito bg-exito-suave text-exito",
  actual: "border-marca bg-marca text-superficie",
  pendiente: "border-borde bg-superficie text-tinta-suave",
  sin_aprobacion: "border-borde bg-neutro-suave text-tinta-suave",
  omitido: "border-borde bg-neutro-suave text-tinta-suave",
};

/**
 * Línea de pasos de una compra (ficha 08h §4.2), arriba de la cabecera: Negociación → Propuesta → Aprobación JPA → Aprobación SA → OC emitida,
 * con el paso actual marcado y quién movió cada uno en la ronda vigente. Una desestimada lleva tachados los pasos que no hizo y su motivo; una
 * compra devuelta a negociación dice quién la devolvió y por qué; con «Sin aprobación», JPA y SA van en gris. En el celular los pasos van uno
 * debajo del otro; desde `sm`, en fila. El estado de cada paso siempre va en texto (para lector de pantalla), nunca solo en color.
 */
export function LineaDePasos({ compra }: { compra: CompraApi }) {
  const l = lineaDePasos(compra);
  const cambios = compra.etapas ?? [];
  return (
    <section aria-label="Etapas de la compra" className="space-y-3 rounded-xl border border-borde bg-superficie p-4 shadow-sm">
      <ol className="grid gap-2 sm:grid-cols-5 sm:gap-3">
        {l.pasos.map((p) => (
          <li key={p.etapa} aria-current={p.estado === "actual" ? "step" : undefined} className="flex items-start gap-2 sm:flex-col sm:items-stretch">
            <span className="flex items-center gap-2">
              <span aria-hidden className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${CLASE_MARCA[p.estado]}`}>
                {MARCA[p.estado]}
              </span>
              <span className={`text-sm font-medium ${p.estado === "omitido" ? "text-tinta-suave line-through" : p.estado === "pendiente" || p.estado === "sin_aprobacion" ? "text-tinta-suave" : "text-tinta"}`}>
                {p.rotulo}
                <span className="sr-only"> ({TEXTO_ESTADO[p.estado]})</span>
              </span>
            </span>
            {(p.quien || p.nota) && (
              <span className="min-w-0 text-xs text-tinta-suave sm:pl-8">
                {p.quien && <span className="block break-words">{p.quien}</span>}
                {p.nota && <span className="block break-words">{p.nota}</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
      {l.desestimada && (
        <p className="rounded-md bg-alerta-suave px-3 py-2 text-sm text-alerta">
          <strong>{l.desestimada.texto}.</strong>
          {l.desestimada.motivo && <> Motivo: «{l.desestimada.motivo}».</>}
        </p>
      )}
      {l.devuelta && (
        <p className="rounded-md border-l-4 border-l-aviso bg-aviso-suave px-3 py-2 text-sm text-tinta">
          <strong>{l.devuelta.texto}.</strong>
          {l.devuelta.motivo && <> Motivo: «{l.devuelta.motivo}».</>}
        </p>
      )}
      {l.sinAprobacion && (
        <p className="rounded-md bg-neutro-suave px-3 py-2 text-sm text-tinta-suave">
          {l.sinAprobacion.texto}: llegó a OC emitida sin pasar por JPA ni SA.
          {l.sinAprobacion.motivo && <> Motivo de la carga: «{l.sinAprobacion.motivo}».</>}
        </p>
      )}
      {cambios.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-medium text-marca-oscura tactil:py-2.5">Historial de etapas ({cambios.length})</summary>
          <ol className="mt-2 divide-y divide-borde rounded-lg border border-borde">
            {[...cambios].reverse().map((x) => (
              <li key={x.id} className="px-3 py-2">
                <p className="break-words">{textoCambioEtapa(x)}</p>
                <p className="text-xs text-tinta-suave">{instantePantalla(x.created_at)}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
