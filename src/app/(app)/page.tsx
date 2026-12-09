import { EnlaceFila } from "@/components/ui/enlace-fila";
import { perfilActual } from "@/lib/auth/guard";
import { ETIQUETA_ROL, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { puedeVerRuta } from "@/lib/nav";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AvisoSeguimiento } from "@/components/seguimiento/aviso-seguimiento";
import { AccesoMesa } from "@/components/mesa/aviso-mesa";
import { SaludVivaInicio } from "@/components/proyeccion/salud-inicio";
import { AvisoLlegadasVencidas } from "@/components/compras/aviso-llegadas";
import { AvisoAprobaciones } from "@/components/compras/aviso-aprobaciones";
import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";

type Modulo = {
  id: string;
  nombre: string;
  detalle: string;
  estado: "listo" | "parcial" | "pendiente";
  /** Texto del badge cuando no basta "Listo" / "Pendiente" (p. ej. "Paso 1 listo"). */
  etiqueta?: string;
  /** Pantalla principal del módulo; se enlaza si el rol puede verla. */
  href?: string;
};

const MODULOS: Modulo[] = [
  { id: "M0", nombre: "Cimientos", detalle: "Login, roles y administración de usuarios.", estado: "listo" },
  { id: "M1", nombre: "Árbol de producto", detalle: "Género · Mundo · Línea · Equivalencia · Agrupación talla.", estado: "listo", href: "/maestros/arbol" },
  {
    id: "M1b",
    nombre: "Responsables género-mundo",
    detalle: "Qué comprador responde por cada género × mundo; sirve para filtrar lo que le toca a cada uno.",
    estado: "listo",
    href: "/maestros/responsables",
  },
  { id: "M2", nombre: "Marcas y agrupaciones", detalle: "Agrupaciones de marca administrables y marcas con tratamiento especial.", estado: "listo", href: "/maestros/marcas" },
  {
    id: "M3",
    nombre: "Agrupaciones de estacionalidad",
    detalle: "Qué equivalencias comparten curva: catálogo, asignación y reporte de faltantes.",
    estado: "listo",
    href: "/maestros/estacionalidad",
  },
  {
    id: "M4",
    nombre: "Tiendas y aperturas",
    detalle: "Tiendas y CD con fechas de apertura y cierre; el estado se calcula solo.",
    estado: "listo",
    href: "/maestros/tiendas",
  },
];

const MODULOS_FASE_2: Modulo[] = [
  {
    id: "M5",
    nombre: "Carga de venta, costo y stock",
    detalle: "Histórico mensual de QlikView con reporte previo, conciliación y reemplazo mes a mes.",
    estado: "listo",
    href: "/planificacion/venta-stock",
  },
  {
    id: "M6",
    nombre: "Curvas de estacionalidad",
    detalle: "Curva mensual de cada agrupación de estacionalidad, una por una: curva aprobada, años y propuesta del sistema en el mismo gráfico; periodos atípicos (El Niño) y años Niño.",
    estado: "parcial",
    etiqueta: "En validación",
    href: "/planificacion/curvas-estacionalidad",
  },
];

function ListaModulos({ modulos, rol }: { modulos: Modulo[]; rol: Rol | null }) {
  return (
    <ul className="divide-y divide-borde">
      {modulos.map((m) => {
        const enlazable = m.estado !== "pendiente" && m.href && rol !== null && puedeVerRuta(rol, m.href);
        return (
          <li key={m.id} className="flex items-center gap-4 py-3">
            <span className="w-10 font-mono text-xs text-tinta-suave">{m.id}</span>
            <div className="flex-1">
              <div className="text-sm font-medium">
                {enlazable && m.href ? (
                  <EnlaceFila href={m.href} className="text-marca-oscura underline-offset-2 hover:underline">
                    {m.nombre}
                  </EnlaceFila>
                ) : (
                  m.nombre
                )}
              </div>
              <div className="text-xs text-tinta-suave">{m.detalle}</div>
            </div>
            <Badge tono={m.estado === "listo" ? "exito" : m.estado === "parcial" ? "marca" : "neutro"}>
              {m.etiqueta ?? (m.estado === "listo" ? "Listo" : "Pendiente")}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

export default async function InicioPage() {
  const r = await perfilActual();
  const nombre = r.estado === "ok" ? r.perfil.nombre || r.perfil.email : "";
  const rol = r.estado === "ok" ? ETIQUETA_ROL[r.rol] : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Hola, {nombre}</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Entraste como <strong>{rol}</strong>. Vector2 se está construyendo módulo por módulo; este es el estado de los módulos.
        </p>
      </div>

      {/* 07k (§4.6): la salud de la proyección viva, solo para quien planifica (admin, planner y gerente); el comprador no ve el detalle (113).
          E3: con la barra «Año nuevo»; «Abrir» solo para quien pasa requirePlanner (la ruta del cambio de año). */}
      {r.estado === "ok" && puedeVerRuta(r.rol, "/planificacion/proyeccion") && <SaludVivaInicio puedeAbrirAnio={puedeEditarMaestros(r.rol)} />}
      {/* 08h (§4.3): compras que esperan mi aprobación como JPA o SA y, para quien emite, las que esperan su OC. Sin pendientes no pinta nada. */}
      {r.estado === "ok" && <AvisoAprobaciones />}

      {/* 07i (§4.3): desvíos del plan sin revisar en el seguimiento mensual, solo para quien puede abrirlo (admin y planner). */}
      {r.estado === "ok" && puedeVerRuta(r.rol, "/planificacion/seguimiento") && <AvisoSeguimiento />}

      {/* 07j E2 (§4.8): «Mesa de decisión: n pendientes», solo para admin y planner y sin ruido con 0 pendientes. */}
      {r.estado === "ok" && puedeVerRuta(r.rol, "/planificacion/mesa") && <AccesoMesa />}

      {/* 08e (§5.1): «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar», solo para admin y planner y sin ruido con 0. */}
      {r.estado === "ok" && puedeCerrarLlegadas(r.rol) && <AvisoLlegadasVencidas />}

      <Card titulo="Fase 1 · Cimientos y maestros">
        <ListaModulos modulos={MODULOS} rol={r.estado === "ok" ? r.rol : null} />
      </Card>

      {r.estado === "ok" && puedeVerRuta(r.rol, "/planificacion/venta-stock") && (
        <Card titulo="Fase 2 · Datos de venta y planificación">
          <ListaModulos modulos={MODULOS_FASE_2} rol={r.rol} />
        </Card>
      )}
    </div>
  );
}
