import type { ReactNode } from "react";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Ayuda } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Punto } from "@/components/ui/punto";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import {
  claseCeldaImi,
  detalleLlegadas,
  enlaceFlujo,
  enlaceMesa,
  glifoCeldaImi,
  lecturaCeldaImi,
  mesPantalla,
  textoAvisoLinea,
  textoFactor,
  textoImi,
  tituloAbreMesa,
  tituloCeldaImi,
  unidades,
  type FilaGrilla,
} from "./vista-cobertura";

/**
 * Vista 2 de Inicio (ficha 16 §4.4; spec §6): la grilla de cobertura en UNA tabla (`DataTable` con `claseFila`; no `TablaAgrupada`, que no alinea
 * las columnas de mes entre grupos), con el encabezado y la columna Línea fijos (UX 5). En el celular desplaza dentro de su propio contenedor: la
 * página no se desborda. Presentacional: las filas ya vienen armadas por `filasGrilla`.
 */

const CLASE_FILA: Record<FilaGrilla["nivel"], string | undefined> = {
  total: "bg-neutro-suave font-semibold",
  grupo: "bg-fondo font-semibold",
  subtotal: "bg-fondo/60 font-medium",
  linea: undefined,
};

/**
 * El disparador del punto de aviso: al menos 24 × 24 px con el punto centrado (`forma="linea"` ya pone `inline-flex`, `items-center` y, en táctil,
 * 44 px de alto). Solo propiedades que el disparador del kit no fija (`min-w`, `min-h`, `justify`), para no pisar ninguna de sus utilidades.
 */
export const CLASE_PUNTO_AVISO = "-my-0.5 min-h-6 min-w-6 shrink-0 justify-center rounded-full hover:bg-neutro-suave";

const CLASE_ENLACE = "inline-flex min-h-6 items-center font-medium text-marca-oscura underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca";

export function GrillaCobertura({
  filas,
  api,
  rol,
  cifrasPlan,
  onAlternar,
  vacio,
  incluirPosibles = true,
}: {
  filas: FilaGrilla[];
  api: Pick<CoberturaApi, "meses" | "k_prima" | "parametros" | "anio" | "anio_origen" | "infantil">;
  rol: Rol;
  /** Si la respuesta trae las cifras del plan (pregunta 3): sin ellas, ni «Venta Mesa» ni los chips «Aprobada» y «×k». */
  cifrasPlan: boolean;
  /** Abre o pliega un subtotal. */
  onAlternar: (clave: string, abierto: boolean) => void;
  vacio: ReactNode;
  /** 08j §5.5: «Incluir compras sin OC» de Inicio; apagado, el enlace al Flujo lo abre también apagado (`sin_oc=0`). */
  incluirPosibles?: boolean;
}) {
  const p = api.parametros;
  const primero = api.meses[0];
  const ultimo = api.meses[api.meses.length - 1];
  const rango = primero && ultimo ? `${mesPantalla(primero)} a ${mesPantalla(ultimo)}` : "";
  const corte = mesPantalla(api.k_prima);

  const columnas: Columna<FilaGrilla>[] = [
    {
      clave: "linea",
      titulo: "Línea",
      fija: true,
      render: (f) => <CeldaLinea fila={f} api={api} rol={rol} cifrasPlan={cifrasPlan} onAlternar={onAlternar} incluirPosibles={incluirPosibles} />,
    },
    {
      clave: "stock",
      titulo: `Stock cierre ${corte}`,
      unidad: "u",
      ayuda: `Stock real de tiendas y CD al cierre de ${corte}, el último mes publicado. Las tiendas que abren después no tienen stock inicial.`,
      className: "text-right whitespace-nowrap",
      render: (f) => <span className="num">{unidades(f.stock)}</span>,
    },
    {
      clave: "llega",
      titulo: `Llega ${rango}`.trim(),
      unidad: "u",
      ayuda: "Compras por llegar en la grilla: con OC (firmes) y, con «Incluir compras sin OC», también las que aún no tienen OC. Lo que debía llegar en meses ya cerrados se cuenta en el primer mes.",
      className: "text-right whitespace-nowrap",
      render: (f) => <CeldaLlega fila={f} />,
    },
  ];
  if (cifrasPlan) {
    columnas.push({
      clave: "venta",
      titulo: "Venta Mesa",
      unidad: rango ? `u · ${rango}` : "u",
      ayuda: `Venta de la grilla según la Mesa de decisión ${api.anio}: lo aprobado o, sin decisión vigente, la propuesta del motor por tienda con sus ajustes y las tiendas que abren.`,
      className: "text-right whitespace-nowrap",
      render: (f) => <span className="num">{unidades(f.venta)}</span>,
    });
  }
  api.meses.forEach((m, i) => {
    columnas.push({
      clave: `imi-${m}`,
      titulo: `IMI ${mesPantalla(m)}`,
      encabezado: mesPantalla(m),
      unidad: "IMI",
      className: "text-right whitespace-nowrap",
      render: (f) => {
        const imi = f.imi[i] ?? null;
        const glifo = glifoCeldaImi(imi, p);
        const lectura = lecturaCeldaImi(imi, p);
        // UX 10 · A2 (decisión 497): la banda no depende solo del color. El glifo se ve (`aria-hidden`) y el nombre de la banda se lee (`sr-only`,
        // anclado por `relative` dentro del contenedor que desplaza, como `CifraImi`). Los dos con `select-none`: copiar la columna da solo la cifra.
        // QA H2: glifo a 0,6 em, interletrado −0,1 em (los dos «▼» de quiebre quedan juntos) y `-mr-1` sobre el `px-1.5` de la celda. Con 0,7 em
        // la columna de mes pasó de 94 a 106 px a 1366 px («sin venta ▲», la celda más ancha); así crece unos 4,5 px en vez de 12.
        return (
          <span className={`num relative block rounded px-1.5 py-0.5 text-center ${claseCeldaImi(imi, p)}`} title={tituloCeldaImi(m, f.end[i] ?? 0, f.avg[i] ?? 0, p.meses_promedio)}>
            {imi === null ? <span aria-hidden="true">{textoImi(imi)}</span> : textoImi(imi)}
            {glifo && (
              <span aria-hidden="true" className="-mr-1 ml-px select-none text-[0.6em] tracking-[-0.1em]">
                {glifo}
              </span>
            )}
            <span className="sr-only select-none">{imi === null ? lectura : `, ${lectura}`}</span>
          </span>
        );
      },
    });
  });

  return (
    <DataTable
      etiqueta="Cobertura de líneas por mes"
      encabezadoFijo
      columnas={columnas}
      filas={filas}
      claveFila={(f) => f.clave}
      claseFila={(f) => CLASE_FILA[f.nivel]}
      vacio={vacio}
    />
  );
}

