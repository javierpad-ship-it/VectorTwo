"use client";

import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form";
import { fechaCorta, porcentaje } from "@/components/direccion/formato";
import type { LaminaDetalleApi } from "@/lib/mesa/tipos-api";
import { fraccionAPorcentaje, pctVar, SIN_DATO, textoMix, u, type AperturaViva, type CeldaViva, type LaminaViva, type TiendaViva } from "./vista";

type Fila =
  | { tipo: "tienda"; x: TiendaViva }
  | { tipo: "total" }
  | { tipo: "apertura"; x: AperturaViva }
  | { tipo: "total_con" }
  | { tipo: "cierra"; x: LaminaDetalleApi["tiendas_que_cierran"][number] };

const claveFila = (f: Fila): string =>
  f.tipo === "tienda" ? `t-${f.x.t.tienda_id}` : f.tipo === "apertura" ? `a-${f.x.a.tienda_id}` : f.tipo === "cierra" ? `c-${f.x.tienda_id}` : f.tipo;

const NUM = "text-right font-mono tabular-nums whitespace-nowrap";
/** Columna Tienda fija al desplazar en el teléfono (§4.4.3). */
const FIJA = "sticky left-0 z-10 bg-superficie min-w-28";

/** Rótulo de las tiendas que el prototipo no ajustó y se repartieron al importar (E1c §4.3), en gris en lugar de «ajustado». */
export const TEXTO_REPARTIDA = "repartida al importar";

/** ¿La celda es una «repartida al importar»? Guardada, sin tocar en pantalla y en la lista del servidor. */
export const esRepartida = (c: Pick<CeldaViva, "editada" | "guardado">, repartida: boolean): boolean => repartida && !c.editada && c.guardado !== null;

/**
 * Una celda editable: 44 px de alto, teclado numérico; cambiada con fondo y «ajustado» para lectores de pantalla; vacía = vuelve a la propuesta.
 * Una «repartida al importar» va en gris con su rótulo visible; al editarla pasa a ser un ajuste como cualquier otro.
 */
function CeldaEditable({ c, etiqueta, editable, repartida = false, onCambiar }: { c: CeldaViva; etiqueta: string; editable: boolean; repartida?: boolean; onCambiar: (texto: string) => void }) {
  const rep = esRepartida(c, repartida);
  const rotulo = rep ? <span className="block whitespace-nowrap text-[11px] font-normal text-tinta-suave">{TEXTO_REPARTIDA}</span> : null;
  if (!editable)
    return (
      <span className="inline-flex flex-col items-end">
        <span className={rep ? "rounded bg-neutro-suave px-1 text-tinta-suave" : c.cambiada ? "rounded bg-aviso-suave px-1" : undefined}>{u(c.final)}</span>
        {rotulo}
      </span>
    );
  return (
    <span className="inline-flex flex-col items-end">
      <Input
        inputMode="numeric"
        autoComplete="off"
        aria-label={etiqueta}
        aria-invalid={c.error !== null ? true : undefined}
        placeholder={c.propuesto === null ? SIN_DATO : u(c.propuesto)}
        value={c.texto}
        onChange={(e) => onCambiar(e.target.value)}
        className={`h-11 w-24 text-right font-mono tabular-nums ${rep ? "bg-neutro-suave text-tinta-suave" : c.cambiada ? "bg-aviso-suave" : ""} ${c.error ? "border-alerta" : ""}`}
      />
      {rotulo}
      {c.cambiada && !rep && <span className="sr-only">ajustado</span>}
    </span>
  );
}

/**
 * Tabla por tienda (§4.4.3): historia, «vs Y−1» del mismo periodo, margen, cierre de `Y` y `Y+1` editables y sus variaciones; total de tiendas
 * actuales, aperturas aparte (solo `Y+1` editable) y total con aperturas. Las tiendas que cierran en `Y+1` van aparte, en gris, sin sumar.
 * Con «Comparar con la corrida vigente» añade una columna gris con Claudio vigente por tienda.
 */
