import type { ReactNode } from "react";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EmbarqueApi, IngresoEmbarqueApi, SinEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import { EstadoTarjetaBadge, ValidacionTexto } from "./insignias";
import { Icono, type IconoTarjeta } from "./iconos-tarjeta";
import { MiniLineaTiempo } from "./mini-linea-tiempo";
import {
  cifraSinEmbarque,
  colorMesEmbarque,
  filasDesgloseMarca,
  filasDesgloseMes,
  mesEntraAlStock,
  puntosMiniLinea,
  sinOcTarjeta,
  subtituloTarjeta,
  TEXTO_INSIGNIA_SIN_OC,
  TEXTO_LEYENDA_COLOR_MES,
  TEXTO_LEYENDA_SIN_OC,
  textoPorIngresar,
  textoSinEmbarque,
  type FilaDesglose,
} from "./vista-tarjetas";
import { puedeMoverOPartir } from "./vista-mover-partir";

/** Estilo de las cifras y el desglose: `tarjeta` (UX 12: recuadros tintados del color del mes, con íconos) o `simple` (el detalle). */
type VarianteIngreso = "simple" | "tarjeta";

/**
 * Las cifras grandes: «Entra al stock: mar-2027» y «Por ingresar: 12,400 u» (con «de 15,000» en gris si es parcial). En la tarjeta (UX 12)
 * cada una va en un recuadro con el tinte del mes y su ícono (calendario y cubos); el ícono y el tamaño de la cifra crecen con el ancho de la
 * tarjeta (container queries: la tarjeta es `@container`) para que a 320 px las dos quepan lado a lado. 08o: la cifra es firme + sin OC
 * emitida y debajo va «de ellas N sin OC emitida» o «todas sin OC emitida». En una tarjeta toda sin OC emitida los recuadros toman el tono
 * claro (`--mes-suave` = `--mes-claro` por `data-sin-oc="todo"`) y sus textos grises pasan a `tinta` para seguir en AA.
 */
