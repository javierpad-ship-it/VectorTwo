"use client";

import { useState } from "react";
import Link from "next/link";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { Alert } from "@/components/ui/alert";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import type { FilaFlujoDetalleApi, ParametrosFlujoApi, SubflujoApi } from "@/lib/flujo/tipos-api";
import { urlLlegadas, useLlegadas } from "@/lib/flujo/use-flujo";
import { mesCorto, mesLargo, porcentaje, unidades, unidadesU } from "./formato";
import { columnasDesdeK, columnasDetalle, filasMatrizDetalle, filasMatrizResto, filasMatrizSubflujo, OPCIONES_HISTORIA, type MesesHistoria } from "./matriz";
import type { FuenteCompras } from "@/lib/proyeccion/viva-reglas";
import { SellosProyeccion } from "./lista-filas";
import { CifraImi, SelloSenal } from "./senal";
import { TablaLlegadas, type DatosLlegadas } from "./tabla-llegadas";
import { TablaMatriz } from "./tabla-matriz";
import { TEXTO_AVISO_FILA } from "./vista-flujo";
import { INCLUIR_VACIO, listaIncluir, TEXTO_FILA_DE_OTRO, textoCabeceraFila, type IncluirVista } from "./vista-llegadas";

/**
 * Flujo mes a mes de UNA fila (ficha 08 §4.3): la tabla con la historia, el mes publicado y el horizonte (con la fila gris de llegadas
 * posibles, 08h); las llegadas de la fila con su estado y su cuadre (08h §4.5); y, cuando hay una regla de intercompany, el subflujo de cada marca con su rango propio, su reposición directa y
 * el % directo observado frente al de la regla, más el resto de la fila. En la fila completa la reposición directa suma al stock
 * (§0.9): por eso su stock baja la demanda menos esa reposición, no la demanda entera. Ficha 08i: con `hrefComprar`, «Comprar» en la cabecera,
 * a la izquierda del sello (abre «Nueva compra» con el contexto de esta fila).
 */
