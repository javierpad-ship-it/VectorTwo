"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input, MarcaObligatorio } from "@/components/ui/form";
import { TEXTO_SIN_CONTACTO_COMPLETO } from "@/components/compras/vista-contacto-proveedor";
import type { ProveedorFichaApi } from "@/lib/proveedores/tipos-api";
import { DialogoAltaProveedor } from "./dialogo-alta-proveedor";
import { hayNombreIgual, normalizarTexto } from "./vista-proveedores";

/** 08k: `contacto_compras === false` marca la opción con «sin contacto completo» (avisa antes de elegirlo, sin ocultarlo). */
export type OpcionProveedor = { id: string; nombre: string; contacto_compras?: boolean };

const MAX_OPCIONES = 8;

/**
 * Autocompletado de proveedores activos con la opción «Crear «X»» (alta al vuelo, 08c, §4.2). Lo usan la captura de compras (`0.13.1`) y los
 * filtros. 08k (§4.2): «Crear «X»» abre el alta corta (`DialogoAltaProveedor`: nombre, país y un contacto opcional); la API (`modo: "rapido"`)
 * frena dos casos: un nombre repetido («usar el existente») y un nombre parecido («¿es alguno de estos?»). Lo creado al vuelo sale con «Ficha
 * incompleta» y se completa después en Proveedores. Las opciones sin contacto para compras llevan «sin contacto completo». Es un combobox
 * accesible: flechas, Enter y Esc.
 */
