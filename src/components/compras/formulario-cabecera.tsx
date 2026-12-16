"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, Input, LeyendaObligatorios, Select, Textarea } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { Modal } from "@/components/ui/modal";
import { SelectorProveedor } from "@/components/proveedores/selector-proveedor";
import type { AsignableApi, OpcionViajeApi } from "@/lib/compras/agrupadores/tipos-api";
import { MAX_MOTIVO_EVENTO, MAX_NOTA_COMPRA, MAX_NUMERO_OC, MAX_REFERENCIA, type Moneda } from "@/lib/compras/tipos";
import type { CompraApi, RespuestaEdicionApi } from "@/lib/compras/tipos-api";
import { editarCabecera, useAccion } from "@/lib/compras/use-compras";
import type { ProveedorFichaApi, ProveedorListadoApi } from "@/lib/proveedores/tipos-api";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { CampoViajeConAlta, useAltaViaje } from "./agrupadores/use-alta-viaje";
import { conViajesCreados, etiquetaViaje, viajesParaSelector } from "./agrupadores/vista-agrupadores";
import { cabeceraDeCompra, validarEdicionCabecera, type BorradorCabecera, type ErroresCabecera } from "./vista-captura";

const ALTO = "h-11 sm:h-10";

/**
 * Lo que necesita «Nuevo viaje» junto al campo Viaje de la compra nueva: los responsables posibles, quien captura (responsable propuesto) y
 * cómo releer las opciones de viaje de la pantalla.
 */
export type AltaViajeCaptura = { asignables: readonly AsignableApi[]; perfilId: string; onRecargar?: () => void | Promise<void> };

/** Lo que el selector necesita del proveedor: su id, su nombre y la moneda habitual (08c). */
export type ProveedorCaptura = Pick<ProveedorListadoApi, "id" | "nombre" | "moneda">;

/**
 * UX 10 · A5 (decisión 498): los campos de la cabecera para el resumen de errores, en el orden en que se ven, con el `id` de cada control
 * (`base` es el `useId` que recibe `CamposCabecera`). `conOc`: la compra nueva (con OC); `conMotivo`: «Editar cabecera» de una compra confirmada.
 */
export function camposCabecera(base: string, { conOc, conMotivo = false }: { conOc: boolean; conMotivo?: boolean }): CampoFormulario[] {
  return [
    { clave: "proveedor", etiqueta: "Proveedor", destino: idCampo(base, "proveedor") },
    { clave: "fecha", etiqueta: "Fecha de compra", destino: idCampo(base, "fecha") },
    ...(conOc ? [{ clave: "oc", etiqueta: "OC", destino: idCampo(base, "oc") }] : []),
    { clave: "referencia", etiqueta: "Referencia", destino: idCampo(base, "referencia") },
    { clave: "nota", etiqueta: "Nota", destino: idCampo(base, "nota") },
    ...(conMotivo ? [{ clave: "motivo", etiqueta: "Motivo", destino: idCampo(base, "motivo") }] : []),
  ];
}

/**
 * Los campos de la cabecera de una compra (ficha 08g §4.1): proveedor con el autocompletado de 08c (alta al vuelo con sus avisos de repetido
 * y parecido; al elegir, la moneda toma la habitual del proveedor), fecha de compra, moneda, OC (solo en la compra nueva: después va con
 * `EditorOc`), referencia, nota y viaje (solo en la compra nueva: después va con su diálogo). Con `altaViaje`, «Nuevo viaje» junto al campo
 * crea el viaje sin salir de la compra y lo deja elegido (pedido de Javier del 2026-12-11); su formulario se pinta como hermano de estos
 * campos, así que quien los usa con `altaViaje` no debe envolverlos en un `<form>` (la compra nueva no lo hace).
 */
