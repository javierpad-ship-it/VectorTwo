import { ETIQUETA_ROL, esRestringidoEnCompras, type Rol } from "@/lib/auth/roles";
import { nombreVisible } from "@/lib/responsables/pantalla";

/**
 * Texto de un perfil en los selectores de responsable de la matriz (00b §4.4, decisión 279): el comprador va solo con su nombre; quien
 * puede tener GM sin ser comprador (el gerente de compras) lleva su rol al lado: «MARÍA PÉREZ · gerente de compras».
 */
export function etiquetaAsignableGm(a: { nombre: string | null; email: string; rol: Rol }): string {
  const nombre = nombreVisible(a);
  return esRestringidoEnCompras(a.rol) ? nombre : `${nombre} · ${ETIQUETA_ROL[a.rol].toLocaleLowerCase("es")}`;
}
