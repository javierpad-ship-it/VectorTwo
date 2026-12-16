"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { erroresClaveNueva } from "@/lib/usuarios/clave-nueva";
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/usuarios/esquemas";
import { AVISO_SESIONES_OTRO } from "@/lib/usuarios/textos-clave";

/** SEG 1 (§4.2): la descripción del diálogo, con el aviso de que se cierran las sesiones de esa persona (`AVISO_SESIONES_OTRO`). */
export function descripcionDialogoClave(email: string): string {
  return `Usuario ${email}. La contraseña anterior deja de valer en cuanto se guarda. ${AVISO_SESIONES_OTRO}`;
}

/** Los dos campos del diálogo, en orden, con su control (UX 10 · A5). */
export function camposDialogoClave(base: string): CampoFormulario[] {
  return [
    { clave: "clave", etiqueta: "Contraseña nueva", destino: idCampo(base, "clave") },
    { clave: "repetida", etiqueta: "Repite la contraseña", destino: idCampo(base, "repetida") },
  ];
}

/**
 * Cambiar la contraseña de OTRO usuario (solo admin), en lugar del `prompt()` del navegador que la dejaba a la vista: dos campos ocultos (la
 * contraseña y su repetición), los límites de la API y un error de la API dentro del propio diálogo (no se cierra hasta que se guarda). Mientras
 * envía, no se puede cerrar ni volver a enviar.
 *
 * SEG 1 (§4.2, decisión 509): sin casilla; la descripción avisa que se cerrarán sus sesiones abiertas (efecto de Auth). Quien lo usa manda solo
 * `{ password }` (`cuerpoCambioClave`). La fila propia no lo abre: el admin cambia su contraseña en «Mi cuenta».
 */
export function DialogoClave({ email, onGuardar, onCerrar }: { email: string; onGuardar: (clave: string) => Promise<void>; onCerrar: () => void }) {
  const idForm = useId();
  const id = (clave: string) => idCampo(idForm, clave);
  const campos = camposDialogoClave(idForm);
  const { ref: refResumen, fallo, visibles } = useFocoAlFallar();
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [intento, setIntento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const errores = erroresClaveNueva(clave, repetida);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setIntento(true);
    setErrorApi(null);
    if (Object.keys(errores).length > 0) {
      fallo(errores, campos);
      return;
    }
    setEnviando(true);
    try {
      await onGuardar(clave);
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : "No se pudo cambiar la contraseña.");
      setEnviando(false);
    }
  }

  return (
    <Modal
      titulo="Cambiar contraseña"
      descripcion={descripcionDialogoClave(email)}
      ancho="max-w-md"
      cerrable={!enviando}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar contraseña"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-4" noValidate>
        {errorApi && <Alert onCerrar={() => setErrorApi(null)}>{errorApi}</Alert>}
        <ResumenErrores ref={refResumen} items={visibles(errores, campos)} />
        <Field label="Contraseña nueva" id={id("clave")} idMensaje={id("clave-mensaje")} hint={`Mínimo ${MIN_PASSWORD} caracteres.`} error={intento ? errores.clave : undefined}>
          <Input type="password" autoComplete="new-password" maxLength={MAX_PASSWORD} value={clave} onChange={(e) => setClave(e.target.value)} disabled={enviando} />
        </Field>
        <Field label="Repite la contraseña" id={id("repetida")} idMensaje={id("repetida-mensaje")} error={intento ? errores.repetida : undefined}>
          <Input type="password" autoComplete="new-password" maxLength={MAX_PASSWORD} value={repetida} onChange={(e) => setRepetida(e.target.value)} disabled={enviando} />
        </Field>
      </form>
    </Modal>
  );
}
