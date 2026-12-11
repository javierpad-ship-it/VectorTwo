"use client";

import { Chips, type ChipItem } from "@/components/ui/chips";
import { SOLO_CONCILIACION, SOLO_FLUJO } from "@/lib/flujo/tipos-api";
import { BarraFiltros, BotonQuitarFiltros, FiltroAlcance, FiltrosArbol, SelectFiltroId } from "./barra-filtros";
import { quitarFiltros, type Alcance } from "./filtros-compartidos";
import { InterruptorSinOc } from "./interruptor-sin-oc";
import { ETIQUETA_SOLO_CONCILIACION, ETIQUETA_SOLO_FLUJO, hayFiltros, type OpcionId, type ParametrosFlujo } from "./vista-flujo";

/** El id de la barra del Flujo: el «Quitar filtros» del estado vacío devuelve el foco a su primer control. */
export const ID_BARRA_FLUJO = "filtros-flujo";

/**
 * Filtros de las dos pestañas de Flujo mensual (ficha 08 §4.3) con la barra común de Compras (UX 3 §4.1): en la primera fila el alcance
 * «Mis líneas · Todas» (solo si se ofrece, `alcanceInicial`) y el chip «Mostrar solo» de cada pestaña; en la segunda, género, mundo, línea y
 * agrupación de marca por id (viajan al servidor, así los totales siguen al filtro), con la opción provisional de un id que el árbol no tiene
 * (405); en el pie, «Quitar filtros», que no toca el alcance (412). Controlado desde fuera: el panel guarda todo en la URL. 08j: en la pestaña
 * Flujo, al final de la primera fila, el interruptor «Incluir compras sin OC» (no es un filtro: «Quitar filtros» no lo toca).
 */
export function BarraFiltrosFlujo({
  parametros,
  alcance,
  ofrece,
  generos,
  mundos,
  lineas,
  agrupaciones,
  cargando,
  onCambiar,
}: {
  parametros: ParametrosFlujo;
  /** El alcance efectivo y si se ofrece (`alcanceInicial`). */
  alcance: Alcance;
  ofrece: boolean;
  generos: readonly OpcionId[];
  mundos: readonly OpcionId[];
  lineas: readonly OpcionId[];
  agrupaciones: readonly OpcionId[];
  /**
   * El árbol o las agrupaciones todavía no llegaron: un id que no está se muestra como «…». Tras un error de lectura ya no se espera nada y
   * el id se muestra como «(sin filas en esta pantalla)» (§3.1.4), así que quien la usa pasa `false` también con error.
   */
  cargando?: { arbol?: boolean; agrupaciones?: boolean };
  onCambiar: (cambios: Partial<ParametrosFlujo>) => void;
}) {
  const enFlujo = parametros.pestana === "flujo";
  const solo = enFlujo ? parametros.solo : parametros.soloConciliacion;
  const soloItems: ChipItem<string>[] = [
    { id: "todos", label: "Todos" },
    ...(enFlujo ? SOLO_FLUJO.map((s) => ({ id: s as string, label: ETIQUETA_SOLO_FLUJO[s] })) : SOLO_CONCILIACION.map((s) => ({ id: s as string, label: ETIQUETA_SOLO_CONCILIACION[s] }))),
  ];
  return (
    <BarraFiltros
      id={ID_BARRA_FLUJO}
      chips={
        <>
          <FiltroAlcance ofrece={ofrece} alcance={alcance} etiquetaMias="Mis líneas" etiquetaTodas="Todas" onCambiar={(mio) => onCambiar({ mio })} />
          <Chips
            etiqueta="Mostrar solo"
            items={soloItems}
            activo={solo ?? "todos"}
            onCambiar={(id) => onCambiar(enFlujo ? { solo: id === "todos" ? null : (id as ParametrosFlujo["solo"]) } : { soloConciliacion: id === "todos" ? null : (id as ParametrosFlujo["soloConciliacion"]) })}
          />
          {enFlujo && <InterruptorSinOc incluye={parametros.incluyeSinOc} onCambiar={(incluyeSinOc) => onCambiar({ incluyeSinOc })} />}
        </>
      }
      clasesCampos={`grid grid-cols-2 gap-3 ${enFlujo ? "md:grid-cols-4" : "md:grid-cols-3"}`}
      campos={
        <>
          <FiltrosArbol valor={parametros} opciones={{ generos, mundos, lineas }} cargando={cargando?.arbol} onCambiar={onCambiar} />
          {enFlujo && (
            <SelectFiltroId etiqueta="Agrupación de marca" valor={parametros.agrupacion} opciones={agrupaciones} textoTodos="Todas" cargando={cargando?.agrupaciones} onCambiar={(agrupacion) => onCambiar({ agrupacion })} />
          )}
        </>
      }
      pie={<BotonQuitarFiltros hay={hayFiltros(parametros)} onQuitar={() => onCambiar(quitarFiltros("flujo", parametros))} />}
    />
  );
}
