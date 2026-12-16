"use client";

import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, Input, LeyendaObligatorios, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { MAX_NOMBRE_PROVEEDOR } from "@/lib/compras/tipos";
import { MIN_DIGITOS_TELEFONO } from "@/lib/proveedores/completitud";
import { PAISES } from "@/lib/proveedores/paises";
import type { ParecidoProveedorApi, ProveedorFichaApi } from "@/lib/proveedores/tipos-api";
import { altaVacia, textoParecido, validarAltaProveedor, type BorradorAltaProveedor } from "./vista-proveedores";

/** Los campos del alta corta para el resumen de errores (UX 10 · A5), en el orden en que se ven. */
export function camposAltaProveedor(base: string): CampoFormulario[] {
  const c = (clave: string, etiqueta: string): CampoFormulario => ({ clave, etiqueta, destino: idCampo(base, clave) });
  return [c("nombre", "Nombre"), c("pais", "País"), c("contacto.nombre", "Contacto · Nombre"), c("contacto.telefono", "Contacto · Teléfono"), c("contacto.correo", "Contacto · Correo")];
}

function parecidosDe(e: unknown): ParecidoProveedorApi[] {
  const l = e instanceof ErrorApi ? e.cuerpo?.parecidos : undefined;
  return Array.isArray(l) ? (l as ParecidoProveedorApi[]) : [];
}

function existenteDe(e: unknown): { id: string; nombre: string } | null {
  const c = e instanceof ErrorApi ? e.cuerpo?.conflicto : undefined;
  if (typeof c !== "object" || c === null) return null;
  const { id, nombre, activo } = c as Record<string, unknown>;
  return typeof id === "string" && typeof nombre === "string" && activo !== false ? { id, nombre } : null;
}

/**
 * Alta corta de un proveedor (ficha 08k §4.2 y §4.6): nombre (prellenado y editable, para corregir un tipeo), país (opcional) y un contacto
 * (nombre, teléfono con 6 dígitos o más y correo). En Nueva compra el contacto es opcional (si se llena, el proveedor nace listo para
 * compras); desde el importador, obligatorio. Manda `POST /api/compras/proveedores` en modo `rapido` (con `contacto` si va). Si la API avisa
 * de nombres parecidos (`409 nombre_parecido`), pregunta «¿Es alguno de estos?» antes de crear; con un nombre repetido ofrece usar el
 * existente. Valida con el mismo esquema que la API (resumen de errores y foco de UX 10). Montado en `<body>`: se abre desde dentro de otros
 * formularios.
 */
