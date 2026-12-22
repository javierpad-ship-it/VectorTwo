"use client";

import type { ReactNode } from "react";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { Field, Input, Select } from "@/components/ui/form";
import { SelectMultiple } from "@/components/ui/select-multiple";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";
import { FILTROS_FORMA_PAGO, ORIGENES_COMPRA } from "@/lib/compras/tipos";
import { ETIQUETA_ORIGEN_COMPRA } from "@/lib/compras/tipos-api";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import {
  BarraFiltros,
  BotonQuitarFiltros,
  EtiquetasFiltros,
  FiltroAlcance,
  FiltrosArbol,
  SelectFiltroId,
  TEXTO_SIN_FILAS_CORTO,
  textoEtiquetaRango,
  textoEtiquetaVarios,
  valorDeFiltro,
  type OpcionFiltro,
} from "./barra-filtros";
import type { Alcance } from "./filtros-compartidos";
import { mesCorto } from "./formato";
import { aplicadosMasFiltros, hayFiltrosCompras, quitarFiltrosCompras, type ParametrosCompras } from "./vista-compras";
import { ETIQUETA_FILTRO_FORMA_PAGO } from "./vista-pagos";
import { AYUDA_GRUPO_ETAPA, AYUDA_SIN_APROBACION, ETIQUETA_GRUPO_ETAPA, GRUPOS_ETAPA, normalizarEtapas, opcionesEtapa, type GrupoEtapa } from "./vista-etapas";
import type { OpcionId } from "./vista-flujo";

// ─── Etiquetas de lo aplicado (UX 3 §4.3, punto 6) ───

/** Los nombres con que se rotulan las etiquetas, y si cada catálogo todavía no llegó (entonces el valor se muestra como «…»). */
export type NombresEtiquetasRegistro = {
  /** Catálogos completos (no en cascada): una etiqueta nombra lo elegido aunque el selector muestre otra cascada. */
  generos: readonly OpcionFiltro[];
  mundos: readonly OpcionFiltro[];
  lineas: readonly OpcionFiltro[];
  marcas: readonly OpcionFiltro[];
  /** Embarques por su código («E-12»), no por el texto largo del selector. */
  embarques: readonly OpcionFiltro[];
  cargando?: { arbol?: boolean; marcas?: boolean; embarques?: boolean };
};

export type EtiquetaRegistro = { id: string; texto: string; cambios: Partial<ParametrosCompras> };

/**
 * Una etiqueta por cada filtro aplicado de los que viven en «Más filtros» (también con el panel plegado), en el orden de §4.3: «Por confirmar»,
 * «Con hitos vencidos», «Sin aprobación», «Etapa: Propuesta, Aprobación JPA» (o «Etapa: 3 etapas»), «Origen: …», «Marca: …», «Embarque: …»,
 * «Entrega: ene-27 a mar-27», «Género: …», «Mundo: …» y «Línea: …». `cambios` quita SOLO ese filtro: quitar el género no quita el mundo ni la
 * línea (quitar un padre solo ensancha, así que la línea sigue en la cascada). Un id que no está entre las opciones se rotula «(sin filas
 * aquí)» con el catálogo leído y «…» mientras carga (§3.1.4).
 */
