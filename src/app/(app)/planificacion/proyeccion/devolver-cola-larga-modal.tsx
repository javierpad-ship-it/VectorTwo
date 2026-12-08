"use client";

import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { plural } from "@/lib/formato";
import type { CandidataColaLargaApi, NoSeTocaColaLargaApi } from "@/lib/aprobacion/tipos-api";
import { NUM } from "./comunes";
import { ErrorConAcciones, ListaRechazos, type Nombres } from "./confirmar-lote-modal";
import { textoTanda } from "./aprobacion-vista";
import {
  ETIQUETA_AVISO_COLA_LARGA,
  ETIQUETA_MOTIVO_NO_SE_TOCA,
  TEXTO_DESPUES_DEVOLVER,
  filasDeResultados,
  filasDeSimulacion,
  textoRechazoDevolver,
  lotesEscritos,
  nombreAm,
  nombreGml,
  nombresDeCandidatas,
  noSeTocanDe,
  textoConfirmarDevolver,
  textoResultadoDevolver,
  textoTotalAnio,
  totalCandidatas,
  totalTandas,
  totalesPorAnio,
  type SimulacionDevolver,
} from "./devolver-cola-larga-vista";
import { useDevolucion, type EstadoDevolucion } from "./use-aprobacion";
import { formatearMomento, unidades } from "./vista";

const columnasCandidatas: Columna<CandidataColaLargaApi>[] = [
  { clave: "gml", titulo: "GML", render: (c) => <span className="block min-w-40 max-w-72 break-words">{nombreGml(c)}</span> },
  { clave: "am", titulo: "Agrupación de marca", render: (c) => <span className="block min-w-32 break-words">{nombreAm(c)}</span> },
  {
    clave: "cifra",
    titulo: "Decidido hoy → propuesta",
    className: "text-right",
    render: (c) => (
      <span className={`whitespace-nowrap ${NUM}`}>
        {unidades(c.decidido)} → {unidades(c.propuesto)}
      </span>
    ),
  },
  {
    clave: "aviso",
    titulo: "Aviso",
    render: (c) => (
      <span className="inline-flex flex-col gap-0.5" title={TEXTO_DESPUES_DEVOLVER[c.aviso]}>
        <Badge tono={c.aviso === "revision_cola_larga" ? "alerta" : "neutro"}>{ETIQUETA_AVISO_COLA_LARGA[c.aviso]}</Badge>
        {c.con_lote && <span className="text-xs text-tinta-suave">aprobada en bloque</span>}
      </span>
    ),
  },
];

const columnasNoSeTocan: Columna<NoSeTocaColaLargaApi>[] = [
  { clave: "gml", titulo: "GML", render: (c) => <span className="block min-w-40 max-w-72 break-words">{nombreGml(c)}</span> },
  { clave: "am", titulo: "Agrupación de marca", render: (c) => <span className="block min-w-32 break-words">{nombreAm(c)}</span> },
  { clave: "anio", titulo: "Año", className: "text-right", render: (c) => <span className={NUM}>{c.anio}</span> },
  { clave: "decidido", titulo: "Decidido", className: "text-right", render: (c) => <span className={NUM}>{unidades(c.decidido)}</span> },
  { clave: "propuesto", titulo: "Propuesta de hoy", className: "text-right", render: (c) => <span className={NUM}>{unidades(c.propuesto)}</span> },
  {
    clave: "quien",
    titulo: "Quién y cuándo",
    render: (c) => (
      <span className="block whitespace-nowrap text-xs">
        {c.decidido_por_nombre ?? "—"}
        {c.decidido_at && <span className="block text-tinta-suave">{formatearMomento(c.decidido_at)}</span>}
      </span>
    ),
  },
  { clave: "motivo", titulo: "Motivo", render: (c) => <span className="text-xs">{ETIQUETA_MOTIVO_NO_SE_TOCA[c.motivo]}</span> },
];

