import { Button } from "@/components/ui/button";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { ACCION_URL_ABRIR_ANIO, etiquetaAbrirAnio, textoBarraAnioNuevo, textoBarraAnioNuevoDetalle } from "@/lib/proyeccion/cambio-de-anio-vista";
import { RUTA_PROYECCION } from "@/lib/proyeccion/salud-destino";

/** A dónde lleva «Abrir Y–Y+1» desde fuera de la Proyección (Inicio): abre el modal al entrar; el modal pide vista previa y confirmación. */
export const ENLACE_ABRIR_ANIO = `${RUTA_PROYECCION}?accion=${ACCION_URL_ABRIR_ANIO}`;

/**
 * 07k E3, barra «Año nuevo» (§4.1 en la Proyección, §4.6 en Inicio): «Ya se publicó enero de 2027: abre la proyección 2027–2028» con
 * **Abrir 2027–2028**. Los años salen del contrato (`cambio_de_anio.anio_nuevo`), nunca fijos.
 *   - Con `onAbrir` (la Proyección), el botón abre el modal en la misma pantalla.
 *   - Con `enlace` (Inicio), es un enlace con aspecto de botón a `?accion=abrir_anio`.
 *   - Sin ninguno de los dos (un rol que no puede abrir el año), la barra es solo informativa. Hoy no pasa: `requirePlanner` deja abrir el año a
 *     admin, planner y gerente de compras (decisión 275, §5.9), los mismos que ven la Proyección e Inicio la monta solo para ellos.
 */
export function BarraAnioNuevo({
  anioNuevo,
  onAbrir,
  enlace,
  deshabilitado = false,
}: {
  anioNuevo: number;
  onAbrir?: () => void;
  enlace?: string;
  deshabilitado?: boolean;
}) {
  const etiqueta = etiquetaAbrirAnio(anioNuevo);
  return (
    <section
      aria-label="Año nuevo"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-aviso/40 border-l-4 border-l-aviso bg-aviso-suave px-4 py-3 text-sm text-tinta"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium">{textoBarraAnioNuevo(anioNuevo)}</p>
        <p className="text-tinta-suave">{textoBarraAnioNuevoDetalle(anioNuevo)}</p>
      </div>
      {onAbrir ? (
        <Button onClick={onAbrir} disabled={deshabilitado} className="tactil:h-11">
          {etiqueta}
        </Button>
      ) : enlace ? (
        <EnlaceBoton href={enlace} className="tactil:h-11">
          {etiqueta}
        </EnlaceBoton>
      ) : null}
    </section>
  );
}
