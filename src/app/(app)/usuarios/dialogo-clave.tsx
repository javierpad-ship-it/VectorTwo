"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MIN_PASSWORD } from "@/lib/usuarios/esquemas";
import { validarClaveNueva } from "./clave-nueva";

/**
 * Cambiar la contraseña de un usuario (solo admin), en lugar del `prompt()` del navegador que la dejaba a la vista: dos campos ocultos (la
 * contraseña y su repetición), el mínimo de la API y un error de la API dentro del propio diálogo (no se cierra hasta que se guarda). Mientras
 * envía, no se puede cerrar ni volver a enviar.
 */
export function DialogoClave({ email, onGuardar, onCerrar }: { email: string; onGuardar: (clave: string) => Promise<void>; onCerrar: () => void }) {
  const idForm = useId();
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [intento, setIntento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const problema = validarClaveNueva(clave, repetida);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setIntento(true);
    setErrorApi(null);
    if (problema) return;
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
      descripcion={`Usuario ${email}. La contraseña anterior deja de valer en cuanto se guarda.`}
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
        <Field label="Contraseña nueva" hint={`Mínimo ${MIN_PASSWORD} caracteres.`}>
          <Input type="password" autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} disabled={enviando} />
        </Field>
        <Field label="Repite la contraseña" error={intento && problema ? problema : undefined}>
          <Input type="password" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} disabled={enviando} />
        </Field>
      </form>
    </Modal>
  );
}