/** La vista previa de «Devolver» (candidatas por año, totales y «Fijadas a mano: no se tocan»), sin hooks: la prueba el render. */
export function VistaPreviaDevolucion({ sim }: { sim: SimulacionDevolver }) {
  const totales = totalesPorAnio(sim);
  const noSeTocan = noSeTocanDe(sim);
  return (
    <div className="space-y-5">
      <ul className="space-y-1 text-sm" aria-label="Totales por año">
        {totales.map((t) => (
          <li key={t.anio}>
            <span className="font-medium text-tinta">{textoTotalAnio(t)}</span>
            {t.sinCambio > 0 && <span className="text-tinta-suave"> · {plural(t.sinCambio, "ya coincide", "ya coinciden")} con la propuesta</span>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-tinta-suave">
        Después de devolverlas, las «bajo el mínimo» se cierran solas con su propuesta (o entran en Aprobar si la propuesta supera el umbral) y las «para revisión» vuelven a pedir decisión en Por línea. Primero se escribe el año en curso y
        después el siguiente{totalTandas(sim) > 2 ? `, en ${totalTandas(sim)} tandas` : ""}.
      </p>
      {sim.anios
        .filter((a) => a.vista.candidatas.length > 0)
        .map((a) => (
          <section key={a.anio} className="space-y-2" aria-label={`Candidatas de ${a.anio}`}>
            <h4 className="text-sm font-semibold text-tinta">
              {a.anio}: vuelven a la propuesta ({plural(a.vista.candidatas.length, "registro", "registros")})
            </h4>
            <div className="max-h-80 overflow-y-auto">
              <DataTable columnas={columnasCandidatas} filas={a.vista.candidatas} claveFila={(c) => `${c.fila_id}-${c.anio}`} etiqueta={`Candidatas de ${a.anio}`} />
            </div>
          </section>
        ))}
      {noSeTocan.length > 0 && (
        <section className="space-y-2" aria-label="Fijadas a mano: no se tocan">
          <h4 className="text-sm font-semibold text-tinta">Fijadas a mano: no se tocan ({plural(noSeTocan.length, "registro", "registros")})</h4>
          <p className="text-xs text-tinta-suave">Cola larga con una decisión propia: se queda como está. Si quieres cambiarla, hazlo en Por línea.</p>
          <div className="max-h-80 overflow-y-auto">
            <DataTable columnas={columnasNoSeTocan} filas={noSeTocan} claveFila={(c) => `${c.fila_id}-${c.anio}`} etiqueta="Fijadas a mano: no se tocan" />
          </div>
        </section>
      )}
    </div>
  );
}

export type VistaDevolucionProps = {
  estado: EstadoDevolucion;
  onAplicar: () => void;
  onReintentar: () => void;
  onResimular: () => void;
  onCerrar: () => void;
  onDeshacer: () => void;
  onRecalcular: () => void;
};

/** El cuerpo y el pie del modal según la fase; su único hook es `useConfirmar()`. */
export function VistaDevolucion(p: VistaDevolucionProps) {
  const { estado } = p;
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const hechas = Object.values(estado.hechas);
  const nHechas = hechas.length;
  const total = estado.sim ? totalTandas(estado.sim) : 0;
  const nombres: Nombres = { gm: new Map(), fila: estado.sim ? nombresDeCandidatas(estado.sim) : new Map() };

  const accionesSim: Parameters<typeof ErrorConAcciones>[0]["acciones"] = {
    recalcular: { etiqueta: "Recalcular la proyección", onClick: p.onRecalcular },
    recargar: { etiqueta: "Cerrar y actualizar", onClick: p.onCerrar },
    simular_de_nuevo: { etiqueta: "Simular de nuevo", onClick: p.onResimular },
    reintentar: { etiqueta: "Simular de nuevo", onClick: p.onResimular },
  };
  // Con tandas ya escritas no se vuelve a simular (cambiaría lo ya escrito): se cierra, se actualiza y se vuelve a abrir.
  const accionesAplicar: Parameters<typeof ErrorConAcciones>[0]["acciones"] = {
    reintentar: { etiqueta: "Reintentar", onClick: p.onReintentar },
    recalcular: { etiqueta: "Recalcular la proyección", onClick: p.onRecalcular },
    recargar: { etiqueta: "Cerrar y actualizar", onClick: p.onCerrar },
    simular_de_nuevo: nHechas > 0 ? { etiqueta: "Cerrar, actualizar y volver a abrir", onClick: p.onCerrar } : { etiqueta: "Simular de nuevo", onClick: p.onResimular },
  };

  let cuerpo: ReactNode;
  let pie: ReactNode;
  if (estado.fase === "terminada") {
    const aplicadas = hechas.reduce((s, r) => s + r.totales.aplicadas, 0);
    cuerpo = (
      <div className="space-y-4">
        <Alert tono={aplicadas > 0 ? "exito" : "info"}>
          <span className="block font-medium">{textoResultadoDevolver(hechas) || "No se devolvió ningún registro."}</span>
          <span className="block">Queda en el historial como «Cola larga devuelta a la propuesta», con «Deshacer».</span>
        </Alert>
        <ListaRechazos filas={filasDeResultados(hechas)} nombres={nombres} titulo="No se tocaron" texto={textoRechazoDevolver} />
      </div>
    );
    pie = (
      <>
        <Button variante="peligro" onClick={p.onDeshacer} disabled={lotesEscritos(estado.hechas) === 0}>
          Deshacer
        </Button>
        <Button onClick={p.onCerrar}>Listo</Button>
      </>
    );
  } else if (estado.fase === "simulando") {
    cuerpo = (
      <p className="py-8 text-center text-sm text-tinta-suave" role="status">
        Preparando la vista previa de los dos años, sin escribir nada…
      </p>
    );
    pie = (
      <Button variante="secundario" onClick={p.onCerrar}>
        Cancelar
      </Button>
    );
  } else if (estado.fase === "aplicando") {
    cuerpo = (
      <div className="space-y-3 py-6 text-center" role="status" aria-live="polite">
        <p className="text-sm font-medium text-tinta">Devolviendo… {estado.tandaActual !== null && total > 1 ? textoTanda(estado.tandaActual + 1, total) : ""}</p>
        <p className="text-xs text-tinta-suave">No cierres esta ventana: cada tanda se escribe completa o no se escribe.</p>
      </div>
    );
    pie = <Button disabled>Escribiendo…</Button>;
  } else if (estado.errorSim || !estado.sim) {
    cuerpo = estado.errorSim ? <ErrorConAcciones error={estado.errorSim} acciones={accionesSim} /> : <Alert>No se pudo preparar la vista previa.</Alert>;
    pie = (
      <Button variante="secundario" onClick={p.onCerrar}>
        Cerrar
      </Button>
    );
  } else {
    const sim = estado.sim;
    const n = totalCandidatas(sim);
    cuerpo = (
      <div className="space-y-4">
        {nHechas > 0 && (
          <Alert tono="info">
            Se escribieron {nHechas} de {total} tandas ({textoResultadoDevolver(hechas)}). Lo ya escrito se queda; se puede deshacer desde el historial.
          </Alert>
        )}
        {estado.errorAplicar && <ErrorConAcciones error={estado.errorAplicar} acciones={accionesAplicar} />}
        {n === 0 && <Alert tono="info">Ya no queda cola larga aceptada tal cual que devolver: otra persona pudo decidirla o la propuesta coincide.</Alert>}
        <ListaRechazos filas={filasDeSimulacion(sim)} nombres={nombres} titulo="No se devolverían" texto={textoRechazoDevolver} />
        <VistaPreviaDevolucion sim={sim} />
      </div>
    );
    pie = (
      <>
        <Button variante="secundario" onClick={p.onCerrar}>
          {nHechas > 0 ? "Cerrar" : "Cancelar"}
        </Button>
        {estado.errorAplicar ? (
          <Button onClick={p.onReintentar}>Reintentar</Button>
        ) : (
          <Button
            variante="peligro"
            disabled={n === 0}
            onClick={async () => {
              if (await confirmar({ titulo: "Devolver la cola larga a la propuesta", mensaje: textoConfirmarDevolver(sim), confirmar: `Devolver ${plural(n, "registro", "registros")}` })) p.onAplicar();
            }}
          >
            Devolver {plural(n, "registro", "registros")}
          </Button>
        )}
      </>
    );
  }

  return (
    <Modal
      titulo="Devolver a la propuesta la cola larga heredada"
      descripcion="Solo los registros de cola larga que se aceptaron tal cual (sin escribir una cifra): pierden esa decisión y toman la propuesta del método vigente. Nada se escribe hasta que confirmes."
      onCerrar={p.onCerrar}
      cerrable={estado.fase !== "aplicando"}
      ancho="max-w-5xl"
      pie={pie}
    >
      {cuerpo}
      {dialogoConfirmar}
    </Modal>
  );
}

/** El modal con su flujo. Se monta con `key` nueva en cada apertura: cada vista previa lleva su propio `confirmacion_id`. */
export function DevolverColaLargaModal({
  proyeccionId,
  anioEnCurso,
  onCerrar,
  onDeshacer,
  onRecalcular,
}: {
  proyeccionId: string;
  anioEnCurso: number;
  /** `huboCambios`: se escribió al menos una tanda. */
  onCerrar: (huboCambios: boolean) => void;
  /** «Deshacer»: la confirmación entera (un `lote_id` por cada lote escrito). */
  onDeshacer: (confirmacionId: string, lotesEscritos: number) => void;
  onRecalcular: () => void;
}) {
  const { estado, confirmacionId, resimular, aplicar, reintentar } = useDevolucion(proyeccionId, anioEnCurso);
  const hubo = Object.keys(estado.hechas).length > 0;
  return (
    <VistaDevolucion
      estado={estado}
      onAplicar={aplicar}
      onReintentar={reintentar}
      onResimular={resimular}
      onCerrar={() => onCerrar(hubo)}
      onDeshacer={() => onDeshacer(confirmacionId, lotesEscritos(estado.hechas))}
      onRecalcular={onRecalcular}
    />
  );
}