export function CamposCabecera({
  valor,
  onCambiar,
  proveedores,
  onProveedorCreado,
  conOc,
  viajes,
  altaViaje = null,
  errores,
  base: baseRecibida,
}: {
  /**
   * UX 10 · A5: el `useId` del formulario (para armar los mismos `id` en `camposCabecera`); cada control lleva `id={idCampo(base, clave)}`,
   * destino del resumen de errores y del foco. Sin él, uno propio.
   */
  base?: string;
  valor: BorradorCabecera;
  onCambiar: (c: BorradorCabecera) => void;
  proveedores: readonly ProveedorCaptura[];
  onProveedorCreado?: (ficha: ProveedorFichaApi) => void | Promise<void>;
  conOc: boolean;
  /** Con viajes, ofrece el viaje («Sin viaje» posible); `null` no muestra el campo. */
  viajes: readonly OpcionViajeApi[] | null;
  /** Con viajes, ofrece «Nuevo viaje» al lado del campo; `null` no lo muestra. */
  altaViaje?: AltaViajeCaptura | null;
  errores: ErroresCabecera;
}) {
  const basePropia = useId();
  const base = baseRecibida ?? basePropia;
  const c = valor;
  const set = (x: Partial<BorradorCabecera>) => onCambiar({ ...c, ...x });
  const alta = useAltaViaje({
    asignables: altaViaje?.asignables ?? [],
    perfilId: altaViaje?.perfilId ?? "",
    codigosExistentes: (viajes ?? []).map((v) => v.codigo),
    onCreado: (v) => set({ viaje: v.id }),
    onRecargar: altaViaje?.onRecargar,
  });
  const opcionesViaje = viajes ? viajesParaSelector(conViajesCreados<OpcionViajeApi>(viajes, alta.creados)) : [];
  const selectorViaje = (
    <Select className={ALTO} value={c.viaje} onChange={(e) => set({ viaje: e.target.value })}>
      <option value="">Sin viaje</option>
      {opcionesViaje.map((v) => (
        <option key={v.id} value={v.id}>
          {etiquetaViaje(v)}
        </option>
      ))}
    </Select>
  );
  return (
    <>
    <div className="space-y-4">
      <div className="space-y-1">
        <SelectorProveedor
          etiqueta="Proveedor"
          obligatorio
          id={idCampo(base, "proveedor")}
          error={errores.proveedor}
          proveedores={proveedores}
          valor={c.proveedorId === "" ? null : c.proveedorId}
          onElegir={(p) => {
            const moneda = proveedores.find((x) => x.id === p.id)?.moneda ?? null;
            set({ proveedorId: p.id, ...(moneda ? { moneda } : {}) });
          }}
          // El alta al vuelo no trae moneda habitual; el selector llama después a `onElegir` con el proveedor creado.
          onCreado={onProveedorCreado}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fecha de compra" obligatorio id={idCampo(base, "fecha")} error={errores.fecha}>
          <Input className={ALTO} type="date" value={c.fecha} onChange={(e) => set({ fecha: e.target.value })} />
        </Field>
        <Field label="Moneda" obligatorio id={idCampo(base, "moneda")}>
          <Select className={ALTO} value={c.moneda} onChange={(e) => set({ moneda: e.target.value as Moneda })}>
            <option value="PEN">PEN · soles</option>
            <option value="USD">USD · dólares</option>
          </Select>
        </Field>
        {conOc && (
          <Field label="OC" hint="Opcional: el número de la orden de compra." id={idCampo(base, "oc")} error={errores.oc}>
            <Input className={ALTO} value={c.oc} maxLength={MAX_NUMERO_OC} autoComplete="off" onChange={(e) => set({ oc: e.target.value })} />
          </Field>
        )}
        <Field label="Referencia" hint={`Opcional (hasta ${MAX_REFERENCIA} caracteres).`} id={idCampo(base, "referencia")} error={errores.referencia}>
          <Input className={ALTO} value={c.referencia} maxLength={MAX_REFERENCIA} onChange={(e) => set({ referencia: e.target.value })} />
        </Field>
        {viajes &&
          (altaViaje ? (
            <CampoViajeConAlta label="Viaje" hint="Por defecto, el viaje activo." aviso={alta.aviso} onNuevo={alta.abrir} claseBoton="h-11! sm:h-10!">
              {selectorViaje}
            </CampoViajeConAlta>
          ) : (
            <Field label="Viaje" hint="Por defecto, el viaje activo.">
              {selectorViaje}
            </Field>
          ))}
      </div>
      <Field label="Nota" hint={`Opcional (hasta ${MAX_NOTA_COMPRA} caracteres).`} id={idCampo(base, "nota")} error={errores.nota}>
        <Textarea rows={2} value={c.nota} maxLength={MAX_NOTA_COMPRA} onChange={(e) => set({ nota: e.target.value })} />
      </Field>
    </div>
    {alta.modal}
    </>
  );
}