export function DialogoAltaProveedor({
  nombreInicial,
  contactoObligatorio,
  onCreado,
  onUsarExistente,
  onCerrar,
}: {
  nombreInicial: string;
  contactoObligatorio: boolean;
  onCreado: (ficha: ProveedorFichaApi) => void | Promise<void>;
  /** Elegir uno que ya existe (un parecido o el del nombre repetido) en lugar de crear. */
  onUsarExistente: (p: { id: string; nombre: string }) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const base = useId();
  const { ref: refResumen, fallo, visibles } = useFocoAlFallar();
  const [borrador, setBorrador] = useState<BorradorAltaProveedor>(() => altaVacia(nombreInicial));
  const [intento, setIntento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existente, setExistente] = useState<{ id: string; nombre: string } | null>(null);
  const [parecidos, setParecidos] = useState<ParecidoProveedorApi[] | null>(null);
  const campos = camposAltaProveedor(base);
  const validacion = validarAltaProveedor(borrador, contactoObligatorio);
  const errores = intento ? validacion.errores : {};
  const setContacto = (cambio: Partial<BorradorAltaProveedor["contacto"]>) => setBorrador((b) => ({ ...b, contacto: { ...b.contacto, ...cambio } }));

  async function crear(confirmarParecido: boolean) {
    if (enviando) return;
    setIntento(true);
    if (!validacion.cuerpo) {
      fallo(validacion.errores, campos);
      return;
    }
    setEnviando(true);
    setError(null);
    setExistente(null);
    try {
      const ficha = await api.post<ProveedorFichaApi>("/api/compras/proveedores", { ...validacion.cuerpo, ...(confirmarParecido ? { confirmar_parecido: true } : {}) });
      setParecidos(null);
      await onCreado(ficha);
    } catch (e) {
      if (codigoDeError(e) === "nombre_parecido") {
        setParecidos(parecidosDe(e));
      } else {
        setParecidos(null);
        setError(e instanceof Error ? e.message : "No pudimos crear el proveedor.");
        if (codigoDeError(e) === "nombre_repetido") setExistente(existenteDe(e));
      }
    } finally {
      setEnviando(false);
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    // Montado en un portal desde dentro de otro formulario: el envío no debe llegar al de afuera.
    e.stopPropagation();
    void crear(false);
  }

  const nombre = borrador.nombre.trim();

  if (parecidos) {
    return (
      <Modal
        titulo="¿Es alguno de estos?"
        descripcion={`Ya hay proveedores con un nombre parecido a «${nombre}».`}
        onCerrar={() => setParecidos(null)}
        cerrable={!enviando}
        ancho="max-w-lg"
        pantallaCompleta
        enPortal
        pie={
          <>
            <Button variante="secundario" onClick={() => setParecidos(null)} disabled={enviando}>
              Volver
            </Button>
            <Button onClick={() => void crear(true)} disabled={enviando}>
              {enviando ? "Creando…" : `No, crear «${nombre}»`}
            </Button>
          </>
        }
      >
        <ul className="space-y-2">
          {parecidos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-borde px-3 py-2 text-sm">
              <span className="min-w-0 break-words">{textoParecido(p)}</span>
              <Button variante="secundario" tamano="sm" className="tactil:min-h-11" onClick={() => void onUsarExistente({ id: p.id, nombre: p.nombre })} disabled={enviando} aria-label={`Usar este: ${p.nombre}`}>
                Usar este
              </Button>
            </li>
          ))}
        </ul>
      </Modal>
    );
  }

  return (
    <Modal
      titulo="Nuevo proveedor"
      descripcion={contactoObligatorio ? "Para importar sus compras, el proveedor necesita un contacto con teléfono y correo." : "El contacto es opcional: si lo llenas, el proveedor queda listo para emitir su OC."}
      onCerrar={onCerrar}
      cerrable={!enviando}
      ancho="max-w-lg"
      pantallaCompleta
      enPortal
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} disabled={enviando}>
            {enviando ? "Creando…" : "Crear proveedor"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} noValidate className="space-y-4">
        <ResumenErrores ref={refResumen} items={visibles(validacion.errores, campos)} />
        <LeyendaObligatorios />
        {error && (
          <Alert onCerrar={() => setError(null)}>
            {error}
            {existente && (
              <>
                {" "}
                <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void onUsarExistente(existente)}>
                  Usar «{existente.nombre}»
                </button>
              </>
            )}
          </Alert>
        )}
        <Field label="Nombre" obligatorio id={idCampo(base, "nombre")} error={errores.nombre}>
          <Input value={borrador.nombre} maxLength={MAX_NOMBRE_PROVEEDOR} autoComplete="off" onChange={(e) => setBorrador((b) => ({ ...b, nombre: e.target.value }))} />
        </Field>
        <Field label="País" hint="Opcional: lo pedirá la ficha completa." id={idCampo(base, "pais")} error={errores.pais}>
          <Select value={borrador.pais} onChange={(e) => setBorrador((b) => ({ ...b, pais: e.target.value }))}>
            <option value="">Sin definir</option>
            {PAISES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset className="space-y-3 rounded-lg border border-borde p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-tinta-suave">{contactoObligatorio ? "Contacto para compras" : "Contacto para compras (opcional)"}</legend>
          <p className="text-xs text-tinta-suave">
            {contactoObligatorio
              ? `Nombre, teléfono (${MIN_DIGITOS_TELEFONO} dígitos o más) y correo.`
              : `Si lo llenas, van los tres: nombre, teléfono (${MIN_DIGITOS_TELEFONO} dígitos o más) y correo.`}
          </p>
          <Field label="Nombre del contacto" obligatorio={contactoObligatorio} id={idCampo(base, "contacto.nombre")} error={errores["contacto.nombre"]}>
            <Input value={borrador.contacto.nombre} maxLength={120} autoComplete="off" onChange={(e) => setContacto({ nombre: e.target.value })} />
          </Field>
          <Field label="Teléfono" obligatorio={contactoObligatorio} id={idCampo(base, "contacto.telefono")} error={errores["contacto.telefono"]}>
            <Input type="tel" value={borrador.contacto.telefono} maxLength={40} autoComplete="off" onChange={(e) => setContacto({ telefono: e.target.value })} />
          </Field>
          <Field label="Correo" obligatorio={contactoObligatorio} id={idCampo(base, "contacto.correo")} error={errores["contacto.correo"]}>
            <Input type="email" value={borrador.contacto.correo} maxLength={120} autoComplete="off" onChange={(e) => setContacto({ correo: e.target.value })} />
          </Field>
        </fieldset>
      </form>
    </Modal>
  );
}
