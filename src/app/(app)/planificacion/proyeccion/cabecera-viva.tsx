"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { ProyeccionVivaApi } from "@/lib/proyeccion/tipos-viva";
import { ChipsSalud } from "@/components/proyeccion/chips-salud";
import {
  esFoto,
  etiquetaAvanzarCorte,
  etiquetaTipoEvento,
  etiquetaTipoFoto,
  mesCorto,
  momentoCorto,
  textoCalculoIncompleto,
  textoCambiosDesdeFoto,
  tituloViva,
  type DestinoChip,
} from "@/lib/proyeccion/viva-vista";
import { enlaceVerCambios } from "./vista";

/**
 * Cabecera de la proyección viva (07k §4.1), sobre la cabecera de siempre: qué es («Compras, Huecos y la Mesa leen esta proyección»), el botón
 * principal «Actualizar con la venta hasta …» cuando hay meses publicados más nuevos que sus datos, los cambios desde la foto de referencia, la
 * salud en cinco chips y las acciones «Guardar foto» y «Fotos». No hay selector de versión, ni «Nueva proyección», «Copiar», «Cerrar»,
 * «Archivar» o «Eliminar».
 *
 * 07k E2a (§12.5.1): «Historial» junto a «Guardar foto» y «Fotos» (abre el panel de eventos) y «Ver cambios» al lado de la línea de cambios desde la
 * foto (abre Comparar con la foto de referencia y la viva; no aparece si la foto de referencia es la viva, R6). La etiqueta del tipo del último cambio
 * sale de la tabla única `ETIQUETA_TIPO_EVENTO` de `viva-vista.ts`.
 */
export function CabeceraViva({
  viva,
  calculando,
  ocupado,
  hoy,
  onAvanzarCorte,
  onGuardarFoto,
  onHistorial,
  onDestinoChip,
}: {
  viva: ProyeccionVivaApi;
  calculando: boolean;
  ocupado: boolean;
  /** Fecha de Lima (`aaaa-mm-dd`) para «hoy 20:12». */
  hoy: string;
  onAvanzarCorte: () => void;
  onGuardarFoto: () => void;
  /** E2a: abre el panel «Historial». Sin él, el botón no se muestra. */
  onHistorial?: () => void;
  onDestinoChip: (d: DestinoChip) => void;
}) {
  const verCambios = enlaceVerCambios(viva);
  const avanzar = etiquetaAvanzarCorte(viva.hasta_periodo, viva.k_prima);
  const cambios = textoCambiosDesdeFoto(viva.foto_referencia, viva.cambios_desde_foto);
  const ev = viva.ultimo_evento;
  return (
    <section className="space-y-3 rounded-xl border border-marca/30 bg-superficie px-5 py-4 shadow-sm" aria-label="Proyección viva">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tono="marca">Viva</Badge>
            <h2 className="text-lg font-semibold text-tinta">{tituloViva(viva)}</h2>
          </div>
          <p className="text-sm text-tinta-suave">Compras, Huecos y la Mesa leen esta proyección.</p>
          {cambios && (
            <p className="text-sm text-tinta">
              {cambios}
              {verCambios && (
                <>
                  {" "}
                  <Link href={verCambios} className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca">
                    Ver cambios
                  </Link>
                </>
              )}
            </p>
          )}
          {ev && (
            <p className="text-xs text-tinta-suave">
              Último cambio: {momentoCorto(ev.created_at, hoy)} · {ev.usuario_nombre || "Automático"} · {etiquetaTipoEvento(ev.tipo)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {avanzar && (
            <Button disabled={ocupado || calculando} onClick={onAvanzarCorte}>
              {avanzar}
            </Button>
          )}
          <Button variante="secundario" disabled={ocupado || calculando} onClick={onGuardarFoto} title="Guarda una copia de solo lectura de la proyección tal como está ahora">
            Guardar foto
          </Button>
          {onHistorial && (
            <Button variante="secundario" onClick={onHistorial}>
              Historial
            </Button>
          )}
          <Link
            href="/planificacion/proyeccion/fotos"
            className="inline-flex h-10 items-center rounded-md border border-borde bg-superficie px-4 text-sm font-medium text-tinta hover:bg-neutro-suave focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11"
          >
            Fotos
          </Link>
        </div>
      </div>
      <ChipsSalud salud={viva.salud} calculando={calculando} onDestino={onDestinoChip} />
      {viva.calculo_incompleto && !calculando && (
        <Alert tono="aviso">{textoCalculoIncompleto(viva.foto_referencia)}</Alert>
      )}
    </section>
  );
}

/**
 * Banda gris de una foto o de una proyección del archivo anterior abierta en solo lectura (§4.1): «Foto de nov-26 · solo lectura» con «Volver a la
 * viva». Sin controles de decisión (la pantalla los deshabilita porque no está en trabajo). En una foto, además «Historial» (E2a): sus eventos, sin deshacer.
 */
export function BandaSoloLectura({ proyeccion, onVolver, onHistorial }: { proyeccion: ProyeccionApi; onVolver: (() => void) | null; /** E2a: el Historial de la foto, en solo lectura (§12.5.1). */ onHistorial?: () => void }) {
  const tipo = etiquetaTipoFoto(proyeccion.foto_motivo);
  const texto = esFoto(proyeccion)
    ? `${proyeccion.nombre} · ${tipo ?? "foto"} · datos hasta ${mesCorto(proyeccion.hasta_periodo)} · solo lectura`
    : `${proyeccion.nombre} · ${proyeccion.estado === "cerrada" ? "cerrada" : "archivada"} (archivo anterior) · solo lectura`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borde bg-neutro-suave px-4 py-3" role="status">
      <p className="text-sm font-medium text-tinta">{texto}</p>
      <div className="flex flex-wrap items-center gap-2">
        {onHistorial && (
          <Button variante="secundario" tamano="sm" onClick={onHistorial}>
            Historial
          </Button>
        )}
        {onVolver && (
          <Button variante="secundario" tamano="sm" onClick={onVolver}>
            Volver a la viva
          </Button>
        )}
      </div>
    </div>
  );
}
