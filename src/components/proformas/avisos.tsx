import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Card } from "@/components/ui/card";
import { plural } from "@/lib/formato";
import type { Cifras, ProformaAgregada } from "@/lib/proformas/tipos-api";
import { AYUDA_TOTAL, hayLineasEnSoles, importe, MONEDAS_PROFORMA, textoAvisoCosto, textoFuente, textoSinCosto, textoSinOc, TITULO_AYUDA_TOTAL } from "./vista-proformas";

/** Los dos avisos de las pestañas (ficha 08q §5.2 y §5.3): el del costo en soles, uno solo y con su conteo, y la nota de dónde salen las compras. */
export function AvisosProformas({ agregada }: { agregada: ProformaAgregada }) {
  const costo = textoAvisoCosto(agregada.avisos, hayLineasEnSoles(agregada.filas));
  const fuente = textoFuente(agregada.avisos, agregada.total.compras);
  if (costo === null && fuente === null) return null;
  return (
    <div className="space-y-2">
      {costo !== null && (
        <div data-aviso-costo="">
          <Alert tono="aviso">{costo}</Alert>
        </div>
      )}
      {fuente !== null && (
        <div data-nota-fuente="">
          <Alert tono="neutro">{fuente}</Alert>
        </div>
      )}
    </div>
  );
}

/** Los totales de unas cifras: un recuadro por moneda, nunca uno que las junte (R-2). */
export function TotalesPorMoneda({ cifras }: { cifras: Pick<Cifras, "importe"> }) {
  return (
    // Lado a lado solo si caben: cada recuadro mide al menos 176 px y, si no, van uno debajo del otro.
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
      {MONEDAS_PROFORMA.map((m) => (
        <div key={m.id} data-total-moneda={m.id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-neutro-suave px-3 py-2">
          <dt className="whitespace-nowrap text-xs text-tinta-suave">{m.titulo}</dt>
          <dd className="num text-lg font-semibold">{importe(cifras.importe[m.id])}</dd>
        </div>
      ))}
    </dl>
  );
}

/** «3 compras · 5 líneas · 480 unidades». */
const textoTamano = (c: Cifras): string => [plural(c.compras, "compra", "compras"), plural(c.lineas, "línea", "líneas"), plural(c.unidades, "unidad", "unidades")].join(" · ");

function Bloque({ clave, titulo, cifras }: { clave: string; titulo: string; cifras: Cifras }) {
  const sinCosto = textoSinCosto(cifras.lineas_sin_costo);
  return (
    <div data-bloque-compras={clave} className="min-w-0">
      <Card titulo={titulo} ayuda={<Ayuda titulo={TITULO_AYUDA_TOTAL}>{AYUDA_TOTAL}</Ayuda>}>
        {cifras.lineas === 0 ? (
          <p className="text-sm text-tinta-suave">Ninguna compra con estos filtros.</p>
        ) : (
          <div className="space-y-3">
            <p className="num text-sm">{textoTamano(cifras)}</p>
            <TotalesPorMoneda cifras={cifras} />
            <p className="text-sm text-tinta-suave">
              De ello, sin OC: <span className="num text-tinta">{textoSinOc(cifras.sin_oc)}</span>
            </p>
            {sinCosto !== null && <p className="text-sm text-tinta-suave">{sinCosto}</p>}
          </div>
        )}
      </Card>
    </div>
  );
}

/** «En viajes» y «Sin viaje», siempre por separado (decisión 604). */
export function BloquesCompras({ agregada }: { agregada: Pick<ProformaAgregada, "en_viajes" | "sin_viaje"> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Bloque clave="en_viajes" titulo="En viajes" cifras={agregada.en_viajes} />
      <Bloque clave="sin_viaje" titulo="Sin viaje" cifras={agregada.sin_viaje} />
    </div>
  );
}
