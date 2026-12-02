"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form";
import { puntos } from "@/components/direccion/formato";
import type { LaminaDetalleApi } from "@/lib/mesa/tipos-api";
import { CeldaLlegadas } from "./ventana-llegadas";
import { mesCorto, SIN_DATO, textoMix, u, type AgrupacionesVivas, type FilaAgrupacionViva } from "./vista";
import {
  coberturaTotalViva,
  coberturaViva,
  TEXTO_AVISO_INFANTIL,
  TEXTO_CELDA_INFANTIL,
  TEXTO_SIN_STOCK,
  textoCobertura,
  titulosStock,
  ventanaAgrupacion,
  ventanaTotal,
  type TramoLlegadas,
} from "./vista-stock";

type Fila = { tipo: "agrupacion"; f: FilaAgrupacionViva } | { tipo: "total" };

const NUM = "text-right font-mono tabular-nums whitespace-nowrap";
const FIJA = "sticky left-0 z-10 bg-superficie min-w-28";

/**
 * Por agrupación de marca (§4.4.5): todas las agrupaciones activas siempre, venta y participación de tres años, pp, mix de `Y+1` editable (fijada en
 * azul; vacía = se ajusta sola) y sus unidades. Con aprobación vigente y sin editar, el mix y las u son los de la foto (I8) con «Mix base hoy» como
 * referencia. Stock hoy (est.), por llegar a dic, por llegar {Y+1} en adelante y cobertura (§5.6, E1b): las cifras de llegadas abren la ventana flotante
 * con sus líneas de compra; con el aviso infantil, las llegadas dicen «sin subgénero» en vez de ceros. La cobertura sigue a las u en pantalla.
 */
