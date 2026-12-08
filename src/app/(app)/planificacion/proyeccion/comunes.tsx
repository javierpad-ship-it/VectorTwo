"use client";

import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AYUDA_CERRAR_EN_CURSO, etiquetaBotonSecundario, textoOperacionEnCurso, type OperacionLarga } from "./operacion-larga-vista";
import type { AvisoFila, EstadoLinea, ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import { accionDeCodigoViva, ETIQUETA_ACCION_VIVA } from "@/lib/proyeccion/viva-vista";
import type { ErrorAccion } from "./use-proyeccion";
import { accionParaCodigo, ETIQUETA_ACCION, ETIQUETA_ESTADO_LINEA, textoAviso, TONO_ESTADO_LINEA, tonoAviso } from "./vista";

/**
 * Un error de la API con la acción que corresponde a su código de negocio (los `409` de M7): `datos_cambiaron` →
 * calcular de nuevo; `calculo_en_curso` o proyección ya cerrada → actualizar la pantalla. El mensaje del servidor se
 * muestra siempre tal cual: nunca se traga.
 */
export function AlertaError({
  error,
  onCerrar,
  onRecalcular,
  onRecargar,
  onVolverALaViva,
  onGuardarFoto,
  tono = "alerta",
}: {
  error: ErrorAccion | string;
  onCerrar: () => void;
  onRecalcular?: () => void;
  onRecargar?: () => void;
  /** 07k: los códigos de la proyección viva (`no_se_elimina`, `no_es_viva`) ofrecen volver a la viva… */
  onVolverALaViva?: () => void;
  /** …y los del ciclo retirado (`410 retirada`, `409 una_sola_viva`), guardar una foto. */
  onGuardarFoto?: () => void;
  tono?: "alerta" | "info";
}) {
  const e: ErrorAccion = typeof error === "string" ? { mensaje: error, codigo: null } : error;
  const accion = accionParaCodigo(e.codigo);
  const manejador = accion === "recalcular" ? onRecalcular : accion === "recargar" ? onRecargar : undefined;
  const viva = accion ? null : accionDeCodigoViva(e.codigo);
  const manejadorViva = viva === "volver_a_la_viva" ? onVolverALaViva : viva === "guardar_foto" ? onGuardarFoto : viva === "recargar" ? onRecargar : undefined;
  return (
    <Alert tono={tono} onCerrar={onCerrar}>
      <span className="block">{e.mensaje}</span>
      {accion && manejador && (
        <span className="mt-1 block">
          <button type="button" onClick={manejador} className="font-medium underline underline-offset-2 tactil:min-h-11">
            {ETIQUETA_ACCION[accion]}
          </button>
        </span>
      )}
      {viva && manejadorViva && (
        <span className="mt-1 block">
          <button type="button" onClick={manejadorViva} className="font-medium underline underline-offset-2 tactil:min-h-11">
            {ETIQUETA_ACCION_VIVA[viva]}
          </button>
        </span>
      )}
    </Alert>
  );
}

/** Avisos de una fila, tienda o registro: los de alerta con `Badge` de alerta y el texto completo al pasar el cursor. */
export function Avisos({ avisos, detalle = false, textos }: { avisos: readonly AvisoFila[]; detalle?: boolean; textos?: Partial<Record<AvisoFila, string>> }) {
  if (avisos.length === 0) return null;
  if (detalle) {
    return (
      <ul className="space-y-1.5">
        {avisos.map((a) => (
          <li key={a}>
            <Alert tono={tonoAviso(a) === "alerta" ? "alerta" : "info"}>{textos?.[a] ?? textoAviso(a)}</Alert>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {avisos.map((a) => (
        <span key={a} title={textos?.[a] ?? textoAviso(a)}>
          <Badge tono={tonoAviso(a) === "alerta" ? "alerta" : "neutro"}>{a.replace(/_/g, " ")}</Badge>
        </span>
      ))}
    </span>
  );
}

export function BadgeEstadoLinea({ estado }: { estado: EstadoLinea }) {
  return <Badge tono={TONO_ESTADO_LINEA[estado]}>{ETIQUETA_ESTADO_LINEA[estado]}</Badge>;
}

/** 07k: la viva se rotula «Viva» y una foto, «Foto» (las dos siguen siendo `en_trabajo` y `archivada` en la base). */
export function BadgeEstadoProyeccion({ estado, esViva = false, foto = false }: { estado: ProyeccionApi["estado"]; esViva?: boolean; foto?: boolean }) {
  if (foto) return <Badge tono="neutro">Foto · solo lectura</Badge>;
  if (estado === "en_trabajo" && esViva) return <Badge tono="marca">Viva</Badge>;
  if (estado === "en_trabajo") return <Badge tono="marca">En trabajo</Badge>;
  if (estado === "cerrada") return <Badge tono="exito">Cerrada</Badge>;
  return <Badge tono="neutro">Archivada</Badge>;
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return <p className="py-8 text-center text-sm text-tinta-suave">{texto}</p>;
}

/** Texto con un enlace que parece botón, para acciones dentro de una frase. */
export function BotonEnlace({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca disabled:cursor-not-allowed disabled:opacity-50">
      {children}
    </button>
  );
}

/** Celda numérica alineada a la derecha con cifras de ancho fijo. */
export const NUM = "text-right font-mono tabular-nums";

/**
 * Pie de un modal con una operación larga que el servidor no deja cancelar: mientras corre, el texto dice qué hace, cuánto lleva y que
 * cerrar la ventana no la cancela; el botón secundario pasa de «Cancelar» a «Cerrar» (habilitado: solo cierra la ventana).
 */
export function TextoOperacionEnCurso({ operacion, segundos }: { operacion: OperacionLarga; segundos: number }) {
  return <span className="mr-auto max-w-md text-sm text-tinta-suave">{textoOperacionEnCurso(operacion, segundos)}</span>;
}

export function BotonCancelarOCerrar({ enCurso, onCancelar, onCerrarEnCurso }: { enCurso: boolean; onCancelar: () => void; onCerrarEnCurso: () => void }) {
  return (
    <Button variante="fantasma" onClick={enCurso ? onCerrarEnCurso : onCancelar} title={enCurso ? AYUDA_CERRAR_EN_CURSO : undefined} aria-label={enCurso ? `Cerrar. ${AYUDA_CERRAR_EN_CURSO}` : undefined}>
      {etiquetaBotonSecundario(enCurso)}
    </Button>
  );
}
