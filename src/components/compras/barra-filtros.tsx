"use client";

import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { Field, Select } from "@/components/ui/form";
import { formatearNumero, plural } from "@/lib/formato";
import type { Alcance, FiltrosCompartidos } from "./filtros-compartidos";

/**
 * UX 3 (§4.1, §4.3, §4.4 y §5.5; decisiones 405, 406, 412 y 413): las piezas comunes de la barra de filtros de Huecos, Flujo mensual y
 * Registro de compras. Presentacionales y controladas desde fuera: la pantalla guarda los filtros en la URL con `filtros-compartidos.ts` y aquí
 * solo se pintan. El único estado propio es «Más filtros» abierto o plegado (nace plegado y no se recuerda, 413).
 *
 * - `BarraFiltros`: el contenedor con cuatro ranuras en este orden: chips (alcance y luego estado o etapa), campos principales, «Más filtros»
 *   (opcional) y pie (conteo, etiquetas, «Quitar filtros»…). Sin encabezados propios: cada control lleva su etiqueta.
 * - `FiltroAlcance`: «Mis {cosa} · Todas/Todos», siempre «Mis…» primero; solo se pinta si `alcanceInicial(...).ofrece`.
 * - `FiltrosArbol` y `SelectFiltroId`: Género → Mundo → Línea (y Agrupación) por id, con la opción provisional de §3.1.4 para un id que la
 *   pantalla no tiene entre sus opciones: nunca se borra (405), se muestra como «(sin filas en esta pantalla)», o «…» mientras el catálogo carga.
 * - `EtiquetasFiltros`: «Nombre: valor ×», cada una un botón «Quitar filtro …»; el foco pasa a la siguiente o, si era la última, a «Más filtros».
 * - `BotonQuitarFiltros`: «Quitar filtros», solo si hay algo que quitar (`hayFiltrosAparteDelAlcance`); el foco vuelve al primer campo.
 * - `ConteoFiltros`: «N compras de M · solo mías», en `aria-live="polite"`.
 * - `AvisosFiltros`: los avisos informativos de filtros quitados (§3.1.3 y §3.1.4) y de la señal que no viaja (§3.2.1), con `Alert tono="info"`.
 */

// ─── Textos ───

/** Opción provisional de un selector con un id que la pantalla no tiene entre sus opciones (§3.1.4, decisión 405). */
export const TEXTO_SIN_FILAS = "(sin filas en esta pantalla)";
/** La misma, en una etiqueta del Registro: «Género: (sin filas aquí) ×» (§3.1.4). */
export const TEXTO_SIN_FILAS_CORTO = "(sin filas aquí)";
/** Valor de un filtro mientras el catálogo no llega (§4.3). */
export const TEXTO_CARGANDO_VALOR = "…";

export type OpcionFiltro = { id: string; nombre: string };

/**
 * Cómo se muestra el valor `id` de un filtro con las opciones que conoce la pantalla: su nombre si está; si no, «…» mientras el catálogo carga
 * o `textoSinFilas` con el catálogo ya leído (el id se conserva igual, 405). `null` si no hay filtro.
 */
export function valorDeFiltro(
  opciones: readonly OpcionFiltro[],
  id: string | null,
  { cargando = false, textoSinFilas = TEXTO_SIN_FILAS }: { cargando?: boolean; textoSinFilas?: string } = {},
): string | null {
  if (id === null || id === "") return null;
  const opcion = opciones.find((o) => o.id === id);
  if (opcion) return opcion.nombre;
  return cargando ? TEXTO_CARGANDO_VALOR : textoSinFilas;
}

/** «Etapa: Propuesta, Aprobación JPA» (hasta dos nombres) o «Etapa: 3 etapas» (§4.3, punto 6). `null` sin nada elegido. */
export function textoEtiquetaVarios(nombre: string, valores: readonly string[], pluralTxt: string): string | null {
  if (valores.length === 0) return null;
  return `${nombre}: ${valores.length <= 2 ? valores.join(", ") : `${valores.length} ${pluralTxt}`}`;
}