export function etiquetasRegistro(p: ParametrosCompras, n: NombresEtiquetasRegistro): EtiquetaRegistro[] {
  const xs: EtiquetaRegistro[] = [];
  const nombre = (opciones: readonly OpcionFiltro[], id: string | null, cargando = false) => valorDeFiltro(opciones, id, { cargando, textoSinFilas: TEXTO_SIN_FILAS_CORTO });
  if (p.porConfirmar) xs.push({ id: "por_confirmar", texto: "Por confirmar", cambios: { porConfirmar: false } });
  if (p.hitosVencidos) xs.push({ id: "hitos_vencidos", texto: "Con hitos vencidos", cambios: { hitosVencidos: false } });
  if (p.sinAprobacion) xs.push({ id: "sin_aprobacion", texto: "Sin aprobación", cambios: { sinAprobacion: false } });
  if (p.formaPago) xs.push({ id: "forma_pago", texto: ETIQUETA_FILTRO_FORMA_PAGO[p.formaPago], cambios: { formaPago: null } });
  const etapa = textoEtiquetaVarios(
    "Etapa",
    p.etapas.map((e) => ETIQUETA_ETAPA[e]),
    "etapas",
  );
  if (etapa) xs.push({ id: "etapa", texto: etapa, cambios: { etapas: [] } });
  if (p.origen) xs.push({ id: "origen", texto: `Origen: ${ETIQUETA_ORIGEN_COMPRA[p.origen]}`, cambios: { origen: null } });
  const marca = nombre(n.marcas, p.marca, n.cargando?.marcas);
  if (marca) xs.push({ id: "marca", texto: `Marca: ${marca}`, cambios: { marca: null } });
  const embarque = nombre(n.embarques, p.embarque, n.cargando?.embarques);
  if (embarque) xs.push({ id: "embarque", texto: `Embarque: ${embarque}`, cambios: { embarque: null } });
  const entrega = textoEtiquetaRango("Entrega", p.desde ? mesCorto(p.desde) : null, p.hasta ? mesCorto(p.hasta) : null);
  if (entrega) xs.push({ id: "entrega", texto: entrega, cambios: { desde: null, hasta: null } });
  const arbol = n.cargando?.arbol;
  const genero = nombre(n.generos, p.genero, arbol);
  if (genero) xs.push({ id: "genero", texto: `Género: ${genero}`, cambios: { genero: null } });
  const mundo = nombre(n.mundos, p.mundo, arbol);
  if (mundo) xs.push({ id: "mundo", texto: `Mundo: ${mundo}`, cambios: { mundo: null } });
  const linea = nombre(n.lineas, p.linea, arbol);
  if (linea) xs.push({ id: "linea", texto: `Línea: ${linea}`, cambios: { linea: null } });
  return xs;
}

/**
 * El rótulo entero del chip «Por aprobar por mí» (decisión 408), «Por aprobar por mí (7, de todas)»: cuenta sobre todas las compras y dice
 * «, de todas» mientras el alcance efectivo es «Mis compras». En pantalla el conteo va en la píldora del chip («7, de todas»); este texto va
 * en su `title`.
 */
export function rotuloPorAprobar(conteo: number, deTodas: boolean): string {
  return `${ETIQUETA_GRUPO_ETAPA.por_aprobar} (${conteo}${deTodas ? ", de todas" : ""})`;
}

/** El id de la barra del Registro: el «Quitar filtros» del estado vacío devuelve el foco a su primer control. */
export const ID_BARRA_COMPRAS = "filtros-compras";

