"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api-client";
import { contactosCompletados, urlRecomprobacion } from "./vista-contacto-proveedor";

/**
 * Lectura liviana al volver a la pestaña (ficha 08k §4.1): si la pestaña vuelve a estar visible con avisos de «sin contacto» a la vista (alguien
 * pudo completar el contacto desde otro dispositivo), hace UNA sola petición (`urlRecomprobacion`: la ficha del proveedor o, con varios, el
 * listado de activos). Si ningún `contacto_compras` cambió, no pasa nada más; si cambió, llama UNA vez a `onCambio` con los ids completados
 * (quien lo usa recarga la compra, la vista previa o los proveedores; el importador solo ofrece «Volver a previsualizar», nunca reenvía el
 * archivo solo). Un fallo de esa lectura se ignora: el aviso sigue y el servidor vuelve a decidir al guardar.
 */
export function useRecomprobarContacto(ids: readonly string[], onCambio: (completados: string[]) => void | Promise<void>) {
  const ultimo = useRef({ ids, onCambio });
  const enCurso = useRef(false);
  useEffect(() => {
    ultimo.current = { ids, onCambio };
  });
  const hay = ids.length > 0;

  useEffect(() => {
    if (!hay || typeof document === "undefined") return;
    async function alVolver() {
      if (document.visibilityState !== "visible" || enCurso.current) return;
      const { ids: actuales } = ultimo.current;
      const url = urlRecomprobacion(actuales);
      if (url === null) return;
      enCurso.current = true;
      try {
        const leido = await api.get<unknown>(url);
        const completados = contactosCompletados(actuales, leido);
        if (completados.length > 0) await ultimo.current.onCambio(completados);
      } catch {
        // Sin red o sin permiso: el aviso sigue igual y el servidor decide al guardar.
      } finally {
        enCurso.current = false;
      }
    }
    const escuchar = () => void alVolver();
    document.addEventListener("visibilitychange", escuchar);
    return () => document.removeEventListener("visibilitychange", escuchar);
  }, [hay]);
}