export function TablaTiendas({
  d,
  viva,
  anio,
  editable,
  comparar,
  onCelda,
}: {
  d: Pick<LaminaDetalleApi, "tiendas_que_cierran" | "comparacion" | "corrida" | "repartidas_al_importar">;
  viva: LaminaViva;
  anio: number;
  editable: boolean;
  comparar: boolean;
  onCelda: (anioClave: "cierre" | "siguiente", tiendaId: string, texto: string) => void;
}) {
  const Y = anio;
  const comparacion = comparar && d.comparacion ? new Map(d.comparacion.tiendas.map((t) => [t.tienda_id, t])) : null;
  const filas: Fila[] = [
    ...viva.tiendas.map((x) => ({ tipo: "tienda" as const, x })),
    { tipo: "total" as const },
    ...viva.aperturas.map((x) => ({ tipo: "apertura" as const, x })),
    ...(viva.aperturas.length > 0 ? [{ tipo: "total_con" as const }] : []),
    ...d.tiendas_que_cierran.map((x) => ({ tipo: "cierra" as const, x })),
  ];
  const t = viva.totales;
  // E1c §4.3: mientras la última versión sea la aprobación importada, las tiendas que el prototipo no ajustó llevan «repartida al importar».
  const repCierre = new Set(d.repartidas_al_importar?.cierre ?? []);
  const repSiguiente = new Set(d.repartidas_al_importar?.siguiente ?? []);
  const hayRepartidas = repCierre.size + repSiguiente.size > 0;

  const columnas: Columna<Fila>[] = [
    {
      clave: "tienda",
      titulo: "Tienda",
      className: FIJA,
      render: (f) => {
        if (f.tipo === "tienda")
          return (
            <span className="block">
              <span className="font-medium">{f.x.t.codigo}</span> <span className="text-tinta-suave">{f.x.t.nombre}</span>
              {f.x.cierraEnY && <span className="block text-xs text-tinta-suave">cierra en {Y}</span>}
              {f.x.t.avisos.map((a) => (
                <span key={a.codigo} className={`block min-w-0 max-w-56 break-words text-xs ${a.nivel === "atencion" ? "text-aviso" : "text-tinta-suave"}`}>
                  {a.texto}
                </span>
              ))}
            </span>
          );
        if (f.tipo === "total") return <span className="font-semibold">Total tiendas actuales</span>;
        if (f.tipo === "apertura")
          return (
            <span className="block">
              <span className="font-medium">
                {f.x.a.nombre} ({f.x.a.codigo})
              </span>
              <span className="block text-xs text-tinta-suave">{f.x.a.abre ? `abre el ${fechaCorta(f.x.a.abre)}` : "apertura"}</span>
            </span>
          );
        if (f.tipo === "total_con") return <span className="font-semibold">Total con {viva.aperturas.map((a) => a.a.nombre).join(" + ")}</span>;
        return (
          <span className="block text-tinta-suave">
            {f.x.codigo} {f.x.nombre}
            <span className="block text-xs">
              cierra {f.x.cierra ? `el ${fechaCorta(f.x.cierra)}` : `en ${Y + 1}`} · Vector2 {u(f.x.vector2)}
            </span>
          </span>
        );
      },
    },
    ...[0, 1, 2].map((i) => ({
      clave: `h${i}`,
      titulo: String(Y - 3 + i),
      className: NUM,
      render: (f: Fila) => (f.tipo === "tienda" ? u(f.x.t.historia[i] ?? null) : f.tipo === "total" ? u(sumaHistoria(viva, i)) : ""),
    })),
    {
      clave: "corte",
      titulo: `${Y} al corte`,
      className: NUM,
      render: (f) => (f.tipo === "tienda" ? u(f.x.t.historia[3] ?? null) : f.tipo === "total" ? u(t.alCorte) : ""),
    },
    {
      clave: "vs",
      titulo: `vs ${Y - 1}`,
      className: NUM,
      render: (f) => {
        if (f.tipo === "tienda") return f.x.t.tratamiento_y === "nueva" ? <Badge tono="marca">nueva</Badge> : porcentaje(fraccionAPorcentaje(f.x.t.vs_mismo_periodo));
        if (f.tipo === "total") return `${porcentaje(fraccionAPorcentaje(t.vsMismoPeriodo))}*`;
        return "";
      },
    },
    {
      clave: "margen",
      titulo: `Margen ${Y}`,
      className: NUM,
      render: (f) => (f.tipo === "tienda" ? textoMix(f.x.t.margen === null ? null : f.x.t.margen * 100) : ""),
    },
    {
      clave: "cierre",
      titulo: `Cierre ${Y}`,
      className: NUM,
      render: (f) => {
        if (f.tipo === "tienda") return <CeldaEditable c={f.x.cierre} etiqueta={`Cierre ${Y} de ${f.x.t.codigo}`} editable={editable} repartida={repCierre.has(f.x.t.tienda_id)} onCambiar={(v) => onCelda("cierre", f.x.t.tienda_id, v)} />;
        if (f.tipo === "total" || f.tipo === "total_con") return <span className="font-semibold">{u(t.cierre)}</span>;
        return SIN_DATO;
      },
    },
    {
      clave: "siguiente",
      titulo: String(Y + 1),
      className: NUM,
      render: (f) => {
        if (f.tipo === "tienda")
          return f.x.cierraEnY ? SIN_DATO : <CeldaEditable c={f.x.siguiente} etiqueta={`${Y + 1} de ${f.x.t.codigo}`} editable={editable} repartida={repSiguiente.has(f.x.t.tienda_id)} onCambiar={(v) => onCelda("siguiente", f.x.t.tienda_id, v)} />;
        if (f.tipo === "apertura") return <CeldaEditable c={f.x.siguiente} etiqueta={`${Y + 1} de ${f.x.a.nombre}`} editable={editable} onCambiar={(v) => onCelda("siguiente", f.x.a.tienda_id, v)} />;
        if (f.tipo === "total") return <span className="font-semibold">{u(t.siguiente)}</span>;
        if (f.tipo === "total_con") return <span className="font-semibold">{u(t.totalSiguiente)}</span>;
        return <span className="text-tinta-suave">no suma</span>;
      },
    },
    {
      clave: "vs_cierre",
      titulo: `${String(Y + 1).slice(2)} vs ${String(Y).slice(2)}`,
      className: NUM,
      render: (f) => (f.tipo === "tienda" ? porcentaje(f.x.vsCierre) : f.tipo === "total" ? pctVar(t.siguiente, t.cierre) : ""),
    },
    {
      clave: "vs_anterior",
      titulo: `${String(Y + 1).slice(2)} vs ${String(Y - 1).slice(2)}`,
      className: NUM,
      render: (f) => (f.tipo === "tienda" ? porcentaje(f.x.vsAnterior) : f.tipo === "total" ? pctVar(t.siguiente, t.anterior) : ""),
    },
    ...(comparacion
      ? [
          {
            clave: "vigente",
            titulo: "Motor vigente",
            className: `${NUM} text-tinta-suave`,
            render: (f: Fila) => {
              if (f.tipo !== "tienda") return "";
              const c = comparacion.get(f.x.t.tienda_id);
              return c ? `${u(c.cierre)} / ${u(c.siguiente)}` : SIN_DATO;
            },
          },
        ]
      : []),
  ];

  const errores = [
    ...viva.tiendas.flatMap((x) => [
      x.cierre.error ? `${x.t.codigo} · cierre ${Y}: ${x.cierre.error}` : null,
      x.siguiente.error ? `${x.t.codigo} · ${Y + 1}: ${x.siguiente.error}` : null,
    ]),
    ...viva.aperturas.map((x) => (x.siguiente.error ? `${x.a.nombre} · ${Y + 1}: ${x.siguiente.error}` : null)),
  ].filter((e): e is string => e !== null);

  return (
    <div className="space-y-2">
      <DataTable
        etiqueta="Tabla por tienda"
        columnas={columnas}
        filas={filas}
        claveFila={claveFila}
        claseFila={(f) => (f.tipo === "total" || f.tipo === "total_con" ? "bg-neutro-suave/60" : f.tipo === "cierra" ? "text-tinta-suave" : undefined)}
        vacio="Sin tiendas en esta lámina."
      />
      {errores.length > 0 && (
        <ul className="space-y-0.5 text-xs font-medium text-alerta" role="alert">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-tinta-suave">
        * «vs {Y - 1}» del total compara el mismo periodo sin la tienda nueva. Una celda vacía vuelve a la propuesta del motor por tienda. Las aperturas no suman en tiendas actuales: total = tiendas actuales +
        aperturas.
        {hayRepartidas ? ` En gris, «${TEXTO_REPARTIDA}»: tiendas que el prototipo no ajustó y se repartieron con el motor por tienda para cuadrar con lo aprobado; «Volver a la propuesta» las devuelve al motor de hoy.` : ""}
      </p>
    </div>
  );
}

function sumaHistoria(viva: LaminaViva, i: number): number | null {
  const v = viva.tiendas.map((x) => x.t.historia[i] ?? null).filter((n): n is number => n !== null);
  return v.length === 0 ? null : v.reduce((a, b) => a + b, 0);
}
