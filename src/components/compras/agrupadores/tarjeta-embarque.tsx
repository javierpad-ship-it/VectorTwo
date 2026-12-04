import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { EmbarqueApi, IngresoEmbarqueApi, SinEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import { EstadoTarjetaBadge, ValidacionTexto } from "./insignias";
import { MiniLineaTiempo } from "./mini-linea-tiempo";
import { cifraSinEmbarque, desgloseMarca, desgloseMes, mesEntraAlStock, puntosMiniLinea, subtituloTarjeta, textoBorrador, textoPorIngresar, textoSinEmbarque } from "./vista-tarjetas";

/** Las cifras grandes: «Entra al stock: mar-2027» y «Por ingresar: 12,400 u» (con «de 15,000» en gris si es parcial). */
export function CifrasIngreso({ embarque: e }: { embarque: Pick<EmbarqueApi, "periodo_llegada" | "ingreso"> }) {
  const p = textoPorIngresar(e.ingreso);
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="min-w-0">
        <dt className="text-xs text-tinta-suave">Entra al stock</dt>
        <dd className="text-lg font-semibold leading-tight text-tinta">{mesEntraAlStock(e)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-tinta-suave">Por ingresar</dt>
        <dd className="text-lg font-semibold leading-tight tabular-nums text-tinta">
          {p.cifra}
          {p.de && <span className="ml-1 text-sm font-normal text-tinta-suave">{p.de}</span>}
        </dd>
      </div>
    </dl>
  );
}

/** El desglose de lo pendiente por mes y por marca o agrupación, y los borradores aparte («no cuentan»). */
export function DesgloseIngreso({ ingreso, maxMarcas = 3 }: { ingreso: IngresoEmbarqueApi; maxMarcas?: number }) {
  const meses = desgloseMes(ingreso);
  const marcas = desgloseMarca(ingreso, maxMarcas);
  const borrador = textoBorrador(ingreso);
  if (meses.length === 0 && marcas.length === 0 && !borrador) return null;
  return (
    <div className="space-y-1.5 text-xs">
      {meses.length > 0 && (
        <div>
          <p className="text-tinta-suave">Por mes</p>
          <ul className="tabular-nums text-tinta">
            {meses.map((m) => (
              <li key={m} className="break-words">
                {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      {marcas.length > 0 && (
        <div>
          <p className="text-tinta-suave">Por marca o agrupación</p>
          <p className="break-words tabular-nums text-tinta">{marcas.join(" · ")}</p>
        </div>
      )}
      {borrador && <p className="text-tinta-suave">{borrador}</p>}
    </div>
  );
}

/**
 * Tarjeta de un embarque (ficha 08f §5.1): encabezado con código, nombre y la única insignia; subtítulo con OCs, proveedores y viaje; las
 * cifras grandes; el desglose por mes y por marca; la mini línea de tiempo y, al pie, el estado de la validación. Toda la tarjeta es un enlace
 * al detalle (`?embarque=id`). Sin botones dentro: se valida y se edita en el detalle.
 */
export function TarjetaEmbarque({ embarque: e, href, hoy }: { embarque: EmbarqueApi; href: string; hoy: string }) {
  const cancelado = e.estado === "cancelado";
  return (
    <Link
      href={href}
      className="group block h-full min-w-0 rounded-lg border border-borde bg-superficie p-4 shadow-sm transition-colors hover:border-marca focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
      data-embarque={e.codigo}
    >
      <article className="flex h-full min-w-0 flex-col gap-3">
        <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <h3 className={`min-w-0 break-words text-sm font-semibold text-tinta group-hover:text-marca-oscura ${cancelado ? "line-through" : ""}`}>
            {e.codigo} · {e.nombre}
          </h3>
          <EstadoTarjetaBadge ingreso={e.ingreso} />
        </header>
        <p className="-mt-2 break-words text-xs text-tinta-suave">{subtituloTarjeta(e).join(" · ")}</p>
        <CifrasIngreso embarque={e} />
        <DesgloseIngreso ingreso={e.ingreso} />
        <MiniLineaTiempo puntos={puntosMiniLinea(e, hoy)} />
        <footer className="mt-auto border-t border-borde pt-2">
          <ValidacionTexto validacion={e.validacion} cancelado={cancelado} />
        </footer>
      </article>
    </Link>
  );
}

/**
 * Tarjeta «Sin embarque» (ficha 08f §5.1): lo confirmado que todavía no está en ningún embarque, con su insignia «Sin agrupar». No se valida
 * (no es un contenedor): lleva a la pestaña «Sin agrupador», que ya asigna.
 */
export function TarjetaSinEmbarque({ sinEmbarque, href, mes = null }: { sinEmbarque: SinEmbarqueApi; href: string; /** Mes de ingreso elegido: la cifra grande pasa a ser la de ese mes. */ mes?: string | null }) {
  return (
    <Link
      href={href}
      className="group block min-w-0 rounded-lg border border-dashed border-borde bg-superficie p-4 transition-colors hover:border-marca focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
      data-sin-embarque=""
    >
      <article className="flex min-w-0 flex-col gap-2">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-tinta group-hover:text-marca-oscura">Sin embarque</h3>
          <Badge tono="neutro">Sin agrupar</Badge>
        </header>
        <p className="text-lg font-semibold leading-tight tabular-nums text-tinta">{cifraSinEmbarque(sinEmbarque, mes)}</p>
        <p className="break-words text-xs text-tinta-suave tabular-nums">{textoSinEmbarque(sinEmbarque)}</p>
        <p className="text-xs font-medium text-marca-oscura">Asignar en «Sin agrupador» →</p>
      </article>
    </Link>
  );
}
