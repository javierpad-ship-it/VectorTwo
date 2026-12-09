import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { AYUDA_SIN_DECIDIR, selloCambio } from "@/lib/proyeccion/viva-vista";
import { conSellosDeViva, type FuenteCompras } from "@/lib/proyeccion/viva-reglas";
import type { ParametrosFlujoApi } from "@/lib/flujo/tipos-api";
import { unidades } from "./formato";
import { EncabezadoPosibles } from "./posibles";
import { CifraImi, SelloSenal } from "./senal";
import { ETIQUETA_CORTA_AVISO_FILA, TEXTO_AVISO_FILA, type ClaveOrden, type FilaDeLista, type OrdenLista } from "./vista-flujo";

/**
 * Lista de filas del flujo (ficha 08 §4.3): una fila por unidad de planificación × agrupación de marca, con el estado, el IMI al cierre
 * del último mes publicado, el saldo por comprar de los próximos meses, lo que viene en camino y el stock de la cadena. Abrir una fila
 * lleva a su flujo mes a mes. La tabla está dentro de `DataTable`, que hace el scroll horizontal en pantallas angostas; la columna Fila
 * queda fija a la izquierda para no perder el nombre al desplazar (informe de UX, M3). UX 5 (§3.3): desde 768 px, el encabezado queda
 * fijo al bajar por la lista (sin pie: los totales del Flujo están en su matriz de arriba).
 */
export function ListaFilas({
  filas,
  parametros,
  orden,
  onOrdenar,
  enlace,
  cargando = false,
  fotoReferencia = null,
  fuente = null,
}: {
  filas: readonly FilaDeLista[];
  parametros: Pick<ParametrosFlujoApi, "imi_min" | "imi_max" | "meses_tarjeta">;
  orden: OrdenLista;
  onOrdenar: (clave: ClaveOrden) => void;
  /** URL del detalle de una fila. */
  enlace: (f: FilaDeLista) => string;
  cargando?: boolean;
  /** 07k §4.4: la foto de referencia de la viva, para la ayuda de la insignia «Cambió». */
  fotoReferencia?: { periodo: string } | null;
  /** 07k §4.4: de dónde sale la demanda; «Sin decidir» solo con la viva o su foto (antes del paso, como siempre). */
  fuente?: FuenteCompras | null;
}) {
  const columnas: Columna<FilaDeLista>[] = [
    {
      clave: "fila",
      titulo: "Fila",
      ordenable: true,
      fija: true,
      render: (f) => (
        <div className="min-w-40">
          <EnlaceFila href={enlace(f)} className="font-medium text-marca-oscura underline-offset-2 hover:underline">
            {f.ruta}
          </EnlaceFila>
          <p className="text-xs text-tinta-suave">{f.agrupacion}</p>
          <SellosProyeccion fila={f} fotoReferencia={fotoReferencia} fuente={fuente} />
          {f.fila.avisos.length > 0 && (
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-alerta">
              {f.fila.avisos.map((a) => (
                <span key={a} title={TEXTO_AVISO_FILA[a]}>
                  ⚠ {ETIQUETA_CORTA_AVISO_FILA[a]}
                </span>
              ))}
            </p>
          )}
        </div>
      ),
    },
    { clave: "estado", titulo: "Estado", ordenable: true, render: (f) => <SelloSenal senal={f.fila.resumen.senal} /> },
    {
      clave: "imi",
      titulo: "IMI",
      unidad: "meses",
      ordenable: true,
      className: "text-right",
      render: (f) => <CifraImi valor={f.fila.resumen.imi_k} min={parametros.imi_min} max={parametros.imi_max} />,
    },
    {
      clave: "saldo",
      titulo: "Saldo por comprar",
      unidad: `u · próx. ${parametros.meses_tarjeta} meses`,
      ordenable: true,
      className: "text-right",
      render: (f) => <span className="font-mono tabular-nums">{unidades(f.fila.resumen.saldo_n_meses)}</span>,
    },
    { clave: "camino", titulo: "En camino", unidad: "u", ordenable: true, className: "text-right", render: (f) => <span className="font-mono tabular-nums">{unidades(f.fila.resumen.en_camino)}</span> },
    {
      clave: "posibles",
      titulo: "Posibles",
      encabezado: <EncabezadoPosibles />,
      unidad: "u",
      className: "text-right",
      render: (f) => <span className="font-mono tabular-nums text-tinta-suave">{f.fila.resumen.posibles ? unidades(f.fila.resumen.posibles) : "—"}</span>,
    },
    {
      clave: "stock",
      titulo: "Stock cadena",
      unidad: "u",
      ordenable: true,
      className: "text-right",
      render: (f) => (
        <span className="inline-flex flex-col items-end leading-tight">
          <span className="font-mono tabular-nums">{unidades(f.fila.stock_k.total)}</span>
          <span className="text-[11px] text-tinta-suave">CD {unidades(f.fila.stock_k.cd)}</span>
        </span>
      ),
    },
    {
      clave: "confirmar",
      titulo: "Por confirmar",
      unidad: "u",
      className: "text-right",
      render: (f) =>
        f.fila.resumen.por_confirmar > 0 ? (
          <span className="font-mono tabular-nums text-alerta" title={f.fila.resumen.posible_doble_conteo > 0 ? "El inventario ya muestra un ingreso: posible doble conteo" : undefined}>
            {unidades(f.fila.resumen.por_confirmar)}
            {f.fila.resumen.posible_doble_conteo > 0 ? " ⚠" : ""}
          </span>
        ) : (
          <span className="text-tinta-suave">—</span>
        ),
    },
  ];
  return (
    <DataTable
      columnas={columnas}
      filas={filas as FilaDeLista[]}
      claveFila={(f) => f.clave}
      cargando={cargando}
      vacio="Ninguna fila con estos filtros."
      encabezadoFijo
      etiqueta="Filas del flujo"
      ordenActual={{ clave: orden.clave, dir: orden.dir }}
      onOrdenar={(c) => onOrdenar(c as ClaveOrden)}
    />
  );
}

/**
 * 07k §4.4: las insignias de la fila sobre la proyección viva: «Cambió ±N u» (Δ de la demanda del horizonte frente a la foto de referencia) y
 * «Sin decidir» (su registro vigente todavía es una propuesta). Solo números, sin enlaces: también las ve el comprador (decisión 113). La usan la
 * lista y el detalle de la fila (`GET /api/flujo/fila` trae los mismos sellos, con el mismo `sellosDe` que la lista). «Sin decidir» solo con la viva o
 * su foto de referencia (`conSellosDeViva`): antes del paso el servidor ya no lo manda y la pantalla tampoco lo pinta aunque llegara.
 */
export function SellosProyeccion({
  fila,
  fotoReferencia,
  fuente = null,
}: {
  fila: { fila: { cambio_vs_foto_u?: number; sin_decidir?: boolean } };
  fotoReferencia: { periodo: string } | null;
  fuente?: FuenteCompras | null;
}) {
  const cambio = selloCambio(fila.fila.cambio_vs_foto_u, fotoReferencia);
  const sinDecidir = fila.fila.sin_decidir === true && conSellosDeViva(fuente);
  if (!cambio && !sinDecidir) return null;
  return (
    <p className="mt-0.5 flex flex-wrap gap-1">
      {cambio && (
        <span title={cambio.ayuda}>
          <Badge tono="marca">{cambio.texto}</Badge>
        </span>
      )}
      {sinDecidir && (
        <span title={AYUDA_SIN_DECIDIR}>
          <Badge tono="aviso">Sin decidir</Badge>
        </span>
      )}
    </p>
  );
}
