"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { useOpciones } from "@/lib/compras/agrupadores/use-agrupadores";
import { ModalViaje } from "./agrupadores/modal-viaje";
import { etiquetaViaje, viajesParaSelector } from "./agrupadores/vista-agrupadores";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import { crearCorreccion, dondeDeGrupo, textoDelGrupo } from "./vista-correcciones";

/** La nota con que nace un viaje o un embarque creado desde el importador. */
export const notaCreadoAlImportar = (archivo: string): string => `Creado al importar ${archivo}`.slice(0, 300);

/**
 * El corrector de VIAJE, por valor (ficha 08n §4.3): los parecidos como opciones, un selector con los demás viajes no cancelados (los cerrados
 * con su marca, decisión 95), [Nuevo viaje] con `ModalViaje` prellenado (encima, hermano de este diálogo) e [Importar sin viaje]. Los viajes y
 * los responsables salen de `GET /api/compras/agrupadores/opciones`, que se lee al abrir.
 */
export function CorrectorViaje({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"viaje">) {
  const idBase = useId();
  const opciones = useOpciones(true);
  const texto = textoDelGrupo(grupo);
  const [elegido, setElegido] = useState("");
  const [creando, setCreando] = useState(false);
  const [intento, setIntento] = useState(false);
  const datos = opciones.datos;
  const idsParecidos = new Set(grupo.parecidos.map((p) => p.id));
  const otros = datos ? viajesParaSelector(datos.viajes).filter((v) => !idsParecidos.has(v.id)) : [];
  const donde = dondeDeGrupo(grupo) as { valor: string };

  function guardar(viaje: { id: string; codigo: string } | null, creado: boolean) {
    const c = crearCorreccion({ campo: "viaje", donde, viaje_id: viaje?.id ?? null }, { texto: viaje ? viaje.codigo : "sin viaje", antes: `«${texto}»`, filas: grupo.filas });
    if (creado) ctx.onMaestroCreado([c]);
    else ctx.onCorregir(c);
    onCerrar();
  }

  function usar() {
    setIntento(true);
    const v = grupo.parecidos.find((p) => p.id === elegido) ?? datos?.viajes.find((x) => x.id === elegido);
    if (!v) return;
    guardar({ id: v.id, codigo: v.codigo }, false);
  }

  return (
    <>
      <Modal
        titulo={`Viaje «${texto}»`}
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
            <Button variante="secundario" className="w-full sm:w-auto" onClick={() => guardar(null, false)} disabled={ctx.ocupado}>
              Importar sin viaje
            </Button>
            <Button className="w-full sm:w-auto" onClick={usar} disabled={ctx.ocupado}>
              Usar este viaje
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <CabeceraCorrector alcance={alcance} detalle={grupo.detalle} />
          {opciones.error && <Alert onReintentar={() => void opciones.recargar()}>{opciones.error}</Alert>}
          {intento && elegido === "" && <Alert>Elige un viaje, créalo o importa sin viaje.</Alert>}
          {grupo.parecidos.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-tinta">¿Es alguno de estos?</legend>
              {grupo.parecidos.map((p) => (
                <TarjetaRadio key={p.id} name={`${idBase}-viaje`} valor={p.id} elegido={elegido === p.id} onElegir={setElegido} titulo={`${p.codigo} · ${p.nombre}`} descripcion={p.estado === "cerrado" ? "cerrado" : undefined} />
              ))}
            </fieldset>
          )}
          <Field label={grupo.parecidos.length > 0 ? "U otro viaje" : "Viaje"} hint="Los cerrados se aceptan; los cancelados no se ofrecen.">
            <Select className="h-11 sm:h-10" value={idsParecidos.has(elegido) ? "" : elegido} onChange={(e) => setElegido(e.target.value)} disabled={datos === null}>
              <option value="">{datos === null ? "Cargando los viajes…" : "Elige…"}</option>
              {otros.map((v) => (
                <option key={v.id} value={v.id}>
                  {etiquetaViaje(v)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="space-y-1">
            <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => setCreando(true)} disabled={datos === null || ctx.ocupado}>
              Nuevo viaje
            </Button>
            <p className="text-xs text-tinta-suave">Se abre el formulario de viaje con el código del archivo; al guardarlo, las filas lo usan.</p>
          </div>
        </div>
      </Modal>
      {creando && datos && (
        <ModalViaje
          viaje={null}
          asignables={datos.asignables}
          perfilId={ctx.perfilId}
          codigosExistentes={datos.codigos?.viajes ?? datos.viajes.map((v) => v.codigo)}
          inicial={{ codigo: grupo.crear.codigo, nombre: grupo.crear.codigo ?? texto, inicio: grupo.crear.fecha_inicio, nota: notaCreadoAlImportar(ctx.archivoNombre) }}
          onCerrar={() => setCreando(false)}
          onGuardado={(v, creado) => {
            setCreando(false);
            if (creado) guardar({ id: v.id, codigo: v.codigo }, true);
          }}
          onRecargar={() => opciones.recargar()}
        />
      )}
    </>
  );
}
