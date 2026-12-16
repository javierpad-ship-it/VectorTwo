"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { MarcaPendiente } from "@/components/inicio/marca-pendiente";
import { enlaceMesa, textoAvisoPrevioMesa, TEXTO_NO_BLOQUEA, urlPendientesMesa, vistaAccesoMesa, type PendientesMesaApi } from "./vista-pendientes";

/** El acceso de Inicio ya resuelto: «Mesa de decisión: n pendientes» con «Abrir la mesa»; nada con 0 pendientes. */
export function AccesoMesaVista({ pendientes }: { pendientes: PendientesMesaApi | null }) {
  const v = vistaAccesoMesa(pendientes);
  if (v.tipo === "nada") return null;
  return (
    <Alert tono="info">
      <span className="block font-medium">{v.texto}</span>
      <span className="block">
        {v.detalle}{" "}
        <Link href={v.enlace} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2 sm:min-h-0">
          Abrir la mesa
        </Link>
      </span>
    </Alert>
  );
}

/**
 * Inicio (ficha 07j E2, §4.8): lee `GET /api/mesa/pendientes` (la proyección en trabajo más reciente) y pinta el acceso. Solo se monta para admin y
 * planner (la ruta va con `requirePlanner`). Mientras carga, con 0 pendientes o si la lectura falla no ocupa lugar: es un atajo y no debe tapar Inicio.
 * UX 10 · M10: cargando o con error deja su marca (oculta), y lo que muestra lleva `data-pendiente`.
 */
export function AccesoMesa() {
  const lectura = useLectura<PendientesMesaApi>(urlPendientesMesa());
  if (lectura.error) return <MarcaPendiente estado="error" />;
  if (!lectura.datos) return <MarcaPendiente estado="cargando" />;
  if (vistaAccesoMesa(lectura.datos).tipo === "nada") return null;
  return (
    <div data-pendiente="">
      <AccesoMesaVista pendientes={lectura.datos} />
    </div>
  );
}

/** El aviso previo ya resuelto (presentacional). `error`: la lectura falló; se dice sin bloquear. */
export function AvisoMesaPrevioVista({ pendientes, error = null, onIr }: { pendientes: PendientesMesaApi | null; error?: string | null; onIr?: () => void }) {
  if (error)
    return (
      <Alert tono="neutro">
        No se pudo revisar si quedan láminas de la mesa de decisión sin escribir: {error} {TEXTO_NO_BLOQUEA}
      </Alert>
    );
  const t = textoAvisoPrevioMesa(pendientes);
  if (!t) return null;
  return (
    <Alert tono="aviso">
      <span className="block font-medium">{t.texto}</span>
      {t.laminas && <span className="mt-1 block break-words text-xs">{t.laminas}</span>}
      <span className="mt-1 block">
        {TEXTO_NO_BLOQUEA}{" "}
        <Link href={enlaceMesa(pendientes?.proyeccion ?? null)} onClick={onIr} className="font-medium underline underline-offset-2">
          Ir a la mesa
        </Link>
      </span>
    </Alert>
  );
}

/**
 * Aviso previo de Cerrar y Archivar (07j E2, §5.7 «Efectos en M7»): «N láminas aprobadas no están escritas en esta proyección», leído antes de
 * confirmar con `GET /api/mesa/pendientes?proyeccion=`. Nunca bloquea: el botón de confirmar no depende de él.
 */
export function AvisoMesaPrevio({ proyeccionId, onIr }: { proyeccionId: string; onIr?: () => void }) {
  const lectura = useLectura<PendientesMesaApi>(urlPendientesMesa(proyeccionId));
  if (lectura.cargando && !lectura.datos) return null;
  return <AvisoMesaPrevioVista pendientes={lectura.datos} error={lectura.error} onIr={onIr} />;
}
