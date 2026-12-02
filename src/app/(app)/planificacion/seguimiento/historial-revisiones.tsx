import { Badge } from "@/components/ui/badge";
import type { Ambito, RevisionApi } from "@/lib/seguimiento/tipos-api";
import { filasHistorial } from "./vista";

/**
 * Historial de revisiones (ficha 07i, §4.1): quién, cuándo, acción, nota, ventana y cifras de la foto, más las del GM o el género que cubren al nodo;
 * la vigente marcada. Solo lectura (las revisiones son inmutables).
 */
export function HistorialRevisiones({ revisiones, nodo, vacio = "Todavía no hay revisiones." }: { revisiones: readonly RevisionApi[]; nodo?: { ambito: Ambito; clave: string }; vacio?: string }) {
  const filas = filasHistorial(revisiones, nodo);
  if (filas.length === 0) return <p className="text-sm text-tinta-suave">{vacio}</p>;
  return (
    <ul className="space-y-2">
      {filas.map((f) => (
        <li key={f.id} className={`rounded-lg border px-3 py-2 text-sm ${f.vigente ? "border-exito/40 bg-exito-suave/40" : "border-borde"}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-tinta">{f.accion}</span>
            <span className="text-tinta-suave">
              {f.quien} · {f.cuando}
            </span>
            <Badge tono="neutro">{f.diagnostico}</Badge>
            {f.vigente && <Badge tono="exito">Vigente</Badge>}
          </div>
          {f.deOtro && <p className="mt-0.5 text-xs text-tinta-suave">{f.deOtro}</p>}
          {f.nota && <p className="mt-1 whitespace-pre-line break-words text-tinta">«{f.nota}»</p>}
          <p className="mt-1 text-xs text-tinta-suave">
            Venta de {f.ventana} · <span className="font-mono tabular-nums">{f.cifras}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
