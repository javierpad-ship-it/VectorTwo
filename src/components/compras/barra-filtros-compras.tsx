"use client";

import { Button } from "@/components/ui/button";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { Field, Input, Select } from "@/components/ui/form";
import { SelectMultiple } from "@/components/ui/select-multiple";
import { ORIGENES_COMPRA } from "@/lib/compras/tipos";
import { ETIQUETA_ORIGEN_COMPRA } from "@/lib/compras/tipos-api";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { hayFiltrosCompras, PARAMETROS_COMPRAS_VACIOS, type ParametrosCompras } from "./vista-compras";
import { AYUDA_GRUPO_ETAPA, AYUDA_SIN_APROBACION, ETIQUETA_GRUPO_ETAPA, GRUPOS_ETAPA, normalizarEtapas, opcionesEtapa, type GrupoEtapa } from "./vista-etapas";
import type { OpcionId } from "./vista-flujo";

/**
 * Filtros de la lista de compras (ficha 08 §4.4): «Por confirmar», «Con hitos vencidos», texto (código X, OC, proveedor, referencia), proveedor,
 * origen, mes de entrega (desde y hasta), género, mundo y línea (en cascada), marca y, desde la ficha 08b, embarque (el viaje lo filtra la
 * barra del viaje activo). 08h (§4.1): los chips de etapa con su conteo (Antes de la OC, Por aprobar por mí, OC emitida, Recibidas,
 * Cerradas), el chip «Sin aprobación» y el selector «Etapa» con las seis etapas, que se aplican en el navegador como el texto. Controlado desde fuera: el panel guarda todo en la URL. «Quitar
 * filtros» los suelta todos y conserva el orden y las columnas visibles de la tabla. «Buscar» espera a que se deje de teclear para reescribir la
 * URL y filtrar (informe de UX, M10).
 */
