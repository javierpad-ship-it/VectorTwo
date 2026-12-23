import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";
import { montoTexto, simboloMoneda } from "@/lib/compras/pagos";
import type { CompraApi, PagoApi } from "@/lib/compras/tipos-api";
import { fechaPantalla } from "@/lib/formato";
import { etapaDeCompraApi } from "./vista-etapas";
import { estadoParte, rotuloParte, TEXTO_SIN_FORMA_PAGO, textoCuadreTarjeta, textoCuandoFrena, textoModalidad } from "./vista-pagos";

/** Lo que la tarjeta puede pedir al panel (los diálogos son del panel). Sin una acción, su botón no aparece. */
export type AccionesPagos = {
  onEditar?: () => void;
  onMarcar?: (pago: PagoApi) => void;
  onDesmarcar?: (pago: PagoApi) => void;
};

export const ID_TARJETA_FORMA_PAGO = "detalle-compra-forma-pago";

/**
 * Tarjeta «Forma de pago» del detalle de una compra (ficha 08p, §4.2), debajo de la cabecera. La ven los cuatro roles; los botones salen de
 * `compra.puede` (la API decide): [Editar forma de pago] / [Completar forma de pago] con `editar_pagos`, [Marcar pagado] por parte sin pagar con
 * `marcar_pagado` (los cuatro roles, compra con OC emitida) y [Desmarcar] por parte pagada con `desmarcar_pagado` (admin, planner y gerente).
 *
 *  - Modalidad en una línea («Crédito en 3 cuotas») y «Pagos con IGV: sí/no».
 *  - Parte · Fecha probable · Monto · Estado (Por pagar, Vencido en ámbar, Pagado el … en verde con quién lo marcó); en el celular, tarjetas.
 *  - La línea del cuadre («Valor para pagar … · Pagos … · Diferencia …»), rotulada aparte del «Costo» de la cabecera (M3), y los avisos.
 *  - Sin forma de pago: el aviso con «Completar forma de pago» y cuándo frena (proponer o emitir la OC).
 */
