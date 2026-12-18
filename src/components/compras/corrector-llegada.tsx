"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { formatearNumero } from "@/lib/formato";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import { crearCorreccion, dondeDeGrupo, textoDelGrupo } from "./vista-correcciones";

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** «Usar 2026-12 para las 8 filas con LLEGADA «diciembre»». */
export function textoUsarLlegada(mes: string, filas: number, texto: string): string {
  const cuantas = filas === 1 ? "la fila" : `las ${formatearNumero(filas)} filas`;
  return `Usar ${mes || "el mes"} para ${cuantas} con LLEGADA «${texto}»`;
}

/**
 * El corrector de LLEGADA, por valor (ficha 08n §4.3): un campo de mes prellenado con la sugerencia del servidor, si la hay. Vale para todas las
 * filas con ese texto en LLEGADA que fallan por eso.
 */
export function CorrectorLlegada({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"llegada">) {
  const [mes, setMes] = useState(grupo.sugerencia ?? "");
  const [intento, setIntento] = useState(false);
  const texto = textoDelGrupo(grupo);
  const valido = MES.test(mes);

  function usar() {
    setIntento(true);
    if (!valido) return;
    ctx.onCorregir(crearCorreccion({ campo: "llegada", donde: dondeDeGrupo(grupo) as { valor: string }, periodo: mes }, { texto: mes, antes: `«${texto}»`, filas: grupo.filas }));
    onCerrar();
  }

  return (
    <Modal
      titulo="Poner el mes de llegada"
      descripcion={alcance}
      onCerrar={onCerrar}
      ancho="max-w-lg"
      pantallaCompleta
      enPortal
      pie={
        <>
          <Button variante="secundario" className="w-full sm:w-auto" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button className="w-full sm:w-auto" onClick={usar} disabled={ctx.ocupado}>
            {textoUsarLlegada(valido ? mes : "", grupo.filas.length, texto)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <CabeceraCorrector alcance={alcance} detalle={grupo.detalle} />
        <Field label="Mes de llegada" obligatorio hint="El mes en que llega todo (aaaa-mm)." error={intento && !valido ? "Elige el mes." : undefined}>
          <Input type="month" className="h-11 sm:h-10" value={mes} onChange={(e) => setMes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
