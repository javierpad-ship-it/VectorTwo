"use client";

import Link from "next/link";
import type { SaludApi } from "@/lib/proyeccion/tipos-viva";
import { ayudaChipSalud, destinoChipSalud, textoChipSalud, type DestinoChip } from "@/lib/proyeccion/viva-vista";

const CLASE_CHIP: Record<SaludApi["gravedad"], string> = {
  critico: "border-alerta/40 bg-alerta-suave text-alerta",
  aviso: "border-aviso/50 bg-aviso-suave text-tinta",
};
const HOVER_CHIP: Record<SaludApi["gravedad"], string> = {
  critico: "hover:bg-alerta/15",
  aviso: "hover:bg-aviso/20",
};

/**
 * 07k §4.1 y §4.6: los cinco chips de salud de la viva, solo los que tienen algo. Reemplazan al modal de «Cerrar»: no bloquean nada, dicen qué
 * falta y llevan a donde se arregla. Cada chip es un blanco de toque de 44 px en el celular.
 *
 * - En Proyección (`onDestino`): el destino de `destinoChipSalud` (pestaña de la misma pantalla, avanzar el corte o recalcular; la mesa es un
 *   enlace).
 * - En las demás pantallas (Inicio, M14 «Bloqueos»), sin `onDestino`: el `enlace` que trae la API, que el servidor arma con la MISMA regla
 *   (`salud-destino.ts`). Sin enlace (`null`), el chip es solo texto.
 */
export function ChipsSalud({
  salud,
  calculando = false,
  onDestino,
  etiqueta = "Salud de la proyección",
}: {
  salud: readonly SaludApi[];
  calculando?: boolean;
  onDestino?: (d: DestinoChip) => void;
  etiqueta?: string;
}) {
  if (calculando) return <p className="text-xs text-tinta-suave">Salud: se revisa al terminar el cálculo.</p>;
  if (salud.length === 0) {
    return (
      <p className="text-xs text-exito" role="status">
        Salud: nada pendiente.
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={etiqueta}>
      {salud.map((s) => {
        const base = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tactil:min-h-11 tactil:px-3 ${CLASE_CHIP[s.gravedad]}`;
        const clase = `${base} transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca ${HOVER_CHIP[s.gravedad]}`;
        const ayuda = ayudaChipSalud(s);
        const rotulo = `${textoChipSalud(s)}: ${ayuda}`;
        const contenido = (
          <>
            <span aria-hidden>{s.gravedad === "critico" ? "●" : "○"}</span>
            {textoChipSalud(s)}
          </>
        );
        let chip;
        if (onDestino) {
          const destino = destinoChipSalud(s);
          chip =
            destino.tipo === "enlace" ? (
              <Link href={destino.href} className={clase} title={ayuda} aria-label={rotulo}>
                {contenido}
              </Link>
            ) : (
              <button type="button" className={clase} title={ayuda} aria-label={rotulo} onClick={() => onDestino(destino)}>
                {contenido}
              </button>
            );
        } else if (s.enlace) {
          chip = (
            <Link href={s.enlace} className={clase} title={ayuda} aria-label={rotulo}>
              {contenido}
            </Link>
          );
        } else {
          chip = (
            <span className={base} title={ayuda} aria-label={rotulo}>
              {contenido}
            </span>
          );
        }
        return <li key={s.grupo}>{chip}</li>;
      })}
    </ul>
  );
}