export function CifrasIngreso({ embarque: e, variante = "simple" }: { embarque: Pick<EmbarqueApi, "periodo_llegada" | "ingreso">; variante?: VarianteIngreso }) {
  const p = textoPorIngresar(e.ingreso);
  if (variante === "tarjeta")
    return (
      <dl className="grid grid-cols-2 gap-2 @sm:gap-3">
        <CifraTarjeta icono="calendario" etiqueta="Entra al stock">
          {mesEntraAlStock(e)}
        </CifraTarjeta>
        <CifraTarjeta icono="cubos" etiqueta="Por ingresar">
          {p.cifra}
          {p.de && <span className="block text-xs font-normal text-tinta-suave group-data-[sin-oc=todo]:text-tinta">{p.de}</span>}
          {p.sinOc && (
            <span className="block text-xs font-normal text-tinta-suave group-data-[sin-oc=todo]:text-tinta" data-por-ingresar-sin-oc="">
              {p.sinOc}
            </span>
          )}
        </CifraTarjeta>
      </dl>
    );
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="min-w-0">
        <dt className="text-xs text-tinta-suave">Entra al stock</dt>
        <dd className="text-lg font-semibold leading-tight text-tinta">{mesEntraAlStock(e)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-tinta-suave">Por ingresar</dt>
        <dd className="text-lg font-semibold leading-tight num text-tinta">
          {p.cifra}
          {p.de && <span className="ml-1 text-sm font-normal text-tinta-suave">{p.de}</span>}
          {p.sinOc && (
            <span className="block text-xs font-normal text-tinta-suave" data-por-ingresar-sin-oc="">
              {p.sinOc}
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Un recuadro de cifra de la tarjeta. El ícono va dentro del `<dt>` (un `<dl>` solo admite `dt`/`dd` en sus grupos) y se ubica a la izquierda.
 * `pointer-events-none`: el recuadro es `relative` (para el ícono) y quedaría encima del `::after` del título, que hace de enlace de toda la
 * tarjeta; sin esto, el clic en la cifra no abría el detalle (QA de UX 12). No tiene nada interactivo.
 */
function CifraTarjeta({ icono, etiqueta, children }: { icono: IconoTarjeta; etiqueta: string; children: ReactNode }) {
  return (
    <div className="pointer-events-none relative min-w-0 rounded-lg bg-mes-suave px-3 py-2.5 @min-[22rem]:pl-12">
      <dt className="text-xs text-tinta-suave group-data-[sin-oc=todo]:text-tinta">
        <span className="absolute left-3 top-1/2 hidden -translate-y-1/2 text-mes @min-[22rem]:block">
          <Icono nombre={icono} className="h-6 w-6" />
        </span>
        {etiqueta}
      </dt>
      <dd className="break-words text-lg font-semibold leading-tight num text-tinta @sm:text-xl @md:text-2xl">{children}</dd>
    </div>
  );
}

/**
 * Una fila del desglose. 08o: la parte sin OC emitida («2,000 sin OC emitida», o «sin OC emitida» si toda la fila lo es) va, en la tarjeta,
 * en una pastilla con el tono claro del mes (texto en `tinta`, ≥ 10,8:1); en el detalle (`simple`, sin color de mes), como texto. QA H2: en
 * la pastilla, el paréntesis va dentro y pegado al texto («(100 sin OC emitida)»; el `px-1` quedaba entre el paréntesis y la cifra y se leía
 * como espacios) y `whitespace-nowrap` la deja en una sola pieza aunque la columna sea estrecha (salta entera a la línea siguiente).
 */
function FilaDesgloseTexto({ fila: f, claro }: { fila: FilaDesglose; claro: boolean }) {
  if (!f.sinOc) return <>{f.base + f.resto}</>;
  const texto = f.sinOc.entre ? `(${f.sinOc.texto})` : f.sinOc.texto;
  const parte = claro ? (
    <span className="whitespace-nowrap rounded bg-mes-claro px-1 text-tinta" data-parte-sin-oc="">
      {texto}
    </span>
  ) : (
    <span data-parte-sin-oc="">{texto}</span>
  );
  return (
    <>
      {f.base} {parte}
      {f.resto}
    </>
  );
}

/** Las marcas en una línea, separadas por « · ». */
function MarcasTexto({ filas, claro }: { filas: readonly FilaDesglose[]; claro: boolean }) {
  return (
    <>
      {filas.map((f, i) => (
        <span key={f.clave}>
          {i > 0 ? " · " : ""}
          <FilaDesgloseTexto fila={f} claro={claro} />
        </span>
      ))}
    </>
  );
}

/**
 * El desglose de lo pendiente por mes y por marca o agrupación. En la tarjeta (UX 12) cada bloque lleva su ícono (calendario y etiqueta) y, si
 * la tarjeta es ancha (≥ 460 px), van en dos columnas separadas por una raya; si no, apilados. 08o: cada fila da el total (firme + sin OC
 * emitida) y su parte sin OC emitida en el tono claro; ya no hay renglón aparte «+ N u sin OC emitida (no cuentan)».
 */
export function DesgloseIngreso({ ingreso, maxMarcas = 3, variante = "simple" }: { ingreso: IngresoEmbarqueApi; maxMarcas?: number; variante?: VarianteIngreso }) {
  const meses = filasDesgloseMes(ingreso);
  const marcas = filasDesgloseMarca(ingreso, maxMarcas);
  if (meses.length === 0 && marcas.length === 0) return null;
  if (variante === "tarjeta") {
    const dos = meses.length > 0 && marcas.length > 0;
    return (
      <div className="space-y-2 text-xs">
        {(meses.length > 0 || marcas.length > 0) && (
          <div className={`grid gap-2.5 ${dos ? "@min-[460px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[460px]:gap-0 @min-[460px]:divide-x @min-[460px]:divide-borde" : ""}`} data-desglose="">
            {meses.length > 0 && (
              <div className={`flex min-w-0 gap-2 ${dos ? "@min-[460px]:pr-4" : ""}`}>
                <Icono nombre="calendario" className="mt-0.5 h-4 w-4 shrink-0 text-mes" />
                <div className="min-w-0">
                  <p className="text-tinta-suave">Por mes</p>
                  <ul className="num text-sm font-medium text-tinta">
                    {meses.map((m) => (
                      <li key={m.clave} className="break-words">
                        <FilaDesgloseTexto fila={m} claro />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {marcas.length > 0 && (
              <div className={`flex min-w-0 gap-2 ${dos ? "@min-[460px]:pl-4" : ""}`}>
                <Icono nombre="etiqueta" className="mt-0.5 h-4 w-4 shrink-0 text-mes" />
                <div className="min-w-0">
                  <p className="text-tinta-suave">Por marca o agrupación</p>
                  <p className="break-words num text-sm text-tinta">
                    <MarcasTexto filas={marcas} claro />
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-1.5 text-xs">
      {meses.length > 0 && (
        <div>
          <p className="text-tinta-suave">Por mes</p>
          <ul className="num text-tinta">
            {meses.map((m) => (
              <li key={m.clave} className="break-words">
                <FilaDesgloseTexto fila={m} claro={false} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {marcas.length > 0 && (
        <div>
          <p className="text-tinta-suave">Por marca o agrupación</p>
          <p className="break-words num text-tinta">
            <MarcasTexto filas={marcas} claro={false} />
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * UX 12: la línea sobre la rejilla de tarjetas. El color solo acompaña (el mes está escrito en «Entra al stock»); la muestra de los cinco
 * colores es decorativa. 08o (pedido de Javier): suma la muestra de los cinco tonos claros y «Tono claro = sin OC emitida.» (`sinOc`).
 */
export function LeyendaColorMes({ texto = TEXTO_LEYENDA_COLOR_MES, sinOc = true }: { texto?: string; sinOc?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tinta-suave" data-leyenda-color-mes="">
      <span aria-hidden="true" className="inline-flex gap-0.5">
        {MUESTRA_COLORES.map((c) => (
          <span key={c} className={`h-2.5 w-2.5 rounded-sm ${c}`} />
        ))}
      </span>
      {texto}
      {sinOc && (
        <span className="inline-flex items-center gap-2" data-leyenda-sin-oc="">
          <span aria-hidden="true" className="inline-flex gap-0.5">
            {MUESTRA_CLAROS.map((c) => (
              <span key={c} className={`h-2.5 w-2.5 rounded-sm ${c}`} />
            ))}
          </span>
          {TEXTO_LEYENDA_SIN_OC}
        </span>
      )}
    </p>
  );
}

const MUESTRA_COLORES = ["bg-mes-1", "bg-mes-2", "bg-mes-3", "bg-mes-4", "bg-mes-5"] as const;
const MUESTRA_CLAROS = ["bg-mes-1-claro", "bg-mes-2-claro", "bg-mes-3-claro", "bg-mes-4-claro", "bg-mes-5-claro"] as const;

/**
 * Tarjeta de un embarque (ficha 08f §5.1; UX 12): arriba una banda del color del mes en que entra al stock (`colorMesEmbarque`, gris si está
 * cancelado o no tiene mes) con el ícono de caja y el código y nombre en blanco; debajo, la única insignia, el subtítulo con OCs, proveedores
 * y viaje, las cifras grandes en recuadros tintados, el desglose por mes y por marca, la mini línea de tiempo en el color del mes y, al pie,
 * el estado de la validación en un recuadro gris. El color nunca va solo: el mes está escrito en «Entra al stock» (y la lista lo explica
 * con `LeyendaColorMes`). Toda la tarjeta lleva al detalle (`?embarque=id`): el título es el enlace y su `::after` cubre la tarjeta (no se
 * anidan enlaces). Se valida y se edita en el detalle; el único botón es «Mover o partir…» (08m §4.1, con `onMoverOPartir`), encima del enlace
 * de la tarjeta (`relative z-10`), fuera del `<a>`. 08e: con `hrefVencido`, la insignia «Ingreso vencido» es un
 * enlace propio a la pestaña «Por cerrar» (encima del enlace de la tarjeta). La tarjeta es `@container`: el desglose y las cifras se
 * acomodan a su ancho, no al de la pantalla. 08o (pedido de Javier): `data-sin-oc` = `todo` si todo lo pendiente es sin OC emitida (banda y
 * recuadros en el tono claro del mes, título en tinta, e insignia «Sin OC emitida» junto a la del estado) o `parte` si es mixta (color normal;
 * la parte sin OC emitida, en claro en «Por mes» y «Por marca»).
 */
export function TarjetaEmbarque({
  embarque: e,
  href,
  hoy,
  hrefVencido = null,
  pie = null,
  onMoverOPartir = null,
}: {
  embarque: EmbarqueApi;
  href: string;
  hoy: string;
  hrefVencido?: string | null;
  /** 08e («Por cerrar»): un pie propio con acciones, debajo de la validación y por encima del enlace de la tarjeta. */
  pie?: ReactNode;
  /**
   * 08m: abre el selector «Mover o partir…». El botón sale solo si el embarque tiene algo por ingresar o en borrador y su estado lo permite
   * (`puedeMoverOPartir`); `null` = sin botón (quien no puede, o «Por cerrar»).
   */
  onMoverOPartir?: (() => void) | null;
}) {
  const cancelado = e.estado === "cancelado";
  const vencidoEnlazado = hrefVencido !== null && e.ingreso.estado === "ingreso_vencido";
  const color = colorMesEmbarque(e);
  const sinOc = cancelado ? "nada" : sinOcTarjeta(e.ingreso);
  const conMover = onMoverOPartir !== null && puedeMoverOPartir(e);
  return (
    <div
      className="@container group relative block h-full min-w-0 rounded-lg border border-borde bg-superficie shadow-sm transition-[border-color,box-shadow] focus-within:border-mes focus-within:ring-2 focus-within:ring-mes focus-within:ring-offset-2 focus-within:ring-offset-fondo hover:border-mes hover:shadow-md"
      data-embarque={e.codigo}
      data-color-mes={color}
      data-sin-oc={sinOc === "nada" ? undefined : sinOc}
    >
      <article className="flex h-full min-w-0 flex-col">
        <header className="-mx-px -mt-px flex min-w-0 items-center gap-2.5 rounded-t-lg bg-mes-banda px-4 py-2.5 text-mes-tinta" data-banda-mes="">
          <Icono nombre="caja" className="h-5 w-5 shrink-0" />
          <h3 className={`min-w-0 break-words text-sm font-semibold @sm:text-base ${cancelado ? "line-through" : ""}`}>
            <EnlaceFila
              href={href}
              className="rounded-sm decoration-2 underline-offset-2 after:absolute after:inset-0 after:rounded-lg after:content-[''] group-hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mes-tinta"
            >
              {e.codigo} · {e.nombre}
            </EnlaceFila>
          </h3>
        </header>
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
          <div className="-mb-1 flex min-w-0 flex-wrap items-center gap-2">
            {vencidoEnlazado && hrefVencido ? (
              <EnlaceFila href={hrefVencido} className="relative z-10 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca" title="Ver en «Por cerrar»: cerrar o reprogramar lo vencido" data-enlace-por-cerrar="">
                <EstadoTarjetaBadge ingreso={e.ingreso} />
                <span className="sr-only"> · cerrar o reprogramar en «Por cerrar»</span>
              </EnlaceFila>
            ) : (
              <EstadoTarjetaBadge ingreso={e.ingreso} />
            )}
            {sinOc === "todo" && (
              <span data-insignia-sin-oc="">
                <Badge tono="mes-claro">{TEXTO_INSIGNIA_SIN_OC}</Badge>
              </span>
            )}
          </div>
          <p className="break-words text-xs text-tinta-suave">{subtituloTarjeta(e).join(" · ")}</p>
          <CifrasIngreso embarque={e} variante="tarjeta" />
          <DesgloseIngreso ingreso={e.ingreso} variante="tarjeta" />
          <MiniLineaTiempo puntos={puntosMiniLinea(e, hoy)} />
          <footer className="mt-auto flex min-w-0 flex-wrap items-center gap-2 rounded-md bg-neutro-suave px-3 py-2">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <Icono nombre="info" className="h-4 w-4 shrink-0 text-tinta-suave" />
              <ValidacionTexto validacion={e.validacion} cancelado={cancelado} />
            </span>
            {conMover && (
              <Button tamano="sm" variante="secundario" className="relative z-10 ml-auto shrink-0" onClick={() => onMoverOPartir?.()} aria-label={`Mover o partir el embarque ${e.codigo}`} data-mover-o-partir="">
                Mover o partir…
              </Button>
            )}
          </footer>
          {pie && <div className="relative z-10 -mx-4 -mb-4 rounded-b-lg border-t border-borde bg-fondo/60 px-4 py-3">{pie}</div>}
        </div>
      </article>
    </div>
  );
}

/**
 * Tarjeta «Sin embarque» (ficha 08f §5.1): lo confirmado que todavía no está en ningún embarque, con su insignia «Sin agrupar». No se valida
 * (no es un contenedor): lleva a la pestaña «Sin agrupador», que ya asigna (el título es el enlace y cubre la tarjeta). 08e: si algo está
 * vencido, una línea enlaza a «Por cerrar» (`porCerrar`).
 */
export function TarjetaSinEmbarque({
  sinEmbarque,
  href,
  mes = null,
  porCerrar = null,
}: {
  sinEmbarque: SinEmbarqueApi;
  href: string;
  /** Mes de ingreso elegido: la cifra grande pasa a ser la de ese mes. */
  mes?: string | null;
  /** 08e: «1 compra con ingreso vencido · Por cerrar» (`null` = ninguna compra sin embarque vencida). */
  porCerrar?: { texto: string; href: string } | null;
}) {
  return (
    <div className="group relative block min-w-0 rounded-lg border border-dashed border-borde bg-superficie transition-[border-color,box-shadow] hover:border-tinta-suave focus-within:border-tinta-suave focus-within:ring-2 focus-within:ring-tinta-suave focus-within:ring-offset-2 focus-within:ring-offset-fondo hover:shadow-md" data-sin-embarque="">
      <article className="flex min-w-0 flex-col">
        {/* UX 12: el mismo encabezado que las tarjetas de embarque, pero neutro: sin banda de color (no tiene mes propio) y con el borde punteado. */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-borde px-4 py-2.5">
          <h3 className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-tinta">
            <Icono nombre="caja" className="h-5 w-5 shrink-0 text-tinta-suave" />
            <EnlaceFila href={href} className="rounded-sm decoration-2 underline-offset-2 after:absolute after:inset-0 after:rounded-lg after:content-[''] group-hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
              Sin embarque
            </EnlaceFila>
          </h3>
          <Badge tono="neutro">Sin agrupar</Badge>
        </header>
        <div className="flex min-w-0 flex-col gap-2 p-4">
          <p className="text-lg font-semibold leading-tight num text-tinta">{cifraSinEmbarque(sinEmbarque, mes)}</p>
          <p className="break-words text-xs text-tinta-suave num">{textoSinEmbarque(sinEmbarque)}</p>
          {porCerrar && (
            <EnlaceFila href={porCerrar.href} className="relative z-10 self-start text-xs font-medium text-alerta underline underline-offset-2" data-enlace-por-cerrar="">
              {porCerrar.texto}
            </EnlaceFila>
          )}
          <p className="text-xs font-medium text-marca-oscura">Asignar en «Sin agrupador» →</p>
        </div>
      </article>
    </div>
  );
}
