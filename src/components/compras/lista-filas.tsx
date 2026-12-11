import type { ReactNode } from "react";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EsqueletoTabla, EsqueletoTarjetas } from "@/components/ui/esqueleto";
import { OrdenTarjetas } from "@/components/ui/orden-tarjetas";
import { opcionesOrden } from "@/components/ui/orden-tarjetas-vista";
import { AYUDA_SIN_DECIDIR, selloCambio } from "@/lib/proyeccion/viva-vista";
import { conSellosDeViva, type FuenteCompras } from "@/lib/proyeccion/viva-reglas";
import type { ParametrosFlujoApi } from "@/lib/flujo/tipos-api";
import { unidades } from "./formato";
import { ayudaPosibles } from "./posibles";
import { CifraImi, SelloSenal } from "./senal";
import { CLAVES_ORDEN, ETIQUETA_CORTA_AVISO_FILA, TEXTO_AVISO_FILA, type ClaveOrden, type FilaDeLista, type OrdenLista } from "./vista-flujo";

const VACIO_FILAS = "Ninguna fila con estos filtros.";
const AYUDA_DOBLE_CONTEO = "El inventario ya muestra un ingreso: posible doble conteo";

/**
 * Lista de filas del flujo (ficha 08 §4.3): una fila por unidad de planificación × agrupación de marca, con el estado, el IMI al cierre
 * del último mes publicado, el saldo por comprar de los próximos meses, lo que viene en camino y el stock de la cadena. Abrir una fila
 * lleva a su flujo mes a mes. La tabla está dentro de `DataTable`, que hace el scroll horizontal en pantallas angostas; la columna Fila
 * queda fija a la izquierda para no perder el nombre al desplazar (informe de UX, M3). UX 5 (§3.3): desde 768 px, el encabezado queda
 * fijo al bajar por la lista (sin pie: los totales del Flujo están en su matriz de arriba).
 * UX 6 (§3.4.1, decisión 448): por debajo de 768 px, una tarjeta por fila (`TarjetaFila`) con «Ordenar por» encima; las dos vistas van en el
 * HTML y una se oculta con CSS. La carga y el vacío se pintan una sola vez, fuera de las dos.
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
  incluyeSinOc = true,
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
  /** 08j: el modo de «Incluir compras sin OC» de la lista (`datos.incluye_sin_oc`), para la ayuda de «Posibles». */
  incluyeSinOc?: boolean;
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
      render: (f) => <span className="num">{unidades(f.fila.resumen.saldo_n_meses)}</span>,
    },
    { clave: "camino", titulo: "En camino", unidad: "u", ordenable: true, className: "text-right", render: (f) => <span className="num">{unidades(f.fila.resumen.en_camino)}</span> },
    {
      clave: "posibles",
      titulo: "Posibles",
      encabezado: <span className="text-tinta-suave">Posibles</span>,
      ayuda: ayudaPosibles(incluyeSinOc),
      unidad: "u",
      className: "text-right",
      render: (f) => <span className="num text-tinta-suave">{f.fila.resumen.posibles ? unidades(f.fila.resumen.posibles) : "—"}</span>,
    },
    {
      clave: "stock",
      titulo: "Stock cadena",
      unidad: "u",
      ordenable: true,
      className: "text-right",
      render: (f) => (
        <span className="inline-flex flex-col items-end leading-tight">
          <span className="num">{unidades(f.fila.stock_k.total)}</span>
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
          <span className="num text-alerta" title={f.fila.resumen.posible_doble_conteo > 0 ? AYUDA_DOBLE_CONTEO : undefined}>
            {unidades(f.fila.resumen.por_confirmar)}
            {f.fila.resumen.posible_doble_conteo > 0 ? " ⚠" : ""}
          </span>
        ) : (
          <span className="text-tinta-suave">—</span>
        ),
    },
  ];
  if (cargando) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">Cargando…</span>
        <div className="hidden md:block" aria-hidden="true">
          <EsqueletoTabla columnas={8} anunciar={false} />
        </div>
        <div className="md:hidden">
          <EsqueletoTarjetas variante="lista" cantidad={3} anunciar={false} />
        </div>
      </div>
    );
  }
  if (filas.length === 0) {
    return <div className="rounded-lg border border-borde px-3 py-6 text-center text-sm text-tinta-suave">{VACIO_FILAS}</div>;
  }
  const rotulo = (clave: string) => {
    const c = columnas.find((col) => col.clave === clave);
    return { titulo: c?.titulo ?? clave, unidad: c?.unidad };
  };
  return (
    <>
      <div className="hidden md:block">
        <DataTable
          columnas={columnas}
          filas={filas as FilaDeLista[]}
          claveFila={(f) => f.clave}
          vacio={VACIO_FILAS}
          encabezadoFijo
          etiqueta="Filas del flujo"
          ordenActual={{ clave: orden.clave, dir: orden.dir }}
          onOrdenar={(c) => onOrdenar(c as ClaveOrden)}
        />
      </div>
      <div className="space-y-2 md:hidden">
        <OrdenTarjetas opciones={opcionesOrden(columnas, CLAVES_ORDEN)} orden={orden} onOrdenar={onOrdenar} />
        <ul className="space-y-2 md:hidden" aria-label="Filas del flujo">
          {filas.map((f) => (
            <TarjetaFila key={f.clave} fila={f} enlace={enlace(f)} parametros={parametros} rotulo={rotulo} fotoReferencia={fotoReferencia} fuente={fuente} />
          ))}
        </ul>
      </div>
    </>
  );
}