function CeldaLlega({ fila }: { fila: FilaGrilla }) {
  const l = fila.llega;
  const total = <span className="num">{unidades(l.suma)}</span>;
  if (l.posibles <= 0 && l.vencidas_firmes <= 0 && l.vencidas_posibles <= 0) return total;
  return (
    <Ayuda titulo={`Llegadas de ${fila.titulo}`} disparador={total} forma="linea" alineacion="heredada">
      {detalleLlegadas(l)}
    </Ayuda>
  );
}

function CeldaLinea({
  fila,
  api,
  rol,
  cifrasPlan,
  onAlternar,
  incluirPosibles,
}: {
  fila: FilaGrilla;
  api: Pick<CoberturaApi, "anio" | "anio_origen" | "infantil">;
  rol: Rol;
  cifrasPlan: boolean;
  onAlternar: (clave: string, abierto: boolean) => void;
  incluirPosibles: boolean;
}) {
  const cuenta = <span className="num text-xs font-normal text-tinta-suave"> ({fila.lineas})</span>;
  if (fila.nivel === "subtotal") {
    const abierto = fila.abierto === true;
    return (
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => onAlternar(fila.clave, !abierto)}
        className="inline-flex items-start gap-1 text-left font-medium text-tinta hover:text-marca-oscura focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11"
      >
        <span aria-hidden="true">{abierto ? "▾" : "▸"}</span>
        <span>
          {fila.titulo}
          {cuenta}
        </span>
      </button>
    );
  }
  const l = fila.linea;
  if (fila.nivel !== "linea" || !l) {
    return (
      <span>
        {fila.titulo}
        {cuenta}
      </span>
    );
  }

  const flujo = enlaceFlujo(l, rol, incluirPosibles);
  const abreMesa = tituloAbreMesa(rol);
  const k = api.infantil?.k ?? null;
  const escalada = cifrasPlan && l.fuente?.siguiente === "claudio_escalado" && k !== null;
  return (
    <div className="space-y-1 pl-4">
      <div className="flex items-start gap-2">
        {l.avisos.length > 0 && (
          // WCAG 2.5.8: el punto (8 px) va dentro de un objetivo de 24 × 24 px como mínimo (44 de alto en táctil, del kit), separado del título.
          <Ayuda
            titulo={`Avisos de ${l.titulo}`}
            forma="linea"
            className={CLASE_PUNTO_AVISO}
            disparador={
              <>
                <Punto tono="alerta" />
                <span className="sr-only">Avisos de {l.titulo}</span>
              </>
            }
          >
            <ul className="list-disc space-y-1 pl-4">
              {l.avisos.map((a) => (
                <li key={a}>{textoAvisoLinea(a, api.anio)}</li>
              ))}
            </ul>
          </Ayuda>
        )}
        {abreMesa ? (
          <EnlaceFila href={enlaceMesa(l, api)} className={CLASE_ENLACE}>
            {l.titulo}
          </EnlaceFila>
        ) : (
          <EnlaceFila href={flujo.href} className={CLASE_ENLACE}>
            {l.titulo}
            <span className="sr-only">, {flujo.rotulo}</span>
          </EnlaceFila>
        )}
      </div>
      {(abreMesa || (cifrasPlan && (l.aprobada || escalada)) || flujo.excepcion) && (
        <div className="flex flex-wrap items-center gap-1 font-normal">
          {cifrasPlan && l.aprobada && <Badge tono="exito">Aprobada</Badge>}
          {escalada && k !== null && (
            <Ayuda titulo="Escalada al objetivo de Infantil" forma="linea" disparador={<Badge tono="aviso">{textoFactor(k)}</Badge>}>
              Sin decisión vigente: la propuesta del motor por tienda (con sus ajustes y aperturas) se multiplica por {textoFactor(k)} para que Infantil llegue a su objetivo.
            </Ayuda>
          )}
          {abreMesa && (
            <EnlaceFila href={flujo.href} className={`inline-flex items-center text-xs tactil:min-h-11 min-h-6 ${CLASE_ENLACE}`}>
              Llegadas<span className="sr-only">: {flujo.rotulo}</span>
            </EnlaceFila>
          )}
          {flujo.excepcion && <span className="text-xs text-tinta-suave">Las llegadas las ve su responsable.</span>}
        </div>
      )}
    </div>
  );
}
