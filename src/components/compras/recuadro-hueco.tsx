"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { mesCorto, nombreMes, unidades } from "./formato";
import { SelloSenal } from "./senal";
import { TEXTO_CUANDO_CUENTA } from "./vista-captura";
import {
  posiblesPorCompra,
  rotuloTramo,
  saldoCambio,
  TEXTO_CALCULANDO,
  TEXTO_FILA_NO_EXISTE,
  TEXTO_SIN_AGRUPACION,
  textoDescuentaSaldo,
  textoNecesidad,
  textoPlegado,
  textosAporte,
  tituloComprasSinOc,
  ultimoMesDelTramo,
  type AporteConPosibles,
  type AporteHueco,
  type ContextoHueco,
  type EstadoReferencia,
  type ReferenciaHueco,
} from "./vista-hueco-compra";

/**
 * Recuadro de referencia del hueco en «Nueva compra» (ficha 08i §4.3): cuánto falta comprar y desde qué mes (con lo firme en camino ya
 * descontado), lo de después del tramo, lo que ya viene, las compras sin confirmar de la fila (cada una enlazada a su detalle; al comprador en
 * una fila que no es de sus GM, solo el total, decisión 297) y lo que dejaría la compra que se está armando. Todo sale de `GET /api/flujo/fila`
 * (nunca de la URL) y NADA bloquea la captura: es información. En el celular se pliega a una línea («Hueco: 1 200 u desde ene-27 ▾»; «… · cambió ▾» con el aviso del saldo cambiado a la vista).
 */
export function RecuadroHueco({
  estado,
  contexto,
  referencia,
  aporte,
  conPosibles,
  hayLineas,
  rolLimitado,
  onActualizar,
}: {
  estado: EstadoReferencia;
  contexto: ContextoHueco;
  /** `referenciaHueco(detalle, n)` cuando la fila llegó. */
  referencia: ReferenciaHueco | null;
  aporte: AporteHueco | null;
  conPosibles: AporteConPosibles | null;
  hayLineas: boolean;
  /** Quien mira está limitado a sus GM (el comprador): «Responsable: …» si la fila no es suya. */
  rolLimitado: boolean;
  /** «Actualizar» / «Reintentar»: vuelve a pedir la fila. */
  onActualizar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const r = estado.tipo === "lista" ? referencia : null;
  // C1 va FUERA del contenido plegable: en el celular se ve sin desplegar (y la línea plegada termina en «· cambió»).
  const cambio = r ? saldoCambio(contexto.saldoVisto, r.saldoTramo, r.n) : null;

  return (
    <section aria-label="Referencia del hueco" className="min-w-0 rounded-xl border border-marca/30 bg-superficie p-4 shadow-sm">
      {r ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold text-tinta">
                Hueco: {r.ruta} <span className="text-tinta-suave">×</span> {r.agrupacion}
              </h2>
              {rolLimitado && !r.mia && r.responsable && <p className="text-xs text-tinta-suave">Responsable: {r.responsable}</p>}
            </div>
            <SelloSenal senal={r.senal} conAyuda />
          </div>
          <button
            type="button"
            className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-borde px-3 text-left text-sm font-medium text-tinta sm:hidden"
            aria-expanded={abierto}
            onClick={() => setAbierto((a) => !a)}
          >
            <span className="min-w-0 truncate">{textoPlegado(r, cambio !== null)}</span>
            <span aria-hidden>{abierto ? "▴" : "▾"}</span>
          </button>
          {cambio && (
            <div className="mt-3">
              <Alert tono="info">
                El saldo cambió desde que lo viste: era {unidades(cambio.antes)} u, ahora {unidades(cambio.ahora)} u.
              </Alert>
            </div>
          )}
          <div className={`${abierto ? "block" : "hidden"} mt-3 space-y-3 sm:block`}>
            <ContenidoReferencia r={r} aporte={aporte} conPosibles={conPosibles} hayLineas={hayLineas} onActualizar={onActualizar} />
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-tinta">Referencia del hueco</h2>
          {estado.tipo === "sin_agrupacion" && <p className="text-sm text-tinta-suave">{TEXTO_SIN_AGRUPACION}</p>}
          {estado.tipo === "cargando" && (
            <p className="text-sm text-tinta-suave" aria-live="polite">
              {TEXTO_CALCULANDO}
            </p>
          )}
          {estado.tipo === "no_existe" && <Alert tono="aviso">{TEXTO_FILA_NO_EXISTE}</Alert>}
          {estado.tipo === "sin_flujo" && (
            <Alert onReintentar={onActualizar}>
              {estado.mensaje} La compra sigue, sin referencia.
            </Alert>
          )}
          <p className="text-xs text-tinta-suave">{TEXTO_CUANDO_CUENTA}.</p>
        </div>
      )}
    </section>
  );
}