/** Un dato de la tarjeta: rótulo (el título de su columna, 11 px) con la unidad, y la cifra (12 px como mínimo). */
function DatoTarjeta({ rotulo, children }: { rotulo: { titulo: string; unidad?: string }; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] leading-tight text-tinta-suave">
        {rotulo.titulo}
        {rotulo.unidad && <span className="block">{rotulo.unidad}</span>}
      </dt>
      <dd className="mt-0.5 text-sm text-tinta">{children}</dd>
    </div>
  );
}

/**
 * UX 6 (§3.4.1): una fila del Flujo en el celular. De arriba abajo: la ruta (enlace al detalle, primer elemento, 44 px) con el sello de estado;
 * la agrupación; los sellos de la proyección y los avisos; y las cifras con el rótulo y la unidad de su columna. «Posibles» y «Por confirmar»
 * solo si no son cero, con el posible doble conteo en texto.
 */
function TarjetaFila({
  fila: f,
  enlace,
  parametros,
  rotulo,
  fotoReferencia,
  fuente,
}: {
  fila: FilaDeLista;
  enlace: string;
  parametros: Pick<ParametrosFlujoApi, "imi_min" | "imi_max">;
  rotulo: (clave: string) => { titulo: string; unidad?: string };
  fotoReferencia: { periodo: string } | null;
  fuente: FuenteCompras | null;
}) {
  const r = f.fila.resumen;
  return (
    <li className="rounded-lg border border-borde bg-superficie p-3">
      <div className="flex items-start justify-between gap-2">
        <EnlaceFila href={enlace} className="flex min-h-11 min-w-0 items-center font-medium text-marca-oscura underline-offset-2 hover:underline">
          {f.ruta}
        </EnlaceFila>
        <SelloSenal senal={r.senal} className="mt-2.5" />
      </div>
      <p className="text-xs text-tinta-suave">{f.agrupacion}</p>
      <SellosProyeccion fila={f} fotoReferencia={fotoReferencia} fuente={fuente} />
      {f.fila.avisos.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-alerta">
          {f.fila.avisos.map((a) => (
            <span key={a} title={TEXTO_AVISO_FILA[a]}>
              ⚠ {ETIQUETA_CORTA_AVISO_FILA[a]}
            </span>
          ))}
        </p>
      )}
      <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2">
        <DatoTarjeta rotulo={rotulo("imi")}>
          <CifraImi valor={r.imi_k} min={parametros.imi_min} max={parametros.imi_max} />
        </DatoTarjeta>
        <DatoTarjeta rotulo={rotulo("saldo")}>
          <span className="num">{unidades(r.saldo_n_meses)}</span>
        </DatoTarjeta>
        <DatoTarjeta rotulo={rotulo("camino")}>
          <span className="num">{unidades(r.en_camino)}</span>
        </DatoTarjeta>
        <DatoTarjeta rotulo={rotulo("stock")}>
          <span className="num">{unidades(f.fila.stock_k.total)}</span>
          <span className="block text-xs text-tinta-suave">CD {unidades(f.fila.stock_k.cd)}</span>
        </DatoTarjeta>
        {r.posibles ? (
          <DatoTarjeta rotulo={rotulo("posibles")}>
            <span className="num text-tinta-suave">{unidades(r.posibles)}</span>
          </DatoTarjeta>
        ) : null}
        {r.por_confirmar > 0 && (
          <DatoTarjeta rotulo={rotulo("confirmar")}>
            <span className="num text-alerta">{unidades(r.por_confirmar)}</span>
            {r.posible_doble_conteo > 0 && <span className="block text-xs text-alerta">⚠ posible doble conteo</span>}
          </DatoTarjeta>
        )}
      </dl>
    </li>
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
