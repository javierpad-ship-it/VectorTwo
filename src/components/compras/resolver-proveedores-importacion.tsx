"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogoAltaProveedor } from "@/components/proveedores/dialogo-alta-proveedor";
import { DialogoContactoProveedor } from "@/components/proveedores/dialogo-contacto-proveedor";
import { SelectorProveedor, type OpcionProveedor } from "@/components/proveedores/selector-proveedor";
import { claveProveedor } from "@/lib/compras/proveedores";
import type { ProveedorPorResolverApi } from "@/lib/compras/tipos-api";
import { TEXTO_COMPLETAR_CONTACTO } from "./vista-contacto-proveedor";
import { resolucionesHechas, textoOpcionParecido, textoPorResolver, tituloPorResolver, TEXTO_TODOS_RESUELTOS, type ResolucionImportacion } from "./vista-importar";

/** `id` del bloque (adónde vuelve el foco cuando la tarjeta que abrió un diálogo ya no está). */
export const ID_BLOQUE_POR_RESOLVER = "importar-proveedores-por-resolver";
/**
 * `id` del contenedor ESTABLE de la vista previa del importador (`tabIndex=-1`, `aria-busy`): no se desmonta al resolver, así que el foco
 * espera ahí mientras se rehace la vista previa (QA 08k, §4.1). Lo pinta `ImportarCompras`.
 */
export const ID_VISTA_PREVIA_IMPORTAR = "importar-vista-previa";
/** Atributo del encabezado de cada tarjeta por resolver (su valor es el nombre del archivo): adonde va el foco al volver la vista previa. */
export const ATRIBUTO_FOCO_TARJETA = "data-foco-tarjeta";
/** Atributo del encabezado del bloque: el foco va ahí si ya no queda ninguna tarjeta por resolver. */
export const ATRIBUTO_FOCO_BLOQUE = "data-foco-bloque";

type Proveedor = { id: string; nombre: string };

/**
 * «Proveedores por resolver» del importador de compras (ficha 08k §3.4 y §4.6): una tarjeta por cada nombre del archivo cuyas filas no entran.
 *  - **No existe**: «¿Quisiste decir…?» con los parecidos (radio, con «sin contacto» marcado) y [Usar este]; «Elegir otro proveedor…» con el
 *    autocompletado de activos (sin «Crear»); «Crear «X»» con el alta corta y el contacto OBLIGATORIO.
 *  - **Sin contacto**: [Completar contacto] (la ficha en un diálogo) y «Usar otro proveedor…» (los parecidos y el autocompletado).
 * Cada resolución (`onResolver`) vuelve a previsualizar sola con el mismo archivo; completar un contacto también (`onContactoCompletado`). El
 * foco no se pierde: mientras se rehace espera en el contenedor estable (`ID_VISTA_PREVIA_IMPORTAR`) y, al volver, va a la tarjeta siguiente
 * (`ATRIBUTO_FOCO_TARJETA`) o, si no queda ninguna, al encabezado del bloque (`ATRIBUTO_FOCO_BLOQUE`); lo coordina `ImportarCompras`. Las
 * resueltas dicen «Se usará Proveedor Norte» con [Cambiar]. Sin nada pendiente: «Todos los proveedores están resueltos». `cambioExterno`: al
 * volver a la pestaña alguien completó un contacto; se ofrece «Volver a previsualizar» (nunca se reenvía el archivo solo). A 390 px las
 * opciones se apilan y los diálogos van a pantalla completa.
 */
