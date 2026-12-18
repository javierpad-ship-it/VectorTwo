"use client";

import { useId, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useCatalogo } from "@/lib/catalogos/use-catalogo";
import type { CorreccionImportar } from "@/lib/compras/esquemas";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import { SelectorGml, type ValorGml } from "./selector-gml";
import { nodosCaptura, type NodoCaptura } from "./vista-captura";
import { crearCorreccion, dondeDeGrupo, esPorFila, textoDelGrupo } from "./vista-correcciones";

const ALTO = "h-11 sm:h-10";

export const AYUDA_CORRECTOR_GML = "Si la línea no existe, pídele a un planner que la cree en Maestros › Árbol.";

/** Con qué se abre: lo que el archivo sí trajo bien (`reconocido`). Con género, mundo y línea reconocidos, el nodo ya va elegido. */
export function valorInicialGml(reconocido: { genero_id: string | null; mundo_id: string | null; linea_id: string | null }, nodos: readonly NodoCaptura[]): ValorGml {
  const nodo = nodos.find((n) => n.vigente && n.generoId === reconocido.genero_id && n.mundoId === reconocido.mundo_id && n.lineaId === reconocido.linea_id);
  return { genero: reconocido.genero_id ?? "", mundo: reconocido.genero_id ? (reconocido.mundo_id ?? "") : "", nodo: nodo?.nodoId ?? "", equivalencia: "" };
}

/** «HOMBRE · URBANO · DENIM (92 %)». */
const textoSimilitud = (s: number): string => `${Math.round(s * 100)} %`;

/**
 * El corrector de GÉNERO, MUNDO y LÍNEA (ficha 08n §4.3): los selectores en cascada de «Nueva compra» (`SelectorGml`), abiertos con lo que el
 * archivo trajo bien, las sugerencias del servidor como accesos rápidos y, junto a cada selector, lo que decía el archivo. No crea nada del
 * árbol: si falta, la ayuda dice a quién pedirlo. El árbol sale de la caché de catálogos (con los inactivos, para la cascada).
 */
export function CorrectorGml({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"gml">) {
  const base = useId();
  const arbol = useCatalogo("arbol_inactivos");
  const nodos = useMemo(() => nodosCaptura(arbol.datos), [arbol.datos]);
  const [tocado, setTocado] = useState<ValorGml | null>(null);
  const valor = tocado ?? valorInicialGml(grupo.reconocido, nodos);
  const [intento, setIntento] = useState(false);
  const textos = esPorFila(grupo.donde) ? null : (grupo.donde.valor as { genero: string; mundo: string; linea: string; equivalencia: string });
  const dice = (t: string | undefined) => (t && t.trim() !== "" ? `El archivo dice «${t.trim()}».` : undefined);
  const nodo = nodos.find((n) => n.nodoId === valor.nodo) ?? null;
  const pideEquivalencia = nodo !== null && nodo.gmle && nodo.equivalencias.some((e) => e.activa);
  const errores = intento ? { nodo: valor.nodo === "" ? "Elige el género, el mundo y la línea." : undefined, equivalencia: pideEquivalencia && valor.equivalencia === "" ? "Elige la equivalencia." : undefined } : {};

  function elegirSugerencia(s: (typeof grupo.sugerencias)[number]) {
    const n = nodos.find((x) => x.nodoId === s.genero_mundo_linea_id);
    if (!n) return;
    setTocado({ genero: n.generoId, mundo: n.mundoId, nodo: n.nodoId, equivalencia: s.equivalencia_id ?? "" });
  }

  function usar() {
    setIntento(true);
    if (!nodo || (pideEquivalencia && valor.equivalencia === "")) return;
    const eq = valor.equivalencia ? nodo.equivalencias.find((e) => e.id === valor.equivalencia) : undefined;
    const texto = `${nodo.genero} · ${nodo.mundo} · ${nodo.linea}${eq ? ` › ${eq.nombre}` : ""}`;
    const antes = esPorFila(grupo.donde) ? `la fila ${grupo.donde.fila}` : `«${textoDelGrupo(grupo)}»`;
    ctx.onCorregir(
      crearCorreccion(
        { campo: "gml", donde: dondeDeGrupo(grupo) as Extract<CorreccionImportar, { campo: "gml" }>["donde"], genero_mundo_linea_id: nodo.nodoId, equivalencia_id: eq ? eq.id : null },
        { texto, antes, filas: grupo.filas },
      ),
    );
    onCerrar();
  }

  return (
    <Modal
      titulo="Género, mundo y línea"
      descripcion={alcance}
      onCerrar={onCerrar}
      ancho="max-w-2xl"
      pantallaCompleta
      enPortal
      pie={
        <>
          <Button variante="secundario" className="w-full sm:w-auto" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button className="w-full sm:w-auto" onClick={usar} disabled={ctx.ocupado || arbol.datos === null}>
            Usar este género, mundo y línea
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <CabeceraCorrector alcance={alcance} detalle={grupo.detalle} />
        {arbol.error && <Alert onCerrar={() => arbol.setError(null)}>{arbol.error}</Alert>}
        {grupo.sugerencias.length > 0 && nodos.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-tinta">¿Quisiste decir…?</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {grupo.sugerencias.map((s) => (
                <Button key={`${s.genero_mundo_linea_id}|${s.equivalencia_id ?? ""}`} variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => elegirSugerencia(s)}>
                  {s.ruta} ({textoSimilitud(s.similitud)})
                </Button>
              ))}
            </div>
          </div>
        )}
        {arbol.datos === null && !arbol.error ? (
          <p className="text-sm text-tinta-suave">Cargando el árbol de productos…</p>
        ) : (
          <SelectorGml
            base={base}
            obligatorio
            valor={valor}
            onCambiar={(c) => setTocado({ ...valor, ...c })}
            nodos={nodos}
            errores={errores}
            claseControl={ALTO}
            pistas={textos ? { genero: dice(textos.genero), mundo: dice(textos.mundo), linea: dice(textos.linea), equivalencia: dice(textos.equivalencia) } : undefined}
          />
        )}
        <p className="text-xs text-tinta-suave">{AYUDA_CORRECTOR_GML}</p>
      </div>
    </Modal>
  );
}
