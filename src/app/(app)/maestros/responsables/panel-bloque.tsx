"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Select } from "@/components/ui/form";
import { useConfirmar } from "@/components/ui/use-confirmar";
import {
  describirPlan,
  motivoBloqueoBloque,
  nombreVisible,
  planBloque,
  type AmbitoBloque,
} from "@/lib/responsables/pantalla";
import type { AsignarMasivaCuerpo, CeldaResponsable, AsignableGm } from "@/lib/responsables/tipos-api";
import { etiquetaAsignableGm } from "./vista-asignables";

const QUITAR = "__quitar__";

/**
 * Panel en línea de la asignación en bloque (una fila, una columna o toda la
 * matriz). El texto del plan se calcula en el cliente; el servidor recalcula
 * todo al aplicar (nunca pisa a quien se asignó mientras tanto con la casilla
 * apagada). Se monta con `key` por ámbito para que su estado empiece limpio.
 */
export function PanelBloque({
  ambito,
  titulo,
  deLabel,
  celdas,
  asignables,
  ocupado,
  onCerrar,
  onAplicar,
}: {
  ambito: AmbitoBloque;
  /** "Asignar combinaciones de HOMBRE". */
  titulo: string;
  /** Complemento para los textos: "de HOMBRE", "del mundo URBANO", "de toda la matriz". */
  deLabel: string;
  celdas: readonly CeldaResponsable[];
  /** Compradores y gerentes de compras activos (asignables), ya ordenados. */
  asignables: readonly AsignableGm[];
  ocupado: boolean;
  onCerrar: () => void;
  onAplicar: (cuerpo: AsignarMasivaCuerpo, quitar: boolean) => Promise<void>;
}) {
  const [destinoElegido, setDestino] = useState("");
  // Si el responsable elegido deja de estar entre los asignables (lo desactivaron o eliminaron desde otro lado),
  // el destino vuelve a "Elige un responsable…" para que el texto y el botón no hablen de otra cosa.
  const destino =
    destinoElegido === "" || destinoElegido === QUITAR || asignables.some((c) => c.id === destinoElegido) ? destinoElegido : "";
  const [reemplazar, setReemplazar] = useState(false);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();

  const quitar = destino === QUITAR;
  const perfilId = destino === "" || quitar ? null : destino;
  const comprador = asignables.find((c) => c.id === destino) ?? null;
  const nombreComprador = comprador ? nombreVisible(comprador) : null;

  const plan = useMemo(() => planBloque(celdas, ambito, { perfilId, reemplazar }), [celdas, ambito, perfilId, reemplazar]);
  const motivo = motivoBloqueoBloque(plan, { elegido: destino !== "", quitar, reemplazar });

  async function aplicar() {
    if (motivo || ocupado) return;
    if (quitar) {
      if (!(await confirmar({ titulo: "Quitar responsable", mensaje: `Se quitará el responsable de ${plan.aplicar} combinaciones ${deLabel}. Quedarán como faltantes. ¿Continuar?`, confirmar: "Quitar responsable" }))) return;
    } else if (plan.reemplazos > 0) {
      if (
        !(await confirmar({
          titulo: "Reemplazar responsable",
          mensaje: `Se reemplazará el responsable de ${plan.reemplazos} ${plan.reemplazos === 1 ? "combinación" : "combinaciones"} ${deLabel} por ${nombreComprador}. ¿Continuar?`,
          confirmar: "Reemplazar",
        }))
      )
        return;
    }
    void onAplicar({ combinaciones: plan.combinaciones, perfil_id: perfilId, solo_faltantes: !quitar && !reemplazar }, quitar);
  }

  return (
    <section aria-label={titulo} className="space-y-3 rounded-xl border border-marca/30 bg-marca-suave/40 p-4">
      <h2 className="text-sm font-semibold text-tinta">{titulo}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Responsable">
          <Select value={destino} onChange={(e) => setDestino(e.target.value)} disabled={ocupado}>
            <option value="">Elige un responsable…</option>
            <option value={QUITAR}>Quitar responsable</option>
            {asignables.map((c) => (
              <option key={c.id} value={c.id}>
                {etiquetaAsignableGm(c)}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-tinta">
          <Checkbox checked={reemplazar} onChange={setReemplazar} disabled={ocupado} label="Reemplazar también las que ya tienen responsable" />
          Reemplazar también las que ya tienen responsable
        </label>
      </div>

      {destino !== "" && <p className="text-sm text-tinta">{describirPlan(plan, deLabel, nombreComprador)}</p>}
      {motivo && destino !== "" && <p className="text-xs text-tinta-suave">{motivo}</p>}

      <div className="flex flex-wrap gap-2">
        <Button tamano="sm" onClick={() => void aplicar()} disabled={ocupado || motivo !== null} title={motivo ?? undefined}>
          {ocupado ? "Aplicando…" : "Aplicar"}
        </Button>
        <Button tamano="sm" variante="fantasma" onClick={onCerrar} disabled={ocupado}>
          Cancelar
        </Button>
      </div>
      {dialogoConfirmar}
    </section>
  );
}