function ContenidoReferencia({
  r,
  aporte,
  conPosibles,
  hayLineas,
  onActualizar,
}: {
  r: ReferenciaHueco;
  aporte: AporteHueco | null;
  conPosibles: AporteConPosibles | null;
  hayLineas: boolean;
  onActualizar: () => void;
}) {
  const tramo = rotuloTramo(r);
  const ultimo = ultimoMesDelTramo(r);
  const conSaldo = r.porMes.filter((m) => m.saldo > 0);
  const compras = posiblesPorCompra(r.posiblesLista);
  const kMasUno = r.periodos[0] ?? null;

  return (
    <>
      {r.sinEstimacion ? (
        <p className="text-sm text-tinta-suave">
          {r.senal === "sin_curva" ? "Venta anual proyectada sin repartir por mes: no se calcula el IMI." : "Sin venta proyectada en el horizonte."} No se estima lo que aporta la compra.
        </p>
      ) : (
        <div className="space-y-1">
          <p className="text-sm font-medium text-tinta">{textoNecesidad(r)}</p>
          <p className="text-sm text-tinta">
            Saldo por comprar {tramo}: <b className="num">{unidades(r.saldoTramo)} u</b> <span className="text-xs text-tinta-suave">({textoDescuentaSaldo(r.incluyeSinOc)})</span>
          </p>
          {conSaldo.length > 0 && <p className="break-words text-xs text-tinta-suave">{conSaldo.map((m) => `${nombreMes(m.periodo)} ${unidades(m.saldo)}`).join(" · ")}</p>}
          {r.saldoDespues > 0 && ultimo && (
            <p className="text-xs text-tinta-suave">
              Después de {nombreMes(ultimo)}: {unidades(r.saldoDespues)} u más
            </p>
          )}
        </div>
      )}

      <div className="space-y-1 text-sm">
        {r.enCaminoFirme > 0 && <p className="text-tinta">En camino (firme): {unidades(r.enCaminoFirme)} u, ya restado del saldo.</p>}
        {r.posiblesOcultos ? (
          r.posiblesTotalTramo > 0 && <p className="text-tinta">{unidades(r.posiblesTotalTramo)} u en compras sin confirmar.</p>
        ) : compras.length > 0 ? (
          <div>
            <p className="font-medium text-tinta">{tituloComprasSinOc(r.incluyeSinOc)}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-tinta-suave">
              {compras.map((c) => (
                <li key={c.compraId} className="break-words">
                  <Link href={`/compras/registro?compra=${c.compraId}`} className="font-medium text-marca-oscura underline underline-offset-2">
                    {c.numero}
                  </Link>{" "}
                  · {c.proveedor} · {c.marcas} · {c.meses} · {unidades(c.unidades)} u
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-tinta-suave">
              {unidades(r.posiblesTotalTramo)} u en los próximos {r.n} meses.
            </p>
          </div>
        ) : null}
      </div>

      {!r.sinEstimacion && aporte && (
        <div className="space-y-1 rounded-md bg-neutro-suave px-3 py-2 text-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-tinta-suave">Con esta compra (estimado)</p>
          {textosAporte(aporte, r, hayLineas).map((t) => (
            <p key={t} className="text-tinta">
              {t}
            </p>
          ))}
          {aporte.lineasQueNoCuentan.map((l) => (
            <p key={l.indice} className="text-xs text-tinta-suave">
              {l.texto}
            </p>
          ))}
          {kMasUno &&
            aporte.lineasVencidas.map((i) => (
              <p key={`v${i}`} className="text-xs text-alerta">
                Línea {i + 1}: alguna entrega es de un mes ya publicado; se estima en {mesCorto(kMasUno)} como vencida.
              </p>
            ))}
        </div>
      )}

      {!r.sinEstimacion && conPosibles && (
        <>
          <p className="text-sm text-tinta">
            Si también se confirmaran las compras sin confirmar ({unidades(conPosibles.posibles)} u), quedaría {unidades(conPosibles.quedaTramo)} u en los próximos {r.n} meses
            {conPosibles.cubreTramo ? ": revisa que no estés duplicando." : "."}
          </p>
          {conPosibles.posiblesCubrenSolos && <Alert tono="aviso">Las compras sin confirmar de esta fila ya cubren el saldo de los próximos {r.n} meses: revisa que no estés duplicando.</Alert>}
        </>
      )}
      {!r.sinEstimacion && !conPosibles && !r.incluyeSinOc && r.conSubflujo && r.posiblesTotalTramo > 0 && (
        <p className="text-xs text-tinta-suave">En una fila con subflujo las compras sin confirmar no se estiman por marca: se muestra solo su total ({unidades(r.posiblesTotalTramo)} u).</p>
      )}

      <p className="text-xs text-tinta-suave">{TEXTO_CUANDO_CUENTA}.</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-tinta-suave">
        <span>Flujo con datos hasta {mesCorto(r.kPrima)}</span>
        <Button variante="fantasma" tamano="sm" onClick={onActualizar}>
          Actualizar
        </Button>
      </div>
    </>
  );
}
