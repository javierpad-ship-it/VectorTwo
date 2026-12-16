"use client";

import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { idCampo } from "@/components/ui/errores-formulario";
import { Field, Input, LeyendaObligatorios, MarcaObligatorio, Select } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { Modal } from "@/components/ui/modal";
import type { LineaCapturaCuerpo } from "@/lib/compras/esquemas";
import { MAX_ENTREGAS, MAX_MOTIVO_EVENTO, type Moneda, type TallasCompra } from "@/lib/compras/tipos";
import { mesLargo, unidades } from "./formato";
import {
  camposLinea,
  cascadaNodos,
  cuadreEntregas,
  destinoNodo,
  equivalenciasOfrecidas,
  errorMotivo,
  marcaAdmiteLote,
  AYUDA_LLEGADA_ESPERADA,
  mesesLlegada,
  partirEntregas,
  unidadDeMarca,
  unirEntregas,
  validarLinea,
  type BorradorEntrega,
  type BorradorLinea,
  type CatalogoCaptura,
  type ErroresLinea,
  type LimitesLinea,
  type TipoCaptura,
} from "./vista-captura";
import { avisoMarcaFueraDelHueco, opcionesMarcaHueco, repartirComoSaldo, usarSaldo } from "./vista-hueco-compra";

/** Controles de 44 px en el celular (ficha §4.3) y de 40 px desde `sm`. */
const ALTO = "h-11 sm:h-10";

const TIPOS: { id: TipoCaptura; label: string }[] = [
  { id: "especifica", label: "Específica" },
  { id: "barrer_marca", label: "Lote al barrer de una marca" },
];
const TALLAS: { id: TallasCompra; label: string }[] = [
  { id: "centrales", label: "Centrales" },
  { id: "extremas", label: "Extremas" },
  { id: "ambas", label: "Ambas" },
];
const QUIEN: { id: "marca" | "agrupacion"; label: string }[] = [
  { id: "marca", label: "Marca" },
  { id: "agrupacion", label: "Agrupación de marcas" },
];

/**
 * Ficha 08i (§4.2): la referencia del hueco dentro del formulario de línea, cuando la compra nace desde «Comprar». `texto` es el renglón fijo
 * («Hueco: saldo ene–jun 1 200 u …»); `saldoTramo` y `entregas`, los de «Usar el saldo» y «Repartir como el saldo» (nulos o vacíos mientras la
 * fila no llegó o si no hay saldo); `agrupacion`, la del hueco (marcas destacadas y el aviso «esta línea no cuenta»); `avisos`, los de la línea
 * propuesta. Nada de esto bloquea ni cambia lo que se guarda.
 */
export type ReferenciaLinea = {
  texto: string | null;
  saldoTramo: number | null;
  entregas: { periodo: string; unidades: number }[];
  agrupacion: { id: string; nombre: string } | null;
  /** El mes propuesto (para «Usar el saldo» si la línea aún no tiene mes). */
  mes: string;
  avisos?: string[];
};

/**
 * Los campos de una línea de compra (ficha 08g §4.3), controlados desde fuera: tipo (específica o lote al barrer de una marca), producto en
 * cascada con su equivalencia si el nodo es GMLE, marca o agrupación (exactamente una), alcance opcional del lote, tallas, unidades, costo en
 * la moneda de la compra, llegada esperada (08h §2.9: el mes de la entrega) o «Partir en varias entregas» con la suma en vivo, destino y nota; en una línea nueva, descripción y
 * modelo. Una entrega que ya viaja en un embarque muestra su chip y su mes queda fijo («Para moverla, usa el embarque»).
 */
