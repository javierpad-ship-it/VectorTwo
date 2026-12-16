import type { Rol } from "@/lib/auth/roles";
import { puedeVerRuta } from "@/lib/nav";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { AvisoSeguimiento } from "@/components/seguimiento/aviso-seguimiento";
import { AccesoMesa } from "@/components/mesa/aviso-mesa";
import { AvisoLlegadasVencidas } from "@/components/compras/aviso-llegadas";
import { AvisoAprobaciones } from "@/components/compras/aviso-aprobaciones";
import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";

/** Destino de «Nueva compra» (ficha 08g: `?nueva=1` abre la captura manual en el Registro; los cuatro roles). */
export const ENLACE_NUEVA_COMPRA = "/compras/registro?nueva=1";

/**
 * Franja «Pendientes» de Inicio (M16, ficha 16 §4.2 punto 3; informe de UX, M1). Componente de SERVIDOR: se pinta sin esperar al tablero de
 * cobertura. Los cuatro avisos que Inicio ya tenía van con sus MISMAS condiciones de rol (cada uno lee lo suyo y, sin nada pendiente, no ocupa
 * lugar), en una columna compacta. La salud de la viva no va aquí: es estado, no un pendiente, y va arriba en `page.tsx`.
 *
 * UX 10 · M10 (decisión 502): «Nueva compra» es una acción de la sección, no un pendiente: va a la derecha del título, para los cuatro roles. Al
 * final, «Sin pendientes», que se ve **solo** cuando las lecturas terminaron bien y todas dieron cero: se oculta con CSS (`:has()`) si algún
 * aviso muestra algo (`data-pendiente`) o sigue cargando o falló sin decirlo (`data-pendiente-estado`). El grupo lleva nombre
 * (`group/pendientes`): un `group` sin nombre miraría cualquier ancestro con esa clase.
 */
export function FranjaPendientes({ rol }: { rol: Rol }) {
  return (
    <section aria-labelledby="titulo-pendientes" className="group/pendientes space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="titulo-pendientes" className="text-sm font-semibold text-tinta">
          Pendientes
        </h2>
        <EnlaceBoton href={ENLACE_NUEVA_COMPRA} variante="secundario" tamano="sm">
          Nueva compra
        </EnlaceBoton>
      </div>
      {/* 08h (§4.3): compras que esperan mi aprobación como JPA o SA y, para quien emite, las que esperan su OC. Todos los roles. */}
      <AvisoAprobaciones />

      {/* 07i (§4.3): desvíos del plan sin revisar en el seguimiento mensual, solo para quien puede abrirlo. */}
      {puedeVerRuta(rol, "/planificacion/seguimiento") && <AvisoSeguimiento />}

      {/* 07j E2 (§4.8): «Mesa de decisión: n pendientes», solo para quien puede abrir la mesa y sin ruido con 0 pendientes. */}
      {puedeVerRuta(rol, "/planificacion/mesa") && <AccesoMesa />}

      {/* 08e (§5.1): paquetes con fecha de llegada previa al periodo actual sin confirmar, solo para quien puede cerrarlos y sin ruido con 0. */}
      {puedeCerrarLlegadas(rol) && <AvisoLlegadasVencidas />}

      <p className="text-sm text-tinta-suave group-has-[[data-pendiente]]/pendientes:hidden group-has-[[data-pendiente-estado]]/pendientes:hidden">Sin pendientes</p>
    </section>
  );
}