export function DetalleFila({
  detalle,
  parametros,
  historia,
  onHistoria,
  hrefLlegadasGml,
  fotoReferencia = null,
  fuente = null,
  hrefComprar,
  tonoComprar = "secundario",
}: {
  /** 08i: el enlace de «Comprar» (`hrefComprar` de `vista-hueco-compra`, armado por el panel, que tiene el rol); sin él, no hay botón. */
  hrefComprar?: string;
  tonoComprar?: "primario" | "secundario";
  detalle: FilaFlujoDetalleApi;
  /** 07k §4.4: de dónde sale la demanda; «Sin decidir» solo con la viva o su foto. */
  fuente?: FuenteCompras | null;
  /** 07k §4.4: la foto de referencia de la proyección (de `datos.proyeccion` de la lista), para la ayuda de «Cambió ±N u». */
  fotoReferencia?: { periodo: string } | null;
  parametros: Pick<ParametrosFlujoApi, "imi_min" | "imi_max">;
  historia: MesesHistoria;
  onHistoria: (n: MesesHistoria) => void;
  /** «Ver las llegadas del GML»: la lista con la sección de llegadas de su GML abierta (08h §4.5). */
  hrefLlegadasGml?: string;
}) {
  const ctx = { imiMin: parametros.imi_min, imiMax: parametros.imi_max };
  const columnas = columnasDetalle(detalle, historia);
  const filas = filasMatrizDetalle(detalle, columnas, ctx);
  const kPrima = detalle.meses[0]?.periodo ?? "";
  const columnasK = columnasDesdeK(detalle.meses);
  const opciones: ChipItem<string>[] = OPCIONES_HISTORIA.map((n) => ({ id: String(n), label: n === 1 ? "Sin historia" : `${n} meses` }));
  const ruta = `${detalle.genero} · ${detalle.mundo} · ${detalle.linea}${detalle.equivalencia ? ` › ${detalle.equivalencia}` : ""}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {ruta} <span className="text-tinta-suave">×</span> {detalle.agrupacion_marca}
          </h2>
          <p className="mt-0.5 text-sm text-tinta-suave">
            Stock a {mesLargo(kPrima)}: cadena {unidades(detalle.stock_k.total)} (CD {unidades(detalle.stock_k.cd)} · tiendas {unidades(detalle.stock_k.tiendas)}) · intercompany:{" "}
            {detalle.subflujos.length > 0 ? detalle.subflujos.map((s) => s.marca).join(", ") : "—"}
            {detalle.responsable ? ` · responsable: ${detalle.responsable.nombre}` : ""}
          </p>
          {/* 07k §3.3 y §4.4: los mismos sellos que la fila en la lista («Cambió ±N u» y «Sin decidir»), sin enlaces. */}
          <SellosProyeccion fila={{ fila: detalle }} fotoReferencia={fotoReferencia} fuente={fuente} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hrefComprar && (
            <EnlaceBoton href={hrefComprar} variante={tonoComprar} tamano="sm" aria-label={`Comprar para ${ruta}, ${detalle.agrupacion_marca}`}>
              Comprar
            </EnlaceBoton>
          )}
          <SelloSenal senal={detalle.resumen.senal} conAyuda />
        </div>
      </div>

      {detalle.avisos.length > 0 && (
        <Alert tono="info">
          <ul className="list-disc space-y-1 pl-4">
            {detalle.avisos.map((a) => (
              <li key={a}>{TEXTO_AVISO_FILA[a]}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
        <span>Historia:</span>
        <Chips etiqueta="Meses de historia" items={opciones} activo={String(historia)} onCambiar={(id) => onHistoria(Number(id) as MesesHistoria)} />
      </div>

      <TablaMatriz columnas={columnas} filas={filas} titulo={`Flujo mensual de ${ruta} × ${detalle.agrupacion_marca}`} />

      {detalle.avisos.includes("posible_doble_conteo") && (
        <p className="text-xs text-alerta">
          ⚠ El stock y el IMI de los meses siguientes pueden estar inflados: {unidadesU(detalle.resumen.posible_doble_conteo)} por confirmar. Revisa la pestaña Conciliación y confirma su ingreso.
        </p>
      )}
      {detalle.avisos.includes("sin_curva") && (
        <p className="text-xs text-tinta-suave">Esta fila no tiene curva de estacionalidad: se muestra el stock sin venta y sin IMI, y queda fuera del IMI total.</p>
      )}

      <LlegadasDeFila detalle={detalle} hrefLlegadasGml={hrefLlegadasGml} />

      {detalle.subflujos.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Subflujo intercompany</h3>
          {detalle.subflujos.map((s) => (
            <BloqueSubflujo key={s.regla_id} s={s} columnas={columnasK} />
          ))}
          {detalle.resto && (
            <details className="rounded-lg border border-borde bg-superficie">
              <summary className="cursor-pointer px-4 py-2 text-sm font-medium">Resto de la fila (rango {parametros.imi_min}–{parametros.imi_max})</summary>
              <div className="px-4 pb-4">
                <TablaMatriz columnas={columnasK} filas={filasMatrizResto(detalle.resto.meses, columnasK, ctx)} titulo="Resto de la fila" />
              </div>
            </details>
          )}
          <p className="text-xs text-tinta-suave">
            Fila completa: el stock es el del resto más el de cada marca (con su reposición directa), y el saldo y el exceso se suman por componente, cada uno con su rango. Por eso el stock
            de la fila baja la demanda menos la reposición directa, no la demanda entera.
          </p>
        </section>
      )}
    </div>
  );
}

function BloqueSubflujo({ s, columnas }: { s: SubflujoApi; columnas: ReturnType<typeof columnasDesdeK> }) {
  const filas = filasMatrizSubflujo(s, columnas);
  const obs = s.pct_directo_observado;
  const obs12 = s.pct_directo_observado_12m;
  return (
    <details open className="rounded-lg border border-borde bg-superficie">
      <summary className="cursor-pointer px-4 py-2 text-sm font-medium">
        {s.marca} · rango {s.imi_min}–{s.imi_max} · {porcentaje(s.pct_directo)} directo · <span className="text-tinta-suave">{s.resumen.imi_k === null ? "sin IMI" : <>IMI <CifraImi valor={s.resumen.imi_k} min={s.imi_min} max={s.imi_max} /></>}</span>{" "}
        {/* UX 7 (§3.4.1, regla C): dentro de un `<summary>` el sello conserva su `title`; un botón de `Ayuda` no va dentro del control que abre el `<details>`. */}
        <SelloSenal senal={s.resumen.senal} />
      </summary>
      <div className="space-y-2 px-4 pb-4">
        <p className="text-xs text-tinta-suave">
          Directo observado: {obs ? `${porcentaje(obs.valor)} de la venta en ${mesLargo(obs.periodo)}` : "sin dato del último mes"}
          {obs12 ? ` · ${porcentaje(obs12.valor)} en los doce meses (${mesCorto(obs12.desde)} a ${mesCorto(obs12.hasta)})` : ""} · regla: {porcentaje(s.pct_directo)}. Es una referencia: se infla si no se registran
          las compras al CD de esta marca y no cambia la regla.
        </p>
        <TablaMatriz columnas={columnas} filas={filas} titulo={`Subflujo de ${s.marca}`} />
      </div>
    </details>
  );
}

/**
 * «Llegadas de esta fila» (ficha 08h §4.5): la misma tabla que la del grupo, para esta sola fila, con su cuadre contra «En camino» y «Por
 * confirmar» de la fila y la opción de agrupar por estado. Lo de por defecto viene en el detalle; las canceladas y las recibidas de meses ya
 * publicados se piden a `GET /api/flujo/llegadas` con la fila al encender su chip. Un comprador en una fila que no es de sus GM no las ve
 * (decisión 297): lo dice y la matriz se sigue viendo.
 */
function LlegadasDeFila({ detalle, hrefLlegadasGml }: { detalle: FilaFlujoDetalleApi; hrefLlegadasGml?: string }) {
  const [incluir, setIncluir] = useState<IncluirVista>(INCLUIR_VACIO);
  const pide = listaIncluir(incluir);
  const fila = { gml_id: detalle.gml_id, equivalencia_id: detalle.equivalencia_id, agrupacion_marca_id: detalle.agrupacion_marca_id };
  const lectura = useLlegadas(pide.length > 0 && !detalle.llegadas_ocultas ? urlLlegadas({ fila, incluir: pide }) : null);
  const base: DatosLlegadas = { llegadas: detalle.llegadas ?? [], totales: detalle.llegadas_totales, cuadre: detalle.llegadas_cuadre };
  const datos: DatosLlegadas = pide.length > 0 && lectura.datos ? lectura.datos : base;

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Llegadas de esta fila</h3>
        {hrefLlegadasGml && (
          <Link href={hrefLlegadasGml} className="text-sm font-medium text-marca-oscura underline-offset-2 hover:underline">
            Ver las llegadas del GML
          </Link>
        )}
      </div>
      {detalle.llegadas_ocultas ? (
        <p className="text-sm text-tinta-suave">{TEXTO_FILA_DE_OTRO}.</p>
      ) : detalle.llegadas_totales ? (
        <>
          <p className="text-sm text-tinta">{textoCabeceraFila(detalle.llegadas_totales)}</p>
          {lectura.error && <Alert onCerrar={() => lectura.setError(null)}>{lectura.error}</Alert>}
          <TablaLlegadas datos={datos} contexto="fila" incluir={incluir} onIncluir={setIncluir} cargando={pide.length > 0 && lectura.cargando} agrupable etiqueta="Llegadas de esta fila" />
        </>
      ) : (
        <p className="text-sm text-tinta-suave">Ninguna compra espera llegadas en esta fila.</p>
      )}
    </section>
  );
}
