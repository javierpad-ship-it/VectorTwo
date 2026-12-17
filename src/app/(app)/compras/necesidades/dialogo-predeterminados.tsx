"use client";

import { useState, type FormEvent } from "react";
import { useAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { instantePantalla } from "@/lib/formato";
import { LIMITES_NECESIDADES } from "@/lib/necesidades/esquemas";
import type { Mes, VersionPredeterminadosApi } from "@/lib/necesidades/tipos-api";
import { guardarPredeterminados, useParametrosNecesidades } from "@/lib/necesidades/use-necesidades";
import { cuerpoPredeterminados, decimal1, ETIQUETA_BASE, mesCortoAnio, nombreMesNumero, textoOffsets, type ValoresCalculo, type ValoresTemporada } from "@/lib/necesidades/vista";

const ID_FORMULARIO = "form-predeterminados-necesidades";

/** Lo que dice el 409: que otra persona guardó, y los valores nuevos. */
function textoVersion(
  v: Pick<VersionPredeterminadosApi, "version" | "objetivo" | "reposicion" | "desde_offset" | "hasta_offset" | "lead_meses" | "base_venta"> &
    Partial<Pick<VersionPredeterminadosApi, "fin_verano" | "fin_invierno" | "objetivo_fuera">>,
): string {
  const temporada =
    v.fin_verano !== undefined && v.fin_invierno !== undefined && v.objetivo_fuera !== undefined
      ? `, verano hasta ${nombreMesNumero(v.fin_verano)}, invierno hasta ${nombreMesNumero(v.fin_invierno)}, fuera de temporada ${decimal1(v.objetivo_fuera)}`
      : "";
  return `versión ${v.version}: objetivo ${decimal1(v.objetivo)}, reposición ${decimal1(v.reposicion)}, ${textoOffsets(v)}, ${ETIQUETA_BASE[v.base_venta].toLowerCase()}${temporada}`;
}

/**
 * «Guardar como predeterminados» (ficha 08l, §4.2 y §3.4; admin, planner y gerente de compras). Muestra los valores que se guardan (la ventana
 * como meses relativos al actual, Q8), «Así abrirá la pantalla para todos», una nota opcional y el historial. El interruptor de las compras
 * sin OC no se guarda. Con 409, «Otra persona guardó predeterminados mientras tanto» y los nuevos; con `sin_cambios`, «Ya eran los
 * predeterminados». 08l2: también los fines de temporada y el IMI objetivo fuera de temporada (el interruptor «Agotar» no se guarda).
 */
export function DialogoPredeterminados({
  valores,
  temporada,
  mesActual,
  version,
  onGuardado,
  onCerrar,
}: {
  valores: ValoresCalculo;
  /** 08l2: los de temporada que se guardan; sin ellos el `PUT` conserva los vigentes. */
  temporada?: ValoresTemporada;
  mesActual: Mes;
  /** La versión de los predeterminados con que se abrió la pantalla (la base del control de concurrencia). */
  version: number;
  onGuardado: (vigente: VersionPredeterminadosApi) => void;
  onCerrar: () => void;
}) {
  const historial = useParametrosNecesidades(true);
  const accion = useAccion();
  const [nota, setNota] = useState("");
  const [baseVersion, setBaseVersion] = useState(version);
  const [conflicto, setConflicto] = useState(false);
  const [sinCambios, setSinCambios] = useState(false);
  const { cuerpo, error } = cuerpoPredeterminados(mesActual, baseVersion, valores, nota, temporada);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (error || accion.ocupado) return;
    setSinCambios(false);
    const r = await accion.ejecutar(() => guardarPredeterminados(cuerpo));
    if (r.ok) {
      setConflicto(false);
      if (r.valor.accion === "sin_cambios") {
        setSinCambios(true);
        return;
      }
      setNota("");
      onGuardado(r.valor.vigente);
      return;
    }
    if (r.error.codigo === "parametros_cambiaron") {
      const detalle = (r.error.detalle as { detalle?: { version?: unknown } } | null)?.detalle;
      if (typeof detalle?.version === "number") setBaseVersion(detalle.version);
      setConflicto(true);
      void historial.recargar();
    }
  }

  const vigente = historial.datos?.vigente ?? null;
  const conAutores = (historial.datos?.historial ?? []).some((v) => v.usuario_nombre !== undefined);
  const columnas: Columna<VersionPredeterminadosApi>[] = [
    { clave: "version", titulo: "Versión", className: "text-right", render: (v) => <span className="num">{v.version}</span> },
    { clave: "cuando", titulo: "Guardada", className: "whitespace-nowrap", render: (v) => (Number(v.created_at.slice(0, 4)) >= 2000 ? instantePantalla(v.created_at) : "Inicial") },
    { clave: "objetivo", titulo: "Objetivo", className: "text-right", render: (v) => <span className="num">{decimal1(v.objetivo)}</span> },
    { clave: "reposicion", titulo: "Reposición", className: "text-right", render: (v) => <span className="num">{decimal1(v.reposicion)}</span> },
    {
      clave: "ventana",
      titulo: "Ventana",
      ayuda: "Meses desde el actual: del primero al último de la ventana, y el primer mes en que se puede sugerir.",
      render: (v) => (
        <span className="num whitespace-nowrap">
          +{v.desde_offset} a +{v.hasta_offset} · primer +{v.lead_meses}
        </span>
      ),
    },
    { clave: "base", titulo: "Base de venta", render: (v) => ETIQUETA_BASE[v.base_venta] },
    {
      clave: "temporada",
      titulo: "Temporada",
      ayuda: "Mes en que se agotan las líneas de verano y de invierno, y el IMI objetivo fuera de temporada.",
      render: (v) =>
        v.fin_verano === undefined ? (
          "—"
        ) : (
          <span className="num whitespace-nowrap">
            ver. {nombreMesNumero(v.fin_verano)} · inv. {nombreMesNumero(v.fin_invierno)} · fuera {decimal1(v.objetivo_fuera)}
          </span>
        ),
    },
    ...(conAutores
      ? [
          { clave: "nota", titulo: "Nota", render: (v: VersionPredeterminadosApi) => v.nota ?? "—" },
          { clave: "autor", titulo: "Por", render: (v: VersionPredeterminadosApi) => v.usuario_nombre ?? "—" },
        ]
      : []),
  ];

  return (
    <Modal
      titulo="Guardar como predeterminados"
      descripcion="Así abrirá la pantalla para todos."
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-3xl"
      pantallaCompleta
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            {sinCambios ? "Cerrar" : "Cancelar"}
          </Button>
          <Button type="submit" form={ID_FORMULARIO} disabled={accion.ocupado || error !== null}>
            {accion.ocupado ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id={ID_FORMULARIO} onSubmit={(e) => void enviar(e)} className="space-y-4">
        {sinCambios && <Alert tono="info">Ya eran los predeterminados.</Alert>}
        {conflicto && (
          <Alert tono="aviso">
            Otra persona guardó predeterminados mientras tanto{vigente ? ` (${textoVersion(vigente)})` : ""}. Si igual quieres dejar los tuyos, vuelve a pulsar «Guardar».
          </Alert>
        )}
        {accion.error && accion.error.codigo !== "parametros_cambiaron" && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
        {error && <Alert>{error}</Alert>}

        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-tinta-suave">IMI objetivo</dt>
            <dd className="num font-medium text-tinta">{decimal1(valores.objetivo)}</dd>
          </div>
          <div>
            <dt className="text-tinta-suave">Punto de reposición</dt>
            <dd className="num font-medium text-tinta">{decimal1(valores.reposicion)}</dd>
          </div>
          <div>
            <dt className="text-tinta-suave">Ventana</dt>
            <dd className="num font-medium text-tinta">
              {mesCortoAnio(valores.ventana.desde)} a {mesCortoAnio(valores.ventana.hasta)}
            </dd>
          </div>
          <div>
            <dt className="text-tinta-suave">Primer mes en que se puede sugerir</dt>
            <dd className="num font-medium text-tinta">{mesCortoAnio(valores.ventana.primer_mes)}</dd>
          </div>
          <div>
            <dt className="text-tinta-suave">Base de venta</dt>
            <dd className="font-medium text-tinta">{ETIQUETA_BASE[valores.base]}</dd>
          </div>
          {temporada && (
            <>
              <div>
                <dt className="text-tinta-suave">Se agotan las líneas de verano en</dt>
                <dd className="font-medium text-tinta">{nombreMesNumero(temporada.fin_verano)}</dd>
              </div>
              <div>
                <dt className="text-tinta-suave">Se agotan las líneas de invierno en</dt>
                <dd className="font-medium text-tinta">{nombreMesNumero(temporada.fin_invierno)}</dd>
              </div>
              <div>
                <dt className="text-tinta-suave">IMI objetivo fuera de temporada</dt>
                <dd className="num font-medium text-tinta">{decimal1(temporada.objetivo_fuera)}</dd>
              </div>
            </>
          )}
          <div>
            <dt className="text-tinta-suave">Cómo se guardan los meses</dt>
            <dd className="num text-tinta">{textoOffsets(cuerpo)}</dd>
          </div>
        </dl>
        <p className="text-xs text-tinta-suave">
          Los meses se guardan relativos al mes actual: el mes que viene la ventana se corre sola. «Incluir compras sin OC» no se guarda: la pantalla siempre abre con él encendido.{temporada ? " «Agotar las líneas de temporada» tampoco: siempre abre encendido." : ""}
        </p>

        <Field label="Nota (opcional)" hint={`Hasta ${LIMITES_NECESIDADES.notaMax} caracteres.`}>
          <Textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={LIMITES_NECESIDADES.notaMax} rows={2} />
        </Field>
      </form>

      <section className="mt-6 space-y-2" aria-labelledby="historial-predeterminados">
        <h3 id="historial-predeterminados" className="text-sm font-semibold text-tinta">
          Historial
        </h3>
        {historial.error && (
          <Alert onReintentar={() => void historial.recargar()} onCerrar={() => historial.setError(null)}>
            {historial.error}
          </Alert>
        )}
        <DataTable
          etiqueta="Historial de predeterminados"
          columnas={columnas}
          filas={historial.datos?.historial ?? []}
          claveFila={(v) => String(v.version)}
          cargando={historial.cargando && !historial.datos}
          vacio="Sin versiones guardadas."
        />
      </section>
    </Modal>
  );
}
