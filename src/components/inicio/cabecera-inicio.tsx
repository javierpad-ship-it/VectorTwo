import { saludoDelDia } from "@/lib/inicio/saludo";

/**
 * Cabecera de Inicio (UX 8, §3.1 y §3.2): el `<h1>` con la frase del día (elegida en el servidor, sin hidratación que desajustar) y, debajo, en
 * letra chica, «Entraste como …» (Javier, 2026-12-13: la línea se queda). Presentacional y de servidor (sin la directiva de cliente): la pinta
 * `page.tsx`. La línea de descuadre (cliente) va después, fuera de este componente.
 */
export function CabeceraInicio({ nombre, perfilId, ahora, rol }: { nombre: string | null | undefined; perfilId: string; ahora: Date; rol?: string | null }) {
  return (
    <>
      <h1 className="text-2xl font-semibold">{saludoDelDia({ perfilId, nombre, ahora })}</h1>
      {rol && (
        <p className="mt-1 text-xs text-tinta-suave">
          Entraste como <strong>{rol}</strong>.
        </p>
      )}
    </>
  );
}
