"use client";

import { idCampo } from "@/components/ui/errores-formulario";
import { Field, Select } from "@/components/ui/form";
import { cascadaNodos, destinoNodo, equivalenciasOfrecidas, type BorradorLinea, type NodoCaptura } from "./vista-captura";

/** Lo que elige el selector: género, mundo, nodo (la línea) y equivalencia, por id (`""` = sin elegir). */
export type ValorGml = Pick<BorradorLinea, "genero" | "mundo" | "nodo" | "equivalencia">;

/**
 * Género → Mundo → Línea en cascada y, si el nodo se planifica por equivalencia, la Equivalencia (ficha 08g §4.3). Extraído de
 * `FormularioLinea` (ficha 08n §4.3) para usarlo igual en el corrector de GML del importador, sin cambiar su comportamiento en «Nueva compra»:
 * mismos controles, mismos `id` (`idCampo(base, …)`), mismo error único debajo de los tres `Select` (lo lleva el primero vacío y habilitado,
 * `destinoNodo`) y mismo «(no vigente)» para el nodo `original`.
 *
 * `pistas` (solo el corrector): lo que traía el archivo junto a cada selector («el archivo dice "URBNO"»); en la Línea, la pista del nodo no
 * vigente manda.
 */
export function SelectorGml({
  valor,
  onCambiar,
  nodos,
  base,
  original,
  errores,
  obligatorio = false,
  claseControl,
  pistas,
}: {
  valor: ValorGml;
  /** Lo que cambió (se funde con el resto del borrador). */
  onCambiar: (c: Partial<ValorGml>) => void;
  nodos: readonly NodoCaptura[];
  /** UX 10 · A5: la base de los `id` de los controles. */
  base: string;
  original?: { nodo: string; equivalencia: string };
  errores: { nodo?: string; equivalencia?: string };
  obligatorio?: boolean;
  /** Clase de alto de los controles (44 px en el celular). */
  claseControl: string;
  pistas?: { genero?: string; mundo?: string; linea?: string; equivalencia?: string };
}) {
  const id = (clave: string) => idCampo(base, clave);
  const b = valor;
  const set = onCambiar;
  const idMensajeNodo = `${id("nodo")}-mensaje`;
  const destinoDelNodo = errores.nodo ? destinoNodo(b, base) : null;
  const ariaNodo = (clave: string) => (destinoDelNodo === id(clave) ? { "aria-invalid": true as const, "aria-describedby": idMensajeNodo } : {});
  const cascada = cascadaNodos(nodos, b.genero, b.mundo, original?.nodo);
  const nodo = nodos.find((n) => n.nodoId === b.nodo) ?? null;
  const equivalencias = nodo ? equivalenciasOfrecidas(nodo, original?.equivalencia) : [];
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Género" obligatorio={obligatorio} id={id("genero")} hint={pistas?.genero}>
          <Select className={claseControl} {...ariaNodo("genero")} value={b.genero} onChange={(e) => set({ genero: e.target.value, mundo: "", nodo: "", equivalencia: "" })}>
            <option value="">Elige…</option>
            {cascada.generos.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Mundo" obligatorio={obligatorio} id={id("mundo")} hint={pistas?.mundo}>
          <Select className={claseControl} {...ariaNodo("mundo")} value={b.mundo} disabled={b.genero === ""} onChange={(e) => set({ mundo: e.target.value, nodo: "", equivalencia: "" })}>
            <option value="">Elige…</option>
            {cascada.mundos.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Línea" obligatorio={obligatorio} id={id("linea")} hint={nodo && !nodo.vigente ? "Ya no está vigente: puedes dejarla así o elegir otra." : pistas?.linea}>
          <Select className={claseControl} {...ariaNodo("linea")} value={b.nodo} disabled={b.mundo === ""} onChange={(e) => set({ nodo: e.target.value, equivalencia: "" })}>
            <option value="">Elige…</option>
            {cascada.lineas.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </Select>
        </Field>
        {errores.nodo && (
          <p id={idMensajeNodo} className="text-xs font-medium text-alerta sm:col-span-3">
            {errores.nodo}
          </p>
        )}
      </div>
      {nodo?.gmle && equivalencias.length > 0 && (
        <Field label="Equivalencia" obligatorio={obligatorio} id={id("equivalencia")} hint={pistas?.equivalencia ? `Este nodo se planifica por equivalencia. ${pistas.equivalencia}` : "Este nodo se planifica por equivalencia."} error={errores.equivalencia}>
          <Select className={claseControl} value={b.equivalencia} onChange={(e) => set({ equivalencia: e.target.value })}>
            <option value="">Elige…</option>
            {equivalencias.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </>
  );
}
