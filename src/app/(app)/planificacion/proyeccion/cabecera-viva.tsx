"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { ProyeccionVivaApi, SaludApi } from "@/lib/proyeccion/tipos-viva";
import {
  ayudaChipSalud,
  destinoChipSalud,
  esFoto,
  etiquetaAvanzarCorte,
  etiquetaTipoFoto,
  mesCorto,
  momentoCorto,
  textoCambiosDesdeFoto,
  textoChipSalud,
  tituloViva,
  type DestinoChip,
} from "@/lib/proyeccion/viva-vista";

const TIPO_EVENTO: Record<string, string> = {
  decision: "decisión",
  decision_tienda: "decisión de tienda",
  ia: "propuesta IA aceptada",
  aplicar_curva: "curva aplicada",
  parametros: "parámetros",
  recalcular: "recálculo",
  avanzar_corte: "corte avanzado",
  lote_aprobacion: "aprobación en bloque",
  lote_cola_larga: "cola larga",
  lote_mesa: "mesa de decisión",
  deshacer: "deshacer",
  foto: "foto",
};

const CLASE_CHIP: Record<SaludApi["gravedad"], string> = {
  critico: "border-alerta/40 bg-alerta-suave text-alerta hover:bg-alerta/15",
  aviso: "border-aviso/50 bg-aviso-suave text-tinta hover:bg-aviso/20",
};

/**
 * 07k §4.1: los cinco chips de salud de la viva, solo los que tienen algo. Reemplazan al modal de «Cerrar»: no bloquean nada, dicen qué falta y
 * llevan a donde se arregla (pestaña, mesa, avanzar el corte o recalcular). Cada chip es un blanco de toque de 44 px en el celular.
 */
export function ChipsSalud({ salud, calculando, onDestino }: { salud: readonly SaludApi[]; calculando: boolean; onDestino: (d: DestinoChip) => void }) {
  if (calculando) return <p className="text-xs text-tinta-suave">Salud: se revisa al terminar el cálculo.</p>;
  if (salud.length === 0) {
    return (
      <p className="text-xs text-exito" role="status">
        Salud: nada pendiente.
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Salud de la proyección">
      {salud.map((s) => {
        const destino = destinoChipSalud(s);
        const clase = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 tactil:px-3 ${CLASE_CHIP[s.gravedad]}`;
        const ayuda = ayudaChipSalud(s);
        const contenido = (
          <>
            <span aria-hidden>{s.gravedad === "critico" ? "●" : "○"}</span>
            {textoChipSalud(s)}
          </>
        );
        return (
          <li key={s.grupo}>
            {destino.tipo === "enlace" ? (
              <Link href={destino.href} className={clase} title={ayuda} aria-label={`${textoChipSalud(s)}: ${ayuda}`}>
                {contenido}
              </Link>
            ) : (
              <button type="button" className={clase} title={ayuda} aria-label={`${textoChipSalud(s)}: ${ayuda}`} onClick={() => onDestino(destino)}>
                {contenido}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Cabecera de la proyección viva (07k §4.1), sobre la cabecera de siempre: qué es («Compras, Huecos y la Mesa leen esta proyección»), el botón
 * principal «Actualizar con la venta hasta …» cuando hay meses publicados más nuevos que sus datos, los cambios desde la foto de referencia, la
 * salud en cinco chips y las acciones «Guardar foto» y «Fotos». No hay selector de versión, ni «Nueva proyección», «Copiar», «Cerrar»,
 * «Archivar» o «Eliminar».
 */
export function CabeceraViva({
  viva,
  calculando,
  ocupado,
  hoy,
  onAvanzarCorte,
  onGuardarFoto,
  onDestinoChip,
}: {
  viva: ProyeccionVivaApi;
  calculando: boolean;
  ocupado: boolean;
  /** Fecha de Lima (`aaaa-mm-dd`) para «hoy 20:12». */
  hoy: string;
  onAvanzarCorte: () => void;
  onGuardarFoto: () => void;
  onDestinoChip: (d: DestinoChip) => void;
}) {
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
          {cambios && <p className="text-sm text-tinta">{cambios}</p>}
          {ev && (
            <p className="text-xs text-tinta-suave">
              Último cambio: {momentoCorto(ev.created_at, hoy)} · {ev.usuario_nombre || "Automático"} · {TIPO_EVENTO[ev.tipo] ?? ev.tipo.replace(/_/g, " ")}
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
        <Alert tono="aviso">El último cálculo no terminó: mientras tanto Compras lee la foto de {mesCorto(viva.foto_referencia?.periodo ?? viva.hasta_periodo)}. Recalcula para completarlo.</Alert>
      )}
    </section>
  );
}

/**
 * Banda gris de una foto o de una proyección del archivo anterior abierta en solo lectura (§4.1): «Foto de nov-26 · solo lectura» con «Volver a la
 * viva». Sin controles de decisión (la pantalla los deshabilita porque no está en trabajo).
 */
export function BandaSoloLectura({ proyeccion, onVolver }: { proyeccion: ProyeccionApi; onVolver: (() => void) | null }) {
  const tipo = etiquetaTipoFoto(proyeccion.foto_motivo);
  const texto = esFoto(proyeccion)
    ? `${proyeccion.nombre} · ${tipo ?? "foto"} · datos hasta ${mesCorto(proyeccion.hasta_periodo)} · solo lectura`
    : `${proyeccion.nombre} · ${proyeccion.estado === "cerrada" ? "cerrada" : "archivada"} (archivo anterior) · solo lectura`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borde bg-neutro-suave px-4 py-3" role="status">
      <p className="text-sm font-medium text-tinta">{texto}</p>
      {onVolver && (
        <Button variante="secundario" tamano="sm" onClick={onVolver}>
          Volver a la viva
        </Button>
      )}
    </div>
  );
}