export function ResolverProveedoresImportacion({
  porResolver,
  resoluciones,
  proveedores,
  ocupado,
  cambioExterno,
  onResolver,
  onQuitarResolucion,
  onContactoCompletado,
  onReprevisualizar,
}: {
  porResolver: readonly ProveedorPorResolverApi[];
  resoluciones: readonly ResolucionImportacion[];
  /** Los proveedores activos para «Elegir otro proveedor…» (`null` mientras cargan). */
  proveedores: readonly OpcionProveedor[] | null;
  ocupado: boolean;
  cambioExterno: boolean;
  onResolver: (nombre: string, proveedor: Proveedor) => void;
  onQuitarResolucion: (nombre: string) => void;
  /** Se guardó el contacto del proveedor de la tarjeta `nombre` (el del archivo). */
  onContactoCompletado: (nombre: string) => void | Promise<void>;
  onReprevisualizar: () => void;
}) {
  const idTitulo = useId();
  const hechas = resolucionesHechas(resoluciones, porResolver);
  if (porResolver.length === 0 && hechas.length === 0) return null;
  return (
    <section id={ID_BLOQUE_POR_RESOLVER} tabIndex={-1} aria-labelledby={idTitulo} className="space-y-3 rounded-lg border border-borde p-3 outline-none">
      <h3 id={idTitulo} tabIndex={-1} data-foco-bloque="" className="text-sm font-semibold outline-none">
        Proveedores por resolver
      </h3>
      {porResolver.length > 0 ? (
        <Alert tono="aviso">
          {textoPorResolver(porResolver)} Elige el proveedor correcto, créalo o completa su contacto sin salir del importador: la previsualización se rehace sola.
        </Alert>
      ) : (
        <Alert tono="exito">{TEXTO_TODOS_RESUELTOS}</Alert>
      )}
      {cambioExterno && (
        <Alert tono="info">
          Alguien completó el contacto de un proveedor de esta lista.{" "}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={onReprevisualizar} disabled={ocupado}>
            Volver a previsualizar
          </button>
        </Alert>
      )}
      {porResolver.length > 0 && (
        <ul className="space-y-3" aria-label="Proveedores por resolver">
          {porResolver.map((p) => (
            <TarjetaPorResolver
              key={`${p.motivo}|${p.nombre}`}
              entrada={p}
              resuelto={resoluciones.some((r) => claveProveedor(r.nombre) === claveProveedor(p.nombre))}
              proveedores={proveedores}
              ocupado={ocupado}
              onResolver={(prov) => onResolver(p.nombre, prov)}
              onQuitarResolucion={() => onQuitarResolucion(p.nombre)}
              onContactoCompletado={() => onContactoCompletado(p.nombre)}
            />
          ))}
        </ul>
      )}
      {hechas.length > 0 && (
        <ul className="space-y-2" aria-label="Proveedores resueltos">
          {hechas.map((r) => (
            <li key={r.nombre} className="flex flex-col gap-2 rounded-md border border-borde bg-neutro-suave px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 break-words">
                «{r.nombre}»: se usará <strong>{r.proveedor.nombre}</strong>
              </span>
              <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => onQuitarResolucion(r.nombre)} aria-label={`Cambiar el proveedor de «${r.nombre}»`}>
                Cambiar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TarjetaPorResolver({
  entrada: p,
  resuelto,
  proveedores,
  ocupado,
  onResolver,
  onQuitarResolucion,
  onContactoCompletado,
}: {
  entrada: ProveedorPorResolverApi;
  /** El nombre ya tiene una resolución (a un proveedor que resultó sin contacto): ofrece [Cambiar]. */
  resuelto: boolean;
  proveedores: readonly OpcionProveedor[] | null;
  ocupado: boolean;
  onResolver: (proveedor: Proveedor) => void;
  onQuitarResolucion: () => void;
  onContactoCompletado: () => void | Promise<void>;
}) {
  const id = useId();
  const sinContacto = p.motivo === "sin_contacto";
  const parecidos = p.parecidos.filter((x) => x.id !== p.proveedor?.id);
  const [elegido, setElegido] = useState<string>(parecidos[0]?.id ?? "");
  // «Usar otro proveedor…» en un proveedor sin contacto despliega las opciones; en un nombre que no existe se ven de entrada.
  const [otras, setOtras] = useState(!sinContacto);
  const [selector, setSelector] = useState(false);
  const [alta, setAlta] = useState(false);
  const [completar, setCompletar] = useState(false);
  const idTitulo = `${id}-titulo`;
  const parecidoElegido = parecidos.find((x) => x.id === elegido) ?? null;
  const foco = () => document.getElementById(idTitulo) ?? document.getElementById(ID_BLOQUE_POR_RESOLVER) ?? document.getElementById(ID_VISTA_PREVIA_IMPORTAR);

  return (
    <li aria-labelledby={idTitulo} className="space-y-3 rounded-lg border border-borde bg-superficie p-3 shadow-sm">
      <h4 id={idTitulo} tabIndex={-1} data-foco-tarjeta={p.nombre} className="break-words text-sm font-semibold outline-none">
        {tituloPorResolver(p)}
      </h4>

      {sinContacto && p.proveedor && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => setCompletar(true)} aria-label={`${TEXTO_COMPLETAR_CONTACTO} de ${p.proveedor.nombre}`}>
            {TEXTO_COMPLETAR_CONTACTO}
          </Button>
          {!otras && (
            <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => setOtras(true)} aria-label={`Usar otro proveedor para «${p.nombre}»`}>
              Usar otro proveedor…
            </Button>
          )}
          {resuelto && (
            <Button variante="fantasma" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={onQuitarResolucion} aria-label={`Cambiar el proveedor de «${p.nombre}»`}>
              Cambiar
            </Button>
          )}
        </div>
      )}

      {otras && (
        <div className="space-y-3">
          {parecidos.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-tinta">¿Quisiste decir…?</legend>
              {parecidos.map((x) => (
                <label key={x.id} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-9">
                  <input type="radio" name={`${id}-parecido`} value={x.id} checked={elegido === x.id} onChange={() => setElegido(x.id)} className="h-4 w-4 shrink-0 accent-marca" disabled={ocupado} />
                  <span className="min-w-0 break-words">{textoOpcionParecido(x)}</span>
                </label>
              ))}
              <Button
                variante="secundario"
                tamano="sm"
                className="w-full tactil:min-h-11 sm:w-auto"
                disabled={ocupado || parecidoElegido === null}
                onClick={() => parecidoElegido && onResolver({ id: parecidoElegido.id, nombre: parecidoElegido.nombre })}
                aria-label={parecidoElegido ? `Usar este: ${parecidoElegido.nombre} para «${p.nombre}»` : "Usar este"}
              >
                Usar este
              </Button>
            </fieldset>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} aria-expanded={selector} onClick={() => setSelector((v) => !v)} aria-label={`Elegir otro proveedor para «${p.nombre}»`}>
              Elegir otro proveedor…
            </Button>
            {!sinContacto && (
              <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => setAlta(true)}>
                Crear «{p.nombre}»
              </Button>
            )}
          </div>
          {selector &&
            (proveedores === null ? (
              <p className="text-xs text-tinta-suave">Cargando los proveedores…</p>
            ) : (
              <SelectorProveedor
                etiqueta={`Proveedor para «${p.nombre}»`}
                proveedores={proveedores}
                valor={null}
                permitirCrear={false}
                deshabilitado={ocupado}
                onElegir={(x) => {
                  setSelector(false);
                  onResolver({ id: x.id, nombre: x.nombre });
                }}
              />
            ))}
        </div>
      )}

      {alta && (
        <DialogoAltaProveedor
          nombreInicial={p.nombre}
          contactoObligatorio
          onCerrar={() => setAlta(false)}
          onCreado={(ficha) => {
            setAlta(false);
            onResolver({ id: ficha.id, nombre: ficha.nombre });
          }}
          onUsarExistente={(x) => {
            setAlta(false);
            onResolver(x);
          }}
        />
      )}
      {completar && p.proveedor && (
        <DialogoContactoProveedor
          proveedor={p.proveedor}
          focoAlCerrar={foco}
          onCerrar={() => setCompletar(false)}
          onGuardado={async () => {
            setCompletar(false);
            await onContactoCompletado();
          }}
        />
      )}
    </li>
  );
}