/**
 * Filtros del Registro de compras (ficha 08 §4.4, 08b, 08h), compactos desde UX 3 (§4.1 y §4.3, decisión 413) sobre las piezas comunes de
 * `barra-filtros.tsx`:
 * 1. chips: alcance «Mis compras · Todas» (solo si se ofrece, decisión 406) y los chips de etapa con su conteo (08h). «Por aprobar por mí»
 *    cuenta sobre todas (408) y, con «Mis compras», lo dice («, de todas»);
 * 2. a la vista: Buscar (espera a que se deje de teclear, M10), Proveedor, el Viaje activo compacto (`viaje`) y «Más filtros (n)»;
 * 3. «Más filtros»: seguimiento (Por confirmar, Con hitos vencidos, Sin aprobación), Etapa (selección múltiple), Origen, Marca, Embarque,
 *    Entrega desde y hasta, Género, Mundo y Línea (por id, con la opción provisional de un id sin filas, 405). Nace plegado y no se recuerda;
 * 4. pie: el conteo, las etiquetas de lo aplicado en «Más filtros» (también plegado), «Quitar filtros» y lo que pase quien la usa (el aviso
 *    de todos los viajes, «Más columnas»).
 * «Quitar filtros» suelta los filtros y conserva el alcance, el viaje (también `viaje=todos`), el orden y las columnas (decisión 412).
 * Controlada desde fuera: el panel guarda todo en la URL.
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
  alcance = { ofrece: false, alcance: "todas" },
  deTodas = false,
  viaje,
  nombres,
  cargando,
  conteo,
  pie,
  onCambiar,
}: {
  parametros: ParametrosCompras;
  proveedores: readonly OpcionId[];
  /** Opciones de los selectores (mundos y líneas, en cascada). */
  generos: readonly OpcionId[];
  mundos: readonly OpcionId[];
  lineas: readonly OpcionId[];
  marcas: readonly OpcionId[];
  /** Ficha 08b: los embarques para filtrar la lista. Sin ellos (o vacío, y sin uno elegido) el filtro no se ofrece. */
  embarques?: readonly OpcionId[];
  /** 08h: cuántas compras hay en cada chip de etapa (sobre la lista con los demás filtros) y en total. Sin ellos no hay chips de etapa. */
  conteos?: Record<GrupoEtapa | "todas", number>;
  /** 08h: «Por aprobar por mí» solo para los aprobadores designados y el admin (o si ya está elegido en la URL). */
  ofrecerPorAprobar?: boolean;
  /** UX 3: el alcance de `alcanceInicial` (sin `ofrece`, no se pintan los chips «Mis compras · Todas»). */
  alcance?: { ofrece: boolean; alcance: Alcance };
  /** UX 3 (408): el conteo de «Por aprobar por mí» es de todas las compras aunque el alcance sea «Mis compras». */
  deTodas?: boolean;
  /** El selector compacto del viaje activo (`BarraViajeActiva compacta`), en la fila de campos. */
  viaje?: ReactNode;
  /** Nombres para las etiquetas (catálogos completos y códigos de embarque); por defecto, las opciones de los selectores. */
  nombres?: NombresEtiquetasRegistro;
  /** Catálogos que todavía no llegaron: un id ausente se muestra como «…», no como «sin filas». */
  cargando?: { arbol?: boolean; proveedores?: boolean; marcas?: boolean; embarques?: boolean };
  /** El conteo «N compras de M» (`ConteoFiltros`), primero en el pie. */
  conteo?: ReactNode;
  /** Lo que va al final del pie (aviso de todos los viajes, «Más columnas»). */
  pie?: ReactNode;
  onCambiar: (cambios: Partial<ParametrosCompras>) => void;
}) {
  const [textoBuscado, buscar] = useTextoDiferido(parametros.q, (q) => onCambiar({ q }));
  // Un mes «desde» posterior al «hasta» (o al revés) lo rechaza la API: se arrastra el otro extremo para que el rango siempre sea válido.
  const cambiarDesde = (v: string) => onCambiar({ desde: v || null, hasta: v && parametros.hasta && v > parametros.hasta ? v : parametros.hasta });
  const cambiarHasta = (v: string) => onCambiar({ hasta: v || null, desde: v && parametros.desde && v < parametros.desde ? v : parametros.desde });

  const gruposVisibles = GRUPOS_ETAPA.filter((g) => g !== "por_aprobar" || ofrecerPorAprobar || parametros.grupo === "por_aprobar");
  const chipsEtapa: ChipItem<GrupoEtapa | "todas">[] = conteos
    ? [
        { id: "todas", label: "Todas", conteo: conteos.todas },
        ...gruposVisibles.map((g) =>
          g === "por_aprobar" && deTodas
            ? { id: g, label: <span title={`${rotuloPorAprobar(conteos[g], true)}. ${AYUDA_GRUPO_ETAPA[g]}`}>{ETIQUETA_GRUPO_ETAPA[g]}</span>, conteo: conteos[g], notaConteo: "de todas" }
            : { id: g, label: <span title={AYUDA_GRUPO_ETAPA[g]}>{ETIQUETA_GRUPO_ETAPA[g]}</span>, conteo: conteos[g] },
        ),
      ]
    : [];

  const verEmbarque = (embarques && embarques.length > 0) || parametros.embarque !== null;
  const etiquetas = etiquetasRegistro(
    parametros,
    nombres ?? { generos, mundos, lineas, marcas, embarques: embarques ?? [], cargando: { arbol: cargando?.arbol, marcas: cargando?.marcas, embarques: cargando?.embarques } },
  );

  return (
    <BarraFiltros
      id={ID_BARRA_COMPRAS}
      // `items-end`: en táctil el «?» del viaje activo hace más alta su fila de etiqueta; los controles quedan alineados por abajo.
      clasesCampos="grid grid-cols-2 items-end gap-3 md:grid-cols-4"
      chips={
        <>
          <FiltroAlcance ofrece={alcance.ofrece} alcance={alcance.alcance} etiquetaMias="Mis compras" onCambiar={(mio) => onCambiar({ mio })} />
          {conteos && <Chips etiqueta="Etapa de la compra" items={chipsEtapa} activo={parametros.grupo ?? "todas"} onCambiar={(id) => onCambiar({ grupo: id === "todas" ? null : id })} />}
        </>
      }
      campos={
        <>
          <Field label="Buscar" className="col-span-2 md:col-span-1">
            <Input type="search" value={textoBuscado} onChange={(e) => buscar(e.target.value)} placeholder="Compra, OC, referencia o proveedor" />
          </Field>
          <SelectFiltroId etiqueta="Proveedor" valor={parametros.proveedor} opciones={proveedores} cargando={cargando?.proveedores} onCambiar={(proveedor) => onCambiar({ proveedor })} />
          {viaje}
        </>
      }
      masFiltros={{
        aplicados: aplicadosMasFiltros(parametros),
        contenido: (
          <>
            <div className="col-span-2 md:col-span-4">
              <ChipsMultiples
                etiqueta="Filtros de seguimiento"
                items={[
                  { id: "por_confirmar", label: "Por confirmar", title: "Compras con entregas vencidas sin confirmar" },
                  { id: "hitos_vencidos", label: "Con hitos vencidos", title: "Compras con algún hito (zarpe, arribo, ingreso…) que debía ocurrir y todavía no figura como ocurrido" },
                  { id: "sin_aprobacion", label: "Sin aprobación", title: `Solo las compras con OC emitida sin JPA ni SA. ${AYUDA_SIN_APROBACION}.` },
                ]}
                valor={[
                  ...(parametros.porConfirmar ? ["por_confirmar"] : []),
                  ...(parametros.hitosVencidos ? ["hitos_vencidos"] : []),
                  ...(parametros.sinAprobacion ? ["sin_aprobacion"] : []),
                ]}
                onCambiar={(ids) =>
                  onCambiar({
                    porConfirmar: ids.includes("por_confirmar"),
                    hitosVencidos: ids.includes("hitos_vencidos"),
                    sinAprobacion: ids.includes("sin_aprobacion"),
                  })
                }
              />
            </div>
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
            <Field label="Forma de pago">
              <Select value={parametros.formaPago ?? ""} onChange={(e) => onCambiar({ formaPago: FILTROS_FORMA_PAGO.find((f) => f === e.target.value) ?? null })}>
                <option value="">Todas</option>
                <option value="sin">Sin forma de pago</option>
                <option value="no_cuadra">Pagos no cuadran</option>
                <option value="con_avisos">Revisar fechas de pago</option>
              </Select>
            </Field>
            <SelectFiltroId etiqueta="Marca" valor={parametros.marca} opciones={marcas} textoTodos="Todas" cargando={cargando?.marcas} onCambiar={(marca) => onCambiar({ marca })} />
            {verEmbarque && (
              <SelectFiltroId etiqueta="Embarque" valor={parametros.embarque} opciones={embarques ?? []} cargando={cargando?.embarques} onCambiar={(embarque) => onCambiar({ embarque })} />
            )}
            <Field label="Entrega desde">
              <Input type="month" placeholder="aaaa-mm" value={parametros.desde ?? ""} max={parametros.hasta ?? undefined} onChange={(e) => cambiarDesde(e.target.value)} />
            </Field>
            <Field label="Entrega hasta">
              <Input type="month" placeholder="aaaa-mm" value={parametros.hasta ?? ""} min={parametros.desde ?? undefined} onChange={(e) => cambiarHasta(e.target.value)} />
            </Field>
            <FiltrosArbol valor={parametros} opciones={{ generos, mundos, lineas }} cargando={cargando?.arbol} onCambiar={(c) => onCambiar(c)} />
          </>
        ),
      }}
      pie={
        <>
          {conteo}
          <EtiquetasFiltros
            etiquetas={etiquetas.map((e) => ({
              id: e.id,
              texto: e.texto,
              onQuitar: () => onCambiar(e.cambios),
            }))}
          />
          <BotonQuitarFiltros hay={hayFiltrosCompras(parametros)} onQuitar={() => onCambiar(quitarFiltrosCompras(parametros))} />
          {pie}
        </>
      }
    />
  );
}
