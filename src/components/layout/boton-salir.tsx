"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { cerrarCatalogos } from "@/lib/catalogos/instancia";
import { Button } from "@/components/ui/button";

export function BotonSalir({
  variante = "fantasma",
  className = "",
}: {
  /** `menu`: el enlace de texto del pie del menú lateral (UX 8); la lógica de salir es la misma en las tres. */
  variante?: "fantasma" | "secundario" | "menu";
  className?: string;
}) {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    // La caché de catálogos vive en la memoria de la pestaña y salir no recarga: se vacía y se cierra para quien sale antes de cerrar la
    // sesión (ficha UX 6, §3.3.2; seguridad M1: una lectura tardía con esta sesión ya no la vuelve a llenar).
    cerrarCatalogos();
    // SEG 1 (§3.11, decisión 509): cierra SOLO este dispositivo. auth-js revoca esta sesión en el servidor y borra la cookie; las demás
    // sesiones de la persona (otro navegador, el teléfono) siguen abiertas.
    await supabaseBrowser().auth.signOut({ scope: "local" });
    router.replace("/login");
    router.refresh();
  }

  const texto = saliendo ? "Saliendo…" : "Cerrar sesión";

  if (variante === "menu") {
    return (
      <button
        type="button"
        onClick={salir}
        disabled={saliendo}
        className={`-mx-1 rounded-md px-1 py-1 text-xs text-[var(--menu-secundario)] transition-colors duration-200 hover:text-[var(--menu-salir-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none tactil:min-h-11 ${className}`}
      >
        {texto}
      </button>
    );
  }

  return (
    <Button variante={variante} tamano="sm" onClick={salir} disabled={saliendo} className={className}>
      {texto}
    </Button>
  );
}
