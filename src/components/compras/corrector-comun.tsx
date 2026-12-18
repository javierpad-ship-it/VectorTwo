import type { FilaOmitidaCompra, PorCorregirApi } from "@/lib/compras/tipos-api";
import type { CorreccionPantalla } from "./vista-correcciones";

/**
 * Lo que todos los correctores del importador (ficha 08n §4.3) reciben de la pantalla: el archivo, quién importa, las filas omitidas y los
 * grupos de la vista previa (para el alcance y el atajo de la marca), las UNIDADES de cada fila (para el editor de entregas) y qué hacer al
 * confirmar. `onCorregir` guarda correcciones; `onMaestroCreado` además avisa que se creó una marca, un viaje o un embarque (la vista previa
 * anterior deja de valer aunque no se guarde ninguna corrección, M7).
 */
export type ContextoCorrector = {
  archivoNombre: string;
  /** Quien importa (el responsable propuesto al crear un viaje). */
  perfilId: string;
  /** Admin, planner y gerente: el catálogo de marcas trae la modalidad (el buscador puede decir «no admite UNA_MARCA»). El comprador, no. */
  veModalidadMarcas: boolean;
  omitidas: readonly FilaOmitidaCompra[];
  porCorregir: readonly PorCorregirApi[];
  /** Las UNIDADES de la fila del archivo (entero), o `null` si no se pueden leer. */
  unidadesDeFila: (fila: number) => number | null;
  ocupado: boolean;
  onCorregir: (c: CorreccionPantalla | readonly CorreccionPantalla[]) => void;
  onMaestroCreado: (nuevas?: readonly CorreccionPantalla[]) => void;
};

/** Las props de cada corrector: el grupo (de lote o de una fila), a qué filas aplica en texto y cómo se cierra. */
export type PropsCorrector<C extends PorCorregirApi["campo"]> = {
  grupo: Extract<PorCorregirApi, { campo: C }>;
  /** «Fila 1 · Textiles del Sur · PO-5001 · línea 1» o «30 filas con la marca «BRISA»». */
  alcance: string;
  ctx: ContextoCorrector;
  onCerrar: () => void;
};

/** Arriba de cada corrector: a qué filas aplica y lo que dice el servidor del problema. */
export function CabeceraCorrector({ alcance, detalle }: { alcance: string; detalle: string }) {
  return (
    <div className="space-y-1 rounded-md border border-aviso/40 bg-aviso-suave px-3 py-2 text-sm">
      <p className="font-medium text-tinta">{alcance}</p>
      {detalle && <p className="text-tinta-suave">{detalle}</p>}
    </div>
  );
}