/** «Entrega: ene-27 a mar-27», «Entrega: desde ene-27» o «Entrega: hasta mar-27», con los extremos ya formateados. `null` sin ninguno. */
export function textoEtiquetaRango(nombre: string, desde: string | null, hasta: string | null): string | null {
  if (desde && hasta) return `${nombre}: ${desde} a ${hasta}`;
  if (desde) return `${nombre}: desde ${desde}`;
  if (hasta) return `${nombre}: hasta ${hasta}`;
  return null;
}

/** Nombre del botón «Más filtros»: visible «Más filtros (3)», accesible «Más filtros, 3 aplicados» (§4.3 y §5.5). */
export function textosMasFiltros(aplicados: number): { visible: string; accesible: string } {
  if (aplicados <= 0) return { visible: "Más filtros", accesible: "Más filtros" };
  return { visible: `Más filtros (${aplicados})`, accesible: `Más filtros, ${aplicados} ${aplicados === 1 ? "aplicado" : "aplicados"}` };
}

/**
 * Conteo del pie: «12 compras de 71 · solo mías» (§4.2). «de M» solo si se ve menos que el total (como hoy); «· solo mías» si el alcance
 * efectivo es «Mis…»; «· actualizando…» mientras se vuelve a leer.
 */
export function textoConteo({
  visibles,
  total,
  singular,
  pluralTxt,
  soloMias = false,
  actualizando = false,
}: {
  visibles: number;
  total: number;
  singular: string;
  pluralTxt: string;
  soloMias?: boolean;
  actualizando?: boolean;
}): string {
  return [
    `${plural(visibles, singular, pluralTxt)}${visibles !== total ? ` de ${formatearNumero(total)}` : ""}`,
    soloMias ? "solo mías" : null,
    actualizando ? "actualizando…" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ─── Foco compartido dentro de la barra ───

type ContextoBarra = { idCampos: string; idBotonMasFiltros: string | null };
const BarraContexto = createContext<ContextoBarra | null>(null);

const CONTROLES = "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])";

function enfocarPrimerControl(idContenedor: string | undefined): void {
  if (!idContenedor || typeof document === "undefined") return;
  document.getElementById(idContenedor)?.querySelector<HTMLElement>(CONTROLES)?.focus();
}

function enfocar(id: string | null | undefined): boolean {
  if (!id || typeof document === "undefined") return false;
  const el = document.getElementById(id);
  if (!el) return false;
  el.focus();
  return true;
}

// ─── BarraFiltros ───

/**
 * El contenedor de la barra (§4.1). Las ranuras vacías no se pintan. Con `masFiltros`, el botón «Más filtros (n)» va al final de la fila de
 * campos (`aria-expanded`, `aria-controls`) y el panel, debajo, en una rejilla de 2 columnas en el celular y 4 en escritorio, con `hidden`
 * mientras está plegado (ni el teclado ni el lector de pantalla entran). Las etiquetas del pie siguen a la vista con el panel plegado.
 */
export function BarraFiltros({
  chips,
  campos,
  clasesCampos = "grid grid-cols-2 gap-3 md:grid-cols-4",
  masFiltros,
  pie,
  avisos,
  id,
}: {
  /** Fila 1: `FiltroAlcance` y luego los chips de estado o etapa. */
  chips?: ReactNode;
  /** Fila 2: los campos principales (`Field`s, `FiltrosArbol`…). Su primer control recibe el foco tras «Quitar filtros». */
  campos?: ReactNode;
  /** Rejilla de la fila 2 (por defecto 2 columnas en el celular y 4 en escritorio). */
  clasesCampos?: string;
  /** Ranura 3, opcional: lo que vive en «Más filtros» y cuántos de esos filtros están aplicados (§4.3, punto 5). */
  masFiltros?: { aplicados: number; contenido: ReactNode; abiertoInicial?: boolean };
  /** Ranura 4: conteo, etiquetas, «Quitar filtros», «Más columnas»… */
  pie?: ReactNode;
  /** Avisos informativos (`AvisosFiltros`), encima de la barra. */
  avisos?: ReactNode;
  /** Base de los ids internos (por defecto, uno generado). */
  id?: string;
}) {
  const generado = useId();
  const base = id ?? `barra-filtros-${generado.replace(/[^\w-]/g, "")}`;
  const idCampos = idCamposDeBarra(base);
  const idBoton = `${base}-mas-filtros`;
  const idPanel = `${base}-mas-filtros-panel`;
  const [abierto, setAbierto] = useState(masFiltros?.abiertoInicial ?? false);
  const textos = textosMasFiltros(masFiltros?.aplicados ?? 0);

  return (
    <BarraContexto.Provider value={{ idCampos, idBotonMasFiltros: masFiltros ? idBoton : null }}>
      <div className="space-y-2">
        {avisos}
        {chips && <div className="flex flex-wrap items-center gap-x-6 gap-y-2 empty:hidden">{chips}</div>}
        {(campos || masFiltros) && (
          <div id={idCampos} className={clasesCampos}>
            {campos}
            {masFiltros && (
              <div className="flex items-end">
                <Button
                  id={idBoton}
                  variante="secundario"
                  aria-expanded={abierto}
                  aria-controls={idPanel}
                  aria-label={textos.accesible === textos.visible ? undefined : textos.accesible}
                  onClick={() => setAbierto((a) => !a)}
                >
                  {textos.visible}
                  <span aria-hidden="true">{abierto ? "▴" : "▾"}</span>
                </Button>
              </div>
            )}
          </div>
        )}
        {masFiltros && (
          <div id={idPanel} role="group" aria-label="Más filtros" hidden={!abierto} className="grid grid-cols-2 gap-3 rounded-md border border-borde bg-superficie p-3 md:grid-cols-4">
            {masFiltros.contenido}
          </div>
        )}
        {pie && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-tinta-suave empty:hidden">{pie}</div>}
      </div>
    </BarraContexto.Provider>
  );
}

// ─── FiltroAlcance ───

/**
 * «Mis líneas · Todas», «Mis compras · Todas»… con «Mis…» siempre primero (arreglo 12, decisión 418) y la etiqueta accesible «Alcance». No
 * se pinta si la persona no tiene el alcance (`ofrece` de `alcanceInicial`, decisión 406): admin, planner, o comprador y gerente sin GM.
 */
export function FiltroAlcance({
  ofrece,
  alcance,
  etiquetaMias,
  etiquetaTodas = "Todas",
  onCambiar,
}: {
  ofrece: boolean;
  /** El alcance efectivo (de `alcanceInicial`). */
  alcance: Alcance;
  /** «Mis líneas», «Mis compras». */
  etiquetaMias: string;
  /** «Todas» o «Todos», según lo que se cuente. */
  etiquetaTodas?: "Todas" | "Todos";
  /** `true` = «Mis…», `false` = «Todas» (los dos, elegidos a mano: se escriben como `mio=1` / `mio=0`). */
  onCambiar: (mio: boolean) => void;
}) {
  if (!ofrece) return null;
  const items: ChipItem<Alcance>[] = [
    { id: "mias", label: etiquetaMias },
    { id: "todas", label: etiquetaTodas },
  ];
  return <Chips etiqueta="Alcance" items={items} activo={alcance} onCambiar={(a) => onCambiar(a === "mias")} />;
}

// ─── Selectores por id ───

/**
 * Un selector de filtro por id. Si `valor` no está entre las `opciones` (un UUID que viene de otra pantalla o de un enlace), se añade una
 * opción provisional con ese valor: «…» mientras `cargando`, «(sin filas en esta pantalla)» con el catálogo leído. Así se ve qué está puesto y
 * se puede cambiar, y el filtro no se pierde (405).
 */
export function SelectFiltroId({
  etiqueta,
  valor,
  opciones,
  textoTodos = "Todos",
  cargando = false,
  onCambiar,
  className,
}: {
  etiqueta: string;
  valor: string | null;
  opciones: readonly OpcionFiltro[];
  /** Texto de la opción vacía: «Todos» o «Todas». */
  textoTodos?: string;
  cargando?: boolean;
  onCambiar: (id: string | null) => void;
  className?: string;
}) {
  const provisional = valor !== null && valor !== "" && !opciones.some((o) => o.id === valor) ? valorDeFiltro(opciones, valor, { cargando }) : null;
  return (
    <Field label={etiqueta} className={className}>
      <Select value={valor ?? ""} onChange={(e) => onCambiar(e.target.value || null)}>
        <option value="">{textoTodos}</option>
        {provisional !== null && valor !== null && <option value={valor}>{provisional}</option>}
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export type ValorArbol = Pick<FiltrosCompartidos, "genero" | "mundo" | "linea">;

/**
 * Género → Mundo → Línea por id (§4.1). Las opciones llegan ya en cascada (los mundos del género elegido y las líneas de ese género y mundo,
 * p. ej. con `opcionesArbol`). Con el reseteo de hijos de hoy: elegir otro género suelta mundo y línea; otro mundo, la línea. Pinta los tres
 * `Field` sueltos, para que vayan en la rejilla de la fila 2 de quien lo usa.
 */
export function FiltrosArbol({
  valor,
  opciones,
  cargando = false,
  onCambiar,
}: {
  valor: ValorArbol;
  opciones: { generos: readonly OpcionFiltro[]; mundos: readonly OpcionFiltro[]; lineas: readonly OpcionFiltro[] };
  /** El catálogo todavía no llegó: un id ausente se muestra como «…», no como «sin filas». */
  cargando?: boolean;
  onCambiar: (cambios: Partial<ValorArbol>) => void;
}) {
  return (
    <>
      <SelectFiltroId etiqueta="Género" valor={valor.genero} opciones={opciones.generos} cargando={cargando} onCambiar={(genero) => onCambiar({ genero, mundo: null, linea: null })} />
      <SelectFiltroId etiqueta="Mundo" valor={valor.mundo} opciones={opciones.mundos} cargando={cargando} onCambiar={(mundo) => onCambiar({ mundo, linea: null })} />
      <SelectFiltroId etiqueta="Línea" valor={valor.linea} opciones={opciones.lineas} textoTodos="Todas" cargando={cargando} onCambiar={(linea) => onCambiar({ linea })} />
    </>
  );
}

// ─── EtiquetasFiltros ───

export type EtiquetaFiltro = {
  /** Clave estable (p. ej. «marca», «genero», «por_confirmar»). */
  id: string;
  /** «Marca: ALFA», «Por confirmar», «Género: (sin filas aquí)». */
  texto: string;
  onQuitar: () => void;
};

/**
 * Las etiquetas de lo aplicado (§4.3, punto 6): una por filtro, cada una un botón «texto ×» con `aria-label` «Quitar filtro texto». La «×»
 * quita solo ese filtro. Al quitar, el foco pasa a la etiqueta siguiente o, si era la última, al botón «Más filtros» de la barra (o a
 * `idFocoFinal`, o al primer campo).
 */
export function EtiquetasFiltros({ etiquetas, idFocoFinal }: { etiquetas: readonly EtiquetaFiltro[]; idFocoFinal?: string }) {
  const barra = useContext(BarraContexto);
  const lista = useRef<HTMLUListElement>(null);
  if (etiquetas.length === 0) return null;

  const quitar = (i: number) => {
    const siguiente = etiquetas[i + 1];
    etiquetas[i].onQuitar();
    const boton = siguiente ? lista.current?.querySelector<HTMLElement>(`[data-etiqueta="${CSS.escape(siguiente.id)}"]`) : null;
    if (boton) boton.focus();
    else if (!enfocar(idFocoFinal ?? barra?.idBotonMasFiltros)) enfocarPrimerControl(barra?.idCampos);
  };

  return (
    <ul ref={lista} aria-label="Filtros aplicados" className="flex flex-wrap gap-1.5">
      {etiquetas.map((e, i) => (
        <li key={e.id}>
          <button
            type="button"
            data-etiqueta={e.id}
            aria-label={`Quitar filtro ${e.texto}`}
            onClick={() => quitar(i)}
            className="inline-flex items-center gap-1.5 rounded-full border border-marca/30 bg-marca-suave px-2.5 py-1 text-xs font-medium text-marca-oscura transition-colors hover:bg-marca/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 tactil:px-3.5"
          >
            {e.texto}
            <span aria-hidden="true">×</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ─── BotonQuitarFiltros ───

/** El id de la fila de campos de la `BarraFiltros` con ese `id` (la que recibe el foco tras «Quitar filtros»). */
export const idCamposDeBarra = (idBarra: string): string => `${idBarra}-campos`;

/**
 * «Quitar filtros» (§4.4, decisión 412): el único texto de la app, `variante="fantasma"`, y solo si `hay` (de `hayFiltrosAparteDelAlcance`).
 * Quien lo usa suelta los filtros con `quitarFiltros` (que no toca el alcance, el orden, las columnas, la pestaña, el viaje ni los meses). El
 * foco vuelve al primer control de la fila 2 de la barra (o a `idFoco`), porque el botón desaparece. Fuera de la barra (p. ej. en el estado
 * vacío de la lista), `idBarra` dice de qué `BarraFiltros` es el primer control que recibe el foco.
 */
export function BotonQuitarFiltros({ hay, onQuitar, idFoco, idBarra }: { hay: boolean; onQuitar: () => void; idFoco?: string; idBarra?: string }) {
  const barra = useContext(BarraContexto);
  if (!hay) return null;
  return (
    <Button
      variante="fantasma"
      tamano="sm"
      onClick={() => {
        onQuitar();
        if (!enfocar(idFoco)) enfocarPrimerControl(barra?.idCampos ?? (idBarra ? idCamposDeBarra(idBarra) : undefined));
      }}
    >
      Quitar filtros
    </Button>
  );
}

// ─── ConteoFiltros ───

/** El conteo del pie en `aria-live="polite"` (§5.5), con `textoConteo`. `children` se añade detrás (p. ej. «· clic en un encabezado para ordenar»). */
export function ConteoFiltros({ children, ...datos }: Parameters<typeof textoConteo>[0] & { children?: ReactNode }) {
  return (
    <span aria-live="polite">
      {textoConteo(datos)}
      {children}
    </span>
  );
}

// ─── AvisosFiltros ───

/**
 * Los avisos informativos de la barra (§5.5): «Un filtro del enlace no se encontró y se quitó.», «La línea del enlace no es de ese género y
 * mundo y se quitó.» (de `normalizarCascada`) y el de la señal que no pasa al Flujo (`avisoSenalNoViaja`). `Alert tono="info"` (`role="status"`,
 * no interrumpe). Sin repetidos; nada si no hay avisos. Con `onCerrar`, cada aviso lleva su «×» y avisa cuál se cerró.
 */
export function AvisosFiltros({ avisos, onCerrar }: { avisos: readonly (string | null | undefined)[]; onCerrar?: (aviso: string) => void }) {
  const unicos = [...new Set(avisos.filter((a): a is string => typeof a === "string" && a !== ""))];
  if (unicos.length === 0) return null;
  return (
    <div className="space-y-2">
      {unicos.map((a) => (
        <Alert key={a} tono="info" onCerrar={onCerrar ? () => onCerrar(a) : undefined}>
          {a}
        </Alert>
      ))}
    </div>
  );
}
