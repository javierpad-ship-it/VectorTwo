import { Alert } from "@/components/ui/alert";
import { clasesBoton } from "@/components/ui/button";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";
import type { SinFormaDePagoImportacionApi } from "@/lib/compras/tipos-api";

/** 08p (§3.7): el enlace «Completar» de una compra que la importación dejó sin forma de pago: abre su detalle en el Registro. */
export const hrefCompletarFormaPago = (compraId: string): string => `/compras/registro?compra=${encodeURIComponent(compraId)}`;

/** «3 compras quedaron sin forma de pago» (o `null` si ninguna). */
export function tituloSinFormaPagoImportacion(n: number): string | null {
  if (n === 0) return null;
  return n === 1
    ? "1 compra quedó sin forma de pago. Complétala para que cuente en Pagos comprometidos."
    : `${n} compras quedaron sin forma de pago. Complétala en cada una para que cuenten en Pagos comprometidos.`;
}

/**
 * 08p (§3.7): al aplicar una importación, las compras creadas o con líneas nuevas que quedaron sin ninguna parte de pago, cada una con su
 * enlace «Completar». No bloquea nada: es un recordatorio. No se pinta si la lista viene vacía (o no viene).
 */
export function SinFormaPagoImportacion({ compras }: { compras: readonly SinFormaDePagoImportacionApi[] | undefined }) {
  const xs = compras ?? [];
  const titulo = tituloSinFormaPagoImportacion(xs.length);
  if (titulo === null) return null;
  return (
    <div data-sin-forma-pago-importacion>
      <Alert tono="aviso">
        <span className="block font-medium">{titulo}</span>
        <ul className="mt-2 divide-y divide-borde">
          {xs.map((c) => (
            <li key={c.compra_id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span className="min-w-0">
                <span className="font-medium">{c.numero}</span> · {c.proveedor}
                {c.referencia.trim() !== "" && <> · {c.referencia}</>}
                <span className="text-tinta-suave"> · {ETIQUETA_ETAPA[c.etapa]}</span>
              </span>
              <EnlaceFila href={hrefCompletarFormaPago(c.compra_id)} className={clasesBoton({ variante: "secundario", tamano: "sm" })}>
                Completar
              </EnlaceFila>
            </li>
          ))}
        </ul>
      </Alert>
    </div>
  );
}
