import { Suspense } from "react";
import { perfilActual } from "@/lib/auth/guard";
import { ETIQUETA_ROL, puedeEditarMaestros } from "@/lib/auth/roles";
import { puedeVerRuta } from "@/lib/nav";
import { SaludVivaInicio } from "@/components/proyeccion/salud-inicio";
import { FranjaPendientes } from "@/components/inicio/franja-pendientes";
import { Cobertura, CoberturaCargando } from "@/components/inicio/cobertura";
import { CabeceraInicio } from "@/components/inicio/cabecera-inicio";
import { CoberturaInicioProvider } from "@/components/inicio/cobertura-inicio";
import { LineaDescuadre } from "@/components/inicio/linea-descuadre";

/**
 * Inicio (M16, ficha 16 §4.2, decisión 299), en este orden: cabecera, salud de la viva (estado, no pendiente), franja «Pendientes» (se pinta en el
 * servidor y no espera al tablero) y la cobertura de líneas (cliente, con su esqueleto). El estado de los módulos pasó a «Acerca de Vector2»
 * (`/acerca`), enlazado desde la versión al pie del menú.
 *
 * UX 8 (§3.1): la cabecera saluda con la frase del día elegida aquí, en el servidor (solo el nombre de pila), con «Entraste como …» en letra
 * chica, y debajo la línea de descuadre. `CoberturaInicioProvider` hace la única lectura de `/api/cobertura` para esa línea y para la sección.
 */
export default async function InicioPage() {
  const r = await perfilActual();
  const ok = r.estado === "ok";

  return (
    <CoberturaInicioProvider activo={ok}>
      <div className="space-y-6">
        <div>
          <CabeceraInicio
            nombre={ok ? r.perfil.nombre : null}
            perfilId={ok ? r.perfil.id : ""}
            ahora={new Date()}
            rol={ok ? ETIQUETA_ROL[r.rol] : null}
          />
          {r.estado === "ok" && <LineaDescuadre rol={r.rol} />}
        </div>

        {/* 07k (§4.6): la salud de la proyección viva, solo para quien planifica (admin, planner y gerente); el comprador no ve el detalle (113).
            E3: con la barra «Año nuevo»; «Abrir» solo para quien pasa requirePlanner (la ruta del cambio de año). */}
        {r.estado === "ok" && puedeVerRuta(r.rol, "/planificacion/proyeccion") && <SaludVivaInicio puedeAbrirAnio={puedeEditarMaestros(r.rol)} />}

        {r.estado === "ok" && <FranjaPendientes rol={r.rol} />}

        {/* M16 (§4.3 y §4.4): los filtros de la grilla viven en la URL de Inicio (`useSearchParams` pide `Suspense`). */}
        {r.estado === "ok" && (
          <Suspense fallback={<CoberturaCargando />}>
            <Cobertura rol={r.rol} />
          </Suspense>
        )}
      </div>
    </CoberturaInicioProvider>
  );
}
