import { EsqueletoPagina } from "@/components/ui/esqueleto";

/**
 * UX 6 (§3.2.2, decisión 452): la pantalla de carga genérica que pintan los `loading.tsx` de `(app)`, de cada sección y de los anidados que
 * se navegan entre sí (cada archivo la reexporta). Server Component. Sale dentro de `AppShell`, en la columna de contenido: el menú y la
 * cabecera siguen. Las pantallas de tarjetas muestran su esqueleto propio al montar.
 */
export default function CargaPantalla() {
  return <EsqueletoPagina />;
}