export function TarjetaFormaPago({ compra, acciones = {}, ocupado = false }: { compra: CompraApi; acciones?: AccionesPagos; ocupado?: boolean }) {
  const forma = compra.forma_pago;
  if (!forma) return null;
  const puedeEditar = compra.puede.editar_pagos === true && acciones.onEditar !== undefined;
  const cancelada = compra.estado === "cancelada";

  if (forma.cuadre === "sin_forma_pago") {
    if (cancelada) {
      return (
        <section id={ID_TARJETA_FORMA_PAGO} aria-label="Forma de pago" className="rounded-xl border border-borde bg-superficie p-4 text-sm text-tinta-suave shadow-sm">
          Forma de pago: sin forma de pago.
        </section>
      );
    }
    const frena = textoCuandoFrena(etapaDeCompraApi(compra));
    return (
      <section id={ID_TARJETA_FORMA_PAGO} aria-label="Forma de pago">
        <Alert tono="aviso">
          <span className="block font-medium">Sin forma de pago</span>
          <span className="block">
            {TEXTO_SIN_FORMA_PAGO}
            {frena ? ` ${frena}` : ""}
          </span>
          {puedeEditar && (
            <span className="mt-2 flex">
              <Button tamano="sm" className="w-full sm:w-auto" onClick={acciones.onEditar} disabled={ocupado}>
                Completar forma de pago
              </Button>
            </span>
          )}
        </Alert>
      </section>
    );
  }

  const pagos = compra.pagos ?? [];
  const s = simboloMoneda(compra.moneda);
  const puedeMarcar = compra.puede.marcar_pagado === true && acciones.onMarcar !== undefined;
  const puedeDesmarcar = compra.puede.desmarcar_pagado === true && acciones.onDesmarcar !== undefined;
  const cuadre = textoCuadreTarjeta(forma, compra.moneda);
  // E2 (§5.3): el aviso de una parte va bajo esa parte; abajo quedan los de toda la compra.
  const avisosDe = (id: string) => forma.avisos.filter((a) => a.pago_id === id);
  const avisos = forma.avisos.filter((a) => a.pago_id === null || !pagos.some((p) => p.id === a.pago_id));
  /** QA 7: la columna «Acciones» sale solo si alguna parte tiene un botón (marcar una sin pagar o desmarcar una pagada). */
  const accionDe = (p: PagoApi): "marcar" | "desmarcar" | null => (p.pagado ? (puedeDesmarcar ? "desmarcar" : null) : puedeMarcar ? "marcar" : null);
  const hayAcciones = pagos.some((p) => accionDe(p) !== null);

  const columnas: Columna<PagoApi>[] = [
    { clave: "parte", titulo: "Parte", render: (p) => <span className="whitespace-nowrap font-medium">{rotuloParte(p)}</span> },
    { clave: "fecha", titulo: "Fecha probable", render: (p) => <span className="num whitespace-nowrap">{fechaPantalla(p.fecha)}</span> },
    { clave: "monto", titulo: "Monto", className: "text-right", render: (p) => <span className="num whitespace-nowrap">{`${s} ${montoTexto(p.monto)}`}</span> },
    {
      clave: "estado",
      titulo: "Estado",
      render: (p) => {
        const e = estadoParte(p);
        return (
          <span className="flex flex-col items-start gap-0.5">
            <Badge tono={e.tono}>{e.texto}</Badge>
            {e.ayuda && p.pagado && <span className="text-[11px] text-tinta-suave">{e.ayuda}</span>}
            {p.nota && <span className="text-[11px] text-tinta-suave">{p.nota}</span>}
            {avisosDe(p.id).map((a) => (
              <span key={a.codigo} data-aviso-parte={a.codigo} className="rounded border-l-4 border-l-aviso bg-aviso-suave px-2 py-0.5 text-xs text-tinta">
                {a.texto}
              </span>
            ))}
          </span>
        );
      },
    },
    ...(hayAcciones
      ? [
          {
            clave: "accion",
            titulo: "Acciones",
            tituloOculto: true,
            render: (p: PagoApi) => {
              const a = accionDe(p);
              if (a === "desmarcar")
                return (
                  <Button tamano="sm" variante="secundario" className="whitespace-nowrap" disabled={ocupado} onClick={() => acciones.onDesmarcar?.(p)}>
                    Desmarcar
                  </Button>
                );
              if (a === "marcar")
                return (
                  // Sin partir: junto a un aviso largo la columna se angosta, y dos renglones no caben en el alto del botón.
                  <Button tamano="sm" className="whitespace-nowrap" variante={p.estado === "vencido" ? "primario" : "secundario"} disabled={ocupado} onClick={() => acciones.onMarcar?.(p)}>
                    Marcar pagado
                  </Button>
                );
              return null;
            },
          } satisfies Columna<PagoApi>,
        ]
      : []),
  ];

  return (
    <section id={ID_TARJETA_FORMA_PAGO} aria-label="Forma de pago" className="space-y-3 rounded-xl border border-borde bg-superficie p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Forma de pago</h3>
          <p className="text-sm text-tinta">
            {textoModalidad(forma)} <span className="text-tinta-suave">· Pagos con IGV: {forma.con_igv ? "sí" : "no"}</span>
          </p>
        </div>
        {puedeEditar && (
          <Button variante="secundario" tamano="sm" onClick={acciones.onEditar} disabled={ocupado}>
            Editar forma de pago
          </Button>
        )}
      </div>
      <div className="hidden md:block">
        <DataTable etiqueta={`Partes de pago de ${compra.numero}`} columnas={columnas} filas={pagos} claveFila={(p) => p.id} vacio="Sin partes de pago." />
      </div>
      <TarjetasDeColumnas className="space-y-2 md:hidden" etiqueta={`Partes de pago de ${compra.numero}`} columnas={columnas} filas={pagos} claveFila={(p) => p.id} primero={["parte", "estado"]} ancho={{ estado: 2 }} />
      {cuadre && (
        <div data-cuadre-pagos={cuadre.tono} className={`space-y-0.5 rounded-md px-3 py-2 text-sm ${cuadre.tono === "aviso" ? "border-l-4 border-l-aviso bg-aviso-suave text-tinta" : cuadre.tono === "exito" ? "bg-exito-suave text-exito" : "bg-neutro-suave text-tinta"}`}>
          <p className="num font-medium">{cuadre.principal}</p>
          <p className={`num text-xs ${cuadre.tono === "exito" ? "text-exito" : "text-tinta-suave"}`}>{cuadre.base}</p>
        </div>
      )}
      {avisos.length > 0 && (
        <ul className="space-y-1 text-xs text-tinta">
          {avisos.map((a, i) => (
            <li key={`${a.codigo}-${a.pago_id ?? i}`} className="rounded border-l-4 border-l-aviso bg-aviso-suave px-2 py-1">
              {a.texto}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