export function SelectorProveedor({
  etiqueta = "Proveedor",
  proveedores,
  valor,
  onElegir,
  onCreado,
  permitirCrear = true,
  deshabilitado = false,
  error: errorCampo,
  id: idControl,
  obligatorio = false,
}: {
  etiqueta?: string;
  /** Solo los activos (el listado con `?activos=1`). */
  proveedores: readonly OpcionProveedor[];
  /** El id elegido, o `null`. */
  valor: string | null;
  onElegir: (p: OpcionProveedor) => void;
  /** Tras crear uno: para que quien lo usa recargue su lista. */
  onCreado?: (ficha: ProveedorFichaApi) => void | Promise<void>;
  permitirCrear?: boolean;
  deshabilitado?: boolean;
  /**
   * UX 10 · A5 (decisión 498): mensaje de validación, pintado debajo del campo (con su `id`); el `<input>` lleva `aria-invalid` (borde rojo del
   * kit) y `aria-describedby` al mensaje, como hace `Field` con los controles del kit.
   */
  error?: string;
  /** `id` del `<input>`: el destino del enlace del resumen de errores y del foco. */
  id?: string;
  /** Pinta el «*» (`aria-hidden`) después del rótulo y pone `aria-required` en el `<input>`. */
  obligatorio?: boolean;
}) {
  const id = useId();
  const idMensaje = `${id}-error`;
  const [texto, setTexto] = useState(() => proveedores.find((p) => p.id === valor)?.nombre ?? "");
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  /** El nombre con el que se abrió el alta corta (`null`: cerrada). */
  const [alta, setAlta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const q = normalizarTexto(texto);
  const coincidencias = proveedores.filter((p) => q === "" || normalizarTexto(p.nombre).includes(q)).slice(0, MAX_OPCIONES);
  const nombreNuevo = texto.trim();
  const puedeCrear = permitirCrear && nombreNuevo !== "" && !hayNombreIgual(proveedores, nombreNuevo);
  // Las opciones navegables con el teclado: las coincidencias y, al final, «Crear».
  const total = coincidencias.length + (puedeCrear ? 1 : 0);

  function elegir(p: OpcionProveedor) {
    setTexto(p.nombre);
    setAbierto(false);
    setAlta(null);
    onElegir(p);
  }

  /** «Crear «X»»: abre el alta corta con el nombre escrito (editable). */
  function crear() {
    setAbierto(false);
    setAviso(null);
    setAlta(nombreNuevo);
  }

  async function creado(ficha: ProveedorFichaApi) {
    setAlta(null);
    setTexto(ficha.nombre);
    setAviso(
      ficha.contacto_compras
        ? `«${ficha.nombre}» se creó con su contacto para compras; el resto de la ficha se completa en Compras → Proveedores.`
        : `«${ficha.nombre}» se creó con la ficha incompleta: complétala en Compras → Proveedores.`,
    );
    await onCreado?.(ficha);
    onElegir({ id: ficha.id, nombre: ficha.nombre, contacto_compras: ficha.contacto_compras });
  }

  function alPulsar(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAbierto(true);
      setResaltado((i) => Math.min(total - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setResaltado((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && abierto && total > 0) {
      e.preventDefault();
      if (resaltado < coincidencias.length) elegir(coincidencias[resaltado]);
      else crear();
    } else if (e.key === "Escape") {
      setAbierto(false);
    }
  }

  const idLista = `${id}-lista`;
  return (
    <div className="space-y-2">
      <div className="relative">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-tinta">
            {etiqueta}
            {obligatorio && <MarcaObligatorio />}
          </span>
          <Input
            id={idControl}
            role="combobox"
            aria-invalid={errorCampo ? true : undefined}
            aria-describedby={errorCampo ? idMensaje : undefined}
            aria-required={obligatorio || undefined}
            aria-expanded={abierto}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-activedescendant={abierto && total > 0 ? `${id}-op-${resaltado}` : undefined}
            autoComplete="off"
            value={texto}
            disabled={deshabilitado}
            placeholder="Escribe para buscar o crear…"
            onChange={(e) => {
              setTexto(e.target.value);
              setAbierto(true);
              setResaltado(0);
              setAviso(null);
            }}
            onFocus={() => setAbierto(true)}
            onBlur={() => setTimeout(() => setAbierto(false), 150)}
            onKeyDown={alPulsar}
          />
        </label>
        {abierto && total > 0 && (
          <ul id={idLista} role="listbox" aria-label={`Opciones de ${etiqueta.toLowerCase()}`} className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-borde bg-superficie py-1 shadow-lg">
            {coincidencias.map((p, i) => (
              <li
                key={p.id}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={p.id === valor}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(p)}
                className={`cursor-pointer px-3 py-2 text-sm ${i === resaltado ? "bg-marca-suave text-marca-oscura" : "text-tinta hover:bg-neutro-suave"}`}
              >
                {p.nombre}
                {p.contacto_compras === false && (
                  <>
                    <span className="sr-only">, </span>
                    <span className="block text-xs text-tinta-suave">{TEXTO_SIN_CONTACTO_COMPLETO}</span>
                  </>
                )}
              </li>
            ))}
            {puedeCrear && (
              <li
                id={`${id}-op-${coincidencias.length}`}
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onClick={crear}
                className={`cursor-pointer border-t border-borde px-3 py-2 text-sm font-medium ${coincidencias.length === resaltado ? "bg-marca-suave text-marca-oscura" : "text-marca-oscura hover:bg-neutro-suave"}`}
              >
                Crear «{nombreNuevo}»
              </li>
            )}
          </ul>
        )}
      </div>
      {errorCampo && (
        <p id={idMensaje} className="text-xs font-medium text-alerta">
          {errorCampo}
        </p>
      )}
      {aviso && (
        <Alert tono="info" onCerrar={() => setAviso(null)}>
          {aviso}
        </Alert>
      )}
      {alta !== null && (
        <DialogoAltaProveedor
          nombreInicial={alta}
          contactoObligatorio={false}
          onCreado={creado}
          onUsarExistente={(p) => elegir({ id: p.id, nombre: p.nombre, contacto_compras: proveedores.find((x) => x.id === p.id)?.contacto_compras })}
          onCerrar={() => setAlta(null)}
        />
      )}
    </div>
  );
}
