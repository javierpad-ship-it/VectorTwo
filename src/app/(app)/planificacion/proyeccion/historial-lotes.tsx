"use client";

import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { formatearNumero, plural } from "@/lib/formato";
import { esLoteDeReversion, MAX_NOTA_LOTE, type FilaLoteApi, type LoteApi } from "@/lib/aprobacion/tipos-api";
import { Cargando, NUM } from "./comunes";
import { ErrorConAcciones, ResumenResultado, type Nombres } from "./confirmar-lote-modal";
import {
  ETIQUETA_ESTADO_LOTE,
  ETIQUETA_FUENTE_FILA_LOTE,
  ETIQUETA_TIPO_LOTE,
  TONO_ESTADO_LOTE,
  esLoteDevolver,
  lotesDevolverDeConfirmacion,
  etiquetaRevertirConfirmacion,
  lotesRevertibles,
  tandasPorRevertir,
  puedeRevertirLote,
  tandasDeConfirmacion,
  textoPorFuente,
  textoRechazadasLote,
  textoRechazo,
  textoLoteDevolver,
  textoResultadoAprobar,
  textoUsuarioLote,
  totalRechazadasLote,
} from "./aprobacion-vista";
import { useDetalleLote, useReversion, type DestinoReversion } from "./use-aprobacion";
import { formatearMomento, PROPUESTA_IA_VISIBLE, unidades } from "./vista";

export function BadgeEstadoLote({ estado }: { estado: LoteApi["estado"] }) {
  if (estado === null) return <span className="text-tinta-suave">—</span>;
  return <Badge tono={TONO_ESTADO_LOTE[estado]}>{ETIQUETA_ESTADO_LOTE[estado]}</Badge>;
}

/** «Aprobación», «Aprobación · tanda 2 de 3» si la confirmación tiene varias. */
function etiquetaTipo(l: LoteApi, lotes: readonly LoteApi[]): string {
  const tandas = tandasDeConfirmacion(lotes, l.confirmacion_id)
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const base = esLoteDevolver(l) ? `${ETIQUETA_TIPO_LOTE[l.tipo]} · ${plural(l.resumen.aplicadas, "registro", "registros")}` : ETIQUETA_TIPO_LOTE[l.tipo];
  if (tandas.length <= 1) return base;
  return `${base} · tanda ${tandas.findIndex((t) => t.id === l.id) + 1} de ${tandas.length}`;
}

/** «Ver» y «Deshacer» de un lote de cola larga devuelta (ficha 07h §8.1 b); «Deshacer la confirmación» si tiene varias tandas (los dos años). */
function AccionesDevolver({ l, lista, editable, onVer, onDeshacer }: { l: LoteApi; lista: readonly LoteApi[]; editable: boolean; onVer: () => void; onDeshacer: (d: DestinoReversion) => void }) {
  const tandas = lotesDevolverDeConfirmacion(lista, l.confirmacion_id);
  const quedaAlgo = tandas.some((t) => t.estado !== "revertido");
  return (
    <span className="flex flex-wrap gap-1.5">
      <Button variante="secundario" tamano="sm" onClick={onVer}>
        Ver
      </Button>
      {puedeRevertirLote(l, editable) && (
        <Button variante="peligro" tamano="sm" className="whitespace-nowrap" onClick={() => onDeshacer({ tipo: "lote", loteId: l.id, etiqueta: textoLoteDevolver(l, formatearMomento), deshacer: true })}>
          Deshacer
        </Button>
      )}
      {editable && tandas.length > 1 && quedaAlgo && (
        <Button
          variante="peligro"
          tamano="sm"
          className="whitespace-nowrap"
          onClick={() => onDeshacer({ tipo: "confirmacion", confirmacionId: l.confirmacion_id, nLotes: tandas.length, etiqueta: `la devolución completa (${tandas.length} lotes)`, deshacer: true })}
        >
          Deshacer la devolución completa
        </Button>
      )}
    </span>
  );
}

