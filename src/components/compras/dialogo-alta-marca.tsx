"use client";

import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { api } from "@/lib/api-client";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { useAgrupacionesMarca } from "@/lib/compras/use-compras";
import type { AltaRapidaMarcaCuerpo, MarcaFila, MarcaParecidaApi } from "@/lib/marcas/tipos-api";
import { accionErrorAltaMarca, detallesParecida } from "./vista-correcciones";

/** La marca que queda elegida (creada, la que ya existía o una parecida). */
export type MarcaElegida = { id: string; nombre: string; agrupacion: { id: string; nombre: string } | null };

export const URL_ALTA_RAPIDA_MARCA = "/api/marcas/alta-rapida";

export const AYUDA_AGRUPACION_MARCA = "La agrupación decide en qué nivel de precio cuenta la marca en el flujo. Un planner la puede cambiar después en Maestros.";
export const AVISO_MARCA_NUEVA_LOTE =
  "Una marca nueva no tiene reparto aprobado: sus filas UNA_MARCA no entrarán hasta que un planner lo apruebe en Marcas al barrer. Las filas ESPECIFICA entran igual.";

/**
 * «Crear "BRISA"» del corrector de marca (ficha 08n §4.3): el alta corta de una marca para quien importa, los cuatro roles
 * (`POST /api/marcas/alta-rapida`). El nombre viene del archivo y se puede corregir; la agrupación es obligatoria y se elige entre las
 * activas (construidas desde los datos, nunca fijas; sin opción elegida de antemano, salvo que el archivo viejo la traiga). Con `409
 * marca_existente` activa la usa y lo dice; con `409 marca_parecida` muestra «¿Es alguna de estas?» en el mismo diálogo, con [No, es una marca
 * nueva] que reenvía con `confirmar_parecida`; con cualquier otro error lo explica y conserva lo escrito. Pantalla completa en el celular y en
 * `<body>` (va encima del corrector).
 */
