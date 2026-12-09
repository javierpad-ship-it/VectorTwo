import type { ReactNode } from "react";
import { EnlaceFila } from "@/components/ui/enlace-fila";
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
 * cifras grandes; el desglose por mes y por marca; la mini línea de tiempo y, al pie, el estado de la validación. Toda la tarjeta lleva al
 * detalle (`?embarque=id`): el título es el enlace y su `::after` cubre la tarjeta (no se anidan enlaces). Sin botones dentro: se valida y
 * se edita en el detalle. 08e: con `hrefVencido`, la insignia «Ingreso vencido» es un enlace propio a la pestaña «Por cerrar» (encima del
 * enlace de la tarjeta).
 */
export function TarjetaEmbarque({
  embarque: e,
  href,
  hoy,
  hrefVencido = null,
  pie = null,
}: {
  embarque: EmbarqueApi;
  href: string;
  hoy: string;
  hrefVencido?: string | null;
  /** 08e («Por cerrar»): un pie propio con acciones, debajo de la validación y por encima del enlace de la tarjeta. */
  pie?: ReactNode;
}) {
  const cancelado = e.estado === "cancelado";
  const vencidoEnlazado = hrefVencido !== null && e.ingreso.estado === "ingreso_vencido";
  return (
    <div
      className="group relative block h-full min-w-0 rounded-lg border border-borde bg-superficie p-4 shadow-sm transition-colors focus-within:border-marca hover:border-marca"
      data-embarque={e.codigo}
    >
      <article className="flex h-full min-w-0 flex-col gap-3">
        <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <h3 className={`min-w-0 break-words text-sm font-semibold text-tinta group-hover:text-marca-oscura ${cancelado ? "line-through" : ""}`}>
            <EnlaceFila href={href} className="rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
              {e.codigo} · {e.nombre}
            </EnlaceFila>
          </h3>
          {vencidoEnlazado && hrefVencido ? (
            <EnlaceFila href={hrefVencido} className="relative z-10 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca" title="Ver en «Por cerrar»: cerrar o reprogramar lo vencido" data-enlace-por-cerrar="">
              <EstadoTarjetaBadge ingreso={e.ingreso} />
              <span className="sr-only"> · cerrar o reprogramar en «Por cerrar»</span>
            </EnlaceFila>
          ) : (
            <EstadoTarjetaBadge ingreso={e.ingreso} />
          )}
        </header>
        <p className="-mt-2 break-words text-xs text-tinta-suave">{subtituloTarjeta(e).join(" · ")}</p>
        <CifrasIngreso embarque={e} />
        <DesgloseIngreso ingreso={e.ingreso} />
        <MiniLineaTiempo puntos={puntosMiniLinea(e, hoy)} />
        <footer className="mt-auto border-t border-borde pt-2">
          <ValidacionTexto validacion={e.validacion} cancelado={cancelado} />
        </footer>
        {pie && <div className="relative z-10 -mx-4 -mb-4 rounded-b-lg border-t border-borde bg-fondo/60 px-4 py-3">{pie}</div>}
      </article>
    </div>
  );
}

/**
 * Tarjeta «Sin embarque» (ficha 08f §5.1): lo confirmado que todavía no está en ningún embarque, con su insignia «Sin agrupar». No se valida
 * (no es un contenedor): lleva a la pestaña «Sin agrupador», que ya asigna (el título es el enlace y cubre la tarjeta). 08e: si algo está
 * vencido, una línea enlaza a «Por cerrar» (`porCerrar`).
 */
export function TarjetaSinEmbarque({
  sinEmbarque,
  href,
  mes = null,
  porCerrar = null,
}: {
  sinEmbarque: SinEmbarqueApi;
  href: string;
  /** Mes de ingreso elegido: la cifra grande pasa a ser la de ese mes. */
  mes?: string | null;
  /** 08e: «1 compra con ingreso vencido · Por cerrar» (`null` = ninguna compra sin embarque vencida). */
  porCerrar?: { texto: string; href: string } | null;
}) {
  return (
    <div className="group relative block min-w-0 rounded-lg border border-dashed border-borde bg-superficie p-4 transition-colors focus-within:border-marca hover:border-marca" data-sin-embarque="">
      <article className="flex min-w-0 flex-col gap-2">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-tinta group-hover:text-marca-oscura">
            <EnlaceFila href={href} className="rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
              Sin embarque
            </EnlaceFila>
          </h3>
          <Badge tono="neutro">Sin agrupar</Badge>
        </header>
        <p className="text-lg font-semibold leading-tight tabular-nums text-tinta">{cifraSinEmbarque(sinEmbarque, mes)}</p>
        <p className="break-words text-xs text-tinta-suave tabular-nums">{textoSinEmbarque(sinEmbarque)}</p>
        {porCerrar && (
          <EnlaceFila href={porCerrar.href} className="relative z-10 self-start text-xs font-medium text-alerta underline underline-offset-2" data-enlace-por-cerrar="">
            {porCerrar.texto}
          </EnlaceFila>
        )}
        <p className="text-xs font-medium text-marca-oscura">Asignar en «Sin agrupador» →</p>
      </article>
    </div>
  );
}