// ─── Historial (§4.5) ───

export function HistorialLotes({
  proyeccionId,
  lotes,
  cargando,
  error,
  editable,
  nombres,
  onRecargar,
  loteUrl = null,
  onCerrarLote,
  onCambio,
  onIrACrecimientos,
}: {
  proyeccionId: string;
  lotes: readonly LoteApi[] | null;
  cargando: boolean;
  error: string | null;
  /** Se puede revertir: la proyección está en trabajo y sin cálculo en curso. */
  editable: boolean;
  nombres: Nombres;
  onRecargar: () => void;
  /**
   * 07k E2a (decisión 439): el lote de `?lote=` («Ir a su deshacer» del Historial) se abre en «Ver lote» al entrar. Si no está en la lista cargada se
   * lee por id; si no existe, se ignora en silencio.
   */
  loteUrl?: string | null;
  /** Se cerró el lote abierto desde la URL: la pantalla quita `lote` de la URL. */
  onCerrarLote?: () => void;
  /** Se escribió una reversión: la pantalla relee todo. */
  onCambio: () => void | Promise<void>;
  onIrACrecimientos: () => void;
}) {
  const [verId, setVerId] = useState<string | null>(null);
  const [revertir, setRevertir] = useState<DestinoReversion | null>(null);
  const lista = lotes ?? [];
  // El lote abierto: el que se eligió con «Ver» o, si no, el de la URL (mientras no se abra una reversión).
  const abierto = verId ?? (revertir === null ? loteUrl : null);
  const desdeUrl = verId === null && abierto !== null;

  function cerrarLote() {
    setVerId(null);
    if (loteUrl !== null) onCerrarLote?.();
  }

  const columnas: Columna<LoteApi>[] = [
    { clave: "fecha", titulo: "Fecha", render: (l) => <span className="whitespace-nowrap">{formatearMomento(l.created_at)}</span> },
    { clave: "quien", titulo: "Quién", render: (l) => textoUsuarioLote(l) },
    { clave: "tipo", titulo: "Tipo", render: (l) => <span className="whitespace-nowrap">{etiquetaTipo(l, lista)}</span> },
    { clave: "anio", titulo: "Año", className: "text-right", render: (l) => <span className={NUM}>{l.anio}</span> },
    { clave: "pedidas", titulo: "Pedidas", className: "text-right", render: (l) => <span className={NUM}>{formatearNumero(l.resumen.pedidas)}</span> },
    { clave: "aplicadas", titulo: "Aplicadas", className: "text-right", render: (l) => <span className={NUM}>{formatearNumero(l.resumen.aplicadas)}</span> },
    {
      clave: "rechazadas",
      titulo: "Rechazadas",
      render: (l) => {
        const n = totalRechazadasLote(l.resumen);
        return n === 0 ? <span className="text-tinta-suave">0</span> : <span title={textoRechazadasLote(l.resumen)}>{formatearNumero(n)}</span>;
      },
    },
    { clave: "fuente", titulo: PROPUESTA_IA_VISIBLE ? "IA y método" : "Fuente", render: (l) => <span className="text-xs">{textoPorFuente(l.resumen) || "—"}</span> },
    { clave: "revision", titulo: "Revisión", render: (l) => (esLoteDeReversion(l.tipo) || esLoteDevolver(l) ? "—" : l.revision_confirmada ? "Confirmada" : "No exigida") },
    { clave: "nota", titulo: "Nota", render: (l) => (l.nota ? <span className="block max-w-56 break-words text-xs">{l.nota}</span> : <span className="text-tinta-suave">—</span>) },
    {
      clave: "estado",
      titulo: "Estado",
      render: (l) => (
        <span className="inline-flex flex-col gap-0.5">
          <BadgeEstadoLote estado={l.estado} />
          {l.estado === "revertido_en_parte" && <span className="text-xs text-tinta-suave">{plural(l.filas_revertidas, "fila revertida", "filas revertidas")}</span>}
        </span>
      ),
    },
    {
      clave: "acciones",
      titulo: "Acciones",
      render: (l) => {
        if (esLoteDevolver(l)) return <AccionesDevolver l={l} lista={lista} editable={editable} onVer={() => setVerId(l.id)} onDeshacer={setRevertir} />;
        const tandas = lotesRevertibles(lista, l.confirmacion_id);
        return (
          <span className="flex flex-wrap gap-1.5">
            <Button variante="secundario" tamano="sm" onClick={() => setVerId(l.id)}>
              Ver
            </Button>
            {puedeRevertirLote(l, editable) && (
              <Button variante="peligro" tamano="sm" className="whitespace-nowrap" onClick={() => setRevertir({ tipo: "lote", loteId: l.id, etiqueta: `${etiquetaTipo(l, lista)} del ${formatearMomento(l.created_at)}` })}>
                Revertir lote
              </Button>
            )}
            {editable && !esLoteDeReversion(l.tipo) && tandas.length > 1 && tandas.some((t) => t.id === l.id) && tandasPorRevertir(tandas).length > 0 && (
              <Button
                variante="peligro"
                tamano="sm"
                className="whitespace-nowrap"
                onClick={() => setRevertir({ tipo: "confirmacion", confirmacionId: l.confirmacion_id, nLotes: tandas.length, etiqueta: etiquetaRevertirConfirmacion(tandas) })}
              >
                Revertir confirmación
              </Button>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <Card
      titulo="Historial de aprobaciones"
      descripcion="Cada lote queda registrado y no se puede borrar. Revertir devuelve a la propuesta solo lo que nadie cambió después; «Deshacer» de una cola larga devuelta le devuelve su decisión a lo que nadie decidió después."
    >
      {error && (
        <div className="mb-3">
          <Alert tono="alerta">
            {error}{" "}
            <button type="button" onClick={onRecargar} className="font-medium underline underline-offset-2">
              Reintentar
            </button>
          </Alert>
        </div>
      )}
      {cargando && lotes === null ? (
        <Cargando texto="Leyendo el historial…" />
      ) : (
        <DataTable etiqueta="Aprobaciones en bloque" columnas={columnas} filas={[...lista]} claveFila={(l) => l.id} vacio="Todavía no se aprobó nada en bloque en esta proyección." />
      )}

      {abierto !== null && (
        <DetalleLoteModal
          key={abierto}
          proyeccionId={proyeccionId}
          lote={lista.find((l) => l.id === abierto) ?? null}
          loteId={abierto}
          editable={editable}
          nombres={nombres}
          silencioso={desdeUrl}
          onCerrar={cerrarLote}
          onRevertir={(destino) => {
            cerrarLote();
            setRevertir(destino);
          }}
        />
      )}
      {revertir !== null && (
        <RevertirModal
          key={revertir.tipo === "lote" ? `${revertir.loteId}-${revertir.filas?.join(",") ?? ""}` : revertir.confirmacionId}
          proyeccionId={proyeccionId}
          destino={revertir}
          nombres={nombres}
          onCerrar={async (hecho) => {
            setRevertir(null);
            if (hecho) await onCambio();
          }}
          onIrACrecimientos={onIrACrecimientos}
        />
      )}
    </Card>
  );
}

// ─── Ver un lote ───

function DetalleLoteModal({
  proyeccionId,
  lote,
  loteId,
  editable,
  nombres,
  silencioso = false,
  onCerrar,
  onRevertir,
}: {
  proyeccionId: string;
  lote: LoteApi | null;
  loteId: string;
  editable: boolean;
  nombres: Nombres;
  /** 07k E2a: abierto desde la URL (`?lote=`): si el lote no se puede leer (no existe o es de otra proyección), no se muestra nada. */
  silencioso?: boolean;
  onCerrar: () => void;
  onRevertir: (d: DestinoReversion) => void;
}) {
  const lectura = useDetalleLote(proyeccionId, loteId);
  const detalle = lectura.datos;
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const puede = detalle !== null && puedeRevertirLote(detalle, editable);
  const deshacer = detalle !== null ? esLoteDevolver(detalle) : lote !== null && esLoteDevolver(lote);
  const verbo = deshacer ? "Deshacer" : "Revertir";
  const revertibles = useMemo(() => (detalle ? detalle.filas.filter((f) => f.resultado === "aplicada" && f.fila_id !== null) : []), [detalle]);
  const marcadasValidas = revertibles.filter((f) => f.fila_id !== null && marcadas.has(f.fila_id));
  // Lo que titula el modal: el lote de la lista o, si no estaba en la página cargada (abierto por id desde el Historial), el leído.
  const cab: LoteApi | null = lote ?? detalle;

  function alternar(f: FilaLoteApi, valor: boolean) {
    if (f.fila_id === null) return;
    const id = f.fila_id;
    setMarcadas((prev) => {
      const s = new Set(prev);
      if (valor) s.add(id);
      else s.delete(id);
      return s;
    });
  }

  const columnas: Columna<FilaLoteApi>[] = [
    ...(puede
      ? [
          {
            clave: "marca",
            titulo: "Seleccionar", tituloOculto: true,
            render: (f: FilaLoteApi) =>
              f.resultado === "aplicada" && f.fila_id !== null ? (
                <Checkbox checked={marcadas.has(f.fila_id)} onChange={(v) => alternar(f, v)} label={`Marcar ${f.fila_clave} para ${verbo.toLowerCase()}`} />
              ) : null,
          },
        ]
      : []),
    { clave: "fila", titulo: "Fila", render: (f) => <span className="block max-w-72 break-words">{f.fila_clave}</span> },
    { clave: "gm", titulo: "GM", render: (f) => nombres.gm.get(f.gm_clave) ?? f.gm_clave },
    { clave: "anio", titulo: "Año", className: "text-right", render: (f) => <span className={NUM}>{f.anio}</span> },
    { clave: "fuente", titulo: "Fuente", render: (f) => ETIQUETA_FUENTE_FILA_LOTE[f.fuente] },
    {
      clave: "resultado",
      titulo: "Resultado",
      render: (f) => (f.resultado === "aplicada" ? <Badge tono="exito">aplicada</Badge> : <span title={textoRechazo(f.resultado)}><Badge tono="alerta">{f.resultado.replace(/_/g, " ")}</Badge></span>),
    },
    { clave: "valor", titulo: "Valor", className: "text-right", render: (f) => <span className={NUM}>{unidades(f.valor)}</span> },
    { clave: "esperado", titulo: "Esperado", className: "text-right", render: (f) => <span className={NUM}>{unidades(f.valor_esperado)}</span> },
    { clave: "antes", titulo: "Antes", className: "text-right", render: (f) => <span className={NUM}>{unidades(f.decidido_anterior)}</span> },
  ];

  // 07k E2a: un id de la URL que no se puede leer se ignora en silencio (decisión 439).
  if (silencioso && lote === null && lectura.error !== null) return null;

  return (
    <Modal
      titulo={cab ? (esLoteDevolver(cab) ? textoLoteDevolver(cab, formatearMomento) : `${ETIQUETA_TIPO_LOTE[cab.tipo]} del ${formatearMomento(cab.created_at)}`) : "Lote"}
      descripcion={cab ? `${textoUsuarioLote(cab)} · ${cab.anio} · ${textoResultadoAprobar({ aplicadas: cab.resumen.aplicadas, rechazadas: totalRechazadasLote(cab.resumen) }, cab.tipo)}` : undefined}
      onCerrar={onCerrar}
      ancho="max-w-6xl"
      pie={
        <>
          {puede && (
            <Button
              variante="peligro"
              disabled={marcadasValidas.length === 0}
              onClick={() =>
                onRevertir({
                  tipo: "lote",
                  loteId,
                  filas: marcadasValidas.map((f) => f.fila_id as string),
                  etiqueta: `${plural(marcadasValidas.length, "fila marcada", "filas marcadas")} del lote`,
                  deshacer,
                })
              }
            >
              {verbo} las marcadas ({marcadasValidas.length})
            </Button>
          )}
          {puede && (
            <Button variante="peligro" onClick={() => onRevertir({ tipo: "lote", loteId, etiqueta: "el lote entero", deshacer })}>
              {verbo} el lote entero
            </Button>
          )}
          <Button variante="secundario" onClick={onCerrar}>
            Cerrar
          </Button>
        </>
      }
    >
      {lectura.error && <Alert tono="alerta">{lectura.error}</Alert>}
      {lectura.cargando && !detalle && <Cargando texto="Leyendo el lote…" />}
      {detalle && (
        <div className="space-y-3">
          {detalle.nota && <p className="text-sm text-tinta">Nota: {detalle.nota}</p>}
          <DataTable etiqueta="Filas del lote" columnas={columnas} filas={detalle.filas} claveFila={(f) => f.id} vacio="El lote no tiene filas." />
        </div>
      )}
    </Modal>
  );
}

// ─── Revertir (lote, filas marcadas o confirmación) ───

/** Simula la reversión (el efecto en 2027 si es de 2026, lo que no se toca) y, al confirmar, la aplica. */
export function RevertirModal({
  proyeccionId,
  destino,
  nombres,
  onCerrar,
  onIrACrecimientos,
}: {
  proyeccionId: string;
  destino: DestinoReversion;
  nombres: Nombres;
  onCerrar: (huboCambios: boolean) => void | Promise<void>;
  onIrACrecimientos: () => void;
}) {
  // El destino se fija al abrir (el hook genera los `lote_id` de la reversión una sola vez).
  const [fijo] = useState(destino);
  const { estado, resimular, aplicar } = useReversion(proyeccionId, fijo);
  const [nota, setNota] = useState("");
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const hecho = estado.fase === "terminada";
  const sim = estado.sim?.combinado ?? null;
  const final = estado.final;
  const deshacer = fijo.deshacer === true;
  const verbo = deshacer ? "Deshacer" : "Revertir";

  async function pedirYAplicar() {
    if (!sim) return;
    const pregunta = deshacer
      ? `¿Deshacer ${fijo.etiqueta}? ${plural(sim.totales.aplicadas, "registro recupera", "registros recuperan")} la decisión que tenía; lo que alguien decidió después no se toca.`
      : `¿Revertir ${fijo.etiqueta}? ${plural(sim.totales.aplicadas, "fila vuelve", "filas vuelven")} a la propuesta; lo que otra persona cambió después no se toca.`;
    if (!(await confirmar({ titulo: `${verbo} ${fijo.etiqueta}`, mensaje: pregunta, confirmar: verbo }))) return;
    void aplicar(nota);
  }

  let cuerpo;
  let pie;
  if (hecho && final) {
    cuerpo = (
      <div className="space-y-4">
        <Alert tono={final.totales.aplicadas > 0 ? "exito" : "info"}>{textoResultadoAprobar(final.totales, deshacer ? "revertir_cola_larga" : "revertir")}</Alert>
        {final.crecimientos_a_reaprobar.length > 0 && (
          <Alert tono="alerta">
            {final.crecimientos_a_reaprobar.length === 1 ? "1 GM queda" : `${final.crecimientos_a_reaprobar.length} GM quedan`} con crecimientos que reaprobar.{" "}
            <button type="button" onClick={onIrACrecimientos} className="font-medium underline underline-offset-2">
              Ir a Crecimientos
            </button>
          </Alert>
        )}
        <ResumenResultado r={final} nombres={nombres} reversion deshacer={deshacer} />
      </div>
    );
    pie = <Button onClick={() => void onCerrar(true)}>Listo</Button>;
  } else if (estado.fase === "simulando") {
    cuerpo = (
      <p className="py-8 text-center text-sm text-tinta-suave" role="status">
        {deshacer ? "Simulando el «Deshacer», sin escribir nada…" : "Simulando la reversión, sin escribir nada…"}
      </p>
    );
    pie = (
      <Button variante="secundario" onClick={() => void onCerrar(false)}>
        Cancelar
      </Button>
    );
  } else if (estado.fase === "aplicando") {
    cuerpo = (
      <p className="py-8 text-center text-sm font-medium text-tinta" role="status">
        {deshacer ? "Deshaciendo…" : "Revirtiendo…"}
      </p>
    );
    pie = <Button disabled>Escribiendo…</Button>;
  } else if (!sim) {
    cuerpo = estado.error ? (
      <ErrorConAcciones
        error={estado.error}
        acciones={{
          reintentar: { etiqueta: "Simular de nuevo", onClick: resimular },
          simular_de_nuevo: { etiqueta: "Simular de nuevo", onClick: resimular },
          recargar: { etiqueta: "Cerrar y actualizar", onClick: () => void onCerrar(true) },
        }}
      />
    ) : (
      <Alert>{deshacer ? "No se pudo simular el «Deshacer»." : "No se pudo simular la reversión."}</Alert>
    );
    pie = (
      <Button variante="secundario" onClick={() => void onCerrar(false)}>
        Cerrar
      </Button>
    );
  } else {
    cuerpo = (
      <div className="space-y-4">
        {estado.error && (
          <ErrorConAcciones
            error={estado.error}
            acciones={{
              reintentar: { etiqueta: "Reintentar", onClick: () => void pedirYAplicar() },
              simular_de_nuevo: { etiqueta: "Simular de nuevo", onClick: resimular },
              recargar: { etiqueta: "Cerrar y actualizar", onClick: () => void onCerrar(true) },
            }}
          />
        )}
        {sim.crecimientos_a_reaprobar.length > 0 && (
          <Alert tono="alerta">
            Esta reversión dejará {sim.crecimientos_a_reaprobar.length === 1 ? "1 GM" : `${sim.crecimientos_a_reaprobar.length} GM`} con crecimientos que reaprobar: hasta reaprobarlos no se podrá aprobar el año siguiente ni cerrar.
          </Alert>
        )}
        <ResumenResultado r={sim} nombres={nombres} reversion deshacer={deshacer} />
        <Field label="Nota (opcional)" hint="Queda en el historial.">
          <Input value={nota} maxLength={MAX_NOTA_LOTE} onChange={(e) => setNota(e.target.value)} />
        </Field>
      </div>
    );
    pie = (
      <>
        <Button variante="secundario" onClick={() => void onCerrar(false)}>
          Cancelar
        </Button>
        <Button variante="peligro" onClick={() => void pedirYAplicar()} disabled={sim.totales.aplicadas === 0}>
          {verbo} {plural(sim.totales.aplicadas, deshacer ? "registro" : "fila", deshacer ? "registros" : "filas")}
        </Button>
      </>
    );
  }

  return (
    <Modal
      titulo={`${verbo} ${fijo.etiqueta}`}
      descripcion={
        deshacer
          ? "Cada registro devuelto que sigue sin decidir recupera la decisión que tenía antes (cifra, autor, fecha y lote). Lo decidido después no se toca. Un «Deshacer» no se deshace."
          : "Vuelven a la propuesta solo las filas que nadie cambió después del lote. Una reversión no se puede revertir."
      } onCerrar={() => void onCerrar(hecho)} cerrable={estado.fase !== "aplicando"} ancho="max-w-5xl" pie={pie}>
      {cuerpo}
      {dialogoConfirmar}
    </Modal>
  );
}
