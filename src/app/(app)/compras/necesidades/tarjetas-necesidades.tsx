import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { formatearNumero, plural } from "@/lib/formato";
import type { Mes } from "@/lib/necesidades/tipos-api";
import {
  decisionDe,
  mesesConSugerida,
  nombreMesCorto,
  NOMBRE_BANDA_NECESIDAD,
  peorImi,
  textoImi,
  textoMesesConSugerida,
  textoSeAgota,
  unidadesU,
  type FilaTabla,
  type Indices,
  type ValoresTemporada,
} from "@/lib/necesidades/vista";
import { abrirDesdeClic, BadgeDecision, BotonAbrirPanel, ChipTemporada, PastillaImi, textoEquivalencias } from "./tabla-necesidades";

/**
 * Necesidades de compra en el celular (ficha 08l, §4.8): una tarjeta por GMLam en vez de la tabla, con los grupos como `<details>` y el
 * subtotal en el `summary`. Las mismas filas de `agruparFilas` (y el mismo estado de plegado que la tabla): un grupo cerrado no pinta sus
 * tarjetas. Presentacional.
 *
 * El nombre de la tarjeta es el botón que abre el panel del flujo de la GMLam (a pantalla completa en el celular, §4.8); tocar el resto de la
 * tarjeta es el mismo atajo que el clic en la fila de la tabla. 08l2 (§4.5): el chip de temporada, «se agota en abr» y, en los meses con
 * sugerida, «(hasta abr)» o «(fuera de temp.)».
 */

type Nodo = { fila: Extract<FilaTabla, { tipo: "grupo" }>; hijos: (Nodo | Extract<FilaTabla, { tipo: "gmlam" }>)[] };
type Hijo = Nodo | Extract<FilaTabla, { tipo: "gmlam" }>;

/** Pasa la lista plana (subtotal arriba de lo que suma) a un árbol de grupos. */
export function arbolDeFilas(filas: readonly FilaTabla[]): Hijo[] {
  const raiz: Hijo[] = [];
  const pila: Nodo[] = [];
  for (const f of filas) {
    if (f.tipo === "total") continue;
    if (f.tipo === "grupo") {
      while (pila.length >= f.nivel) pila.pop();
      const nodo: Nodo = { fila: f, hijos: [] };
      (pila.length > 0 ? pila[pila.length - 1].hijos : raiz).push(nodo);
      pila.push(nodo);
      continue;
    }
    while (pila.length > f.nivel) pila.pop();
    (pila.length > 0 ? pila[pila.length - 1].hijos : raiz).push(f);
  }
  return raiz;
}