export function TablaAgrupaciones({
  d,
  vivas,
  total,
  anio,
  kPrima,
  editable,
  aprobadaEl,
  onMix,
  onVolverMixBase,
}: {
  d: Pick<LaminaDetalleApi, "mix_normalizado" | "aprobacion_vigente" | "stock" | "gml">;
  vivas: AgrupacionesVivas;
  total: { valor: number; rotulo: string };
  anio: number;
  kPrima: string | null;
  editable: boolean;
  aprobadaEl: string | null;
  onMix: (agrupacionId: string, texto: string) => void;
  onVolverMixBase: () => void;
}) {
  const Y = anio;
  const conBaseHoy = vivas.origen === "foto" || d.aprobacion_vigente !== null;
  const filas: Fila[] = [...vivas.filas.map((f) => ({ tipo: "agrupacion" as const, f })), { tipo: "total" as const }];
  const totalVenta = (i: number) => vivas.filas.reduce((s, f) => s + f.a.venta[i], 0);
  const anioCol = (i: number) => (i === 2 ? `${Y} ene–${kPrima ? mesCorto(kPrima).slice(0, 3) : "corte"}` : String(Y - 2 + i));
  const st = d.stock;
  const tit = titulosStock(Y);
  const conGml = d.gml.length > 1;
  /** Una celda de llegadas: «—» sin stock, «sin subgénero» con el aviso infantil, la cifra con su ventana si hay líneas. */
  const llegada = (r: Fila, tramo: TramoLlegadas) => {
    if (st === null) return SIN_DATO;
    const valor = r.tipo === "agrupacion" ? (tramo === "dic" ? r.f.a.llegadas_dic : r.f.a.llegadas_siguiente) : tramo === "dic" ? st.total.llegadas_dic : st.total.llegadas_siguiente;
    if (valor === null) return st.aviso_infantil ? <span className="text-xs font-medium text-aviso">{TEXTO_CELDA_INFANTIL}</span> : SIN_DATO;
    const ventana = r.tipo === "agrupacion" ? ventanaAgrupacion(r.f.a, tramo, Y) : ventanaTotal(vivas.filas.map((f) => f.a), tramo, Y);
    const celda = <CeldaLlegadas valor={valor} ventana={ventana} conGml={conGml} />;
    return r.tipo === "total" ? <span className="font-semibold">{celda}</span> : celda;
  };
  const stockDe = (r: Fila) => {
    if (st === null) return SIN_DATO;
    return r.tipo === "agrupacion" ? u(r.f.a.stock_hoy) : <span className="font-semibold">{u(st.total.stock_hoy)}</span>;
  };
  const coberturaDe = (r: Fila) => {
    if (st === null) return SIN_DATO;
    return r.tipo === "agrupacion" ? textoCobertura(coberturaViva(r.f.a, r.f.unidades)) : <span className="font-semibold">{textoCobertura(coberturaTotalViva(st.total, vivas.totalUnidades))}</span>;
  };
  const columnasStock: Columna<Fila>[] = [
    { clave: "stock", titulo: tit.stock, className: NUM, render: stockDe },
    { clave: "dic", titulo: tit.dic, className: NUM, render: (r) => llegada(r, "dic") },
    { clave: "siguiente", titulo: tit.siguiente, className: NUM, render: (r) => llegada(r, "siguiente") },
    { clave: "cobertura", titulo: tit.cobertura, className: NUM, render: coberturaDe },
  ];
  const columnas: Columna<Fila>[] = [
    { clave: "agrupacion", titulo: "Agrupación", className: FIJA, render: (r) => (r.tipo === "agrupacion" ? <span className="font-medium">{r.f.a.nombre}</span> : <span className="font-semibold">Total</span>) },
    ...[0, 1, 2].flatMap((i) => [
      { clave: `v${i}`, titulo: anioCol(i), className: NUM, render: (r: Fila) => (r.tipo === "agrupacion" ? u(r.f.a.venta[i]) : u(totalVenta(i))) },
      { clave: `p${i}`, titulo: `% ${anioCol(i)}`, encabezado: "%", className: NUM, render: (r: Fila) => (r.tipo === "agrupacion" ? textoMix(r.f.a.pct[i]) : totalVenta(i) > 0 ? textoMix(100) : SIN_DATO) },
    ]),
    { clave: "pp", titulo: `pp ${String(Y).slice(2)} vs ${String(Y - 1).slice(2)}`, className: NUM, render: (r) => (r.tipo === "agrupacion" ? puntos(r.f.a.pp) : "") },
    {
      clave: "mix",
      titulo: `Mix ${Y + 1} %`,
      className: NUM,
      render: (r) => {
        if (r.tipo === "total")
          return (
            <span className={`font-semibold ${vivas.valido ? "" : "text-alerta"}`}>
              {textoMix(vivas.suma)}
              {!vivas.valido && <span className="sr-only"> (no suma 100 %)</span>}
            </span>
          );
        const f = r.f;
        if (!editable) return <span className={f.fijada ? "font-semibold text-marca-oscura" : undefined}>{textoMix(f.mix)}</span>;
        return (
          <span className="inline-flex items-center justify-end gap-1">
            <Input
              inputMode="decimal"
              autoComplete="off"
              aria-label={`Mix ${Y + 1} de ${f.a.nombre}`}
              aria-invalid={f.error ? true : undefined}
              placeholder={textoMix(f.mix)}
              value={f.texto}
              onChange={(e) => onMix(f.a.agrupacion_marca_id, e.target.value)}
              className={`h-11 w-20 text-right font-mono tabular-nums ${f.fijada ? "border-marca bg-marca-suave text-marca-oscura" : ""} ${f.error ? "border-alerta" : ""}`}
            />
            {f.fijada && <span className="sr-only">fijada</span>}
          </span>
        );
      },
    },
    { clave: "u", titulo: `${Y + 1} u`, className: NUM, render: (r) => (r.tipo === "agrupacion" ? u(r.f.unidades) : <span className="font-semibold">{u(vivas.totalUnidades)}</span>) },
    ...columnasStock,
    ...(conBaseHoy ? [{ clave: "base", titulo: "Mix base hoy", className: `${NUM} text-tinta-suave`, render: (r: Fila) => (r.tipo === "agrupacion" ? textoMix(r.f.a.mix_base) : "") }] : []),
  ];

  const errores = vivas.filas.filter((f) => f.error).map((f) => `${f.a.nombre}: ${f.error}`);
  return (
    <div className="space-y-2">
      <DataTable etiqueta="Por agrupación de marca" columnas={columnas} filas={filas} claveFila={(r) => (r.tipo === "total" ? "total" : r.f.a.agrupacion_marca_id)} claseFila={(r) => (r.tipo === "total" ? "bg-neutro-suave/60" : undefined)} />
      {errores.length > 0 && (
        <ul className="space-y-0.5 text-xs font-medium text-alerta" role="alert">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <ul className="space-y-0.5 text-xs text-tinta-suave">
        <li>
          {Y + 1} u = {total.rotulo} ({u(total.valor)}) × mix {Y + 1}.{vivas.origen === "foto" && aprobadaEl ? ` Mix y unidades de la aprobación del ${aprobadaEl}: es lo que se escribirá.` : ""}
          {vivas.origen === "vivo" && d.aprobacion_vigente !== null ? " En vivo con lo que hay en pantalla, hasta guardar." : ""}
        </li>
        {vivas.porGml && <li>Lámina de varios GML sin agrupaciones fijadas: cada GML se reparte con su propia composición.</li>}
        {st && <li>{st.rotulo}</li>}
        {st && <li>Por llegar: entregas pendientes de compras en borrador («estimado»), confirmadas y recibidas; «a dic {Y}» incluye las vencidas que siguen por ingresar. Pasa el mouse, enfoca o toca una cifra para ver sus líneas de compra.</li>}
        {st && <li>Cobertura = (stock hoy + por llegar) ÷ ({Y + 1} u ÷ 12); «∞» sin {Y + 1} u y con stock o llegadas.</li>}
        {st?.notas.map((n) => (
          <li key={n}>{n}</li>
        ))}
        {!st && <li>{TEXTO_SIN_STOCK}</li>}
      </ul>
      {st?.aviso_infantil && <Alert tono="aviso">{TEXTO_AVISO_INFANTIL}</Alert>}
      {!vivas.valido && !vivas.porGml && <Alert tono="aviso">El mix suma {textoMix(vivas.suma)}: se puede guardar como ajuste, pero no aprobar hasta que sume 100 %.</Alert>}
      {d.mix_normalizado && vivas.origen === "foto" && <Alert tono="info">Las agrupaciones fijadas en el prototipo sumaban más de 100 %: se normalizaron como en el prototipo.</Alert>}
      {editable && (
        <Button variante="secundario" className="h-11!" onClick={onVolverMixBase} disabled={!vivas.filas.some((f) => f.fijada)}>
          Volver al mix {Y}
        </Button>
      )}
    </div>
  );
}
