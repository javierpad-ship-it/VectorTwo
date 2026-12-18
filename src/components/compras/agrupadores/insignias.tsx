import { Badge } from "@/components/ui/badge";
import {
  ETIQUETA_AVISO_AGRUPADOR,
  ETIQUETA_ESTADO_EMBARQUE,
  ETIQUETA_ESTADO_PAQUETE,
  ETIQUETA_ESTADO_VIAJE,
  ETIQUETA_RECEPCION_EMBARQUE,
  ETIQUETA_TIPO_EMBARQUE,
  type AvisoAgrupador,
  type EstadoEmbarque,
  type EstadoPaquete,
  type EstadoViaje,
  type RecepcionEmbarque,
  type ResponsableEfectivoApi,
  type TipoEmbarque,
  type ValidacionEmbarqueApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { textoResponsable, tonoAviso } from "./vista-agrupadores";
import { textoEstadoTarjeta, textoValidacion, TONO_ESTADO_TARJETA } from "./vista-tarjetas";

/** Piezas de presentación compartidas por las listas y los detalles de agrupadores (solo tokens del tema). */

const TONO_ESTADO_EMBARQUE: Record<EstadoEmbarque, "marca" | "exito" | "alerta" | "neutro"> = {
  planificado: "neutro",
  en_transito: "marca",
  recibido: "exito",
  cancelado: "alerta",
};

export function EstadoEmbarqueBadge({ estado }: { estado: EstadoEmbarque }) {
  return <Badge tono={TONO_ESTADO_EMBARQUE[estado]}>{ETIQUETA_ESTADO_EMBARQUE[estado]}</Badge>;
}

export function EstadoViajeBadge({ estado }: { estado: EstadoViaje }) {
  return <Badge tono={estado === "abierto" ? "exito" : estado === "cerrado" ? "neutro" : "alerta"}>{ETIQUETA_ESTADO_VIAJE[estado]}</Badge>;
}

export function EstadoPaqueteBadge({ estado }: { estado: EstadoPaquete }) {
  return <Badge tono={estado === "abierto" ? "neutro" : "alerta"}>{ETIQUETA_ESTADO_PAQUETE[estado]}</Badge>;
}

export function TipoEmbarqueBadge({ tipo }: { tipo: TipoEmbarque }) {
  return <Badge tono={tipo === "local" ? "marca" : "neutro"}>{ETIQUETA_TIPO_EMBARQUE[tipo]}</Badge>;
}

export function RecepcionBadge({ recepcion }: { recepcion: RecepcionEmbarque }) {
  if (recepcion === "sin_recibir" || recepcion === "vacio") return null;
  return <Badge tono={recepcion === "completa" ? "exito" : "marca"}>{ETIQUETA_RECEPCION_EMBARQUE[recepcion]}</Badge>;
}

/** Los avisos como badges con su explicación en `title`; `omitir` quita los que ya se muestran en otro sitio. */
export function AvisosBadges({ avisos, omitir = [] }: { avisos: readonly AvisoAgrupador[]; omitir?: readonly AvisoAgrupador[] }) {
  const visibles = avisos.filter((a) => !omitir.includes(a));
  if (visibles.length === 0) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {visibles.map((a) => (
        <span key={a} title={ETIQUETA_AVISO_AGRUPADOR[a]}>
          <Badge tono={tonoAviso(a)}>{a === "atrasado" ? "Atrasado" : ETIQUETA_AVISO_AGRUPADOR[a]}</Badge>
        </span>
      ))}
    </span>
  );
}

/**
 * El responsable efectivo: su nombre, con ⓘ si lo hereda del embarque o del viaje y ⚠ si falta (nadie asignado o ya no es asignable).
 * `faltante` lo decide el aviso `sin_responsable` que manda la API.
 */
export function ResponsableTexto({ responsable, faltante }: { responsable: ResponsableEfectivoApi | null; faltante: boolean }) {
  const r = textoResponsable(responsable);
  return (
    <span className="whitespace-nowrap">
      <span className={responsable === null ? "text-tinta-suave" : undefined}>{r.nombre}</span>
      {r.heredado && (
        <span title={r.heredado} aria-label={r.heredado} className="ml-1 text-tinta-suave">
          ⓘ
        </span>
      )}
      {faltante && (
        <span title="El responsable ya no está disponible o falta uno: elige un comprador o un administrador activo." aria-label="Responsable faltante" className="ml-1 text-alerta">
          ⚠
        </span>
      )}
    </span>
  );
}

/**
 * La única insignia de una tarjeta de embarque (08f §5.1): «Ingreso pendiente (Por recibir)» (azul; «Ingreso pendiente» a secas si todo es sin
 * OC emitida, 08o), «Retrasado · en CD desde 12-mar-2026»
 * (ámbar), «Ingreso vencido» (rojo), «Sin pendientes» (gris) o «Cancelado» (gris tachado). Siempre con su texto, nunca solo color.
 */
export function EstadoTarjetaBadge({ ingreso }: { ingreso: Parameters<typeof textoEstadoTarjeta>[0] }) {
  const texto = textoEstadoTarjeta(ingreso);
  return (
    <span data-estado-tarjeta={ingreso.estado}>
      <Badge tono={TONO_ESTADO_TARJETA[ingreso.estado]}>{ingreso.estado === "cancelado" ? <span className="line-through">{texto}</span> : texto}</Badge>
    </span>
  );
}

const CLASE_TONO_VALIDACION = { exito: "text-exito", aviso: "inline-block rounded bg-aviso-suave px-1.5 py-0.5 text-tinta", neutro: "text-tinta-suave" } as const;

/** «✓ Validado por Javier el 4/12», «… · cambió después» en ámbar (el motivo en el `title`), o «Sin validar» en gris; tachado si el embarque está cancelado. */
export function ValidacionTexto({ validacion, cancelado = false }: { validacion: ValidacionEmbarqueApi | null; cancelado?: boolean }) {
  const v = textoValidacion(validacion, cancelado);
  return (
    <span className={`text-xs font-medium ${CLASE_TONO_VALIDACION[v.tono]} ${v.tachado ? "line-through" : ""}`} title={v.motivo ?? undefined} data-validacion={validacion === null ? "sin" : validacion.vigente ? "vigente" : "desactualizada"}>
      {v.texto}
    </span>
  );
}
