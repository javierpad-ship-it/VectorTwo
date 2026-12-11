"use client";

import { Ayuda } from "@/components/ui/ayuda";
import { Switch } from "@/components/ui/switch";
import { AYUDA_SIN_OC, ROTULO_SIN_OC } from "./filtros-compartidos";

/**
 * El interruptor «Incluir compras sin OC» de Flujo mensual (pestaña Flujo, en la lista) y de Huecos (junto a «Próximos meses») (08j, decisión 469):
 * el `Switch` del kit con el mismo rótulo que Inicio y, al lado, su `Ayuda`. Lo ven todos los roles que ven el Flujo: no es un permiso, cambia el
 * cálculo. Controlado desde fuera: la pantalla lo guarda en la URL (solo apagado, `sin_oc=0`).
 */
export function InterruptorSinOc({ incluye, onCambiar, className = "" }: { incluye: boolean; onCambiar: (incluye: boolean) => void; className?: string }) {
  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <Switch checked={incluye} onChange={onCambiar} label={ROTULO_SIN_OC} className="tactil:min-h-11" />
      <Ayuda titulo={ROTULO_SIN_OC}>{AYUDA_SIN_OC}</Ayuda>
    </div>
  );
}
