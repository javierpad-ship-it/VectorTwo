"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { fechaHora } from "@/components/direccion/formato";
import type { VersionesLaminaApi, VersionLaminaApi } from "@/lib/mesa/tipos-api";
import { useLectura } from "../proyeccion/use-proyeccion";
import { ETIQUETA_CAMBIO, ETIQUETA_FUENTE, ETIQUETA_TIPO_DECISION, TEXTO_NOTA_REQUERIDA, u, urlVersiones } from "./vista";

/**
 * «Guardar ajustes» sobre una lámina aprobada (§5.3): «Guardar y volver a aprobar» (nueva aprobación con las mismas fuentes y los totales en
 * pantalla) o «Guardar sin aprobar» (queda «aprobada con cambios sin aprobar» y se escribe la aprobación vigente). Sin corrida motor con la que guardar
 * (`bloqueo`), los dos botones se deshabilitan; si se guarda con una corrida distinta de la mostrada, `aviso` lo dice (QA 07j E1a #1).
 */
export function DialogoGuardar({
  titulo,
  ocupado,
  bloqueo = null,
  aviso = null,
  onReaprobar,
  onSinAprobar,
  onCancelar,
}: {
  titulo: string;
  ocupado: boolean;
  bloqueo?: string | null;
  aviso?: string | null;
  onReaprobar: () => void;
  onSinAprobar: () => void;
  onCancelar: () => void;
}) {
  return (
    <Modal
      titulo="La lámina está aprobada"
      ancho="max-w-lg"
      cerrable={!ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <Button variante="fantasma" className="h-11! px-4!" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button variante="secundario" className="h-11! px-4!" onClick={onSinAprobar} disabled={ocupado || bloqueo !== null}>
            Guardar sin aprobar
          </Button>
          <Button className="h-11! px-4!" onClick={onReaprobar} disabled={ocupado || bloqueo !== null}>
            {ocupado ? "Guardando…" : "Guardar y volver a aprobar"}
          </Button>
        </>
      }
    >
      <div className="space-y-2 text-sm text-tinta">
        <p>
          <strong>{titulo}</strong> tiene una aprobación vigente.
        </p>
        <p>
          <strong>Guardar y volver a aprobar</strong> crea una aprobación nueva con las mismas fuentes y los totales que ves en pantalla.
        </p>
        <p>
          <strong>Guardar sin aprobar</strong> guarda los ajustes: la lámina queda «aprobada con cambios sin aprobar» y lo que se escribe en Vector2 sigue siendo la aprobación vigente.
        </p>
        {bloqueo && (
          <Alert tono="aviso">
            <span className="block min-w-0 break-words">{bloqueo}</span>
          </Alert>
        )}
        {!bloqueo && aviso && (
          <Alert tono="neutro">
            <span className="block min-w-0 break-words">{aviso}</span>
          </Alert>
        )}
      </div>
    </Modal>
  );
}

/** Retirar la aprobación (destructivo): pide la nota (≥ 10) y avisa que los ajustes se conservan. */
export function DialogoRetirar({ titulo, ocupado, error, onRetirar, onCancelar }: { titulo: string; ocupado: boolean; error: string | null; onRetirar: (nota: string) => void; onCancelar: () => void }) {
  const [nota, setNota] = useState("");
  const corta = nota.trim().length < 10;
  return (
    <Modal
      titulo="Retirar la aprobación"
      ancho="max-w-lg"
      cerrable={!ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5!" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button variante="peligro" className="h-11! px-5!" onClick={() => onRetirar(nota)} disabled={ocupado || corta}>
            {ocupado ? "Retirando…" : "Retirar aprobación"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-tinta">
          <strong>{titulo}</strong> vuelve a quedar sin aprobar. Los ajustes guardados (tiendas y mix) se conservan; queda una versión nueva en el historial.
        </p>
        {error && <Alert tono="alerta">{error}</Alert>}
        <Field label="Nota (obligatoria)" error={nota.length > 0 && corta ? TEXTO_NOTA_REQUERIDA : undefined} hint="Al menos 10 caracteres: por qué se retira.">
          <Textarea maxLength={1000} rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function filaVersion(v: VersionLaminaApi) {
  const cifras =
    v.cierre && v.siguiente
      ? `${ETIQUETA_FUENTE[v.cierre.fuente]} ${u(v.cierre.valor)} · ${ETIQUETA_FUENTE[v.siguiente.fuente]} ${u(v.siguiente.tiendas)} + ${u(v.siguiente.aperturas)} = ${u(v.siguiente.valor)}`
      : null;
  return cifras;
}

/** Las versiones de la lámina (más reciente primero): quién, rol, cuándo, tipo, fuentes, totales y qué cambió. */
export function DialogoVersiones({ laminaId, titulo, anio, onCerrar }: { laminaId: string; titulo: string; anio: number | null; onCerrar: () => void }) {
  const l = useLectura<VersionesLaminaApi>(urlVersiones(laminaId, anio));
  return (
    <Modal titulo={`Versiones · ${titulo}`} ancho="max-w-2xl" onCerrar={onCerrar}>
      {l.error && (
        <Alert tono="alerta">
          <span className="block">{l.error}</span>
          <Button variante="secundario" className="mt-2 h-11!" onClick={() => void l.recargar()}>
            Reintentar
          </Button>
        </Alert>
      )}
      {l.cargando && !l.datos && <p className="py-4 text-center text-sm text-tinta-suave">Cargando las versiones…</p>}
      {l.datos && l.datos.versiones.length === 0 && <p className="py-4 text-center text-sm text-tinta-suave">Esta lámina no tiene versiones todavía.</p>}
      {l.datos && l.datos.versiones.length > 0 && (
        <ol className="space-y-3">
          {l.datos.versiones.map((v) => {
            const cifras = filaVersion(v);
            return (
              <li key={v.id} className="rounded-lg border border-borde p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">v{v.version}</span>
                  <Badge tono={v.tipo === "aprobacion" ? "exito" : v.tipo === "retiro" ? "alerta" : "neutro"}>{ETIQUETA_TIPO_DECISION[v.tipo]}</Badge>
                  {v.importada && <Badge tono="marca">del prototipo</Badge>}
                  <span className="text-tinta-suave">
                    {v.por} ({v.rol}) · {fechaHora(v.at)}
                    {v.importada && v.fecha_origen ? ` · en el prototipo el ${fechaHora(v.fecha_origen)}` : ""}
                  </span>
                </div>
                {cifras && <p className="mt-1 font-mono text-xs tabular-nums text-tinta">{cifras}</p>}
                <p className="mt-1 text-xs text-tinta-suave">
                  Ajustes: {v.ajustes.tiendas} celdas de tienda · {v.ajustes.mix} agrupaciones fijadas
                  {v.cambios.length > 0 ? ` · cambió: ${v.cambios.map((c) => ETIQUETA_CAMBIO[c] ?? c).join(", ")}` : ""}
                </p>
                {v.nota && <p className="mt-1 whitespace-pre-line text-xs text-tinta">{v.nota}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