function Tarjeta({
  fila,
  meses,
  ix,
  anio,
  parametros,
  minLlegada,
  onAbrir,
}: {
  fila: Extract<FilaTabla, { tipo: "gmlam" }>;
  meses: readonly Mes[];
  ix: Pick<Indices, "iDesde" | "iHasta">;
  anio: number;
  parametros: { objetivo: number; reposicion: number; temporada?: ValoresTemporada };
  minLlegada: number | null;
  onAbrir: (clave: string) => void;
}) {
  const { c, nombres } = fila;
  const conSugerida = mesesConSugerida(c, meses, ix, minLlegada);
  // 08l2 (R36 y R38): sin los meses «cubre hasta el fin» y, fuera de temporada, con el par de fuera de temporada.
  const peor = peorImi(c, ix, parametros);
  const banda = peor?.banda ?? null;
  const seAgota = textoSeAgota(c, parametros.temporada);
  return (
    <li data-tarjeta-gmlam className="cursor-pointer space-y-2 rounded-lg border border-borde bg-superficie p-3" onClick={(e) => abrirDesdeClic(e, "[data-tarjeta-gmlam]")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p>
            <BotonAbrirPanel clave={c.fila.clave} onAbrir={onAbrir}>
              {nombres.linea} · {nombres.agrupacion}
            </BotonAbrirPanel>
          </p>
          <p className="text-xs text-tinta-suave">
            {nombres.genero} · {nombres.mundo}
          </p>
          {nombres.equivalencias.length > 0 && <p className="text-xs text-tinta-suave">Suma {textoEquivalencias(nombres.equivalencias)}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <BadgeDecision d={decisionDe(c.fila, anio)} />
          <ChipTemporada c={c} fines={parametros.temporada} />
          {seAgota && <span className="text-xs text-tinta-suave">{seAgota}</span>}
        </div>
      </div>
      <p className="text-sm text-tinta">
        <span className="num font-semibold">{unidadesU(c.r.total_sugerido)}</span> sugeridas · {plural(c.r.n_llegadas, "llegada", "llegadas")}
      </p>
      <p className="num text-sm text-tinta-suave">{conSugerida.length > 0 ? textoMesesConSugerida(conSugerida) : "Sin llegadas sugeridas en la ventana"}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {peor && (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-tinta-suave">Peor IMI</span>
            <PastillaImi texto={textoImi(peor.imi)} banda={banda} lectura={banda ? `${NOMBRE_BANDA_NECESIDAD[banda]}, en ${nombreMesCorto(meses[peor.j] ?? "")}` : `en ${nombreMesCorto(meses[peor.j] ?? "")}`} />
            <span aria-hidden="true" className="text-xs text-tinta-suave">
              {nombreMesCorto(meses[peor.j] ?? "")}
            </span>
          </span>
        )}
        {c.r.meses_quiebre > 0 && <Badge tono="alerta">Quiebre</Badge>}
        {c.conAjustes && <Badge tono="aviso">con ajustes</Badge>}
      </div>
    </li>
  );
}

export function TarjetasNecesidades({
  filas,
  meses,
  ix,
  anio,
  parametros,
  minLlegada,
  onAlternar,
  onAbrir,
  vacio,
}: {
  filas: FilaTabla[];
  /** Todo el horizonte (los índices de `ix` son sobre él). */
  meses: readonly Mes[];
  ix: Pick<Indices, "iDesde" | "iHasta">;
  anio: number;
  parametros: { objetivo: number; reposicion: number; temporada?: ValoresTemporada };
  minLlegada: number | null;
  onAlternar: (clave: string, abierto: boolean) => void;
  /** Abre el panel del flujo de la GMLam. */
  onAbrir: (clave: string) => void;
  vacio: ReactNode;
}) {
  const total = filas.find((f) => f.tipo === "total");
  if (!total || total.tipo !== "total") return <>{vacio}</>;
  const pintar = (hijos: Hijo[]): ReactNode => (
    <ul className="space-y-2">
      {hijos.map((h) =>
        "hijos" in h ? (
          <li key={h.fila.clave}>
            <details open={h.fila.abierto} onToggle={(e) => e.currentTarget.open !== h.fila.abierto && onAlternar(h.fila.clave, e.currentTarget.open)} className="rounded-lg border border-borde bg-fondo">
              <summary className={`flex cursor-pointer flex-wrap items-baseline gap-x-2 rounded-lg px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 ${h.fila.nivel === 1 ? "font-semibold" : "font-medium"}`}>
                <span className="text-tinta">{h.fila.titulo}</span>
                <span className="num text-sm font-normal text-tinta-suave">
                  {unidadesU(h.fila.agg.total)} · {plural(h.fila.agg.n, "línea", "líneas")}
                  {h.fila.agg.enQuiebre > 0 ? ` · ${formatearNumero(h.fila.agg.enQuiebre)} en quiebre` : ""}
                </span>
              </summary>
              {h.fila.abierto && <div className="px-2 pb-2">{pintar(h.hijos)}</div>}
            </details>
          </li>
        ) : (
          <Tarjeta key={h.clave} fila={h} meses={meses} ix={ix} anio={anio} parametros={parametros} minLlegada={minLlegada} onAbrir={onAbrir} />
        )
      )}
    </ul>
  );
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-neutro-suave px-3 py-2 text-sm font-medium text-tinta">
        Total: <span className="num">{unidadesU(total.agg.total)}</span> en {plural(total.agg.nLlegadas, "llegada", "llegadas")} · {plural(total.agg.n, "línea", "líneas")}
      </p>
      {pintar(arbolDeFilas(filas))}
    </div>
  );
}
