"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_ENTREGAS } from "@/lib/compras/tipos";
import type { Mes } from "@/lib/compras/tipos-api";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import {
  crearCorreccion,
  entregasDelEditor,
  estadoEditorEntregas,
  inicialEditorEntregas,
  repartirIguales,
  textoEntregas,
  todoEnUnMes,
  type FilaEditorEntregas,
} from "./vista-correcciones";

export const AVISO_ENTREGAS_CON_EMBARQUE = "Con embarque, la línea lleva una sola entrega. Si de verdad llega en partes, quita el embarque o parte la línea en el archivo.";

/**
 * El editor de entregas de UNA fila (ficha 08n §4.3): una tabla de mes y unidades con [+ Agregar mes] y [Quitar] (hasta 24; con embarque, uno),
 * la suma en vivo («Suman 300 de 500 unidades.», en rojo mientras no cuadre), [Todo en un mes] y [Repartir en partes iguales]. [Usar estas
 * entregas] va con `aria-disabled` mientras haya un problema y, al pulsarlo, lleva el foco al primero (patrón de UX 10). Lo usan el corrector de
 * entregas y el de embarque («o cambia el mes de las filas»).
 */
export function EditorEntregas({
  titulo,
  alcance,
  detalle,
  inicial,
  total,
  conEmbarque,
  ocupado,
  onUsar,
  onCerrar,
}: {
  titulo: string;
  alcance: string;
  detalle: string;
  inicial: FilaEditorEntregas[];
  /** Las UNIDADES de la fila (las entregas tienen que sumarlas), o `null` si no se pueden leer. */
  total: number | null;
  conEmbarque: boolean;
  ocupado: boolean;
  onUsar: (entregas: { periodo: Mes; unidades: number }[]) => void;
  onCerrar: () => void;
}) {
  const base = useId();
  const [filas, setFilas] = useState<FilaEditorEntregas[]>(inicial);
  const [intento, setIntento] = useState(false);
  const estado = estadoEditorEntregas(filas, total, conEmbarque);
  const tope = conEmbarque ? 1 : MAX_ENTREGAS;
  const idControl = (i: number, campo: "mes" | "unidades") => `${base}-${i}-${campo}`;
  const poner = (i: number, cambio: Partial<FilaEditorEntregas>) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, ...cambio } : f)));

  function usar() {
    setIntento(true);
    if (estado.problema) {
      const p = estado.problema;
      const destino = document.getElementById(idControl(Math.min(p.indice, filas.length - 1), p.campo));
      destino?.focus();
      return;
    }
    onUsar(entregasDelEditor(filas));
  }

  return (
    <Modal
      titulo={titulo}
      descripcion={alcance}
      onCerrar={onCerrar}
      ancho="max-w-xl"
      pantallaCompleta
      enPortal
      pie={
        <>
          <Button variante="secundario" className="w-full sm:w-auto" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button className="w-full sm:w-auto" onClick={usar} disabled={ocupado} aria-disabled={estado.problema !== null || undefined} aria-describedby={`${base}-suma`}>
            Usar estas entregas
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <CabeceraCorrector alcance={alcance} detalle={detalle} />
        {conEmbarque && <Alert tono="info">{AVISO_ENTREGAS_CON_EMBARQUE}</Alert>}
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-medium text-tinta-suave">
            <span>Mes</span>
            <span>Unidades</span>
            <span className="sr-only">Quitar</span>
          </div>
          {filas.map((f, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
              <Input
                id={idControl(i, "mes")}
                type="month"
                className="h-11 sm:h-10"
                aria-label={`Mes de la entrega ${i + 1}`}
                aria-invalid={intento && estado.problema?.indice === i && estado.problema.campo === "mes" ? true : undefined}
                value={f.mes}
                onChange={(e) => poner(i, { mes: e.target.value })}
              />
              <Input
                id={idControl(i, "unidades")}
                inputMode="numeric"
                className="num h-11 text-right sm:h-10"
                aria-label={`Unidades de la entrega ${i + 1}`}
                aria-invalid={intento && estado.problema?.indice === i && estado.problema.campo === "unidades" ? true : undefined}
                value={f.unidades}
                onChange={(e) => poner(i, { unidades: e.target.value.replace(/[^\d]/g, "") })}
              />
              <Button variante="fantasma" tamano="sm" className="tactil:min-h-11" disabled={filas.length === 1} onClick={() => setFilas((fs) => fs.filter((_, j) => j !== i))} aria-label={`Quitar la entrega ${i + 1}`}>
                Quitar
              </Button>
            </div>
          ))}
          <p id={`${base}-suma`} aria-live="polite" className={`text-sm font-medium ${estado.cuadra ? "text-exito" : "text-alerta"}`}>
            {estado.texto}
          </p>
          {intento && estado.problema && <p className="text-xs font-medium text-alerta">{estado.problema.texto}</p>}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" disabled={filas.length >= tope} onClick={() => setFilas((fs) => [...fs, { mes: "", unidades: "" }])}>
            + Agregar mes
          </Button>
          <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => setFilas((fs) => todoEnUnMes(fs, total))}>
            Todo en un mes
          </Button>
          {!conEmbarque && total !== null && (
            <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" disabled={!filas.some((f) => f.mes !== "")} onClick={() => setFilas((fs) => repartirIguales(fs, total))}>
              Repartir en partes iguales
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** El corrector de ENTREGAS de una fila: el editor con la sugerencia del servidor; guarda una corrección por fila. */
export function CorrectorEntregas({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"entregas">) {
  const fila = grupo.filas[0];
  const donde = grupo.donde as { fila: number; referencia: string; linea_ordinal: string };
  const antes = [grupo.texto.entregas, grupo.texto.llegada].find((t) => t.trim() !== "") ?? "";
  return (
    <EditorEntregas
      titulo={`Entregas de la fila ${fila}`}
      alcance={alcance}
      detalle={grupo.detalle}
      inicial={inicialEditorEntregas(grupo)}
      total={grupo.unidades ?? ctx.unidadesDeFila(fila)}
      conEmbarque={grupo.con_embarque}
      ocupado={ctx.ocupado}
      onCerrar={onCerrar}
      onUsar={(entregas) => {
        ctx.onCorregir(crearCorreccion({ campo: "entregas", donde, entregas }, { texto: textoEntregas(entregas), antes: antes ? `«${antes}»` : `la fila ${fila}`, filas: grupo.filas }));
        onCerrar();
      }}
    />
  );
}
