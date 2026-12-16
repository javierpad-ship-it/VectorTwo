"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, codigoDeError, ErrorApi, esperaDeError } from "@/lib/api-client";
import { ETIQUETA_ROL, type Rol } from "@/lib/auth/roles";
import { mensajeError } from "@/lib/formato";
import {
  cuerpoClavePropia,
  destinoErrorClavePropia,
  erroresClavePropia,
  type CampoClavePropia,
  type CamposClavePropia,
  type ErroresClavePropia,
} from "@/lib/usuarios/clave-nueva";
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/usuarios/esquemas";
import { AVISO_SESIONES_PROPIAS, EXITO_CLAVE_PROPIA } from "@/lib/usuarios/textos-clave";
import type { ClaveCambiadaApi } from "@/lib/usuarios/tipos-api";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, Input, LeyendaObligatorios } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";

export type PerfilCuenta = { nombre: string | null; email: string; rol: Rol };

export const TEXTO_PEDIR_CAMBIO_DATOS = "Para cambiar tu nombre o tu correo, pídeselo a un administrador.";

/** Espera si un `429` no trae `Retry-After` (el freno de Auth al verificar la actual): «espera unos minutos». */
export const ESPERA_429_DEFECTO_SEGUNDOS = 60;

const VACIO: CamposClavePropia = { actual: "", nueva: "", repetida: "" };

const ETIQUETA_CAMPO: Record<CampoClavePropia, string> = {
  actual: "Contraseña actual",
  nueva: "Contraseña nueva",
  repetida: "Repite la contraseña nueva",
};

/** Los tres campos, en el orden en que se ven, con el control al que lleva cada ítem del resumen (UX 10 · A5). */
export function camposClavePropia(base: string): CampoFormulario[] {
  return (["actual", "nueva", "repetida"] as const).map((clave) => ({ clave, etiqueta: ETIQUETA_CAMPO[clave], destino: idCampo(base, clave) }));
}

/**
 * SEG 1 (§4.1, decisión 509): «Mi cuenta», para los cuatro roles. «Tus datos» en solo lectura (el nombre y el correo los cambia un
 * administrador) y «Cambiar contraseña».
 */
export function CuentaPanel({ perfil }: { perfil: PerfilCuenta }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mi cuenta</h1>
        <p className="mt-1 text-sm text-tinta-suave">Tus datos en Vector2 y el cambio de tu contraseña.</p>
      </div>

      <Card titulo="Tus datos">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs text-tinta-suave">Nombre</dt>
            <dd className="mt-0.5 break-words font-medium text-tinta">{perfil.nombre || <span className="font-normal text-tinta-suave">Sin nombre</span>}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-tinta-suave">Correo</dt>
            <dd className="mt-0.5 break-words font-medium text-tinta">{perfil.email}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-tinta-suave">Rol</dt>
            <dd className="mt-0.5 font-medium text-tinta">{ETIQUETA_ROL[perfil.rol]}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-tinta-suave">{TEXTO_PEDIR_CAMBIO_DATOS}</p>
      </Card>

      <FormularioClavePropia email={perfil.email} />
    </div>
  );
}

/**
 * Cambiar la propia contraseña (`POST /api/cuenta/clave`). Pide la actual, la nueva y su repetición; el aviso de sesiones es fijo, sin casilla.
 * Al guardar bien, los campos se vacían y aparece el aviso de éxito: **la pantalla no navega ni cierra la sesión** (este equipo sigue
 * conectado; las demás sesiones de la persona se cierran en el servidor).
 *
 * Errores: los de la validación en pantalla y `clave_actual_incorrecta` / `clave_debil` / `misma_clave` van bajo su campo, con el resumen y el
 * foco del patrón A5; el resto (`409 reautenticacion_requerida`, `429`, `401`, `403`, `500`, sin conexión) en un `Alert` con el texto del
 * servidor. Tras un `429`, «Guardar contraseña» queda deshabilitado lo que pida `Retry-After`.
 *
 * Foco (QA de SEG 1, hallazgo 4): el botón que se pulsó se deshabilita mientras envía (y tras un `429`, durante la espera), así que el foco
 * caía en `<body>`. Cuando aparece el `Alert` del error, o el del éxito, el foco va a él (`tabIndex={-1}`); los errores bajo un campo ya lo
 * llevan al resumen o al campo (`useFocoAlFallar`).
 */