export function FormularioLinea({
  valor,
  onCambiar,
  catalogo,
  moneda,
  fechaCompra,
  nueva,
  limites,
  errores,
  original,
  referencia,
  base: baseRecibida,
}: {
  /**
   * UX 10 · A5: el `useId` del formulario (para armar los mismos `id` en `camposLinea`); cada control lleva `id={idCampo(base, clave)}`. Sin él,
   * uno propio.
   */
  base?: string;
  /** Ficha 08i: la referencia del hueco (solo en la compra nueva desde «Comprar»). */
  referencia?: ReferenciaLinea;
  /** El producto que ya tiene la línea guardada: se ofrece aunque ya no esté vigente («(no vigente)»), para no obligar a cambiarlo. */
  original?: { nodo: string; equivalencia: string };
  valor: BorradorLinea;
  onCambiar: (b: BorradorLinea) => void;
  catalogo: CatalogoCaptura;
  moneda: Moneda;
  fechaCompra: string;
  nueva: boolean;
  limites?: LimitesLinea;
  /** Solo se muestran tras el primer intento de guardar. */
  errores: ErroresLinea;
}) {
  const basePropia = useId();
  const base = baseRecibida ?? basePropia;
  const id = (clave: string) => idCampo(base, clave);
  const b = valor;
  const set = (c: Partial<BorradorLinea>) => onCambiar({ ...b, ...c });
  // UX 10 · A5: el error de la cascada se dice una vez, debajo de los tres `Select`, y lo lleva el primero vacío y habilitado (`destinoNodo`).
  const idMensajeNodo = `${id("nodo")}-mensaje`;
  const destinoDelNodo = errores.nodo ? destinoNodo(b, base) : null;
  const ariaNodo = (clave: string) =>
    destinoDelNodo === id(clave) ? { "aria-invalid": true as const, "aria-describedby": idMensajeNodo } : {};
  const cascada = cascadaNodos(catalogo.nodos, b.genero, b.mundo, original?.nodo);
  const nodo = catalogo.nodos.find((n) => n.nodoId === b.nodo) ?? null;
  const equivalencias = nodo ? equivalenciasOfrecidas(nodo, original?.equivalencia) : [];
  const marcasActivas = useMemo(() => catalogo.marcas.filter((m) => m.activo).sort((a, z) => a.nombre.localeCompare(z.nombre, "es")), [catalogo.marcas]);
  const marcasLote = marcasActivas.filter((m) => marcaAdmiteLote(m.id, catalogo.marcas) || m.id === b.marca);
  const agrupaciones = catalogo.agrupaciones.filter((a) => a.activo || a.id === b.agrupacion);
  const meses = mesesLlegada(fechaCompra, [b.mes, ...b.entregas.map((e) => e.mes)]);
  const cuadre = cuadreEntregas(b);
  const saldoCerrado = limites?.saldoCerrado ?? false;
  const unidadLote = b.tipo === "barrer_marca" && b.marca !== "" ? unidadDeMarca(b.marca, catalogo.marcas) : null;
  const sinReparto = unidadLote !== null && catalogo.conReparto !== null && marcaAdmiteLote(b.marca, catalogo.marcas) && !catalogo.conReparto.has(unidadLote.id);
  const alcance = useMemo(() => {
    const generos = new Map<string, string>();
    const mundos = new Map<string, string>();
    const lineas = new Map<string, string>();
    for (const n of catalogo.nodos) {
      if (!n.vigente) continue;
      generos.set(n.generoId, n.genero);
      mundos.set(n.mundoId, n.mundo);
      lineas.set(n.lineaId, n.linea);
    }
    const items = (m: Map<string, string>) => [...m.entries()].sort((a, z) => a[1].localeCompare(z[1], "es")).map(([id, label]) => ({ id, label }));
    return { generos: items(generos), mundos: items(mundos), lineas: items(lineas) };
  }, [catalogo.nodos]);
  const hayAlcance = b.alcanceGeneros.length + b.alcanceMundos.length + b.alcanceLineas.length > 0;
  const agrupacionHueco = referencia?.agrupacion ?? null;
  const gruposMarca = opcionesMarcaHueco(marcasActivas, catalogo.marcas, agrupacionHueco?.id ?? null);
  const fueraDelHueco = referencia ? avisoMarcaFueraDelHueco(b, catalogo, agrupacionHueco) : null;
  const opcionMarca = (m: { id: string; nombre: string }) => (
    <option key={m.id} value={m.id}>
      {m.nombre}
    </option>
  );

  const cambiarEntrega = (i: number, c: Partial<BorradorEntrega>) => set({ entregas: b.entregas.map((e, j) => (j === i ? { ...e, ...c } : e)) });

  return (
    <div className="space-y-4">
      {referencia?.texto && <p className="rounded-md bg-marca-suave px-3 py-2 text-sm text-marca-oscura">{referencia.texto}</p>}
      {referencia?.avisos && referencia.avisos.length > 0 && (
        <Alert tono="aviso">
          <span className="block space-y-0.5">
            {referencia.avisos.map((a) => (
              <span key={a} className="block">
                {a}
              </span>
            ))}
          </span>
        </Alert>
      )}
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-tinta">Tipo</span>
        <Chips etiqueta="Tipo de línea" items={TIPOS} activo={b.tipo} onCambiar={(tipo) => set({ tipo })} />
      </div>

      {b.tipo === "especifica" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Género" obligatorio id={id("genero")}>
              <Select className={ALTO} {...ariaNodo("genero")} value={b.genero} onChange={(e) => set({ genero: e.target.value, mundo: "", nodo: "", equivalencia: "" })}>
                <option value="">Elige…</option>
                {cascada.generos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mundo" obligatorio id={id("mundo")}>
              <Select className={ALTO} {...ariaNodo("mundo")} value={b.mundo} disabled={b.genero === ""} onChange={(e) => set({ mundo: e.target.value, nodo: "", equivalencia: "" })}>
                <option value="">Elige…</option>
                {cascada.mundos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Línea" obligatorio id={id("linea")} hint={nodo && !nodo.vigente ? "Ya no está vigente: puedes dejarla así o elegir otra." : undefined}>
              <Select className={ALTO} {...ariaNodo("linea")} value={b.nodo} disabled={b.mundo === ""} onChange={(e) => set({ nodo: e.target.value, equivalencia: "" })}>
                <option value="">Elige…</option>
                {cascada.lineas.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            {errores.nodo && (
              <p id={idMensajeNodo} className="text-xs font-medium text-alerta sm:col-span-3">
                {errores.nodo}
              </p>
            )}
          </div>
          {nodo?.gmle && equivalencias.length > 0 && (
            <Field label="Equivalencia" obligatorio id={id("equivalencia")} hint="Este nodo se planifica por equivalencia." error={errores.equivalencia}>
              <Select className={ALTO} value={b.equivalencia} onChange={(e) => set({ equivalencia: e.target.value })}>
                <option value="">Elige…</option>
                {equivalencias.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-tinta">
              Marca o agrupación
              <MarcaObligatorio />
            </span>
            <Chips etiqueta="Marca o agrupación de marcas" items={QUIEN} activo={b.quien} onCambiar={(quien) => set({ quien })} />
            {b.quien === "marca" ? (
              // QA H3: obligatorio sin `obligatorio` en el `Field` (el «*» ya va en «Marca o agrupación»): `aria-required` a mano. `aria-invalid`
              // y `aria-describedby` al mensaje los pone `Field` cuando hay `error`.
              <Field label="Marca" id={id("marca")} error={errores.marca}>
                <Select className={ALTO} aria-required value={b.marca} onChange={(e) => set({ marca: e.target.value })}>
                  <option value="">Elige…</option>
                  {agrupacionHueco && gruposMarca.destacadas.length > 0 ? (
                    <>
                      <optgroup label={`Marcas de ${agrupacionHueco.nombre}`}>{gruposMarca.destacadas.map(opcionMarca)}</optgroup>
                      {gruposMarca.otras.length > 0 && <optgroup label="Otras marcas">{gruposMarca.otras.map(opcionMarca)}</optgroup>}
                    </>
                  ) : (
                    marcasActivas.map(opcionMarca)
                  )}
                </Select>
              </Field>
            ) : (
              <Field label="Agrupación de marcas" id={id("agrupacion")} error={errores.agrupacion}>
                <Select className={ALTO} aria-required value={b.agrupacion} onChange={(e) => set({ agrupacion: e.target.value })}>
                  <option value="">Elige…</option>
                  {agrupaciones.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {fueraDelHueco && <Alert tono="aviso">{fueraDelHueco}</Alert>}
          </div>
        </>
      ) : (
        <>
          <Field label="Marca" obligatorio id={id("marca")} hint="Solo las marcas que se trabajan al barrer o mixtas." error={errores.marca}>
            <Select className={ALTO} value={b.marca} onChange={(e) => set({ marca: e.target.value })}>
              <option value="">Elige…</option>
              {marcasLote.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </Select>
          </Field>
          {sinReparto && unidadLote && (
            <Alert tono="aviso">{`${unidadLote.nombre} no tiene reparto aprobado: el borrador se guarda, pero no se podrá confirmar hasta aprobarlo en Marcas al barrer.`}</Alert>
          )}
          <details className="rounded-md border border-borde px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              Alcance (opcional): {hayAlcance ? `${b.alcanceGeneros.length + b.alcanceMundos.length + b.alcanceLineas.length} elegidos` : "todos los GML de la marca"}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <span className="block text-xs font-medium uppercase tracking-wide text-tinta-suave">Géneros</span>
                <ChipsMultiples etiqueta="Géneros del alcance" items={alcance.generos} valor={b.alcanceGeneros} onCambiar={(v) => set({ alcanceGeneros: v })} />
              </div>
              <div className="space-y-1">
                <span className="block text-xs font-medium uppercase tracking-wide text-tinta-suave">Mundos</span>
                <ChipsMultiples etiqueta="Mundos del alcance" items={alcance.mundos} valor={b.alcanceMundos} onCambiar={(v) => set({ alcanceMundos: v })} />
              </div>
              <div className="space-y-1">
                <span className="block text-xs font-medium uppercase tracking-wide text-tinta-suave">Líneas</span>
                <ChipsMultiples etiqueta="Líneas del alcance" items={alcance.lineas} valor={b.alcanceLineas} onCambiar={(v) => set({ alcanceLineas: v })} />
              </div>
            </div>
          </details>
        </>
      )}

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-tinta">Tallas</span>
        <Chips etiqueta="Tallas" items={TALLAS} activo={b.tallas} onCambiar={(tallas) => set({ tallas })} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Unidades"
          obligatorio
          id={id("unidades")}
          hint={limites && limites.recibidas > 0 ? `${unidades(limites.recibidas)} u ya recibidas: no puede quedar por debajo.` : saldoCerrado ? "Saldo cerrado: las unidades no cambian." : undefined}
          error={errores.unidades}
        >
          <Input className={ALTO} inputMode="numeric" autoComplete="off" value={b.unidades} disabled={saldoCerrado} onChange={(e) => set({ unidades: e.target.value })} />
        </Field>
        <Field label={`Costo unitario (${moneda === "PEN" ? "S/" : "US$"})`} id={id("costo")} hint="Opcional, en la moneda de la compra." error={errores.costo}>
          <Input className={ALTO} inputMode="decimal" autoComplete="off" value={b.costo} onChange={(e) => set({ costo: e.target.value })} />
        </Field>
      </div>
      {referencia && !saldoCerrado && ((referencia.saldoTramo ?? 0) > 0 || referencia.entregas.length > 0) && (
        <div className="-mt-2 flex flex-wrap gap-2">
          {referencia.saldoTramo !== null && referencia.saldoTramo > 0 && (
            <Button variante="secundario" tamano="sm" onClick={() => onCambiar(usarSaldo(b, referencia.saldoTramo ?? 0, referencia.mes))}>
              {`Usar el saldo (${unidades(referencia.saldoTramo)} u)`}
            </Button>
          )}
          {referencia.entregas.length > 0 && (
            <Button variante="fantasma" tamano="sm" onClick={() => onCambiar(repartirComoSaldo(b, referencia.entregas))}>
              Repartir como el saldo
            </Button>
          )}
        </div>
      )}

      {!b.partir ? (
        <div className="space-y-1.5">
          <Field label="Llegada esperada" obligatorio id={id("mes")} hint={AYUDA_LLEGADA_ESPERADA} error={errores.mes}>
            <Select className={ALTO} value={b.mes} disabled={saldoCerrado} onChange={(e) => set({ mes: e.target.value })}>
              <option value="">Elige…</option>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {mesLargo(m)}
                </option>
              ))}
            </Select>
          </Field>
          {!saldoCerrado && (
            <Button variante="fantasma" tamano="sm" onClick={() => set(partirEntregas(b))}>
              Partir en varias entregas
            </Button>
          )}
        </div>
      ) : (
        <fieldset className="space-y-2 rounded-md border border-borde px-3 py-3">
          <legend className="px-1 text-sm font-medium text-tinta">Llegada esperada por entrega</legend>
          <ul className="space-y-2">
            {b.entregas.map((e, i) => {
              const fija = e.asignadas > 0;
              return (
                <li key={i} className="space-y-1">
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1">
                      <span className="sr-only">Mes de la entrega {i + 1}</span>
                      <Select
                        id={i === 0 ? id("entregas") : undefined}
                        aria-invalid={i === 0 && errores.entregas ? true : undefined}
                        aria-describedby={i === 0 && errores.entregas ? `${id("entregas")}-mensaje` : undefined}
                        className={ALTO}
                        value={e.mes}
                        disabled={fija || saldoCerrado}
                        onChange={(ev) => cambiarEntrega(i, { mes: ev.target.value })}
                      >
                        <option value="">Mes…</option>
                        {meses.map((m) => (
                          <option key={m} value={m}>
                            {mesLargo(m)}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="w-24 shrink-0">
                      <span className="sr-only">Unidades de la entrega {i + 1}</span>
                      <Input className={`${ALTO} text-right`} inputMode="numeric" autoComplete="off" placeholder="u" value={e.unidades} disabled={saldoCerrado} onChange={(ev) => cambiarEntrega(i, { unidades: ev.target.value })} />
                    </label>
                    <Button
                      variante="fantasma"
                      className="h-11! shrink-0 px-2! sm:h-10!"
                      aria-label={`Quitar la entrega ${i + 1}`}
                      title={fija ? "Va en un embarque: para moverla, usa el embarque." : "Quitar esta entrega"}
                      disabled={fija || saldoCerrado || b.entregas.length <= 1}
                      onClick={() => set({ entregas: b.entregas.filter((_, j) => j !== i) })}
                    >
                      ×
                    </Button>
                  </div>
                  {fija && (
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-tinta-suave">
                      {e.embarques.map((c) => (
                        <Badge key={c} tono="marca">{`Embarque ${c}`}</Badge>
                      ))}
                      <span>
                        {unidades(e.asignadas)} u en embarque: el mes no cambia y no puede bajar de eso. Para moverla, usa el embarque.
                      </span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-sm font-medium ${cuadre.cuadra ? "text-exito" : "text-alerta"}`} aria-live="polite">
              {cuadre.texto}
            </p>
            <div className="flex flex-wrap gap-2">
              {!saldoCerrado && b.entregas.length < MAX_ENTREGAS && (
                <Button variante="secundario" tamano="sm" onClick={() => set({ entregas: [...b.entregas, { mes: "", unidades: "", asignadas: 0, embarques: [] }] })}>
                  + Entrega
                </Button>
              )}
              {!saldoCerrado && !b.entregas.some((e) => e.asignadas > 0) && (
                <Button variante="fantasma" tamano="sm" onClick={() => set(unirEntregas(b))}>
                  Una sola entrega
                </Button>
              )}
            </div>
          </div>
          {errores.entregas && (
            <p id={`${id("entregas")}-mensaje`} className="text-xs font-medium text-alerta">
              {errores.entregas}
            </p>
          )}
        </fieldset>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Destino" hint={b.destino === "intercompany_directo" ? "Va directo a la marca, sin pasar por el CD." : undefined}>
          <Select className={ALTO} value={b.destino} onChange={(e) => set({ destino: e.target.value as BorradorLinea["destino"], tienda: e.target.value === "tienda" ? b.tienda : "" })}>
            <option value="cd">CD</option>
            <option value="tienda">Tienda</option>
            <option value="intercompany_directo">Intercompany directo</option>
          </Select>
        </Field>
        {b.destino === "tienda" && (
          <Field label="Tienda" obligatorio id={id("tienda")} error={errores.tienda}>
            <Select className={ALTO} value={b.tienda} onChange={(e) => set({ tienda: e.target.value })}>
              <option value="">Elige…</option>
              {catalogo.tiendas
                .filter((t) => t.activo && t.tipo === "Tienda")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.codigo} · {t.nombre}
                  </option>
                ))}
            </Select>
          </Field>
        )}
      </div>

      <Field label="Nota de la línea" id={id("nota")} hint="Opcional (hasta 200 caracteres)." error={errores.nota}>
        <Input className={ALTO} value={b.nota} maxLength={200} onChange={(e) => set({ nota: e.target.value })} />
      </Field>

      {nueva && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Descripción" id={id("descripcion")} hint="Qué es el producto (opcional)." error={errores.descripcion}>
              <Input className={ALTO} value={b.descripcion} maxLength={200} onChange={(e) => set({ descripcion: e.target.value })} />
            </Field>
            <Field label="Modelo" id={id("modelo")} hint="Código del proveedor (opcional)." error={errores.modelo}>
              <Input className={ALTO} value={b.modelo} maxLength={60} onChange={(e) => set({ modelo: e.target.value })} />
            </Field>
          </div>
          <p className="text-xs text-tinta-suave">Guarda la compra para agregar fotos.</p>
        </>
      )}
    </div>
  );
}

/**
 * El formulario de línea dentro de un `Modal` (agregar o editar), con Cancelar y Guardar fijos al pie. Guardar se deshabilita mientras se
 * envía y mientras las entregas partidas no suman las unidades («Faltan 100 u»). Con `pideMotivo` (compra confirmada o recibida) pide el
 * **Motivo** (obligatorio) antes de guardar. UX 10 · A5: al fallar, el resumen de errores arriba del cuerpo y el foco (decisión 498). La llamada a la API (o el alta local en la compra nueva) es de quien lo usa: `onGuardar` recibe el cuerpo ya
 * validado; `error` es el aviso de la API.
 */
export function DialogoLinea({
  titulo,
  inicial,
  catalogo,
  moneda,
  fechaCompra,
  nueva,
  limites,
  pideMotivo = false,
  ocupado = false,
  error,
  textoGuardar = "Guardar línea",
  referencia,
  onGuardar,
  onCerrar,
}: {
  /** Ficha 08i: la referencia del hueco (compra nueva desde «Comprar»). */
  referencia?: ReferenciaLinea;
  titulo: string;
  inicial: BorradorLinea;
  catalogo: CatalogoCaptura;
  moneda: Moneda;
  fechaCompra: string;
  nueva: boolean;
  limites?: LimitesLinea;
  pideMotivo?: boolean;
  ocupado?: boolean;
  /** El error de la API (o el rechazo de la línea al guardar la compra nueva), ya armado. */
  error?: ReactNode;
  textoGuardar?: string;
  onGuardar: (cuerpo: LineaCapturaCuerpo, borrador: BorradorLinea, motivo: string | null) => void;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const base = useId();
  const { ref: refResumen, fallo, visibles } = useFocoAlFallar();
  const [borrador, setBorrador] = useState(inicial);
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  const validacion = validarLinea(borrador, catalogo, { nueva, limites });
  const errorDeMotivo = pideMotivo ? errorMotivo("confirmada", motivo) : null;
  const cuadre = cuadreEntregas(borrador);
  const bloqueado = borrador.partir && !cuadre.cuadra;
  const campos = camposLinea(borrador, base, { conMotivo: pideMotivo });
  const erroresTodos = errorDeMotivo ? { ...validacion.errores, motivo: errorDeMotivo } : validacion.errores;

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setIntento(true);
    if (!validacion.cuerpo || errorDeMotivo) {
      fallo(erroresTodos, campos);
      return;
    }
    onGuardar(validacion.cuerpo, borrador, motivo.trim() === "" ? null : motivo.trim());
  }

  return (
    <Modal
      titulo={titulo}
      onCerrar={onCerrar}
      cerrable={!ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          {bloqueado && <span className="mr-auto text-sm font-medium text-alerta">{cuadre.texto}</span>}
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} className="h-11! sm:h-10!" disabled={ocupado || bloqueado}>
            {ocupado ? "Guardando…" : textoGuardar}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-4" noValidate>
        {/* UX 10 · A5: arriba del cuerpo del `Modal` (enfocarlo desplaza ese cuerpo); `general` entra en el resumen. */}
        <ResumenErrores ref={refResumen} items={visibles(erroresTodos, campos)} />
        <LeyendaObligatorios />
        {error}
        <FormularioLinea base={base} original={{ nodo: inicial.nodo, equivalencia: inicial.equivalencia }} valor={borrador} onCambiar={setBorrador} catalogo={catalogo} moneda={moneda} fechaCompra={fechaCompra} nueva={nueva} limites={limites} errores={intento ? validacion.errores : {}} referencia={referencia} />
        {pideMotivo && (
          <Field
            label="Motivo"
            obligatorio
            id={idCampo(base, "motivo")}
            hint={`La compra ya está confirmada: queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`}
            error={intento ? (errorDeMotivo ?? undefined) : undefined}
          >
            <Input className={ALTO} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} />
          </Field>
        )}
      </form>
    </Modal>
  );
}