export function BarraFiltrosCompras({
  parametros,
  proveedores,
  generos,
  mundos,
  lineas,
  marcas,
  embarques,
  conteos,
  ofrecerPorAprobar = false,
  onCambiar,
}: {
  parametros: ParametrosCompras;
  proveedores: readonly OpcionId[];
  generos: readonly OpcionId[];
  mundos: readonly OpcionId[];
  lineas: readonly OpcionId[];
  marcas: readonly OpcionId[];
  /** Ficha 08b: los embarques para filtrar la lista. Sin ellos (o vacío) el filtro no se ofrece. */
  embarques?: readonly OpcionId[];
  /** 08h: cuántas compras hay en cada chip de etapa (sobre la lista con los demás filtros) y en total. Sin ellos no hay chips de etapa. */
  conteos?: Record<GrupoEtapa | "todas", number>;
  /** 08h: «Por aprobar por mí» solo para los aprobadores designados y el admin (o si ya está elegido en la URL). */
  ofrecerPorAprobar?: boolean;
  onCambiar: (cambios: Partial<ParametrosCompras>) => void;
}) {
  // Un mes «desde» posterior al «hasta» (o al revés) lo rechaza la API: se arrastra el otro extremo para que el rango siempre sea válido.
  const [textoBuscado, buscar] = useTextoDiferido(parametros.q, (q) => onCambiar({ q }));
  const cambiarDesde = (v: string) => onCambiar({ desde: v || null, hasta: v && parametros.hasta && v > parametros.hasta ? v : parametros.hasta });
  const cambiarHasta = (v: string) => onCambiar({ hasta: v || null, desde: v && parametros.desde && v < parametros.desde ? v : parametros.desde });
  const opciones = (xs: readonly OpcionId[]) =>
    xs.map((x) => (
      <option key={x.id} value={x.id}>
        {x.nombre}
      </option>
    ));

  const gruposVisibles = GRUPOS_ETAPA.filter((g) => g !== "por_aprobar" || ofrecerPorAprobar || parametros.grupo === "por_aprobar");
  const chipsEtapa: ChipItem<GrupoEtapa | "todas">[] = conteos
    ? [
        { id: "todas", label: "Todas", conteo: conteos.todas },
        ...gruposVisibles.map((g) => ({ id: g, label: <span title={AYUDA_GRUPO_ETAPA[g]}>{ETIQUETA_GRUPO_ETAPA[g]}</span>, conteo: conteos[g] })),
      ]
    : [];

  return (
    <div className="space-y-3">
      {conteos && <Chips etiqueta="Etapa de la compra" items={chipsEtapa} activo={parametros.grupo ?? "todas"} onCambiar={(id) => onCambiar({ grupo: id === "todas" ? null : id })} />}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <ChipsMultiples
          etiqueta="Filtros de seguimiento"
          items={[
            { id: "por_confirmar", label: "Por confirmar", title: "Compras con entregas vencidas sin confirmar" },
            { id: "hitos_vencidos", label: "Con hitos vencidos", title: "Compras con algún hito (zarpe, arribo, ingreso…) que debía ocurrir y todavía no figura como ocurrido" },
            { id: "sin_aprobacion", label: "Sin aprobación", title: `Solo las compras con OC emitida sin JPA ni SA. ${AYUDA_SIN_APROBACION}.` },
          ]}
          valor={[...(parametros.porConfirmar ? ["por_confirmar"] : []), ...(parametros.hitosVencidos ? ["hitos_vencidos"] : []), ...(parametros.sinAprobacion ? ["sin_aprobacion"] : [])]}
          onCambiar={(ids) => onCambiar({ porConfirmar: ids.includes("por_confirmar"), hitosVencidos: ids.includes("hitos_vencidos"), sinAprobacion: ids.includes("sin_aprobacion") })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Field label="Buscar" className="col-span-2 md:col-span-1">
          <Input type="search" value={textoBuscado} onChange={(e) => buscar(e.target.value)} placeholder="Compra, OC, referencia o proveedor" />
        </Field>
        <Field label="Proveedor">
          <Select value={parametros.proveedor ?? ""} onChange={(e) => onCambiar({ proveedor: e.target.value || null })}>
            <option value="">Todos</option>
            {opciones(proveedores)}
          </Select>
        </Field>
        <SelectMultiple
          label="Etapa"
          opciones={opcionesEtapa()}
          valor={parametros.etapas}
          onCambiar={(ids) => onCambiar({ etapas: normalizarEtapas(ids) })}
          textoTodos="Todas"
          textoElegidos={(n) => `${n} etapas`}
        />
        <Field label="Origen">
          <Select value={parametros.origen ?? ""} onChange={(e) => onCambiar({ origen: (e.target.value || null) as ParametrosCompras["origen"] })}>
            <option value="">Todos</option>
            {ORIGENES_COMPRA.map((o) => (
              <option key={o} value={o}>
                {ETIQUETA_ORIGEN_COMPRA[o]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Marca">
          <Select value={parametros.marca ?? ""} onChange={(e) => onCambiar({ marca: e.target.value || null })}>
            <option value="">Todas</option>
            {opciones(marcas)}
          </Select>
        </Field>
        {embarques && embarques.length > 0 && (
          <Field label="Embarque">
            <Select value={parametros.embarque ?? ""} onChange={(e) => onCambiar({ embarque: e.target.value || null })}>
              <option value="">Todos</option>
              {opciones(embarques)}
            </Select>
          </Field>
        )}
        <Field label="Entrega desde">
          <Input type="month" placeholder="aaaa-mm" value={parametros.desde ?? ""} max={parametros.hasta ?? undefined} onChange={(e) => cambiarDesde(e.target.value)} />
        </Field>
        <Field label="Entrega hasta">
          <Input type="month" placeholder="aaaa-mm" value={parametros.hasta ?? ""} min={parametros.desde ?? undefined} onChange={(e) => cambiarHasta(e.target.value)} />
        </Field>
        <Field label="Género">
          <Select value={parametros.genero ?? ""} onChange={(e) => onCambiar({ genero: e.target.value || null, mundo: null, linea: null })}>
            <option value="">Todos</option>
            {opciones(generos)}
          </Select>
        </Field>
        <Field label="Mundo">
          <Select value={parametros.mundo ?? ""} onChange={(e) => onCambiar({ mundo: e.target.value || null, linea: null })}>
            <option value="">Todos</option>
            {opciones(mundos)}
          </Select>
        </Field>
        <Field label="Línea">
          <Select value={parametros.linea ?? ""} onChange={(e) => onCambiar({ linea: e.target.value || null })}>
            <option value="">Todas</option>
            {opciones(lineas)}
          </Select>
        </Field>
      </div>
      {hayFiltrosCompras(parametros) && (
        <Button
          variante="fantasma"
          tamano="sm"
          onClick={() => onCambiar({ ...PARAMETROS_COMPRAS_VACIOS, compra: null, importar: false, orden: parametros.orden, masColumnas: parametros.masColumnas })}
        >
          Quitar filtros
        </Button>
      )}
    </div>
  );
}