function FormularioClavePropia({ email }: { email: string }) {
  const base = useId();
  const id = (clave: string) => idCampo(base, clave);
  const campos = camposClavePropia(base);
  const { ref: refResumen, fallo, visibles, reiniciar } = useFocoAlFallar();
  const [form, setForm] = useState<CamposClavePropia>(VACIO);
  const [intento, setIntento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  /** Errores del servidor que van bajo un campo; se borran al editar ese campo. */
  const [erroresApi, setErroresApi] = useState<ErroresClavePropia>({});
  const [alerta, setAlerta] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  /** Espera tras un `429` (un objeto nuevo por cada `429`, para que el temporizador se rearme). */
  const [espera, setEspera] = useState<{ ms: number } | null>(null);
  const refAlerta = useRef<HTMLDivElement>(null);
  const refExito = useRef<HTMLDivElement>(null);

  // Al aparecer el aviso (error o éxito), el foco va a él: el botón enfocado se deshabilitó y el foco no puede quedarse en `<body>`.
  useEffect(() => {
    const el = alerta ? refAlerta.current : exito ? refExito.current : null;
    if (!el) return;
    el.focus({ preventScroll: true });
    traerALaVista(el, { bloque: "center" });
  }, [alerta, exito]);

  useEffect(() => {
    if (espera === null) return;
    const t = setTimeout(() => setEspera(null), espera.ms);
    return () => clearTimeout(t);
  }, [espera]);

  // Lo de la pantalla manda; un error del servidor se ve mientras el campo no se toque.
  const errores: ErroresClavePropia = { ...erroresApi, ...erroresClavePropia(form) };
  const err = (clave: CampoClavePropia): string | undefined => (intento ? errores[clave] : undefined);

  const poner = (clave: CampoClavePropia, valor: string) => {
    setForm((f) => ({ ...f, [clave]: valor }));
    if (erroresApi[clave]) {
      setErroresApi((previos) => {
        const resto = { ...previos };
        delete resto[clave];
        return resto;
      });
    }
  };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando || espera !== null) return;
    setIntento(true);
    setAlerta(null);
    setExito(null);
    setErroresApi({});
    const validacion = erroresClavePropia(form);
    if (Object.keys(validacion).length > 0) {
      fallo(validacion, campos);
      return;
    }
    setEnviando(true);
    try {
      await api.post<ClaveCambiadaApi>("/api/cuenta/clave", cuerpoClavePropia(form));
      setForm(VACIO);
      setIntento(false);
      reiniciar();
      setExito(EXITO_CLAVE_PROPIA);
    } catch (error) {
      const mensaje = mensajeError(error);
      const { campo } = destinoErrorClavePropia(codigoDeError(error));
      if (campo) {
        const delServidor = { [campo]: mensaje };
        setErroresApi(delServidor);
        fallo(delServidor, campos);
      } else {
        setAlerta(mensaje);
        if (error instanceof ErrorApi && error.status === 429) setEspera({ ms: (esperaDeError(error) ?? ESPERA_429_DEFECTO_SEGUNDOS) * 1000 });
      }
    } finally {
      setEnviando(false);
    }
  }

  const idAviso = id("aviso-sesiones");
  return (
    <Card titulo="Cambiar contraseña" descripcion="Para cambiarla, escribe primero la que usas hoy.">
      <form onSubmit={enviar} noValidate className="max-w-md space-y-4">
        {exito && (
          <Alert ref={refExito} tabIndex={-1} tono="exito" onCerrar={() => setExito(null)}>
            {exito}
          </Alert>
        )}
        {alerta && (
          <Alert ref={refAlerta} tabIndex={-1} onCerrar={() => setAlerta(null)}>
            {alerta}
          </Alert>
        )}
        <ResumenErrores ref={refResumen} items={visibles(errores, campos)} />
        <LeyendaObligatorios />
        {/* El correo de la cuenta, oculto, para que el gestor de contraseñas del navegador sepa a qué cuenta corresponde la nueva. */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden aria-label="Correo de la cuenta" />
        <Field label={ETIQUETA_CAMPO.actual} obligatorio id={id("actual")} idMensaje={id("actual-mensaje")} error={err("actual")}>
          <Input type="password" name="clave_actual" autoComplete="current-password" maxLength={MAX_PASSWORD} value={form.actual} onChange={(e) => poner("actual", e.target.value)} disabled={enviando} />
        </Field>
        <Field label={ETIQUETA_CAMPO.nueva} obligatorio id={id("nueva")} idMensaje={id("nueva-mensaje")} error={err("nueva")} hint={`Mínimo ${MIN_PASSWORD} caracteres.`}>
          <Input type="password" name="clave_nueva" autoComplete="new-password" maxLength={MAX_PASSWORD} value={form.nueva} onChange={(e) => poner("nueva", e.target.value)} disabled={enviando} />
        </Field>
        <Field label={ETIQUETA_CAMPO.repetida} obligatorio id={id("repetida")} idMensaje={id("repetida-mensaje")} error={err("repetida")}>
          <Input type="password" name="clave_repetida" autoComplete="new-password" maxLength={MAX_PASSWORD} value={form.repetida} onChange={(e) => poner("repetida", e.target.value)} disabled={enviando} />
        </Field>
        <p id={idAviso} className="rounded-md border border-marca/30 bg-marca-suave px-3 py-2 text-sm text-marca-oscura">
          {AVISO_SESIONES_PROPIAS}
        </p>
        <Button type="submit" disabled={enviando || espera !== null} aria-describedby={idAviso}>
          {enviando ? "Guardando…" : "Guardar contraseña"}
        </Button>
      </form>
    </Card>
  );
}
