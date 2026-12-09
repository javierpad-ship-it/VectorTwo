import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { clasesBoton } from "@/components/ui/button";

/**
 * UX 6 (§3.2.2): toda URL que no existe (el proxy ya mandó a `/login` a quien no tiene sesión). Dentro del layout raíz, sin menú. Server
 * Component que se manda con cada ruta: **no importa ningún módulo propio con `"use client"`** (`next/image`, `next/link` y las clases de botón del kit, que no es de cliente).
 */
export const metadata: Metadata = { title: "Página no encontrada" };

export default function NoEncontrada() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-borde bg-superficie p-6 text-center shadow-sm">
        <Image src="/marca/logo-horizontal.png" alt="Vector Two" width={1200} height={340} className="mx-auto h-9 w-auto" />
        <h1 className="mt-5 text-lg font-semibold text-tinta">No encontramos esta página</h1>
        <p className="mt-2 text-sm text-tinta-suave">Puede que el enlace esté mal escrito o que la pantalla ya no exista.</p>
        <Link href="/" className={clasesBoton({ className: "mt-5" })}>
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