export function DialogoAltaMarca({
  nombreInicial,
  agrupacionInicial,
  conLote,
  onCerrar,
  onCreada,
  onUsarExistente,
}: {
  nombreInicial: string;
  /** La agrupación de un archivo viejo (`AGRUPACION_MARCA`), si la trae: la única que va elegida de antemano. */
  agrupacionInicial: string | null;
  /** Alguna de las filas es UNA_MARCA: el aviso del reparto y «no admite UNA_MARCA» en las parecidas. */
  conLote: boolean;
  onCerrar: () => void;
  onCreada: (m: MarcaElegida) => void;
  /** Se usa una que ya existía (la misma o una parecida); `aviso`, lo que dijo la API. */
  onUsarExistente: (m: MarcaElegida, aviso: string | null) => void;
}) {
  const idForm = useId();
  const agrupaciones = useAgrupacionesMarca(true);
  const activas = (agrupaciones.datos ?? []).filter((a) => a.activo).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es"));
  const [nombre, setNombre] = useState(nombreInicial);
  const [agrupacion, setAgrupacion] = useState(agrupacionInicial ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parecidas, setParecidas] = useState<MarcaParecidaApi[] | null>(null);
  const [elegida, setElegida] = useState("");
  const [intento, setIntento] = useState(false);
  const nombreNormal = normalizarNombre(nombre);
  const faltaNombre = nombreNormal === "";
  const faltaAgrupacion = agrupacion === "";

  async function crear(confirmarParecida: boolean) {
    setIntento(true);
    if (faltaNombre || faltaAgrupacion || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const cuerpo: AltaRapidaMarcaCuerpo = { nombre: nombreNormal, agrupacion_marca_id: agrupacion, ...(confirmarParecida ? { confirmar_parecida: true } : {}) };
      const m = await api.post<MarcaFila>(URL_ALTA_RAPIDA_MARCA, cuerpo);
      onCreada({ id: m.id, nombre: m.nombre, agrupacion: m.agrupacion_marca ? { id: m.agrupacion_marca.id, nombre: m.agrupacion_marca.nombre } : null });
    } catch (e) {
      const accion = accionErrorAltaMarca(e);
      if (accion.tipo === "usar") onUsarExistente({ id: accion.marca.id, nombre: accion.marca.nombre, agrupacion: accion.marca.agrupacion }, accion.aviso);
      else if (accion.tipo === "parecidas") {
        setParecidas(accion.parecidas);
        setElegida(accion.parecidas.find((p) => p.activo)?.id ?? "");
      } else setError(accion.mensaje);
    } finally {
      setEnviando(false);
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    void crear(false);
  }

  const parecidaElegida = parecidas?.find((p) => p.id === elegida && p.activo) ?? null;

  return (
    <Modal
      titulo={nombreInicial.trim() ? `Crear «${nombreInicial.trim()}»` : "Crear una marca nueva"}
      descripcion="La marca queda creada al momento, con la agrupación que elijas."
      onCerrar={onCerrar}
      cerrable={!enviando}
      ancho="max-w-lg"
      pantallaCompleta
      enPortal
      pie={
        parecidas ? (
          <>
            <Button variante="secundario" className="w-full sm:w-auto" onClick={() => setParecidas(null)} disabled={enviando}>
              Volver
            </Button>
            <Button variante="secundario" className="w-full sm:w-auto" onClick={() => void crear(true)} disabled={enviando}>
              {enviando ? "Creando…" : "No, es una marca nueva"}
            </Button>
            <Button
              className="w-full sm:w-auto"
              disabled={enviando || parecidaElegida === null}
              onClick={() => parecidaElegida && onUsarExistente({ id: parecidaElegida.id, nombre: parecidaElegida.nombre, agrupacion: parecidaElegida.agrupacion }, null)}
            >
              Usar esta
            </Button>
          </>
        ) : (
          <>
            <Button variante="secundario" className="w-full sm:w-auto" onClick={onCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" form={idForm} className="w-full sm:w-auto" disabled={enviando}>
              {enviando ? "Creando…" : "Crear marca"}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {error && <Alert onCerrar={() => setError(null)}>{error}</Alert>}
        {agrupaciones.error && <Alert onCerrar={() => agrupaciones.setError(null)}>{agrupaciones.error}</Alert>}
        {parecidas ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-tinta">Hay marcas parecidas. ¿Es alguna de estas?</legend>
            {parecidas.map((p) => (
              <TarjetaRadio
                key={p.id}
                name={`${idForm}-parecida`}
                valor={p.id}
                elegido={elegida === p.id}
                onElegir={setElegida}
                disabled={!p.activo || enviando}
                titulo={p.nombre}
                descripcion={detallesParecida(p, conLote).join(" · ")}
              />
            ))}
            <p className="text-xs text-tinta-suave">Si ninguna es la marca de tus filas, pulsa «No, es una marca nueva» y se crea «{nombreNormal}».</p>
          </fieldset>
        ) : (
          <form id={idForm} onSubmit={enviar} className="space-y-4" noValidate>
            <Field label="Nombre de la marca" obligatorio hint="Viene del archivo: corrígelo si estaba mal escrito." error={intento && faltaNombre ? "Escribe el nombre de la marca." : undefined}>
              <Input className="h-11 sm:h-10" value={nombre} maxLength={120} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />
            </Field>
            <fieldset className="space-y-2" aria-describedby={`${idForm}-ayuda`}>
              <legend className="text-sm font-medium text-tinta">
                Agrupación de marca<span aria-hidden="true"> *</span>
              </legend>
              <p id={`${idForm}-ayuda`} className="text-xs text-tinta-suave">
                {AYUDA_AGRUPACION_MARCA}
              </p>
              {agrupaciones.datos === null && !agrupaciones.error ? (
                <p className="text-sm text-tinta-suave">Cargando las agrupaciones…</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {activas.map((a) => (
                    <TarjetaRadio key={a.id} name={`${idForm}-agrupacion`} valor={a.id} elegido={agrupacion === a.id} onElegir={setAgrupacion} titulo={a.nombre} disabled={enviando} />
                  ))}
                </div>
              )}
              {intento && faltaAgrupacion && <p className="text-xs font-medium text-alerta">Elige la agrupación de la marca.</p>}
            </fieldset>
            {conLote && <Alert tono="aviso">{AVISO_MARCA_NUEVA_LOTE}</Alert>}
          </form>
        )}
      </div>
    </Modal>
  );
}
