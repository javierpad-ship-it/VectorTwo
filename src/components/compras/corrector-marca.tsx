"use client";

import { useId, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { useMarcas } from "@/lib/compras/use-compras";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import { DialogoAltaMarca, type MarcaElegida } from "./dialogo-alta-marca";
import { marcaAdmiteLote } from "./vista-captura";
import { correccionMarca, debeGuardarCorreccionMarca, detallesParecida, esPorFila, gruposAtajoCompra, textoAtajoCompra, textoDelGrupo } from "./vista-correcciones";

/** Cuántas marcas muestra el buscador a la vez (el resto se alcanza escribiendo más). */
const MAX_RESULTADOS = 8;

/**
 * El corrector de MARCA del importador (ficha 08n §4.3): «¿Es alguna de estas?» con las parecidas que manda el servidor (su agrupación, «cuenta
 * como ALFA», «no admite UNA_MARCA», «mismo código, otro nombre»; las desactivadas no se eligen), «Buscar otra marca…» sobre las activas de la
 * caché de catálogos (sin otra petición) y «Crear «BRISA»» con el alta corta. Para una fila con MARCA vacía ofrece el atajo de la compra (M3):
 * la misma marca en las otras filas sin marca de esa compra (una corrección por fila). La marca creada con el mismo texto del archivo no guarda
 * corrección (M7): solo se rehace la vista previa.
 */
export function CorrectorMarca({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"marca">) {
  const idBase = useId();
  const marcas = useMarcas(true);
  const conLote = grupo.tipo_linea !== "especifica";
  const texto = textoDelGrupo(grupo);
  const [elegida, setElegida] = useState<MarcaElegida | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [creando, setCreando] = useState(false);
  const [atajo, setAtajo] = useState(false);
  const [intento, setIntento] = useState(false);

  const filaAtajo = esPorFila(grupo.donde) && grupo.motivo !== "agrupacion_desconocida" ? grupo.donde.fila : null;
  const otrasFilas = useMemo(() => (filaAtajo === null ? [] : gruposAtajoCompra(filaAtajo, ctx.porCorregir, ctx.omitidas)), [filaAtajo, ctx.porCorregir, ctx.omitidas]);
  const referencia = esPorFila(grupo.donde) ? grupo.donde.referencia : "";

  const lista = useMemo(() => marcas.datos ?? [], [marcas.datos]);
  const resultados = useMemo(() => {
    const q = normalizarNombre(busqueda);
    if (q === "") return [];
    return lista
      .filter((m) => m.activo && (normalizarNombre(m.nombre).includes(q) || m.codigo.toUpperCase().includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
      .slice(0, MAX_RESULTADOS);
  }, [busqueda, lista]);

  function correcciones(m: MarcaElegida, conGrupo: boolean) {
    const deAtajo = atajo ? otrasFilas.map((g) => correccionMarca(g, m)) : [];
    return conGrupo ? [correccionMarca(grupo, m), ...deAtajo] : deAtajo;
  }

  function usar() {
    setIntento(true);
    if (!elegida) return;
    ctx.onCorregir(correcciones(elegida, true));
    onCerrar();
  }

  function creada(m: MarcaElegida) {
    setCreando(false);
    ctx.onMaestroCreado(correcciones(m, debeGuardarCorreccionMarca(grupo, m.nombre)));
    onCerrar();
  }

  function usarExistente(m: MarcaElegida) {
    setCreando(false);
    // La marca existía (o era una parecida): la caché puede no tenerla todavía, así que también cuenta como maestro nuevo para la vista previa.
    ctx.onMaestroCreado(correcciones(m, debeGuardarCorreccionMarca(grupo, m.nombre)));
    onCerrar();
  }

  const nombreElegida = elegida?.nombre ?? "esta marca";
  const tituloCrear = texto ? `Crear «${texto}»` : "Crear una marca nueva";

  return (
    <>
      <Modal
        titulo={texto ? `Marca «${texto}»` : "Elegir la marca"}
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
            <Button className="w-full sm:w-auto" onClick={usar} disabled={ctx.ocupado}>
              Usar esta marca
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <CabeceraCorrector alcance={alcance} detalle={grupo.detalle} />
          {grupo.existente_inactiva && (
            <Alert tono="aviso">
              {grupo.existente_inactiva.nombre} existe pero está desactivada: pide a un planner que la reactive en Maestros › Marcas, o elige otra.
            </Alert>
          )}
          {marcas.error && <Alert onCerrar={() => marcas.setError(null)}>{marcas.error}</Alert>}
          {intento && !elegida && <Alert>Elige una marca de la lista, búscala o créala.</Alert>}

          {grupo.parecidas.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-tinta">¿Es alguna de estas?</legend>
              {grupo.parecidas.map((p) => (
                <TarjetaRadio
                  key={p.id}
                  name={`${idBase}-marca`}
                  valor={p.id}
                  elegido={elegida?.id === p.id}
                  onElegir={() => setElegida({ id: p.id, nombre: p.nombre, agrupacion: p.agrupacion })}
                  disabled={!p.activo}
                  titulo={p.nombre}
                  descripcion={detallesParecida(p, conLote).join(" · ")}
                />
              ))}
            </fieldset>
          )}

          <div className="space-y-2">
            <label htmlFor={`${idBase}-buscar`} className="block text-sm font-semibold text-tinta">
              Buscar otra marca…
            </label>
            <CampoBusqueda id={`${idBase}-buscar`} className="h-11 sm:h-10" valor={busqueda} onCambiar={setBusqueda} onBorrar={() => setBusqueda("")} placeholder="Nombre o código" autoComplete="off" />
            {marcas.datos === null && !marcas.error && <p className="text-xs text-tinta-suave">Cargando las marcas…</p>}
            {busqueda.trim() !== "" && marcas.datos !== null && resultados.length === 0 && <p className="text-xs text-tinta-suave">Ninguna marca activa se llama así.</p>}
            {resultados.length > 0 && (
              <div className="space-y-2" role="group" aria-label="Marcas encontradas">
                {resultados.map((m) => {
                  const noLote = conLote && ctx.veModalidadMarcas && !marcaAdmiteLote(m.id, lista);
                  return (
                    <TarjetaRadio
                      key={m.id}
                      name={`${idBase}-marca`}
                      valor={m.id}
                      elegido={elegida?.id === m.id}
                      onElegir={() => setElegida({ id: m.id, nombre: m.nombre, agrupacion: { id: m.agrupacion_marca.id, nombre: m.agrupacion_marca.nombre } })}
                      titulo={m.nombre}
                      descripcion={[m.agrupacion_marca.nombre, noLote ? "no admite UNA_MARCA" : null].filter(Boolean).join(" · ")}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => setCreando(true)} disabled={ctx.ocupado}>
              {tituloCrear}
            </Button>
            <p className="text-xs text-tinta-suave">Si la marca de verdad no existe, créala aquí con su agrupación.</p>
          </div>

          {otrasFilas.length > 0 && (
            <label className="flex items-start gap-2 rounded-md border border-borde px-3 py-2 text-sm">
              <Checkbox checked={atajo} onChange={setAtajo} label={textoAtajoCompra(nombreElegida, otrasFilas.length, referencia)} className="mt-0.5" />
              <span>{textoAtajoCompra(nombreElegida, otrasFilas.length, referencia)}</span>
            </label>
          )}
        </div>
      </Modal>
      {creando && (
        <DialogoAltaMarca
          nombreInicial={texto}
          agrupacionInicial={grupo.agrupacion_del_archivo?.id ?? null}
          conLote={conLote}
          onCerrar={() => setCreando(false)}
          onCreada={creada}
          onUsarExistente={usarExistente}
        />
      )}
    </>
  );
}