/**
 * «Editar cabecera» de una compra guardada (ficha 08g §4.2): proveedor, fecha, moneda, referencia y nota (la OC sigue con `EditorOc` y el
 * viaje con su diálogo). Solo viajan los campos que cambian, con la revisión vista; si la compra no es borrador pide **Motivo** (obligatorio).
 * Con `409 compra_cambio` ofrece «Recargar». UX 10 · A5: al fallar la validación, el resumen de errores arriba del cuerpo y el foco (decisión 498).
 */
export function DialogoCabecera({
  compra,
  proveedores,
  onProveedorCreado,
  onHecho,
  onRecargar,
  onCerrar,
}: {
  compra: CompraApi;
  proveedores: readonly ProveedorCaptura[];
  onProveedorCreado?: (ficha: ProveedorFichaApi) => void | Promise<void>;
  onHecho: (respuesta: RespuestaEdicionApi) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const base = useId();
  const { ref: refResumen, fallo, visibles } = useFocoAlFallar();
  const accion = useAccion();
  const [cabecera, setCabecera] = useState(() => cabeceraDeCompra(compra));
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  // El proveedor actual siempre está en la lista (aunque ya no esté activo), para que el selector lo muestre.
  const [lista] = useState<ProveedorCaptura[]>(() =>
    proveedores.some((p) => p.id === compra.proveedor.id) ? [...proveedores] : [{ id: compra.proveedor.id, nombre: compra.proveedor.nombre, moneda: null }, ...proveedores],
  );
  const pideMotivo = compra.estado !== "borrador";
  const validacion = validarEdicionCabecera(compra, cabecera, motivo);
  const campos = camposCabecera(base, { conOc: false, conMotivo: pideMotivo });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (accion.ocupado) return;
    setIntento(true);
    if (!validacion.cuerpo) {
      fallo(validacion.errores, campos);
      return;
    }
    const cuerpo = validacion.cuerpo;
    const r = await accion.ejecutar(() => editarCabecera(compra.id, cuerpo));
    if (r.ok) await onHecho(r.valor);
  }

  return (
    <Modal
      titulo={`Editar cabecera de ${compra.numero}`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} className="h-11! sm:h-10!" disabled={accion.ocupado}>
            {accion.ocupado ? "Guardando…" : "Guardar cabecera"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={(e) => void enviar(e)} className="space-y-4" noValidate>
        {/* UX 10 · A5: arriba del cuerpo del `Modal`; enfocarlo desplaza ese cuerpo. `general` entra en el resumen. */}
        <ResumenErrores ref={refResumen} items={visibles(validacion.errores, campos)} />
        <LeyendaObligatorios />
        {accion.error && (
          <AlertaErrorCompra
            error={accion.error}
            onCerrar={accion.limpiar}
            onRecargar={async () => {
              await onRecargar();
              onCerrar();
            }}
          />
        )}
        <CamposCabecera base={base} valor={cabecera} onCambiar={setCabecera} proveedores={lista} onProveedorCreado={onProveedorCreado} conOc={false} viajes={null} errores={intento ? validacion.errores : {}} />
        {pideMotivo && (
          <Field
            label="Motivo"
            obligatorio
            id={idCampo(base, "motivo")}
            hint={`La compra ya está confirmada: queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`}
            error={intento ? validacion.errores.motivo : undefined}
          >
            <Input className={ALTO} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} />
          </Field>
        )}
      </form>
    </Modal>
  );
}
