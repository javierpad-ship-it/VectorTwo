import { vaciarCachesDireccion } from "@/lib/direccion/servicio";
import { vaciarCacheMaestros } from "@/lib/direccion/contexto";
import { vaciarCacheBloqueos } from "@/lib/direccion/cierre";
import { vaciarCacheSalud } from "@/lib/proyeccion/servicio-viva";
import { vaciarCacheVenta } from "@/lib/curvas/cache-venta";
import { vaciarCacheVentaTienda } from "@/lib/curvas/cache-venta-tienda";
import { vaciarCacheComposicion } from "@/lib/curvas/cache-composicion";
import { vaciarCachesSeguimiento } from "@/lib/seguimiento/servicio";
import { vaciarCacheGM } from "@/lib/crecimientos/cache";
import { vaciarCachesRend1 } from "@/lib/api/epoca-maestros";

/**
 * REND 1: vacía las cachés en proceso que ya existían en la 0.35.2 (salud, bloqueos, venta, composición, seguimiento, dirección, maestros) y las
 * nuevas de REND 1 (`vaciarCachesRend1`, que también deja la época en 0). Así cada medida en frío empieza sin nada guardado.
 */
export function vaciarCachesExistentes(): void {
  vaciarCachesDireccion();
  vaciarCacheMaestros();
  vaciarCacheBloqueos();
  vaciarCacheSalud();
  vaciarCacheVenta();
  vaciarCacheVentaTienda();
  vaciarCacheComposicion();
  vaciarCachesSeguimiento();
  vaciarCacheGM();
  vaciarCachesRend1();
}
